"""Đo HeyMai trên sao kê thật (của anh hoặc bạn bè). Dữ liệu không rời máy.

Mỗi người một thư mục trong data/private/ (Git bỏ qua), ví dụ data/private/minh/ chứa các file sao kê .xlsx / .csv.

  1. Che thông tin, để gửi Fiona viết phần đọc cho ngân hàng mới (giữ nguyên cấu trúc file):
       python scripts/du_lieu_that.py che data/private/minh/sao-ke.xlsx --ten "LE VAN MINH"
     ra data/private/minh/sao-ke.da-che.xlsx. MỞ RA XEM LẠI trước khi gửi.

  2. Xuất file để chính chủ tài khoản gán nhãn (khoảng 100 dòng):
       python scripts/du_lieu_that.py gan-nhan data/private/minh --ten "LE VAN MINH"
     ra gan-nhan.csv (mở bằng Excel, điền cột danh_muc bằng một tên trong danh-muc.csv; không nhớ thì ghi ?).
     App đoán gì được cất riêng trong gan-nhan.app.csv, người gán nhãn không thấy, để không bị dẫn dắt.

  3. Chấm, chỉ in tỉ lệ và số dòng (không số tiền, không tên người), dán kết quả cho Fiona:
       python scripts/du_lieu_that.py cham data/private/minh data/private/lan --ten "LE VAN MINH" --ten "TRAN THI LAN"
     In hai cột: lần đoán đầu (cất từ lúc xuất file, khách quan) và luật hiện tại chạy lại.

--ten: họ tên chủ tài khoản như sao kê in ra (lặp lại nếu có nhiều cách viết). Dùng để che tên và để nhận ra
tiền tự chuyển giữa các ví của chính người đó.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import re
import secrets
import sys
import unicodedata
from pathlib import Path

import pandas as pd

from vnfin import VnfinError, load_statements
from vnfin.categorize import categorize
from vnfin.checks import reconcile_balance
from vnfin.evaluation import evaluate_categories, load_ground_truth
from vnfin.taxonomy import SPENDING, load_taxonomy
from vnfin.transfers import MatchConfig, match_transfers

ROOT = Path(__file__).resolve().parents[1]
RULES = ROOT / "src" / "vnfin" / "data" / "category_rules.csv"
LABELS, APP, CATS = "gan-nhan.csv", "gan-nhan.app.csv", "danh-muc.csv"
UNSURE = {"", "?", "KHONG NHO", "KHONG BIET"}

# Chữ thường gặp trong sao kê, không phải tên người: giữ lại khi che. Từ nào cũng có thể là tên người
# (Tiến, Nam, Hoa, Hằng, Bảo, Lương, Tài, Nhân…) thì chỉ giữ khi đi trong cụm, không giữ đứng riêng.
GENERIC = [p.strip() for p in """
NGAY, STT, VND, CK, TT, QR, POS, ATM, FT, IBFT, NAPAS, MBVCB, VCB, TCB, MB, CTY, SMS, BANKING, VAT, PHI, NO, CO, SO, DEN, QUA, TOI, THE, MA, GD, KHOAN, LOAI,
GHI, ONLINE, INTERNET, MOBILE, APP, ORDER, NAP, RUT, CHUYEN, MUA, THANH TOAN, CHUYEN KHOAN, CHUYEN TIEN, NAP TIEN,
RUT TIEN, NHAN TIEN, SO TIEN, TIEN MAT, TIEN NHA, TIEN DIEN, TIEN NUOC, TIEN LAI, LAI SUAT, HOAN TIEN, SO DU,
NGAY GIAO DICH, GIAO DICH, SO THAM CHIEU, THAM CHIEU, MO TA, NOI DUNG, DIEN GIAI, CHI TIET, TAI KHOAN, CHU TAI KHOAN,
SO TAI KHOAN, LOAI TIEN, TIEN TE, SAO KE, KY HAN, THOI GIAN, PHAT SINH, DAU KY, CUOI KY, TONG CONG, GHI NO, GHI CO,
NGAN HANG, CHI NHANH, DICH VU, VI DIEN TU, DIEN TU, HOA DON, DON HANG, MUA HANG, BAN HANG, TRA GOP, HOP DONG,
BAO HIEM, HOC PHI, DIEN NUOC, VIEN THONG, CUOC
""".replace("\n", " ").split(",") if p.strip()]

def fold(s: str) -> str:
    """Bỏ dấu, viết hoa, giữ đúng độ dài chuỗi (từng ký tự đổi thành một ký tự) để đánh dấu vị trí."""
    return "".join("D" if c in "đĐ" else unicodedata.normalize("NFD", c)[0] for c in s).upper()


def keep_phrases() -> list[str]:
    rules = pd.read_csv(RULES, dtype=str, keep_default_na=False)["tu_khoa"]
    phrases = {fold(k).strip() for k in rules if k and not k.startswith("@")} | {fold(w) for w in GENERIC}
    return sorted((p for p in phrases if p), key=len, reverse=True)


class Redactor:
    """Che tên người, số tài khoản, nội dung riêng; nhân mọi số tiền với cùng một hệ số bí mật (2–9).

    Cùng một hệ số cho cả file nên số dư vẫn khớp từng dòng: phần đọc file kiểm tra được, mà không ai biết số thật.
    """
    MONEY = re.compile(r"(?<![\d.,])\d{1,3}(?:([.,])\d{3})+(?!\d)")
    LONG = re.compile(r"\d{6,}")
    WORD = re.compile(r"[^\W\d_]+")

    def __init__(self, names: list[str]):
        self.k = secrets.choice(range(2, 10))
        self.keep = [re.compile(rf"(?<![A-Z0-9]){re.escape(p)}(?![A-Z0-9])") for p in keep_phrases()]
        self.keep.append(re.compile(r"(?<![A-Z0-9])(?:THANG|NAM)(?= \d)"))     # "thang 10", "nam 2026"; Nam đứng riêng là tên
        self.salt = secrets.token_bytes(8)
        self.names = {w for n in names for w in fold(n).split()}
        self.cells = 0

    def money(self, m: re.Match) -> str:
        sep = m.group(1)
        v = f"{int(re.sub(r'[.,]', '', m.group(0))) * self.k:,}"
        return v.replace(",", sep)

    def digits(self, m: re.Match) -> str:
        """Số tài khoản, mã giao dịch → dãy số giả cùng độ dài; cùng số thật thì ra cùng số giả, khác thì khác."""
        h = hashlib.blake2b(m.group(0).encode(), key=self.salt).hexdigest()
        return "".join(str(int(c, 16) % 10) for c in h)[: len(m.group(0))].rjust(len(m.group(0)), "0")

    def number(self, v):
        return v * self.k if abs(v) >= 1000 else v

    def text(self, s: str) -> str:
        if re.fullmatch(r"-?\d+", s.strip()):                    # ô chỉ có số (tiền, số tài khoản): nhân hệ số
            n = int(s.strip())
            return str(self.number(n))
        s = unicodedata.normalize("NFC", s)
        f = fold(s)
        kept = [False] * len(s)
        for rx in self.keep:
            for m in rx.finditer(f):
                kept[m.start():m.end()] = [True] * (m.end() - m.start())
        out = list(s)
        for m in self.WORD.finditer(s):
            if fold(m.group(0)) in self.names or not all(kept[m.start():m.end()]):
                out[m.start():m.end()] = "X" * (m.end() - m.start())
        s = self.MONEY.sub(self.money, "".join(out))
        s = self.LONG.sub(self.digits, s)
        self.cells += 1
        return s

    def file(self, src: Path) -> Path:
        dst = src.with_name(f"{src.stem}.da-che{src.suffix}")
        ext = src.suffix.lower()
        if ext == ".xlsx":
            from openpyxl import load_workbook
            wb = load_workbook(src)
            for ws in wb.worksheets:
                for row in ws.iter_rows():
                    for c in row:
                        if isinstance(c.value, str):
                            c.value = self.text(c.value)
                        elif isinstance(c.value, (int, float)) and not isinstance(c.value, bool):
                            c.value = self.number(c.value)
            wb.save(dst)
        elif ext == ".csv":
            with open(src, encoding="utf-8-sig", newline="") as f:
                rows = list(csv.reader(f))
            with open(dst, "w", encoding="utf-8-sig", newline="") as f:
                csv.writer(f).writerows([[self.text(v) for v in r] for r in rows])
        else:
            raise VnfinError(f"{src.name}: chỉ che được .xlsx và .csv. File .xls thì mở bằng Excel rồi Lưu thành .xlsx; "
                             "PDF thì chưa đọc được, anh hỏi ngân hàng có cho tải Excel không.")
        return dst


# --------------------------------------------------------------------------- đọc, gán nhãn, chấm

def statement_files(folder: Path) -> list[Path]:
    return sorted(p for p in [*folder.glob("*.csv"), *folder.glob("*.xlsx")]
                  if not p.name.startswith(("_", "~$")) and ".da-che." not in p.name
                  and p.name not in (LABELS, APP, CATS, "user_rules.csv"))


def analyze(folder: Path, owners: list[str]):
    files = statement_files(folder)
    if not files:
        raise VnfinError(f"Không có file sao kê nào trong {folder}")
    loaded = load_statements(files)
    tx = match_transfers(loaded.transactions, MatchConfig(owner_names=tuple(owners))).transactions
    return loaded, categorize(tx, owner_names=owners)


def balance_check(tx: pd.DataFrame) -> tuple[int, int]:
    """Số dòng có số dư khớp / số dòng có cột số dư, cộng qua mọi nguồn."""
    ok = total = 0
    for _, d in tx[tx["balance_after"].notna()].groupby("source"):
        r = reconcile_balance(d)
        ok, total = ok + r.matched, total + r.rows
    return ok, total


def export_labels(folder: Path, owners: list[str], n: int, overwrite: bool) -> None:
    if (folder / LABELS).exists() and not overwrite:
        raise VnfinError(f"{folder / LABELS} đã có: ghi đè là mất nhãn đã gán. Muốn làm lại thì thêm --ghi-de.")
    loaded, tx = analyze(folder, owners)
    tax = load_taxonomy()
    names = dict(zip(tax["ma"], tax["ten"]))
    pick = tx.sample(min(n, len(tx)), random_state=0).sort_values("timestamp").reset_index(drop=True)
    pick.insert(0, "stt", range(1, len(pick) + 1))
    pd.DataFrame({
        "stt": pick["stt"],
        "ngay": pick["timestamp"].dt.strftime("%d/%m/%Y"),
        "chieu": pick["direction"].map({"debit": "chi", "credit": "vao"}),
        "so_tien": pick["amount"].astype("int64").map(lambda v: f"{v:,}".replace(",", ".")),
        "noi_dung": pick["description"],
        "ben_kia": pick["counterparty"].fillna(""),
        "danh_muc": "",
    }).to_csv(folder / LABELS, index=False, encoding="utf-8-sig")
    pick[["stt", "txn_id", "category", "amount"]].to_csv(folder / APP, index=False, encoding="utf-8-sig")
    pd.DataFrame({"danh_muc": [names[c] for c in tax["ma"] if not c.startswith("chua_ro")]}).to_csv(
        folder / CATS, index=False, encoding="utf-8-sig")
    print(loaded.summary())
    print(f"\nĐã ghi {len(pick)} dòng vào {folder / LABELS}. Điền cột danh_muc bằng một tên trong {CATS}; "
          "không nhớ khoản nào thì ghi ?. Lưu lại đúng định dạng CSV.")


def label_key(name: str) -> str:
    """Khoá so tên danh mục người gán nhãn gõ tay: bỏ dấu, hoa thường, dấu câu, "&", "và", "các", "tiền".
    "Hóa đơn&Viễn Thông", "Chuyển tiền cho người khác", "Tự chuyển giữa các tài khoản" vẫn khớp đúng mục."""
    words = re.split(r"[^A-Z0-9]+", fold(name).replace("_", " "))
    return " ".join(w for w in words if w and w not in {"VA", "CAC", "TIEN"})


def taught_by_party(got: pd.DataFrame) -> pd.Series:
    """Giả lập đã dạy theo người nhận: nhãn phổ biến nhất của các dòng khác cùng người nhận và chiều tiền."""
    party = got["counterparty"].fillna("").astype(str).str.strip()
    out = got["now"].copy()
    for i in got.index:
        if not party[i]:
            continue
        same = got["truth"][(party == party[i]) & (got["direction"] == got["direction"][i]) & (got.index != i)]
        if len(same):
            out[i] = same.mode().iloc[0]
    return out


def read_labels(folder: Path, tax: pd.DataFrame) -> tuple[pd.DataFrame, int]:
    """Nhãn đã gán, nối với điều app đoán. Trả thêm số dòng ghi tên danh mục không có trong danh sách."""
    # Excel máy Việt Nam lưu CSV bằng dấu chấm phẩy: tự nhận dấu phân cách.
    lab = pd.read_csv(folder / LABELS, dtype=str, keep_default_na=False, encoding="utf-8-sig", sep=None, engine="python")
    app = pd.read_csv(folder / APP, dtype={"stt": str, "category": str}, encoding="utf-8-sig")
    pairs = [(label_key(n), c) for c, n in zip(tax["ma"], tax["ten"])] + [(label_key(c), c) for c in tax["ma"]]
    code_of = dict(pairs)
    assert len(set(pairs)) == len(code_of), "hai danh mục khác nhau trùng khoá so nhãn, sửa label_key"
    lab["truth"] = lab["danh_muc"].map(lambda v: code_of.get(label_key(v)))
    unsure = lab["danh_muc"].map(lambda v: fold(v).strip() in UNSURE)
    bad = int((lab["truth"].isna() & ~unsure).sum())
    return lab[lab["truth"].notna()].merge(app, on="stt"), bad


def score(folders: list[Path], owners: list[str]) -> None:
    tax = load_taxonomy()
    names = dict(zip(tax["ma"], tax["ten"]))
    parts, bad, ok, total, banks = [], 0, 0, 0, set()
    for folder in folders:
        loaded, now = analyze(folder, owners)
        tx = loaded.transactions
        o, t = balance_check(tx)
        ok, total, banks = ok + o, total + t, banks | set(tx["source"])
        if (folder / LABELS).exists():
            got, b = read_labels(folder, tax)
            # "now": luật hiện tại chạy lại trên cùng các dòng; "category" là lần đoán đầu, đã cất từ lúc xuất file.
            got = got.merge(now[["txn_id", "category", "counterparty", "direction"]].rename(columns={"category": "now"}),
                            on="txn_id", how="left")
            parts.append(got.assign(taught=taught_by_party(got)))
            bad += b
    real = pd.concat(parts) if parts else pd.DataFrame(columns=["truth", "category", "now", "taught", "direction", "amount"])
    right, right_now, right_taught = (real["truth"] == real[c] for c in ("category", "now", "taught"))
    amount = real["amount"].astype("int64") if len(real) else pd.Series(dtype="int64")

    # Cùng phép đo trên dữ liệu mô phỏng (tập test, 3 tháng cuối), để hai cột so được với nhau.
    samples = ROOT / "data" / "samples"
    _, sim_tx = analyze(samples, ["NGUYEN MINH AN"])
    sim = evaluate_categories(sim_tx, load_ground_truth(samples / "_ground_truth.csv"), "test")
    so, st = balance_check(sim_tx)

    pct = lambda a, b: f"{a / b * 100:.1f}%".replace(".", ",") if b else "chưa có"
    unk = lambda col: pct(int(real[col].astype(str).str.startswith("chua_ro").sum()), len(real))
    print("| Chỉ số | Mô phỏng | Thật, lần đoán đầu | Thật, luật hiện tại* |\n| --- | --- | --- | --- |")
    print(f"| Đọc sao kê: dòng có số dư khớp | {so}/{st} | {ok}/{total} ({len(folders)} người, {len(banks)} nguồn) | |")
    print(f"| Phân loại đúng, theo số giao dịch | {pct(sim.correct, sim.n)} | {pct(int(right.sum()), len(real))} ({len(real)} dòng đã gán nhãn) "
          f"| {pct(int(right_now.sum()), len(real))} |")
    print(f"| Phân loại đúng, theo số tiền | {pct(sim.amount_correct, sim.amount_total)} | {pct(int(amount[right].sum()), int(amount.sum()))} "
          f"| {pct(int(amount[right_now].sum()), int(amount.sum()))} |")
    print(f"| Xếp vào \"chưa rõ\" | {pct(sim.unknown, sim.n)} | {unk('category')} | {unk('now')} |")
    print(f"| Luật hiện tại + đã dạy theo người nhận** | | | {pct(int(right_taught.sum()), len(real))} theo giao dịch, "
          f"{pct(int(amount[right_taught].sum()), int(amount.sum()))} theo tiền |")
    print("\n* Luật hiện tại có thể đã được chỉnh sau khi xem chính các dòng này: con số lạc quan hơn thực tế. "
          "Số khách quan là cột lần đoán đầu, và cột hiện tại trên người MỚI gán nhãn sau lần chỉnh.")
    print("** Giả lập: mỗi dòng lấy nhãn chủ tài khoản gán cho các dòng KHÁC cùng người nhận, cùng chiều tiền (như thể đã dạy "
          "Mai người nhận đó); không có thì giữ luật hiện tại. Là mức trần ước lượng.")
    group = real["truth"].map(dict(zip(tax["ma"], tax["nhom"])))
    odd = int((real["direction"].eq("credit") & group.eq(SPENDING)).sum())
    if odd:
        print(f"\n{odd} dòng tiền VÀO được gán một mục CHI (VD người nhà gửi tiền nhà → \"Nhà ở\"): người gán hiểu là \"tiền này để trả "
              "việc gì\", app thì cần biết \"tiền này từ đâu\". Các dòng này app không bao giờ đúng theo cách chấm hiện tại.")
    if bad:
        print(f"\n{bad} dòng ghi tên danh mục không có trong {CATS}: chưa chấm, sửa lại rồi chạy lại.")
    if len(real):
        print("\nTừng danh mục (đáp án có từ 5 dòng): đúng lần đầu → luật hiện tại / tổng")
        for code, g in real.groupby("truth"):
            if len(g) >= 5:
                print(f"  {names.get(code, code):<32} {int((g['category'] == code).sum())} → {int((g['now'] == code).sum())}/{len(g)}")
        wrong = real[~right_now].groupby(["truth", "now"]).size().sort_values(ascending=False).head(5)
        if len(wrong):
            print("\nNhầm nhiều nhất với luật hiện tại: đúng là → app đoán (số dòng)")
            for (t, c), k in wrong.items():
                print(f"  {names.get(t, t)} → {names.get(c, c)} ({k})")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("che", help="che thông tin trong một file sao kê")
    p.add_argument("files", type=Path, nargs="+")
    p.add_argument("--ten", action="append", default=[])
    p = sub.add_parser("gan-nhan", help="xuất file gán nhãn cho một người")
    p.add_argument("folder", type=Path)
    p.add_argument("--ten", action="append", required=True)
    p.add_argument("--so-dong", type=int, default=100)
    p.add_argument("--ghi-de", action="store_true")
    p = sub.add_parser("cham", help="chấm trên các thư mục đã gán nhãn")
    p.add_argument("folders", type=Path, nargs="+")
    p.add_argument("--ten", action="append", default=[], help="tên chủ các tài khoản (để nhận ra tự chuyển)")
    args = ap.parse_args()
    try:
        if args.cmd == "che":
            r = Redactor(args.ten)
            for f in args.files:
                print(f"Đã che: {r.file(f)}")
            print("Tên, số tài khoản, nội dung riêng thành XXX / 000; số tiền đã nhân một hệ số bí mật. "
                  "Mở file xem lại trước khi gửi nha.")
        elif args.cmd == "gan-nhan":
            export_labels(args.folder, args.ten, args.so_dong, args.ghi_de)
        else:
            score(args.folders, args.ten)
    except VnfinError as exc:
        print(f"LỖI: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

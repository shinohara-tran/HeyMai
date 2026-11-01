"""Chấm điểm mô-đun phát hiện khoản định kỳ so với file đáp án.

    python scripts/evaluate_recurring.py
    python scripts/evaluate_recurring.py --owner "NGUYEN MINH AN"

In ra: kết quả so với tiêu chí, bảng từng khoản tìm được, các lần đổi giá,
bảng bật dần từng bước, kết quả khi chỉ có 3 tháng sao kê, và độ chính xác khi
dự đoán lần trừ tiền kế tiếp (chạy lùi từng tháng, chỉ dùng dữ liệu trước tháng đó).
Thoát với mã 1 nếu chưa đạt tiêu chí.

Mô-đun định kỳ không học từ nhãn nào: nó chỉ nhìn ngày và số tiền. Đáp án
(``_recurring_truth.csv`` và cột ``ma_dinh_ky`` của ``_ground_truth.csv``) chỉ
được đọc ở đây để chấm.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from types import SimpleNamespace

import pandas as pd

from vnfin import VnfinError, load_statements
from vnfin.categorize import categorize
from vnfin.evaluation import (evaluate_recurring, load_ground_truth, load_recurring_truth,
                              series_truth_keys, true_price_changes)
from vnfin.recurring import PERIOD_NAMES, RecurringConfig, detect_recurring, find_period, series_key
from vnfin.transfers import MatchConfig, match_transfers

ROOT = Path(__file__).resolve().parents[1]
KIND_VI = {"income": "thu nhập", "saving": "để dành", "bill": "hoá đơn", "subscription": "đăng ký", "other": "khác"}
PATTERN_VI = {"fixed": "cố định", "variable": "biến động"}


def vnd(n: int) -> str:
    return f"{int(n):,}".replace(",", ".") + " đ"


def pipeline(raw: pd.DataFrame, owners: tuple[str, ...]) -> pd.DataFrame:
    """Chạy lại từ đầu trên đúng phần dữ liệu được đưa vào (ghép cặp → phân loại)."""
    return categorize(match_transfers(raw, MatchConfig(owner_names=owners)).transactions, owner_names=owners)


def naive_series(tx: pd.DataFrame) -> list:
    """Cách ngây thơ: gom theo tên + số tiền tuyệt đối, rồi tìm chu kỳ trong từng nhóm."""
    df = tx[tx["category"] != "tu_chuyen"].copy()
    df["_key"] = [series_key(str(d), None, x) for d, x in zip(df["description"], df["direction"])]
    out = []
    for (key, amount), g in df.groupby(["_key", "amount"]):
        if len(g) >= 3 and find_period(g["timestamp"]) is not None:
            out.append(SimpleNamespace(name=f"{key} {int(amount):,}", txn_ids=list(g["txn_id"]),
                                       count=len(g), kind=None, pattern="fixed", changes=[]))
    return out


def line(name: str, ev) -> str:
    return (f"  {name:<44}{len(ev.found):>3}/{ev.expected:<3}{len(ev.false_positives):>6}{len(ev.split):>7}"
            f"{ev.changes_found:>5}/{ev.changes_expected:<2}{len(ev.changes_false):>6}")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--samples", type=Path, default=ROOT / "data" / "samples")
    ap.add_argument("--owner", action="append",
                    help="tên chủ tài khoản (mặc định: tên trong dữ liệu mẫu, NGUYEN MINH AN)")
    args = ap.parse_args()
    owners = tuple(args.owner or ["NGUYEN MINH AN"])

    files = sorted(p for p in args.samples.glob("*.csv") if not p.name.startswith("_"))
    try:
        raw = load_statements(files).transactions
    except VnfinError as exc:
        print(f"LỖI: {exc}", file=sys.stderr)
        return 1
    truth = load_ground_truth(args.samples / "_ground_truth.csv")
    rec_truth = load_recurring_truth(args.samples / "_recurring_truth.csv")
    names = dict(zip(rec_truth["ma_dinh_ky"], rec_truth["ten"]))

    tx = pipeline(raw, owners)
    result = detect_recurring(tx)
    ev = evaluate_recurring(result.series, truth, rec_truth)

    # ------------------------------------------------------------ kết quả chính
    print("PHÁT HIỆN KHOẢN ĐỊNH KỲ (12 tháng)")
    print(f"  Khoản trong đáp án            {ev.expected:>5}")
    print(f"  Tìm thấy                      {len(ev.found):>5}   sót: {', '.join(ev.missing) or 'không'}")
    print(f"  Báo nhầm                      {len(ev.false_positives):>5}   {', '.join(ev.false_positives)}")
    print(f"  Bị tách đôi                   {len(ev.split):>5}   {', '.join(ev.split)}")
    print(f"  Đúng loại / đúng kiểu tiền    {ev.kind_correct:>2} / {ev.pattern_correct:<2}  (trên {len(ev.found)} khoản tìm thấy)")
    print(f"  Giao dịch gom đúng khoản      {ev.txn_recall:>6.1%}")
    print(f"  Đổi giá tìm đúng              {ev.changes_found:>3}/{ev.changes_expected}   báo nhầm: {len(ev.changes_false)}")
    verdict = "ĐẠT ✓" if ev.meets_plan() else "CHƯA ĐẠT ✗"
    print(f"\n  → {verdict}  (tiêu chí: tìm ≥ {ev.expected - 1}/{ev.expected}, báo nhầm ≤ 2, không tách đôi khoản nào,"
          " tìm đủ mọi lần đổi giá, không báo nhầm lần nào)")

    print("\nTỪNG KHOẢN TÌM ĐƯỢC")
    print(f"  {'Tên':<28}{'Loại':<10}{'Kiểu':<11}{'Chu kỳ':<12}{'Lần':>4}{'Lần tới':>12}{'Số tiền':>15}  Đáp án")
    for s in result.series:
        key, _ = series_truth_keys(s.txn_ids, truth)
        print(f"  {s.name[:27]:<28}{KIND_VI[s.kind]:<10}{PATTERN_VI[s.pattern]:<11}{PERIOD_NAMES[s.period]:<12}"
              f"{s.count:>4}{s.next_date:>12}{vnd(s.amount):>15}  {names.get(key, '— không phải định kỳ')}")

    print("\nĐỔI MỨC TIỀN")
    for s, c in result.price_changes:
        word = "tăng" if c.up else "giảm"
        print(f"  {s.name:<28}{c.date}  {vnd(c.old):>14} → {vnd(c.new):<14} {word} {abs(c.pct):.1%}"
              f"{'' if c.confirmed else '  (mới thấy một lần)'}")
    variable = [s.name for s in result.series if s.pattern == "variable"]
    print(f"  Khoản biến động, không bao giờ báo đổi giá: {', '.join(variable) or 'không có'}")

    # ------------------------------------------------------------ bật dần từng bước
    print("\nBẬT DẦN TỪNG BƯỚC")
    print(f"  {'Cách làm':<44}{'Tìm':>7}{'Nhầm':>6}{'Tách':>7}{'Đổi giá':>8}{'Nhầm':>6}")
    print(line("1. Gom theo tên + số tiền, tìm chu kỳ", evaluate_recurring(naive_series(tx), truth, rec_truth)))
    print(line("2. Gom theo tên, chưa loại tự chuyển",
               evaluate_recurring(detect_recurring(tx, config=RecurringConfig(include_transfers=True)).series,
                                  truth, rec_truth)))
    print(line("3. Như 2, loại tự chuyển (bản dùng thật)", ev))
    print(line("4. Như 3 nhưng không nhập tên chủ tài khoản",
               evaluate_recurring(detect_recurring(pipeline(raw, ())).series, truth, rec_truth)))
    print("  Tách = một khoản đáp án bị chia thành nhiều khoản (Netflix trước và sau khi tăng giá).")

    # ------------------------------------------------------------ ít dữ liệu
    print("\nKHI CHỈ CÓ 3 THÁNG SAO KÊ (07–09/2026, như sao kê thật thường xuất)")
    start, end = pd.Timestamp("2026-07-01"), pd.Timestamp("2026-10-01")
    short = detect_recurring(pipeline(raw[(raw["timestamp"] >= start) & (raw["timestamp"] < end)], owners))
    ev3 = evaluate_recurring(short.series, truth, rec_truth, period=(start, end))
    print(f"  Tìm thấy {len(ev3.found)}/{ev3.expected}, báo nhầm {len(ev3.false_positives)}"
          f"{' (' + ', '.join(ev3.false_positives) + ')' if ev3.false_positives else ''}, "
          f"đổi giá {ev3.changes_found}/{ev3.changes_expected}, báo nhầm đổi giá {len(ev3.changes_false)}"
          f"   sót: {', '.join(ev3.missing) or 'không'}")

    # ------------------------------------------------------------ dự đoán lần tới
    print("\nDỰ ĐOÁN LẦN TRỪ TIỀN KẾ TIẾP (chạy lùi: với mỗi tháng từ 01/2026, chỉ dùng dữ liệu trước tháng đó)")
    rows, false_alerts, false_series = [], [], set()
    known = {(k, m) for k, m, _o, _n in true_price_changes(rec_truth)}
    for cut in pd.date_range("2026-01-01", "2026-09-01", freq="MS"):
        early = detect_recurring(pipeline(raw[raw["timestamp"] < cut], owners))
        for s in early.series:
            key, share = series_truth_keys(s.txn_ids, truth)
            if key == "" or share < 0.5:
                false_series.add(s.name)
            false_alerts += [f"{cut:%m/%Y}: {s.name} {c.old:,} → {c.new:,}" for c in s.changes
                             if (key, c.date[:7]) not in known]
        nxt = cut + pd.offsets.MonthBegin(1)
        day = pd.to_datetime(truth["ngay"])
        actual = truth[(truth["ma_dinh_ky"] != "") & (day >= cut) & (day < nxt)].set_index("ma_dinh_ky")
        for s in early.series:
            key, _ = series_truth_keys(s.txn_ids, truth)
            if key not in actual.index:
                continue
            real = actual.loc[key]
            rows.append({"thang": cut.strftime("%Y-%m"), "ten": names[key], "kieu": s.pattern,
                         "lech_ngay": (pd.Timestamp(s.next_date) - pd.Timestamp(real["ngay"])).days,
                         "du_doan": s.amount, "that": int(real["so_tien"])})
    pred = pd.DataFrame(rows)
    if pred.empty:
        print("  (không có khoản nào để so)")
    else:
        pred["lech_tien"] = (pred["du_doan"] - pred["that"]).abs() / pred["that"]
        fixed, var = pred[pred["kieu"] == "fixed"], pred[pred["kieu"] == "variable"]
        print(f"  {len(pred)} lần dự đoán trên {pred['thang'].nunique()} tháng")
        print(f"  Ngày: lệch trung bình {pred['lech_ngay'].abs().mean():.1f} ngày, "
              f"{(pred['lech_ngay'].abs() <= 1).mean():.0%} lệch không quá 1 ngày, "
              f"lệch nhiều nhất {pred['lech_ngay'].abs().max()} ngày (ngày trừ tiền xê dịch ±1)")
        print(f"  Số tiền khoản cố định: đúng từng đồng {(fixed['lech_tien'] == 0).sum()}/{len(fixed)}"
              f"   (sai = đúng tháng đổi giá, chưa thể biết trước)")
        if len(var):
            print(f"  Số tiền khoản biến động: lệch trung bình {var['lech_tien'].mean():.0%}"
                  "   (trung vị 3 lần gần nhất; tiền điện mùa hè gấp 1,6 lần)")
        print(f"  Qua {pred['thang'].nunique()} lần chạy: khoản báo nhầm {len(false_series)}"
              f"{' (' + ', '.join(sorted(false_series)) + ')' if false_series else ''}, "
              f"đổi giá báo nhầm {len(false_alerts)}{' — ' + '; '.join(false_alerts) if false_alerts else ''}")
        wrong = fixed[fixed["lech_tien"] > 0]
        for r in wrong.itertuples():
            print(f"    {r.thang} {r.ten:<18} dự đoán {vnd(r.du_doan):>15}   thật {vnd(r.that):>15}")

    return 0 if ev.meets_plan() else 1


if __name__ == "__main__":
    sys.exit(main())

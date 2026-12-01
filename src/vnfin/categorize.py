"""Phân loại danh mục cho từng giao dịch.

Cách làm: một bảng luật từ khoá (``data/category_rules.csv``), mỗi luật gồm
từ khoá → danh mục và một mức ưu tiên:

    1  cửa hàng / dịch vụ cụ thể     HIGHLANDS COFFEE → ăn uống
    2  từ khoá theo nghĩa           NHA THUOC → sức khoẻ   (đoán được cả cửa hàng chưa từng gặp)
    3  loại giao dịch               CHUYEN TIEN → chuyển cho người khác

Với mỗi giao dịch, lấy mọi luật khớp, bỏ luật ngược chiều tiền, rồi chọn luật
có mức ưu tiên cao nhất; cùng mức thì từ khoá dài hơn thắng (cụ thể hơn).
Luật của người dùng (``user_rules``) luôn đứng trên tất cả.

Không luật nào khớp thì để "chưa rõ" — đoán sai còn tệ hơn để trống, vì
người dùng tin vào con số trên màn hình.

Hợp đồng đầu ra: thêm ba cột vào bảng giao dịch

    category         mã danh mục, có trong data/taxonomy.csv
    category_source  user_rule | owner | merchant | keyword | type | transfer | unknown
    category_match   từ khoá đã khớp — để người dùng thấy vì sao
"""

from __future__ import annotations

import re
from collections.abc import Mapping, Sequence
from importlib import resources

import pandas as pd

from .errors import VnfinError
from .schema import CREDIT, DEBIT
from .taxonomy import INCOME, SPENDING, TRANSFER, UNKNOWN_IN, UNKNOWN_OUT, load_taxonomy
from .text import normalize_text
from .transfers import AUTO

SOURCE_TRANSFER = "transfer"
SOURCE_UNKNOWN = "unknown"
SOURCE_USER = "user_rule"
SOURCE_OWNER = "owner"
PRIORITY_SOURCE = {1: "merchant", 2: "keyword", 3: "type"}
GIFT_IN = "nhan_tu_nguoi_khac"
PARTY_PREFIX = "@"      # luật riêng chỉ so với cột người nhận / người chuyển
COMPACT_MIN_LEN = 6


def parse_party_rule(keyword: str) -> tuple[str, str | None]:
    """``@-TEN`` chỉ áp cho tiền ra, ``@+TEN`` chỉ cho tiền vào, ``@TEN`` cho cả hai.

    Cần tách chiều vì cùng một tên có thể là hai việc khác nhau: tiền anh nhận
    từ tài khoản khác đứng tên anh là tự chuyển, còn tiền anh trả vào tài khoản
    ảo đứng tên anh (học phí) lại là chi tiêu.
    """
    rest = keyword[len(PARTY_PREFIX):]
    if rest[:1] == "-":
        return rest[1:], DEBIT
    if rest[:1] == "+":
        return rest[1:], CREDIT
    return rest, None


class CategoryError(VnfinError):
    """Kết quả phân loại hoặc bảng luật vi phạm hợp đồng."""


# --------------------------------------------------------------------- bảng luật

def load_rules(path=None, taxonomy: pd.DataFrame | None = None) -> pd.DataFrame:
    """Đọc và kiểm tra bảng luật. Mặc định đọc file đi kèm package."""
    tax = load_taxonomy() if taxonomy is None else taxonomy
    if path is None:
        with resources.files("vnfin").joinpath("data/category_rules.csv").open(encoding="utf-8") as f:
            rules = pd.read_csv(f, dtype=str, keep_default_na=False)
    else:
        rules = pd.read_csv(path, dtype=str, keep_default_na=False, encoding="utf-8-sig")

    missing = {"tu_khoa", "danh_muc", "uu_tien"} - set(rules.columns)
    if missing:
        raise CategoryError(f"bảng luật thiếu cột {sorted(missing)}")
    rules = rules.assign(tu_khoa=rules["tu_khoa"].map(normalize_text))
    if (rules["tu_khoa"] == "").any():
        raise CategoryError("bảng luật có dòng thiếu từ khoá")
    bad_cat = set(rules["danh_muc"]) - set(tax["ma"])
    if bad_cat:
        raise CategoryError(f"bảng luật dùng danh mục không có trong taxonomy: {sorted(bad_cat)}")
    if not rules["uu_tien"].isin([str(p) for p in PRIORITY_SOURCE]).all():
        raise CategoryError("cột uu_tien chỉ nhận 1, 2 hoặc 3")
    # Một từ khoá được dùng hai lần chỉ khi một luật cho tiền ra (chi tiêu), một cho tiền vào:
    # "CHUYEN TIEN" ra là chuyển cho người khác, vào là nhận từ người khác. Không bao giờ tranh nhau.
    side = rules["danh_muc"].map(dict(zip(tax["ma"], tax["nhom"]))).map({SPENDING: "ra", INCOME: "vao"}).fillna("ca_hai")
    clash = [k for k, g in side.groupby(rules["tu_khoa"]) if len(g) > 1 and sorted(g) != ["ra", "vao"]]
    if clash:
        raise CategoryError(f"từ khoá bị trùng trong bảng luật: {sorted(clash)}")
    return rules.assign(uu_tien=rules["uu_tien"].astype(int)).reset_index(drop=True)


class _Matcher:
    """Danh sách luật đã biên dịch sẵn, xếp theo thứ tự được chọn."""

    def __init__(self, entries: list[tuple[str, str, int, str]], groups: dict[str, str]):
        # entries: (từ khoá đã chuẩn hoá, danh mục, ưu tiên, nguồn)
        entries = sorted(entries, key=lambda e: (e[2], -len(e[0])))
        self._rules = [(re.compile(rf"\b{re.escape(k)}\b"), k, cat, groups[cat], src)
                       for k, cat, _p, src in entries]

    def first(self, normalized: str, direction: str):
        """Luật đầu tiên khớp mà không ngược chiều tiền."""
        for pattern, keyword, cat, group, src in self._rules:
            if not _direction_ok(direction, group):
                continue
            if pattern.search(normalized):
                return cat, src, keyword
        return None

    def first_compact(self, normalized: str, direction: str, min_len: int = COMPACT_MIN_LEN):
        """Như ``first`` nhưng chịu được MỘT chỗ ngắt dòng giữa từ khoá.

        Sao kê MB ngắt dòng cứng rồi nối bằng dấu cách, nên "STARBUCKS" thành
        "STARBU CKS". Thử nối từng cặp từ liền nhau rồi so lại có ranh giới từ.
        Không so trên chuỗi bỏ hết dấu cách: "SHOPEE" sẽ khớp nhầm "SHOPEEPAY".
        """
        tokens = normalized.split()
        compact = "".join(tokens)
        for pattern, keyword, cat, group, src in self._rules:
            k = keyword.replace(" ", "")
            if len(k) < min_len or k not in compact or not _direction_ok(direction, group):
                continue
            for i in range(len(tokens) - 1):
                variant = " ".join(tokens[:i] + [tokens[i] + tokens[i + 1]] + tokens[i + 2:])
                if pattern.search(variant):
                    return cat, src, keyword
        return None

    def first_party(self, party_compact: str, direction: str):
        """Luật theo người nhận / người chuyển (từ khoá bắt đầu bằng @)."""
        for _pattern, keyword, cat, group, src in self._rules:
            if _direction_ok(direction, group) and keyword.replace(" ", "") in party_compact:
                return cat, src, "@" + keyword
        return None


def _owner(party_norm: str, norm: str, direction: str, owners: list[str]):
    """Tự chuyển một chiều: bên kia đứng tên chủ tài khoản.

    Tiền ra chỉ xét cột người nhận: mô tả tiền ra thường có tên người chuyển (chính chủ),
    "ND NGUYEN VAN A chuyen tien" là chủ tài khoản chuyển cho người khác.
    """
    for o in owners:
        if re.search(rf"\b{re.escape(o)}\b", party_norm) or (direction == CREDIT and re.search(rf"\b{re.escape(o)} CHUYEN", norm)):
            return TRANSFER, SOURCE_OWNER, o
    return None


def _direction_ok(direction: str, group: str) -> bool:
    # Tiền ra không thể là "tiền vào"; tiền vào không thể là "chi tiêu".
    # Tích luỹ và luân chuyển đi được cả hai chiều (gửi / rút tiết kiệm).
    if direction == DEBIT:
        return group != INCOME
    return group != SPENDING


# --------------------------------------------------------------------- phân loại

def categorize(
    tx: pd.DataFrame,
    taxonomy: pd.DataFrame | None = None,
    rules: pd.DataFrame | None = None,
    user_rules: Mapping[str, str] | None = None,
    owner_names: Sequence[str] = (),
) -> pd.DataFrame:
    """Gắn danh mục cho mọi giao dịch (bảng sau ``match_transfers``).

    ``user_rules``: từ khoá → mã danh mục do người dùng đặt, ví dụ
    ``{"HIGHLANDS": "an_uong", "CHU NHA": "nha_o"}``. Luôn được ưu tiên trước.
    Từ khoá bắt đầu bằng ``@`` chỉ so với cột người nhận / người chuyển
    (``"@NGUYEN VAN A": "an_uong"``): sao kê MB ghi cả tên người gửi trong mô tả,
    nên so tên người trên mô tả dễ khớp nhầm. ``@-`` / ``@+`` giới hạn ở tiền ra /
    tiền vào (xem ``parse_party_rule``).

    Mô tả được so cùng với tên người nhận / người chuyển, nên "TAP HOA" bắt được
    cả khoản quét QR trả cho "TAP HOA CO THANH" dù mô tả không ghi gì.

    ``owner_names``: tên chủ tài khoản. Khoản ra / vào mà người bên kia đứng đúng tên này
    (hoặc tiền vào ghi "<TÊN> chuyen") là tự chuyển sang tài khoản khác của mình, kể cả khi
    chỉ có một sao kê nên ``match_transfers`` không ghép được cặp. Luật người dùng vẫn đứng trên.
    """
    tax = load_taxonomy() if taxonomy is None else taxonomy
    rules = load_rules(taxonomy=tax) if rules is None else rules
    groups = dict(zip(tax["ma"], tax["nhom"]))

    user_entries: list = []
    party_entries: dict[str | None, list] = {DEBIT: [], CREDIT: [], None: []}
    for keyword, cat in (user_rules or {}).items():
        if cat not in groups:
            raise CategoryError(f"luật người dùng '{keyword}' trỏ tới danh mục lạ '{cat}'")
        if keyword.startswith(PARTY_PREFIX):
            name, only = parse_party_rule(keyword)
            party_entries[only].append((normalize_text(name), cat, 0, SOURCE_USER))
        else:
            user_entries.append((normalize_text(keyword), cat, 0, SOURCE_USER))
    user = _Matcher(user_entries, groups)
    user_party = {k: _Matcher(v, groups) for k, v in party_entries.items()}
    builtin = _Matcher([(k, c, p, PRIORITY_SOURCE[p])
                        for k, c, p in zip(rules["tu_khoa"], rules["danh_muc"], rules["uu_tien"])], groups)

    owners = [normalize_text(n) for n in owner_names if n.strip()]
    auto = tx["transfer_status"].eq(AUTO).fillna(False).to_numpy(dtype=bool)
    cats, srcs, hits = [], [], []
    party_col = tx["counterparty"] if "counterparty" in tx.columns else pd.Series(pd.NA, index=tx.index)
    parties = party_col.fillna("").astype(str)
    for desc, party, direction, is_auto in zip(tx["description"].astype(str), parties, tx["direction"], auto):
        if is_auto:
            cats.append(TRANSFER), srcs.append(SOURCE_TRANSFER), hits.append(None)
            continue
        party_norm = normalize_text(party)
        norm = normalize_text(f"{desc} | {party}") if party else normalize_text(desc)
        party_compact = party_norm.replace(" ", "")
        # Tiền vào: tên người chuyển không nói tiền này là gì ("LUU LUONG MANH DUNG" không phải lương), nên luật có sẵn
        # so trên nội dung đã bỏ tên đó. Tiền ra thì giữ: tên cửa hàng nhận tiền ("TAP HOA CO THANH") là manh mối thật.
        text = re.sub(rf"\b{re.escape(party_norm)}\b", " ", norm) if direction == CREDIT and party_norm else norm
        found = ((party_norm and (user_party[direction].first_party(party_compact, direction)
                                  or user_party[None].first_party(party_compact, direction)))
                 or user.first(norm, direction) or _owner(party_norm, norm, direction, owners)
                 or builtin.first(text, direction) or builtin.first_compact(text, direction)
                 # tiền vào có tên người / công ty chuyển mà không luật nào khớp: đoán "nhận từ người khác", để Mai hỏi lại
                 or (direction == CREDIT and party_norm and (GIFT_IN, PRIORITY_SOURCE[3], None)))
        if found:
            cats.append(found[0]), srcs.append(found[1]), hits.append(found[2])
        else:
            cats.append(UNKNOWN_OUT if direction == DEBIT else UNKNOWN_IN)
            srcs.append(SOURCE_UNKNOWN), hits.append(None)

    out = tx.copy()
    out["category"] = pd.Series(cats, index=out.index, dtype="string")
    out["category_source"] = pd.Series(srcs, index=out.index, dtype="string")
    out["category_match"] = pd.Series(hits, index=out.index, dtype="string")
    check_categories(out, tax)
    return out


def check_categories(df: pd.DataFrame, taxonomy: pd.DataFrame | None = None) -> None:
    """Chặn mọi kết quả phân loại vi phạm hợp đồng, kèm ví dụ dòng sai."""
    tax = load_taxonomy() if taxonomy is None else taxonomy
    for col in ("category", "category_source"):
        if col not in df.columns:
            raise CategoryError(f"thiếu cột '{col}'")
        if df[col].isna().any():
            raise CategoryError(f"cột '{col}' còn ô trống — không chắc thì dùng chua_ro_chi / chua_ro_thu")

    groups = df["category"].map(dict(zip(tax["ma"], tax["nhom"])))
    unknown = groups.isna()
    if unknown.any():
        raise CategoryError(f"mã danh mục không có trong taxonomy: {sorted(set(df.loc[unknown, 'category']))}")

    wrong_way = ((df["direction"] == DEBIT) & (groups == INCOME)) | \
                ((df["direction"] == CREDIT) & (groups == SPENDING))
    if wrong_way.any():
        sample = df.loc[wrong_way, ["txn_id", "direction", "category", "description"]].head(3)
        raise CategoryError(
            f"{int(wrong_way.sum())} giao dịch bị gán danh mục ngược chiều tiền, ví dụ:\n"
            + sample.to_string(index=False)
        )

    auto = df["transfer_status"].eq(AUTO).fillna(False).astype(bool)
    if (df.loc[auto, "category"] != TRANSFER).any():
        raise CategoryError("giao dịch tự chuyển tầng auto phải giữ danh mục 'tu_chuyen'")

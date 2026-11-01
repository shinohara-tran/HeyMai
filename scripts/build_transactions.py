"""Đọc mọi file sao kê trong một thư mục → ghép cặp tự chuyển → phân loại danh mục.

    python scripts/build_transactions.py                                   # dữ liệu mẫu
    python scripts/build_transactions.py --samples data/private \\
        --out-dir data/private/processed                                   # sao kê thật của anh

Ghi ra hai file:
  transactions.csv  mọi giao dịch: schema chuẩn + cặp tự chuyển + danh mục
  transfers.csv     các cặp tự chuyển tiền kèm lý do ghép

File .csv và .xlsx đều được đọc (MB Bank xuất .xlsx).

Luật riêng của người dùng: file CSV hai cột ``tu_khoa,danh_muc`` đặt ở
``<thư mục sao kê>/user_rules.csv`` (hoặc chỉ định bằng --user-rules). Luật này
đứng trên mọi luật có sẵn, ví dụ dạy một lần "KATINAT → an_uong" là các tháng
sau tự xếp đúng. Từ khoá ``@-TEN`` / ``@+TEN`` khớp theo cột người nhận /
người chuyển (chỉ tiền ra / chỉ tiền vào) — dùng cho chuyển khoản cá nhân.

File bắt đầu bằng dấu gạch dưới (như ``_ground_truth.csv``) và ``user_rules.csv``
không bị coi là sao kê.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import pandas as pd

from vnfin import VnfinError, load_statements
from vnfin.categorize import categorize
from vnfin.recurring import detect_recurring
from vnfin.summary import suggest_keyword
from vnfin.transfers import MatchConfig, match_transfers

ROOT = Path(__file__).resolve().parents[1]
USER_RULES = "user_rules.csv"


def read_user_rules(path: Path) -> dict[str, str]:
    if not path.exists():
        return {}
    df = pd.read_csv(path, dtype=str, keep_default_na=False, encoding="utf-8-sig")
    missing = {"tu_khoa", "danh_muc"} - set(df.columns)
    if missing:
        raise VnfinError(f"{path.name} thiếu cột {sorted(missing)}")
    return dict(zip(df["tu_khoa"], df["danh_muc"]))


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--samples", type=Path, default=ROOT / "data" / "samples")
    ap.add_argument("--out-dir", type=Path, default=ROOT / "data" / "processed")
    ap.add_argument("--owner", action="append",
                    help="tên chủ tài khoản, lặp lại nếu có nhiều cách viết (mặc định: NGUYEN MINH AN)")
    ap.add_argument("--user-rules", type=Path, help=f"file luật riêng (mặc định: <samples>/{USER_RULES})")
    args = ap.parse_args()

    files = sorted(p for p in [*args.samples.glob("*.csv"), *args.samples.glob("*.xlsx")]
                   if not p.name.startswith(("_", "~$")) and p.name != USER_RULES)
    if not files:
        print(f"Không có file sao kê nào trong {args.samples}", file=sys.stderr)
        return 1

    try:
        loaded = load_statements(files)
        owners = tuple(args.owner or ["NGUYEN MINH AN"])
        matched = match_transfers(loaded.transactions, MatchConfig(owner_names=owners))
        user_rules = read_user_rules(args.user_rules or args.samples / USER_RULES)
        tx = categorize(matched.transactions, user_rules=user_rules, owner_names=owners)
    except VnfinError as exc:
        print(f"LỖI: {exc}", file=sys.stderr)
        return 1

    args.out_dir.mkdir(parents=True, exist_ok=True)
    recurring = detect_recurring(tx)
    tx = tx.assign(recurring_id=tx["txn_id"].map(recurring.membership))
    tx.to_csv(args.out_dir / "transactions.csv", index=False, encoding="utf-8-sig")
    matched.pairs.to_csv(args.out_dir / "transfers.csv", index=False, encoding="utf-8-sig")
    pd.DataFrame([{k: v for k, v in s.to_dict().items() if k not in ("txn_ids", "changes")}
                  | {"changes": "; ".join(f"{c.date}: {c.old} > {c.new}" for c in s.changes)}
                  for s in recurring.series]).to_csv(args.out_dir / "recurring.csv", index=False, encoding="utf-8-sig")

    unknown = tx["category"].isin(["chua_ro_chi", "chua_ro_thu"])
    print(loaded.summary())
    print(matched.summary())
    print(f"Phân loại: {len(tx) - int(unknown.sum())}/{len(tx)} giao dịch có danh mục"
          + (f" · {len(user_rules)} luật riêng" if user_rules else ""))
    if unknown.any():
        u = tx.loc[unknown]
        top = pd.Series([suggest_keyword(d, c, r) for d, c, r in
                         zip(u["description"], u["counterparty"], u["direction"])]).value_counts().head(5)
        print("Chưa rõ nhiều nhất (thêm vào user_rules.csv để dạy một lần):")
        for desc, n in top.items():
            print(f"  {n:>3} × {desc}")
    active = [s for s in recurring.series if s.active]
    print(f"Định kỳ: {len(recurring.series)} khoản ({len(active)} còn hoạt động), "
          f"{sum(len(s.changes) for s in recurring.series)} lần đổi mức tiền")
    for s in recurring.series:
        print(f"  {s.kind:<12} {s.name[:30]:<30} {s.count:>2} lần · lần tới {s.next_date}"
              f"{'' if s.active else ' · ĐÃ NGỪNG?'}{' · đổi giá' if s.changes else ''}")
    shown = args.out_dir.relative_to(ROOT) if args.out_dir.is_relative_to(ROOT) else args.out_dir
    print(f"\nĐã ghi {shown}/transactions.csv, transfers.csv và recurring.csv")
    return 0


if __name__ == "__main__":
    sys.exit(main())

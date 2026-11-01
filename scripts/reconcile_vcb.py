"""Đối chiếu số dư Vietcombank: cộng dồn từng giao dịch, so với cột số dư của ngân hàng.

    python scripts/reconcile_vcb.py
    python scripts/reconcile_vcb.py --no-dedup     # xem điều gì xảy ra nếu không khử trùng

Thoát với mã 1 nếu có dòng lệch.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from vnfin import VnfinError, load_statement, reconcile_balance

ROOT = Path(__file__).resolve().parents[1]


def vnd(n: int) -> str:
    return f"{n:,}".replace(",", ".") + " đ"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("file", nargs="?", type=Path, default=ROOT / "data" / "samples" / "vietcombank.csv")
    ap.add_argument("--no-dedup", action="store_true", help="giữ nguyên bản ghi trùng")
    ap.add_argument("--show", type=int, default=5, help="số dòng lệch in ra (mặc định 5)")
    args = ap.parse_args()

    try:
        frame, report = load_statement(args.file, dedup=not args.no_dedup)
        result = reconcile_balance(frame)
    except (VnfinError, ValueError) as exc:
        print(f"LỖI: {exc}", file=sys.stderr)
        return 1

    print(f"Đối chiếu số dư — {args.file.name}" + ("  [KHÔNG khử trùng]" if args.no_dedup else ""))
    print(f"  Dòng đọc được        {report.rows_read:>14}")
    print(f"  Dòng trùng đã bỏ     {report.duplicates_removed:>14}")
    print(f"  Số dư đầu kỳ suy ra  {vnd(result.opening_balance):>16}")
    print(f"  Số dư cuối kỳ        {vnd(result.closing_balance):>16}")
    mark = "✓" if result.ok else "✗"
    print(f"  Khớp                 {result.matched:>6}/{result.rows} dòng  {mark}")

    if not result.ok:
        print(f"\nDòng lệch đầu tiên (tổng {len(result.mismatches)}):")
        for r in result.mismatches.head(args.show).itertuples():
            print(f"  dòng {r.row_no + 2:>4}  {r.ref}  {r.description[:34]:<34}"
                  f"  lệch {vnd(int(r.difference)):>14}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

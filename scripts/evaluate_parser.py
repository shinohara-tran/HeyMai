"""Chấm điểm parser so với file đáp án ``_ground_truth.csv``.

    python scripts/evaluate_parser.py

Kiểm tra từng giao dịch theo (nguồn, mã tham chiếu): có mặt đủ không, số tiền,
chiều tiền và ngày có đúng không. Thoát với mã 1 nếu chưa đạt tuyệt đối.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from vnfin import VnfinError, load_statements, reconcile_balance
from vnfin.evaluation import evaluate_parser, load_ground_truth

ROOT = Path(__file__).resolve().parents[1]


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--samples", type=Path, default=ROOT / "data" / "samples")
    args = ap.parse_args()

    files = sorted(p for p in args.samples.glob("*.csv") if not p.name.startswith("_"))
    try:
        result = load_statements(files)
    except VnfinError as exc:
        print(f"LỖI: {exc}", file=sys.stderr)
        return 1

    truth = load_ground_truth(args.samples / "_ground_truth.csv")
    ev = evaluate_parser(result.transactions, truth)

    print("ĐỌC FILE")
    print("  " + result.summary().replace("\n", "\n  "))

    print("\nSO VỚI ĐÁP ÁN")
    rows = [
        ("Giao dịch trong đáp án", ev.expected),
        ("Giao dịch parser trả về", ev.parsed),
        ("Tìm thấy", ev.found),
        ("Bỏ sót", len(ev.missing)),
        ("Thừa (không có trong đáp án)", len(ev.extra)),
        ("Sai số tiền", ev.amount_mismatch),
        ("Sai chiều tiền", ev.direction_mismatch),
        ("Sai ngày", ev.date_mismatch),
    ]
    for label, value in rows:
        print(f"  {label:<30}{value:>6}")

    vcb = result.transactions[result.transactions["source"] == "VCB"]
    if not vcb.empty:
        rec = reconcile_balance(vcb)
        print(f"\nĐỐI CHIẾU SỐ DƯ VIETCOMBANK: {rec.matched}/{rec.rows} dòng khớp")

    print("\nKẾT QUẢ:", "ĐẠT ✓" if ev.perfect else "CHƯA ĐẠT ✗")
    if not ev.perfect:
        if len(ev.missing):
            print("\nBỏ sót (5 dòng đầu):\n" + ev.missing.head().to_string(index=False))
        if len(ev.extra):
            print("\nThừa (5 dòng đầu):\n" + ev.extra.head().to_string(index=False))
    return 0 if ev.perfect else 1


if __name__ == "__main__":
    sys.exit(main())

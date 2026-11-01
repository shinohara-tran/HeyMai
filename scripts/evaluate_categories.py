"""Chấm điểm bộ phân loại danh mục so với file đáp án.

    python scripts/evaluate_categories.py                    # chấm trên dev (9 tháng đầu)
    python scripts/evaluate_categories.py --show-wrong 20    # xem 20 giao dịch bị xếp sai
    python scripts/evaluate_categories.py --split test       # chấm chính thức (3 tháng cuối)

KỶ LUẬT DEV / TEST
  Phát triển và gỡ lỗi chỉ trên dev. Chỉ chạy --split test khi đã chốt xong bộ
  phân loại. Mỗi lần nhìn kết quả test rồi quay lại sửa code, tập test mất bớt
  giá trị — nó dần trở thành một phần của tập dev mà không ai nhận ra.
  Vì vậy script không cho xem giao dịch sai trên tập test.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from vnfin import VnfinError, load_statements
from vnfin.categorize import CategoryError, categorize
from vnfin.evaluation import DEV_END, evaluate_categories, load_ground_truth
from vnfin.taxonomy import load_taxonomy
from vnfin.transfers import MatchConfig, match_transfers

ROOT = Path(__file__).resolve().parents[1]


def vnd(n: int) -> str:
    return f"{int(n):,}".replace(",", ".") + " đ"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--samples", type=Path, default=ROOT / "data" / "samples")
    ap.add_argument("--split", choices=["dev", "test", "all"], default="dev")
    ap.add_argument("--show-wrong", type=int, default=0, metavar="N", help="in N giao dịch bị xếp sai (chỉ dev)")
    ap.add_argument("--owner", action="append", help="tên chủ tài khoản (mặc định: NGUYEN MINH AN)")
    args = ap.parse_args()

    if args.show_wrong and args.split != "dev":
        print("Không xem giao dịch sai trên tập test: nhìn thấy rồi sửa theo là test hết giá trị.\n"
              "Dùng --split dev để gỡ lỗi.", file=sys.stderr)
        return 2

    files = sorted(p for p in args.samples.glob("*.csv") if not p.name.startswith("_"))
    try:
        tx = load_statements(files).transactions
        tx = match_transfers(tx, MatchConfig(owner_names=tuple(args.owner or ["NGUYEN MINH AN"]))).transactions
        tax = load_taxonomy()
        out = categorize(tx, tax)
    except (VnfinError, CategoryError) as exc:
        print(f"LỖI: {exc}", file=sys.stderr)
        return 1

    ev = evaluate_categories(out, load_ground_truth(args.samples / "_ground_truth.csv"), args.split)
    names = dict(zip(tax["ma"], tax["ten"]))
    period = {"dev": f"9 tháng đầu, trước {DEV_END:%d/%m/%Y}",
              "test": f"3 tháng cuối, từ {DEV_END:%d/%m/%Y}",
              "all": "cả 12 tháng"}[args.split]

    print(f"PHÂN LOẠI DANH MỤC — tập {args.split.upper()} ({period})")
    print(f"  Giao dịch được chấm         {ev.n:>6}   (đã trừ phần tự chuyển do mô-đun ghép cặp quyết)")
    print(f"  Đúng                        {ev.correct:>6}   {ev.accuracy:>6.1%}")
    print(f"  Đúng theo số tiền                     {ev.amount_accuracy:>6.1%}   "
          f"({vnd(ev.amount_correct)} / {vnd(ev.amount_total)})")
    print(f"  Xếp 'chưa rõ'               {ev.unknown:>6}   {ev.unknown_rate:>6.1%}")
    print(f"  Đúng trên phần dám quyết             {ev.decided_accuracy:>6.1%}")
    print(f"\n  Mốc so sánh: luôn đoán danh mục phổ biến nhất → {ev.baseline_accuracy:.1%}")

    print("\nTỪNG DANH MỤC (recall = tỷ lệ giao dịch của danh mục được xếp đúng)")
    print(f"  {'Danh mục':<26}{'Số GD':>6}{'Đoán':>6}{'Đúng':>6}{'Precision':>11}{'Recall':>8}")
    for r in ev.per_category.itertuples():
        recall = "—" if r.recall != r.recall else f"{r.recall:.0%}"
        flag = "  ⚠" if r.so_luong >= 5 and r.recall == r.recall and r.recall < 0.70 else ""
        print(f"  {names.get(r.danh_muc, r.danh_muc):<26}{r.so_luong:>6}{r.du_doan:>6}{r.dung:>6}"
              f"{r.precision:>11.0%}{recall:>8}{flag}")

    if not ev.confusions.empty:
        print("\nNHẦM LẪN HAY GẶP NHẤT")
        for r in ev.confusions.head(8).itertuples():
            print(f"  {names.get(r.dap_an, r.dap_an):<24} → bị xếp vào {names.get(r.du_doan, r.du_doan):<24}"
                  f"{r.so_luong:>4} GD  {vnd(r.so_tien):>16}")

    if args.show_wrong:
        print(f"\n{args.show_wrong} GIAO DỊCH BỊ XẾP SAI ĐẦU TIÊN")
        for r in ev.wrong.head(args.show_wrong).itertuples():
            print(f"  {r.description[:44]:<44}  đáp án {r.danh_muc:<18} đoán {r.category}")

    weak = ev.weak_categories()
    verdict = "ĐẠT ✓" if ev.meets_plan() else "CHƯA ĐẠT ✗"
    print(f"\nTIÊU CHÍ PLAN (đúng ≥ 85%, không danh mục ≥ 5 GD nào dưới 70%): {verdict}")
    if not weak.empty:
        print("  Danh mục dưới 70%: " + ", ".join(names.get(m, m) for m in weak["danh_muc"]))
    if args.split == "dev":
        print("  (Đây là tập dev, dùng để phát triển. Kết quả chính thức tính trên --split test.)")
    return 0 if ev.meets_plan() else 1


if __name__ == "__main__":
    sys.exit(main())

"""Chấm điểm mô-đun ghép cặp tự chuyển tiền so với file đáp án.

    python scripts/evaluate_transfers.py
    python scripts/evaluate_transfers.py --owner "NGUYEN MINH AN"

In ra: kết quả so với tiêu chí trong plan, ảnh hưởng tới tổng chi tiêu,
bảng so sánh bật dần từng tín hiệu, và ví dụ cách hệ thống xử lý giao dịch mồi.
Thoát với mã 1 nếu chưa đạt tiêu chí.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from vnfin import VnfinError, load_statements
from vnfin.evaluation import evaluate_transfers, load_ground_truth
from vnfin.taxonomy import group_of
from vnfin.transfers import AUTO, MatchConfig, flow_totals, match_transfers

ROOT = Path(__file__).resolve().parents[1]


def vnd(n: int) -> str:
    return f"{int(n):,}".replace(",", ".") + " đ"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--samples", type=Path, default=ROOT / "data" / "samples")
    ap.add_argument("--owner", action="append",
                    help="tên chủ tài khoản (mặc định: tên trong dữ liệu mẫu, NGUYEN MINH AN)")
    args = ap.parse_args()
    owner = tuple(args.owner or ["NGUYEN MINH AN"])

    files = sorted(p for p in args.samples.glob("*.csv") if not p.name.startswith("_"))
    try:
        tx = load_statements(files).transactions
    except VnfinError as exc:
        print(f"LỖI: {exc}", file=sys.stderr)
        return 1
    truth = load_ground_truth(args.samples / "_ground_truth.csv")

    # ------------------------------------------------------------ cấu hình đầy đủ
    full = MatchConfig(owner_names=owner)
    result = match_transfers(tx, full)
    ev = evaluate_transfers(result.pairs, truth)

    print("GHÉP CẶP TỰ CHUYỂN TIỀN")
    print(f"  Cặp trong đáp án              {ev.true_pairs:>5}")
    print(f"  Ghép tự động                  {ev.auto_correct + ev.auto_wrong:>5}"
          f"   (đúng {ev.auto_correct}, nhầm {ev.auto_wrong})")
    print(f"  Cần xác nhận                  {ev.review_correct + ev.review_wrong:>5}"
          f"   (đúng {ev.review_correct}, nhầm {ev.review_wrong})")
    print(f"  Bỏ sót                        {ev.missed:>5}")
    print(f"  Cặp lệch phí tìm được         {ev.fee_pairs_found:>2}/{ev.fee_pairs}")
    print(f"  Mơ hồ (chọn giữa hoà điểm)    {ev.ambiguous:>5}")
    verdict = "ĐẠT ✓" if ev.meets_plan() else "CHƯA ĐẠT ✗"
    print(f"\n  Tầng tự động: tìm đúng {ev.recall_auto:.1%}, ghép nhầm {ev.false_rate_auto:.1%}"
          f"  → {verdict}  (tiêu chí plan: ≥ 90%, ≤ 5%)")

    # ------------------------------------------------------------ ảnh hưởng chi tiêu
    flows = flow_totals(result.transactions)
    out_truth = truth[truth["chieu"] == "chi"]
    groups = group_of(out_truth["danh_muc"])
    real_out = out_truth.loc[groups != "luan_chuyen", "so_tien"].sum()
    saving = out_truth.loc[groups == "tich_luy", "so_tien"].sum()
    spending = out_truth.loc[groups == "chi_tieu", "so_tien"].sum()
    print("\nẢNH HƯỞNG TỚI TỔNG TIỀN RA (12 tháng)")
    print(f"  Cộng thẳng mọi khoản tiền ra        {vnd(flows.gross_out):>18}")
    print(f"  Sau khi loại tự chuyển              {vnd(flows.net_out):>18}")
    print(f"  Tiền ra thật theo đáp án            {vnd(real_out):>18}   "
          f"{'khớp ✓' if flows.net_out == real_out else 'LỆCH ✗'}")
    print(f"    trong đó gửi tiết kiệm            {vnd(saving):>18}   (không phải chi tiêu)")
    print(f"    trong đó chi tiêu thật            {vnd(spending):>18}")
    print(f"  → Không loại tự chuyển thì bị đếm lố {vnd(flows.transfer_out)}, "
          f"bằng {flows.transfer_out / spending:.1%} chi tiêu thật")
    print("    (tách tiết kiệm khỏi chi tiêu là việc của bộ phân loại danh mục)")

    # ------------------------------------------------------------ bật dần từng tín hiệu
    variants = [
        ("1. Khớp tuyệt đối số tiền, cùng ngày", MatchConfig(max_fee=0, max_day_gap=0, use_source_keywords=False)),
        ("2.  + chấp nhận lệch phí", MatchConfig(max_day_gap=0, use_source_keywords=False)),
        ("3.  + tên ngân hàng/ví trong mô tả", MatchConfig(max_day_gap=0)),
        ("4.  + tên chủ tài khoản", MatchConfig(max_day_gap=0, owner_names=owner)),
        ("5.  + cho bên nhận ghi sau 1 ngày", full),
        ("6. Như 5 nhưng ghép tham lam", MatchConfig(owner_names=owner, assignment="greedy")),
    ]
    print("\nBẬT DẦN TỪNG TÍN HIỆU (tính mọi cặp được ghép, kể cả cần xác nhận)")
    print(f"  {'Cấu hình':<38}{'Đúng':>5}{'Nhầm':>6}{'Sót':>5}{'Hoà':>5}{'Tự động':>9}{'Precision':>11}{'Recall':>8}")
    for name, cfg in variants:
        r = match_transfers(tx, cfg)
        e = evaluate_transfers(r.pairs, truth)
        auto = int((r.pairs["status"] == AUTO).sum())
        print(f"  {name:<38}{e.correct:>5}{e.predicted - e.correct:>6}{e.missed:>5}{e.ambiguous:>5}"
              f"{auto:>9}{e.precision:>11.1%}{e.recall:>8.1%}")
    print("  Hoà = số cặp được chọn giữa các ứng viên ngang điểm: đúng hay sai lúc đó là do may.")

    # ------------------------------------------------------------ ví dụ giao dịch mồi
    cand = result.candidates
    chosen = set(zip(result.pairs["debit_txn_id"], result.pairs["credit_txn_id"]))
    contested = cand.groupby("credit_txn_id").filter(lambda g: len(g) > 1)
    if not contested.empty:
        print("\nVÍ DỤ: MỘT KHOẢN NHẬN, NHIỀU KHOẢN CHUYỂN CÙNG SỐ TIỀN CÙNG NGÀY")
        for cid, g in list(contested.groupby("credit_txn_id", sort=False))[:2]:
            first = g.iloc[0]
            print(f"\n  {first.credit_time:%d/%m/%Y}  {first.to_source} nhận {vnd(first.amount_received)}"
                  f"  «{first.credit_description}»")
            for row in g.sort_values("score", ascending=False).itertuples():
                mark = "✓ chọn" if (row.debit_txn_id, row.credit_txn_id) in chosen else "  bỏ  "
                print(f"    {mark}  {row.score:>2} điểm  «{row.debit_description}»")
                print(f"                      {row.evidence}")

    return 0 if ev.meets_plan() else 1


if __name__ == "__main__":
    sys.exit(main())

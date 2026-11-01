"""Chạy toàn bộ pipeline trên dữ liệu mẫu và chấm với file đáp án."""

from vnfin import load_statement, load_statements, reconcile_balance
from vnfin.categorize import categorize
from vnfin.evaluation import DEV_END, evaluate_categories, evaluate_parser, evaluate_transfers, load_ground_truth
from vnfin.schema import COLUMN_NAMES
from vnfin.transfers import MatchConfig, flow_totals, match_transfers

from .conftest import SAMPLES


def test_parser_khop_tuyet_doi_voi_dap_an(sample_files):
    result = load_statements(sample_files)
    ev = evaluate_parser(result.transactions, load_ground_truth(SAMPLES / "_ground_truth.csv"))
    assert ev.perfect, (
        f"thiếu {len(ev.missing)}, thừa {len(ev.extra)}, sai tiền {ev.amount_mismatch}, "
        f"sai chiều {ev.direction_mismatch}, sai ngày {ev.date_mismatch}"
    )


def test_so_du_vietcombank_khop_moi_dong():
    df, _ = load_statement(SAMPLES / "vietcombank.csv")
    result = reconcile_balance(df)
    assert result.ok, result.mismatches.head().to_string()


def test_khong_khu_trung_thi_so_du_lech():
    """Bằng chứng khử trùng là cần thiết, không phải làm cho có."""
    df, report = load_statement(SAMPLES / "vietcombank.csv", dedup=False)
    assert report.duplicates_removed == 0
    assert not reconcile_balance(df).ok


def test_ket_qua_dung_schema_va_khong_trung_ma(sample_files):
    tx = load_statements(sample_files).transactions
    assert list(tx.columns) == COLUMN_NAMES
    assert tx["txn_id"].is_unique
    assert set(tx["source"]) == {"VCB", "TCB", "MOMO"}
    assert tx["timestamp"].is_monotonic_increasing
    # chỉ Vietcombank là thiếu giờ
    assert set(tx.loc[~tx["has_time"], "source"]) == {"VCB"}


# ------------------------------------------------------------------ ghép cặp tự chuyển

def test_ghep_cap_dat_tieu_chi_plan(sample_files):
    tx = load_statements(sample_files).transactions
    truth = load_ground_truth(SAMPLES / "_ground_truth.csv")
    ev = evaluate_transfers(match_transfers(tx, MatchConfig(owner_names=("NGUYEN MINH AN",))).pairs, truth)
    assert ev.meets_plan(), f"tìm đúng {ev.recall_auto:.1%}, ghép nhầm {ev.false_rate_auto:.1%}"
    assert ev.fee_pairs_found == ev.fee_pairs
    assert ev.ambiguous == 0, "kết quả không được dựa vào may khi hoà điểm"


def test_loai_tu_chuyen_xong_tong_tien_ra_khop_dap_an(sample_files):
    tx = load_statements(sample_files).transactions
    truth = load_ground_truth(SAMPLES / "_ground_truth.csv")
    flows = flow_totals(match_transfers(tx, MatchConfig(owner_names=("NGUYEN MINH AN",))).transactions)
    real = truth[(truth["chieu"] == "chi") & (truth["danh_muc"] != "tu_chuyen")]["so_tien"].sum()
    assert flows.net_out == real


# ------------------------------------------------------------------ phân loại

def test_pipeline_chay_tron_tu_file_den_danh_muc(sample_files):
    tx = load_statements(sample_files).transactions
    tx = match_transfers(tx, MatchConfig(owner_names=("NGUYEN MINH AN",))).transactions
    out = categorize(tx)
    truth = load_ground_truth(SAMPLES / "_ground_truth.csv")
    dev, test = evaluate_categories(out, truth, "dev"), evaluate_categories(out, truth, "test")
    transfers = int(out["category"].eq("tu_chuyen").sum())
    assert dev.n + test.n + transfers == len(out)


def test_tap_test_co_cua_hang_chua_tung_xuat_hien_o_dev(sample_files):
    """Bảo đảm tập test vẫn đo khả năng tổng quát hoá, không chỉ khả năng học thuộc."""
    import re
    from vnfin.text import normalize_text
    tx = load_statements(sample_files).transactions
    words = lambda s: set(re.sub(r"[^A-Z ]", " ", normalize_text(s)).split())
    dev_words = set().union(*tx.loc[tx["timestamp"] < DEV_END, "description"].map(words))
    test_only = set().union(*tx.loc[tx["timestamp"] >= DEV_END, "description"].map(words)) - dev_words
    assert len(test_only) >= 10


def test_bo_phan_loai_khong_tut_diem(sample_files):
    """Chốt chặn hồi quy: dev gần tuyệt đối, test không tụt dưới mức đã đo (77,5%)."""
    tx = load_statements(sample_files).transactions
    tx = match_transfers(tx, MatchConfig(owner_names=("NGUYEN MINH AN",))).transactions
    out = categorize(tx)
    truth = load_ground_truth(SAMPLES / "_ground_truth.csv")
    dev, test = evaluate_categories(out, truth, "dev"), evaluate_categories(out, truth, "test")
    assert dev.accuracy >= 0.95
    assert test.accuracy >= 0.75
    assert test.decided_accuracy >= 0.95, "khi đã dám quyết thì phải gần như luôn đúng"

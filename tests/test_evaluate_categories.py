import pandas as pd
import pytest

from vnfin.evaluation import evaluate_categories, split_mask

DEV, TEST = "2026-03-01", "2026-08-01"

# (mã, ngày, số tiền, chiều, đáp án, dự đoán, nguồn quyết định)
ROWS = [
    ("A", DEV, 100_000, "debit", "an_uong", "an_uong", "merchant"),
    ("B", DEV, 100_000, "debit", "an_uong", "an_uong", "merchant"),
    ("C", DEV, 3_500_000, "debit", "nha_o", "mua_sam", "merchant"),    # sai, khoản to
    ("D", DEV, 50_000, "debit", "di_chuyen", "chua_ro_chi", "unknown"),
    ("E", DEV, 15_000_000, "credit", "luong", "luong", "keyword"),
    ("F", DEV, 1_000_000, "debit", "tu_chuyen", "tu_chuyen", "transfer"),  # không chấm
    ("G", TEST, 200_000, "debit", "an_uong", "giai_tri", "merchant"),
    ("H", TEST, 80_000, "debit", "di_chuyen", "di_chuyen", "merchant"),
]


@pytest.fixture
def data():
    cat = pd.DataFrame({
        "txn_id": [f"VCB:{r[0]}" for r in ROWS],
        "timestamp": pd.to_datetime([r[1] for r in ROWS]),
        "description": [f"GD {r[0]}" for r in ROWS],
        "amount": pd.array([r[2] for r in ROWS], dtype="Int64"),
        "direction": [r[3] for r in ROWS],
        "category": [r[5] for r in ROWS],
        "category_source": [r[6] for r in ROWS],
    })
    truth = pd.DataFrame({
        "source": "VCB", "ref": [r[0] for r in ROWS],
        "danh_muc": [r[4] for r in ROWS], "chieu": ["chi" if r[3] == "debit" else "thu" for r in ROWS],
    })
    return cat, truth


def test_khong_cham_phan_tu_chuyen_va_tach_dung_dev(data):
    ev = evaluate_categories(*data, split="dev")
    assert ev.n == 5                       # A B C D E, không có F (tự chuyển) và G H (test)
    assert ev.correct == 3


def test_chua_ro_tinh_la_sai_nhung_khong_tinh_vao_phan_dam_quyet(data):
    ev = evaluate_categories(*data, split="dev")
    assert ev.unknown == 1
    assert ev.accuracy == pytest.approx(3 / 5)
    assert ev.decided_accuracy == pytest.approx(3 / 4)


def test_do_chinh_xac_theo_so_tien(data):
    """Xếp sai tiền nhà kéo điểm theo tiền xuống mạnh dù chỉ là một giao dịch."""
    ev = evaluate_categories(*data, split="dev")
    assert ev.amount_total == 18_750_000
    assert ev.amount_correct == 15_200_000
    assert ev.amount_accuracy < ev.accuracy + 0.25


def test_recall_tung_danh_muc_va_nham_lan(data):
    ev = evaluate_categories(*data, split="dev")
    pc = ev.per_category.set_index("danh_muc")
    assert pc.loc["an_uong", "recall"] == 1.0
    assert pc.loc["nha_o", "recall"] == 0.0
    top = ev.confusions.iloc[0]
    assert {top["dap_an"], top["du_doan"]} in ({"nha_o", "mua_sam"}, {"di_chuyen", "chua_ro_chi"})


def test_moc_so_sanh_hoc_tu_dev_ap_cho_test(data):
    """Tiền ra phổ biến nhất ở dev là ăn uống: đoán bừa thế thì test đúng 1/2."""
    ev = evaluate_categories(*data, split="test")
    assert ev.n == 2
    assert ev.baseline_accuracy == pytest.approx(0.5)


def test_tieu_chi_plan_bo_qua_danh_muc_qua_it_giao_dich(data):
    ev = evaluate_categories(*data, split="dev")
    assert not ev.meets_plan()                         # 60% < 85%
    assert ev.weak_categories(min_support=5).empty     # mỗi danh mục chỉ 1–2 GD: không xét
    assert "nha_o" in set(ev.weak_categories(min_support=1)["danh_muc"])


def test_ten_tap_khong_hop_le():
    with pytest.raises(ValueError):
        split_mask(pd.Series(pd.to_datetime([DEV])), "train")

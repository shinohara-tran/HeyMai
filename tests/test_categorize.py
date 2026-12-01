"""Test HỢP ĐỒNG của bộ phân loại.

Những test này phải vẫn xanh khi viết thêm các tầng phân loại:
chúng chỉ kiểm tra quy tắc, không kiểm tra độ chính xác.
"""

import pandas as pd
import pytest

from vnfin import load_statements
from vnfin.categorize import CategoryError, categorize, check_categories
from vnfin.transfers import MatchConfig, match_transfers

from .conftest import MOMO_HEADER, VCB_HEADER, csv_file


@pytest.fixture
def tx():
    vcb = csv_file(
        VCB_HEADER,
        "05/10/2025,FT1,LUONG THANG 10/2025 CTY TNHH ABC,15.500.000,30.000.000",
        "06/10/2025,FT2,CHUYEN TIEN GD 1 NAP VI MOMO,-1.000.000,29.000.000",
        "07/10/2025,FT3,GUI TIET KIEM ONLINE KY HAN 6 THANG,-1.500.000,27.500.000",
    )
    momo = csv_file(
        MOMO_HEADER,
        '06-10-2025 14:00,MM1,Nhan tien,Nap Tien Tu The Vietcombank,"+1,000,000d",Thanh cong',
        '06-10-2025 15:00,MM2,Thanh toan,Thanh Toan Highlands Coffee,"-45,000d",Thanh cong',
    )
    raw = load_statements([vcb, momo]).transactions
    return match_transfers(raw, MatchConfig(owner_names=("NGUYEN MINH AN",))).transactions


# ------------------------------------------------------------------ hợp đồng đầu ra

def test_them_hai_cot_khong_o_trong(tx):
    out = categorize(tx)
    assert {"category", "category_source"} <= set(out.columns)
    assert out["category"].notna().all() and out["category_source"].notna().all()
    assert len(out) == len(tx)


def test_tu_chuyen_luon_la_tu_chuyen(tx):
    out = categorize(tx).set_index("txn_id")
    assert out.loc["VCB:FT2", "category"] == "tu_chuyen"
    assert out.loc["MOMO:MM1", "category"] == "tu_chuyen"
    assert out.loc["VCB:FT2", "category_source"] == "transfer"


def test_ket_qua_qua_duoc_buoc_kiem_tra(tx):
    check_categories(categorize(tx))


# ------------------------------------------------------------------ chốt chặn

def _with(tx, txn_id, category):
    out = categorize(tx)
    out.loc[out["txn_id"] == txn_id, "category"] = category
    return out


def test_chan_ma_danh_muc_khong_co_trong_taxonomy(tx):
    with pytest.raises(CategoryError, match="không có trong taxonomy"):
        check_categories(_with(tx, "MOMO:MM2", "ca_phe"))


@pytest.mark.parametrize("txn_id, category", [
    ("MOMO:MM2", "luong"),     # tiền ra không thể là lương
    ("VCB:FT1", "an_uong"),    # tiền vào không thể là ăn uống
])
def test_chan_danh_muc_nguoc_chieu_tien(tx, txn_id, category):
    with pytest.raises(CategoryError, match="ngược chiều"):
        check_categories(_with(tx, txn_id, category))


def test_tich_luy_di_duoc_ca_hai_chieu(tx):
    """Gửi tiết kiệm là tiền ra, rút tiết kiệm là tiền vào — đều là tích luỹ."""
    check_categories(_with(tx, "VCB:FT3", "tiet_kiem"))
    check_categories(_with(tx, "VCB:FT1", "tiet_kiem"))


def test_chan_ghi_de_len_tu_chuyen(tx):
    with pytest.raises(CategoryError, match="tu_chuyen"):
        check_categories(_with(tx, "VCB:FT2", "chuyen_nguoi_khac"))


def test_chan_o_trong(tx):
    out = categorize(tx)
    out.loc[out["txn_id"] == "MOMO:MM2", "category"] = pd.NA
    with pytest.raises(CategoryError, match="ô trống"):
        check_categories(out)


# ------------------------------------------------------------------ hành vi bộ phân loại

import importlib.util
from pathlib import Path

from vnfin.categorize import load_rules
from vnfin.text import normalize_text

ROOT = Path(__file__).resolve().parents[1]


def _one(desc, amount="-45,000d", kind="Thanh toan", **kwargs):
    momo = csv_file(MOMO_HEADER, f'06-10-2025 15:00,MM9,{kind},{desc},"{amount}",Thanh cong')
    tx = match_transfers(load_statements([momo]).transactions, MatchConfig()).transactions
    return categorize(tx, **kwargs).iloc[0]


def _rules(*rows):
    return load_rules_from(pd.DataFrame(rows, columns=["tu_khoa", "danh_muc", "uu_tien"]))


def load_rules_from(df, tmp=ROOT / ".pytest_rules.csv"):
    df.to_csv(tmp, index=False, encoding="utf-8")
    try:
        return load_rules(tmp)
    finally:
        tmp.unlink()


def test_cua_hang_da_biet():
    r = _one("Thanh Toan Highlands Coffee")
    assert (r["category"], r["category_source"], r["category_match"]) == ("an_uong", "merchant", "HIGHLANDS COFFEE")


def test_tu_khoa_theo_nghia_doan_duoc_cua_hang_chua_gap():
    r = _one("Thanh Toan Nha Thuoc Minh Chau")
    assert (r["category"], r["category_source"], r["category_match"]) == ("suc_khoe", "keyword", "NHA THUOC")


def test_cung_muc_uu_tien_thi_tu_khoa_dai_hon_thang():
    rules = _rules(("BAO", "bao_hiem", "2"), ("BAO CAO", "hoc_tap", "2"))
    assert _one("Mua Bao Cao", rules=rules)["category"] == "hoc_tap"


def test_uu_tien_cao_hon_thang_du_tu_khoa_ngan_hon():
    rules = _rules(("RAT DAI LA DAI", "mua_sam", "2"), ("VIP", "giai_tri", "1"))
    assert _one("Rat Dai La Dai Vip", rules=rules)["category"] == "giai_tri"


def test_luat_nguoc_chieu_tien_bi_bo_qua():
    """Hoàn tiền ở Circle K là tiền vào: không thể là ăn uống."""
    r = _one("Hoan Tien Mua Hang Circle K", amount="+45,000d", kind="Hoan tien")
    assert r["category"] == "hoan_tien"


def test_khong_luat_nao_khop_thi_chua_ro_theo_chieu_tien():
    assert _one("Thanh Toan Xyzabc")["category"] == "chua_ro_chi"
    assert _one("Nhan Xyzabc", amount="+45,000d", kind="Nhan tien")["category"] == "chua_ro_thu"


def test_luat_nguoi_dung_dung_tren_tat_ca():
    r = _one("Thanh Toan Highlands Coffee", user_rules={"Highlands": "giai_tri"})
    assert (r["category"], r["category_source"]) == ("giai_tri", "user_rule")


def test_luat_nguoi_dung_nguoc_chieu_tien_bi_bo_qua():
    r = _one("Hoan Tien Highlands Coffee", amount="+45,000d", kind="Hoan tien",
             user_rules={"HIGHLANDS": "an_uong"})
    assert r["category"] == "hoan_tien"


def test_luat_nguoi_dung_tro_toi_danh_muc_la_thi_bao_loi():
    with pytest.raises(CategoryError, match="danh mục lạ"):
        _one("Thanh Toan Highlands", user_rules={"HIGHLANDS": "ca_phe"})


@pytest.mark.parametrize("rows, problem", [
    ([("CAFE", "an_uong", "2"), ("cafe", "giai_tri", "2")], "trùng"),
    ([("CAFE", "ca_phe", "2")], "không có trong taxonomy"),
    ([("CAFE", "an_uong", "5")], "uu_tien"),
])
def test_bang_luat_sai_bi_tu_choi(rows, problem):
    with pytest.raises(CategoryError, match=problem):
        _rules(*rows)


# ------------------------------------------------------------------ chống rò rỉ

def test_khong_ten_cua_hang_nao_cua_3_thang_cuoi_nam_trong_luat_hay_code():
    """Bảo đảm điểm trên tập test không đến từ việc chép tên cửa hàng của tập test.

    Từ khoá chung như MART hay TAXI vẫn được phép: thứ bị cấm là TÊN cửa hàng.
    """
    spec = importlib.util.spec_from_file_location("gen", ROOT / "data/generator/gen_statements.py")
    gen = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(gen)
    banned = {normalize_text(m) for names in gen.NEW_MERCHANTS.values() for m in names}

    rules_text = " | ".join(load_rules()["tu_khoa"])
    code_text = normalize_text((ROOT / "src/vnfin/categorize.py").read_text(encoding="utf-8"))
    leaked = sorted(m for m in banned if m in rules_text or m in code_text)
    assert not leaked, f"tên cửa hàng của tập test bị đưa vào luật: {leaked}"


def test_sao_ke_that_khong_bao_gio_len_git():
    ignore = (ROOT / ".gitignore").read_text(encoding="utf-8").splitlines()
    assert "data/private/*" in ignore
    assert "!data/private/README.md" in ignore


@pytest.mark.parametrize("desc, expected", [
    ("Rut tien mat tai ATM 0123", "tien_mat"),
    ("ATM WDL 12345 HN", "tien_mat"),
    ("Phi duy tri tai khoan thang 10", "phi_ngan_hang"),
    ("Thu phi SMS Banking T10", "phi_ngan_hang"),
    ("Phi quan ly tai khoan", "phi_ngan_hang"),
    ("Phi quan ly chung cu T10", "nha_o"),
    ("Thu phi VAT dich vu SMS", "phi_ngan_hang"),
    ("PHI DV QUAN LY TK", "phi_ngan_hang"),
])
def test_rut_tien_mat_va_phi_ngan_hang_co_danh_muc_rieng(desc, expected):
    assert _one(desc)["category"] == expected


def test_tien_vao_tu_atm_khong_bi_xep_vao_rut_tien_mat():
    r = _one("Nop tien mat tai ATM", amount="+500,000d", kind="Nhan tien")
    assert r["category"] != "tien_mat"


# ------------------------------------------------------------------ sao kê thật: tự chuyển một chiều, tiền vào từ người khác

def test_ten_chu_tai_khoan_la_tu_chuyen_va_tien_vao_tu_nguoi_khac():
    vcb = csv_file(
        VCB_HEADER,
        "05/10/2025,FT1,NGUYEN MINH AN chuyen tien,2.000.000,2.000.000",          # chính chủ từ ngân hàng khác
        "06/10/2025,FT2,TRAN THI B chuyen tien,150.000,2.150.000",                # người khác chuyển tới
        "07/10/2025,FT3,ND NGUYEN MINH AN chuyen tien cho ban,-100.000,2.050.000",  # chính chủ chuyển đi: không phải tự chuyển
        "08/10/2025,FT4,Thanh toan lai thang 10/2025,19,2.050.019",
    )
    raw = match_transfers(load_statements([vcb]).transactions).transactions
    out = categorize(raw, owner_names=["Nguyễn Minh An"]).set_index("txn_id")["category"]
    assert out["VCB:FT1"] == "tu_chuyen"
    assert out["VCB:FT2"] == "nhan_tu_nguoi_khac"
    assert out["VCB:FT3"] == "chuyen_nguoi_khac"
    assert out["VCB:FT4"] == "thu_nhap_phu"


def test_tu_khoa_trung_chi_duoc_khi_tach_chieu_tien():
    from vnfin.categorize import load_rules
    from vnfin.taxonomy import load_taxonomy
    import io
    bad = io.StringIO("tu_khoa,danh_muc,uu_tien\nABC,an_uong,2\nABC,tiet_kiem,2\n")
    with pytest.raises(CategoryError, match="trùng"):
        load_rules(bad, load_taxonomy())


def test_tien_vao_ten_nguoi_chuyen_khong_bi_doc_thanh_tu_khoa():
    """Tên người chuyển "LUU LUONG MANH DUNG" không phải lương; tiền vào có tên người mà không luật nào khớp
    thì đoán "nhận từ người khác" (nguồn "type" để Mai hỏi lại), không để "chưa rõ"."""
    base = dict(source="MB", transfer_status=pd.NA, has_time=True, row_no=0, balance_after=pd.NA, counterparty_bank="MB")
    tx = pd.DataFrame([
        dict(base, txn_id="MB:1", description="LUU LUONG MANH DUNG QR chuyen tien", counterparty="LUU LUONG MANH DUNG",
             direction="credit", amount=500_000, signed_amount=500_000),
        dict(base, txn_id="MB:2", description="mozamoza. TU: PHAN VAN BINH", counterparty="PHAN VAN BINH",
             direction="credit", amount=200_000, signed_amount=200_000),
        dict(base, txn_id="MB:3", description="LUONG THANG 11 CTY ABC", counterparty="CONG TY ABC",
             direction="credit", amount=9_000_000, signed_amount=9_000_000),
        dict(base, txn_id="MB:4", description="ZaloPay-CASHOUT-O5CO7KFDQ9J2-B2C", counterparty=pd.NA,
             direction="credit", amount=100_000, signed_amount=100_000),
    ])
    out = categorize(tx).set_index("txn_id")
    assert out.loc["MB:1", "category"] == "nhan_tu_nguoi_khac" and out.loc["MB:1", "category_source"] == "type"
    assert out.loc["MB:2", "category"] == "nhan_tu_nguoi_khac"
    assert out.loc["MB:3", "category"] == "luong", "lương ghi trong nội dung vẫn nhận ra"
    assert out.loc["MB:4", "category"] == "tu_chuyen", "rút từ ví điện tử về tài khoản mình là tự chuyển"

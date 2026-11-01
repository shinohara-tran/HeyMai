import pytest

from vnfin import load_statements
from vnfin.text import has_phrase, normalize_text
from vnfin.transfers import AUTO, REVIEW, MatchConfig, flow_totals, match_transfers

from .conftest import MOMO_HEADER, TCB_HEADER, VCB_HEADER, csv_file

OWNER = MatchConfig(owner_names=("NGUYEN MINH AN",))


def vcb(*rows):
    """Dòng VCB: (ngày, mã, mô tả, số tiền). Số dư không dùng ở đây nên để cố định."""
    return csv_file(VCB_HEADER, *(f"{d},{r},{desc},{amt},50.000.000" for d, r, desc, amt in rows))


def tcb(*rows):
    """Dòng TCB: (ngày giờ, mã, mô tả, ghi nợ, ghi có)."""
    return csv_file(TCB_HEADER, *(f'{t},{r},{desc},"{dr}","{cr}"' for t, r, desc, dr, cr in rows))


def momo(*rows):
    """Dòng MoMo: (thời gian, mã, loại, mô tả, số tiền có dấu)."""
    return csv_file(MOMO_HEADER, *(f'{t},{r},{k},{desc},"{amt}",Thanh cong' for t, r, k, desc, amt in rows))


def run(*files, config=OWNER):
    return match_transfers(load_statements(files).transactions, config)


def pairs_of(result):
    return set(zip(result.pairs["debit_txn_id"], result.pairs["credit_txn_id"]))


NAP_VCB = ("05/10/2025", "FT1", "CHUYEN TIEN GD 1 NAP VI MOMO", "-1.000.000")
NAP_MOMO = ("05-10-2025 14:00", "MM1", "Nhan tien", "Nap tien tu the Vietcombank", "+1,000,000d")


# ------------------------------------------------------------------ văn bản

def test_chuan_hoa_bo_dau_viet_hoa_gop_khoang_trang():
    assert normalize_text("Nạp tiền từ  Vietcombank") == "NAP TIEN TU VIETCOMBANK"
    assert normalize_text("Đồng") == "DONG"


def test_khop_cum_tu_tron_ven_khong_khop_mot_phan_tu():
    assert has_phrase("NAP VI MOMO", "MOMO")
    assert not has_phrase("MOMOSHOP", "MOMO")


# ------------------------------------------------------------------ ghép cơ bản

def test_nap_vi_co_bang_chung_thi_ghep_tu_dong_kem_ly_do():
    r = run(vcb(NAP_VCB), momo(NAP_MOMO))
    assert pairs_of(r) == {("VCB:FT1", "MOMO:MM1")}
    pair = r.pairs.iloc[0]
    assert pair["status"] == AUTO
    assert "bên chuyển nhắc tới MoMo" in pair["evidence"]
    assert "bên nhận nhắc tới Vietcombank" in pair["evidence"]


def test_bang_tong_tien_ra_khong_tinh_tien_tu_chuyen():
    r = run(vcb(NAP_VCB, ("06/10/2025", "FT2", "TIEN NHA", "-3.500.000")), momo(NAP_MOMO))
    flows = flow_totals(r.transactions)
    assert flows.gross_out == 4_500_000
    assert flows.net_out == 3_500_000


# ------------------------------------------------------------------ số tiền

@pytest.mark.parametrize("received, matched", [
    ("+998,900d", True),     # bị trừ 1.100đ phí
    ("+980,000d", False),    # lệch 20.000đ: vượt mức phí
    ("+1,001,000d", False),  # bên nhận nhiều hơn bên chuyển: vô lý
])
def test_chenh_lech_so_tien(received, matched):
    r = run(vcb(NAP_VCB), momo(("05-10-2025 14:00", "MM1", "Nhan tien", "Nap tien tu the Vietcombank", received)))
    assert bool(len(r.pairs)) is matched


def test_hoan_tien_khong_bao_gio_la_ben_nhan():
    r = run(vcb(NAP_VCB), momo(("05-10-2025 14:00", "MM1", "Hoan tien", "Hoan tien Grab", "+1,000,000d")))
    assert r.pairs.empty
    assert r.candidates.empty


# ------------------------------------------------------------------ thời gian

def test_ben_nhan_ghi_sau_mot_ngay_van_ghep_duoc():
    late = ("06-10-2025 00:15", "MM1", "Nhan tien", "Nap tien tu the Vietcombank", "+1,000,000d")
    r = run(vcb(NAP_VCB), momo(late))
    assert pairs_of(r) == {("VCB:FT1", "MOMO:MM1")}
    assert "bên nhận ghi sau 1 ngày" in r.pairs.iloc[0]["evidence"]
    assert run(vcb(NAP_VCB), momo(late), config=MatchConfig(max_day_gap=0)).pairs.empty


def test_tien_khong_the_den_truoc_khi_di():
    early = ("04-10-2025 14:00", "MM1", "Nhan tien", "Nap tien tu the Vietcombank", "+1,000,000d")
    assert run(vcb(NAP_VCB), momo(early)).pairs.empty


@pytest.mark.parametrize("arrive, matched", [("05-10-2025 10:20", True), ("05-10-2025 13:00", False)])
def test_hai_ben_deu_co_gio_thi_dung_cua_so_phut(arrive, matched):
    """Dùng được cột has_time từ bước parser: chỉ so phút khi CẢ HAI bên có giờ."""
    r = run(
        tcb(("2025-10-05 10:00:00", "TCB1", "CHUYEN TIEN GD 77", "1,000,000", "")),
        momo((arrive, "MM1", "Nhan tien", "Nhan tien", "+1,000,000d")),
        config=MatchConfig(),
    )
    assert bool(len(r.pairs)) is matched
    if matched:
        assert r.pairs.iloc[0]["status"] == AUTO          # giờ sát nhau là bằng chứng mạnh
        assert "cách nhau 20 phút" in r.pairs.iloc[0]["evidence"]


# ------------------------------------------------------------------ bằng chứng

def test_mo_ta_mau_thuan_voi_nguon_thi_loai_du_co_ten_chu_tai_khoan():
    """'NAP VI MOMO' không thể là tiền vào Techcombank."""
    r = run(vcb(("05/10/2025", "FT1", "NAP VI MOMO NGUYEN MINH AN", "-1.000.000")),
            tcb(("2025-10-05 14:00:00", "TCB1", "CK DEN NGUYEN MINH AN", "", "1,000,000")))
    assert r.pairs.empty


def test_ten_chu_tai_khoan_co_dau_van_khop():
    r = run(vcb(("05/10/2025", "FT1", "CK TK 1903 NGUYEN MINH AN", "-1.000.000")),
            tcb(("2025-10-05 14:00:00", "TCB1", "CK DEN NGUYEN MINH AN", "", "1,000,000")),
            config=MatchConfig(owner_names=("Nguyễn Minh An",)))
    assert r.pairs.iloc[0]["status"] == AUTO


def test_giao_dich_moi_khong_bi_ghep_va_van_tinh_la_chi_tieu():
    r = run(
        vcb(("05/10/2025", "FT1", "CHUYEN TIEN GD 1 NAP VI MOMO", "-1.500.000"),
            ("05/10/2025", "FT2", "CHUYEN TIEN GD 2 NGUYEN VAN AN", "-1.500.000")),
        momo(("05-10-2025 14:00", "MM1", "Nhan tien", "Nap tien tu the Vietcombank", "+1,500,000d")),
    )
    assert pairs_of(r) == {("VCB:FT1", "MOMO:MM1")}
    assert not r.pairs.iloc[0]["ambiguous"]
    assert flow_totals(r.transactions).net_out == 1_500_000    # khoản cho bạn vẫn là chi tiêu


# ------------------------------------------------------------------ hai tầng

def test_chi_khop_tien_va_ngay_thi_can_xac_nhan_va_van_tinh_la_chi_tieu():
    r = run(vcb(("05/10/2025", "FT1", "CHUYEN TIEN GD 1", "-500.000")),
            tcb(("2025-10-05 14:00:00", "TCB1", "CK DEN", "", "500,000")),
            config=MatchConfig())
    assert r.pairs.iloc[0]["status"] == REVIEW
    assert flow_totals(r.transactions).transfer_out == 0      # chưa xác nhận thì không xoá tiền


def test_hoa_diem_bi_danh_dau_mo_ho():
    r = run(vcb(("05/10/2025", "FT1", "CHUYEN TIEN GD 1", "-500.000"),
                ("05/10/2025", "FT2", "CHUYEN TIEN GD 2", "-500.000")),
            tcb(("2025-10-05 14:00:00", "TCB1", "CK DEN", "", "500,000")),
            config=MatchConfig())
    assert len(r.pairs) == 1
    assert r.pairs.iloc[0]["ambiguous"]


def test_moi_giao_dich_chi_thuoc_mot_cap():
    r = run(vcb(NAP_VCB), momo(NAP_MOMO, ("05-10-2025 16:00", "MM2", "Nhan tien",
                                          "Nap tien tu the Vietcombank", "+1,000,000d")))
    assert len(r.pairs) == 1
    assert r.transactions["transfer_id"].notna().sum() == 2


# ------------------------------------------------------------------ tối ưu vs tham lam

def test_tham_lam_chiem_cho_cap_dung_con_toi_uu_thi_khong():
    """Hai lần nạp ví cùng số tiền vào hai ngày liền nhau.

    Cặp điểm cao nhất (FT1 ngày 5 – MM1 ngày 6, nhiều bằng chứng nhưng lệch ngày)
    lại là cặp sai. Tham lam lấy nó trước, thế là FT2 và MM2 không còn ai để ghép.
    Ghép tối ưu chọn hai cặp cùng ngày, tổng điểm cao hơn, và đúng.
    """
    files = lambda: (
        vcb(("05/10/2025", "FT1", "CHUYEN TIEN NAP VI MOMO NGUYEN MINH AN", "-1.000.000"),
            ("06/10/2025", "FT2", "CHUYEN TIEN GD 222", "-1.000.000")),
        momo(("06-10-2025 09:00", "MM1", "Nhan tien", "Nap tien tu the Vietcombank Nguyen Minh An", "+1,000,000d"),
             ("05-10-2025 20:00", "MM2", "Nhan tien", "Nap tien", "+1,000,000d")),
    )
    greedy = run(*files(), config=MatchConfig(owner_names=("NGUYEN MINH AN",), assignment="greedy"))
    optimal = run(*files())
    assert pairs_of(greedy) == {("VCB:FT1", "MOMO:MM1")}
    assert pairs_of(optimal) == {("VCB:FT1", "MOMO:MM2"), ("VCB:FT2", "MOMO:MM1")}


# ------------------------------------------------------------------ biên

def test_khong_co_ung_vien_nao():
    r = run(vcb(("05/10/2025", "FT1", "TIEN NHA", "-3.500.000")))
    assert r.pairs.empty
    assert r.transactions["transfer_id"].isna().all()
    assert list(r.transactions.columns[-2:]) == ["transfer_id", "transfer_status"]

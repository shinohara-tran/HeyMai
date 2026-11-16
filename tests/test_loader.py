import pytest

from vnfin import DataIntegrityError, load_statement, load_statements, reconcile_balance

from .conftest import TCB_HEADER, VCB_HEADER, csv_file


# ------------------------------------------------------------------- khử trùng

def test_bo_dong_trung_y_het():
    df, report = load_statement(csv_file(
        TCB_HEADER,
        '2025-10-02 08:47:00,TCB1,HIGHLANDS,"45,000",',
        '2025-10-02 08:47:00,TCB1,HIGHLANDS,"45,000",',
    ))
    assert len(df) == 1
    assert report.duplicates_removed == 1


def test_hai_giao_dich_noi_dung_giong_het_nhung_khac_ma_thi_giu_ca_hai():
    """Quyết định thiết kế: hai ly cà phê cùng quán, cùng giá, cùng giờ là
    hai giao dịch thật. Khử trùng theo nội dung sẽ xoá mất một ly."""
    df, report = load_statement(csv_file(
        TCB_HEADER,
        '2025-10-02 08:47:00,TCB1,HIGHLANDS,"45,000",',
        '2025-10-02 08:47:00,TCB2,HIGHLANDS,"45,000",',
    ))
    assert len(df) == 2
    assert report.duplicates_removed == 0


def test_cung_ma_khac_noi_dung_la_du_lieu_mau_thuan():
    with pytest.raises(DataIntegrityError, match="TCB:TCB1"):
        load_statement(csv_file(
            TCB_HEADER,
            '2025-10-02 08:47:00,TCB1,HIGHLANDS,"45,000",',
            '2025-10-02 08:47:00,TCB1,HIGHLANDS,"54,000",',
        ))


def test_hai_lan_xuat_chong_ky_duoc_gop_lai():
    """Người dùng tải lên sao kê tháng 1-6 và tháng 5-12: tháng 5-6 bị lặp."""
    ky_1 = csv_file(VCB_HEADER, "05/05/2025,FT1,A,-1.000,9.000", "05/06/2025,FT2,B,-2.000,7.000")
    ky_2 = csv_file(VCB_HEADER, "05/06/2025,FT2,B,-2.000,7.000", "05/07/2025,FT3,C,-3.000,4.000")
    result = load_statements([ky_1, ky_2])
    assert result.transactions["ref"].tolist() == ["FT1", "FT2", "FT3"]
    assert result.cross_file_duplicates == 1


def test_sap_xep_theo_thoi_gian_giua_cac_nguon():
    vcb = csv_file(VCB_HEADER, "03/10/2025,FT1,A,-1.000,9.000")
    tcb = csv_file(TCB_HEADER, '2025-10-02 08:00:00,TCB1,B,"1,000",')
    result = load_statements([vcb, tcb])
    assert result.transactions["source"].tolist() == ["TCB", "VCB"]


# ------------------------------------------------------------------- đối chiếu

def test_doi_chieu_so_du_khop():
    df, _ = load_statement(csv_file(
        VCB_HEADER,
        "01/10/2025,FT1,LUONG,13.500.000,32.000.000",
        "02/10/2025,FT2,NHA,-3.500.000,28.500.000",
        "03/10/2025,FT3,DIEN,-400.000,28.100.000",
    ))
    result = reconcile_balance(df)
    assert result.ok
    assert result.opening_balance == 18_500_000
    assert result.closing_balance == 28_100_000


def test_doi_chieu_chi_ra_dong_bat_dau_lech():
    df, _ = load_statement(csv_file(
        VCB_HEADER,
        "01/10/2025,FT1,LUONG,13.500.000,32.000.000",
        "02/10/2025,FT2,NHA,-3.500.000,28.000.000",   # ngân hàng ghi số dư lệch 500.000
        "03/10/2025,FT3,DIEN,-400.000,27.600.000",
    ))
    result = reconcile_balance(df)
    assert not result.ok
    assert result.matched == 1
    assert result.mismatches["ref"].tolist() == ["FT2", "FT3"]
    assert result.mismatches["difference"].tolist() == [-500_000, -500_000]


def test_khong_doi_chieu_nguon_khong_co_so_du():
    df, _ = load_statement(csv_file(TCB_HEADER, '2025-10-02 08:47:00,TCB1,A,"1,000",'))
    with pytest.raises(ValueError, match="không có cột số dư"):
        reconcile_balance(df)


@pytest.mark.parametrize("data, hint", [(b"%PDF-1.7\n\xf6\xe4binary", "PDF"), (b"\xff\xd8\xff\xe0\xf6binary", "không phải file sao kê")])
def test_file_pdf_hay_file_nhi_phan_bao_loi_de_hieu(data, hint):
    import io
    from vnfin import VnfinError
    with pytest.raises(VnfinError, match=hint):
        load_statement(io.BytesIO(data))

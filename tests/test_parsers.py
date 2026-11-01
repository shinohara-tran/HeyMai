import pandas as pd
import pytest

from vnfin import StatementFormatError, UnknownFormatError, detect_parser, load_statement
from vnfin.loader import read_raw
from vnfin.parsers import MomoParser, TechcombankParser, VietcombankParser
from vnfin.schema import COLUMN_NAMES

from .conftest import MOMO_HEADER, TCB_HEADER, VCB_HEADER, csv_file


# ----------------------------------------------------------------- nhận diện

@pytest.mark.parametrize(
    "header, parser",
    [(VCB_HEADER, VietcombankParser), (TCB_HEADER, TechcombankParser), (MOMO_HEADER, MomoParser)],
)
def test_tu_nhan_dien_nguon_tu_ten_cot(header, parser):
    assert detect_parser(header.split(",")) is parser


def test_khong_nhan_ra_dinh_dang_thi_bao_ro_cot_dang_co():
    with pytest.raises(UnknownFormatError, match="Date"):
        detect_parser(["Date", "Amount", "Description"])


def test_nhan_dien_duoc_ca_khi_file_co_BOM():
    """File Excel lưu CSV hay có ký tự BOM ở đầu, dính vào tên cột đầu tiên."""
    raw = read_raw(csv_file("﻿" + VCB_HEADER, "05/10/2025,FT1,LUONG,13.500.000,20.000.000"))
    assert detect_parser(raw.columns) is VietcombankParser


def test_parser_bao_loi_khi_thieu_cot():
    raw = read_raw(csv_file("Ngay giao dich,So tham chieu,Mo ta,So tien", "05/10/2025,FT1,X,1.000"))
    with pytest.raises(StatementFormatError, match="thiếu cột"):
        VietcombankParser().parse(raw)


# ----------------------------------------------------------------- Vietcombank

def test_vcb_doc_ngay_truoc_thang():
    """05/10/2025 là ngày 5 tháng 10. Để pandas tự đoán sẽ thành ngày 10 tháng 5."""
    df, _ = load_statement(csv_file(VCB_HEADER, "05/10/2025,FT1,LUONG,13.500.000,20.000.000"))
    assert df.at[0, "timestamp"] == pd.Timestamp("2025-10-05")


def test_vcb_khong_co_gio_va_danh_dau_ro():
    df, _ = load_statement(csv_file(VCB_HEADER, "05/10/2025,FT1,LUONG,13.500.000,20.000.000"))
    assert not df.at[0, "has_time"]


def test_vcb_chieu_giao_dich_theo_dau():
    df, _ = load_statement(csv_file(
        VCB_HEADER,
        "05/10/2025,FT1,LUONG,13.500.000,20.000.000",
        "06/10/2025,FT2,TIEN NHA,-3.500.000,16.500.000",
    ))
    assert df["direction"].tolist() == ["credit", "debit"]
    assert df["amount"].tolist() == [13_500_000, 3_500_000]
    assert df["signed_amount"].tolist() == [13_500_000, -3_500_000]
    assert df["balance_after"].tolist() == [20_000_000, 16_500_000]


def test_loi_so_tien_bao_dung_so_dong_trong_file():
    f = csv_file(
        VCB_HEADER,
        "05/10/2025,FT1,A,1.000,1.000",
        "05/10/2025,FT2,B,2.000,3.000",
        "05/10/2025,FT3,C,3.0.00,6.000",      # dòng 4 tính cả tiêu đề
    )
    with pytest.raises(StatementFormatError, match="dòng 4"):
        load_statement(f)


def test_sai_dinh_dang_ngay_thi_bao_loi():
    with pytest.raises(StatementFormatError, match="định dạng ngày"):
        load_statement(csv_file(VCB_HEADER, "2025-10-05,FT1,A,1.000,1.000"))


def test_thieu_ma_tham_chieu_thi_bao_loi():
    with pytest.raises(StatementFormatError, match="thiếu mã tham chiếu"):
        load_statement(csv_file(VCB_HEADER, "05/10/2025,,A,1.000,1.000"))


# ----------------------------------------------------------------- Techcombank

def test_tcb_ghi_no_la_tien_ra_ghi_co_la_tien_vao():
    df, _ = load_statement(csv_file(
        TCB_HEADER,
        '2025-10-02 08:47:00,TCB1,NHA THUOC,"78,000",',
        '2025-10-03 09:00:00,TCB2,CK DEN,,"2,000,000"',
    ))
    assert df["signed_amount"].tolist() == [-78_000, 2_000_000]
    assert df.at[0, "timestamp"] == pd.Timestamp("2025-10-02 08:47:00")
    assert df["has_time"].all()


@pytest.mark.parametrize(
    "row, problem",
    [
        ('2025-10-02 08:47:00,TCB1,X,"78,000","1,000"', "có cả"),
        ("2025-10-02 08:47:00,TCB1,X,,", "trống cả"),
        ('2025-10-02 08:47:00,TCB1,X,"-78,000",', "số tiền âm"),
    ],
)
def test_tcb_khong_xac_dinh_duoc_chieu_thi_bao_loi(row, problem):
    with pytest.raises(StatementFormatError, match=problem):
        load_statement(csv_file(TCB_HEADER, row))


# ----------------------------------------------------------------- MoMo

def test_momo_bo_giao_dich_that_bai():
    df, report = load_statement(csv_file(
        MOMO_HEADER,
        '01-10-2025 10:43,MM1,Thanh toan,Gong Cha,"-136,000d",Thanh cong',
        '01-10-2025 11:00,MM2,Thanh toan,Grab,"-50,000d",That bai',
        '01-10-2025 12:00,MM3,Nhan tien,Nap tien,"+500,000d",Thành công',
    ))
    assert df["ref"].tolist() == ["MM1", "MM3"]
    assert report.rows_read == 3
    assert report.rows_skipped == 1
    assert report.transactions == 2


def test_momo_giu_loai_giao_dich_goc_va_mo_ta_nguyen_van():
    df, _ = load_statement(csv_file(
        MOMO_HEADER, '01-10-2025 10:43,MM1,Thanh toan,Thanh Toan Gong Cha,"-136,000d",Thanh cong',
    ))
    assert df.at[0, "raw_type"] == "Thanh toan"
    assert df.at[0, "description"] == "Thanh Toan Gong Cha"   # parser không làm sạch


def test_momo_so_tien_thieu_dau_thi_bao_loi():
    with pytest.raises(StatementFormatError, match="thiếu dấu"):
        load_statement(csv_file(
            MOMO_HEADER, '01-10-2025 10:43,MM1,Thanh toan,Gong Cha,"136,000d",Thanh cong',
        ))


# ----------------------------------------------------------------- schema

@pytest.mark.parametrize(
    "header, row",
    [
        (VCB_HEADER, "05/10/2025,FT1,A,1.000,1.000"),
        (TCB_HEADER, '2025-10-02 08:47:00,TCB1,A,"1,000",'),
        (MOMO_HEADER, '01-10-2025 10:43,MM1,Thanh toan,A,"-1,000d",Thanh cong'),
    ],
)
def test_moi_nguon_tra_ve_dung_schema(header, row):
    df, _ = load_statement(csv_file(header, row))
    assert list(df.columns) == COLUMN_NAMES
    assert df.at[0, "txn_id"] == f"{df.at[0, 'source']}:{df.at[0, 'ref']}"

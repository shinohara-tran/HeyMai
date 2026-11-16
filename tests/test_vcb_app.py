"""Sao kê Vietcombank thật (.xlsx từ VCB Digibank): file giả lập đúng bố cục file thật, số liệu và tên bịa.

Không dùng sao kê thật trong test: sao kê thật chỉ nằm ở data/private/.
"""

import io

import pytest

openpyxl = pytest.importorskip("openpyxl")

from vnfin import load_statement, load_statements, reconcile_balance  # noqa: E402


def vcb_xlsx(rows=None) -> io.BytesIO:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Vietcombank_Account_Statement"
    ws.append([None, "SAO KÊ TÀI KHOẢN\nSTATEMENT OF ACCOUNT"])
    ws.append([])
    ws.append([None, "Chủ tài khoản/ Account name: ", None, "TRAN THI BINH", None, "Ngày thực hiện/ Date: ", None, "01/11/2026"])
    ws.append([None, "Số tài khoản/ Account number:    ", None, "1010101010101"])
    ws.append([None, "Loại tiền / Currency:", None, "VND"])
    ws.append([None, "Từ/ From:", None, "01/10/2026", None, "Đến/ To:", None, "31/10/2026"])
    ws.append([None, "Số dư đầu kỳ/ Opening balance:", None, None, "1,000,000 VND"])
    ws.append([])
    ws.append([None, "STT\nNo.", "Ngày/\nTNX Date/ Số CT/ Doc No", "Số tiền ghi nợ/\nDebit", "Số tiền ghi có/\nCredit",
               "Số dư/\nBalance", "Nội dung chi tiết/\nTransactions in detail"])
    for r in rows or [
        [1, "01/10/2026\n5091 - 10001", "150,000", None, "850,000",
         "MBVCB.111.222.TRAN THI BINH chuyen tien.CT tu 1010101010101 TRAN THI BINH toi 0909090909 LE VAN AN tai MB"],
        [2, "03/10/2026\n5091 - 10002", "50,000", None, "800,000",
         "MBVCB.333.444.Thanh toan QR.CT tu 1010101010101 TRAN THI BINH toi VQRQABC1234 HKD PHO GA 12 tai BIDV"],
        [3, "05/10/2026\n5092 - 1234567890", None, "2,000,000", "2,800,000", "999.HKD GIA SU MINH chuyen tien"],
        [4, "06/10/2026\n5092 - 10003", None, "300,000", "3,100,000",
         "MBVCB.555.CT tu 2020202020202 PHAM VAN CUONG toi 1010101010101 TRAN THI BINH"],
        [5, "07/10/2026\n5093 - 10004", "100,000", None, "3,000,000", "MBVCB.666.TOPUP Viettel 0909090909 100000"],
        [6, "31/10/2026\n5094 - 10005", None, "12", "3,000,012", "INTEREST PAYMENT"],
    ]:
        ws.append([None, *r])
    ws.append([])
    ws.append([None, "Tổng số/ Total:", None, "300,000 VND", "2,300,012 VND"])
    ws.append([None, "Số dư cuối kỳ/ Closing balance:", None, None, "3,000,012 VND"])
    ws.append([None, "Trân trọng cảm ơn quý khách đã sử dụng dịch vụ của Vietcombank!"])
    b = io.BytesIO()
    wb.save(b)
    b.seek(0)
    return b


def test_vcb_app_doc_dung_va_so_du_khop():
    df, report = load_statement(vcb_xlsx())
    assert report.source == "VCB" and len(df) == 6 and report.rows_read == 6
    assert df["signed_amount"].tolist() == [-150000, -50000, 2000000, 300000, -100000, 12]
    assert df["ref"].iloc[0] == "5091-10001" and df["ref"].iloc[2] == "5092-1234567890"
    assert str(df["timestamp"].iloc[1]) == "2026-10-03 00:00:00"
    assert reconcile_balance(df).ok


def test_vcb_app_tach_ben_kia_tu_noi_dung():
    df, _ = load_statement(vcb_xlsx())
    assert df["counterparty"].tolist()[:4] == ["LE VAN AN", "HKD PHO GA", "HKD GIA SU MINH", "PHAM VAN CUONG"]
    assert df["counterparty_bank"].iloc[0] == "MB" and df["counterparty_bank"].iloc[1] == "BIDV"
    assert df["counterparty"].iloc[4:].isna().all(), "nạp điện thoại, trả lãi: không có người bên kia"


def test_vcb_app_hai_lan_xuat_chong_ky_khong_dem_hai_lan():
    loaded = load_statements([vcb_xlsx(), vcb_xlsx()])
    assert len(loaded.transactions) == 6


def test_vcb_app_dong_thieu_so_chung_tu_bao_loi():
    with pytest.raises(Exception, match="dòng 10"):
        load_statement(vcb_xlsx([[1, "01/10/2026", "1,000", None, "999,000", "x"]]))

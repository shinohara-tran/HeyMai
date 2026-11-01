"""Sao kê BIDV và Techcombank thật (.xlsx): file giả lập đúng bố cục file thật, số liệu và tên bịa.

Không dùng sao kê thật trong test: sao kê thật chỉ nằm ở data/private/.
"""

import io

import pytest

openpyxl = pytest.importorskip("openpyxl")

from vnfin import load_statement, reconcile_balance  # noqa: E402


def bidv_xlsx() -> io.BytesIO:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append([None, "NGÂN HÀNG TMCP ĐẦU TƯ VÀ PHÁT TRIỂN VIỆT NAM", None, None, None, None, None, None, None, None, "Mẫu số/Sample No:", "CT001/KH"])
    ws.append([None, "SAO KÊ TÀI KHOẢN TIỀN GỬI KHÁCH HÀNG/ACCOUNT STATEMENT"])
    ws.append([None, "Khách hàng /Customer:", None, "NGUYEN MINH AN"])
    ws.append([None, "Số tài khoản /Account No:", None, "1234567890"])
    ws.append([])
    ws.append([None, "STT", "Ngày giao dịch", "Ngày hiệu lực", "Mã giao dịch", "Phát sinh nợ", "Phát sinh có", "Số dư",
               "Số chứng từ", "Mã GDV", "Mã CN", "Diễn giải", "Tài khoản đổi ứng", "Tên đối ứng", "Ngân hàng đối ứng", "Số tham chiếu"])
    ws.append([None, "(No)", "(Trans.Date)", "(EFD.Date)", "(Trans.Code)", "(Debit amount)", "(Credit amount)", "(Balance)", "SEQ No."])
    ws.append([None, "Số dư đầu kỳ", None, None, None, None, None, 200000])
    ws.append([None, "(Opening balance)"])
    ws.append([None, 1, "27/07/2026 01:26:09", "27/07/2026", "IIPD", 0, 19, 200019, 101, None, None, "Thanh toan lai thang 07/2026", None, None, None, "AAA111"])
    ws.append([None, 2, "31/07/2026 09:00:21", "31/07/2026", "DD", 0, 350000, 550019, 102, "990OMNI", "119", "1234567890 _0900000000 LE THI BINH",
               "9999999", "LE THI BINH", "BIDV", "AAA112"])
    ws.append([None, 3, "31/07/2026 11:58:13", "31/07/2026", "DW", 350000, 0, 200019, 103, "990IBFT1", "119", "MB-TKThe ZLP000_CONG TY ZALOPAY",
               "ZLP000", "ZALOPAY", "NH TMCP Ban Viet", "AAA113"])
    ws.append([None, "Cộng phát sinh", None, None, None, 350000, 350019])
    ws.append([None, "Số dư cuối kỳ", None, None, None, None, None, 200019])
    ws.append([None, None, None, "Giao dịch viên/ Teller"])
    b = io.BytesIO(); wb.save(b); b.seek(0); b.name = "bidv.xlsx"
    return b


def tcb_xlsx() -> io.BytesIO:
    wb = openpyxl.Workbook()
    ws = wb.active
    W = 50
    row = lambda cells: [cells.get(j) for j in range(W)]
    ws.append(row({2: "NGÂN HÀNG TMCP KỸ THƯƠNG VIỆT NAM"}))
    ws.append(row({1: "Tên khách hàng/ Customer name:", 10: "NGUYEN MINH AN"}))
    ws.append(row({1: "Ngày giao dịch (1)\nTransaction Date", 6: "Đối tác\nRemitter", 11: "NH Đối tác\nRemitter Bank", 17: "Diễn giải\nDetails",
                   21: "Số bút toán\nTransaction No", 31: "Nợ TKTT\nDebit", 37: "Có TKTT\nCredit", 42: "Số dư (2)\nBalance"}))
    ws.append(row({1: "Số dư đầu kỳ/ Opening balance", 42: "500,000"}))
    ws.append(row({1: "24/09/2026", 11: "NGAN HANG TMCP CONG THUONG VIET NAM", 17: "LE THI BINH Chuyen tien", 21: "FT0001\\BNK", 37: "10,000", 42: "510,000"}))
    ws.append(row({}))
    ws.append(row({1: "24/09/2026", 6: "NGUYEN MINH AN", 11: "NGAN HANG TMCP QUAN DOI (MB)", 17: "Nguyen Minh An chuyen", 21: "FT0002", 31: "500,000", 42: "10,000"}))
    ws.append(row({}))
    ws.append(row({2: "17/10/2026 23:16:47", 10: "Phiếu này được in từ dịch vụ ngân hàng điện tử", 46: "1", 47: "/2"}))
    ws.append(row({1: "26/09/2026", 11: "TECHCOMBANK", 17: "Tra lai so du tren tai khoan - thang 09/2026", 37: "11", 42: "10,011"}))
    ws.append(row({1: "Cộng doanh số/Total volume", 31: "500,000", 37: "10,011"}))
    ws.append(row({1: "Số dư cuối kỳ/ Ending balance", 31: "10,011"}))
    b = io.BytesIO(); wb.save(b); b.seek(0); b.name = "tcb.xlsx"
    # Techcombank ghi sai kích thước bảng (A1:A1): bộ đọc phải tự đo lại
    return b


def test_bidv_doc_dung_va_so_du_khop():
    df, report = load_statement(bidv_xlsx())
    assert report.source == "BIDV" and len(df) == 3
    assert df["amount"].tolist() == [19, 350000, 350000]
    assert df["direction"].tolist() == ["credit", "credit", "debit"]
    assert df["ref"].tolist() == ["101", "102", "103"]
    assert df["counterparty"].iloc[1] == "LE THI BINH" and df["counterparty_bank"].iloc[2] == "NH TMCP Ban Viet"
    assert str(df["timestamp"].iloc[2]) == "2026-07-31 11:58:13"
    assert reconcile_balance(df).ok


def test_techcombank_so_phu_doc_dung_qua_nhieu_trang():
    df, report = load_statement(tcb_xlsx())
    assert report.source == "TCB" and len(df) == 3
    assert df["signed_amount"].tolist() == [10000, -500000, 11]
    assert df["ref"].iloc[2].startswith("NOREF-20260926"), "trả lãi không có số bút toán: tự tạo mã ổn định"
    assert df["counterparty"].iloc[1] == "NGUYEN MINH AN"
    assert reconcile_balance(df).ok

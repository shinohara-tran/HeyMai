"""Sao kê MB Bank (.xlsx): file giả lập đúng bố cục file thật, số liệu bịa.

Không dùng sao kê thật trong test — sao kê thật chỉ nằm ở data/private/.
"""

import io

import pytest

openpyxl = pytest.importorskip("openpyxl")

from vnfin import UnknownFormatError, load_statement, load_statements, reconcile_balance  # noqa: E402
from vnfin.categorize import categorize  # noqa: E402
from vnfin.errors import StatementFormatError  # noqa: E402
from vnfin.summary import monthly_summary  # noqa: E402
from vnfin.transfers import AUTO, REVIEW, MatchConfig, build_candidates, match_transfers  # noqa: E402

from .conftest import TCB_HEADER, VCB_HEADER, csv_file  # noqa: E402

HEADER_VI = ["Ngày giao dịch", "Ngày hạch toán", "Số bút toán", "Phát sinh nợ", "Phát sinh có", "Số dư lũy kế",
             "Nội dung", "Đơn vị thụ hưởng/ Đơn vị chuyển", "Tài khoản", "Ngân hàng đối tác"]
HEADER_EN = ["Transaction date", "Accounting Date", "Transaction No", "Debit", "Credit", "Accumulated balance",
             "Details", "Beneficiary/Applicant", "Account", "Remitter Bank"]

# Số dư đầu kỳ 1.000.000
ROWS = [
    ["01/09/2026 08:00:00", "01/09/2026", "FT001", "50,000", "", "950,000",
     "CUSTOMER POSRETAIL-111-50000-VND-A UTHCODE-1", "", "VND1", "MB"],
    ["02/09/2026 09:30:00", "02/09/2026", "FT002", "", "2,000,000", "2,950,000",
     "NGUYEN VAN BO chuyen tien", "NGUYEN VAN BO", "0001", "VIETCOMBANK"],
    ["02/09/2026 04:00:00", "02/09/2026", "SMS.202609", "2,500", "", "2,947,500",
     "DICH VU SMS GOI CO BAN", "", "", ""],
    ["02/09/2026 04:00:00", "02/09/2026", "SMS.202609", "25,000", "", "2,922,500",
     "DICH VU SMS GOI CO BAN", "", "", ""],
    ["03/09/2026 12:10:00", "04/09/2026", "FT003", "45,000", "", "2,877,500",
     "CUSTOMER MBCT com trua", "QUAN COM CO BA", "0002", "BIDV"],
    ["05/09/2026 19:00:00", "05/09/2026", "FT004", "60,000", "", "2,817,500",
     "CUSTOMER P1 QR STARBU CKS. DEN: CONG TY CO PHAN VI DIEN TU", "CONG TY CO PHAN VI DIEN TU", "0003", "MB"],
]


def mb_xlsx(rows=ROWS, *, extra_row=None) -> io.BytesIO:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Sao ke tai khoan"
    ws.append([None] * 10)
    ws.append([None, "SỔ PHỤ CHI TIẾT KIÊM BÁO NỢ/BÁO CÓ", None, None, None, None, "NGÂN HÀNG TMCP QUÂN ĐỘI"])
    ws.append([None, "Từ ngày / From: 01/09/2026 Đến ngày / To: 30/09/2026"])
    ws.append(["Tên khách hàng/ Customer name:"])
    ws.append(["Số dư đầu kỳ/ Opening Balance: 1,000,000 VND"])
    ws.append([None] * 10)
    ws.append(HEADER_VI)
    ws.append(HEADER_EN)
    for r in rows:
        ws.append(r)
    if extra_row:
        ws.append(extra_row)
    ws.append(["Tổng phát sinh trong kỳ / Total", None, None, "182,500", "2,000,000"])
    ws.append(["Số dư cuối kỳ / Closing Balance: 2,817,500 VND"])
    ws.append([None] * 10)
    ws.append(["Chứng từ này được xuất tự động từ hệ thống của Ngân hàng TMCP Quân đội."])
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    buf.name = "SAO_KE_TAI_KHOAN.xlsx"
    return buf


# ------------------------------------------------------------------ đọc file

def test_doc_dung_bang_giao_dich_bo_phan_dau_va_cuoi():
    df, report = load_statement(mb_xlsx())
    assert report.source == "MB" and report.rows_read == 6 and report.transactions == 6
    assert df["has_time"].all()
    assert df["amount"].tolist() == [50_000, 2_000_000, 2_500, 25_000, 45_000, 60_000]
    assert df["direction"].tolist() == ["debit", "credit", "debit", "debit", "debit", "debit"]
    # ngày giao dịch, không phải ngày hạch toán (03/09 ghi sổ 04/09)
    assert str(df.loc[df["ref"] == "FT003", "timestamp"].iat[0]) == "2026-09-03 12:10:00"


def test_so_du_khop_moi_dong():
    df, _ = load_statement(mb_xlsx())
    r = reconcile_balance(df)
    assert r.ok and r.opening_balance == 1_000_000 and r.closing_balance == 2_817_500


def test_cung_ma_but_toan_khac_noi_dung_thi_them_hau_to():
    df, _ = load_statement(mb_xlsx())
    assert df.loc[df["description"].str.startswith("DICH VU SMS"), "ref"].tolist() == ["SMS.202609", "SMS.202609#2"]
    assert df["txn_id"].is_unique


def test_hai_lan_xuat_chong_ky_van_khu_trung_duoc():
    result = load_statements([mb_xlsx(), mb_xlsx()])
    assert len(result.transactions) == 6
    assert result.cross_file_duplicates == 6


def test_giu_nguoi_nhan_va_ngan_hang_doi_tac():
    df, _ = load_statement(mb_xlsx())
    row = df[df["ref"] == "FT002"].iloc[0]
    assert (row["counterparty"], row["counterparty_bank"]) == ("NGUYEN VAN BO", "VIETCOMBANK")
    assert df[df["ref"] == "FT001"]["counterparty"].isna().all()


def test_dong_la_trong_bang_thi_bao_dung_dong_excel():
    with pytest.raises(StatementFormatError, match=r"dòng 15"):
        load_statement(mb_xlsx(extra_row=["Ghi chú lạ", "", "X1", "1,000", "", "2,816,500", "?", "", "", ""]))


def test_file_xls_doi_cu_duoc_nhac_luu_lai():
    f = io.BytesIO(b"\xd0\xcf\x11\xe0 old excel")
    f.name = "sao_ke.xls"
    with pytest.raises(UnknownFormatError, match=r"\.xlsx"):
        load_statement(f)


def test_excel_khong_co_bang_sao_ke_nao():
    wb = openpyxl.Workbook()
    wb.active.append(["a", "b"])
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    buf.name = "x.xlsx"
    with pytest.raises(UnknownFormatError, match="không tìm thấy dòng tiêu đề"):
        load_statement(buf)


# ------------------------------------------------------------------ phân loại

def _categorized(user_rules=None):
    tx = load_statements([mb_xlsx()]).transactions
    return categorize(match_transfers(tx, MatchConfig()).transactions, user_rules=user_rules).set_index("ref")


def test_tu_khoa_bi_ngat_dong_van_khop():
    assert _categorized().loc["FT004", "category"] == "an_uong"     # "STARBU CKS"


def test_luat_theo_nguoi_nhan_chi_so_cot_nguoi_nhan():
    out = _categorized({"@QUAN COM CO BA": "an_uong", "@NGUYEN VAN BO": "thu_nhap_phu"})
    assert out.loc["FT003", "category"] == "an_uong"
    assert out.loc["FT003", "category_match"] == "@QUAN COM CO BA"
    assert out.loc["FT002", "category"] == "thu_nhap_phu"
    # luật theo người nhận không khớp chữ trong mô tả
    out = _categorized({"@COM TRUA": "an_uong"})
    assert out.loc["FT003", "category"] != "an_uong"


def test_luat_theo_nguoi_nhan_tach_duoc_chieu_tien():
    """Cùng một tên: nhận tiền là thu nhập, trả tiền là ăn uống."""
    rows = [
        ["10/09/2026 10:00:00", "10/09/2026", "FT1", "", "300,000", "1,300,000", "chuyen tien", "TRAN VAN C", "1", "BIDV"],
        ["11/09/2026 10:00:00", "11/09/2026", "FT2", "50,000", "", "1,250,000", "CUSTOMER MBCT", "TRAN VAN C", "1", "BIDV"],
    ]
    tx = load_statements([mb_xlsx(rows)]).transactions
    out = categorize(match_transfers(tx, MatchConfig()).transactions,
                     user_rules={"@+TRAN VAN C": "thu_nhap_phu", "@-TRAN VAN C": "an_uong"}).set_index("ref")
    assert out.loc["FT1", "category"] == "thu_nhap_phu"
    assert out.loc["FT2", "category"] == "an_uong"


def test_tong_hop_danh_dau_thang_thieu_du_lieu():
    [m] = monthly_summary(_categorized().reset_index())
    assert (m["covered_from"], m["covered_to"], m["partial"]) == ("2026-09-01", "2026-09-05", True)


# ------------------------------------------------------------------ ghép cặp

def test_ten_chu_tai_khoan_trong_mo_ta_mb_khong_phai_bang_chung():
    """MB tự chèn tên người gửi vào mô tả: trả tiền cho người khác cũng có tên chủ."""
    rows = [["10/09/2026 10:00:00", "10/09/2026", "FT100", "500,000", "", "500,000",
             "CUSTOMER NGUYEN MINH AN chuyen tien", "NGUYEN VAN A", "0009", "AGRIBANK"]]
    # bên nhận không ghi giờ: chỉ còn khớp tiền + cùng ngày, không có bằng chứng mạnh nào
    vcb = csv_file(VCB_HEADER, "10/09/2026,FT9,CK DEN TU NGAN HANG KHAC,500.000,1.500.000")
    tx = load_statements([mb_xlsx(rows), vcb]).transactions
    cand = build_candidates(tx, MatchConfig(owner_names=("NGUYEN MINH AN",)))
    assert len(cand) == 1
    assert cand.iloc[0]["status"] == REVIEW
    assert "tên chủ tài khoản" not in cand.iloc[0]["evidence"]


def test_nguoi_nhan_la_chu_tai_khoan_la_bang_chung():
    rows = [["10/09/2026 10:00:00", "10/09/2026", "FT100", "500,000", "", "500,000",
             "CUSTOMER chuyen tien", "NGUYEN MINH A N", "0009", "TECHCOMBANK"]]
    tcb = csv_file(TCB_HEADER, '2026-09-10 10:05:00,TCB1,CK DEN TU NGAN HANG KHAC,,"500,000"')
    tx = load_statements([mb_xlsx(rows), tcb]).transactions
    cand = build_candidates(tx, MatchConfig(owner_names=("NGUYEN MINH AN",)))
    assert cand.iloc[0]["status"] == AUTO
    assert "bên chuyển ghi tên chủ tài khoản" in cand.iloc[0]["evidence"]
    assert "bên chuyển nhắc tới Techcombank" in cand.iloc[0]["evidence"]   # từ cột ngân hàng đối tác


# ------------------------------------------------------------------ API

def test_tai_file_mb_qua_api():
    fastapi = pytest.importorskip("fastapi")  # noqa: F841
    from fastapi.testclient import TestClient
    from vnfin_api.app import app

    r = TestClient(app).post("/api/analyze", files=[("files", ("SAO_KE.xlsx", mb_xlsx().getvalue(),
                                                                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))])
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["meta"]["files"][0]["source"] == "MB"
    by_ref = {t["id"]: t for t in body["transactions"]}
    pos = by_ref["MB:FT001"]
    assert (pos["merchant"], pos["keyword"], pos["teach"]) == ("Thanh toán thẻ (POS)", "POSRETAIL", "unknown")
    com = by_ref["MB:FT003"]
    assert com["counterparty"] == "QUAN COM CO BA" and com["keyword"] == "@-QUAN COM CO BA"
    assert by_ref["MB:FT004"]["merchant"] == "Vi Dien Tu"

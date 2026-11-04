"""MoMo xuất từ app (.xlsx): file giả lập đúng bố cục file thật, tên và số liệu bịa.

Không dùng sao kê thật trong test — sao kê thật chỉ nằm ở data/private/.
"""

import io

import pytest

openpyxl = pytest.importorskip("openpyxl")

from vnfin import load_statement  # noqa: E402
from vnfin.categorize import categorize  # noqa: E402
from vnfin.transfers import MatchConfig, match_transfers  # noqa: E402

HEADER = ["STT", "Thời gian", "Mã giao dịch", "Loại giao dịch", "Tài khoản chuyển", "Tên định danh\n Tài khoản chuyển",
          "Tài khoản nhận", "Tên định danh \nTài khoản nhận", "Số Tiền", "Số Dư Sau giao dịch", "Trạng Thái GD"]
ME = "0900000001"
ROWS = [   # mới nhất ở trên, như file thật
    [1, "05/09/2026 20:10:00", 900000000006, "Thanh toán cho QUAN CHE CO BA", ME, "NGUYEN VAN A", "w2b_123_970807", "QUAN CHE CO BA", -25000, 175000, "Thành công"],
    [2, "05/09/2026 04:30:00", 90000000005, "Tiền lời Túi Thần Tài ngày 04/09/2026", "momo_interest", "", ME, "04/09/2026", 35, 500035, "Thành công"],
    [3, "04/09/2026 19:46:14", 900000000004, "Nạp tiền vào Túi Thần Tài", ME, "NGUYEN VAN A", "fifinsight_root6", "Túi Thần Tài", -500000, 200000, "Thành công"],
    [4, "04/09/2026 19:46:13", 90000000003, "Nạp tiền vào Túi Thần Tài", "momo_root", "Nhận tiền từ ví vào Túi Thần Tài", ME, "Nhận tiền từ ví vào Túi Thần Tài", 500000, 500000, "Thành công"],
    [5, "03/09/2026 18:07:46", 900000000002, "Nhận từ TRAN THI B", "970788_111", "TRAN THI B", ME, "NGUYEN VAN A", 700000, 700000, "Thành công"],
    [6, "02/09/2026 10:00:00", 900000000001, "Nạp tiền điện thoại Viettel", ME, "NGUYEN VAN A", "vt.airtime", "Viettel", -50000, 0, "Thất bại"],
]


def _xlsx(rows=ROWS) -> io.BytesIO:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(HEADER)
    for r in rows:
        ws.append(r)
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    buf.name = "momo.xlsx"
    return buf


def test_doc_dung_chieu_ngay_gio_nguoi_ben_kia():
    df, report = load_statement(_xlsx())
    df = df.sort_values("timestamp").reset_index(drop=True)
    # bỏ dòng thất bại và dòng "túi nhận tiền từ ví" (mặt kia của lần nạp Túi Thần Tài)
    assert len(df) == 4
    assert list(df["direction"]) == ["credit", "debit", "credit", "debit"]
    assert list(df["amount"]) == [700000, 500000, 35, 25000]
    assert str(df.loc[0, "timestamp"]) == "2026-09-03 18:07:46"
    assert df.loc[0, "counterparty"] == "TRAN THI B"          # tiền vào: người chuyển
    assert df.loc[3, "counterparty"] == "QUAN CHE CO BA"      # tiền ra: người nhận
    assert df["source"].eq("MOMO").all()


def test_phan_loai_tui_than_tai():
    cat = categorize(match_transfers(load_statement(_xlsx())[0], MatchConfig()).transactions).set_index("amount")["category"]
    assert cat[500000] == "tu_chuyen"        # nạp Túi Thần Tài: tiền vẫn là của mình
    assert cat[35] == "thu_nhap_phu"         # tiền lời mỗi ngày

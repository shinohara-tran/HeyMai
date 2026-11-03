"""Tổng hợp theo tháng và tên hiển thị cho giao diện."""

import pytest

from vnfin import load_statements
from vnfin.categorize import categorize
from vnfin.summary import merchant_name, monthly_summary, suggest_keyword
from vnfin.transfers import MatchConfig, match_transfers

from .conftest import MOMO_HEADER, VCB_HEADER, csv_file


@pytest.mark.parametrize("desc, name, keyword", [
    ("Thanh Toan Qr Katinat Saigon Kafe", "Katinat Saigon Kafe", "KATINAT SAIGON KAFE"),
    ("Mua Hang Katinat Saigon Kafe", "Katinat Saigon Kafe", "KATINAT SAIGON KAFE"),
    ("TT THE 97048017 PLAYSTATION STORE", "Playstation Store", "PLAYSTATION STORE"),
    ("Thanh Toan Dich Vu Shell", "Shell", "SHELL"),
    ("CHUYEN TIEN GD 501124 NGUYEN VAN AN", "Nguyen Van An", "NGUYEN VAN AN"),
    ("LUONG THANG 09/2026 CTY TNHH ABC", "Luong Thang 09/2026 Cty Tnhh Abc", "LUONG THANG 09/2026 CTY TNHH ABC"),
    ("TT THE 97048017 SPOTIFY AB", "Spotify", "SPOTIFY AB"),
    ("GOOGLE ASIA PACIFIC PTE LTD", "Google Asia Pacific", "GOOGLE ASIA PACIFIC PTE LTD"),
    ("PHI BAO HIEM AIA HD 77120456", "Phi Bao Hiem Aia", "PHI BAO HIEM AIA HD 77120456"),
    ("TRA GOP KY 1 HD 449759", "Tra Gop", "TRA GOP KY 1 HD 449759"),
    ("Thanh Toan Qr Phuc Long 2", "Phuc Long", "PHUC LONG 2"),
    ("THANH TOAN 7-ELEVEN", "7-Eleven", "7-ELEVEN"),
])
def test_ten_hien_thi_va_tu_khoa_goi_y(desc, name, keyword):
    assert merchant_name(desc) == name
    assert suggest_keyword(desc) == keyword


def test_chi_co_tien_to_thi_giu_nguyen():
    assert merchant_name("Thanh Toan") == "Thanh Toan"
    assert suggest_keyword("Thanh Toan") == "THANH TOAN"


def test_tong_hop_thang_tach_dung_cac_dong_tien():
    vcb = csv_file(
        VCB_HEADER,
        "05/10/2025,FT1,LUONG THANG 10/2025 CTY TNHH ABC,15.500.000,30.000.000",
        "06/10/2025,FT2,CHUYEN TIEN NAP VI MOMO,-1.000.000,29.000.000",
        "07/10/2025,FT3,GUI TIET KIEM ONLINE KY HAN 6 THANG,-1.500.000,27.500.000",
        "08/10/2025,FT4,CK TIEN NHA T10 CHU NHA,-3.500.000,24.000.000",
    )
    momo = csv_file(
        MOMO_HEADER,
        '06-10-2025 14:00,MM1,Nhan tien,Nap Tien Tu The Vietcombank,"+1,000,000d",Thanh cong',
        '06-10-2025 15:00,MM2,Thanh toan,Thanh Toan Highlands Coffee,"-45,000d",Thanh cong',
        '07-10-2025 15:00,MM3,Thanh toan,Thanh Toan Xyzabc,"-30,000d",Thanh cong',
    )
    tx = categorize(match_transfers(load_statements([vcb, momo]).transactions,
                                    MatchConfig(owner_names=("NGUYEN MINH AN",))).transactions)
    [m] = monthly_summary(tx)
    assert m["month"] == "2025-10" and m["days"] == 31
    assert m["spending"] == 3_500_000 + 45_000 + 30_000      # không tính tự chuyển, không tính tiết kiệm
    assert m["income"] == 15_500_000
    assert m["saved"] == 1_500_000
    assert (m["transfer_out"], m["transfer_count"]) == (1_000_000, 1)
    assert (m["unknown_count"], m["unknown_amount"]) == (1, 30_000)
    assert m["essential"] == 3_545_000 and m["discretionary"] == 0 and m["unclassified"] == 30_000   # ăn uống là thiết yếu
    assert m["by_category"] == {"nha_o": 3_500_000, "an_uong": 45_000, "chua_ro_chi": 30_000}
    assert m["daily"][7] == 3_500_000 and len(m["daily"]) == 31


def test_bang_rong_thi_khong_co_thang_nao():
    from vnfin.schema import empty_frame
    tx = empty_frame().assign(category=[], category_source=[], category_match=[])
    assert monthly_summary(tx) == []

import pytest

from vnfin import AmountParseError, parse_vnd


@pytest.mark.parametrize(
    "raw, sep, expected",
    [
        ("-1.692.000", ".", -1_692_000),     # Vietcombank
        ("18.245.000", ".", 18_245_000),
        ("78,000", ",", 78_000),             # Techcombank
        ("-136,000d", ",", -136_000),        # MoMo, chi
        ("+1,500,000d", ",", 1_500_000),     # MoMo, thu
        ("  1.000  ", ".", 1_000),           # khoảng trắng thừa
        ("2.500đ", ".", 2_500),
        ("1,000 VND", ",", 1_000),
        ("1.000 VNĐ", ".", 1_000),
        ("950", ".", 950),                   # dưới 1.000 thì không có dấu phân cách
        ("0", ",", 0),
    ],
)
def test_doc_dung_cac_dinh_dang(raw, sep, expected):
    assert parse_vnd(raw, thousands=sep) == expected


@pytest.mark.parametrize(
    "raw, sep",
    [
        ("", "."),
        ("-", "."),
        ("d", ","),
        ("abc", "."),
        (None, "."),
        ("1.500,50", "."),      # có phần thập phân — VND không có
        ("1.50", "."),          # sai nhóm 3 chữ số, nhiều khả năng là số thập phân kiểu Anh
        ("12.34.567", "."),
    ],
)
def test_tu_choi_chuoi_khong_hop_le(raw, sep):
    with pytest.raises(AmountParseError):
        parse_vnd(raw, thousands=sep)


def test_truyen_nham_dau_phan_cach_thi_bao_loi_chu_khong_tra_so_sai():
    """Quyết định thiết kế: đọc file Vietcombank bằng cấu hình của Techcombank
    phải nổ ra lỗi, không được lặng lẽ trả về một con số khác."""
    with pytest.raises(AmountParseError):
        parse_vnd("-1.692.000", thousands=",")
    with pytest.raises(AmountParseError):
        parse_vnd("78,000", thousands=".")


def test_dau_phan_cach_la_tham_so_bat_buoc_hop_le():
    with pytest.raises(ValueError):
        parse_vnd("1 000", thousands=" ")

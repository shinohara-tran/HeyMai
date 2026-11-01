import pandas as pd
import pytest

from vnfin.taxonomy import (
    GROUPS, REQUIRED, TaxonomyError, add_category, group_of, load_taxonomy, validate_taxonomy,
)


@pytest.fixture
def tax():
    return load_taxonomy()


def test_file_danh_muc_di_kem_hop_le_va_du_danh_muc_bat_buoc(tax):
    groups = dict(zip(tax["ma"], tax["nhom"]))
    assert set(tax["nhom"]) <= set(GROUPS)
    for code, group in REQUIRED.items():
        assert groups[code] == group


def test_tiet_kiem_khong_nam_trong_nhom_chi_tieu(tax):
    """Gửi tiết kiệm rời tài khoản nhưng không phải chi tiêu."""
    assert group_of(pd.Series(["tiet_kiem", "an_uong", "tu_chuyen"]), tax).tolist() == \
        ["tich_luy", "chi_tieu", "luan_chuyen"]


def test_nguoi_dung_them_duoc_danh_muc_vao_nhom_co_san(tax):
    new = add_category(tax, "nuoi_meo", "Nuôi mèo", "chi_tieu", "khong")
    assert group_of(pd.Series(["nuoi_meo"]), new).iat[0] == "chi_tieu"


def test_nguoi_dung_khong_tao_duoc_nhom_moi(tax):
    with pytest.raises(TaxonomyError, match="không tạo được nhóm mới"):
        add_category(tax, "game", "Game", "so_thich")


def test_khong_them_duoc_ma_trung(tax):
    with pytest.raises(TaxonomyError, match="trùng"):
        add_category(tax, "an_uong", "Ăn uống 2", "chi_tieu")


@pytest.mark.parametrize("row, problem", [
    ({"ma": "Ăn Uống", "ten": "x", "nhom": "chi_tieu", "thiet_yeu": ""}, "không hợp lệ"),
    ({"ma": "x", "ten": "x", "nhom": "chi_tieu", "thiet_yeu": "có lẽ"}, "thiet_yeu"),
    ({"ma": "x", "ten": "x", "nhom": "tien_vao", "thiet_yeu": "co"}, "không có nhãn thiết yếu"),
])
def test_tu_choi_danh_muc_sai_quy_tac(tax, row, problem):
    with pytest.raises(TaxonomyError, match=problem):
        validate_taxonomy(pd.concat([tax, pd.DataFrame([row])], ignore_index=True))


def test_khong_xoa_duoc_danh_muc_bat_buoc(tax):
    with pytest.raises(TaxonomyError, match="tu_chuyen"):
        validate_taxonomy(tax[tax["ma"] != "tu_chuyen"])

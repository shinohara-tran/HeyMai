"""Khoản ghi tay, khớp với sao kê, danh mục riêng, quyết định về cặp tự chuyển, nhận diện file."""

import json

import pytest

from vnfin.manual import ManualEntryError, parse_entries
from vnfin.taxonomy import load_taxonomy

from .conftest import SAMPLES, TCB_HEADER, VCB_HEADER

pytest.importorskip("fastapi")
from fastapi.testclient import TestClient  # noqa: E402

from vnfin_api.app import app  # noqa: E402

client = TestClient(app)


def entry(**kw):
    base = {"id": "e1", "date": "2026-09-15", "amount": 30000, "direction": "debit", "category": "an_uong", "note": "bun cha"}
    return {**base, **kw}


# ------------------------------------------------------------------ kiểm tra đầu vào

@pytest.mark.parametrize("bad, problem", [
    (entry(amount=0), "lớn hơn 0"),
    (entry(amount="ba muoi"), "không phải số"),
    (entry(direction="ra"), "chiều tiền"),
    (entry(category="luong"), "ngược chiều"),
    (entry(category="ca_phe"), "danh mục lạ"),
    (entry(date="15/09/2026"), "YYYY-MM-DD"),
    (entry(id="có dấu cách"), "không hợp lệ"),
])
def test_khoan_ghi_tay_sai_bi_tu_choi(bad, problem):
    with pytest.raises(ManualEntryError, match=problem):
        parse_entries([bad], load_taxonomy())


def test_ma_trung_bi_tu_choi():
    with pytest.raises(ManualEntryError, match="trùng"):
        parse_entries([entry(), entry()], load_taxonomy())


# ------------------------------------------------------------------ chỉ có kế hoạch / ghi tay

def analyze(**data):
    payload = {k: (json.dumps(v) if isinstance(v, (list, dict)) else v) for k, v in data.items()}
    r = client.post("/api/analyze", data=payload)
    assert r.status_code == 200, r.text
    return r.json()


def test_chi_co_ke_hoach_chua_co_giao_dich_nao():
    body = analyze(plan_only="true")
    assert body["meta"]["mode"] == "plan"
    assert body["transactions"] == [] and body["months"] == []


def test_chi_co_khoan_ghi_tay():
    body = analyze(manual_entries=[entry(), entry(id="e2", amount=50000, category="di_chuyen", date="2026-09-16T08:30:00"),
                                   entry(id="e3", amount=2_000_000, direction="credit", category="thu_nhap_phu", note="")])
    [m] = body["months"]
    assert m["spending"] == 80_000 and m["income"] == 2_000_000
    tx = {t["id"]: t for t in body["transactions"]}
    assert tx["MANUAL:e1"]["source"] == "MANUAL" and tx["MANUAL:e1"]["category_source"] == "manual"
    assert tx["MANUAL:e2"]["has_time"] is True
    assert tx["MANUAL:e3"]["merchant"] == "Thu nhập phụ"      # không ghi chú thì hiện tên danh mục
    assert all(t["keyword"] is None for t in body["transactions"])


# ------------------------------------------------------------------ khớp với sao kê

def test_khoan_ghi_tay_trung_sao_ke_thi_khong_dem_hai_lan():
    # Sao kê mẫu: 01/09 "Thanh Toan Shell" 68.000đ, đang chưa rõ.
    body = analyze(sample="true", manual_entries=[
        entry(id="xang", date="2026-09-01", amount=68000, category="di_chuyen", note="đổ xăng"),
        entry(id="tienmat", date="2026-09-15", amount=30000, category="an_uong", note="bún chả"),
    ])
    sep = next(m for m in body["months"] if m["month"] == "2026-09")
    assert sep["spending"] == 11_989_728 + 30_000          # chỉ khoản tiền mặt được cộng thêm
    assert [(m["manual_id"], m["days"]) for m in body["meta"]["manual_matches"]] == [("MANUAL:xang", 0)]
    ids = {t["id"] for t in body["transactions"]}
    assert "MANUAL:xang" not in ids and "MANUAL:tienmat" in ids
    shell = next(t for t in body["transactions"] if t["description"] == "Thanh Toan Shell" and t["time"].startswith("2026-09-01"))
    assert (shell["category"], shell["category_source"], shell["category_match"]) == ("di_chuyen", "manual_match", "đổ xăng")
    assert sep["unknown_count"] == 9


def test_khong_khop_khi_lech_qua_xa_hoac_khac_tien():
    body = analyze(sample="true", manual_entries=[
        entry(id="xa", date="2026-08-25", amount=68000, category="di_chuyen"),
        entry(id="lech", date="2026-09-01", amount=67123, category="di_chuyen"),
    ])
    assert body["meta"]["manual_matches"] == []


# ------------------------------------------------------------------ danh mục riêng

def test_danh_muc_rieng_dung_duoc_cho_khoan_ghi_tay():
    body = analyze(custom_categories=[{"code": "nuoi_meo", "name": "Nuôi mèo", "group": "chi_tieu"}],
                   manual_entries=[entry(category="nuoi_meo", amount=120000, note="hạt cho mèo")])
    cat = next(c for c in body["taxonomy"] if c["code"] == "nuoi_meo")
    assert cat["custom"] is True and cat["name"] == "Nuôi mèo"
    assert body["months"][0]["by_category"] == {"nuoi_meo": 120000}


@pytest.mark.parametrize("bad", [
    [{"code": "x", "name": "X", "group": "luan_chuyen"}],
    [{"code": "Có Dấu", "name": "X", "group": "chi_tieu"}],
    [{"code": "an_uong", "name": "Trùng", "group": "chi_tieu"}],
])
def test_danh_muc_rieng_sai_bi_tu_choi(bad):
    r = client.post("/api/analyze", data={"plan_only": "true", "custom_categories": json.dumps(bad)})
    assert r.status_code == 422


# ------------------------------------------------------------------ quyết định về cặp tự chuyển

def test_tu_choi_mot_cap_thi_hai_giao_dich_thanh_giao_dich_thuong():
    base = analyze(sample="true")
    pair = next(p for p in base["transfers"] if p["debit_time"].startswith("2026-09-04"))
    key = f"{pair['debit_id']}>{pair['credit_id']}"
    body = analyze(sample="true", transfer_decisions={"reject": [key]})
    assert all(p["id"] != pair["id"] or p["debit_id"] != pair["debit_id"] for p in body["transfers"])
    assert len(body["transfers"]) == 47
    sep_before = next(m for m in base["months"] if m["month"] == "2026-09")
    sep_after = next(m for m in body["months"] if m["month"] == "2026-09")
    assert sep_after["transfer_out"] == sep_before["transfer_out"] - 1_500_000
    debit = next(t for t in body["transactions"] if t["id"] == pair["debit_id"])
    assert debit["category"] != "tu_chuyen"


def test_xac_nhan_cap_chua_chac_thi_thanh_tu_chuyen():
    vcb = f"{VCB_HEADER}\n10/09/2026,FT9,CK SANG NGAN HANG KHAC,-500.000,1.500.000\n"
    tcb = f'{TCB_HEADER}\n2026-09-10 10:05:00,TCB1,CK DEN TU NGAN HANG KHAC,,"500,000"\n'
    files = [("files", ("vcb.csv", vcb.encode(), "text/csv")), ("files", ("tcb.csv", tcb.encode(), "text/csv"))]
    before = client.post("/api/analyze", files=files).json()
    [pair] = before["transfers"]
    assert pair["status"] == "review" and pair["confirmed"] is False
    key = f"{pair['debit_id']}>{pair['credit_id']}"
    after = client.post("/api/analyze", files=files, data={"transfer_decisions": json.dumps({"confirm": [key]})}).json()
    [pair] = after["transfers"]
    assert pair["status"] == "auto" and pair["confirmed"] is True
    assert "anh đã xác nhận" in pair["evidence"]
    assert {t["category"] for t in after["transactions"]} == {"tu_chuyen"}


# ------------------------------------------------------------------ nhận diện file

def test_nhan_dien_tung_file():
    files = [("files", (p.name, p.read_bytes(), "text/csv")) for p in sorted(SAMPLES.glob("*.csv")) if not p.name.startswith("_")]
    files.append(("files", ("linh-tinh.csv", b"a,b\n1,2\n", "text/csv")))
    r = client.post("/api/inspect", files=files)
    assert r.status_code == 200
    by = {f["name"]: f for f in r.json()}
    assert by["vietcombank.csv"]["source"] == "VCB" and by["vietcombank.csv"]["source_name"] == "Vietcombank"
    assert by["momo.csv"]["ok"] and by["momo.csv"]["transactions"] > 0
    assert by["vietcombank.csv"]["from"].startswith("2025-10")
    assert by["linh-tinh.csv"]["ok"] is False and "Không nhận ra" in by["linh-tinh.csv"]["error"]


# ------------------------------------------------------------------ phong bì tiền mặt

def test_tien_mat_da_rut_khong_dem_hai_lan():
    vcb = ("Ngay giao dich,So tham chieu,Mo ta,So tien,So du\n"
           "05/09/2026,FT1,LUONG THANG 9,10.000.000,10.000.000\n"
           "06/09/2026,FT2,RUT TIEN TAI ATM 123,-2.000.000,8.000.000\n").encode()
    r = client.post("/api/analyze", files=[("files", ("vcb.csv", vcb, "text/csv"))], data={"manual_entries": json.dumps([
        entry(id="pho", date="2026-09-06T19:00:00", amount=500_000, category="an_uong", cash=True),
        entry(id="cho", date="2026-09-07", amount=300_000, category="nhu_yeu_pham", cash=True),
        entry(id="the", date="2026-09-08", amount=100_000, category="mua_sam"),          # không phải tiền mặt
    ])})
    assert r.status_code == 200, r.text
    body = r.json()
    [m] = body["months"]
    # rút 2tr, ghi 800k tiền mặt: chi = 800k (đã ghi) + 1,2tr (tiền mặt chưa ghi) + 100k thẻ, không phải 2tr + 800k + 100k
    assert m["spending"] == 2_100_000
    assert m["by_category"]["tien_mat"] == 1_200_000 and m["by_category"]["an_uong"] == 500_000
    split = next(t for t in body["transactions"] if t["id"].endswith("#tm"))
    assert split["amount"] == 800_000 and split["category"] == "tu_chuyen"
    assert body["meta"]["manual_matches"] == []          # khoản tiền mặt không khớp nhầm với lần rút


def test_ghi_tien_mat_nhieu_hon_so_da_rut_thi_phan_du_van_tinh_chi():
    vcb = ("Ngay giao dich,So tham chieu,Mo ta,So tien,So du\n"
           "06/09/2026,FT2,RUT TIEN TAI ATM 123,-200.000,800.000\n").encode()
    r = client.post("/api/analyze", files=[("files", ("vcb.csv", vcb, "text/csv"))], data={"manual_entries": json.dumps([
        entry(id="pho", date="2026-09-06T19:00:00", amount=500_000, category="an_uong", cash=True)])})
    [m] = r.json()["months"]
    assert m["spending"] == 500_000 and "tien_mat" not in m["by_category"]

"""API web: chạy pipeline qua HTTP, không lưu gì, báo lỗi dễ hiểu."""

import json

import pytest

pytest.importorskip("fastapi")
from fastapi.testclient import TestClient  # noqa: E402

from vnfin_api.app import app  # noqa: E402

from .conftest import MOMO_HEADER, SAMPLES, VCB_HEADER  # noqa: E402

client = TestClient(app)


@pytest.fixture(scope="module")
def sample():
    r = client.post("/api/analyze", data={"sample": "true"})
    assert r.status_code == 200, r.text
    return r.json()


def test_du_lieu_mau_ra_dung_so_lieu_pipeline(sample):
    assert sample["meta"]["mode"] == "sample"
    assert len(sample["transactions"]) == 691
    assert len(sample["transfers"]) == 48
    sep = next(m for m in sample["months"] if m["month"] == "2026-09")
    assert sep["spending"] == 11_989_728
    assert sep["transfer_out"] == 6_000_000 and sep["transfer_count"] == 4
    assert sep["income"] == 16_000_000 and sep["saved"] == 1_500_000
    assert sep["unknown_count"] == 10 and sep["unknown_amount"] == 1_248_000
    assert sum(sep["by_category"].values()) == sep["spending"]
    assert sum(sep["daily"]) == sep["spending"] and len(sep["daily"]) == 30
    assert sep["essential"] + sep["discretionary"] + sep["unclassified"] == sep["spending"]


def test_tra_ve_khoan_dinh_ky_va_gan_ma_vao_giao_dich(sample):
    rec = sample["recurring"]
    assert len(rec) == 11
    assert all("txn_ids" not in s for s in rec), "danh sách giao dịch đã gắn trên từng giao dịch, không gửi hai lần"
    ids = {s["id"] for s in rec}
    tagged = [t for t in sample["transactions"] if t["recurring_id"]]
    assert len(tagged) == 132 and {t["recurring_id"] for t in tagged} == ids
    netflix = next(s for s in rec if "Netflix" in s["name"])
    assert netflix["kind"] == "subscription" and netflix["amount"] == 299_000 and netflix["typical_day"] == 15
    assert netflix["changes"] == [{"date": "2026-04-15", "old": 260_000, "new": 299_000, "confirmed": True,
                                   "up": True, "pct": 0.15}]
    assert not any(t["recurring_id"] for t in sample["transactions"] if t["category"] == "tu_chuyen")


def test_chi_co_ke_hoach_thi_khong_co_khoan_dinh_ky():
    r = client.post("/api/analyze", data={"plan_only": "true"})
    assert r.status_code == 200 and r.json()["recurring"] == []


def test_cac_thang_xep_cu_truoc_moi_sau(sample):
    months = [m["month"] for m in sample["months"]]
    assert months == sorted(months) and len(months) == 12


def test_khoan_chua_ro_co_tu_khoa_goi_y(sample):
    unknown = [t for t in sample["transactions"] if t["category"] == "chua_ro_chi"]
    assert unknown and all(t["keyword"] for t in unknown)
    katinat = {t["keyword"] for t in unknown if "Katinat" in t["description"]}
    assert katinat == {"KATINAT SAIGON KAFE"}, "hai tiền tố khác nhau phải ra cùng một từ khoá"
    assert all(t["keyword"] is None for t in sample["transactions"] if t["category"] != "chua_ro_chi"
               and t["category"] != "chua_ro_thu")


def test_cap_tu_chuyen_co_ly_do_tach_san(sample):
    pair = next(p for p in sample["transfers"] if p["debit_time"].startswith("2026-09-04"))
    assert (pair["from"], pair["to"], pair["sent"], pair["received"], pair["fee"]) == ("VCB", "MOMO", 1_500_000, 1_497_800, 2_200)
    assert "cùng ngày" in pair["evidence"]
    assert pair["debit_has_time"] is False and pair["credit_has_time"] is True


def test_luat_rieng_duoc_ap_dung():
    r = client.post("/api/analyze", data={"sample": "true", "user_rules": json.dumps({"KATINAT SAIGON KAFE": "an_uong"})})
    body = r.json()
    katinat = [t for t in body["transactions"] if "Katinat" in t["description"]]
    assert katinat and all(t["category"] == "an_uong" and t["category_source"] == "user_rule" for t in katinat)
    assert body["meta"]["rules_applied"] == 1


def test_tai_file_len_va_tu_nhan_dien_nguon():
    vcb = f"{VCB_HEADER}\n06/10/2025,FT2,CHUYEN TIEN NAP VI MOMO,-1.000.000,29.000.000\n"
    momo = (f"{MOMO_HEADER}\n06-10-2025 14:00,MM1,Nhan tien,Nap Tien Tu The Vietcombank,\"+1,000,000d\",Thanh cong\n"
            f"06-10-2025 15:00,MM2,Thanh toan,Thanh Toan Highlands Coffee,\"-45,000d\",Thanh cong\n")
    r = client.post("/api/analyze", files=[("files", ("vcb.csv", vcb.encode(), "text/csv")),
                                           ("files", ("momo.csv", momo.encode(), "text/csv"))])
    assert r.status_code == 200, r.text
    body = r.json()
    assert {f["source"] for f in body["meta"]["files"]} == {"VCB", "MOMO"}
    assert len(body["transfers"]) == 1
    assert body["months"][0]["spending"] == 45_000


@pytest.mark.parametrize("data, files, code, text", [
    ({}, None, 422, "Chưa có file"),
    ({"sample": "true", "user_rules": "{hỏng"}, None, 422, "JSON"),
    ({"sample": "true", "user_rules": json.dumps({"CAFE": "ca_phe"})}, None, 422, "danh mục lạ"),
    ({}, [("files", ("x.csv", b"a,b\n1,2\n", "text/csv"))], 422, "Không nhận ra định dạng"),
])
def test_loi_tra_ve_thong_bao_de_hieu(data, files, code, text):
    r = client.post("/api/analyze", data=data, files=files)
    assert r.status_code == code
    assert text in r.json()["detail"]


def test_file_qua_lon_bi_tu_choi():
    big = b"x" * (5 * 1024 * 1024 + 1)
    r = client.post("/api/analyze", files=[("files", ("big.csv", big, "text/csv"))])
    assert r.status_code == 413


def test_danh_muc():
    r = client.get("/api/taxonomy")
    codes = {c["code"] for c in r.json()}
    assert {"an_uong", "tu_chuyen", "chua_ro_chi"} <= codes


def test_anh_linh_vat_doc_tu_thu_muc_nguon_khong_can_build(tmp_path, monkeypatch):
    import vnfin_api.app as m
    (tmp_path / "chao-don.png").write_bytes(b"\x89PNG fake")
    monkeypatch.setattr(m, "MASCOT_DIR", tmp_path)
    r = client.get("/mascot/chao-don.png")
    assert r.status_code == 200 and r.content == b"\x89PNG fake"
    assert client.get("/mascot/khong-co.png").status_code == 404
    # chưa có .png thì dùng tạm .webp, không để trình duyệt báo 404
    (tmp_path / "buon.webp").write_bytes(b"RIFF fake webp")
    r = client.get("/mascot/buon.png")
    assert r.status_code == 200 and r.content == b"RIFF fake webp"
    assert b"build-system" not in client.get("/mascot/..%2F..%2Fpyproject.toml").content


def test_loi_khong_luong_truoc_khong_lo_chi_tiet_ra_trinh_duyet(monkeypatch):
    import vnfin_api.app as api
    import vnfin_api.core as core

    def boom(*a, **k):
        raise RuntimeError("đường dẫn bí mật /home/ai-do/secret.xlsx")

    monkeypatch.setattr(core, "detect_recurring", boom)
    r = TestClient(api.app, raise_server_exceptions=False).post("/api/analyze", data={"sample": "true"})
    assert r.status_code == 500
    assert "secret" not in r.text and "RuntimeError" not in r.text


def test_file_excel_bung_ra_qua_lon_bi_tu_choi():
    import io
    import zipfile

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("xl/worksheets/sheet1.xml", b"0" * (61 * 1024 * 1024))   # nén còn vài chục KB
    r = client.post("/api/inspect", files=[("files", ("bom.xlsx", buf.getvalue(), "application/octet-stream"))])
    assert r.status_code == 200
    item = r.json()[0]
    assert item["ok"] is False and "quá lớn" in item["error"]

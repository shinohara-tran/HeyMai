"""Bộ công cụ dữ liệu thật (scripts/du_lieu_that.py), chạy trên sao kê mẫu thay cho sao kê thật."""
import importlib.util
import re
import shutil
from pathlib import Path

import pandas as pd

from vnfin import load_statements
from vnfin.checks import reconcile_balance

ROOT = Path(__file__).resolve().parents[1]
SAMPLES = ROOT / "data" / "samples"
spec = importlib.util.spec_from_file_location("du_lieu_that", ROOT / "scripts" / "du_lieu_that.py")
kit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(kit)


def test_che_sao_ke_giu_cau_truc_va_so_du_khop(tmp_path):
    src = tmp_path / "vietcombank.csv"
    shutil.copy(SAMPLES / "vietcombank.csv", src)
    out = kit.Redactor(["NGUYEN MINH AN"]).file(src)
    text = out.read_text(encoding="utf-8-sig")
    assert "NGUYEN" not in text and "MINH" not in text
    assert not re.search(r"(?<!\d)1903697416(?!\d)", text), "số tài khoản thật vẫn còn"
    before = load_statements([src]).transactions.sort_values("row_no").reset_index(drop=True)
    after = load_statements([out]).transactions.sort_values("row_no").reset_index(drop=True)
    assert len(after) == len(before) and after["txn_id"].is_unique
    assert (after["timestamp"] == before["timestamp"]).all() and (after["direction"] == before["direction"]).all()
    ratio = set((after["amount"].astype("int64") // before["amount"].astype("int64")).unique())
    assert len(ratio) == 1 and ratio.pop() in range(2, 10), "mọi số tiền nhân cùng một hệ số"
    assert reconcile_balance(after).ok, "số dư vẫn khớp từng dòng sau khi che"


def test_gan_nhan_roi_cham_chi_in_ti_le(tmp_path, capsys):
    folder = tmp_path / "an"
    folder.mkdir()
    for f in ["vietcombank.csv", "techcombank.csv", "momo.csv"]:
        shutil.copy(SAMPLES / f, folder / f)
    kit.export_labels(folder, ["NGUYEN MINH AN"], 60, overwrite=False)
    # điền nhãn bằng đáp án của dữ liệu mẫu, vài dòng "không nhớ"
    truth = kit.load_ground_truth(SAMPLES / "_ground_truth.csv")
    truth_of = dict(zip(truth["source"] + ":" + truth["ref"], truth["danh_muc"]))
    names = dict(zip(kit.load_taxonomy()["ma"], kit.load_taxonomy()["ten"]))
    app = pd.read_csv(folder / kit.APP, dtype=str)
    lab = pd.read_csv(folder / kit.LABELS, dtype=str, keep_default_na=False, encoding="utf-8-sig")
    lab["danh_muc"] = [names[truth_of[t]] for t in app["txn_id"]]
    lab.loc[:2, "danh_muc"] = "?"
    lab.to_csv(folder / kit.LABELS, index=False, encoding="utf-8-sig")
    capsys.readouterr()
    kit.score([folder], ["NGUYEN MINH AN"])
    out = capsys.readouterr().out
    assert "| Phân loại đúng, theo số giao dịch |" in out and "(57 dòng đã gán nhãn)" in out
    assert "NGUYEN" not in out and not re.search(r"\d{1,3}\.\d{3}\.\d{3}", out), "không in tên hay số tiền"


def test_gan_nhan_khong_ghi_de_nhan_da_co(tmp_path):
    shutil.copy(SAMPLES / "momo.csv", tmp_path / "momo.csv")
    kit.export_labels(tmp_path, ["NGUYEN MINH AN"], 10, overwrite=False)
    try:
        kit.export_labels(tmp_path, ["NGUYEN MINH AN"], 10, overwrite=False)
        raise AssertionError("phải từ chối ghi đè")
    except kit.VnfinError:
        pass


def test_ten_danh_muc_go_tay_van_khop():
    tax = kit.load_taxonomy()
    code_of = {kit.label_key(n): c for c, n in zip(tax["ma"], tax["ten"])}
    for typed, code in [("Hóa đơn&Viễn Thông", "hoa_don"), ("Chuyển tiền cho người khác", "chuyen_nguoi_khac"),
                        ("Tự chuyển giữa các tài khoản", "tu_chuyen"), ("Giải trí và xã hội", "giai_tri"), ("rút tiền mặt", "tien_mat")]:
        assert code_of.get(kit.label_key(typed)) == code, typed

"""Phát hiện khoản định kỳ: dữ liệu giả dựng tay cho từng tình huống, rồi chấm trên dữ liệu mẫu."""

from __future__ import annotations

import pandas as pd
import pytest

from vnfin import load_statements
from vnfin.categorize import categorize
from vnfin.evaluation import evaluate_recurring, load_ground_truth, load_recurring_truth
from vnfin.recurring import (
    BILL_KIND, FIXED, INCOME_KIND, OTHER_KIND, SAVING_KIND, SUBSCRIPTION_KIND, VARIABLE,
    amount_pattern, detect_recurring, find_period, fixed_monthly_total, series_key,
)
from vnfin.transfers import MatchConfig, match_transfers

from .conftest import SAMPLES

_seq = iter(range(1, 10**6))


def row(day: str, desc: str, amount: int, category: str, direction: str = "debit",
        source: str = "TCB", party=None, transfer_id=None) -> dict:
    n = next(_seq)
    return {"txn_id": f"{source}:X{n:06d}", "source": source, "timestamp": pd.Timestamp(day),
            "description": desc, "amount": amount, "direction": direction, "category": category,
            "counterparty": party, "transfer_id": transfer_id}


def frame(*rows: dict) -> pd.DataFrame:
    return pd.DataFrame(list(rows)).sort_values("timestamp").reset_index(drop=True)


def monthly(desc: str, amounts: list[int], category: str, day: int = 15, start: str = "2026-01",
            jitter: list[int] | None = None, **kw) -> list[dict]:
    months = pd.period_range(start, periods=len(amounts), freq="M")
    jitter = jitter or [0] * len(amounts)
    return [row(f"{m.year}-{m.month:02d}-{min(day + j, m.days_in_month):02d}", desc.format(i=i + 1, m=m.month),
                a, category, **kw) for i, (m, a, j) in enumerate(zip(months, amounts, jitter))]


def only(result, name_part: str):
    hits = [s for s in result.series if name_part.lower() in s.name.lower()]
    assert len(hits) == 1, [s.name for s in result.series]
    return hits[0]


# ------------------------------------------------------------------ khoá nhóm

def test_khoa_bo_ma_the_ma_hoa_don_va_thang():
    assert series_key("TT THE 97041234 NETFLIX.COM", None, "debit") == "chi|NETFLIX.COM"
    assert series_key("TT THE 97049999 NETFLIX.COM", None, "debit") == "chi|NETFLIX.COM"
    assert series_key("LUONG THANG 10/2025 CTY TNHH ABC", None, "credit") == "thu|LUONG THANG CTY TNHH ABC"
    assert series_key("TRA GOP KY 3 HD 554433", None, "debit") == series_key("TRA GOP KY 4 HD 112233", None, "debit")
    assert series_key("Thanh Toan Qr Highlands Coffee", None, "debit") == "chi|HIGHLANDS COFFEE"


def test_khoa_theo_nguoi_nhan_khi_sao_ke_co_cot_rieng():
    a = series_key("NGUYEN MINH AN chuyen tien thang 7", "NGUYEN VAN A", "debit")
    b = series_key("NGUYEN MINH AN ck tien nha T8", "NGUYEN VAN A", "debit")
    assert a == b == "chi|@NGUYEN VAN A"
    assert series_key("x", "NGUYEN VAN A", "credit") != a      # tiền vào từ cùng người là nhóm khác


# ------------------------------------------------------------------ chu kỳ và mức tiền

def test_chu_ky_thang_chiu_duoc_ngay_xe_dich_va_lo_mot_ky():
    days = pd.Series(pd.to_datetime(["2026-01-14", "2026-02-16", "2026-03-15", "2026-05-15", "2026-06-14"]))
    r = find_period(days)
    assert r is not None and r.period == "monthly" and r.missed == 1


def test_mua_ca_phe_lung_tung_khong_co_chu_ky():
    days = pd.Series(pd.to_datetime(["2026-01-02", "2026-01-03", "2026-01-09", "2026-01-30", "2026-02-02",
                                     "2026-02-21", "2026-03-01", "2026-03-04"]))
    assert find_period(days) is None


def test_hai_lan_khong_du_de_goi_la_dinh_ky():
    assert find_period(pd.Series(pd.to_datetime(["2026-01-15", "2026-02-15"]))) is None


def test_muc_tien_co_dinh_doi_gia_va_bien_dong():
    assert amount_pattern([260_000] * 6 + [299_000] * 6).pattern == FIXED
    assert amount_pattern([520_000, 523_000, 518_000, 526_000]).pattern == FIXED     # tính theo USD, nhích nhẹ
    assert amount_pattern([296_000, 361_000, 448_000, 410_000, 494_000]).pattern == VARIABLE


def test_ba_hoa_don_nuoc_tinh_co_gan_bang_nhau_khong_thanh_doi_gia():
    # 134k, 135,5k rồi 102k: chỉ ba lần thì chưa đủ để nói "vừa đổi giá"
    assert amount_pattern([133_967, 135_536, 101_827]).pattern == VARIABLE


# ------------------------------------------------------------------ phát hiện

def test_dich_vu_doi_gia_van_la_mot_khoan_va_bao_dung_mot_lan():
    tx = frame(*monthly("TT THE 9704{i}123 NETFLIX.COM", [260_000] * 4 + [299_000] * 4, "giai_tri",
                        jitter=[0, 1, -1, 0, 1, 0, -1, 0]))
    s = only(detect_recurring(tx), "netflix")
    assert s.kind == SUBSCRIPTION_KIND and s.pattern == FIXED and s.count == 8
    assert [(c.date, c.old, c.new, c.confirmed, c.up) for c in s.changes] == [("2026-05-16", 260_000, 299_000, True, True)]
    assert s.amount == 299_000 and s.next_date == "2026-09-15"


def test_vua_doi_gia_mot_lan_thi_bao_nhung_chua_xac_nhan():
    tx = frame(*monthly("SPOTIFY AB", [59_000] * 5 + [49_000], "giai_tri"))
    s = only(detect_recurring(tx), "spotify")
    assert len(s.changes) == 1 and not s.changes[0].confirmed and not s.changes[0].up
    assert s.amount == 49_000


def test_mot_lan_lech_chen_giua_khong_phai_doi_gia():
    tx = frame(*monthly("CALIFORNIA FITNESS", [550_000] * 4 + [275_000] + [550_000] * 4, "suc_khoe"))
    s = only(detect_recurring(tx), "california")
    assert s.pattern == FIXED and s.changes == []


def test_tien_dien_bien_dong_khong_bao_gio_bao_doi_gia():
    tx = frame(*monthly("THANH TOAN TIEN DIEN EVN {m:02d}2026", [296_579, 361_133, 448_127, 410_648, 494_136,
                                                                   378_270, 516_838, 695_058], "hoa_don", day=8,
                        source="VCB"))
    s = only(detect_recurring(tx), "dien")
    assert s.pattern == VARIABLE and s.kind == BILL_KIND and s.changes == []
    assert s.amount == 517_000      # trung vị 3 lần gần nhất, làm tròn nghìn
    assert (s.amount_min, s.amount_max) == (296_579, 695_058)


def test_phi_gym_thuoc_danh_muc_linh_hoat_van_la_dinh_ky():
    tx = frame(*monthly("TT THE 9704{i}55 CALIFORNIA FITNESS", [550_000] * 5, "suc_khoe", day=2))
    s = only(detect_recurring(tx), "california")
    assert s.kind == SUBSCRIPTION_KIND and s.category == "suc_khoe"


def test_loai_khoan_theo_nhom_danh_muc():
    tx = frame(
        *monthly("LUONG THANG {m:02d} CTY ABC", [15_000_000] * 4, "luong", day=5, direction="credit", source="VCB"),
        *monthly("GUI TIET KIEM KY HAN 6 THANG", [1_500_000] * 4, "tiet_kiem", day=7, source="VCB"),
        *monthly("CK TIEN NHA T{m} CHU NHA", [3_500_000] * 4, "nha_o", day=3, source="VCB"),
        *monthly("CHUYEN TIEN GD 12{i}45 NGUYEN THI MAI", [2_000_000] * 4, "chuyen_nguoi_khac", day=10, source="VCB"),
    )
    kinds = {s.name: s.kind for s in detect_recurring(tx).series}
    assert kinds == {"Luong Thang Cty Abc": INCOME_KIND, "Gui Tiet Kiem Ky Han": SAVING_KIND,
                     "Tien Nha Chu Nha": BILL_KIND, "Nguyen Thi Mai": OTHER_KIND}


def test_thu_tu_hien_thi_thu_nhap_truoc_roi_tien_lon_truoc():
    tx = frame(
        *monthly("NETFLIX.COM", [260_000] * 3, "giai_tri"),
        *monthly("CK TIEN NHA T{m} CHU NHA", [3_500_000] * 3, "nha_o", day=3),
        *monthly("LUONG CTY ABC", [15_000_000] * 3, "luong", day=5, direction="credit"),
    )
    assert [s.kind for s in detect_recurring(tx).series] == [INCOME_KIND, BILL_KIND, SUBSCRIPTION_KIND]


def test_hai_dich_vu_chung_mot_ten_thanh_toan_tach_theo_muc_tien():
    tx = frame(*monthly("APPLE.COM/BILL", [19_000] * 5, "giai_tri", day=3),
               *monthly("APPLE.COM/BILL", [59_000] * 5, "giai_tri", day=20))
    amounts = sorted(s.amount for s in detect_recurring(tx).series)
    assert amounts == [19_000, 59_000]


def test_tien_nha_tra_cho_nguoi_nhan_kem_vai_khoan_lat_vat():
    rent = monthly("NGUYEN MINH AN chuyen khoan", [3_500_000] * 5, "chuyen_nguoi_khac", day=5, source="MB",
                   party="NGUYEN VAN CHU")
    extra = [row(d, "NGUYEN MINH AN chuyen khoan", a, "chuyen_nguoi_khac", source="MB", party="NGUYEN VAN CHU")
             for d, a in [("2026-01-09", 120_000), ("2026-01-22", 85_000), ("2026-03-02", 40_000),
                          ("2026-03-04", 300_000), ("2026-04-18", 65_000)]]
    s = only(detect_recurring(frame(*rent, *extra)), "nguyen van chu")
    assert s.count == 5 and s.amount == 3_500_000 and s.pattern == FIXED


def test_quan_ca_phe_quen_khong_phai_dinh_ky():
    days = ["2026-01-02", "2026-01-03", "2026-01-09", "2026-01-30", "2026-02-02", "2026-02-21",
            "2026-03-01", "2026-03-04", "2026-03-05", "2026-04-11"]
    tx = frame(*[row(d, "THANH TOAN QR HIGHLANDS COFFEE", 45_000, "an_uong", source="MOMO") for d in days])
    assert detect_recurring(tx).series == []


def test_tu_chuyen_va_khoan_ghi_tay_khong_tham_gia():
    nap = [row(f"2026-0{m}-{d:02d}", "CHUYEN TIEN GD 1 NAP VI MOMO", 1_000_000, "tu_chuyen", source="VCB",
               transfer_id=f"T{m}{d}") for m in range(1, 7) for d in (3, 17)]
    cho = [row(f"2026-0{m}-{d:02d}", "CHUYEN TIEN GD 1 NAP VI MOMO", 900_000, "chuyen_nguoi_khac", source="VCB",
               transfer_id=f"R{m}{d}") for m in range(1, 7) for d in (4, 18)]     # cặp đang chờ xác nhận
    tay = monthly("Tiền gửi xe", [100_000] * 5, "di_chuyen", source="MANUAL")
    assert detect_recurring(frame(*nap, *cho, *tay)).series == []


def test_dich_vu_ngung_tru_tien_thi_khong_con_hoat_dong():
    tx = frame(*monthly("SPOTIFY AB", [59_000] * 4, "giai_tri"),              # tới 15/04
               row("2026-07-30", "THANH TOAN QR PHO 24", 60_000, "an_uong"))  # sao kê TCB còn tới 30/07
    s = only(detect_recurring(tx), "spotify")
    assert not s.active and s.seen_until == "2026-07-30"
    assert fixed_monthly_total(detect_recurring(tx)) == 0


def test_ngay_cuoi_lay_theo_chinh_sao_ke_chua_khoan_do():
    # Ví MoMo xuất tới tháng 7, nhưng thẻ Techcombank chỉ tới 20/04: Spotify vẫn đang chạy.
    tx = frame(*monthly("SPOTIFY AB", [59_000] * 4, "giai_tri", source="TCB"),
               row("2026-04-20", "THANH TOAN QR PHO 24", 60_000, "an_uong", source="TCB"),
               row("2026-07-30", "Thanh Toan Qr Pho 24", 60_000, "an_uong", source="MOMO"))
    s = only(detect_recurring(tx), "spotify")
    assert s.active and not s.overdue and s.seen_until == "2026-04-20"


def test_qua_ngay_du_kien_ma_chua_thay_thi_danh_dau_tre():
    tx = frame(*monthly("VIETTEL TRA SAU", [200_000] * 4, "hoa_don", day=10),
               row("2026-05-14", "THANH TOAN QR PHO 24", 60_000, "an_uong"))
    s = only(detect_recurring(tx), "viettel")
    assert s.active and s.overdue and s.next_date == "2026-05-10"


def test_ngay_31_sang_thang_ngan_thi_lui_ve_cuoi_thang():
    tx = frame(*[row(d, "PHI QUAN LY CHUNG CU", 300_000, "nha_o") for d in
                 ["2025-10-31", "2025-11-30", "2025-12-31", "2026-01-31"]])
    assert only(detect_recurring(tx), "chung cu").next_date == "2026-02-28"


def test_hang_tuan_quy_ra_moi_thang():
    days = pd.date_range("2026-01-05", periods=8, freq="7D")
    tx = frame(*[row(str(d.date()), "BAN HOC TIENG ANH", 200_000, "hoc_tap") for d in days])
    s = only(detect_recurring(tx), "hoc tieng anh")
    assert s.period == "weekly" and s.monthly_amount == 870_000 and s.typical_day is None


def test_ma_khoan_on_dinh_giua_cac_lan_phan_tich():
    a = detect_recurring(frame(*monthly("NETFLIX.COM", [260_000] * 3, "giai_tri")))
    b = detect_recurring(frame(*monthly("TT THE 97041 NETFLIX.COM", [260_000] * 5, "giai_tri", start="2025-11")))
    assert a.series[0].id == b.series[0].id
    assert set(b.membership) == set(b.series[0].txn_ids)


def test_bang_rong():
    empty = frame(row("2026-01-01", "x", 1, "an_uong")).iloc[0:0]
    assert detect_recurring(empty).series == []


# ------------------------------------------------------------------ trên dữ liệu mẫu

@pytest.fixture(scope="module")
def sample_run(sample_files):
    raw = load_statements(sample_files).transactions
    tx = categorize(match_transfers(raw, MatchConfig(owner_names=("NGUYEN MINH AN",))).transactions)
    return raw, detect_recurring(tx)


def test_dap_an_dinh_ky_khop_bo_sinh():
    truth = load_ground_truth(SAMPLES / "_ground_truth.csv")
    rec = load_recurring_truth(SAMPLES / "_recurring_truth.csv")
    counts = truth.loc[truth["ma_dinh_ky"] != "", "ma_dinh_ky"].value_counts()
    assert len(rec) == 11
    assert dict(zip(rec["ma_dinh_ky"], rec["so_lan"].astype(int))) == counts.to_dict()


def test_dat_tieu_chi_tren_du_lieu_mau(sample_run):
    _raw, result = sample_run
    ev = evaluate_recurring(result.series, load_ground_truth(SAMPLES / "_ground_truth.csv"),
                            load_recurring_truth(SAMPLES / "_recurring_truth.csv"))
    assert ev.meets_plan(), ev
    assert len(ev.found) == 11 and ev.false_positives == [] and ev.split == []
    assert ev.kind_correct == ev.pattern_correct == 11
    assert ev.changes_found == ev.changes_expected == 3 and ev.changes_false == []


def test_nap_vi_khong_bi_coi_la_dinh_ky(sample_run):
    _raw, result = sample_run
    assert not any("NAP" in s.key or "NGUYEN MINH AN" in s.key for s in result.series)


def test_chi_ba_thang_cuoi_van_tim_du(sample_files):
    raw = load_statements(sample_files).transactions
    start, end = pd.Timestamp("2026-07-01"), pd.Timestamp("2026-10-01")
    part = raw[(raw["timestamp"] >= start) & (raw["timestamp"] < end)]
    tx = categorize(match_transfers(part, MatchConfig(owner_names=("NGUYEN MINH AN",))).transactions)
    ev = evaluate_recurring(detect_recurring(tx).series, load_ground_truth(SAMPLES / "_ground_truth.csv"),
                            load_recurring_truth(SAMPLES / "_recurring_truth.csv"), period=(start, end))
    assert len(ev.found) >= 10 and len(ev.false_positives) <= 2 and not ev.changes_false

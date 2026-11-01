#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Bo sinh du lieu sao ke ngan hang / vi dien tu Viet Nam (du lieu gia lap).

Mo hinh ba TAI KHOAN RIENG BIET, moi giao dich chi thuoc ve mot nguon:
  - vietcombank.csv : tai khoan chinh. Luong vao, chi phi co dinh, chuyen tien
                      sang TCB va MoMo. Mo ta VIET HOA KHONG DAU, chi co NGAY
                      (khong co gio), co cot so du luy ke de doi chieu.
  - techcombank.csv : tai khoan phu dung the. Mua sam, giai tri, suc khoe,
                      dich vu dang ky. Tach cot Ghi no / Ghi co, co ca gio.
  - momo.csv        : vi dien tu. Chi tieu nho hang ngay. Nap tien tu VCB.
                      So tien co hau to d, mo ta bi Title Case.

Cac "bay" gai san cho khau phan tich:
  * NHAN DANH MUC KHONG CO trong ba file dau vao. Dap an nam o file
    _ground_truth.csv, chi dung de CHAM DIEM, khong duoc dua vao pipeline.
  * Chuyen tien cho chinh minh: VCB -> MoMo va VCB -> TCB. Hai dau ghi mo ta
    khac nhau. VCB chi co ngay (khong gio) nen phai ghep theo NGAY + SO TIEN.
    Mot so cap bi tru phi nen so tien hai dau LECH NHAU.
  * Giao dich moi nhu that de bay ghep nham: chuyen tien cho nguoi khac dung
    bang so tien mot lan nap vi, cung ngay.
  * Dich vu dang ky doi gia giua ky: Netflix tang, Spotify giam.
  * Giao dich dinh ky ngay xe dich +/-1. 11 khoan dinh ky, dap an o
    _recurring_truth.csv va cot ma_dinh_ky cua _ground_truth.csv.
  * Luong tang tu thang thu 7.
  * Tien dien nuoc dao dong theo mua (he so 1.6 thang 5-8).
  * Ban ghi trung lap, giao dich hoan tien, chi tieu dot bien.
  * Gui tiet kiem hang thang: tien roi tai khoan nhung KHONG phai chi tieu,
    va khac tu chuyen o cho chi co MOT dau trong du lieu.
  * Khoan co dinh nam trong danh muc "linh hoat": phi gym hang thang (suc khoe).
  * MERCHANT MOI o 3 thang cuoi, 9 thang dau khong co: kiem tra bo phan loai
    co tong quat duoc hay chi hoc thuoc long danh sach cua hang.

Nhan danh muc theo dung file src/vnfin/data/taxonomy.csv.

Hai nguon ngau nhien:
  * random (seed 42): toan bo du lieu goc cua cac phien ban truoc.
  * rng2 (seed 2026): MOI THU THEM VAO SAU. Nho vay du lieu tu chuyen tien
    (48 cap, 13 cap lech phi, 7 giao dich moi) giu nguyen y het qua cac phien ban.
"""

import argparse
import csv
import os
import random
import re
from datetime import date, datetime, timedelta

random.seed(42)
rng2 = random.Random(2026)

START = date(2025, 10, 1)
MONTHS = 12
VCB_OPENING = 18_500_000

# Kinh te cua nguoi dung mo phong: nhan vien van phong tre o thanh pho.
# Duoc chon de du dong mong nhung duong, so du VCB khong bao gio am.
SALARY = 15_500_000
SALARY_RAISE = 500_000       # tang luong tu thang thu 7
RENT = 3_500_000
SAVINGS = 1_500_000          # gui tiet kiem online moi thang
INSURANCE = 420_000          # phi bao hiem hang thang
GYM = 550_000                # phi tap gym hang thang

# Tach lai danh muc ma khong doi chuoi ngau nhien chinh: boc tham nhu cu,
# roi doi nhan theo ten cua hang.
GROCERY = {"WINMART+", "BACH HOA XANH"}          # an_uong -> nhu_yeu_pham
RELABEL = {"FAHASA": "hoc_tap"}                  # mua_sam -> hoc_tap

# Merchant chi xuat hien tu thang thu 10 (thang 7-9/2026): giai doan kiem tra.
NEW_FROM_MONTH = 9
NEW_SHARE = 0.35
NEW_MERCHANTS = {
    "an_uong": ["KATINAT SAIGON KAFE", "GRAB FOOD", "PHO 24", "TOCO TOCO", "KFC VIET NAM"],
    "nhu_yeu_pham": ["LOTTE MART", "COOPMART", "MM MEGA MARKET"],
    "di_chuyen": ["MAI LINH TAXI", "SHELL", "BAI GIU XE VINCOM"],
    "mua_sam": ["TIKTOK SHOP", "THE GIOI DI DONG", "HASAKI", "GUARDIAN"],
    "giai_tri": ["LOTTE CINEMA", "BHD STAR", "PLAYSTATION STORE"],
    "suc_khoe": ["NHA THUOC AN KHANG", "BENH VIEN TAM ANH"],
    "hoc_tap": ["NHA SACH PHUONG NAM", "ELSA SPEAK"],
}

# ---------------------------------------------------------------- danh muc chi
# nhan -> (trong so, [mau mo ta], (min, max), [merchant])
# Trong so = tan suat tuong doi. So tien lech phai: da so nho, it khi lon.
CATS = {
    "an_uong": (48, ["THANH TOAN QR {M}", "TT THE 9704{C} {M}", "MUA HANG {M}"],
                (25_000, 180_000),
                ["HIGHLANDS COFFEE", "THE COFFEE HOUSE", "BUN CHA HA NOI",
                 "COM TAM 86", "CIRCLE K", "WINMART+", "BACH HOA XANH",
                 "PHUC LONG", "GONG CHA", "BANH MI HUYNH HOA"]),
    "di_chuyen": (24, ["TT THE 9704{C} {M}", "THANH TOAN DICH VU {M}"],
                  (18_000, 120_000),
                  ["GRAB", "BE GROUP", "XANH SM", "PETROLIMEX", "VETC NAP TIEN"]),
    "mua_sam": (14, ["TT THE 9704{C} {M}", "THANH TOAN QR {M}"],
                (99_000, 900_000),
                ["SHOPEE", "LAZADA", "TIKI", "UNIQLO", "FAHASA",
                 "DIEN MAY XANH", "CELLPHONES", "ASKIN"]),
    "giai_tri": (9, ["TT THE 9704{C} {M}"],
                 (45_000, 280_000),
                 ["CGV CINEMAS", "GALAXY CINE", "STEAM GAMES", "KARAOKE ICOOL"]),
    "suc_khoe": (5, ["THANH TOAN {M}", "TT THE 9704{C} {M}"],
                 (60_000, 600_000),
                 ["NHA THUOC LONG CHAU", "PHARMACITY", "PHONG KHAM DA KHOA"]),
}

# Nguon nao ganh danh muc nao
MOMO_CATS = ["an_uong", "di_chuyen"]
TCB_CATS = ["mua_sam", "giai_tri", "suc_khoe"]

# Dich vu dang ky tren the TCB: (nhan hien thi, ngay trong thang, lich gia)
# lich gia = list 12 phan tu, mot gia cho moi thang -> cho phep gai doi gia
NETFLIX = [260_000] * 6 + [299_000] * 6          # tang gia tu thang thu 7
SPOTIFY = [59_000] * 9 + [49_000] * 3            # giam gia tu thang thu 10

# DAP AN cho mo-dun dinh ky: 11 khoan gai san. Chi dung de cham diem.
#   ma -> (ten, nhom, kieu so tien, lich gia 12 thang neu co doi gia)
# nhom: thu_nhap | de_danh | hoa_don (nghia vu phai tra) | dang_ky (dich vu dang ky)
# kieu: co_dinh (so tien giu nguyen, co the doi gia mot lan) | bien_dong (dien nuoc)
# Tu chuyen tien (nap vi 2 lan/thang) KHONG phai khoan dinh ky: tien van la cua minh.
RECURRING = {
    "luong":     ("Luong",              "thu_nhap", "co_dinh",
                  [SALARY + (SALARY_RAISE if m >= 6 else 0) for m in range(MONTHS)]),
    "tien_nha":  ("Tien nha",           "hoa_don",  "co_dinh",   None),
    "dien":      ("Tien dien EVN",      "hoa_don",  "bien_dong", None),
    "nuoc":      ("Tien nuoc",          "hoa_don",  "bien_dong", None),
    "viettel":   ("Viettel tra sau",    "hoa_don",  "co_dinh",   None),
    "tra_gop":   ("Tra gop",            "hoa_don",  "co_dinh",   None),
    "tiet_kiem": ("Gui tiet kiem",      "de_danh",  "co_dinh",   None),
    "bao_hiem":  ("Bao hiem AIA",       "hoa_don",  "co_dinh",   None),
    "netflix":   ("Netflix",            "dang_ky",  "co_dinh",   NETFLIX),
    "spotify":   ("Spotify",            "dang_ky",  "co_dinh",   SPOTIFY),
    "gym":       ("California Fitness", "dang_ky",  "co_dinh",   None),
}

_counter = {"VCB": 0, "TCB": 0, "MOMO": 0, "PAIR": 0}


def ref(src):
    _counter[src] += 1
    n = _counter[src]
    return {"VCB": f"FT{n:08d}", "TCB": f"TCB{n:09d}", "MOMO": f"MM{n:010d}"}[src]


def pair_id():
    _counter["PAIR"] += 1
    return f"TR{_counter['PAIR']:03d}"


def card():
    return f"{random.randint(1000, 9999)}"


def gid():
    return f"{random.randint(100000, 999999)}"


def card2():
    return f"{rng2.randint(1000, 9999)}"


def txn(src, when, desc, amount, income, label, pair="", new=False, rec=""):
    """when = datetime. VCB se chi in phan ngay khi xuat file.
    new=True: giao dich them vao sau, moi phep boc tham lien quan dung rng2.
    rec: ma khoan dinh ky (xem RECURRING) - chi ghi vao dap an, KHONG boc tham gi them."""
    return {"src": src, "when": when, "desc": desc, "amount": int(amount),
            "income": income, "label": label, "pair": pair, "ref": ref(src), "new": new,
            "rec": rec}


def at(d, lo=7, hi=22):
    return datetime.combine(d, datetime.min.time()) + timedelta(
        hours=random.randint(lo, hi), minutes=random.randint(0, 59))


def at2(d, lo=7, hi=22):
    return datetime.combine(d, datetime.min.time()) + timedelta(
        hours=rng2.randint(lo, hi), minutes=rng2.randint(0, 59))


def pick_spend(cats, m):
    """Chon mot giao dich chi tieu ngau nhien trong nhom danh muc cho truoc.

    Cac phep boc tham tu `random` giu DUNG thu tu nhu phien ban cu; moi thu
    them vao (doi nhan, merchant moi) chi dung rng2.
    """
    weights = [CATS[c][0] for c in cats]
    label = random.choices(cats, weights=weights)[0]
    _w, tpls, (lo, hi), merchants = CATS[label]
    tpl = random.choice(tpls)
    merchant = random.choice(merchants)
    c, g = card(), gid()
    amt = lo + (hi - lo) * random.random() ** 2.2     # lech phai

    if label == "an_uong" and merchant in GROCERY:
        label = "nhu_yeu_pham"
    label = RELABEL.get(merchant, label)
    if m >= NEW_FROM_MONTH and label in NEW_MERCHANTS and rng2.random() < NEW_SHARE:
        merchant = rng2.choice(NEW_MERCHANTS[label])

    desc = tpl.replace("{M}", merchant).replace("{C}", c).replace("{G}", g)
    return label, desc, int(amt) // 1000 * 1000


def round_up(x, step=500_000):
    return int(-(-x // step) * step)


def build():
    txns, cur = [], START

    for m in range(MONTHS):
        year, month = cur.year, cur.month
        last_day = (date(year + month // 12, month % 12 + 1, 1) - timedelta(days=1)).day
        day = lambda a, b: date(year, month, min(max(1, random.randint(a, b)), last_day))
        day2 = lambda a, b: date(year, month, min(max(1, rng2.randint(a, b)), last_day))

        # ---------------------------------------------------- VI MOMO: chi tieu
        momo = []
        for _ in range(random.randint(20, 30)):
            label, desc, amt = pick_spend(MOMO_CATS, m)
            momo.append(txn("MOMO", at(day(1, last_day)), desc, amt, False, label))

        # ------------------------------------------ THE TECHCOMBANK: chi tieu
        tcb = []
        for _ in range(random.randint(8, 14)):
            label, desc, amt = pick_spend(TCB_CATS, m)
            tcb.append(txn("TCB", at(day(1, last_day)), desc, amt, False, label))

        # dich vu dang ky, ngay xe dich +/-1, gia doi giua ky
        for name, dom, prices, rec in (("NETFLIX.COM", 15, NETFLIX, "netflix"),
                                       ("SPOTIFY AB", 22, SPOTIFY, "spotify")):
            d = day(dom - 1, dom + 1)
            tcb.append(txn("TCB", at(d), f"TT THE 9704{card()} {name}",
                           prices[m], False, "giai_tri", rec=rec))

        # -------------------------------------------- VIETCOMBANK: co dinh
        vcb = []
        luong = SALARY + (SALARY_RAISE if m >= 6 else 0)
        vcb.append(txn("VCB", at(day(4, 6)), f"LUONG THANG {month:02d}/{year} CTY TNHH ABC",
                       luong, True, "luong", rec="luong"))
        vcb.append(txn("VCB", at(day(2, 4)), f"CK TIEN NHA T{month:02d} CHU NHA",
                       RENT, False, "nha_o", rec="tien_nha"))
        mua = 1.6 if month in (5, 6, 7, 8) else 1.0
        vcb.append(txn("VCB", at(day(7, 9)), f"THANH TOAN TIEN DIEN EVN {month:02d}{year}",
                       int(random.uniform(180_000, 520_000) * mua), False, "hoa_don", rec="dien"))
        vcb.append(txn("VCB", at(day(7, 9)), f"THANH TOAN TIEN NUOC {month:02d}{year}",
                       int(random.uniform(90_000, 180_000)), False, "hoa_don", rec="nuoc"))
        vcb.append(txn("VCB", at(day(9, 11)), f"TT THE 9704{card()} VIETTEL TRA SAU",
                       200_000, False, "hoa_don", rec="viettel"))
        vcb.append(txn("VCB", at(day(24, 26)), f"TRA GOP KY {m + 1} HD {gid()}",
                       1_650_000, False, "tra_no", rec="tra_gop"))
        # tich luy va bao hiem (rng2)
        vcb.append(txn("VCB", at2(day2(6, 8)), "GUI TIET KIEM ONLINE KY HAN 6 THANG",
                       SAVINGS, False, "tiet_kiem", new=True, rec="tiet_kiem"))
        vcb.append(txn("VCB", at2(day2(19, 21)), "TT PHI BAO HIEM AIA HD 77120456",
                       INSURANCE, False, "bao_hiem", new=True, rec="bao_hiem"))

        # chuyen tien cho nguoi khac (KHONG phai tu chuyen)
        for _ in range(random.randint(0, 2)):
            who = random.choice(["NGUYEN VAN AN", "TRAN THI BICH",
                                 "LE MINH HOANG", "PHAM THU HA"])
            vcb.append(txn("VCB", at(day(1, last_day)),
                           f"CHUYEN TIEN GD {gid()} {who}",
                           random.randint(100, 800) * 1000, False, "chuyen_nguoi_khac"))

        # thu nhap phu
        if random.random() < 0.3:
            vcb.append(txn("VCB", at(day(10, 28)), f"CK NHAN TIEN GD {gid()} CTY TNHH XYZ",
                           random.randint(1_500, 6_000) * 1000, True, "thu_nhap_phu"))

        # chi tieu dot bien
        if random.random() < 0.2:
            vcb.append(txn("VCB", at(day(5, 25)), f"TT THE 9704{card()} DIEN MAY XANH",
                           random.randint(4_000, 9_000) * 1000, False, "mua_sam"))

        # ------------------------------------- TU CHUYEN TIEN: VCB -> MOMO/TCB
        # Nap du cho phan chi tieu cua tung nguon, lam tron len 500k,
        # chia thanh 2 lan nap: dau thang va giua thang.
        for dest, spends, kw_out, kw_in in (
            ("MOMO", momo, "NAP VI MOMO", "Nap tien tu the Vietcombank"),
            ("TCB", tcb, "CK TK 19036{N} NGUYEN MINH AN", "CK DEN NGUYEN MINH AN CHUYEN TIEN"),
        ):
            need = round_up(sum(t["amount"] for t in spends) * random.uniform(0.95, 1.1))
            parts = [round_up(need * 0.6), round_up(need * 0.4)]
            for i, amt in enumerate(parts):
                if amt <= 0:
                    continue
                d = day(2, 5) if i == 0 else day(15, 18)
                pid = pair_id()
                out_desc = kw_out.replace("{N}", str(random.randint(10000, 99999)))
                vcb.append(txn("VCB", at(d), f"CHUYEN TIEN GD {gid()} {out_desc}",
                               amt, False, "tu_chuyen", pid))
                # Dau nhan: phan lon khop so tien, mot so bi tru phi
                got = amt - random.choice([1_100, 2_200]) if random.random() < 0.2 else amt
                arrive = at(d) + timedelta(minutes=random.randint(0, 9))
                leg = txn(dest, arrive, kw_in, got, True, "tu_chuyen", pid)
                (momo if dest == "MOMO" else tcb).append(leg)

        # ------------------------------------------- BAY: giao dich moi nhu that
        # Chuyen tien cho nguoi khac dung bang so tien mot lan nap vi, cung ngay.
        if random.random() < 0.3:
            naps = [t for t in vcb if t["label"] == "tu_chuyen"]
            if naps:
                moi = random.choice(naps)
                vcb.append(txn("VCB", moi["when"] + timedelta(minutes=20),
                               f"CHUYEN TIEN GD {gid()} NGUYEN VAN AN",
                               moi["amount"], False, "chuyen_nguoi_khac"))

        # ------------------------------------------- KHOAN THEM SAU (rng2)
        # Them SAU buoc nap vi de so tien nap vi giu nguyen. Phan nap du do lam
        # tron len 500k (trung binh ~0,5 trieu/thang/nguon) da gan bu cho cac khoan nay.
        tcb.append(txn("TCB", at2(day2(1, 3)), f"TT THE 9704{card2()} CALIFORNIA FITNESS",
                       GYM, False, "suc_khoe", new=True, rec="gym"))
        if rng2.random() < 0.3:
            merchant = rng2.choice(["UDEMY", "COURSERA"])
            if m >= NEW_FROM_MONTH and rng2.random() < NEW_SHARE:
                merchant = rng2.choice(NEW_MERCHANTS["hoc_tap"])
            tcb.append(txn("TCB", at2(day2(1, last_day)), f"TT THE 9704{card2()} {merchant}",
                           rng2.randint(150, 600) * 1000, False, "hoc_tap", new=True))
        if rng2.random() < 0.35:
            quy = rng2.choice(["UNG HO TRAI TIM MOMO", "UNG HO QUY VI TRE EM VIET NAM"])
            momo.append(txn("MOMO", at2(day2(1, last_day)), quy,
                            rng2.randint(20, 200) * 1000, False, "cho_di", new=True))

        txns += vcb + momo + tcb
        cur = date(year + month // 12, month % 12 + 1, 1)

    txns.sort(key=lambda t: t["when"])

    # ------------------------------------------- nhieu co chu dich khi xuat file
    dirty = []
    for t in txns:
        dirty.append(t)
        rr = rng2 if t["new"] else random     # giao dich moi khong duoc lam lech chuoi goc
        if t["label"] != "tu_chuyen" and rr.random() < 0.015:
            dup = dict(t)                                   # ban ghi trung
            dirty.append(dup)
        if t["label"] not in ("tu_chuyen",) and not t["income"] and rr.random() < 0.012:
            r = dict(t)
            r["desc"] = ("HOAN TIEN " + t["desc"]) if t["src"] != "MOMO" else "Hoan tien " + t["desc"]
            r["income"], r["label"], r["pair"], r["rec"] = True, "hoan_tien", "", ""
            r["ref"] = ref(t["src"])
            dirty.append(r)
    return dirty


def write_all(txns, out_dir):
    vn = lambda n: f"{n:,}".replace(",", ".")
    path = lambda name: os.path.join(out_dir, name)
    bal = VCB_OPENING

    # ---- Vietcombank: 1 cot so tien am/duong, CHI CO NGAY, co so du luy ke
    # Ban ghi trung (do xuat chong ky) la dong y het dong goc, KE CA so du:
    # no khong phai giao dich moi nen khong duoc lam so du thay doi.
    with open(path("vietcombank.csv"), "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["Ngay giao dich", "So tham chieu", "Mo ta", "So tien", "So du"])
        balance_at = {}
        for t in (x for x in txns if x["src"] == "VCB"):
            amt = t["amount"] if t["income"] else -t["amount"]
            if t["ref"] not in balance_at:
                bal += amt
                balance_at[t["ref"]] = bal
                # Tai khoan thanh toan thuong khong the am: du lieu phi thuc te thi dung lai.
                if bal < 0:
                    raise SystemExit(f"So du VCB am ({bal:,}) tai {t['when']:%d/%m/%Y} {t['desc']} "
                                     "- hay chinh lai SALARY/RENT/VCB_OPENING.")
            w.writerow([t["when"].strftime("%d/%m/%Y"), t["ref"], t["desc"],
                        ("-" if amt < 0 else "") + vn(abs(amt)), vn(balance_at[t["ref"]])])

    # ---- Techcombank: tach ghi no / ghi co, co ca gio
    with open(path("techcombank.csv"), "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["Ngay", "So but toan", "Noi dung giao dich", "Ghi no", "Ghi co"])
        for t in (x for x in txns if x["src"] == "TCB"):
            w.writerow([t["when"].strftime("%Y-%m-%d %H:%M:%S"), t["ref"], t["desc"],
                        "" if t["income"] else f"{t['amount']:,}",
                        f"{t['amount']:,}" if t["income"] else ""])

    # ---- MoMo: hau to d, mo ta Title Case, co cot loai giao dich
    with open(path("momo.csv"), "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["Thoi gian", "Ma giao dich", "Loai giao dich", "Mo ta",
                    "So tien", "Trang thai"])
        for t in (x for x in txns if x["src"] == "MOMO"):
            if t["income"]:
                kind = "Nhan tien" if t["label"] == "tu_chuyen" else "Hoan tien"
                money = f"+{t['amount']:,}d"
            else:
                kind = "Thanh toan"      # vi MoMo chi tieu cho merchant, khong chuyen cho nguoi
                money = f"-{t['amount']:,}d"
            # Vi dien tu khong "thanh toan the": doi tien to cua the ngan hang thanh cach MoMo ghi.
            desc = re.sub(r"TT THE 9704\d+ ", "THANH TOAN ", t["desc"])
            w.writerow([t["when"].strftime("%d-%m-%Y %H:%M"), t["ref"], kind,
                        desc.title(), money, "Thanh cong"])

    # ---- DAP AN: chi dung de cham diem, KHONG duoc dua vao pipeline
    # Moi giao dich THAT chi xuat hien mot lan (ban ghi trung khong phai giao dich).
    with open(path("_ground_truth.csv"), "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["nguon", "ma_tham_chieu", "ngay", "so_tien", "chieu",
                    "danh_muc", "la_tu_chuyen", "ma_cap", "ma_dinh_ky"])
        seen = set()
        for t in txns:
            if (t["src"], t["ref"]) in seen:
                continue
            seen.add((t["src"], t["ref"]))
            w.writerow([t["src"], t["ref"], t["when"].strftime("%Y-%m-%d"),
                        t["amount"], "thu" if t["income"] else "chi",
                        t["label"], "1" if t["label"] == "tu_chuyen" else "0",
                        t["pair"], t["rec"]])

    # ---- DAP AN DINH KY: moi khoan mot dong. Lan doi muc tien ghi dang
    # "2026-04:260000>299000" (thang dau tien o muc moi : muc cu > muc moi).
    with open(path("_recurring_truth.csv"), "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["ma_dinh_ky", "ten", "nhom", "kieu_so_tien", "so_lan", "doi_muc"])
        for key, (name, group, kind, schedule) in RECURRING.items():
            n = len({t["ref"] for t in txns if t["rec"] == key})
            changes = []
            for m in range(1, MONTHS if schedule else 0):
                if schedule[m] != schedule[m - 1]:
                    y, mo = divmod(START.month - 1 + m, 12)
                    changes.append(f"{START.year + y}-{mo + 1:02d}:{schedule[m - 1]}>{schedule[m]}")
            w.writerow([key, name, group, kind, n, ";".join(changes)])
    return bal


if __name__ == "__main__":
    default_out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "samples")
    ap = argparse.ArgumentParser(description="Sinh sao ke mo phong cho 3 nguon VCB/TCB/MoMo")
    ap.add_argument("--out", default=default_out, help="thu muc ghi file (mac dinh: data/samples)")
    out_dir = os.path.normpath(ap.parse_args().out)
    os.makedirs(out_dir, exist_ok=True)

    rows = build()
    final = write_all(rows, out_dir)
    n = {s: sum(1 for t in rows if t["src"] == s) for s in ("VCB", "TCB", "MOMO")}
    unique = len({(t["src"], t["ref"]) for t in rows})
    pairs = len({t["pair"] for t in rows if t["pair"]})
    print(f"Da ghi {len(rows)} dong ({unique} giao dich that, {len(rows) - unique} dong trung) "
          f"trong {MONTHS} thang tu {START}.")
    print(f"  Vietcombank {n['VCB']}  |  Techcombank {n['TCB']}  |  MoMo {n['MOMO']}")
    print(f"  Cap tu chuyen tien da gai: {pairs}")
    print(f"  Khoan dinh ky da gai: {len(RECURRING)}")
    print(f"So du cuoi ky (Vietcombank): {final:,} VND")
    print(f"Thu muc: {out_dir}")

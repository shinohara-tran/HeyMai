/* Kiểm tra nhanh phần tính kế hoạch và ô nhập tiền. Chạy: npm test */
import { applyRecap, monthTrees, planPeriod, periodLabel, TREE_GOAL } from "../src/planMath";
import { defaultBudgets, incomeToAsk, planStatus, suggestPlan, emptyPlan, weekBlooms, fixedFromSeries, isFixedTx, wideFixedCategories, fixedSeriesIds } from "../src/planMath";
import { upcomingCharges, recentChanges, nextAfter } from "../src/recurring";
import { addDays, computeStreak, googleCalendarUrl, logDay, reminderIcs, sampleLog } from "../src/streak";
import { parseMoneyLoose } from "../src/components/Money";
import { monthCells } from "../src/components/Pickers";
import { migrateSettings, selfWord } from "../src/store";
import { savingsStatus } from "../src/savings";
import { repeatParties } from "../src/components/AskParty";
import { maiStories } from "../src/components/Recap";
import { keypadPress } from "../src/components/QuickAdd";
const assert = (c: boolean, m: string) => { if (!c) { console.error("FAIL", m); process.exitCode = 1; } else console.log("ok", m); };
{ // bàn phím số khi ghi khoản chi
  const seq = (keys: string[]) => keys.reduce((v, k) => keypadPress(v, k), 0);
  assert(seq(["4", "5", "000"]) === 45_000 && seq(["4", "5", "000", "⌫"]) === 4_500, "bàn phím: 45 + 000 = 45.000, xoá một số còn 4.500");
  assert(seq(["0", "000", "7"]) === 7 && seq(["⌫"]) === 0, "bàn phím: số 0 đầu không tính, xoá khi trống vẫn là 0");
  assert(keypadPress(999_999_999_999, "9") === 999_999_999_999, "bàn phím: không vượt 12 chữ số");
}
const b = defaultBudgets(5_700_000, ["an_uong", "nhu_yeu_pham", "di_chuyen", "mua_sam", "giai_tri", "suc_khoe", "rieng_meo"]);
assert(Object.values(b).reduce((a, x) => a + x, 0) === 5_700_000, "chia vừa hết " + JSON.stringify(b));
assert(Object.values(defaultBudgets(1_234_567, ["an_uong", "di_chuyen"])).reduce((a, x) => a + x, 0) === 1_234_567, "số lẻ vẫn vừa hết");
{ // lịch: tuần bắt đầu thứ Hai; 1/10/2026 là thứ Năm, 1/2/2027 là thứ Hai
  const oct = monthCells(2026, 9), feb = monthCells(2027, 1);
  assert(oct.indexOf(1) === 3 && oct.length === 34 && feb[0] === 1 && feb.length === 28, "lịch: ô trống đầu tháng và số ngày đúng");
  assert(selfWord({ pronoun: "bạn" }) === "mình" && selfWord({ pronoun: "ông" }) === "cháu" && selfWord({ pronoun: "anh" }) === "em"
    && selfWord({ pronoun: "mẹ", me: "con" }) === "con" && selfWord({ pronoun: "sếp" }) === "em", "xưng hô: Mai tự xưng theo cặp, cài cũ vẫn là em");
}
{ // ví tiết kiệm: sao kê nhóm tích luỹ từ ngày đặt mục tiêu + khoản tự ghi; rút ra tháng này thì héo, tiêu lố thì rũ
  const tx = (id: string, time: string, amount: number, direction: "debit" | "credit", category = "tiet_kiem") =>
    ({ id, source: "VCB", time, amount, direction, category, merchant: "GUI TIET KIEM" }) as any;
  const tk = [{ code: "tiet_kiem", group: "tich_luy" }, { code: "an_uong", group: "chi_tieu" }] as any;
  const goal = { name: "Quỹ", target: 3_000_000, deadline: "2026-12", start: "2026-09-01", moves: [{ id: "m", date: "2026-10-02", amount: 500_000 }] };
  const txs = [tx("a", "2026-08-30T10:00:00", 9_000_000, "debit"), tx("b", "2026-09-05T10:00:00", 1_000_000, "debit"), tx("c", "2026-09-06T10:00:00", 80_000, "debit", "an_uong")];
  const oct = new Date(2026, 9, 20);
  const s1 = savingsStatus(goal, txs, tk, oct, 200_000);
  assert(s1.saved === 1_500_000 && s1.pct === 50 && s1.state === "lon", "tiết kiệm: chỉ tính từ ngày đặt, cộng khoản tự ghi " + JSON.stringify([s1.saved, s1.state]));
  assert(s1.monthsLeft === 3 && s1.perMonth === 500_000, "tiết kiệm: còn 3 tháng (cả tháng này), mỗi tháng 500k");
  assert(savingsStatus(goal, txs, tk, oct, -1).state === "ru", "tiết kiệm: tiêu lố lấn phần để dành thì rũ");
  const out = { ...goal, moves: [...goal.moves, { id: "r", date: "2026-10-10", amount: -700_000 }] };
  assert(savingsStatus(out, txs, tk, oct, 200_000).state === "heo", "tiết kiệm: vừa rút tiền để dành ra thì héo");
  const back = { ...out, moves: [...out.moves, { id: "b", date: "2026-10-10", amount: 100_000 }] };
  assert(savingsStatus(back, txs, tk, oct, 200_000).state === "lon", "tiết kiệm: rút xong bỏ lại vào (cùng ngày) thì cây hồi");
  assert(savingsStatus(out, txs, tk, new Date(2026, 10, 3), 200_000).state === "lon", "tiết kiệm: sang tháng mới thì cây hồi");
  assert(savingsStatus({ ...goal, target: 1_000_000 }, txs, tk, oct, -1).state === "no", "tiết kiệm: đủ mục tiêu thì trổ bông, kể cả đang tiêu lố");
}
{ // Mai hỏi nhanh: chỉ người nhận còn chờ dạy, gặp từ 2 lần, nhiều lần nhất trước
  const t = (id: string, keyword: string | null, teach: string | null, amount = 50_000) =>
    ({ id, keyword, teach, amount, direction: keyword?.startsWith("@+") ? "credit" : "debit", merchant: keyword ?? "" }) as any;
  const asks = repeatParties([t("1", "@-LINH", "guess"), t("2", "@-LINH", "guess"), t("3", "@-LINH", "unknown"), t("4", "@-AN", "guess"),
    t("5", "@-AN", "guess"), t("6", "@-MOT LAN", "guess"), t("7", "HIGHLANDS", "unknown"), t("8", "@-LINH", null), t("9", "@+ME", "unknown"), t("10", "@+ME", "unknown")]);
  assert(asks.map((a) => a.keyword).join() === "@-LINH,@-AN,@+ME" && asks[0].count === 3 && asks[2].direction === "credit",
    "Mai hỏi nhanh: người nhận lặp lại, chưa dạy, nhiều nhất trước " + asks.map((a) => a.keyword).join());
}
{ // Mai kể chuyện: danh mục đổi nhiều nhất, đổi giá trong tháng, phần chưa rõ; tháng chưa đủ thì không so
  const daily = Array(30).fill(100_000);
  const spending = daily.reduce((a, x) => a + x, 0);
  const mon = (month: string, by: Record<string, number>, extra: object = {}) =>
    ({ month, partial: false, spending, daily, by_category: by, unknown_amount: 0, ...extra }) as any;
  const prev = mon("2026-08", { an_uong: 1_000_000, di_chuyen: 500_000 });
  const cur = mon("2026-09", { an_uong: 1_400_000, di_chuyen: 550_000, chua_ro_chi: 900_000 }, { unknown_amount: 1_000_000 });
  const rec = [{ name: "Netflix", direction: "debit", period_days: 30, changes: [{ date: "2026-09-03", old: 220_000, new: 260_000, up: true }] }] as any;
  const s = maiStories(cur, prev, rec, (c) => ({ an_uong: "Ăn uống" } as any)[c] ?? c);
  assert(s.length === 3 && s[0].startsWith("Ăn uống tăng 40%") && s[0].includes("+400k"), "Mai kể: danh mục đổi nhiều nhất, bỏ mục chưa rõ " + s[0]);
  assert(s[1] === "Netflix tăng từ 220k lên 260k, cả năm tốn thêm 480k.", "Mai kể: đổi giá quy ra cả năm " + s[1]);
  assert(s[2].startsWith("Còn 33% tiền chi chưa rõ"), "Mai kể: nhắc phần chưa rõ từ 20% " + s[2]);
  const gone = maiStories(mon("2026-09", { an_uong: 1_000_000 }), prev, [], (c) => c);
  assert(gone[0] === "Tháng này không có khoản di_chuyen nào (tháng trước 500k).", "Mai kể: giảm về 0 " + gone[0]);
  const x3 = maiStories(mon("2026-09", { an_uong: 3_000_000, di_chuyen: 500_000 }), prev, [], (c) => c);
  assert(x3[0] === "an_uong gấp 3 lần tháng trước (+2tr).", "Mai kể: tăng mạnh nói gấp mấy lần " + x3[0]);
  const few = maiStories(mon("2026-09", { an_uong: 1_050_000, di_chuyen: 520_000 }, { daily: Array(30).fill(10_000), spending: 300_000, unknown_amount: 90_000 }), prev, [], (c) => c);
  assert(few.length === 1 && few[0].startsWith("Còn 30% tiền chi chưa rõ"), "Mai kể: lệch nhỏ thì im, chỉ nhắc phần chưa rõ " + JSON.stringify(few));
  assert(maiStories({ ...cur, partial: true }, prev, [], (c) => c).every((x) => !x.includes("so với tháng trước")), "Mai kể: tháng chưa đủ thì không so");
}
const tax = [
  { code: "an_uong", name: "Ăn uống", group: "chi_tieu", essential: "co" },
  { code: "nha_o", name: "Nhà ở", group: "chi_tieu", essential: "co" },
  { code: "chua_ro_chi", name: "Chưa rõ", group: "chi_tieu", essential: null },
  { code: "luong", name: "Lương", group: "tien_vao", essential: null },
] as any;
const plan = { ...emptyPlan(), income: 10_000_000, savings: 1_000_000, fixed: [{ id: "f", name: "Nhà", amount: 3_000_000, category: "nha_o", day: null }], budgets: { an_uong: 6_000_000 } };
const tx = (time: string, amount: number, category: string, direction = "debit") => ({ time, amount, category, direction }) as any;
const today = new Date(2026, 9, 11, 20, 0);   // 11/10, còn 21 ngày
const st = planStatus(plan, [
  tx("2026-10-02T10:00:00", 3_000_000, "nha_o"),
  tx("2026-10-05", 400_000, "an_uong"),
  tx("2026-10-11T12:00:00", 100_000, "an_uong"),
  tx("2026-10-11T13:00:00", 50_000, "chua_ro_chi"),
  tx("2026-10-12", 999_000, "an_uong"),        // sau hôm nay: không tính
  tx("2026-09-30", 999_000, "an_uong"),        // tháng trước: không tính
  tx("2026-10-03", 5_000_000, "luong", "credit"),
], tax, today);
assert(st.flexBudget === 6_000_000, "linh hoạt = 10tr − 3tr − 1tr");
assert(st.spentFixed === 3_000_000 && st.spentFlex === 550_000, `cố định tách riêng (${st.spentFixed}, ${st.spentFlex})`);
assert(st.daysLeft === 21, "còn 21 ngày tính cả hôm nay");
assert(st.allowanceToday === Math.floor((6_000_000 - 400_000) / 21 / 1000) * 1000, "mức hôm nay tính từ đầu ngày: " + st.allowanceToday);
assert(st.remainingToday === st.allowanceToday - 150_000, "còn tiêu được hôm nay");
assert(st.fromTomorrow === Math.floor((6_000_000 - 550_000) / 20 / 1000) * 1000, "từ mai: " + st.fromTomorrow);
assert(st.todayCount === 2 && st.spentUnknown === 50_000, "đếm khoản hôm nay, gồm cả chưa rõ");
{ // kỳ lương: tính tiền từ ngày nhận lương tới hôm trước lần lương sau
  const p10 = { payday: 10, byPayday: true };
  const a = planPeriod(p10, new Date(2026, 10, 9, 20)), b = planPeriod(p10, new Date(2026, 10, 10, 8));
  assert(a.start === "2026-10-10" && a.end === "2026-11-09" && a.daysLeft === 1 && a.key === "2026-10", "kỳ lương: ngày 9/11 là ngày cuối kỳ 10/10–9/11 " + JSON.stringify(a));
  assert(b.start === "2026-11-10" && b.end === "2026-12-09" && b.daysLeft === 30 && b.days === 30, "kỳ lương: ngày lương mở kỳ mới " + JSON.stringify(b));
  const feb = planPeriod({ payday: 31, byPayday: true }, new Date(2027, 1, 28, 12));
  assert(feb.start === "2027-02-28" && feb.end === "2027-03-30", "kỳ lương ngày 31: tháng 2 lấy ngày cuối tháng " + JSON.stringify(feb));
  const off = planPeriod({ payday: 10, byPayday: false }, new Date(2026, 10, 9, 12));
  assert(off.start === "2026-11-01" && off.end === "2026-11-30" && off.daysLeft === 22, "chưa bật kỳ lương: vẫn là tháng dương lịch");
  // cùng giao dịch, tính theo kỳ 10/10–9/11: chi ngày 5/11 và 20/10 đều thuộc kỳ, chi 5/10 thuộc kỳ trước
  const day = new Date(2026, 10, 5, 20);
  const pp = { ...plan, payday: 10, byPayday: true };
  const s = planStatus(pp, [tx("2026-10-05", 700_000, "an_uong"), tx("2026-10-20", 400_000, "an_uong"), tx("2026-11-05T09:00:00", 100_000, "an_uong")], tax, day);
  assert(s.start === "2026-10-10" && s.daysLeft === 5 && s.spentFlex === 500_000, "kỳ lương: chỉ tính chi trong kỳ, còn 5 ngày tới 9/11 " + JSON.stringify([s.start, s.daysLeft, s.spentFlex]));
  assert(s.allowanceToday === Math.floor((6_000_000 - 400_000) / 5 / 1000) * 1000, "kỳ lương: mức hôm nay chia cho số ngày tới kỳ lương sau");
  assert(periodLabel(s) === "Kỳ 10/10 – 9/11" && periodLabel(st) === "Tháng 10/2026", "nhãn kỳ: " + periodLabel(s));
  assert(incomeToAsk([{ ...tx("2026-10-25", 300_000, "thu_nhap_phu", "credit") }], "thu_nhap_phu", s, "2026-11-05") === 300_000, "hỏi cộng tiền vào: tính theo kỳ, không theo tháng");
}
{ // áp gợi ý tổng kết: túi lố nâng lên mức đã tiêu (làm tròn 50k), lấy từ phần chưa chia rồi túi còn dư; không vượt tiền linh hoạt
  const pl = { ...plan, budgets: { an_uong: 3_000_000, di_chuyen: 1_000_000, giai_tri: 1_000_000 } };   // linh hoạt 6tr, chưa chia 1tr
  const cats = [{ code: "an_uong", spent: 4_620_000, budget: 3_000_000 }, { code: "di_chuyen", spent: 400_000, budget: 1_000_000 }, { code: "giai_tri", spent: 800_000, budget: 1_000_000 }];
  const r = applyRecap(pl, cats);
  const sum = Object.values(r.plan.budgets).reduce((x, y) => x + y, 0);
  assert(r.plan.budgets.an_uong === 4_650_000 && sum === 6_000_000, "áp gợi ý: ăn uống lên 4,65tr, tổng vừa đúng 6tr " + JSON.stringify(r.plan.budgets));
  assert(r.plan.budgets.di_chuyen === 510_000 && r.plan.budgets.giai_tri === 840_000, "áp gợi ý: cần thêm 650k, bớt theo tỉ lệ phần dư 600k : 200k " + JSON.stringify(r.plan.budgets));
  assert(r.plan.budgets.di_chuyen >= 400_000 && r.plan.budgets.giai_tri >= 800_000, "áp gợi ý: không bớt xuống dưới mức đã tiêu");
  const tight = applyRecap(pl, [{ code: "an_uong", spent: 9_000_000, budget: 3_000_000 }, { code: "di_chuyen", spent: 1_000_000, budget: 1_000_000 }, { code: "giai_tri", spent: 900_000, budget: 1_000_000 }]);
  assert(tight.plan.budgets.an_uong === 4_100_000 && Object.values(tight.plan.budgets).reduce((x, y) => x + y, 0) === 6_000_000, "áp gợi ý: không đủ chỗ thì nâng được tới đâu hay tới đó " + JSON.stringify(tight.plan.budgets));
  assert(applyRecap(pl, cats.slice(1)).changes.length === 0, "áp gợi ý: không túi nào lố thì không đổi");
}
{ // Tiền vào ghi tay: cộng vào tiền tiêu được; hôm nay vào thì dùng được ngay hôm nay; lương ghi tay không cộng lần nữa
  const tax2 = [...tax, { code: "thu_nhap_phu", name: "Thu nhập phụ", group: "tien_vao", essential: null }] as any;
  const m = (time: string, amount: number, category: string, direction = "credit") => ({ ...tx(time, amount, category, direction), source: "MANUAL" });
  const base = planStatus(plan, [tx("2026-10-05", 400_000, "an_uong")], tax2, today);
  const same = planStatus(plan, [tx("2026-10-05", 400_000, "an_uong"), m("2026-10-11T10:00:00", 500_000_000, "thu_nhap_phu"),
    m("2026-10-11T11:00:00", 500_000_000, "an_uong", "debit")], tax2, today);
  assert(same.remainingToday === base.remainingToday, `thu 500tr rồi chi 500tr trong ngày thì không lố (${same.remainingToday} vs ${base.remainingToday})`);
  const earlier = planStatus(plan, [m("2026-10-04", 2_100_000, "thu_nhap_phu")], tax2, today);
  assert(earlier.flexBudget === 8_100_000 && earlier.allowanceToday === 8_100_000 / 21 - (8_100_000 / 21) % 1000, "tiền vào hôm trước chia đều cho các ngày còn lại");
  assert(planStatus(plan, [m("2026-10-04", 9_000_000, "luong")], tax2, today).flexBudget === 6_000_000, "lương ghi tay không cộng thêm (đã nằm trong kế hoạch)");
}
const months = [1, 2, 3].map((i) => ({ month: `2026-0${i}`, partial: false, income: [9_000_000, 12_500_000, 10_000_000][i - 1], saved: 500_000, by_category: { an_uong: 2_100_000, nha_o: 3_000_000 } })) as any;
const sp = suggestPlan(months, tax)!;
assert(sp.income === 9_000_000 && sp.irregular, "thu nhập lấy tháng thấp nhất, đánh dấu không đều");
assert(sp.fixed.length === 1 && sp.fixed[0].amount === 3_000_000 && sp.budgets.an_uong === 2_100_000, "cố định từ nhà ở, hạn mức ăn uống từ trung bình");
for (const [s, n] of [["50k", 50_000], ["1tr5", 1_500_000], ["1,5tr", 1_500_000], ["2tr", 2_000_000], ["1.500.000", 1_500_000], ["12tr", 12_000_000], ["120k", 120_000]] as const)
  assert(parseMoneyLoose(s) === n, `"${s}" → ${parseMoneyLoose(s)}`);

// ---- cành mai tuần này ----
// Chủ nhật 11/10/2026: tuần từ thứ hai 05/10. Kế hoạch lập từ 06/10.
const p2 = { ...plan, createdAt: "2026-10-06" };
const bTx = [
  tx("2026-10-02T10:00:00", 3_000_000, "nha_o"),
  tx("2026-10-06T09:00:00", 100_000, "an_uong"),      // trong mức
  tx("2026-10-07T09:00:00", 900_000, "an_uong"),      // vượt mức hôm đó
  tx("2026-10-09T09:00:00", 50_000, "an_uong"),       // trong mức
  tx("2026-10-10T09:00:00", 80_000, "an_uong"),       // trong mức
  tx("2026-10-11T08:00:00", 40_000, "an_uong"),       // hôm nay
];
const wb = weekBlooms(p2, bTx, tax, today, ["2026-10-08"]);
const states = wb.days.map((d) => d.state).join(",");
assert(states === "empty,bloom,over,bloom,bloom,bloom,today", "05→11/10: trước ngày lập trống, 07 lỡ vượt (rơi cánh), 08 chốt sổ không tiêu cũng nở, hôm nay chờ: " + states);
assert(wb.streak === 3 && wb.blooms === 4, `chuỗi 3 ngày (08–10), 4 bông (${wb.streak}, ${wb.blooms})`);
const wb2 = weekBlooms(p2, bTx, tax, today, ["2026-10-08", "2026-10-11"]);
assert(wb2.days[6].state === "bloom" && wb2.streak === 4, "chốt sổ hôm nay mà còn trong mức thì nở luôn, chuỗi thành 4");

// ---- mỗi tháng một cây mai ----
{
  const t1 = monthTrees(p2, bTx, tax, today, ["2026-10-08"]);
  assert(t1.length === 1 && t1[0].month === "2026-10" && t1[0].blooms === 4 && t1[0].overs === 1 && t1[0].goal === TREE_GOAL && t1[0].stage === 1,
    "cây tháng 10: 4 bông, 1 ngày rơi cánh, mục tiêu 20, mới chớm nở; tháng trước ngày lập kế hoạch không có cây " + JSON.stringify(t1));
  const p3 = { ...plan, createdAt: "2026-10-25" };
  const days = ["2026-10-25", "2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-10-30", "2026-10-31"];
  const t2 = monthTrees(p3, [], tax, new Date(2026, 9, 31, 20), days);
  assert(t2[0].goal === 7 && t2[0].blooms === 7 && t2[0].stage === 5, "tháng đầu dùng giữa chừng: mục tiêu là số ngày còn lại (7), đủ 7 bông thì nở rộ " + JSON.stringify(t2[0]));
  const t3 = monthTrees(p3, [], tax, new Date(2026, 10, 2, 20), days);
  assert(t3.length === 2 && t3[0].month === "2026-11" && t3[0].blooms === 0 && t3[1].stage === 5, "sang tháng mới: cây mới bắt đầu, cây tháng trước vẫn nở rộ trong vườn");
}

{ // 6 mốc theo % mục tiêu 20 bông: 0 · 1–4 · 5–9 · 10–14 · 15–19 · 20
  const at = (n: number) => monthTrees({ ...plan, createdAt: "2026-10-01" }, [], tax, new Date(2026, 9, 31, 20),
    Array.from({ length: n }, (_, i) => `2026-10-${String(i + 1).padStart(2, "0")}`))[0].stage;
  assert([0, 1, 4, 5, 9, 10, 14, 15, 19, 20].map(at).join() === "0,1,1,2,2,3,3,4,4,5", "cây mai: 6 mốc theo phần trăm mục tiêu");
}

// ---- khoản định kỳ: cố định theo đúng khoản, không theo cả danh mục ----
{
  const tax2 = [...tax, { code: "giai_tri", name: "Giải trí", group: "chi_tieu", essential: "khong" },
    { code: "hoa_don", name: "Hoá đơn", group: "chi_tieu", essential: "co" },
    { code: "tiet_kiem", name: "Tiết kiệm", group: "tich_luy", essential: null }] as any;
  const series = (over: any) => ({
    id: "dk-netflix", key: "chi|NETFLIX.COM", name: "Netflix.Com", direction: "debit", category: "giai_tri", kind: "subscription",
    pattern: "fixed", period: "monthly", period_days: 30.44, count: 6, first_date: "2026-04-15", last_date: "2026-09-15",
    typical_day: 15, amount: 299_000, amount_min: 260_000, amount_max: 299_000, monthly_amount: 299_000,
    next_date: "2026-10-15", seen_until: "2026-09-30", active: true, overdue: false, changes: [], ...over,
  }) as any;
  const netflix = series({ changes: [{ date: "2026-09-15", old: 260_000, new: 299_000, confirmed: false, up: true, pct: 0.15 }] });
  const dien = series({ id: "dk-dien", name: "Tien Dien Evn", category: "hoa_don", kind: "bill", pattern: "variable",
    typical_day: 8, amount: 617_000, monthly_amount: 617_000, last_date: "2026-09-08" });
  const luong = series({ id: "dk-luong", name: "Luong", direction: "credit", category: "luong", kind: "income", typical_day: 5,
    amount: 16_000_000, monthly_amount: 16_000_000 });
  const gui = series({ id: "dk-gui", name: "Gui Tiet Kiem", category: "tiet_kiem", kind: "saving", typical_day: 7,
    amount: 1_500_000, monthly_amount: 1_500_000 });
  const stopped = series({ id: "dk-spotify", name: "Spotify", amount: 59_000, monthly_amount: 59_000, active: false, typical_day: 22 });

  const f = fixedFromSeries(netflix);
  assert(f.recurring === "dk-netflix" && f.amount === 299_000 && f.day === 15, "khoản cố định từ khoản định kỳ giữ mã, số tiền, ngày");
  assert(fixedFromSeries(dien).amount === 620_000, "khoản biến động làm tròn lên 10.000đ");

  const p3 = { ...emptyPlan(), income: 10_000_000, fixed: [f], budgets: { giai_tri: 500_000, an_uong: 3_000_000 } };
  const rtx = (time: string, amount: number, category: string, recurring_id: string | null = null) =>
    ({ time, amount, category, direction: "debit", recurring_id }) as any;
  const wide = wideFixedCategories(p3), ids = fixedSeriesIds(p3);
  assert(isFixedTx(rtx("2026-10-15", 299_000, "giai_tri", "dk-netflix"), wide, ids), "Netflix là cố định");
  assert(!isFixedTx(rtx("2026-10-03", 150_000, "giai_tri"), wide, ids), "vé CGV cùng mục Giải trí vẫn là linh hoạt");
  const st3 = planStatus(p3, [rtx("2026-10-03T19:00:00", 150_000, "giai_tri"), rtx("2026-10-09", 299_000, "giai_tri", "dk-netflix")], tax2, today);
  assert(st3.spentFixed === 299_000 && st3.spentFlex === 150_000, `tách Netflix khỏi Giải trí (${st3.spentFixed}, ${st3.spentFlex})`);
  assert(st3.categories.some((c) => c.code === "giai_tri" && c.spent === 150_000), "mục Giải trí vẫn còn trong túi tiền");

  // gợi ý kế hoạch có khoản định kỳ
  const m3 = ["2026-07", "2026-08", "2026-09"].map((month) => ({ month, partial: false, income: 16_000_000, saved: 1_500_000,
    by_category: { giai_tri: 449_000, hoa_don: 617_000, an_uong: 2_000_000, nha_o: 3_500_000 } })) as any;
  const sTx = ["07", "08", "09"].flatMap((mm) => [rtx(`2026-${mm}-15`, 299_000, "giai_tri", "dk-netflix"), rtx(`2026-${mm}-08`, 617_000, "hoa_don", "dk-dien")]);
  const sp2 = suggestPlan(m3, tax2, { transactions: sTx, recurring: [luong, gui, netflix, dien, stopped] })!;
  const names = sp2.fixed.map((x) => x.name).join(",");
  assert(names === "Netflix.Com,Tien Dien Evn,Nhà ở", "cố định: khoản định kỳ trước, rồi nhà ở theo cả danh mục; bỏ khoản đã ngừng và để dành: " + names);
  assert(sp2.budgets.giai_tri === 150_000, "hạn mức Giải trí đã trừ Netflix: " + sp2.budgets.giai_tri);
  assert(!("hoa_don" in sp2.budgets) && !("nha_o" in sp2.budgets), "hoá đơn toàn là định kỳ nên không cần hạn mức");
  assert(sp2.payday === 5 && sp2.savings === 1_500_000, "ngày lương và để dành lấy từ khoản định kỳ");
  assert(suggestPlan(m3, tax2)!.fixed.length === 2, "không có khoản định kỳ thì như cũ (nhà ở, hoá đơn theo danh mục)");

  // sắp trừ tiền, đổi giá gần đây
  const today2 = new Date(2026, 9, 12, 9);   // 12/10
  const paid = [rtx("2026-09-15", 299_000, "giai_tri", "dk-netflix"), rtx("2026-09-08", 617_000, "hoa_don", "dk-dien"),
    rtx("2026-10-08", 640_000, "hoa_don", "dk-dien")];
  const up = upcomingCharges([netflix, dien, stopped], paid, today2);
  assert(up.length === 1 && up[0].s.id === "dk-netflix" && up[0].inDays === 3, "sắp trừ: Netflix còn 3 ngày; điện tháng này trả rồi; Spotify đã ngừng");
  assert(nextAfter(series({ typical_day: 31 }), "2026-01-31").getDate() === 28, "ngày 31 sang tháng 2 lùi về 28");
  const rc = recentChanges([netflix, stopped], today2);
  assert(rc.length === 1 && rc[0].daysAgo === 27, "đổi giá gần đây: Netflix 27 ngày trước");
}

// ---- chuỗi chốt sổ ----
{
  const L = (days: string[], repaired: string[] = []) => ({ days, repaired });
  const range = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));
  const T = "2026-10-12";

  let s = computeStreak(L([]), T);
  assert(s.current === 0 && s.best === 0 && !s.atRisk && s.next?.days === 7, "chưa có gì: chuỗi 0, mốc kế là 7 ngày");

  s = computeStreak(L(range("2026-10-06", 6)), T);          // 06 → 11
  assert(s.current === 6 && s.atRisk && !s.doneToday, `6 ngày tới hôm qua, hôm nay chưa chốt thì chưa mất (${s.current})`);
  s = computeStreak(L(range("2026-10-06", 7)), T);          // 06 → 12 (cả hôm nay)
  assert(s.current === 7 && s.seeds === 1 && s.doneToday && s.reached.length === 1, "đủ 7 ngày: được một hạt mai, đạt mốc Nụ đầu tiên");

  // quên 10/10 khi có hạt: chuỗi giữ nguyên, ngày đó không được cộng
  s = computeStreak(L([...range("2026-10-01", 9), "2026-10-11", "2026-10-12"]), T);   // 01→09, quên 10, 11, 12
  assert(s.current === 11 && s.seeds === 0 && s.seedUsedOn.join() === "2026-10-10" && s.marks["2026-10-10"] === "seed",
    `hạt mai tự giữ chuỗi ngày quên (${s.current}, ${s.seeds}, ${s.seedUsedOn})`);

  // quên mà hết hạt: đứt, nhưng nối lại được trong 2 ngày
  s = computeStreak(L(range("2026-10-05", 5)), T);          // 05 → 09, quên 10, 11
  assert(s.current === 0 && s.lost === 5 && s.repairable.join() === "2026-10-10,2026-10-11", `đứt chuỗi 5 ngày, chốt bù được 10 và 11 (${s.repairable})`);
  let fixed = logDay(logDay(L(range("2026-10-05", 5)), "2026-10-10", true), "2026-10-11", true);
  s = computeStreak(fixed, T);
  assert(s.current === 7 && s.seeds === 1 && s.marks["2026-10-10"] === "repaired" && s.lost === 0, `chốt bù xong: chuỗi 7, được hạt (${s.current})`);

  // đứt hôm kia, hôm qua đã bắt đầu lại: vẫn nối được bằng cách chốt bù hôm kia
  s = computeStreak(L([...range("2026-10-01", 9), "2026-10-11"]), T);   // 01→09 (9 ngày, 1 hạt), quên 10 → hạt giữ
  assert(s.current === 10 && s.repairable.length === 0, "có hạt thì không cần chốt bù");
  s = computeStreak(L([...range("2026-10-04", 6), "2026-10-11"]), T);   // 04→09 (6 ngày, 0 hạt), quên 10, có 11
  assert(s.current === 1 && s.lost === 6 && s.repairable.join() === "2026-10-10", "đã bắt đầu chuỗi mới vẫn nối lại được chuỗi cũ");

  // bỏ quên 6 ngày (trong hạn 7 ngày): vẫn chốt bù được cả 6 ngày
  s = computeStreak(L(range("2026-10-01", 5)), T);          // 01→05, quên 06→11
  assert(s.repairable.length === 6 && s.repairable[0] === "2026-10-06" && s.lost === 5 && s.expired === null, `bỏ quên 6 ngày vẫn chốt bù được (${s.repairable.length})`);

  // quá 7 ngày thì không chốt bù được nữa, nhưng báo rõ chuỗi đứt từ hôm nào (không im lặng về 0)
  s = computeStreak(L(range("2026-09-26", 5)), T);          // 26/09→30/09, quên 01→11/10
  assert(s.repairable.length === 0 && s.lost === 0 && s.best === 5, "quá 7 ngày: không nối được, kỷ lục vẫn giữ 5");
  assert(s.expired?.day === "2026-10-01" && s.expired.run === 5, `quá hạn: báo chuỗi 5 ngày đứt từ 01/10 (${JSON.stringify(s.expired)})`);
  assert(computeStreak(L(range("2026-10-05", 8)), T).expired === null, "đang giữ chuỗi thì không báo đứt");

  // giữ tối đa 2 hạt
  s = computeStreak(L(range("2026-09-01", 30)), "2026-09-30");
  assert(s.seeds === 2 && s.nextSeedIn === 0 && s.reached.map((m) => m.id).join() === "nu,canh", `30 ngày: 2 hạt (tối đa), đạt 2 mốc (${s.seeds})`);

  // nhật ký mẫu: 13 ngày, hạt mai đã giữ ngày 14/9
  s = computeStreak(sampleLog("2026-09-20"), "2026-09-20");
  assert(s.current === 13 && s.seeds === 0 && s.seedUsedOn.join() === "2026-09-14" && s.nextSeedIn === 1 && s.atRisk,
    `dữ liệu mẫu: chuỗi 13, còn 1 ngày nữa được hạt (${s.current}, ${s.nextSeedIn})`);

  // ngày trong tương lai (đồng hồ máy lùi) không được tính
  s = computeStreak(L(["2026-10-12", "2026-10-13"]), T);
  assert(s.current === 1, "ngày sau hôm nay không tính");

  // nhắc qua lịch
  const ics = reminderIcs({ time: "21:00", url: "http://localhost:8000/#/tong-quan", startDay: "2026-10-12" }, new Date("2026-10-12T03:40:00Z"));
  assert(ics.includes("DTSTART:20261012T210000\r\n") && ics.includes("RRULE:FREQ=DAILY") && ics.includes("TRIGGER:PT0M"), "file lịch: 21:00 mỗi ngày, có báo");
  assert(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75), "file lịch: mọi dòng ≤ 75 byte");
  assert(ics.includes("DESCRIPTION:Mở HeyMai\\, xem") || ics.replace(/\r\n /g, "").includes("DESCRIPTION:Mở HeyMai\\, xem"), "file lịch: thoát dấu phẩy");
  const g = googleCalendarUrl({ time: "21:30", url: "http://x", startDay: "2026-10-12" }, "Asia/Ho_Chi_Minh");
  assert(g.includes("dates=20261012T213000%2F20261012T213500") && g.includes("recur=RRULE%3AFREQ%3DDAILY"), "Google Calendar: đúng giờ, lặp mỗi ngày");
}

// ---- một nguồn số: "hôm nay còn tiêu được" = tổng các túi ----
{
  const tax2 = [...tax, { code: "di_chuyen", name: "Di chuyển", group: "chi_tieu", essential: "co" }, { code: "giai_tri", name: "Giải trí", group: "chi_tieu", essential: "khong" }] as any;
  const p3 = { ...plan, budgets: { an_uong: 3_000_000, di_chuyen: 600_000, giai_tri: 400_000 } };   // chưa chia 2tr
  const st3 = planStatus(p3, [
    tx("2026-10-02T10:00:00", 3_000_000, "nha_o"),
    tx("2026-10-04", 1_000_000, "an_uong"),
    tx("2026-10-05", 700_000, "giai_tri"),          // giải trí lố 300k: bớt đều các túi khác
    tx("2026-10-11T12:00:00", 45_000, "an_uong"),
    tx("2026-10-11T18:00:00", 26_000, "di_chuyen"),
    tx("2026-10-11T19:00:00", 20_000, "chua_ro_chi"),
  ], tax2, today);
  const sum = (k: "share" | "left") => st3.pockets.reduce((a, x) => a + x[k], 0);
  assert(sum("share") === st3.allowanceToday, `tổng túi = mức hôm nay (${sum("share")} / ${st3.allowanceToday})`);
  assert(sum("left") === Math.round(st3.remainingToday / 1000) * 1000, `tổng còn lại theo túi = còn tiêu được (${sum("left")} / ${st3.remainingToday})`);
  assert(!st3.pockets.some((x) => x.code === "giai_tri" && x.share > 0), "túi đã lố cả tháng không còn phần hôm nay");
  assert(st3.pockets[st3.pockets.length - 1].code === "khac", "phần chưa chia đứng cuối");
  assert(st3.pockets.every((x) => x.share % 1000 === 0 && x.left % 1000 === 0), "làm tròn 1.000đ");
  const stOver = planStatus(p3, [tx("2026-10-11T12:00:00", 900_000, "an_uong")], tax2, today);
  const overAn = stOver.pockets.find((x) => x.code === "an_uong")!;
  assert(stOver.remainingToday < 0 && overAn.left < 0, "lố hôm nay: túi ăn uống âm");
  assert(stOver.pockets.filter((x) => x.code !== "an_uong" && x.share > 0).every((x) => x.left === x.share), "lố một túi: túi khác giữ nguyên phần của mình");
  assert(stOver.pockets.reduce((a, x) => a + x.left, 0) === Math.round(stOver.remainingToday / 1000) * 1000, "lố: tổng các túi vẫn bằng số to");
}

// ---- số liệu tháng tính lại khi xem một ví ----
import { summarizeMonths } from "../src/summary";
{
  const t2 = (time: string, amount: number, category: string, direction = "debit", source = "MB") => ({ time, amount, category, direction, source }) as any;
  const tax3 = [...tax, { code: "tu_chuyen", name: "Tự chuyển", group: "luan_chuyen", essential: null }, { code: "tiet_kiem", name: "Tiết kiệm", group: "tich_luy", essential: null }] as any;
  const ms = summarizeMonths([
    t2("2026-09-03T09:00:00", 45_000, "an_uong"), t2("2026-09-03T12:00:00", 3_000_000, "nha_o"),
    t2("2026-09-05", 20_000, "chua_ro_chi"), t2("2026-09-10", 16_000_000, "luong", "credit"),
    t2("2026-09-11", 500_000, "tu_chuyen"), t2("2026-09-12", 1_000_000, "tiet_kiem"),
    t2("2026-10-02", 30_000, "an_uong"),
  ], tax3);
  const sep = ms[0];
  assert(ms.map((m) => m.month).join() === "2026-09,2026-10", "tháng cũ trước mới sau");
  assert(sep.spending === 3_065_000 && sep.income === 16_000_000 && sep.saved === 1_000_000, "chi, thu, để dành");
  assert(sep.transfer_out === 500_000 && sep.transfer_count === 1, "tự chuyển không tính là chi");
  assert(sep.essential === 3_045_000 && sep.discretionary === 0 && sep.unclassified === 20_000, "thiết yếu / tuỳ ý / khác");
  assert(sep.daily[2] === 3_045_000 && sep.daily.length === 30 && sep.unknown_count === 1, "chi theo ngày, đếm chưa rõ");
  assert(sep.partial && sep.covered_from === "2026-09-03" && ms[1].covered_to === "2026-10-02", "tháng thiếu dữ liệu được đánh dấu");
  assert(Object.keys(sep.by_category)[0] === "nha_o", "danh mục xếp theo số tiền");
}

// ---- thử trước khi mua ----
import { whatIf } from "../src/planMath";
{
  const w1 = whatIf(st, 50_000);
  assert(w1.fitsToday && w1.fromTomorrowAfter === st.fromTomorrow, "món nhỏ: vẫn trong mức hôm nay, các ngày sau như cũ");
  const w2 = whatIf(st, 2_000_000);
  assert(!w2.fitsToday && w2.fromTomorrowAfter === Math.floor((6_000_000 - 550_000 - 2_000_000) / 20 / 1000) * 1000, "món lớn: chia phần lố cho 20 ngày còn lại: " + w2.fromTomorrowAfter);
  assert(w2.savePerDay === Math.floor(st.allowanceToday / 5 / 1000) * 1000 && w2.saveDays === Math.ceil(2_000_000 / w2.savePerDay), "để dành dần 1/5 mức mỗi ngày");
}

// ---- ghi nhanh một dòng / dán tin nhắn ngân hàng ----
import { parseQuick } from "../src/quickParse";
{
  const g1 = parseQuick("phở bò 45k")!;
  assert(g1.amount === 45_000 && g1.note === "phở bò" && g1.category === "an_uong" && g1.direction === "debit", "“phở bò 45k” → 45.000đ, ăn uống: " + JSON.stringify(g1));
  const g2 = parseQuick("+2tr thưởng dự án")!;
  assert(g2.amount === 2_000_000 && g2.direction === "credit" && g2.category === "thu_nhap_phu" && g2.note === "thưởng dự án", "“+2tr thưởng” → tiền vào: " + JSON.stringify(g2));
  const g3 = parseQuick("grab về nhà 1tr2")!;
  assert(g3.amount === 1_200_000 && g3.category === "di_chuyen", "“1tr2” = 1.200.000đ, grab → di chuyển");
  const g4 = parseQuick("cafe 2 ly 70.000")!;
  assert(g4.amount === 70_000 && g4.note === "cafe 2 ly", "số trơn dưới 1.000 không phải tiền: " + JSON.stringify(g4));
  const gy = parseQuick("cà phê 25k hôm qua")!, gy2 = parseQuick("hom qua grab 30k")!;
  assert(gy.yesterday === true && gy.note === "cà phê" && gy.category === "an_uong" && gy2.yesterday === true && gy2.note === "grab"
    && !parseQuick("phở 45k")!.yesterday, "“hôm qua” → ghi ngày hôm qua, bỏ khỏi ghi chú: " + JSON.stringify([gy, gy2]));
  const g5 = parseQuick("mèo ăn 120k", [{ id: "x", date: "2026-10-01", amount: 120_000, direction: "debit", category: "rieng_meo", note: "Mèo ăn" }])!;
  assert(g5.category === "rieng_meo", "ghi chú từng ghi: lấy lại danh mục người dùng chọn");
  const sms1 = parseQuick("TK 0123456789|GD: -45,000VND 17/10/26 12:10 |SD: 1,234,567VND|ND: PHO BAT DAN")!;
  assert(sms1.fromSms && sms1.amount === 45_000 && sms1.direction === "debit" && sms1.date === "2026-10-17" && sms1.note === "Pho Bat Dan" && sms1.category === "an_uong", "tin nhắn MB: " + JSON.stringify(sms1));
  const sms2 = parseQuick("SD TK 0011001234567 +15,000,000VND luc 05-10-2026 08:01:02. SD 20,500,000VND. Ref MBVCB.1234.LUONG THANG 10")!;
  assert(sms2.amount === 15_000_000 && sms2.direction === "credit" && sms2.date === "2026-10-05" && sms2.category === "luong", "tin nhắn VCB tiền vào: " + JSON.stringify(sms2));
  assert(parseQuick("chưa có số") === null && parseQuick("") === null, "không có số tiền thì không đoán");
}

// ---- gõ nhanh: không đoán bừa (các trường hợp người review tìm ra) ----
{
  const v = parseQuick("VCB: GD 45,000 VND luc 17-10-2026 12:30. So du 1,234,567 VND")!;
  assert(v?.amount === 45_000 && v.direction === "debit" && v.date === "2026-10-17", "tin nhắn không có dấu +/−: không đọc “-10” trong ngày tháng: " + JSON.stringify(v));
  assert(parseQuick("TK 0123456789 GD: -45,000VND phi -1,100VND 17/10/26 SD: 1,234,567VND") === null, "hai số tiền có dấu: không đoán");
  assert(parseQuick("TK 0123456789 luc 17/10/26 12:10 SD: 1,234,567VND") === null, "chỉ có số dư và ngày: không đoán");
  const noMark = (s: string) => parseQuick(s)?.category ?? null;
  assert(noMark("ăn với Trung 100k") !== "nhu_yeu_pham", "“ăn với Trung”: Trung là tên người, không phải trứng");
  assert(noMark("phố cổ 120k") === null && noMark("chào bạn 50k") === null && noMark("đi chơi với Mi 200k") === null, "có dấu thì phố ≠ phở, chào ≠ cháo, Mi ≠ mì");
  assert(noMark("cháo sườn 30k") === "an_uong" && noMark("mua trứng 35k") === "nhu_yeu_pham" && noMark("pho bo 45k") === "an_uong", "đúng chữ thì vẫn nhận: cháo, trứng, pho (không dấu)");
  assert(noMark("trung 35k") === null, "gõ không dấu “trung” thì không đoán");
}

// ---- tin nhắn MB thật (đã thay tên, số tiền, số tài khoản bằng số giả; giữ nguyên định dạng) ----
{
  const mb = (nd: string, amt = "+1,200,000VND") => parseQuick(`TK 01xxx999 GD: ${amt} 09/10/26 15:04  SD: 2,345,678VND ND: ${nd}`)!;
  const a = mb("LE VAN BINH chuyen tien F2YABCDE/011111");
  assert(a.amount === 1_200_000 && a.direction === "credit" && a.date === "2026-10-09" && a.note === "LE VAN BINH chuyen tien", "MB: bỏ mã ở cuối: " + JSON.stringify(a));
  const b = mb("MBVCB.12345678901.123456.PHAM THI HOA chuyen tien.CT tu 0123456789012 PHAM THI HOA toi 0912345678 NGUYEN MINH AN tai MB- Ma GD ACSP/ ab");
  assert(b.note === "PHAM THI HOA chuyen tien", "MB liên ngân hàng: bỏ tiền tố MBVCB và đuôi “CT tu … toi …”: " + JSON.stringify(b.note));
  const c = mb("MBBIZ1234567890.IBPS.HKD GIA SU MINH TAM chuyen tien", "+3,000,000VND");
  assert(c.note === "HKD GIA SU MINH TAM chuyen tien" && c.category === "thu_nhap_phu", "MB: tiền dạy gia sư là thu nhập phụ: " + JSON.stringify(c));
  const d = parseQuick("TK 01xxx999  -27,500VND 02/10/26 04:54 SD:6,472,500VND ND: Thu phi SMS Banking thang 10/2026")!;
  assert(d.amount === 27_500 && d.direction === "debit" && d.category === "phi_ngan_hang" && d.note === "Thu phi SMS Banking thang 10/2026", "MB: phí SMS (không có “GD:”): " + JSON.stringify(d));
  const e = mb("AP-CASHIN-0912345678-O4CI1234abcde-bank2wallet", "-650,000VND");
  assert(e.transfer === true && e.category === null && e.amount === 650_000, "MB: nạp ví điện tử là tự chuyển, không phải khoản chi");
  const f = mb("MBCT P101 NHA 12 D2PABCDE/ 123456", "-5,000,000VND");
  assert(f.note === "P101 Nha 12", "MB: bỏ “MBCT” và hai mã ở cuối, giữ số nhà: " + JSON.stringify(f.note));
  const g = mb("B23XXXX001 1234567890 NGUYEN MINH AN NOP TIEN", "-9,870,000VND");
  assert(g.note === "Nguyen Minh An Nop Tien", "MB: bỏ mã ở đầu, chữ in hoa hết thì viết lại cho dễ đọc: " + JSON.stringify(g.note));
}

// ---- thông báo thật các ngân hàng / ví khác (chép từ ảnh chụp 11/2026, đã thay tên, số tiền, số tài khoản, mã) ----
{
  const q = (s: string) => parseQuick(s)!;
  const bidv = q("Thông báo BIDV\nThời gian giao dịch: 19:09 09/11/2026\nTài khoản thanh toán: 1234567890\nSố tiền GD: +350,000 VND\nSố dư cuối: 551,806 VND\nNội dung giao dịch: 1234567890 _0909123456 LE THI MAI Chuyen tien\nMã giao dịch: 0391ABCd-8DUMBdV9x");
  assert(bidv.amount === 350_000 && bidv.direction === "credit" && bidv.date === "2026-11-09" && bidv.note === "LE THI MAI Chuyen tien", "BIDV: bỏ “giao dịch:”, mã ở đầu và dòng “Mã giao dịch”: " + JSON.stringify(bidv));
  const bidv2 = q("Thông báo BIDV\nThời gian giao dịch: 18:25 09/11/2026\nSố tiền GD: -720,000 VND\nSố dư cuối: 201,806 VND\nNội dung giao dịch: REM Tfr Ac:12345678 PHO GA HA NOI\nMã giao dịch: 0391IIVY-8DUJJu");
  assert(bidv2.note === "Pho Ga Ha Noi" && bidv2.direction === "debit", "BIDV: bỏ “REM Tfr Ac:…”: " + JSON.stringify(bidv2.note));
  const den = q("TK 77xxx007|GD: -85,000VND 10/10/26 19:47 |SD: 13,945,000VND|DEN: BUN BO HUE O MAI - M9991234567890|ND: MBCT NGUYEN VAN AN chuyen tien D257AB37/746987");
  assert(den.note === "Bun Bo Hue O Mai" && den.category === "an_uong", "MB: có “DEN:” thì ghi chú là tên cửa hàng: " + JSON.stringify(den));
  const card = q("MB [MASTERCARD]:SD THE [530416....4177]\nNgày GD: [2026-10-31 19:58:05]\nSố tiền GD: -44,000 VND\nTKTT: 0812345678\nNội dung GD: Giao dịch chi tiêu tại STEAMGAMES.COM 4259522");
  assert(card.amount === 44_000 && card.date === "2026-10-31" && card.note === "Steamgames.com" && card.category === null, "thẻ MB: ngày yyyy-mm-dd, .COM không phải cơm: " + JSON.stringify(card));
  assert(parseQuick("MB MASTERCARD:SD THE [530416....4177]|Ngày GD: [2026-11-08 14:51:09]|Số tiền GD: -2.98 SGD|TKTT: 0812345678|Nội dung GD: Giao dịch chi tiêu tại Google") === null, "thẻ MB tiêu ngoại tệ: không đoán số đồng");
  const zin = q("TK 08xxx514|GD: +404,404VND 31/10/26 17:52 |SD: 8,568,334VND|ND: O5CH7KV7FVAU-Nguyen dung Zalopay chuyen tien");
  assert(zin.note === "Nguyen dung Zalopay chuyen tien", "MB: mã dính gạch nối ở đầu: " + JSON.stringify(zin.note));
  const tpb = q("(TPBank): 11/11/26;08:15\nTK: xxxx0123456\nPS:-140.000VND\nSD: 10.860.881VND\nSD KHA DUNG: 10.860.881VND\nND: An An chuyen khoan nhanh qua Zalo\nSO GD: 408V009263150180");
  assert(tpb.amount === 140_000 && tpb.direction === "debit" && tpb.date === "2026-11-11" && tpb.note === "An An chuyen khoan nhanh qua Zalo", "TPBank: dấu chấm ngăn nghìn, bỏ “SO GD”: " + JSON.stringify(tpb));
  const tcb = q("Tài khoản 19012345678011\nSố tiền GD: +33,000\nSố dư: 1,699,358\nMBVCB.16481495390.6284BFTVGLMHYB5L. HOANG VAN LUAN chuyen tien.CT tu 0731000924896 HOANG VAN LUAN toi 19012345678011 Nguyen Duc Minh tai TECHCOMBANK");
  assert(tcb.amount === 33_000 && tcb.direction === "credit" && tcb.note === "HOANG VAN LUAN chuyen tien", "Techcombank: không có “ND:”, nội dung sau số dư: " + JSON.stringify(tcb));
  const vcb_twice = "Số dư TK VCB 0141000123456 +18,164,753 VND lúc 22-10-2026 17:58:24. Số dư 18,617,141 VND. Ref // SAL2026295S068005723120//BKL 261021 1054142 2815008++200485781+ +Luong cac khoan phu cap+Luong cac khoan phu cap";
  const vcb = q("Số dư TK VCB 0141000123456 +18,164,753 VND lúc 22-10-2026 17:58:24. Số dư 18,617,141 VND. Ref // SAL2026295S068005723120//BKL 261021 1054142 2815008++200485781+ +Luong cac khoan phu cap");
  assert(vcb.amount === 18_164_753 && vcb.category === "luong" && vcb.note === "BKL Luong cac khoan phu cap", "VCB lương: bỏ mã // và ++: " + JSON.stringify(vcb.note));
  assert(q(vcb_twice).note === "BKL Luong cac khoan phu cap", "VCB lương: nội dung lặp đôi chỉ giữ một lần");
  const vtb = q("Thời gian: 31/05/2026 11:33\nTài khoản: 103874026589\nGiao dịch: -5,000 VND\nSố dư hiện tại: 1,057 VND\nNội dung: TRAN THI BINH chuyen tien; tai iPay");
  assert(vtb.amount === 5_000 && vtb.direction === "debit", "VietinBank: “Số dư hiện tại” không phải số tiền: " + JSON.stringify(vtb));
  assert(parseQuick("Thời gian: 21/06/2026 02:21\nTài khoản: 103874026589\nGiao dịch: +1 VND\nSố dư hiện tại: 1,058 VND\nNội dung: Tra lai TK") === null, "VietinBank lãi 1đ: không lấy số dư làm số tiền");
  const zp = q("Thanh toán cho Google Play\nBạn đã thanh toán thành công dịch vụ Google Play - ST META VN với số tiền 79.000đ");
  assert(zp.amount === 79_000 && zp.direction === "debit" && zp.note === "Google Play - ST META VN", "ZaloPay thanh toán: " + JSON.stringify(zp));
  const zr = q("Nhận tiền qua mã QR\nNhận 1.984.605đ qua chuyển khoản");
  assert(zr.amount === 1_984_605 && zr.direction === "credit" && zr.note === "Nhận chuyển khoản", "ZaloPay “Nhận …đ”: tiền vào: " + JSON.stringify(zr));
  assert(parseQuick("nhận tiền nhà 3tr")?.direction === "credit", "gõ “nhận tiền …”: tiền vào");
}

// ---- thông báo đẩy của MoMo (chép từ ảnh chụp thật 11/2026, đã thay tên, số tài khoản) ----
{
  const q = (s: string) => parseQuick(s)!;
  const out = q("Chuyển tiền thành công\nBạn đã chuyển thành công số tiền 50.000 đ đến LE VAN AN (MBBank), số tài khoản 0912345678.");
  assert(out.amount === 50_000 && out.direction === "debit" && out.note === "LE VAN AN" && out.category === "chuyen_nguoi_khac", "MoMo chuyển đi: số tiền sau “số tiền”, không lấy số tài khoản " + JSON.stringify(out));
  const qr = q("Chuyển tiền/thanh toán thành công\nBạn đã giao dịch thành công số tiền 27.000 đ đến TRAN VAN BINH/8894131319 (BIDV), tài khoản KOV1399896V1.");
  assert(qr.amount === 27_000 && qr.note === "TRAN VAN BINH", "MoMo thanh toán QR: bỏ “/số tài khoản” sau tên " + JSON.stringify(qr));
  const in1 = q("Nhận tiền chuyển khoản từ LE VAN AN\nSố tiền 50.000 đ, kèm lời nhắn: \"LE VAN AN chuyen tien\".");
  const in2 = q("Nhận tiền từ Lê Văn An\nSố tiền: 50.000 đ về ví MoMo. Vào Chat để phản hồi nhanh nhé.");
  assert(in1.direction === "credit" && in1.amount === 50_000 && in1.note === "Nhận từ LE VAN AN" && in2.note === "Nhận từ Lê Văn An", "MoMo nhận tiền: tiền vào, ghi chú tên người gửi");
  const nap = q("Nạp tiền thành công\nQuý Khách đã nạp thành công số tiền 50.000 đ từ Ngân hàng MBBank vào Ví MoMo.");
  const rut = q("Rút tiền thành công\nQuý khách đã rút thành công số tiền 50.000 đ về tài khoản ngân hàng liên kết MBBank.");
  assert(nap.transfer === true && rut.transfer === true && nap.note === "Nạp từ MBBank vào MoMo" && rut.note === "Rút từ MoMo về MBBank", "MoMo nạp / rút: chỉ đổi ví, không phải chi hay thu");
  const quy = q("Bạn vừa nhận tiền về Quỹ\nBạn vừa nhận số tiền 9 đ vào Quỹ tiền thưởng. Bấm để xem chi tiết.");
  assert(quy.amount === 9 && quy.direction === "credit" && quy.category === "hoan_tien", "MoMo Quỹ tiền thưởng: tiền vào, xếp Hoàn tiền");
}

// ---- bản mẫu vàng: TypeScript khớp Python trên 12 tháng dữ liệu mẫu (python scripts/export_sample.py) ----
import sample from "./fixtures/sample-analysis.json";
{
  const d = sample as any;
  const mine = summarizeMonths(d.transactions, d.taxonomy);
  const diff = d.months.filter((m: any, i: number) => JSON.stringify(m) !== JSON.stringify(mine[i])).map((m: any) => m.month);
  assert(mine.length === d.months.length && diff.length === 0, `summary.ts khớp summary.py cả ${d.months.length} tháng (lệch: ${diff.join(", ") || "không"})`);
  // xem từng ví: cộng chi tiêu các ví lại phải đúng bằng xem tất cả ví
  const sources = [...new Set(d.transactions.map((t: any) => t.source))] as string[];
  const perWallet = sources.map((s) => summarizeMonths(d.transactions.filter((t: any) => t.source === s), d.taxonomy));
  const ok = d.months.every((m: any) => perWallet.reduce((a, ms) => a + (ms.find((x) => x.month === m.month)?.spending ?? 0), 0) === m.spending);
  assert(ok, `cộng chi tiêu ${sources.length} ví = tổng chi tiêu từng tháng`);
  // túi tiền trên kế hoạch gợi ý từ dữ liệu mẫu: mọi ngày của tháng cuối đều cộng đúng
  const plan = suggestPlan(d.months, d.taxonomy, d)!;
  const last = d.months[d.months.length - 1].month as string;
  let bad = 0;
  for (let day = 1; day <= 28; day++) {
    const st = planStatus(plan, d.transactions, d.taxonomy, new Date(Number(last.slice(0, 4)), Number(last.slice(5)) - 1, day, 20));
    const share = st.pockets.reduce((a, p) => a + p.share, 0), left = st.pockets.reduce((a, p) => a + p.left, 0);
    if (share !== st.allowanceToday || left !== Math.round(st.remainingToday / 1000) * 1000) bad++;
  }
  assert(bad === 0, `dữ liệu mẫu: 28 ngày, ngày nào tổng các túi cũng bằng số to (lệch ${bad} ngày)`);
}

// ---- bản demo tĩnh: ghi tay, dạy em, từ chối cặp chuyển ví tính lại ngay trong trình duyệt ----
import { demoAnalyze } from "../src/demo";
(async () => {
  const none = { sample: true, planOnly: false, files: [], ownerNames: "", rules: {}, entries: [], customCategories: [], decisions: { confirm: [], reject: [] } };
  const d0 = await demoAnalyze(none);
  const gold = sample as any;
  assert(JSON.stringify(d0.months) === JSON.stringify(gold.months), "demo không thêm gì: số liệu tháng đúng như máy chủ");
  const teach = d0.transactions.find((t) => t.teach && t.keyword)!;
  const pair = d0.transfers[0];
  const d1 = await demoAnalyze({ ...none,
    rules: { [teach.keyword!]: "mua_sam" },
    entries: [{ id: "m1", date: "2026-09-20T12:30:00", amount: 45_000, direction: "debit", category: "an_uong", note: "phở" }],
    decisions: { confirm: [], reject: [`${pair.debit_id}>${pair.credit_id}`] } });
  const sept = (a: typeof d0) => a.months.find((m) => m.month === "2026-09")!;
  assert(d1.transactions.filter((t) => t.keyword === teach.keyword).every((t) => t.category === "mua_sam"), "demo: dạy em áp cho cả nhóm từ khoá");
  assert(sept(d1).by_category.an_uong === (sept(d0).by_category.an_uong ?? 0) + 45_000, "demo: khoản ghi tay cộng vào tháng");
  assert(!d1.transfers.some((t) => t.id === pair.id) && d1.transactions.find((t) => t.id === pair.debit_id)!.category === "chua_ro_chi", "demo: từ chối cặp chuyển ví thì khoản ra thành chưa rõ");
  let refused = false;
  try { await demoAnalyze({ ...none, sample: false, files: [new File(["x"], "a.csv")] }); } catch { refused = true; }
  assert(refused, "demo: tải sao kê thì báo không đọc được, không treo");
})();

// ---- sao lưu: mã hoá bằng mật khẩu, sai mật khẩu hay file bị sửa thì không mở được ----
import { BackupError, decryptBackup, encryptBackup, type BackupPayload } from "../src/backup";
(async () => {
  const p: BackupPayload = { app: "heymai-sao-luu", version: 1, createdAt: "2026-11-05T10:00:00Z",
    local: { "heymai.plan": JSON.stringify({ income: 8_000_000 }), "vnfin.settings": "{\"nickname\":\"An\"}" }, idb: [["analysis:main", { months: [] }]] };
  const file = await encryptBackup(p, "mai-oi-123");
  assert(!file.includes("8000000") && !file.includes("nickname"), "sao lưu: file không lộ số tiền hay tên");
  const back = await decryptBackup(file, "mai-oi-123");
  assert(JSON.stringify(back) === JSON.stringify(p), "sao lưu: mở lại đúng y nguyên");
  const fails = async (text: string, pw: string) => { try { await decryptBackup(text, pw); return false; } catch (e) { return e instanceof BackupError; } };
  assert(await fails(file, "mai-oi-124"), "sao lưu: sai mật khẩu thì báo lỗi");
  const f = JSON.parse(file); f.data = f.data.slice(0, -8) + (f.data.endsWith("AAAAAAAA") ? "BBBBBBBB" : "AAAAAAAA");
  assert(await fails(JSON.stringify(f), "mai-oi-123"), "sao lưu: file bị sửa thì báo lỗi");
  assert(await fails("{\"hello\":1}", "x"), "sao lưu: file lạ thì báo lỗi");
  const bad = await encryptBackup({ ...p, local: { "khac.key": "x" } }, "pw-123456");
  assert(await fails(bad, "pw-123456"), "sao lưu: không ghi khoá ngoài HeyMai");
})();

// ---- số liệu dùng thử: chỉ ngày và số đếm, không lộ tiền / ghi chú / danh mục ----
import { collectUsage } from "../src/usage";
{
  const store = new Map<string, string>([
    ["heymai.entries", JSON.stringify([
      { id: "a", date: "2026-11-01T12:00:00", amount: 45_678, direction: "debit", category: "an_uong", note: "phở với Lan" },
      { id: "b", date: "2026-11-01T19:00:00", amount: 120_000, direction: "debit", category: "giai_tri", note: "xem phim" },
      { id: "c", date: "2026-11-02", amount: 9_000, direction: "debit", category: "an_uong", note: "" },
    ])],
    ["heymai.checkin", JSON.stringify({ last: "2026-11-02", days: ["2026-11-01", "2026-11-02"] })],
    ["heymai.opens", JSON.stringify(["2026-11-01", "2026-11-02"])],
    ["vnfin.settings", JSON.stringify({ mode: "plan", nickname: "Lan" })],
  ]);
  const u = collectUsage((k) => store.get(k) ?? null);
  const text = JSON.stringify(u);
  assert(u.manualPerDay["2026-11-01"] === 2 && u.manualPerDay["2026-11-02"] === 1, "dùng thử: đếm khoản ghi tay theo ngày");
  assert(u.checkinDays.length === 2 && u.daysOpened.length === 2 && u.mode === "plan", "dùng thử: ngày chốt sổ, ngày mở app, chế độ");
  assert(!/45678|120000|phở|Lan|an_uong|giai_tri/.test(text), "dùng thử: không lộ số tiền, ghi chú, tên, danh mục");
}

// ---- cho vay, cho mượn: đưa đi và được trả lại đều không tính là chi tiêu hay thu nhập ----
{
  const tv = (time: string, amount: number, category: string, direction = "debit") => ({ time, amount, category, direction, source: "MB" }) as any;
  const taxV = [...tax, { code: "cho_vay", name: "Cho vay, cho mượn", group: "luan_chuyen", essential: null }] as any;
  const [m] = summarizeMonths([tv("2026-10-03", 500_000, "cho_vay"), tv("2026-10-20", 500_000, "cho_vay", "credit"), tv("2026-10-05", 45_000, "an_uong")], taxV);
  assert(m.spending === 45_000 && m.income === 0 && m.transfer_out === 0, "cho vay: không vào chi tiêu, thu nhập hay tự chuyển");
}

// ---- dạy tiền vào: hỏi cộng vào túi nào, chỉ phần của tháng kế hoạch tới hôm nay ----
{
  const ti = (time: string, amount: number, direction = "credit") => ({ time, amount, direction, source: "MB" }) as any;
  const items = [ti("2026-10-03T08:00:00", 2_000_000), ti("2026-10-25T08:00:00", 500_000), ti("2026-09-20T08:00:00", 1_000_000), ti("2026-10-04T08:00:00", 90_000, "debit")];
  const st = { start: "2026-10-01" };
  assert(incomeToAsk(items, "nhan_tu_nguoi_khac", st, "2026-10-20") === 2_000_000, "tiền vào: chỉ tính tháng này, tới hôm nay, bỏ tiền ra");
  assert(incomeToAsk(items, "luong", st, "2026-10-20") === 0 && incomeToAsk(items, "tu_chuyen", st, "2026-10-20") === 0, "tiền vào: lương, tự chuyển không hỏi");
  assert(incomeToAsk(items, "thu_nhap_phu", null, "2026-10-20") === 0, "tiền vào: chưa có kế hoạch thì không hỏi");
}

// ---- cài đặt cũ: chế độ "amoled" thành chế độ tối + màu chủ đạo Đen tuyền ----
{
  const old = migrateSettings({ theme: "amoled", accent: "hong" } as any);
  assert(old.theme === "dark" && old.accent === "den", "cài đặt cũ amoled: thành tối + đen tuyền");
  const keep = migrateSettings({ theme: "light", accent: "hong" } as any);
  assert(keep.theme === "light" && keep.accent === "hong", "cài đặt khác: giữ nguyên");
}

// ---- dự báo dòng tiền: đứng ở ngày 10 và 20 của 3 tháng cuối dữ liệu mẫu, đoán chi cả tháng, so với số thật ----
import { forecastMonth } from "../src/forecast";
{
  const d = sample as any;
  const group = new Map(d.taxonomy.map((c: any) => [c.code, c.group]));
  const actual = (m: string) => d.transactions.reduce((a: number, t: any) => a + (t.direction === "debit" && group.get(t.category) === "chi_tieu" && t.time.startsWith(m) ? t.amount : 0), 0);
  const rows: string[] = [];
  let errF = 0, errN = 0, n = 0;
  for (const m of d.months.slice(-3).map((x: any) => x.month)) {
    for (const day of [10, 20]) {
      const today = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, day, 20);
      const f = forecastMonth(d.transactions, d.recurring, d.taxonomy, today);
      const real = actual(m);
      const naive = Math.round(f.spent / day * new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate());   // chia đều theo tốc độ đầu tháng
      const eF = Math.abs(f.spendEnd - real) / real, eN = Math.abs(naive - real) / real;
      errF += eF; errN += eN; n++;
      rows.push(`${m} ngày ${day}: thật ${(real / 1e6).toFixed(1)}tr · dự báo ${(f.spendEnd / 1e6).toFixed(1)}tr (${(eF * 100).toFixed(0)}%) · chia đều ${(naive / 1e6).toFixed(1)}tr (${(eN * 100).toFixed(0)}%)`);
    }
  }
  console.log("  " + rows.join("\n  "));
  console.log(`  sai số trung bình: dự báo ${(errF / n * 100).toFixed(1)}% · chia đều ${(errN / n * 100).toFixed(1)}%`);
  assert(errF / n < errN / n, "dự báo: sai ít hơn cách chia đều theo tốc độ đầu tháng");
}
{
  // số dư: 1 ví có số dư, trả góp 2,6tr ngày 26 làm âm tiền; ví thứ hai không có số dư thì không đoán số dư
  const taxF = [{ code: "an_uong", group: "chi_tieu" }, { code: "tra_no", group: "chi_tieu" }] as any;
  const tf = (time: string, amount: number, category: string, extra: any = {}) =>
    ({ id: time + category, source: "VCB", time, amount, direction: "debit", category, recurring_id: null, balance_after: null, ...extra }) as any;
  const txF = [
    tf("2026-08-26T09:00:00", 2_000_000, "tra_no", { recurring_id: "g" }),
    tf("2026-08-15T09:00:00", 1_000_000, "an_uong"),
    tf("2026-09-26T09:00:00", 2_000_000, "tra_no", { recurring_id: "g" }),
    tf("2026-10-05T09:00:00", 300_000, "an_uong", { balance_after: 2_500_000 }),
  ];
  const series = [{ id: "g", name: "Tra Gop", direction: "debit", category: "tra_no", active: true, period: "monthly", typical_day: 26, amount: 2_600_000, period_days: 30.44 }] as any;
  const f = forecastMonth(txF, series, taxF, new Date(2026, 9, 10, 20));
  assert(f.fixedLeft === 2_600_000 && f.events[0]?.date === "2026-10-26", "dự báo: trả góp ngày 26 còn chờ trong tháng " + JSON.stringify(f.events));
  assert(f.balance !== null && f.balance.now === 2_500_000 && f.balance.negative !== null && f.balance.negative <= "2026-10-26", "dự báo: số dư âm chậm nhất ngày trả góp " + JSON.stringify(f.balance));
  // kỳ lương 10/10–9/11, đứng ở 5/11: còn 4 ngày, trả góp 26/10 đã qua (không chờ), chi 5/10 thuộc kỳ trước
  const cyc = forecastMonth([...txF, tf("2026-10-26T09:00:00", 2_600_000, "tra_no", { recurring_id: "g" })], series, taxF, new Date(2026, 10, 5, 20),
    { income: 10_000_000, payday: 10, byPayday: true, extra: {}, savings: 0, fixed: [], budgets: {} } as any);
  assert(cyc.end === "2026-11-09" && cyc.daysLeft === 4 && cyc.monthKey === "2026-10" && cyc.fixedLeft === 0 && cyc.spent === 2_600_000,
    "dự báo theo kỳ lương: hết kỳ 9/11, còn 4 ngày, chỉ đếm chi trong kỳ " + JSON.stringify([cyc.end, cyc.daysLeft, cyc.fixedLeft, cyc.spent]));
  const f2 = forecastMonth([...txF, { ...tf("2026-10-06T09:00:00", 50_000, "an_uong"), source: "MOMO" }], series, taxF, new Date(2026, 9, 10, 20));
  assert(f2.balance === null && f2.missingBalance.join() === "MOMO", "dự báo: ví thiếu số dư thì không đoán số dư, nói rõ ví nào");
}
{
  // chưa có sao kê, chỉ có kế hoạch: lương 8tr, cố định 2,6tr chưa trả, để dành 800k; ghi tay chi 70k và thưởng 200k
  const taxP = [{ code: "an_uong", group: "chi_tieu" }, { code: "nha_o", group: "chi_tieu" }, { code: "thu_nhap_phu", group: "tien_vao" }, { code: "luong", group: "tien_vao" }] as any;
  const tm = (time: string, amount: number, category: string, direction = "debit") => ({ id: time, source: "MANUAL", time, amount, direction, category, recurring_id: null }) as any;
  const planP = { income: 8_000_000, extra: {}, savings: 800_000, fixed: [{ id: "f1", name: "Tiền nhà", category: "nha_o", amount: 2_600_000 }], budgets: {} } as any;
  const txP = [tm("2026-11-03T12:00:00", 70_000, "an_uong"), tm("2026-11-05T12:00:00", 200_000, "thu_nhap_phu", "credit")];
  const f = forecastMonth(txP, [], taxP, new Date(2026, 10, 7, 20), planP);
  assert(f.income + f.incomeLeft === 8_200_000, "dự báo theo kế hoạch: thu cả tháng = lương kế hoạch + tiền vào ghi tay " + (f.income + f.incomeLeft));
  assert(f.fixedLeft === 2_600_000 && f.saved === 800_000, "dự báo theo kế hoạch: tính khoản cố định chưa trả và để dành");
  const paid = forecastMonth([...txP, tm("2026-11-06T12:00:00", 2_600_000, "nha_o")], [], taxP, new Date(2026, 10, 7, 20), planP);
  assert(paid.fixedLeft === 0 && paid.variableLeft === f.variableLeft, "dự báo theo kế hoạch: trả tiền nhà rồi thì hết cố định, không tính thành chi linh hoạt");
}
{
  // chưa có tháng trước: món lớn một lần (tủ lạnh 1tr) không bị nhân lên cả tháng
  const taxQ = [{ code: "an_uong", group: "chi_tieu" }, { code: "mua_sam", group: "chi_tieu" }] as any;
  const tq = (d: string, amount: number, category = "an_uong") => ({ id: d + amount, source: "MANUAL", time: `2026-11-0${d}T12:00:00`, amount, direction: "debit", category, recurring_id: null }) as any;
  const f = forecastMonth([tq("1", 50_000), tq("3", 70_000), tq("5", 1_000_000, "mua_sam"), tq("6", 40_000)], [], taxQ, new Date(2026, 10, 7, 20));
  assert(f.history === 0 && f.dailyRate === Math.round(160_000 / 7), "dự báo chưa có tháng trước: bỏ món lớn nhất khi tính tốc độ " + f.dailyRate);
  const g = forecastMonth([tq("1", 50_000), tq("5", 1_000_000, "mua_sam")], [], taxQ, new Date(2026, 10, 7, 20));
  assert(g.dailyRate === Math.round(1_050_000 / 7), "dự báo: chưa đủ 3 khoản thì không bỏ khoản nào");
}

import { debtSummary } from "../src/planMath";
{
  const s = (id: string, cat: string, extra = {}) => ({ id, key: id, name: id, direction: "debit", category: cat, kind: "bill", pattern: "fixed", period: "monthly",
    period_days: 30, count: 3, first_date: "", last_date: "", typical_day: 26, amount: 1_650_000, amount_min: 0, amount_max: 0, monthly_amount: 1_650_000,
    next_date: null, seen_until: "", active: true, overdue: false, changes: [], ...extra }) as any;
  const plan = { fixed: [{ id: "f1", name: "Trả góp xe", amount: 2_000_000, category: "tra_no", day: 5, recurring: "r1" },
    { id: "f2", name: "Nhà", amount: 3_500_000, category: "nha_o", day: 3 }] } as any;
  const tx = (category: string, direction: string, amount: number) => ({ category, direction, amount }) as any;
  const d = debtSummary(plan, [s("r1", "tra_no"), s("r2", "tra_no"), s("r3", "tra_no", { active: false }), s("r4", "nha_o")],
    [tx("cho_vay", "debit", 500_000), tx("cho_vay", "credit", 200_000), tx("an_uong", "debit", 50_000)]);
  assert(d.lines.map((l) => l.id).join() === "f1,r2" && d.monthly === 3_650_000, "nợ: khoản kế hoạch + định kỳ chưa gắn, bỏ khoản đã ngừng / khác mục: " + JSON.stringify(d.lines));
  assert(d.lent === 500_000 && d.back === 200_000, "cho vay 500k, nhận lại 200k");
  assert(debtSummary(null, undefined, []).lines.length === 0, "không có gì thì rỗng");
}

import { resumeStep } from "../src/pages/Onboarding";
{
  // statement: chao, giao-dien, vi, tai-file(3), ket-qua(4), ke-hoach, xong · plan: chao, giao-dien(1), ke-hoach(2), xong(3)
  assert(resumeStep("plan", null, null) === 0 && resumeStep("plan", { path: "statement", step: 2 }, null) === 0, "làm quen: không có / khác lối → bước đầu");
  assert(resumeStep("plan", { path: "plan", step: 1 }, null) === 1 && resumeStep("plan", { path: "plan", step: 3 }, null) === 1, "lối kế hoạch chưa bật chế độ → tối đa bước giao diện");
  assert(resumeStep("plan", { path: "plan", step: 2 }, "plan") === 2 && resumeStep("plan", { path: "plan", step: 9 }, "plan", true) === 3 && resumeStep("plan", { path: "plan", step: 3 }, "plan") === 2, "lối kế hoạch đã bật → về đúng bước, không quá bước cuối");
  assert(resumeStep("statement", { path: "statement", step: 5 }, null) === 3 && resumeStep("statement", { path: "statement", step: 6 }, "statement") === 4,
    "lối sao kê: chưa đọc file → bước tải file; đã đọc → tối đa bước kết quả");
  assert(resumeStep("statement", null, "statement") === 4 && resumeStep("plan", null, "plan") === 2 && resumeStep("plan", null, "plan", true) === 3 && resumeStep("plan", null, "statement") === 0,
    "người dùng bản cũ (không có dấu bước) đã có dữ liệu → về bước xa nhất của lối đó");
}

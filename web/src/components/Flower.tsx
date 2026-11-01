/* Hoa mai: biểu tượng của HeyMai và là cách app kể trạng thái từng ngày. Vẽ bằng SVG, không dùng ảnh.
   (Cành mai tuần với đủ bốn trạng thái nằm ở WeekBranch.tsx; ở đây chỉ còn bông dùng lẻ.)
   Bốn trạng thái (luôn đi kèm chữ / số, không chỉ dựa vào hình):
   - Nụ:          ngày chưa có ghi chép nào
   - Nở:          đã ghi / chốt sổ và tiêu trong mức
   - Rơi hai cánh: lỡ tiêu quá mức, hoa vẫn nở, vẫn giữ chuỗi (không héo, không xám, không đỏ)
   - Nét đứt:     hôm nay, chờ chốt sổ */

const PETALS = [0, 72, 144, 216, 288];
const GOLD = "#FFD13F", EDGE = "#D99A00", PINK = "#FF9DBC";

/** Bông mai nở (5 cánh vàng, nhuỵ hồng, giống bông hoa trong logo). `dashed`: bông của hôm nay, chưa nở. */
export function Bloom({ size = 32, dashed = false }: { size?: number; dashed?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <g fill={dashed ? "none" : GOLD} stroke={dashed ? "#C08B12" : EDGE} strokeWidth={dashed ? 1.2 : 0.6} strokeDasharray={dashed ? "2 1.6" : undefined}>
        {PETALS.map((a) => <ellipse key={a} cx="12" cy="6.6" rx="3.5" ry="4.5" transform={`rotate(${a} 12 12)`} />)}
      </g>
      {!dashed && <circle cx="12" cy="12" r="2.6" fill={PINK} />}
      {dashed && <circle cx="12" cy="12" r="2.2" fill="none" stroke="#C08B12" strokeWidth="1.2" />}
    </svg>
  );
}

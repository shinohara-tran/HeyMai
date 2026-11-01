/* Cành mai trang trí, theo nét của bộ kit Alice (cành mực, viền mực mảnh) nhưng hoa đúng màu thương hiệu:
   5 cánh vàng, nhuỵ hồng. Nét cành dùng currentColor (biến --branch) nên tự đổi màu ở chế độ ban đêm.
   Chỉ để trang trí: luôn aria-hidden, không đặt lên chữ hay số tiền. */


function BudShape({ x, y, r, rot = 35 }: { x: number; y: number; r: number; rot?: number }) {
  return <ellipse cx={x} cy={y} rx={r * 0.66} ry={r} transform={`rotate(${rot} ${x} ${y})`} fill="#FFE59A" stroke="currentColor" strokeWidth="1.1" />;
}

/** Cành ngang chỉ có nụ: màn trống, "cành mai chưa có nụ nào nở". */
export function BranchBuds({ className = "branch-art", width = 240 }: { className?: string; width?: number }) {
  return (
    <svg className={className} width={width} height={(width * 72) / 240} viewBox="0 0 240 72" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeLinecap="round">
        <path d="M240 8 C 198 12, 168 22, 138 38 S 82 62, 36 66" strokeWidth="3.4" />
        <path d="M178 22 C 180 12, 188 6, 198 4" strokeWidth="2" />
        <path d="M112 50 C 104 40, 104 30, 108 22" strokeWidth="2" />
      </g>
      <BudShape x={199} y={5} r={5} rot={-40} />
      <BudShape x={152} y={29} r={4.6} rot={-20} />
      <BudShape x={108} y={19} r={4.4} rot={10} />
      <BudShape x={70} y={60} r={4.2} rot={30} />
    </svg>
  );
}

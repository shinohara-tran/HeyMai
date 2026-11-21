/* Mỗi tháng một cây mai: mỗi ngày tiêu trong mức gắn một bông lên cây của tháng đó, ngày lỡ vượt là hoa rơi cánh,
   chỗ còn trống là nụ. Đủ mục tiêu (TREE_GOAL bông) thì cây nở rộ. Hết tháng cây được giữ trong vườn, tháng mới cây mới. */
import type { BloomState, MonthTree, TreeStage } from "../planMath";
import { Flower } from "./WeekBranch";

export const STAGE_NAME: Record<TreeStage, string> = { nu: "còn nụ", chom: "chớm nở", no: "đang nở", ro: "nở rộ" };

// Thân và 5 nhánh (đường cong bậc hai: điểm đầu, điểm uốn, điểm cuối), toạ độ trong khung 200 × 160.
const TRUNK = [100, 156, 92, 118, 100, 80];
const BRANCHES = [
  [100, 108, 66, 104, 18, 86],
  [100, 102, 138, 98, 182, 76],
  [100, 84, 108, 50, 100, 10],
  [99, 94, 66, 70, 42, 40],
  [101, 92, 136, 68, 160, 36],
];
const at = (b: number[], t: number) => {
  const u = 1 - t;
  return [u * u * b[0] + 2 * u * t * b[2] + t * t * b[4], u * u * b[1] + 2 * u * t * b[3] + t * t * b[5]];
};
// 20 chỗ gắn bông, xếp xen kẽ giữa các nhánh để cây đầy đều chứ không dồn một bên.
const SLOTS = [0.36, 0.58, 0.8, 1].flatMap((t) => BRANCHES.map((b) => at(b, t)));
const path = (b: number[]) => `M${b[0]} ${b[1]} Q${b[2]} ${b[3]} ${b[4]} ${b[5]}`;

export function MonthTreeArt({ tree, width = 220 }: { tree: MonthTree; width?: number }) {
  const shown = SLOTS.slice(0, Math.min(SLOTS.length, Math.max(tree.goal, tree.blooms + tree.overs)));
  const state = (i: number): BloomState => (i < tree.blooms ? "bloom" : i < tree.blooms + tree.overs ? "over" : "empty");
  return (
    <svg className={`month-tree mt-${tree.stage}`} viewBox="0 0 200 160" width={width} height={(width * 160) / 200} aria-hidden="true">
      <ellipse cx="100" cy="155" rx="52" ry="5" fill="var(--tree-ground, #EADBC6)" />
      <g fill="none" stroke="var(--tree-wood, #6E4A63)" strokeLinecap="round">
        <path d={path(TRUNK)} strokeWidth="9" />
        {BRANCHES.map((b, i) => <path key={i} d={path(b)} strokeWidth={i < 2 ? 5 : 4} />)}
      </g>
      {shown.map(([x, y], i) => <Flower key={i} state={state(i)} x={x} y={y} s={20} />)}
      {tree.stage === "ro" && <>
        <image href={`${import.meta.env.BASE_URL}decor/canh-roi-1.webp`} x="24" y="118" width="14" height="14" />
        <image href={`${import.meta.env.BASE_URL}decor/canh-roi-2.webp`} x="164" y="122" width="12" height="12" />
        <image href={`${import.meta.env.BASE_URL}decor/canh-roi-1.webp`} x="140" y="140" width="10" height="10" />
      </>}
    </svg>
  );
}

/** Câu dưới cây: còn bao nhiêu bông nữa là nở rộ (càng gần đích người ta càng cố), hoặc khen khi đã đủ. */
export function treeLine(t: MonthTree, current: boolean): string {
  if (t.stage === "ro") return current ? `Cây tháng này nở rộ rồi! ${t.blooms} bông. Hết tháng, cây được giữ lại trong vườn.` : `${t.blooms} bông · nở rộ`;
  const left = t.goal - t.blooms;
  return current ? `${t.blooms}/${t.goal} bông · còn ${left} bông nữa là cây nở rộ` : `${t.blooms}/${t.goal} bông · ${STAGE_NAME[t.stage]}`;
}

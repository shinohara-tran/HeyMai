/* Mỗi tháng một cây mai: mỗi ngày tiêu trong mức gắn thêm hoa cho cây của tháng đó. Cây đổi theo 6 mốc (Alice vẽ:
   public/decor/cay-moc-0..5.webp), đủ mục tiêu (TREE_GOAL bông) thì nở rộ. Hết tháng cây được giữ trong vườn. */
import type { MonthTree, TreeStage } from "../planMath";

export const STAGE_NAME: Record<TreeStage, string> = { 0: "còn nụ", 1: "chớm nở", 2: "lác đác hoa", 3: "nở nửa cây", 4: "gần kín cây", 5: "nở rộ" };

export function MonthTreeArt({ tree, width = 220 }: { tree: MonthTree; width?: number }) {
  return (
    <img className={`month-tree mt-${tree.stage}`} src={`${import.meta.env.BASE_URL}decor/cay-moc-${tree.stage}.webp`}
      width={width} height={width} alt="" aria-hidden="true" draggable={false} />
  );
}

/** Câu dưới cây: còn bao nhiêu bông nữa là nở rộ (càng gần đích người ta càng cố), hoặc khen khi đã đủ. */
export function treeLine(t: MonthTree, current: boolean): string {
  if (t.stage === 5) return current ? `Cây tháng này nở rộ rồi! ${t.blooms} bông. Hết tháng, cây được giữ lại trong vườn.` : `${t.blooms} bông · nở rộ`;
  const left = t.goal - t.blooms;
  return current ? `${t.blooms}/${t.goal} bông · còn ${left} bông nữa là cây nở rộ` : `${t.blooms}/${t.goal} bông · ${STAGE_NAME[t.stage]}`;
}

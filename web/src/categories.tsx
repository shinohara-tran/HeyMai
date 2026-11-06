import {
  ArrowLeftRight, Banknote, Bike, CircleHelp, Coins, CreditCard, Gamepad2, Gift, GraduationCap, HandCoins, Handshake, HeartPulse, House,
  Landmark, PiggyBank, Receipt, Send, ShieldCheck, ShoppingBag, ShoppingBasket, Tag, TrendingUp, Undo2, UtensilsCrossed, Wallet,
  type LucideIcon,
} from "lucide-react";

import { CATEGORY_ICONS } from "./categoryIcons";

type Tone ="violet" | "pink" | "orange" | "amber" | "teal" | "blue" | "gray";

/** Biểu tượng + tông màu cho từng danh mục. Màu chỉ để nhận diện nhanh, tên danh mục luôn hiện kèm. */
export const CATEGORY_LOOK: Record<string, { icon: LucideIcon; tone: Tone }> = {
  nha_o: { icon: House, tone: "violet" },
  hoa_don: { icon: Receipt, tone: "amber" },
  nhu_yeu_pham: { icon: ShoppingBasket, tone: "teal" },
  an_uong: { icon: UtensilsCrossed, tone: "orange" },
  di_chuyen: { icon: Bike, tone: "blue" },
  suc_khoe: { icon: HeartPulse, tone: "pink" },
  mua_sam: { icon: ShoppingBag, tone: "pink" },
  giai_tri: { icon: Gamepad2, tone: "violet" },
  hoc_tap: { icon: GraduationCap, tone: "blue" },
  bao_hiem: { icon: ShieldCheck, tone: "teal" },
  tra_no: { icon: CreditCard, tone: "amber" },
  cho_di: { icon: Gift, tone: "pink" },
  chuyen_nguoi_khac: { icon: Send, tone: "blue" },
  tien_mat: { icon: Banknote, tone: "amber" },
  phi_ngan_hang: { icon: Landmark, tone: "gray" },
  chua_ro_chi: { icon: CircleHelp, tone: "gray" },
  tiet_kiem: { icon: PiggyBank, tone: "teal" },
  dau_tu: { icon: TrendingUp, tone: "teal" },
  luong: { icon: Wallet, tone: "teal" },
  thu_nhap_phu: { icon: Coins, tone: "teal" },
  hoan_tien: { icon: Undo2, tone: "blue" },
  nhan_tu_nguoi_khac: { icon: HandCoins, tone: "teal" },
  chua_ro_thu: { icon: CircleHelp, tone: "gray" },
  tu_chuyen: { icon: ArrowLeftRight, tone: "violet" },
  cho_vay: { icon: Handshake, tone: "amber" },   // đưa đi rồi sẽ được trả: không phải chi tiêu, tiền trả lại cũng không phải thu nhập
};

const FALLBACK = { icon: CircleHelp, tone: "gray" as Tone };
/** Mục riêng người dùng tự thêm (mã bắt đầu bằng rieng_) */
const CUSTOM = { icon: Tag, tone: "violet" as Tone };

export const lookOf = (code: string) => CATEGORY_LOOK[code] ?? (code.startsWith("rieng_") ? CUSTOM : FALLBACK);

export function CategoryIcon({ code, size = "md" }: { code: string; size?: "md" | "lg" }) {
  const { icon: Icon, tone } = lookOf(code);
  const px = size === "lg" ? 28 : 24;
  const drawn = CATEGORY_ICONS[code];   // bộ icon Alice vẽ; mục người dùng tự thêm vẫn dùng icon lucide
  return (
    <span className={`icon-tile tone-${tone}${size === "lg" ? " lg" : ""}`} aria-hidden="true">
      {drawn
        ? <svg width={px} height={px} viewBox="0 0 24 24" fill="none" dangerouslySetInnerHTML={{ __html: drawn }} />
        : <Icon size={px - 4} strokeWidth={2} />}
    </span>
  );
}

export const SOURCE_TONE: Record<string, Tone> = { VCB: "teal", TCB: "orange", MOMO: "pink", MB: "blue", BIDV: "teal", MANUAL: "amber" };

export const UNKNOWN = new Set(["chua_ro_chi", "chua_ro_thu"]);

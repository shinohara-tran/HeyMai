/** Bỏ dấu, viết hoa — giống vnfin.text.normalize_text phía máy chủ, để tìm kiếm không phân biệt dấu. */
export function normalize(s: string): string {
  return s
    .replace(/đ/g, "d").replace(/Đ/g, "D")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ").trim().toUpperCase();
}

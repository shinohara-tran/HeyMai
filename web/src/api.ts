import type { Analysis, CustomCategory, FileCheck, ManualEntry, Rules } from "./types";

export class ApiError extends Error {}

export interface AnalyzeInput {
  sample: boolean;
  planOnly: boolean;
  files: File[];
  ownerNames: string;
  rules: Rules;
  entries: ManualEntry[];
  customCategories: CustomCategory[];
  decisions: { confirm: string[]; reject: string[] };
}

const TIMEOUT_MS = 60_000;

async function post<T>(url: string, form: FormData): Promise<T> {
  let res: Response;
  const ctl = new AbortController();
  const timer = window.setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    res = await fetch(url, { method: "POST", body: form, signal: ctl.signal });
  } catch {
    throw new ApiError(ctl.signal.aborted
      ? "Máy chủ trả lời quá lâu (hơn 1 phút). Anh thử lại, hoặc bớt số file sao kê một lần nha."
      : "Không kết nối được máy chủ. Anh kiểm tra lại mạng hoặc máy chủ nha.");
  } finally {
    window.clearTimeout(timer);
  }
  if (!res.ok) {
    let detail = `Máy chủ báo lỗi ${res.status}`;
    try {
      const body = await res.json();
      if (typeof body.detail === "string") detail = body.detail;
    } catch {
      /* giữ thông báo mặc định */
    }
    throw new ApiError(detail);
  }
  return res.json();
}

/** Bản demo tĩnh (VITE_DEMO): không có máy chủ, tính trong trình duyệt. Bản thường không kéo theo mã demo. */
const DEMO = import.meta.env.VITE_DEMO === "1";

export async function analyze(input: AnalyzeInput): Promise<Analysis> {
  if (DEMO) return (await import("./demo")).demoAnalyze(input);
  const form = new FormData();
  if (input.sample) form.append("sample", "true");
  if (input.planOnly) form.append("plan_only", "true");
  for (const f of input.files) form.append("files", f, f.name);
  form.append("owner_names", input.ownerNames);
  form.append("user_rules", JSON.stringify(input.rules));
  form.append("manual_entries", JSON.stringify(input.entries));
  form.append("custom_categories", JSON.stringify(input.customCategories));
  form.append("transfer_decisions", JSON.stringify(input.decisions));
  return post<Analysis>("/api/analyze", form);
}

/** Đọc thử từng file: của ngân hàng nào, bao nhiêu giao dịch, từ ngày nào tới ngày nào. */
export async function inspect(files: File[]): Promise<FileCheck[]> {
  if (DEMO) throw new ApiError((await import("./demo")).DEMO_UPLOAD);
  const form = new FormData();
  for (const f of files) form.append("files", f, f.name);
  return post<FileCheck[]>("/api/inspect", form);
}

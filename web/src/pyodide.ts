/* Bản demo tĩnh đọc sao kê ngay trong trình duyệt: chạy đúng mã Python của máy chủ (src/vnfin, src/vnfin_api/core.py)
   bằng Pyodide. File sao kê không rời máy: chỉ tải bộ chạy Python từ CDN về, không gửi gì đi.
   Lần đầu tải khoảng 20–30MB (Python, pandas, scipy, openpyxl), trình duyệt nhớ lại cho các lần sau. */
import { ApiError, type AnalyzeInput } from "./api";
import type { Analysis, FileCheck } from "./types";

const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";
const MAX_FILES = 12, MAX_BYTES = 5 * 1024 * 1024;     // như máy chủ (app.py)

// Mã Python chép nguyên văn lúc build, không có bản thứ hai để lệch nhau.
const SOURCES = import.meta.glob(["../../src/vnfin/**/*.py", "../../src/vnfin/data/*.csv", "../../src/vnfin_api/__init__.py",
  "../../src/vnfin_api/core.py"], { query: "?raw", import: "default" }) as Record<string, () => Promise<string>>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Py = any;
let booting: Promise<Py> | null = null;

function boot(): Promise<Py> {
  booting ??= (async () => {
    const { loadPyodide } = await import(/* @vite-ignore */ `${PYODIDE}pyodide.mjs`);
    const py = await loadPyodide({ indexURL: PYODIDE });
    await py.loadPackage(["pandas", "scipy", "micropip"]);
    await py.pyimport("micropip").install("openpyxl");
    for (const [path, load] of Object.entries(SOURCES)) {
      const to = path.replace(/^.*?\/src\//, "/home/pyodide/src/");
      py.FS.mkdirTree(to.slice(0, to.lastIndexOf("/")));
      py.FS.writeFile(to, await load());
    }
    py.runPython("import sys; sys.path.insert(0, '/home/pyodide/src')");
    return py;
  })().catch((e) => {
    booting = null;                      // mất mạng giữa chừng: lần sau thử tải lại
    console.error(e);
    throw new ApiError("Chưa tải được bộ đọc sao kê (cần mạng ở lần đầu). Kiểm tra mạng rồi thử lại nha.");
  });
  return booting;
}

async function asPy(py: Py, files: File[]) {
  if (files.length > MAX_FILES) throw new ApiError(`Tối đa ${MAX_FILES} file một lần`);
  const big = files.find((f) => f.size > MAX_BYTES);
  if (big) throw new ApiError(`File ${big.name} lớn hơn ${MAX_BYTES / 1024 / 1024} MB`);
  return py.toPy(await Promise.all(files.map(async (f) => [f.name, new Uint8Array(await f.arrayBuffer())])));
}

async function call<T>(run: (core: Py, py: Py) => Promise<string>): Promise<T> {
  const py = await boot();
  let out: string;
  try {
    out = await run(py.pyimport("vnfin_api.core"), py);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    console.error(e);                    // chi tiết chỉ ở console, như máy chủ chỉ in ở terminal
    throw new ApiError("Mai gặp lỗi không lường trước khi đọc file. Thử lại, hoặc chọn file khác nha.");
  }
  const body = JSON.parse(out);
  if (body && !Array.isArray(body) && typeof body.error === "string") throw new ApiError(body.error);
  return body as T;
}

export const pyAnalyze = (input: AnalyzeInput) => call<Analysis>(async (core, py) => core.analyze_json(await asPy(py, input.files), py.toPy({
  owner_names: input.ownerNames,
  user_rules: JSON.stringify(input.rules),
  manual_entries: JSON.stringify(input.entries),
  custom_categories: JSON.stringify(input.customCategories),
  transfer_decisions: JSON.stringify(input.decisions),
})));

export const pyInspect = (files: File[]) => call<FileCheck[]>(async (core, py) => core.inspect_json(await asPy(py, files)));

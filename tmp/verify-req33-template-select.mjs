// REQ-33 静态探针：建项 UI 写作模板选择入口。零依赖、不需要 dev server。
//
// 运行：node tmp/verify-req33-template-select.mjs
// 纪律：先红后绿 —— 改 src 前应有多条 FAIL（缺文件 / 缺控件），改完应 10/10 PASS。
// 守门项 ↔ PRD：K1~K5 功能面（§6 AC-1~AC-6）、K6/K9 约束面（§0.3 C1/C2/C7）、
//               K7 id 前缀（C4）、K8 零改动面（D2 / AC-9 / AC-10）、K10 落点（AC-1）。
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const CONTROL = "src/components/ui/writing-template-select.tsx";
const UPLOAD = "src/components/upload/interview-upload-form.tsx";
const FLOW = "src/components/new-project/new-project-flow.tsx";
const STORE = "src/store/project-workspace.ts";

const read = (p) => (existsSync(p) ? readFileSync(p, "utf8") : "");
const count = (t, n) => (n ? t.split(n).length - 1 : 0);
const git = (args) => {
  try {
    return execSync(`git ${args}`, { encoding: "utf8" }).trim();
  } catch (error) {
    return `ERR:${error.message}`;
  }
};

const control = read(CONTROL);
const upload = read(UPLOAD);
const flow = read(FLOW);
const store = read(STORE);

const results = [];
const check = (name, pass, detail = "") => {
  results.push({ name, pass });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
};

// K1 新控件：选项必须由 WRITING_TEMPLATE_KEYS 派生，缺省项必须存在（C2）
check(
  "K1 控件存在，选项由 WRITING_TEMPLATE_KEYS.map 派生且含缺省项",
  control.includes("WRITING_TEMPLATE_KEYS.map(") &&
    control.includes("OUTLINE_WRITING_TEMPLATES[key]") &&
    // 2026-11-20 追加批：缺省文案「不套模板（自由输出）」→「系统自动匹配（推荐）」（总管裁定）。
    control.includes('NO_WRITING_TEMPLATE_LABEL = "系统自动匹配（推荐）"') &&
    control.includes('<option value="">'),
  `file=${existsSync(CONTROL)}`,
);

// K2 两入口各渲染一次（D3 / AC-1 / AC-2）
// 注意：不能用裸子串 "<WritingTemplateSelect" —— state 声明的泛型
// `useState<WritingTemplateSelection>("")` 以同一前缀开头，会被多算一次。
// 故要求标签名后紧跟空白或 ">"（JSX 标签），把泛型写法排除。
const JSX_TAG = /<WritingTemplateSelect[\s>]/g;
const countJsx = (t) => (t.match(JSX_TAG) ?? []).length;
check(
  "K2 上传 / AI 两入口各渲染一次 <WritingTemplateSelect",
  countJsx(upload) === 1 && countJsx(flow) === 1,
  `upload=${countJsx(upload)} flow=${countJsx(flow)}`,
);

// K3 两处 state 初值均为空串，且不从存储读回（C7）
const stateRe = /useState<WritingTemplateSelection>\(""\)/;
check(
  "K3 两处 state 初值均为空串",
  stateRe.test(upload) && stateRe.test(flow),
  `upload=${stateRe.test(upload)} flow=${stateRe.test(flow)}`,
);

// K4 两处 payload 都用条件展开：缺省不发键、绝不发空串（C1 / AC-4）
const spread = "...(writingTemplateKey ? { writingTemplateKey } : {})";
check(
  "K4 上传 payload 与 AI body 均用条件展开",
  count(upload, spread) === 1 && count(flow, spread) === 1,
  `upload=${count(upload, spread)} flow=${count(flow, spread)}`,
);

// K5 store 必须有值才写 FormData（C1）
check(
  "K5 store 用 if (payload.writingTemplateKey) 守卫后 set",
  store.includes("if (payload.writingTemplateKey) {") &&
    store.includes('formData.set("writingTemplateKey", payload.writingTemplateKey);'),
  "guard literal missing",
);

// K6 控件内不得手写 6 键 / 6 中文名（C2 单一真值源）
const KEYS = [
  "tibet_aid",
  "local_chronicle",
  "enterprise_history",
  "biography",
  "family_memoir",
  "general",
];
const NAMES = [
  "援藏故事类",
  "地方史志类",
  "企业发展史类",
  "人物传记类",
  "家族回忆录类",
  "通用访谈类",
];
const handKeys = KEYS.filter((key) => count(control, `"${key}"`) > 0);
const handNames = NAMES.filter((name) => count(control, name) > 0);
check(
  "K6 控件内无手写键名 / 中文名",
  handKeys.length === 0 && handNames.length === 0,
  `keys=${handKeys.join(",") || "-"} names=${handNames.join(",") || "-"}`,
);

// K7 id 不得以 outline- 开头（cdp-ui24-fixes.mjs:193-208 会全量填充；C4）
check(
  "K7 两处 id 逐字且非 outline- 前缀",
  upload.includes('id="writingTemplateKey"') &&
    flow.includes('id="writing-template-key"') &&
    !/id="outline-[^"]*"/.test(control),
  "id literal missing",
);

// K8 服务端 / 常量层改动面（D2 / AC-9 / AC-10）
// 2026-12-02 REQ-39 修订：由「全量零改动」改为「排除 REQ-39 白名单后的零改动」。
// 白名单为**逐文件精确路径**：不得出现通配符 / 目录前缀 / startsWith 之类模糊匹配，
// 否则本守门项形同虚设。7 条一次写全（含 REQ-39 后续步骤才动的 4 条），后续不再改本文件。
// 2026-12-03 REQ-37 修订：+1 条（src/lib/scenario-derivation.ts，新增反向映射模块）⇒ 8 条；口径修订、非回归。
const REQ39_ALLOWED = [
  "src/app/api/outline/chat/route.ts",
  "src/app/api/outline/generate/route.ts",
  "src/lib/outline-session.ts",
  "src/lib/providers/llm/ark-llm-provider.ts",
  "src/lib/providers/llm/mock-llm-provider.ts",
  "src/lib/providers/llm/types.ts",
  "src/lib/types/outline.ts",
  "src/lib/scenario-derivation.ts",
];
// 注意：这里**不能复用本文件上面的 git()** —— 它会对整段输出 .trim()，把首行
// " M src/..." 的前导空格吃掉，随后 slice(3) 会把路径首字符一起咬掉
// （实测 "src/..." → "rc/..."，白名单永不命中 ⇒ 恒红）。故直接取原始输出、不 trim。
const porcelain = (() => {
  try {
    return execSync(
      "git status --porcelain --untracked-files=all -- src/app/api src/lib",
      { encoding: "utf8" },
    );
  } catch (error) {
    return `ERR:${error.message}`;
  }
})();
const changed = porcelain.startsWith("ERR:")
  ? [porcelain]
  : porcelain
      .split(/\r?\n/)
      .filter((line) => line.length > 0)
      .map((line) => line.slice(3).trim().replace(/^"|"$/g, ""));
const unexpected = changed.filter((path) => !REQ39_ALLOWED.includes(path));
check(
  "K8 src/app/api 与 src/lib 仅 REQ-39 白名单文件有改动",
  unexpected.length === 0 &&
    REQ39_ALLOWED.length === 8 &&
    REQ39_ALLOWED.every((path) => !path.includes("*")),
  `changed=${JSON.stringify(changed)} unexpected=${JSON.stringify(unexpected)}`,
);

// K9 控件必须无状态、无副作用（C7）
check(
  "K9 控件不含 use client / useState / useEffect / sessionStorage",
  !/use client|useState|useEffect|sessionStorage/.test(control),
  "state or side-effect literal found",
);

// K10 上传入口落点：step===3 区块内、语言字段之后、音频卡之前（AC-1）
const step3Idx = upload.indexOf("{step === 3 ? (");
const widgetIdx = upload.search(JSX_TAG);
const audioCardIdx = upload.indexOf("surface-card", widgetIdx);
check(
  "K10 上传入口控件在 step===3 区块内且位于音频卡之前",
  step3Idx !== -1 && widgetIdx > step3Idx && audioCardIdx > widgetIdx,
  `step3=${step3Idx} widget=${widgetIdx} audioCard=${audioCardIdx}`,
);

const failed = results.filter((result) => !result.pass);
console.log(`\nREQ-33 静态探针：${results.length - failed.length}/${results.length} 通过`);
if (failed.length) {
  console.log("failed: " + failed.map((item) => item.name).join(" | "));
}
process.exitCode = failed.length ? 1 : 0;

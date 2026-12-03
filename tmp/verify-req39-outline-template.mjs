// REQ-39 §5.1 静态臂：提纲侧写作模板打通（契约层 + 后续 prompt / 前端）
// 运行：node tmp/verify-req39-outline-template.mjs
// 纪律：先红后绿 —— 第 1 步改前 S1a/S1b/S1c/S2a 应红（4 条），改后全绿。
// 断言编号沿用 PRD §5.1 的 S1~S8；本文件随批次增长 —— 第 1 步落 S1/S2/S5，
// 第 2 步落 S3/S4，第 3 步落 S6/S7/S8（编号与 PRD 一致，不重排）。
// 零依赖、不需要 dev server、不需要真模型。
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const GEN = "src/app/api/outline/generate/route.ts";
const CHAT = "src/app/api/outline/chat/route.ts";
const TYPES = "src/lib/providers/llm/types.ts";

const read = (p) => (existsSync(p) ? readFileSync(p, "utf8") : "");
const count = (t, n) => (n ? t.split(n).length - 1 : 0);
// 前端文件是 CRLF、服务端文件是 LF：断言里要判「跨行相邻」的片段一律走 readN，
// 否则 PowerShell / 编辑器换行差异会让 indexOf 静默失配（第 2 步已踩过一次）。
const readN = (p) => read(p).replace(/\r\n/g, "\n");
const git = (args) => {
  try {
    return execSync(`git ${args}`, { encoding: "utf8" }).trim();
  } catch (error) {
    return `ERR:${error.message}`;
  }
};

const gen = read(GEN);
const chat = read(CHAT);
const types = read(TYPES);

const results = [];
const check = (name, pass, detail = "") => {
  results.push({ name, pass });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
};

const SPREAD = "...(writingTemplateKey ? { writingTemplateKey } : {})";
const IMPORT = 'import { isWritingTemplateKey } from "@/lib/writing-rules";';
const NARROW = "isWritingTemplateKey(payload.writingTemplateKey)";

// S1a 两个 route 各引一次 isWritingTemplateKey（AC-3/4/5）
check(
  "S1a 两 route 各含 isWritingTemplateKey import 恰 1 次",
  count(gen, IMPORT) === 1 && count(chat, IMPORT) === 1,
  `gen=${count(gen, IMPORT)} chat=${count(chat, IMPORT)}`,
);

// S1b 归一化只有唯一入口，无第二套判断（AC-4）
check(
  "S1b 两 route 各含 payload 收窄判断 1 次且全文件 isWritingTemplateKey( 恰 1 次",
  count(gen, NARROW) === 1 &&
    count(chat, NARROW) === 1 &&
    count(gen, "isWritingTemplateKey(") === 1 &&
    count(chat, "isWritingTemplateKey(") === 1,
  `gen=${count(gen, "isWritingTemplateKey(")} chat=${count(chat, "isWritingTemplateKey(")}`,
);

// S1c 条件展开透传，绝不落显式空键 / undefined（AC-3 / AC-5）
const BAD_TRANSMITS = [
  "writingTemplateKey: undefined",
  'writingTemplateKey: ""',
  "writingTemplateKey: writingTemplateKey",
];
const badGen = BAD_TRANSMITS.reduce((n, s) => n + count(gen, s), 0);
const badChat = BAD_TRANSMITS.reduce((n, s) => n + count(chat, s), 0);
check(
  "S1c 两 route 各含条件展开 1 次且无显式空键 / undefined",
  count(gen, SPREAD) === 1 && count(chat, SPREAD) === 1 && badGen === 0 && badChat === 0,
  `spread gen=${count(gen, SPREAD)} chat=${count(chat, SPREAD)} bad gen=${badGen} chat=${badChat}`,
);

// S1d 不新增 400 分支（AC-5）
check(
  "S1d generate status:400 = 3、chat status:400 = 5",
  count(gen, "status: 400") === 3 && count(chat, "status: 400") === 5,
  `gen=${count(gen, "status: 400")} chat=${count(chat, "status: 400")}`,
);

// S2a input 类型加可选键（AC-6 前置）
const WTK_LINE = "writingTemplateKey?: WritingTemplateKey;";
check(
  "S2a types.ts 含 writingTemplateKey?: WritingTemplateKey; 恰 1 次",
  count(types, WTK_LINE) === 1,
  `count=${count(types, WTK_LINE)}`,
);

// S2b 接口签名逐字未改，且新键（若已加）落在 LlmOutlineChatInput 体内（AC-6 前置）
// 键是否存在由 S2a 判定；本项在改前保持绿，只守「接口没被顺手改坏」。
const blockStart = types.indexOf("export type LlmOutlineChatInput = {");
const blockEnd = blockStart === -1 ? -1 : types.indexOf("};", blockStart);
const wtkIdx = types.indexOf(WTK_LINE);
const wtkInside =
  wtkIdx === -1 || (blockStart !== -1 && blockEnd !== -1 && wtkIdx > blockStart && wtkIdx < blockEnd);
check(
  "S2b types.ts 接口未改且新键在 LlmOutlineChatInput 体内",
  count(types, 'from "@/lib/types/project"') === 1 &&
    types.includes("input: LlmOutlineChatInput,") &&
    types.includes("): Promise<OutlineChatResult>;") &&
    wtkInside,
  `projectImport=${count(types, 'from "@/lib/types/project"')} block=${blockStart}..${blockEnd} wtk=${wtkIdx}`,
);

// S5 守门面 0 hunk（AC-11）
const dirty = [
  "src/lib/writing-rules.ts",
  "src/lib/server/process-project.ts",
  "src/app/api/projects",
  "src/lib/server/project-store.ts",
  "src/components/upload",
  "src/lib/server/project-export.ts",
].filter((p) => git(`diff --stat -- ${p}`) !== "");
check(
  "S5 6 个守门面 0 改动",
  dirty.length === 0,
  `dirty=${JSON.stringify(dirty)}`,
);

const ARK = "src/lib/providers/llm/ark-llm-provider.ts";
const MOCK = "src/lib/providers/llm/mock-llm-provider.ts";
const ark = read(ARK);

// S3 规则 12 就位 + 规则 4/7/8/11 语义锚点逐字未改（AC-6 / 裁决 ④）
const RULE_ANCHORS = [
  "4. outlineMarkdown must consist of exactly four parts",
  "7. Never use any Markdown structural marker other than the single `#` title line",
  "8. Do not group the questions under section headings.",
  "11. When the conversation history asks for an adjustment",
];
check(
  "S3 ark 含规则 12（8 to 12）且规则 4/7/8/11 锚点逐字未改",
  count(ark, "12. A writing template is supplied below.") === 1 &&
    count(ark, "8 to 12") === 1 &&
    count(ark, "Writing template (coverage dimensions only") === 1 &&
    RULE_ANCHORS.every((anchor) => count(ark, anchor) === 1),
  `rule12=${count(ark, "12. A writing template is supplied below.")} anchors=${RULE_ANCHORS.filter((a) => count(ark, a) === 1).length}/4`,
);

// S4 章标题的唯一真值源仍是 writing-rules.ts：ark / mock / 两 route 0 处硬编码（AC-6）
const chapterLiterals = [
  ...read("src/lib/writing-rules.ts").matchAll(/"([一二三四五六七八九十]、[^"]+)"/g),
].map((match) => match[1]);
const leaked = [GEN, CHAT, ARK, MOCK].filter((file) =>
  chapterLiterals.some((chapter) => read(file).includes(chapter)),
);
check(
  "S4 ark / mock / 两 route 0 处硬编码章标题",
  chapterLiterals.length >= 23 && leaked.length === 0,
  `章标题=${chapterLiterals.length} leaked=${JSON.stringify(leaked)}`,
);

const WS = "src/components/outline/outline-plan-workspace.tsx";
const SESSION = "src/lib/outline-session.ts";
const OUTLINE_TYPES = "src/lib/types/outline.ts";
const FLOW = "src/components/new-project/new-project-flow.tsx";

const wsN = readN(WS);
const sessionN = readN(SESSION);
const flowN = readN(FLOW);
const outlineTypes = readN(OUTLINE_TYPES);

// S6 三处请求体都条件展开，且不出现显式键 / 显式空键（AC-3 前端侧）
const wsSpread = count(wsN, "...(writingTemplateKey ? { writingTemplateKey } : {})");
check(
  "S6 工作台 3 处请求体条件展开（generate / chat / ai-interview）且无显式键",
  wsSpread === 3 &&
    !wsN.includes("writingTemplateKey: writingTemplateKey") &&
    !wsN.includes('writingTemplateKey: "",') &&
    wsN.includes('fetch("/api/outline/generate"') &&
    wsN.includes('fetch("/api/outline/chat"') &&
    wsN.includes('fetch("/api/projects/ai-interview"'),
  `spread=${wsSpread}`,
);

// S7 AC-8 提示条：条件唯一、文案唯一、复用既有 confirm、不自动重排
check(
  "S7 AC-8 提示条＋重新生成按钮就位，且未新增第二处 confirm",
  wsN.includes("appliedTemplateKey !== writingTemplateKey") &&
    count(wsN, "按当前模板重新生成") === 1 &&
    count(wsN, "setAppliedTemplateKey(writingTemplateKey)") === 3 &&
    count(wsN, "window.confirm(") === 1 &&
    count(wsN, "void handleGenerate()") === 2,
  `confirm=${count(wsN, "window.confirm(")} gen=${count(wsN, "void handleGenerate()")} applied=${count(wsN, "setAppliedTemplateKey(writingTemplateKey)")}`,
);

// S8 AC-9 / AC-10 持久化：类型 + 签名 + 守卫 + 三写点 + 建项下传
check(
  "S8 持久化与建项：types 键、save 第 3 参、normalize 守卫、flow 两读点＋保留＋下传",
  outlineTypes.includes("writingTemplateKey?: WritingTemplateKey;") &&
    sessionN.includes("writingTemplateKey?: unknown,") &&
    count(sessionN, "isWritingTemplateKey(") === 2 &&
    count(flowN, 'setWritingTemplateKey(draft?.writingTemplateKey ?? "")') === 2 &&
    count(flowN, "existing?.writingTemplateKey,") === 1 &&
    count(flowN, "writingTemplateKey={writingTemplateKey}") === 1 &&
    count(wsN, "      writingTemplateKey,\n    );") === 1,
  `flowRestore=${count(flowN, 'setWritingTemplateKey(draft?.writingTemplateKey ?? "")')} prop=${count(flowN, "writingTemplateKey={writingTemplateKey}")} confirmArg=${count(wsN, "      writingTemplateKey,\n    );")}`,
);

const failed = results.filter((result) => !result.pass);
console.log(`\nREQ-39 静态探针：${results.length - failed.length}/${results.length} 通过`);
if (failed.length) {
  console.log("failed: " + failed.map((item) => item.name).join(" | "));
}
process.exitCode = failed.length ? 1 : 0;

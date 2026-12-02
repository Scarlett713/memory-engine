# REQ-39 任务单 · 提纲按写作模板章节生成（**第 2 步 / 共 4 步 · prompt 层 ＋ mock 成组**）

- 依据：`docs/PRD_REQ-39_提纲按写作模板章节生成.md` §3.3 / §5.1-B / §5.4；`docs/tasks/REQ-39-task.md`（第 1 步契约层，已交付）。
- 本步规模（**实测**，Cline 已按本单逐字落码验证后还原）：**2 文件 / 6 处改动** —— `ark-llm-provider.ts` `+25 −0`、`mock-llm-provider.ts` `+37 −1`，合计 `2 files changed, 62 insertions(+), 1 deletion(-)`。
- 前置：第 1 步（3 文件 `+25 −0`）**已提交**。本步探针直连 provider、不依赖 route，但**提交顺序必须 1 → 2**。

---

## 0. 总管裁决台账（2026-12-02 · 本步落地依据）

| # | 裁决 | 落地口径 |
| --- | --- | --- |
| ① | **规则 12 题量区间 = 8–12 题，硬编码进 prompt 规则**（P-39-5 原裁决「8–12」，口头的「5–8」作废） | 规则 12 条文内含 `8 to 12` 字面；探针 `count(ark, "8 to 12") === 1` 锁死 |
| ② | **维度信息注入在 `"Current profile:"` 之前** | 规则 12 追加在 Rules 区尾部（规则 11 之后），模板块紧跟其后、`"Current profile:"` 之前 |
| ③ | **运行时探针 `tmp/verify-req39-prompt.ts`**：改前快照对照 ＋ mock 臂 ＋ 6 模板各 1 条维度断言 | §3 全文给出，**17 条**断言；改前预期 6 绿 / 11 红 |
| ④ | **禁改**：ark 现有规则 1–11 一字不动，只追加规则 12 ＋ 维度注入块 | 规则 4/7/8/11 四条锚点由静态臂 S3 子串锁定；A5 逐字比对 |
| ⑤ | **AC 归属**：本步可验 AC-1 / AC-2 / AC-6 / AC-7 | AC-1 / AC-2 / AC-7 为「mock 侧可验、真模型侧留第 4 步」；**AC-8（切换模板提示条）是 UI，本步不可验**，见 §7 |

> **两项范围收敛（必须知悉）**
>
> 1. **mock 成组并入本步**（原 PRD S4）。理由：总管要求的「`LLM_PROVIDER=mock` 下维度信息正确注入」只有在 mock 消费该键后才存在可断言的输出；否则 mock 臂无物可断。PRD D8 本来就要求 mock 同批。
> 2. 因此**总步数由 5 收敛为 4**：①契约层（已交付）→ ②prompt ＋ mock（本单）→ ③会话与前端（原第 5 步）→ ④探针补全与全量回归（原第 6 步）。`REQ-39-task.md` §7 的映射表以本单为准。

### 0.1 偏差裁决（总管批复 2026-12-02 · 4 条**全部认可**）

| # | 我报的偏差 | 总管裁决 | 由此固化的口径 |
| --- | --- | --- | --- |
| ⑥ | mock 成组并入本步 ⇒ 总步数 5 → 4 | ✅ 认可（「mock 与 prompt 层强耦合，分开反而制造断层；步数变化不影响 AC 覆盖」） | 本单即为第 2 步终稿，**不再拆回 5 步**；`REQ-39-task.md` §7 映射表不追改，以本单 §8 的四步为准 |
| ⑦ | AC-8（切换模板提示条）本步不可验，归第 3 步 | ✅ 认可（「AC-8 依赖 `outline-plan-workspace.tsx`，逻辑上属于前端步」） | §7 的 AC-8 行保持「本步不可验」；本步只交付其**前提**（A4 / A7：键变 ⇒ 维度整体变） |
| ⑧ | `general` 3 章 ⇒ 规则 12 增「<4 章时每章 3 题」，出 9 题（PRD §5.1 示例写 6） | ✅ 认可，**但加一条约束**：AC-2 断言区间维持 `≥6 且 ≤12`，**不收窄** | **AC-2 判据 = PRD §5.4 原文**（`题数 ≥6 且 ≤12；每章 ≥2 题`）；「每章 3 题」只是 `general` 的**覆盖下限**，不是新上限；`9 ∈ [6,12]` 成立。B3 只断 mock 侧计数，**不得**被解读成把区间改成「=9」 |
| ⑨ | 两处旧错（chat 探针加载器、phase3 基线 41/42） | ✅ 认可（「都是存量问题，任务单同步修正是对的」） | §4.1 命令与基线已同步；phase3 R2 存量红**不在本步修**，判据是「不回退」而非「exit 0」 |

> **⑫（第 3 步裁决，总管 2026-12-02 追认）**：`outline-plan-workspace.tsx` 的 `handleEnterAiInterview` 也 POST `/api/projects/ai-interview`，本步的 PRD §3.4 未点名 ⇒ 第 3 步补第三处条件展开；**该分支当前不可达**（唯一挂载恒 `embedded`），AC-10 的活路径是 `new-project-flow.tsx:193`（REQ-33 起已带键）。细节见 `REQ-39-task-step3.md` §0 ⑫ 与 §2.3 T3c 注，**与第 2 步的 prompt / mock 面无关**。

---

## 1. 本步范围：**条件注入**，无键时 prompt / 提纲逐字不变

### 1.1 一句话目标

用户选了写作模板 ⇒ 模型收到的 prompt 里多出「规则 12 ＋ 模板章节清单」，提纲按章成组出题；**用户没选 ⇒ prompt 与改动前逐字相同**（含 `cdp-req13-outline` 全部存量路径）。

### 1.2 6 处改动清单（逐条可勾）

| # | 文件 | 位置（改前水位） | 内容 | 行数 |
| --- | --- | --- | --- | --- |
| A1 | `ark-llm-provider.ts` | `:1` 之后 | 追加 `import { resolveWritingTemplate } from "@/lib/writing-rules";` | +1 |
| A2 | 同上 | `:409` `.join("\n");` 之后、`:411` `const prompt = [` 之前 | 条件解析 `writingTemplate`（`null` 表示未选） | +10 |
| A3 | 同上 | `:453` 规则 11 之后、`:454` `"Current profile:"` 之前 | 条件展开规则 12 | +5 |
| A4 | 同上 | 紧接 A3 | 条件展开模板块（标题行 ＋ `JSON.stringify({ name, chapters })`） | +9 |
| M1 | `mock-llm-provider.ts` | `:107` `MOCK_CHAPTER_INDEX_PATTERN` 之后、`:109` `findLastUserMessage` 之前 | 新增 `buildTemplateQuestions(chapters)` | +22 |
| M2 | 同上 | `:52` `const questions = [` ~ `:62` `];` | 旧 9 条改名 `baseQuestions`，按是否有键二选一 | +15 −1 |

合计 **2 文件**：ark `+25 −0`（**deletions 必须为 0**）、mock `+37 −1`（**deletions 必须恰为 1**，即 `const questions = [` → `const baseQuestions = [`）。

### 1.3 禁改清单（违反即返工）

- **ark 规则 1–11 原文**、JSON 形状示例（`assistantMessage` / `profile` / `outlineMarkdown` 那一段）、`Current profile:` → `Planning context` → `Current outline draft` → `Conversation history` **四段顺序**。
- `buildOutlineFallback`、`normalizeOutlineProfile` 调用、`degraded` 分支、`extractJsonObject` 容错。
- mock 的 `MOCK_CHAPTER_DRAFTS`（REQ-25 导出用）、`refineTranscript`、`MOCK_CHAT_FAIL_TOKEN`、`buildPlanningQuestions`、`getMissingPrompt`。
- `writing-rules.ts`、两个 route、`types.ts`、`outline-session.ts`、前端（0 hunk）。
- 不新增依赖、不改 `package.json` / `tsconfig.json`。

### 1.4 三条语义红线

1. **无键 ⇒ 零字节漂移**：条件展开只允许 `...(writingTemplate ? [...] : [])` 这种形态，**不得**用 `writingTemplateKey ? ... : ""` 之类会在数组里留空串的写法（空行会进 prompt）。
2. **不派生、不兜底**：`writingTemplate` 只能来自 `input.writingTemplateKey`；**不得**在 provider 里按 `collectionScenario` 自己 `resolveWritingTemplate({ scenario })` 兜底 —— 那会让「未选模板」的存量路径也变（直接打红 `cdp-req13-outline`）。
3. **不打印章标题**：规则 12 明确禁止模型输出章标题 / `一、` 序号 / 任何小标题；模板数据只作「覆盖维度」提示。mock 侧同口径（章标题只在 `MOCK_CHAPTER_DRAFTS` 里、不进提纲）。


---

## 2. 改动步骤（逐字块可直接落码；每改一处立刻 `git diff -U3 -- <file>` 自查）

### 2.1 定位命令（读前必跑）

```powershell
git status --short
Select-String -LiteralPath 'src/lib/providers/llm/ark-llm-provider.ts' -Pattern '11\. When the conversation|"Current profile:"|const prompt = \['
Select-String -LiteralPath 'src/lib/providers/llm/mock-llm-provider.ts' -Pattern 'const questions = \[|MOCK_CHAPTER_INDEX_PATTERN|function findLastUserMessage'
```

期望锚点：ark `:409` `.join("\n");`、`:411` `const prompt = [`、`:453` 规则 11、`:454` `"Current profile:"`；mock `:52` `const questions = [`、`:62` `];`、`:107` 常量、`:109` `findLastUserMessage`。**行号差 ≥ 5 行 ⇒ 停手回报**（说明工作区不在预期水位）。

### 2.2 A1：import（1 行，插在 `:1` 之后）

```ts
import { resolveWritingTemplate } from "@/lib/writing-rules";
```

> 放 `:1` 之后即可（该文件 import 块无空行、本仓库未启用 `import/order` 规则）。**不要**重排既有 import。

### 2.3 A2：条件解析模板（插在 `:409` 之后，保留 `:410` 现有空行与 `:411` `const prompt = [`）

```ts

  // REQ-39：只有显式模板键才解析模板；未选模板时 prompt 与改动前逐字一致（回归安全）。
  const writingTemplate = input.writingTemplateKey
    ? resolveWritingTemplate({
        scenario: profile.collectionScenario,
        projectName: profile.projectName,
        researchFocus: profile.researchFocus,
        templateKey: input.writingTemplateKey,
      })
    : null;
```

> `projectName` / `researchFocus` 传进去与 `resolveWritingTemplate` 既有签名语义一致；显式键分支优先，二者不参与决策。**类型不做 `as` 断言**：`input.writingTemplateKey` 此时已是 `WritingTemplateKey`。

### 2.4 A3：规则 12（插在 `:453` 规则 11 之后、`:454` `"Current profile:"` 之前）

```ts
      ...(writingTemplate
        ? [
            "12. A writing template is supplied below. Its chapter list defines the coverage dimensions of this interview: allocate the numbered questions to those dimensions in the given chapter order, at least two questions per chapter (three per chapter when the template has fewer than four chapters), and keep the whole list within 8 to 12 questions. Consecutive questions must belong to the same chapter before moving on to the next one. Never print the chapter titles, their 「一、」 numbering, or any section heading in the outline; if the conversation asks for chapter titles or sections, keep the four-part document and explain the refusal in assistantMessage instead. Rules 4 to 11 stay in force unchanged, and the outline must remain the four-part document described in rule 4.",
          ]
        : []),
```

**逐字要求**（探针按这几点判）：

- 含 `8 to 12`（裁决 ①，**不得**写成 `8-12` / `8~12` / `five to eight`）；
- 含 `at least two questions per chapter` 与 `three per chapter when the template has fewer than four chapters` —— 后者专给 `general`（3 章）用：`3 章 × 3 = 9`，落在 8–12 内，否则规则与 AC-2 自相矛盾；
- 含 `Never print the chapter titles`（AC-6 / AC-14）；
- 含 `if the conversation asks for chapter titles or sections` ＋ `assistantMessage`（AC-7「模型拒绝」才有据可判）；
- 含 `Rules 4 to 11 stay in force unchanged`（裁决 ④：规则 1–11 不动，只用 12 号做增量）；
- **整条是单个字符串字面量、单行**，不要 `+` 拼接、不要换行（静态臂按整条首句子串匹配）。

### 2.5 A4：模板块（紧接 A3，仍在 `"Current profile:"` 之前）

```ts
      ...(writingTemplate
        ? [
            "Writing template (coverage dimensions only — never print these titles in the outline):",
            JSON.stringify({
              name: writingTemplate.name,
              chapters: writingTemplate.chapters,
            }),
          ]
        : []),
```


### 2.6 M1：mock 新增 `buildTemplateQuestions`（插在 `:107` `MOCK_CHAPTER_INDEX_PATTERN` 之后、`:109` `findLastUserMessage` 之前）

```ts
// REQ-39：有显式模板键时按章成组出题 —— 每章 2 题；<4 章的模板每章 3 题，
// 与 prompt 规则 12 同一口径（family_memoir 5×2=10 / general 3×3=9，均在 8~12 内）。
// 章标题只用来取维度措辞，绝不作为标题行出现在提纲里（规则 12 / AC-14）。
function buildTemplateQuestions(chapters: readonly string[]): string[] {
  const perChapter = chapters.length < 4 ? 3 : 2;
  const questions: string[] = [];

  for (const chapter of chapters) {
    const topic = chapter.replace(MOCK_CHAPTER_INDEX_PATTERN, "");
    questions.push(
      `请围绕“${topic}”这部分，讲讲您亲身经历的起因、经过与当时的处境。`,
      `在“${topic}”这方面，哪些细节、场景或人物让您印象最深？`,
    );

    if (perChapter === 3) {
      questions.push(`关于“${topic}”，您觉得还有哪些值得记录或澄清的内容？`);
    }
  }

  return questions;
}
```

> 位置必须在 `MOCK_CHAPTER_INDEX_PATTERN` 之后（引用不跨 TDZ）；`buildOutlineMarkdown` 在 `:45` 调用它没问题（函数声明提升，且调用发生在模块初始化之后）。
> 章标题去掉「一、」后作为「维度措辞」嵌进问题里 —— 这是**刻意**的：mock 是演示桩，问题里带维度措辞才能肉眼判 AC-1「相邻 2 题同属一章」；真模型由规则 12 约束、不得打印章标题。

### 2.7 M2：`buildOutlineMarkdown` 接线（`:53`~`:62` 逐字不动，只改名 `:52` 并追加一段）

第一步：把 `:52` 的 `const questions = [` 改为 `const baseQuestions = [`（**仅此 1 处删除**）。

第二步：在 `:62` `];` 之后插入：

```ts

  // REQ-39：有显式模板键 ⇒ 按模板章节维度成组出题；无键 ⇒ 走 baseQuestions，
  // 逐字与改动前一致（REQ-13 的 18 项守门不破）。
  const questions = input.writingTemplateKey
    ? [
        ...buildTemplateQuestions(
          resolveWritingTemplate({
            scenario: profile.collectionScenario,
            templateKey: input.writingTemplateKey,
          }).chapters,
        ),
        ...buildPlanningQuestions(input.planningContext),
      ]
    : baseQuestions;
```

> 有键时**保留** `buildPlanningQuestions`（规则 10 / REQ-13「事件必须各有专属问题」在 mock 上仍成立）；因此带键且带 `planningContext` 时题数会 >12 —— mock 侧「覆盖优先」，探针不在该组合上断题数（A/B 臂都用空 `planningContext`）。
> `resolveWritingTemplate` 已在 `:17` import，**不需要**再加。

### 2.8 静态臂补 S3 / S4（追加到 `tmp/verify-req39-outline-template.mjs` 汇总行之前）

```js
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
```

> 改前：S3 / S4 双红（静态臂 7 条中 2 红）；改后 **9/9**。S6/S7/S8 留第 3 步（前端）。


---

## 3. 运行时探针 `tmp/verify-req39-prompt.ts`（**先建探针 → 跑改前基线 → 再改码**）

### 3.1 设计要点

- **零外部调用**：ark 臂 stub `globalThis.fetch`，只截获 `messages[0].content`，回一份固定 JSON（不触发 `extractJsonObject` 的降级分支）。
- **改前快照**：`--snapshot` 一次写两个基线文件 —— `tmp/_req39-baseline-prompt.txt`（无键 ark prompt 全文）＋ `tmp/_req39-baseline-mock.json`（无键 mock 输出）。**快照必须改前生成**：脚本自检 `git status --porcelain -- src/lib/providers/llm` 非空即拒跑（exit 2）。
- **mock 臂走 `getLlmProvider()`**（`process.env.LLM_PROVIDER = "mock"`），与真实 `LLM_PROVIDER=mock` 同一入口。
- 该文件被 `.gitignore:54` 覆盖 ⇒ **不入库**；`tsconfig.json` 的 `exclude` 含 `tmp` ⇒ 不参与 `tsc`。

### 3.2 全文（逐字落盘）

```ts
// REQ-39 第 2 步运行时臂：ark prompt 的「条件注入」+ mock 的「按章成组」。
// 零外部调用：ark 臂 stub globalThis.fetch，只截获 prompt、回一份固定 JSON。
//
// 跑法 ① 改动前生成基线快照（此时 src/lib/providers/llm 必须 git 干净）：
//   node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify-req39-prompt.ts --snapshot
// 跑法 ② 改动后比对（改前预期 6 绿 / 11 红 → 改后 17/17）：
//   node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify-req39-prompt.ts
//
// 编号对应文档：A* = ark prompt 臂（改动前后快照对照），B* = mock 臂（LLM_PROVIDER=mock）。
import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { getLlmProvider } from "@/lib/providers/llm";
import { ArkLlmProvider } from "@/lib/providers/llm/ark-llm-provider";
import type { LlmOutlineChatInput } from "@/lib/providers/llm/types";
import type { OutlineProjectProfile } from "@/lib/types/outline";
import type { WritingTemplateKey } from "@/lib/types/project";
import {
  OUTLINE_WRITING_TEMPLATES,
  resolveWritingTemplate,
} from "@/lib/writing-rules";

const BASELINE_PROMPT = "tmp/_req39-baseline-prompt.txt";
const BASELINE_MOCK = "tmp/_req39-baseline-mock.json";

process.env.LLM_PROVIDER = "mock";
process.env.LLM_API_KEY = "sk-req39-probe";
process.env.LLM_API_URL = "http://127.0.0.1:9/v1/responses";

const PROFILE: OutlineProjectProfile = {
  projectName: "老城厢搬迁与邻里记忆",
  intervieweeName: "陈秀兰",
  institutionName: "黄浦区档案馆",
  collectionScenario: "urban_memory",
  researchFocus: "搬迁前后邻里网络变化",
  notes: "涉及已故亲属",
};

const CANNED_OUTLINE = {
  assistantMessage: "已按模板整理提纲。",
  readiness: "drafting",
  checkpoints: ["probe"],
  profile: PROFILE,
  outlineMarkdown:
    "# 陈秀兰访谈提纲\n\n请问您愿意从哪里讲起？\n\n1、示例问题？\n\n口述史课题组\n日期待补",
};

const results: Array<{ name: string; pass: boolean }> = [];
function check(name: string, pass: boolean, detail = "") {
  results.push({ name, pass });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
}

// 截获 ark 发出的 prompt：fetch 永不真发，response 用最小对象顶替。
async function capturePrompt(input: LlmOutlineChatInput): Promise<string> {
  const original = globalThis.fetch;
  const captured: string[] = [];

  globalThis.fetch = (async (_url: string, init: { body: string }) => {
    const body = JSON.parse(init.body) as { messages: Array<{ content: string }> };
    captured.push(body.messages[0].content);
    return {
      ok: true,
      json: async () => ({
        choices: [{ message: { content: JSON.stringify(CANNED_OUTLINE) } }],
      }),
    };
  }) as unknown as typeof fetch;

  try {
    await new ArkLlmProvider().generateInterviewOutline(input);
  } finally {
    globalThis.fetch = original;
  }

  return captured[0] ?? "";
}

const BASE_INPUT: LlmOutlineChatInput = {
  messages: [],
  profile: PROFILE,
  currentOutline: "",
};
const numberedRules = (prompt: string) =>
  prompt.split("\n").filter((line) => /^\d+\. /.test(line));
const numberedQuestions = (md: string) =>
  md.split("\n").filter((line) => /^\d+、/.test(line));
const sectionCount = (md: string) => (md.match(/^## /gm) ?? []).length;
const titleCount = (md: string) => (md.match(/^# /gm) ?? []).length;
const stripChapterIndex = (chapter: string) =>
  chapter.replace(/^[一二三四五六七八九十]+、\s*/, "");
```


### 3.3 快照分支与 A 臂（接在 3.2 之后）

```ts
// ── 基线快照（只在改动前跑一次）────────────────────────────────
if (process.argv.includes("--snapshot")) {
  const dirty = execSync("git status --porcelain -- src/lib/providers/llm", {
    encoding: "utf8",
  }).trim();

  if (dirty) {
    console.error("基线快照必须在改动前生成：src/lib/providers/llm 已有未提交改动\n" + dirty);
    process.exit(2);
  }

  const prompt = await capturePrompt(BASE_INPUT);
  const mockOut = await getLlmProvider().generateInterviewOutline(BASE_INPUT);
  writeFileSync(BASELINE_PROMPT, prompt, "utf8");
  writeFileSync(BASELINE_MOCK, JSON.stringify(mockOut, null, 2), "utf8");
  console.log(`已写入基线：${BASELINE_PROMPT}（${prompt.length} 字符） / ${BASELINE_MOCK}`);
  process.exit(0);
}

if (!existsSync(BASELINE_PROMPT) || !existsSync(BASELINE_MOCK)) {
  console.error("缺少基线快照，请先在改动前跑 --snapshot");
  process.exit(2);
}

const baselinePrompt = readFileSync(BASELINE_PROMPT, "utf8");
const baselineMock = readFileSync(BASELINE_MOCK, "utf8");
const baselineRules = numberedRules(baselinePrompt);

// ── A 臂：ark prompt ──────────────────────────────────────────
const plainPrompt = await capturePrompt(BASE_INPUT);
const plainRules = numberedRules(plainPrompt);

check(
  "A1 无键 prompt 与改动前快照逐字相同",
  plainPrompt === baselinePrompt,
  `len=${plainPrompt.length}/${baselinePrompt.length}`,
);
check(
  "A2 无键 prompt 编号规则恰 11 条且 1–11 逐字不变",
  plainRules.length === 11 &&
    JSON.stringify(plainRules) === JSON.stringify(baselineRules),
  `rules=${plainRules.length}/${baselineRules.length}`,
);
check(
  "A3 无键 prompt 不含模板块与规则 12",
  !plainPrompt.includes("Writing template (") && !plainPrompt.includes("\n12. "),
);

for (const [key, template] of Object.entries(OUTLINE_WRITING_TEMPLATES)) {
  const prompt = await capturePrompt({
    ...BASE_INPUT,
    writingTemplateKey: key as WritingTemplateKey,
  });
  const missing = template.chapters.filter((chapter) => !prompt.includes(chapter));
  const duplicated = template.chapters.filter(
    (chapter) => prompt.split(chapter).length - 1 !== 1,
  );
  const rules = numberedRules(prompt);

  check(
    `A4.${key} 模板名 + ${template.chapters.length} 章逐字注入 1 次、规则 12 就位`,
    missing.length === 0 &&
      duplicated.length === 0 &&
      prompt.includes(template.name) &&
      rules.length === 12 &&
      rules[11].includes("8 to 12") &&
      sectionCount(prompt) === 0 &&
      prompt.indexOf("Current profile:") < prompt.indexOf("Planning context"),
    `missing=${missing.length} dup=${duplicated.length} rules=${rules.length}`,
  );
}

const keyPrompt = await capturePrompt({
  ...BASE_INPUT,
  writingTemplateKey: "family_memoir",
});
check(
  "A5 有键时规则 1–11 仍与基线逐字相同（只追加、不改旧）",
  JSON.stringify(numberedRules(keyPrompt).slice(0, 11)) ===
    JSON.stringify(baselineRules),
);
check(
  "A6 有键时模板块恰 1 段",
  keyPrompt.split("Writing template (").length - 1 === 1,
  `count=${keyPrompt.split("Writing template (").length - 1}`,
);

const chatPrompt = await capturePrompt({
  messages: [
    { role: "user", content: "把问题按家族迁徙的顺序重排。" },
    { role: "assistant", content: "好的，我按章节顺序重排。" },
    { role: "user", content: "再加两个关于家风的问题。" },
  ],
  profile: PROFILE,
  currentOutline: "# 陈秀兰访谈提纲\n\n1、示例问题？",
  writingTemplateKey: "family_memoir",
});
check(
  "A7 多轮 chat 带键仍注入全章（AC-7 底层）",
  resolveWritingTemplate({
    scenario: PROFILE.collectionScenario,
    templateKey: "family_memoir",
  }).chapters.every((chapter) => chatPrompt.includes(chapter)),
);
```


### 3.4 B 臂（mock）与汇总（接在 3.3 之后）

```ts
// ── B 臂：mock 按章成组（LLM_PROVIDER=mock）─────────────────────
const mockProvider = getLlmProvider();
const plainMock = await mockProvider.generateInterviewOutline(BASE_INPUT);
check(
  "B1 无键 mock 输出与改动前快照逐字相同",
  JSON.stringify(plainMock, null, 2) === baselineMock,
);

const familyOut = await mockProvider.generateInterviewOutline({
  ...BASE_INPUT,
  writingTemplateKey: "family_memoir",
});
const familyChapters = resolveWritingTemplate({
  scenario: PROFILE.collectionScenario,
  templateKey: "family_memoir",
}).chapters;
const familyQuestions = numberedQuestions(familyOut.outlineMarkdown);
const familyGrouped = familyChapters.every((chapter, index) => {
  const topic = stripChapterIndex(chapter);
  return familyQuestions
    .slice(index * 2, index * 2 + 2)
    .every((question) => question.includes(topic));
});
check(
  "B2 family_memoir ⇒ 10 题、每章 2 题、相邻同章（AC-1 mock 侧）",
  familyQuestions.length === 10 && familyGrouped,
  `题数=${familyQuestions.length} grouped=${familyGrouped}`,
);

const generalOut = await mockProvider.generateInterviewOutline({
  ...BASE_INPUT,
  writingTemplateKey: "general",
});
const generalChapters = resolveWritingTemplate({
  scenario: PROFILE.collectionScenario,
  templateKey: "general",
}).chapters;
const generalQuestions = numberedQuestions(generalOut.outlineMarkdown);
const generalGrouped = generalChapters.every((chapter, index) => {
  const topic = stripChapterIndex(chapter);
  return generalQuestions
    .slice(index * 3, index * 3 + 3)
    .every((question) => question.includes(topic));
});
check(
  "B3 general ⇒ 9 题、每章 3 题（mock 侧计数；AC-2 区间仍按 PRD ≥6 且 ≤12 判读）",
  generalQuestions.length === 9 && generalGrouped,
  `题数=${generalQuestions.length} grouped=${generalGrouped}`,
);

const numbering = familyQuestions.map((line) => line.match(/^(\d+)、/)?.[1]);
check(
  "B4 有键 mock 输出仍是四段式（# 1 / ## 0 / 编号连续 / 落款两行）",
  titleCount(familyOut.outlineMarkdown) === 1 &&
    sectionCount(familyOut.outlineMarkdown) === 0 &&
    numbering.every((value, index) => value === String(index + 1)) &&
    familyOut.outlineMarkdown.endsWith("黄浦区档案馆\n日期待补"),
  `#=${titleCount(familyOut.outlineMarkdown)} ##=${sectionCount(familyOut.outlineMarkdown)}`,
);

const chatMock = await mockProvider.generateInterviewOutline({
  messages: [{ role: "user", content: "再加两个关于家风的问题。" }],
  profile: PROFILE,
  currentOutline: familyOut.outlineMarkdown,
  writingTemplateKey: "family_memoir",
});
check(
  "B5 多轮 chat 带键题数不变、仍无 ## 分节（AC-7 mock 侧）",
  numberedQuestions(chatMock.outlineMarkdown).length === 10 &&
    sectionCount(chatMock.outlineMarkdown) === 0,
  `题数=${numberedQuestions(chatMock.outlineMarkdown).length}`,
);

const failed = results.filter((result) => !result.pass);
console.log(`\nREQ-39 prompt 探针：${results.length - failed.length}/${results.length} 通过`);
if (failed.length) {
  console.log("failed: " + failed.map((item) => item.name).join(" | "));
}
process.exitCode = failed.length ? 1 : 0;
```

### 3.5 断言清单（17 条）与改前/改后预期

| 编号 | 断言 | 改前 | 改后 |
| --- | --- | --- | --- |
| A1 | 无键 prompt 与快照逐字相同 | 绿 | 绿 |
| A2 | 无键 prompt 规则恰 11 条且逐字不变 | 绿 | 绿 |
| A3 | 无键 prompt 无模板块 / 无规则 12 | 绿 | 绿 |
| A4.1~A4.6 | 6 个模板各 1 条：名 ＋ 全章逐字 ×1、规则 12 就位、`##`=0、`Current profile:` 在 `Planning context` 前 | **6 红** | 绿 |
| A5 | 有键时规则 1–11 仍与基线逐字相同 | 绿（此时有键也不加规则，11 条本就没变） | 绿 |
| A6 | 有键时模板块恰 1 段 | **红** | 绿 |
| A7 | 多轮 chat 带键仍注入全章 | **红** | 绿 |
| B1 | 无键 mock 输出与快照逐字相同 | 绿 | 绿 |
| B2 | `family_memoir` ⇒ 10 题 / 每章 2 题 / 相邻同章 | **红** | 绿 |
| B3 | `general` ⇒ 9 题 / 每章 3 题（钉 mock 确定性输出，**非** AC-2 判据） | **红** | 绿 |
| B4 | 有键 mock 仍四段式 | 绿（本章不改结构） | 绿 |
| B5 | 多轮 chat 带键题数不变、`##`=0 | **红** | 绿 |

> **B3 为什么写死 9 而不写成 `[6,12]` 区间**（落实总管 2026-12-02 第 ⑧ 条约束）：B3 钉的是 **mock 分支的确定性输出**（`general` 3 章 × 3 题），用途是「改前必红」——若写成 `count >= 6 && count <= 12`，改前 mock 走 `baseQuestions` 恰好也是 9 题，**照样绿**，这条断言就失去判别力。AC-2 的真判据仍是 PRD §5.4 原文 `题数 ≥6 且 ≤12；每章 ≥2 题`，由第 4 步 `cdp-req13-outline`（真模型）按该区间判读；**B3 ≠ AC-2 判据本身，不得据此把区间收窄成「=9」**。

**改前：6 绿 / 11 红，exit 1 ｜ 改后：17/17，exit 0。**

```powershell
# ① 先建探针，然后在「未改任何 src」时跑快照
node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify-req39-prompt.ts --snapshot
# ② 立刻跑一次，确认 6 绿 / 11 红（此时还没有基线对照之外的改动）
node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify-req39-prompt.ts
# ③ 落 A1~A4 / M1~M2，再跑
node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify-req39-prompt.ts
```

> 若 ① 报「已有未提交改动」⇒ 说明第 1 步的 3 个文件还没提交；`--snapshot` 只检查 `src/lib/providers/llm`，第 1 步的 route/types 改动**不会**被误判，但为保持提交序干净，仍建议先把第 1 步提交掉。

### 3.6 Cline 预演记录（本单**已按原文跑通**，不是纸面推演）

2026-12-02，Cline 在工作区把 §3.2~§3.4 的代码**原样抽出**成 `tmp/verify-req39-prompt.ts`（当前已存在，直接复用即可），并完整走了两步：

| 时点 | 命令 | 结果 |
| --- | --- | --- |
| 改前（`src` 干净） | `--snapshot` | 写入 `tmp/_req39-baseline-prompt.txt`（4060 字符）＋ `_req39-baseline-mock.json`，exit 0 |
| 改前 | 直接跑 | **6 绿 / 11 红，exit 1**（红 = A4×6、A6、A7、B2、B3、B5，与本单 §3.5 表格逐条一致） |
| 改后（A1~A4 ＋ M1~M2 落码） | 直接跑 | **17/17，exit 0** |
| 改后 | `npx tsc --noEmit` | exit 0（**0 error**） |
| 改后 | `npx eslint src/lib/providers/llm` | exit 0（两文件 **0 problem**） |
| 改后 | `git diff --stat -- src/lib/providers/llm` | `2 files changed, 62 insertions(+), 1 deletion(-)`（ark 25/0、mock 37/1） |
| 改后 | `tmp/verify-outline-planning.ts` | **18/18** exit 0 |
| 改后 | `tmp/verify/verify-outline-chat.ts` | **15/15** exit 0 |
| 改后 | `tmp/verify-req33-template-select.mjs` | **10/10** exit 0（K8 白名单已覆盖 ark/mock） |
| 改后 | §2.8 的 S3 / S4 片段 | S3 = true、S4 = `chapterLiterals 28 / leaked []` |

> 预演结束后 `src` 已**原样还原**（`git checkout -- src/lib/providers/llm/{ark,mock}-llm-provider.ts`，当前 `git status` 里 `src` 为空）。⇒ DS 拿到的是「已被证明可绿」的施工图；若你的实现与 §2 逐字一致却红，先怀疑加载器/环境，而不是先改断言。



---

## 4. 回归与静态质量（本步**不得回退**；表里数字逐条对齐，不要求全部 exit 0）

> 判定口径：**与基线逐条一致**即通过。`tmp/verify-phase3.mjs` 与 `npx eslint src` 的基线本身就是**红**（存量问题），本步不许把它们变绿、更不许变红。

### 4.1 既有探针

| 探针 | 基线（2026-12-02 Cline 实测） | 本步后期望 | 为什么不会变 |
| --- | --- | --- | --- |
| `tmp/verify-outline-planning.ts` | **18/18 exit 0** | 18/18 | 全部用例不带键 ⇒ 走 `baseQuestions` 与旧 prompt |
| `tmp/verify/verify-outline-chat.ts` | **15/15 exit 0** | 15/15 | 同上（chat 链路无键） |
| `tmp/verify/verify-req14-prompts.ts` | **145/145 exit 0** | 145/145 | `writing-rules.ts` 0 hunk |
| `tmp/verify-req25-export-format.mjs` | **31/31 exit 0** | 31/31 | `refineTranscript` / `MOCK_CHAPTER_DRAFTS` 0 hunk |
| `tmp/verify-phase3.mjs` | **41/42 exit 1（R2 存量红）** | 41/42 | 建档链路 0 hunk；R2 断言 basic 步按钮文案「返回首页」、现文案为「退出」，与 REQ-39 无关，**不得顺手改** |
| `tmp/verify-req33-template-select.mjs` | **10/10 exit 0** | 10/10 | ark / mock **已在** K8 白名单内（第 1 步已修订） |
| `tmp/verify-req39-outline-template.mjs` | 第 1 步后 7/7 | **9/9**（补 S3/S4 后） | S1/S2/S5 不动 |

```powershell
node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify-outline-planning.ts
node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify/verify-req14-prompts.ts
node --import ./tmp/verify/register-alias-api.mjs tmp/verify/verify-outline-chat.ts
node tmp/verify-phase3.mjs
node tmp/verify-req25-export-format.mjs
node tmp/verify-req33-template-select.mjs
node tmp/verify-req39-outline-template.mjs
```

> **加载器别用错**（Cline 实测）：`tmp/verify/verify-outline-chat.ts` 会 `import` route，必须用 **`tmp/verify/register-alias-api.mjs`**（它在 `alias-hooks.mjs` 之上把 `next/server` 顶成 `stub-next-server.mjs`）。用 `register-alias.mjs` 会直接 `ERR_MODULE_NOT_FOUND: Cannot find module '…/node_modules/next/server'`，与代码无关。

> 控制台中文乱码是 PowerShell 代码页问题，**只看行首 PASS/FAIL、末尾 `n/n 通过` 与 `$LASTEXITCODE`**。

### 4.2 真模型冒烟（非必过项）

`tmp/cdp-req13-outline.mjs` 需 `npm run dev` ＋ Chrome ＋ 真模型 key，耗时较长。本步**建议但不强制**跑一次（未选模板路径应 23 项全绿）；**第 4 步（全量回归）必须跑**。若跑，判定口径按既有惯例：真模型抖动时以前后两次一致为准。

### 4.3 守门面 0 hunk（AC-11）

```powershell
git diff --stat -- src/lib/writing-rules.ts src/lib/server/process-project.ts src/app/api/projects src/lib/server/project-store.ts src/components/upload src/lib/server/project-export.ts
```

**期望：输出为空（0 行）**。本步只许动 `src/lib/providers/llm/ark-llm-provider.ts` 与 `mock-llm-provider.ts`。

### 4.4 静态质量（AC-13）

```powershell
npx tsc --noEmit        # 期望 0 error，exit 0
npx eslint src          # 期望仍是 6 problems（1 error / 5 warnings），exit 1
```

存量 6 项（**不得新增、也不得顺手「修」**）：`auth/register/route.ts:3:22`、`projects/[projectId]/route.ts:210:15`、`project-processing-console.tsx:911:6`、`useAuth.ts:33:5`（**error**）、`xfyun-transcription-provider.ts:19:10`・`46:10`。

> 本步两个文件的常见踩雷：① 规则 12 字符串过长被 `eslint` 的 `max-len` 判红 —— 本仓库未启用该规则，**不要**为此把字符串拆成 `+` 拼接；② mock 里 `perChapter` 声明后未用 ⇒ `no-unused-vars`，若你改了写法（例如直接用 `chapters.length < 4 ? ... : ...`）就保证每个新变量都被读到。

### 4.5 规模自查

```powershell
git diff --stat -- src/lib/providers/llm
```

**期望：`2 files changed, 62 insertions(+), 1 deletion(-)`**（实测值），其中 ark `25 / 0`、mock `37 / 1`。若 ark 出现 deletions ⇒ 动了规则 1–11（返工）；若 mock deletions > 1 ⇒ 除了改名那一行还动了别的（返工）；总量偏差 > 2 ⇒ 自查是否多删/多加了空行。

---

## 5. 提交与交付

- **一笔代码提交**（docs 由 Cline 另行提交，勿混）：
  `feat(req-39): prompt + mock consume writingTemplateKey（规则12 · 维度注入 · 按章成组）`
- 提交前 `git status --short` 只允许这两个 `src` 文件；`tmp/` 产物（探针 ＋ 两个基线文件）不入库，`storage/` 零写入。
- 不新增依赖、不改 `package.json` / `tsconfig.json` / `.gitignore`。
- 若锚点行号差 ≥ 5 行、或 `WritingTemplate` 缺 `name`/`chapters` 字段 ⇒ **停手回报**，不要自行改口径。

---

## 6. 回报格式（贴给 Cline 复核）

```
REQ-39 第 2 步（prompt 层 + mock 成组）完成回报
1) git diff --stat -- src
   <原样粘贴>
2) 6 处改动勾选：A1 A2 A3 A4 M1 M2（＋静态臂 S3/S4）← 哪些已完成 / 哪些偏差及原因
3) 探针
   node ... tmp/verify-req39-prompt.ts --snapshot → <输出>
   node ... tmp/verify-req39-prompt.ts（改前）    → <末行 + exit>（应为 6/17）
   node ... tmp/verify-req39-prompt.ts（改后）    → <末行 + exit>（应为 17/17）
   node tmp/verify-req39-outline-template.mjs      → <末行 + exit>（应为 9/9）
   <其余 5 条既有探针末行>
4) tsc / eslint：<problem 总数 + 是否有新增>
5) 规则 12 实际落盘原文：<粘一整行>
6) AC 自评：AC-1 / AC-2 / AC-6 / AC-7 分别「可验到什么程度 + 证据」；AC-8 标注「本步不可验」。**AC-2 必须原文照抄区间 `题数 ≥6 且 ≤12；每章 ≥2 题`（不得写成「=9」或写窄）**，并注明 `general` 的 9 题落区间内
7) 偏差与遗留：<无则写「无」>
```


---

## 7. AC 归属（含「本步不可验」的显式交代）

| AC | 本步能否验 | 证据 | 剩余部分归哪一步 |
| --- | --- | --- | --- |
| AC-1 选 `family_memoir` ⇒ 10 题 / 相邻 2 题同章 / 格式判据 | **可验（mock 侧）** | B2 ＋ B4 | 真模型侧（同一判据）第 4 步 `cdp-req13-outline` |
| AC-2 选 `general` ⇒ `题数 ≥6 且 ≤12`（**区间取 PRD §5.4 原文，不收窄**）、每章 ≥2 | **可验（mock 侧）** | B3（9 题 / 每章 3 题；`9 ∈ [6,12]`） | 真模型侧（同一区间判据）第 4 步 `cdp-req13-outline` |
| AC-3 / AC-4 不选模板 / 传空串、null ⇒ prompt 逐字一致 | **可验** | A1 ＋ A3（provider 层） | 请求体「无键」由第 1 步静态臂 S1c 兜 |
| AC-5 非法键 ⇒ 200 且 prompt 同 AC-3 | 部分可验 | provider 层：`input.writingTemplateKey` 非法值不可达（route 已收窄）；route 层由第 1 步 S1b/S1d 兜 | 端到端 HTTP 第 4 步 |
| AC-6 prompt 含模板名与全章逐字、仅 1 段模板块、无 `##` | **可验（完整）** | A4.1~A4.6 ＋ A6 ＋ S3 ＋ S4 | — |
| AC-7 多轮 chat 携带同一键 | **部分可验** | A7（prompt 仍注入全章）＋ B5（改写后题数不变、`##`=0） | 「模型拒绝加章节标题」需真模型人工判读 ⇒ 第 4 步 |
| AC-8 生成后切换模板 ⇒ 提示条 ＋ 重新生成按钮 | **本步不可验** | —— | **第 3 步（S5，前端 `outline-plan-workspace.tsx`）** |
| AC-9 / AC-10 持久化 / 建项透传 | 不可验 | —— | 第 3 步 |
| AC-11 守门面 0 hunk | **可验** | §4.3 ＋ S5 | — |
| AC-12 回归 | **可验** | §4.1 六条探针 | 第 4 步全量复跑 |
| AC-13 静态质量 | **可验** | §4.4 | — |
| AC-14 红线（`##`/`**`/`- `/`1. `/`>`/表格 全 0） | 部分可验 | B4（有键 mock 输出无 `##`）；真模型输出由规则 12 ＋第 4 步判读 | 第 4 步 |

> **AC-8 的说明（请总管知悉）**：AC-8 是「工作台提示条 ＋『按当前模板重新生成』按钮」的交互用例，唯一落点是 `outline-plan-workspace.tsx`，本步（prompt 层）**没有任何可观测面**能证明它。本步能提供的是它的**前提**：模板键变化会让下一轮 prompt 的维度整体改变（A4 / A7 已锁）。AC-8 归第 3 步。

---

## 8. 本步**不做**的事（后续步骤边界，防越界）

| 步骤 | 内容 | 前置 |
| --- | --- | --- |
| 第 3 步（原 S5） | `types/outline.ts` / `outline-session.ts` / `outline-plan-workspace.tsx`（prop ＋ 两处条件展开 ＋ 提示条 ＋ 重新生成按钮）/ `new-project-flow.tsx`（回填 ＋ `persistBasicInfo` ＋ 传 prop）；补静态臂 S6/S7/S8 | 本步放行 |
| 第 4 步（原 S6） | §5.2 全量复跑 ＋ `cdp-req13-outline` 双路径（有键 / 无键）＋ 真模型 AC-1/AC-2/AC-7 判读 ＋ `tsc`/`eslint` ＋ 登记表 v2.46 落盘 | 第 3 步放行 |

本步**明确不做**：

- 不碰任何前端文件、`outline-session.ts`、两个 route、`types.ts`（第 1 步已完工）。
- 不在 `writing-rules.ts` 里改任何模板章节文案（那是 07 表 1 的真值源，AC-11 守门）。
- 不在 provider 里做「无键时按场景兜底注入」（会打红 AC-3 / `cdp-req13-outline`）。
- 不改 `MOCK_CHAPTER_DRAFTS`（REQ-25 导出 31 项依赖它）。
- 不把规则 12 的题数改成变量 / 常量引用（必须硬编码在字符串里，探针按 `8 to 12` 字面判）。

---

## 9. 登记表口径（本步**不动** `docs/需求登记表.md`）

| 事项 | 处置 | 时点 |
| --- | --- | --- |
| REQ-39 状态（现为 `PRD 已出（待排期）`） | 改「实施中」＋ 写落盘细节 | 第 4 步 `docs: v2.46 REQ-39 实施落盘` |
| 编号水位 `UI-34` → **`UI-37`** ＋ `UI-34/35/36` 补登 | 下次 UI 批一并做（总管裁决 ③） | 不在 REQ-39 任一步 |
| 本任务单 | 由 Cline 以 `docs(req-39): …` 单独提交，DS **不要**并入代码提交 | 本步开工前 |

> 标题行逐字含 `Writing template (coverage dimensions only`（A6 断言恰 1 次）。JSON 只用 `name` / `chapters` 两个字段（与 `WritingTemplate` 同形），**不要**把 `key` 也塞进去。

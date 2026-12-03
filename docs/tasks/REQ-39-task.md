# REQ-39 任务单 · 提纲按写作模板章节生成（**第 1 步 / 共 5 步 · 契约层**）

- 执行人：**DS**（本单由 Cline 出稿，**Cline 不碰 `src/`**；2026-12-02）
- 上游（口径唯一来源）：`docs/PRD_REQ-39_提纲按写作模板章节生成.md` —— **D1~D9 / AC-1~AC-14 / P-39-1..6 全部以 PRD 为准**，本单只把 §8.2 第 1 步拆成可执行动作
- 基线：`HEAD = a88825e20fa30c6f75ca566a2e88968cad8a03f6`；`git status --short` **空**（2026-12-02 实测）；`src/` `tmp/` `storage/` 零改动
- 本步规模（改前水位推算）：**3 文件 / 10 hunk / `+25 −0`**
- 行号基线（2026-12-02 实测，`[IO.File]::ReadAllLines` 口径）：`api/outline/generate/route.ts` **98** · `api/outline/chat/route.ts` **136** · `lib/providers/llm/types.ts` **79**
- 探针基线（2026-12-02 Cline 实测跑过）：`tmp/verify-req33-template-select.mjs` **10/10 exit 0** · `tmp/verify-outline-planning.ts` **18/18 exit 0** · `npx tsc --noEmit` **0 error exit 0** · `npx eslint src` **6 problems（1 error / 5 warnings）exit 1**（存量，明细见 §4.3）
- 状态：**待实施**（改完按 §6 回报，Cline 复核后放行第 3 步 = prompt 层）

---

## 0. 总管裁决台账（2026-12-02 · 本单落地依据）

| # | 裁决 | 落地位置 |
| --- | --- | --- |
| ① | 提纲题量区间 = **8–12 题**（P-39-5 定稿；此前口述「5–8」作废，理由是口述史访谈需要足够深度） | 第 3 步 prompt 规则 12 ＋ AC-2 断言；**本步不涉及** |
| ② | K8 白名单 = **逐文件精确路径**，禁通配符 / 禁目录前缀 / 禁 `startsWith` | §3.2 逐字给出；**本步必须同步改探针** |
| ③ | 编号水位 = **UI-37**；`UI-34/35/36` 已在总管侧分配（未登记），本批**不补登、不出单独提交** | 仅记于本表；登记表 v2.45 内「下一可用 `UI-34`」的表述待下次 UI 批一并更正 |
| ④ | REQ-37 与本需求**不同批**，本批不登记 | 不影响本步 |
| ⑤ | P-39-1..6 全部按 PRD 推荐值 | 本步只涉 **P-39-1（非法键忽略、不 400）** |

---

## 1. 本步范围：只做契约层（route 收得到、透得出；provider 还不用）

### 1.1 一句话目标

两个 outline route **能收** `writingTemplateKey`、**原样透传**给 `generateInterviewOutline`；provider 本步**不消费**它（S3 才消费）。
⇒ 本步完成后**用户可见行为必须零变化**：未传键的请求，prompt 逐字不变、提纲逐字不变。

### 1.2 10 个 hunk 清单（逐条可勾）

| # | 文件 | 位置（当前水位） | 改什么 | 行数 |
| --- | --- | --- | --- | --- |
| **G1** | `src/app/api/outline/generate/route.ts` | `:6`（project 类型 import）之后 | 新增 `isWritingTemplateKey` import | `+1` |
| **G2** | 同上 | `:19` `ethicsNotes?: string;` 之后 | `OutlineGenerateRequest` 加可选键 | `+2` |
| **G3** | 同上 | `:56-60` `collectionScenario` 块之后、`:62` `const result` 之前 | 归一化（非法/缺省/空串 ⇒ `undefined`）：5 行内容 ＋ 1 空行分隔 | `+6` |
| **G4** | 同上 | `:73-76` `planningContext:` 实参之后、`:77` `});` 之前 | 条件展开透传 | `+2` |
| **C1** | `src/app/api/outline/chat/route.ts` | `:10`（project 类型 import）之后 | 同 G1 | `+1` |
| **C2** | 同上 | `:27` `ethicsNotes?: string;` 之后 | `OutlineChatRequest` 加可选键 | `+2` |
| **C3** | 同上 | `:91-95` `collectionScenario` 块之后、`:97` `const result` 之前 | 同 G3（5 行内容 ＋ 1 空行） | `+6` |
| **C4** | 同上 | `:108-111` `planningContext:` 实参之后、`:112` `});` 之前 | 同 G4 | `+2` |
| **T1** | `src/lib/providers/llm/types.ts` | `:1-6` 的 `@/lib/types/project` import 块 | 末尾追加 `WritingTemplateKey` | `+1` |
| **T2** | 同上 | `:66` `planningContext?: OutlinePlanningContext;` 之后 | `LlmOutlineChatInput` 加可选键 | `+2` |

合计 **`+25 −0`**（generate `+11` ＝ 1+2+6+2 / chat `+11` 同构 / `types.ts` `+3`）：**不删任何一行**；`types.ts` 只在既有 4 项 import 后追加 1 项，**不重排、不改括号形态**。

### 1.3 禁改清单（本步违反即返工）

| 路径 | 理由 |
| --- | --- |
| `src/lib/providers/llm/ark-llm-provider.ts` | prompt 面（规则 12 ＋ 模板段）留给 **第 3 步**；本步动它就是越界 |
| `src/lib/providers/llm/mock-llm-provider.ts` | 按章成组留给 **第 4 步** |
| `src/lib/types/outline.ts` · `src/lib/outline-session.ts` | 会话持久化留给 **第 5 步** |
| `src/components/**`（含 `outline-plan-workspace.tsx` / `new-project-flow.tsx`） | 前端传参与提示条留给 **第 5 步** |
| `src/lib/writing-rules.ts` · `src/lib/server/process-project.ts` · `src/app/api/projects/**` · `src/lib/server/project-store.ts` · `src/lib/server/project-export.ts` · `src/components/upload/**` | AC-11 守门面，**0 hunk**（探针硬钉：REQ-14 / REQ-25） |
| `package.json` · `tsconfig.json` · `globals.css` · `storage/**` | 一律不动；本步无新依赖、无样式、无落库 |

### 1.4 四条语义红线

1. **不新增 400 分支**（D3 / AC-5）：改后两 route 的 `status: 400` 计数必须仍是 **generate=3 / chat=5**（改前实测值）。
2. **不发空串**：透传一律 `...(writingTemplateKey ? { writingTemplateKey } : {})`，与 REQ-33 `tmp/verify-req33-template-select.mjs:68` 的 K4 **逐字同法**，避免出现「显式空键」这第三种语义。
3. **不派生、不兜底**：`undefined` 就什么都不加；**不许**把 `biography` 或 `general` 当默认键塞进去（D2 / P-39-1）。
4. **不碰既有出口**：`401` 未登录、「请求格式不正确」、`degraded || !markdown` ⇒ 500 的三段判定与文案**一字不改**。

---

## 2. 改动步骤（逐字块可直接落码；每改一处立刻 `git diff -U3 -- <file>` 自查）

### 2.1 定位命令（读前必跑）

行号会漂，**一律按文本锚点落位**：

```powershell
# G 侧四处锚点
Select-String -LiteralPath 'src\app\api\outline\generate\route.ts' -Pattern 'from "@/lib/types/project";|ethicsNotes\?: string;|const collectionScenario = interviewScenarioOptions|planningContext: normalizeOutlinePlanningContext' | ForEach-Object { "L$($_.LineNumber): $($_.Line.Trim())" }
# C 侧四处锚点
Select-String -LiteralPath 'src\app\api\outline\chat\route.ts' -Pattern 'from "@/lib/types/project";|ethicsNotes\?: string;|const collectionScenario = interviewScenarioOptions|planningContext: normalizeOutlinePlanningContext' | ForEach-Object { "L$($_.LineNumber): $($_.Line.Trim())" }
# T 侧两处锚点
Select-String -LiteralPath 'src\lib\providers\llm\types.ts' -Pattern 'SensitiveMarkType,|planningContext\?: OutlinePlanningContext;' | ForEach-Object { "L$($_.LineNumber): $($_.Line.Trim())" }
```

**禁用 `Get-Content` 定位**：PowerShell 5.1 把无 BOM 的 UTF-8 当 GBK 解码，中文标点后的换行会被吞，行号偏小。
三份文件行尾为 **LF、无 BOM** ⇒ 编辑时**不得**把 LF 归一为 CRLF（否则整份文件进 diff，复核失效）。

### 2.2 G1 / C1：import（两个 route 各 1 行）

`generate/route.ts` 落在 `:6` 的 `import type { InterviewScenario } from "@/lib/types/project";` **之后**；
`chat/route.ts` 落在 `:10` 的同一行文本**之后**。两处都插入：

```ts
import { isWritingTemplateKey } from "@/lib/writing-rules";
```

> 放在「值 import 区」，**不掺进** `import type` 区。`writing-rules.ts` 无服务端依赖（已被客户端组件引用），route 引它不会带进 node-only 模块。

### 2.3 G2 / C2：请求类型加可选键

`generate/route.ts` 的 `:11-20` `OutlineGenerateRequest` / `chat/route.ts` 的 `:17-28` `OutlineChatRequest`，各在 `ethicsNotes?: string;` **之后**加同样两行：

```ts
  /** REQ-39：用户所选写作模板键；缺省 / 空串 = 未指定（按采集场景派生） */
  writingTemplateKey?: string;
```

> 类型写 `string` 而非 `WritingTemplateKey`：请求体是**不可信外部输入**，先收成 `string` 再由 `isWritingTemplateKey` 收窄 —— 与 `src/app/api/projects/ai-interview/route.ts:51` / `:128` 同口径。

### 2.4 G3 / C3：归一化（全文件唯一一处判断）

`generate/route.ts`：`:56-60` 的 `const collectionScenario = …` 整块**之后**、`:62` `const result = await …` **之前**（隔 1 空行）：

```ts
    // REQ-39 D3：非法 / 缺省 / 空串一律按「未指定」处理，不 400 —— 这是生成参数，
    // 不是建档数据；用户选错键不该挡住提纲生成（P-39-1）。
    const writingTemplateKey = isWritingTemplateKey(payload.writingTemplateKey)
      ? payload.writingTemplateKey
      : undefined;
```

`chat/route.ts`：`:91-95` 的 `const collectionScenario = …` 整块**之后**、`:97` `const result = …` **之前**，同一段 5 行。

> 每个文件 `isWritingTemplateKey(` 必须恰 **1** 次；**不得**再写 `!== ""` / `!= null` 之类第二套判断（那会让 AC-4 分叉成两条路径）。

### 2.5 G4 / C4：条件展开透传

`generate/route.ts`：`:73-76`（`planningContext: normalizeOutlinePlanningContext({ … }),`）**之后**、`:77` `});` **之前**；
`chat/route.ts`：`:108-111` 之后、`:112` `});` 之前。两处都插入：

```ts
      // REQ-39：没选模板就不发这个键 —— 不发空串、不落兜底键（D2 / D3）。
      ...(writingTemplateKey ? { writingTemplateKey } : {}),
```

改后调用体骨架（其余字段、顺序一字不动）：

```ts
    const result = await getLlmProvider().generateInterviewOutline({
      messages,                                                 // chat 侧；generate 侧为 messages: []
      profile: { …原样… },
      currentOutline,                                           // 仅 chat 侧
      planningContext: normalizeOutlinePlanningContext({
        events: payload.events,
        timePoints: payload.timePoints,
      }),
      ...(writingTemplateKey ? { writingTemplateKey } : {}),    // ← 新增
    });
```

> 为什么必须条件展开：写成 `writingTemplateKey: writingTemplateKey` 会产生「值为 `undefined` 的自有属性」，provider 侧 `"writingTemplateKey" in input` 之类判断就多出第三种语义；展开写法则「没有就是没有」。

### 2.6 T1 / T2：`LlmOutlineChatInput` 加可选键

`types.ts:1-6`（**只在列表末尾追加 1 行**，保持字母序，其余 4 项与括号形态不动）：

```ts
import type {
  InterviewScenario,
  PrivacyLevel,
  RedactionRule,
  SensitiveMarkType,
  WritingTemplateKey,
} from "@/lib/types/project";
```

`types.ts:61-67`：

```ts
export type LlmOutlineChatInput = {
  messages: OutlineChatMessage[];
  profile: OutlineProjectProfile;
  currentOutline: string;
  // 单次生成（/api/outline/generate）用，对话式调用可以不传。
  planningContext?: OutlinePlanningContext;
  /** REQ-39：显式写作模板键；缺省 = 未指定（provider 侧不派生、不落库） */
  writingTemplateKey?: WritingTemplateKey;
};
```

> `LlmProvider` 接口签名**逐字不变**（`generateInterviewOutline(input: LlmOutlineChatInput): Promise<OutlineChatResult>`）；只是入参多一个可选字段 ⇒ `refineTranscript` / `askQuestion` 与一切既有调用点 0 改动。
> 无循环依赖：`types/project.ts` 是叶子；`writing-rules.ts:26` 也只是 `export type { WritingTemplateKey }` 转发它。


---

## 3. 探针（本步只做静态臂，运行在 `tmp/`，`.gitignore:54` 覆盖 ⇒ **不入库**）

### 3.1 新增 `tmp/verify-req39-outline-template.mjs`（本步只落 S1 / S2 / S5）

文件头注释须写明：**「断言编号沿用 PRD §5.1 的 S1~S8；本文件随批次增长 —— 第 1 步只落 S1/S2/S5，S3/S4 于第 3 步追加，S6/S7/S8 于第 5 步追加」**。零依赖、不需要 dev server、不需要真模型。

**顺序（与 BUG-18 同纪律）**：先写探针 → 跑一次确认 4 条红 → 再改 `src` → 跑绿。探针写完不跑就改码，等于没有守门。

| 编号 | 断言（逐字匹配） | 改前预期 | AC |
| --- | --- | --- | --- |
| **S1a** | `generate/route.ts` 与 `chat/route.ts` 各含 `import { isWritingTemplateKey } from "@/lib/writing-rules";` **1 次** | **红** | AC-3/4/5 |
| **S1b** | 两 route 各含 `isWritingTemplateKey(payload.writingTemplateKey)` **1 次**，且全文件 `isWritingTemplateKey(` **恰 1 次** | **红** | AC-4（单一入口，无第二套判断） |
| **S1c** | 两 route 各含 `...(writingTemplateKey ? { writingTemplateKey } : {})` **1 次**；且 **0 处** `writingTemplateKey: undefined` / `writingTemplateKey: ""` / `writingTemplateKey: writingTemplateKey` | **红** | AC-3 / AC-5（S8「不发空串」在 route 侧的对应项） |
| **S1d** | 两 route 的 `status: 400` 计数分别 **= 3 / = 5**（与改前一致） | 绿 | AC-5（不新增 400） |
| **S2a** | `types.ts` 含 `writingTemplateKey?: WritingTemplateKey;` **恰 1 次** | **红** | AC-6 前置 |
| **S2b** | `types.ts` 内 `from "@/lib/types/project"` **仍 1 次**；接口多行写法 `input: LlmOutlineChatInput,` ＋ `): Promise<OutlineChatResult>;` 逐字仍在；`writingTemplateKey?: WritingTemplateKey;` 落在 `LlmOutlineChatInput` 的 `}` 之前 | 绿 | AC-6 前置（接口未改） |
| **S5** | `git diff --stat` 对 6 个守门面全空：`src/lib/writing-rules.ts` · `src/lib/server/process-project.ts` · `src/app/api/projects` · `src/lib/server/project-store.ts` · `src/components/upload` · `src/lib/server/project-export.ts` | 绿 | AC-11 |

写法照抄 `tmp/verify-req33-template-select.mjs:15-34` 的 `read` / `count` / `git` / `check` 四件套（含末尾 `results` 汇总与 `process.exit`）：

```js
// REQ-39 §5.1 静态臂：提纲侧写作模板打通（契约层 + 后续 prompt / 前端）
// 运行：node tmp/verify-req39-outline-template.mjs
// 纪律：先红后绿 —— 第 1 步改前 S1a/S1b/S1c/S2a 应红（4 条），改后全绿。
//       S3/S4 于第 3 步追加，S6/S7/S8 于第 5 步追加（编号与 PRD 一致，不重排）。
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const GEN = "src/app/api/outline/generate/route.ts";
const CHAT = "src/app/api/outline/chat/route.ts";
const TYPES = "src/lib/providers/llm/types.ts";

const read = (p) => (existsSync(p) ? readFileSync(p, "utf8") : "");
const count = (t, n) => (n ? t.split(n).length - 1 : 0);
const SPREAD = "...(writingTemplateKey ? { writingTemplateKey } : {})";
const IMPORT = 'import { isWritingTemplateKey } from "@/lib/writing-rules";';
// …check() 同 REQ-33 探针…
```

**S5 用 `git diff --stat` 逐路径取值**（不要把 6 条路径写成一条 `git diff --stat -- a b c`，那样分不清是谁脏了）：

```js
const dirty = [
  "src/lib/writing-rules.ts",
  "src/lib/server/process-project.ts",
  "src/app/api/projects",
  "src/lib/server/project-store.ts",
  "src/components/upload",
  "src/lib/server/project-export.ts",
].filter((p) => git(`diff --stat -- ${p}`) !== "");
```

### 3.2 修订 `tmp/verify-req33-template-select.mjs` 的 K8（**本步必做，否则第 1 步就把 REQ-33 探针打红**）

把 `:117-124` 整块替换为下面这段（**逐字**；白名单为**精确文件路径**，禁通配符 / 禁目录前缀 / 禁 `startsWith` —— 总管 2026-12-02 裁决）：

```js
// K8 服务端 / 常量层改动面（D2 / AC-9 / AC-10）
// 2026-12-02 REQ-39 修订：由「全量零改动」改为「排除 REQ-39 白名单后的零改动」。
// 白名单为**逐文件精确路径**：不得出现通配符 / 目录前缀 / startsWith 之类模糊匹配，
// 否则本守门项形同虚设。7 条一次写全（含 REQ-39 后续步骤才动的 4 条），后续不再改本文件。
const REQ39_ALLOWED = [
  "src/app/api/outline/chat/route.ts",
  "src/app/api/outline/generate/route.ts",
  "src/lib/outline-session.ts",
  "src/lib/providers/llm/ark-llm-provider.ts",
  "src/lib/providers/llm/mock-llm-provider.ts",
  "src/lib/providers/llm/types.ts",
  "src/lib/types/outline.ts",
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
    REQ39_ALLOWED.length === 7 &&
    REQ39_ALLOWED.every((path) => !path.includes("*")),
  `changed=${JSON.stringify(changed)} unexpected=${JSON.stringify(unexpected)}`,
);
```

修订后必须满足的四条自检：

| # | 自检 | 说明 |
| --- | --- | --- |
| K8-1 | 仍是 **1 个 `check(`** ⇒ 探针总数仍 **10**，基线文案仍「10/10」 | 不得拆成 K8a/K8b（会改基线口径） |
| K8-2 | 白名单长度 **恰 7**，且 `REQ39_ALLOWED.every((p) => !p.includes("*"))` | 防后人塞 `src/lib/**` |
| K8-3 | 路径逐字对照 PRD §5.3（`generate` / `chat` / `types` / `ark-llm-provider` / `mock-llm-provider` / `types/outline` / `outline-session`） | 7 条一个不多一个不少 |
| K8-4 | 判定用 `REQ39_ALLOWED.includes(path)`（**精确相等**），不得用 `some((p) => path.startsWith(p))` | 总管明令 |
| K8-5 | 解析**不得**对整段输出 `.trim()`（本文件 `git()` 会 trim ⇒ 不能复用），且按 `/\r?\n/` 切行 | 实测反例：复用 `git()` 时首行 `" M src/..."` → `"rc/..."`，白名单恒不命中、探针恒红 |

> 未跟踪文件也算：`--untracked-files=all` 会把新建的 `src/lib/...` 抓进来；`R  old -> new` 这类重命名条目解析不出白名单路径 ⇒ 自动红（宁可误报，不可漏报）。

### 3.3 本步运行与期望

```powershell
node tmp/verify-req39-outline-template.mjs   # 改前：S1a/S1b/S1c/S2a 红（4 条），exit 1
                                             # 改后：7/7 PASS，exit 0
node tmp/verify-req33-template-select.mjs    # 改前 10/10 exit 0 → 改后仍 10/10 exit 0
```


---

## 4. 回归与静态质量（本步**必须全绿**，数字即判据）

### 4.1 既有探针（本步不新增行为，全部应「逐条不变」）

| 探针 | 基线（2026-12-02 Cline 实测） | 本步后期望 | 为什么不会变 |
| --- | --- | --- | --- |
| `tmp/verify-outline-planning.ts` | **18/18 exit 0** | 18/18 | 既有请求体不带键 ⇒ 走 `undefined` ⇒ provider 入参与 prompt 逐字不变 |
| `tmp/verify-req33-template-select.mjs` | **10/10 exit 0** | 10/10（K8 已按 §3.2 修订） | 白名单为精确路径 |
| `tmp/verify/verify-outline-chat.ts` | **15/15 exit 0** | 15/15 | 同上（chat route 额外透传不影响旧请求） |
| `tmp/verify/verify-req14-prompts.ts` | **145/145 exit 0** | 145/145 | `writing-rules.ts` 0 hunk |
| `tmp/verify-req25-export-format.mjs` | **31/31 exit 0** | 31/31 | 导出面 0 hunk |
| `tmp/verify-phase3.mjs` | **41/42 exit 1（R2 存量红）** | 41/42 | 建档链路 0 hunk；R2 断言 basic 步按钮文案「返回首页」、现文案为「退出」，与 REQ-39 无关，**不得顺手改** |
| `tmp/cdp-req13-outline.mjs` | 23 项（真模型） | 本步**可跳过**（无 key 注入路径变化），S3 起必须跑 | 需 `npm run dev` ＋ Chrome ＋ 真模型；本步由静态臂兜 |

```powershell
node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify-outline-planning.ts
node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify/verify-req14-prompts.ts
node --import ./tmp/verify/register-alias-api.mjs tmp/verify/verify-outline-chat.ts
node tmp/verify-phase3.mjs
node tmp/verify-req25-export-format.mjs
node tmp/verify-req33-template-select.mjs
```

> 控制台里中文显示为乱码是 PowerShell 代码页问题（`缂?subject`），**只看每条行首 PASS/FAIL 与末尾 `n/n 通过` 与 `$LASTEXITCODE`**，不要据此判定失败。
>
> **加载器对应关系（2026-12-02 实测补充）**：`verify-outline-chat.ts` 会 `import` route，必须用 `tmp/verify/register-alias-api.mjs`（把 `next/server` 顶成 `stub-next-server.mjs`）；用 `register-alias.mjs` 会 `ERR_MODULE_NOT_FOUND: …/node_modules/next/server`，与代码无关。

### 4.2 守门面 0 hunk（AC-11）

```powershell
git diff --stat -- src/lib/writing-rules.ts src/lib/server/process-project.ts src/app/api/projects src/lib/server/project-store.ts src/components/upload src/lib/server/project-export.ts
```

**期望：输出为空（0 行）**。有任意一行即返工。

### 4.3 静态质量（AC-13）

```powershell
npx tsc --noEmit        # 期望 0 error，exit 0
npx eslint src          # 期望仍是 6 problems（1 error / 5 warnings），exit 1
```

存量 6 项（**本批不得新增、也不得顺手「修」**）：

| 文件 | 位置 | 级别 / 规则 |
| --- | --- | --- |
| `src/app/api/auth/register/route.ts` | `3:22` | warning `@typescript-eslint/no-unused-vars`（`getUserByEmail`） |
| `src/app/api/projects/[projectId]/route.ts` | `210:15` | warning `@typescript-eslint/no-unused-vars`（`_ownerId`） |
| `src/components/projects/project-processing-console.tsx` | `911:6` | warning `react-hooks/exhaustive-deps` |
| `src/hooks/useAuth.ts` | `33:5` | **error** `react-hooks/set-state-in-effect` |
| `src/lib/providers/transcription/xfyun-transcription-provider.ts` | `19:10` · `46:10` | warning `@typescript-eslint/no-unused-vars` ×2 |

### 4.4 规模自查

```powershell
git diff --stat -- src
```

**期望：`3 files changed, 25 insertions(+)`，`0 deletions`**。若 deletions ≠ 0 ⇒ 说明动了不该动的行（`types.ts` 的 import 应为**追加**而非替换整块）；若 insertions = 24 / 23 ⇒ 对应 1 / 2 个归一化块少了空行分隔（可接受，但须在回报里说明）。

---

## 5. 提交与交付

- **一笔代码提交**（docs 由 Cline 另行提交，勿混）：
  `feat(req-39): outline routes accept writingTemplateKey（契约层，3 文件 +25 −0）`
- 提交前 `git status --short` 只允许出现这三个文件；`tmp/` 产物不入库（`.gitignore:54`），`storage/` 零写入。
- 不新增依赖、不改 `package.json` / `tsconfig.json` / `globals.css`。
- 若中途发现 PRD 与代码不符（锚点找不到、行号差很多）⇒ **停手回报**，不要自行改口径。

---

## 6. 回报格式（贴给 Cline 复核）

```
REQ-39 第 1 步（S1 契约层）完成回报
1) git diff --stat -- src
   <原样粘贴>
2) 10 个 hunk 勾选：G1 G2 G3 G4 C1 C2 C3 C4 T1 T2  ← 哪些已完成 / 哪些偏差及原因
3) 探针
   node tmp/verify-req39-outline-template.mjs  → <末行 + exit>
   node tmp/verify-req33-template-select.mjs    → <末行 + exit>
   <其余 4 条探针末行>
4) tsc / eslint：<problem 总数 + 是否有新增>
5) AC 自评：AC-3/4/5/11/13 分别「本步可验/不可验 + 证据」
6) 偏差与遗留：<无则写「无」>
```

---

## 7. 本步**不做**的事（后续步骤边界，防越界）

| 步骤 | 内容 | 前置 |
| --- | --- | --- |
| 第 3 步 S3 | `ark-llm-provider.ts`：条件解析模板 ＋ 规则 12（**8–12 题**）＋ 模板 JSON 段（注入在 `"Current profile:"` 之前）；运行时臂 `tmp/verify-req39-prompt.ts` | 本步放行 |
| 第 4 步 S4 | `mock-llm-provider.ts`：有键时按章成组（每章 2 题） | 第 3 步放行 |
| 第 5 步 S5 | `types/outline.ts` / `outline-session.ts` / `outline-plan-workspace.tsx`（prop ＋ 两处条件展开 ＋ 提示条）/ `new-project-flow.tsx`（回填 ＋ `persistBasicInfo` ＋ 传 prop） | 第 4 步放行 |
| 第 6 步 S6 | 补齐探针 S3/S4/S6/S7/S8 ＋ §5.2 全量复跑 ＋ `cdp-req13-outline` 双路径 ＋ `tsc`/`eslint` | 第 5 步放行 |

> **步骤编号与 PRD §8.2 的对应**：本单把 PRD 的 **S1（两个 route）** 与 **S2（`types.ts`）** 合并为「第 1 步」—— 两者同属契约层，拆开提交没有可验收的中间态（只改 route 不认键时才需要 `as` 断言，反而更脏）。PRD 的 S3~S6 依次对应本单第 3~6 步。

> 本步结束后 `tmp/verify-req39-outline-template.mjs` 应处于「S1/S2/S5 全绿、S3/S4/S6/S7/S8 尚未写入」的状态；**不要**为了让文件「看起来完整」而提前写后续断言（会与第 3/5 步的真实改动打架）。

### 7.1 步骤任务单索引（**步序以本表为准**）

| 步 | 文档 | 状态 |
| --- | --- | --- |
| 第 1 步（契约层） | 本文件 | ✅ 已交付（`87aa286` ＋ `8896fe8`） |
| 第 2 步（prompt ＋ mock 成组） | `docs/tasks/REQ-39-task-step2.md` | ✅ 已交付（`9800446`） |
| 第 3 步（会话持久化 ＋ 前端打通） | `docs/tasks/REQ-39-task-step3.md` | ✅ 已交付（`a527ec6` ＋ `6a87d1a`） |
| 第 4 步（探针补全 ＋ 全量回归） | `docs/tasks/REQ-39-task-step4.md` | 已出稿（2026-12-03）；DS 已按单执行（C1 `e1e7692` / C2 `d4602f2` / C3 本笔，未 push） |

> 上表把原「5 步／6 步」口径收敛为 **4 步**（总管 2026-12-02 裁决 ⑥：mock 并入第 2 步）。原表中「第 3/4 步」「第 5/6 步」两行仅作历史留存，不再据以施工。


---

## 8. 登记表口径（本步**不动** `docs/需求登记表.md`）

| 事项 | 处置 | 时点 |
| --- | --- | --- |
| REQ-39 状态（v2.45 时为 `PRD 已出（待排期）`） | v2.46 已在 §1.2 / §三 / §5.1 三处同步为「**已实施（2026-12-03）· 待验收**」，以登记表为准 | 已随 C3 完成 |
| 编号水位「下一可用 `UI-34`」的表述（v2.45 ⑥） | 更正为 **`UI-37`** | 与 `UI-34/35/36` 三条**补登**同批完成（总管 2026-12-02 裁决 ③：下次 UI 批一并补登，不单独出提交） |
| 本任务单自身 | 由 Cline 以 `docs(req-39): …` 单独提交；DS **不要**把它并入代码提交 | 本步开工前 |

> 仓库惯例是「代码一笔、文档一笔」；本步的代码提交只含 3 个 `src` 文件，`tmp/` 产物（探针）不入库。


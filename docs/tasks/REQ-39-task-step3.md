# REQ-39 任务单 · 提纲按写作模板章节生成（**第 3 步 / 共 4 步 · 会话持久化 ＋ 前端打通**）

- 依据：`docs/PRD_REQ-39_提纲按写作模板章节生成.md` §3.4（行 6–9）· §3.5（持久化 4 写点）· §3.6（前端交互细节）· §5.4 AC-8 / AC-9 / AC-10；`docs/tasks/REQ-39-task-step2.md` §0.1 裁决 ⑥⑦。
- 前置：**第 2 步已落库**（`tmp/verify-req39-prompt.ts` 17/17、static 臂 9/9）。本步只碰前端与会话层，**不再动 provider / route**。
- 本步规模（**实测**，Cline 已按本单逐字落码验证后还原）：**4 文件 / `106 insertions(+), 26 deletions(-)`** —— `types/outline.ts` `+4 −1`、`outline-session.ts` `+10 −0`、`outline-plan-workspace.tsx` `+70 −16`、`new-project-flow.tsx` `+22 −9`。删除行几乎全部来自 3 处 `saveOutlineDraftToSession` 调用为补第 3 参而重排（workspace ×2、flow ×1）＋ 2 处单行改写。
- 一句话：**让真实产品路径真的把模板键送到 prompt**——用户在提纲步选了模板 ⇒ `generate` / `chat` 请求体带键、草稿里记住键、建项时带键；生成后改选模板 ⇒ 出现提示条与「按当前模板重新生成」。

---

## 0. 裁决台账（本步落地依据）

| # | 裁决 / 依据 | 落地口径 |
| --- | --- | --- |
| ⑩ | **总管 2026-12-02 第 ⑦ 条**：AC-8 归第 3 步（唯一落点 `outline-plan-workspace.tsx`） | 本步 §2.3 的 T3e（提示条 ＋ 按钮）就是 AC-8 的全部实现；第 4 步只做真模型复核 |
| ⑪ | **总管第 ⑧ 条**：AC-2 区间维持 `≥6 且 ≤12`，不收窄 | 本步**不改任何题量判据**；S6/S7/S8 只断「键是否被送达 / 是否被持久化」，**不得**写入任何题数断言 |
| ⑫ | **总管 2026-12-02 追认（原为本单自行裁决）**：`outline-plan-workspace.tsx:437-478` 的 `handleEnterAiInterview` 也调 `POST /api/projects/ai-interview` 建项，PRD §3.4 行 8 未点名它 | 一并补条件展开（T3c 第三处）。总管追认口径：**PRD §3.4 漏点名属文档缺陷；AC-10 要求「所有创建项目的路径都透传 `writingTemplateKey`」，本条属 AC 驱动的必要补全，不算越权**。**核查补正（同日，见 §2.3 T3c 注）**：该分支因唯一挂载恒 `embedded`（`new-project-flow.tsx:303`，按钮 `:583-604` 被 `{embedded ? null : …}` 包住）**当前不可达**；AC-10 的活路径是 `createAiInterviewProject()`，其 `:193` 自 REQ-33（`17071d8`）已带键 ⇒ 本步对该处是**一致性补全 ＋ 静态臂锚点**（S6 的 `spread=3`），不是修一条用户可点的活缺陷。口径仍按追认执行（三处缺一 ⇒ 断红） |
| ⑬ | PRD §3.5 裁决：`saveOutlineDraftToSession` 是**整体覆盖**语义，3 个写点须显式补传，`route-chooser.tsx` 刻意不传 | T2 ＋ T3f ＋ T4c；`route-chooser.tsx` **不动**（缺省 `undefined` ⇒ 键随草稿清空，上传路径由 REQ-33 独立选模板） |
| ⑭ | PRD R4：**禁止渲染期读 `sessionStorage`**（BUG-16 hydration 陷阱） | T4a / T4b 的读点全部落在 mount effect 与点击事件内；`writingTemplateKey` 的 `useState` 初值只能是 `""`（`new-project-flow.tsx:72-75` 现值即如此，**不改**） |

---

## 1. 本步范围

### 1.1 一句话目标

提纲步的模板选择**不再只是 UI**：它随两个模型请求进 prompt、随草稿活过刷新、随建项进项目档案；生成后改选 ⇒ 有提示条与「按当前模板重新生成」，且**不自动重排**（D5）。

### 1.2 4 个文件 / 12 处改动（逐条可勾）

| # | 文件 | 位置（改前水位） | 内容 | 行数（推算） |
| --- | --- | --- | --- | --- |
| T1 | `src/lib/types/outline.ts` | `:1` import · `:42-48` | `StoredOutlineSession` 增可选 `writingTemplateKey` | +4 −1 |
| T2 | `src/lib/outline-session.ts` | `:1` import · `:146-170` save · `:114-128` normalize | 保存函数加第 3 参（`unknown` ＋ 守卫）· normalize 条件展开 | +10 −0 |
| T3 | `outline-plan-workspace.tsx` | 见 §2.3（T3a–T3f 六个小处） | prop ＋ 状态 ＋ 3 处请求体 ＋ 3 处置位 ＋ 提示条 ＋ 2 处保存 | **+70 −16** |
| T4 | `new-project-flow.tsx` | 见 §2.4（T4a–T4d 四个小处） | 两读点回填 ＋ `persistBasicInfo` 保留 ＋ 下传 prop | **+22 −9** |

> 合计 **`4 files changed, 106 insertions(+), 26 deletions(-)`**（实测；见 §3.4 预演记录）。

### 1.3 禁改清单（违反即返工）

| 面 | 理由 |
| --- | --- |
| `src/lib/providers/llm/**`、`src/app/api/outline/**` | 第 1／2 步已定稿，本步零改动 |
| `src/lib/writing-rules.ts` | REQ-14 探针锁定面（AC-11 硬断言 0 hunk）；模板名 / 章节一律走 `OUTLINE_WRITING_TEMPLATES`，不复制字面 |
| `src/app/api/projects/**`、`src/lib/server/project-store.ts`、`src/lib/server/process-project.ts` | 已有键透传（REQ-33），AC-11 守门面 |
| `src/components/upload/interview-upload-form.tsx` | 上传路径的模板选择是 REQ-33 独立面，**不继承**提纲步 |
| `src/components/new-project/route-chooser.tsx` | 裁决 ⑬：两参调用**故意保持**（选上传时键随草稿清空） |
| 新增第二处 `window.confirm` | AC-8 复用 `handleGenerate` 既有确认（`:231-242`） |
| 给 `<OutlinePlanWorkspace>` 新增**非 embedded** 挂载 / 让「进入 AI 访谈」按钮变得可点 | 裁决 ⑫ 的第三处展开只是**一致性补全**（该分支当前不可达，见 §2.3 T3c 注）；改挂载会动 REQ-21/REQ-36 的流程骨架 |

### 1.4 三条红线

1. **无键 ⇒ 请求体里不得出现该键**：一律 `...(writingTemplateKey ? { writingTemplateKey } : {})`。禁止 `writingTemplateKey: writingTemplateKey`（值为 `""` 时会让 route 的 `payload.writingTemplateKey != null && !== ""` 判定链多走一步，且探针无法区分「没传」与「传空」）。
2. **禁止渲染期读 `sessionStorage`**（裁决 ⑭ / BUG-16）。`useState` 初值只能是 `""` 或 prop。
3. **提示条不得自动重排**（D5 / R3）：只给按钮，点击 → 既有 `window.confirm` → 既有 `handleGenerate`。

---

## 2. 逐处改动（逐字可落码）

### 2.1 T1 `src/lib/types/outline.ts`（实测 +4 −1）

`:1` 改一行：

```ts
import type { InterviewScenario, WritingTemplateKey } from "@/lib/types/project";
```

`StoredOutlineSession`（`:42-48`）末尾追加：

```ts
export type StoredOutlineSession = {
  messages: OutlineChatMessage[];
  outlineMarkdown: string;
  profile: OutlineProjectProfile;
  readiness: OutlineReadiness;
  updatedAt: string;
  // REQ-39：这份提纲是按哪个写作模板生成的。老草稿没有该键 ⇒ undefined，
  // 前端回落 ""，不写默认模板（与 REQ-32「禁止补默认值」同口径）。
  writingTemplateKey?: WritingTemplateKey;
};
```

### 2.2 T2 `src/lib/outline-session.ts`（+10 −0）

`:1` 之后新增一行 import（新的一行，不合并到 `oral-history`）：

```ts
import { interviewScenarioOptions } from "@/lib/oral-history";
import { isWritingTemplateKey } from "@/lib/writing-rules";
```


`normalizeOutlineSession`（`:114-128`）在 `updatedAt` 之后追加**条件展开**（不要写 `writingTemplateKey: undefined`；条件展开对未来开启 `exactOptionalPropertyTypes` 也安全）：

```ts
    updatedAt: value?.updatedAt || new Date().toISOString(),
    // 非法键（手改 sessionStorage / 老版本写入）一律当「没选」，不抛错、不纠错成默认模板。
    ...(isWritingTemplateKey(value?.writingTemplateKey)
      ? { writingTemplateKey: value.writingTemplateKey }
      : {}),
  };
}
```

`saveOutlineDraftToSession`（`:146-170`）：签名加第 3 参 ＋ 体内一次收窄 ＋ 条件展开：

```ts
// 第 3 参刻意收 unknown 而非 WritingTemplateKey：调用方可能从 storage / 表单拿到脏值，
// 收窄统一在这里做，写进 storage 的一定是合法键（或不写）。
export function saveOutlineDraftToSession(
  markdown: string,
  profile?: Partial<OutlineProjectProfile> | null,
  writingTemplateKey?: unknown,
): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    const templateKey = isWritingTemplateKey(writingTemplateKey)
      ? writingTemplateKey
      : undefined;
    const session: StoredOutlineSession = {
      ...createEmptyOutlineSession(),
      ...(templateKey ? { writingTemplateKey: templateKey } : {}),
      outlineMarkdown: markdown,
      profile: normalizeOutlineProfile(profile),
      readiness: markdown.trim() ? "drafting" : "collecting",
      updatedAt: new Date().toISOString(),
    };

    window.sessionStorage.setItem(
      OUTLINE_SESSION_STORAGE_KEY,
      JSON.stringify(session),
    );
  } catch {
    // 写不进去就写不进去，跳转照常。
  }
}
```

### 2.3 T3 `src/components/outline/outline-plan-workspace.tsx`

#### T3a 两个 import ＋ 展示名辅助（`:24` 之后，`@/lib/types/outline` 之前）

```ts
import type { WritingTemplateSelection } from "@/components/ui/writing-template-select";
import { OUTLINE_WRITING_TEMPLATES } from "@/lib/writing-rules";
import type { OutlineChatMessage } from "@/lib/types/outline";
```

> `WritingTemplateSelection` 是**类型**，不会把 `writing-template-select.tsx` 拉进 bundle；`OUTLINE_WRITING_TEMPLATES` 是纯数据常量（`writing-rules.ts` 已由服务端大量引用，前端引入无副作用）。

模块级辅助（放在 `MESSAGE_HISTORY_LIMIT` 之后、`DEFAULT_COLLECTION_SCENARIO` 之前皆可；建议紧跟常量区）：

```ts
// 提示条要说出「哪个模板」：只读常量表，不复制中文名。
function templateDisplayName(key: WritingTemplateSelection) {
  return key ? OUTLINE_WRITING_TEMPLATES[key].name : "系统自动匹配";
}
```

#### T3b props ＋ state

`OutlinePlanWorkspaceProps`（`:112` 之后、`initialMarkdown` 之后）追加：

```ts
  /**
   * REQ-39：当前选中的写作模板。空串 = 未选（两处请求体都不发键，与改动前逐字等价）。
   * 由 `new-project-flow` 的 `WritingTemplateSelect` 下传；本组件只读，不提供切换 UI。
   */
  writingTemplateKey?: WritingTemplateSelection;
```

解构（`:122`）追加带默认值的一项：

```ts
export function OutlinePlanWorkspace({
  embedded = false,
  onContinue,
  initialTopic,
  initialSubject,
  initialOverview,
  initialMarkdown,
  writingTemplateKey = "",
}: OutlinePlanWorkspaceProps = {}) {
```

state（`:142` 之后 `isPreviewMode` 之后）追加：

```ts
  // REQ-39：当前提纲「是按哪个模板生成的」。提示条只在它与 writingTemplateKey 不一致时出现。
  // 有种子（REQ-36 Q2）＝草稿里已有一份提纲，视为已用当前键产出，避免开屏就弹提示。
  const [appliedTemplateKey, setAppliedTemplateKey] =
    useState<WritingTemplateSelection>(
      initialMarkdown?.trim() ? writingTemplateKey : "",
    );
```


#### T3c 三处请求体加条件展开（各 1 行）

| 位置 | 插在哪一行之后 |
| --- | --- |
| `handleGenerate` → `/api/outline/generate`（`:252-262`） | `ethicsNotes: overview.trim(),` 之后 |
| `handleChat` → `/api/outline/chat`（`:329-341`） | `ethicsNotes: overview.trim(),` 之后 |
| `handleEnterAiInterview` → `/api/projects/ai-interview`（`:450-459`） | `outlineDraftMarkdown: markdown,` 之后 |

三处**同一行文本**：

```ts
          ...(writingTemplateKey ? { writingTemplateKey } : {}),
```

> **第三处的定位必须说清（勿当成「用户可点的第二条活路径」）**：`handleEnterAiInterview`（`:437-478`）只在**非 `embedded`** 时出现，而「进入 AI 访谈」按钮（`:583-604`）被 `{embedded ? null : …}` 包住；本仓 **`<OutlinePlanWorkspace>` 唯一挂载点 `new-project-flow.tsx:303` 恒传 `embedded`** ⇒ 该分支**当前不可达**（与 PRD §3.5 对「跳过」分支的判定同口径）。
> 因此：
> - **AC-10 的活路径**是嵌入流程的 `new-project-flow.tsx:156-195` `createAiInterviewProject()`，其 `:193` **自 REQ-33（`17071d8`）起已带** `...(writingTemplateKey ? { writingTemplateKey } : {})` ⇒ 本步不需要改它，只需让 `writingTemplateKey` state 在刷新后**有值**（T4a / T4b）。
> - 工作台的第三处展开是**一致性补全 ＋ 静态臂锚点**：一旦将来恢复独立页挂载（REQ-21 的定位），该入口会自动带键，不会退化成 R6。**不要**为了让这条路径「可点」而新增非 embedded 挂载（§1.3 禁改）。

#### T3d 三处 `setAppliedTemplateKey`

| 位置 | 插在哪一行之后 | 值 |
| --- | --- | --- |
| `handleGenerate` 成功分支（`:278` `lastGeneratedRef.current = generated;`） | 其后 | `writingTemplateKey` |
| `handleGenerate` catch 兜底（`:286` `lastGeneratedRef.current = fallback;`） | 其后 | `writingTemplateKey`（理由见下） |
| `handleChat` 成功分支（`:367` `lastGeneratedRef.current = nextMarkdown;`） | 其后 | `writingTemplateKey` |

```ts
      setAppliedTemplateKey(writingTemplateKey);
```

> **为什么兜底分支也置位**：兜底模板与模板无关，但若不置位，用户会同时看到「LLM 生成失败，已载入通用模板」与「模板已切换，是否重新生成」两条互相打架的提示，且点按钮只会再失败一次。置位后语义是「本次产出已消费当前选择」，与提示条的唯一职责（键变了才提醒）一致。

#### T3e 提示条 ＋ 「按当前模板重新生成」（AC-8）

插在 `previewBody` 里 `{notice ? (...) : null}` 块（`:628-632`）**之后**、`{markdown ? (` 之前：

```tsx
      {/* REQ-39 AC-8：模板已改选但提纲还是旧模板产物 ⇒ 只提示、不自动重排（PRD D5 / R3）。
          按钮复用 handleGenerate：覆盖确认、清空对话历史、失败兜底全部沿用既有逻辑。 */}
      {markdown.trim() && appliedTemplateKey !== writingTemplateKey ? (
        <div className="flex flex-col gap-2 rounded-[1.4rem] border border-accent-soft bg-accent-soft/30 px-4 py-3 text-sm leading-7 text-accent-strong sm:flex-row sm:items-center sm:justify-between">
          <span>
            写作模板已切换为「{templateDisplayName(writingTemplateKey)}」，当前提纲仍按「
            {templateDisplayName(appliedTemplateKey)}」生成。
          </span>
          <Button
            type="button"
            variant="secondary"
            className="min-h-9 shrink-0 px-4 py-1.5"
            onClick={() => void handleGenerate()}
            disabled={!canGenerate}
          >
            按当前模板重新生成
          </Button>
        </div>
      ) : null}
```

> 放在 `previewBody` 而非左栏表单：该块在预览 / 编辑两态都在，`embedded` 宿主下同样可见；且与 `notice` 同区，不新增按钮位（PRD §3.6-4）。

#### T3f 两处保存补第 3 参

`handleConfirm`（`:397-404`）：

```ts
    saveOutlineDraftToSession(
      markdown,
      {
        projectName: topic.trim(),
        intervieweeName: subject.trim(),
        institutionName: "",
        collectionScenario: DEFAULT_COLLECTION_SCENARIO,
        researchFocus: overview.trim(),
        notes: overview.trim(),
      },
      writingTemplateKey,
    );
```

`handleSkip`（`:418-425`）：同样补第三个实参，但**写 `""`**（跳过提纲 ＝ 不落模板键；该分支在 `embedded` 下不可达，仅一致性改动）：

```ts
    saveOutlineDraftToSession(
      "",
      {
        projectName: topic.trim(),
        intervieweeName: subject.trim(),
        institutionName: "",
        collectionScenario: DEFAULT_COLLECTION_SCENARIO,
        researchFocus: overview.trim(),
        notes: overview.trim(),
      },
      "",
    );
```


### 2.4 T4 `src/components/new-project/new-project-flow.tsx`

#### T4a mount effect 回填（`:85`，仅 `route` / `outline` 冷启动分支）

改前：

```ts
    const profile = readOutlineDraftSession()?.profile;
```

改后（**一次读完**，避免两次 read + 两次 JSON.parse）：

```ts
    // REQ-39：模板键与 basicInfo 同批回填（与 BUG-10 同范围：只在 route / outline 冷启动）。
    // 读点必须在 effect 里 —— 渲染期读 storage 会复发 hydration mismatch（PRD R4）。
    const draft = readOutlineDraftSession();
    const profile = draft?.profile;
    setWritingTemplateKey(draft?.writingTemplateKey ?? "");
```

#### T4b 点击「AI 实时访谈」时恢复（`:328-333`）

改后整块：

```tsx
                onSelectAi={() => {
                  // REQ-36 Q2：种子的读取必须留在点击事件里。渲染期读 sessionStorage
                  // 在 SSR 下必为空、客户端首帧却有值 ⇒ BUG-16 的 hydration mismatch 复发。
                  // REQ-39 §3.5 读点①：模板键与种子同源、同处恢复。
                  const draft = readOutlineDraftSession();
                  setOutlineSeed(draft?.outlineMarkdown ?? "");
                  setWritingTemplateKey(draft?.writingTemplateKey ?? "");
                  goToStep("outline");
                }}
```

#### T4c `persistBasicInfo` 保留键（`:144-150`）

改后（第 3 实参 = 既有键，**不覆盖**）：

```ts
    saveOutlineDraftToSession(
      existing?.outlineMarkdown ?? "",
      {
        ...existing?.profile,
        ...(projectName ? { projectName } : {}),
        ...(intervieweeName ? { intervieweeName } : {}),
        // IMPL §3.3 裁决：描述信息 → notes；researchFocus 不由基本信息写入。
        ...(notes ? { notes } : {}),
      },
      // REQ-39 裁决 ⑬：save 是整体覆盖语义，不回传既有键 ⇒ 改基本信息会把模板清空（PRD R5）。
      existing?.writingTemplateKey,
    );
```

#### T4d 给工作台下传 prop（`:303-308`）

```tsx
              <OutlinePlanWorkspace
                embedded
                initialMarkdown={outlineSeed}
                initialTopic={basicInfo.projectName}
                initialSubject={basicInfo.intervieweeName}
                initialOverview={basicInfo.overview}
                writingTemplateKey={writingTemplateKey}
                onContinue={() => {
```

---

## 3. 静态臂 S6 / S7 / S8（追加到 `tmp/verify-req39-outline-template.mjs`）

### 3.1 先修表头注释（第 4、5 行）

```js
// 断言编号沿用 PRD §5.1 的 S1~S8；本文件随批次增长 —— 第 1 步落 S1/S2/S5，
// 第 2 步落 S3/S4，第 3 步落 S6/S7/S8（编号与 PRD 一致，不重排）。
```

### 3.2 新读工具（放在既有 `read` / `count` 之后）

```js
// 前端文件是 CRLF、服务端文件是 LF：断言里要判「跨行相邻」的片段一律走 readN，
// 否则 PowerShell / 编辑器换行差异会让 indexOf 静默失配（第 2 步已踩过一次）。
const readN = (p) => read(p).replace(/\r\n/g, "\n");
```

### 3.3 三条断言（插在 `S5` 断言之后、`const failed = ...` 之前）

```js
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
```

> **改前预期**：S1a~S5（7 条）绿、**S6 / S7 / S8 三条红** ⇒ `7/10`，exit 1。（第 2 步落 S3/S4 后基线是 `9/9`，本步完成后为 `12/12`。）

### 3.4 Cline 预演记录（2026-12-02，`src` 落码 → 验证 → 已还原）

| 步骤 | 命令 | 结果 |
| --- | --- | --- |
| ① 基线（未加 S6-S8） | `node tmp/verify-req39-outline-template.mjs` | **7/7 通过**，exit 0 |
| ② 加入 S6/S7/S8，`src` 未改 | 同上 | **7/10**，exit 1；红 = S6（`spread=0`）、S7（`applied=0`）、S8（`flowRestore=0 prop=0 confirmArg=0`） |
| ③ 逐字落 T1–T4 | 同上 | **10/10 通过**，exit 0（`spread=3 confirm=1 gen=2 applied=3 flowRestore=2 prop=1 confirmArg=1`） |
| ④ 类型 / 规范 | `npx tsc --noEmit` · `npx eslint <4 文件>` | tsc exit 0；eslint exit 0（4 个文件零告警） |
| ⑤ K8 | `node tmp/verify-req33-template-select.mjs` | `changed=["src/lib/outline-session.ts","src/lib/types/outline.ts"] unexpected=[]`，**10/10**，exit 0 |
| ⑥ 规模 | `git diff --numstat -- src` | `4 files`，`106 insertions(+), 26 deletions(-)` |
| ⑦ 还原 | `git checkout -- src` | 工作区只剩本任务单，`src` 零改动 |

> 结论：**本单的代码片段与断言是可执行的终稿**，DS 照抄即可 10/10；②→③ 的红绿翻转已实测，不是纸面推演。手工三路径（AC-8/9/10）需 dev server，未在预演中执行，留给 DS ＋ 第 4 步 CDP。


---

## 4. 验收（本步**不得回退**；数字逐条对齐）

### 4.1 静态臂

```powershell
node tmp/verify-req39-outline-template.mjs      # 期望 12/12 exit 0（S1a~S8）
```

### 4.2 回归（与第 2 步同一张表，**数字不得变**）

```powershell
node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify-req39-prompt.ts   # 17/17
node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify-outline-planning.ts   # 18/18
node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify/verify-req14-prompts.ts   # 145/145（writing-rules.ts 0 hunk）
node --import ./tmp/verify/register-alias-api.mjs tmp/verify/verify-outline-chat.ts   # 15/15
node tmp/verify-phase3.mjs                       # 42/42（R2 已修；G 抖动最多复跑 3 次）
node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify-req25-export-format.mjs   # 31/31
node tmp/verify-req33-template-select.mjs        # 10/10（K8 白名单已含 4 个前端面？见下）
```

> **K8 与前端两个文件的实测关系**（预演已跑，勿再传「要扩白名单」）：`tmp/verify-req33-template-select.mjs` 的 K8 只扫 **`src/app/api` ＋ `src/lib`** 两个面，本步新增的两个前端文件（`components/outline` / `components/new-project`）**不在其扫描范围**。实测 `changed=["src/lib/outline-session.ts","src/lib/types/outline.ts"] unexpected=[]` ⇒ **req33 仍 10/10**。只有当 `src/app/api` 或 `src/lib` 下出现白名单外文件时才需要处置。

### 4.3 手工三路径（AC-8 / AC-9 / AC-10，`LLM_PROVIDER=mock` 即可）

| # | 步骤 | 判据 |
| --- | --- | --- |
| AC-8 | 建项流程 → 提纲步选「家族回忆录（5 章）」→ 等自动生成 → 把模板改选「通用（3 章）」 | 提纲区出现提示条（含「家族回忆录」「通用」两名）＋「按当前模板重新生成」；点按钮 → 弹覆盖确认；**取消** ⇒ 提纲与对话历史逐字不变 |
| AC-8' | 承上，点确认 | 提纲重排为 `general` 的 9 题；提示条消失 |
| AC-9 | 选模板 → 生成 → 回「上一步」→ 再进提纲步；再刷新页面（`?step=outline` 会跳 route）→ 重进 outline | `WritingTemplateSelect` 值 = 原选；`sessionStorage['memory-engine-outline-session']` 里 `writingTemplateKey` = 原选 |
| AC-9' | 在提纲步改选另一个模板 → 回「上一步」→ 改基本信息（项目名）→ 再进提纲步 | 模板选择**不被基本信息覆盖**（裁决 ⑬；PRD R5） |
| AC-10 | 点「确认提纲，开始访谈」建项（嵌入流程 → `createAiInterviewProject`） | `storage/projects.json` 该记录 `writingTemplateKey` = 所选值（无键则不写该字段）。**这条是 AC-10 的唯一活路径**（请求体 `:193` 自 REQ-33 起已带键，本步只负责让它「刷新后仍有值」） |
| AC-10' | ~~改走「进入 AI 访谈」建项~~ **不可手工验** | 该按钮在 `{embedded ? null : …}` 内、本仓唯一挂载恒 `embedded` ⇒ 分支不可达。证据改为**静态臂 S6 的 `spread=3`**（三处展开都在），并在回报里明写「该路径当前不可达，属一致性补全」 |

> 手工路径在 `LLM_PROVIDER=mock` 下即可验完（mock 已按章节成组，第 2 步落库）。真模型判读留给第 4 步。

### 4.4 静态质量（AC-13）

```powershell
npx tsc --noEmit                     # 必须 0 error
npx eslint src                       # 6 项存量不变（不得新增）
npx eslint src/components/outline src/components/new-project src/lib/outline-session.ts   # 改动面 0 problem
```

### 4.5 规模自查

```powershell
git diff --stat -- src/lib/types/outline.ts src/lib/outline-session.ts src/components/outline src/components/new-project
```

**期望：`4 files changed`**，实测 `106 insertions(+), 26 deletions(-)`（`types +4 −1 / session +10 −0 / workspace +70 −16 / flow +22 −9`）。workspace 若超过 `+90` ⇒ 自查是否把提示条写成了新组件 / 新按钮位（PRD §3.6-4 明确不加）。

---

## 5. 提交口径

```
feat(REQ-39): step-3 wire writing template through outline UI + session

- outline-plan-workspace: writingTemplateKey prop, key in generate/chat/ai-interview bodies,
  appliedTemplateKey + AC-8 hint bar & regenerate button, save with key
- outline-session / types: persist writingTemplateKey (guarded, back-compatible)
- new-project-flow: restore key on select/mount, keep it in persistBasicInfo, pass prop
```

- 一次提交、4 个文件；`tmp/` 不入库。
- **不得**顺带改 `route-chooser.tsx`、上传页、`writing-rules.ts`。

---

## 6. 回报格式（贴给 Cline 复核）

1) `git diff --stat`（4 文件）；
2) 12 处勾选（T1–T4 逐条 ✅）；
3) 静态臂尾部：`REQ-39 静态探针：12/12 通过`；
4) 七条回归的尾部数字（含 phase3 的 42/42）；
5) `tsc` / `eslint` 结果（0 error；eslint 6 项存量）；
6) AC-8 / AC-9 / AC-9' / AC-10 / AC-10' 逐条「已验 / 证据」（截图或 `storage/projects.json` 片段）；
7) 偏差说明（若有）。

---

## 7. AC 归属

| AC | 本步 | 证据 | 剩余 |
| --- | --- | --- | --- |
| AC-1 / AC-2 / AC-7 | 部分（前端是否把键送到位） | S6 ＋ 手工 AC-8'（mock 题数） | 真模型判读 → 第 4 步 |
| AC-3 / AC-4 | **前端侧可验** | S6（三处均条件展开、无显式键） | 服务端已由第 1 步 S1c 兜 |
| AC-5 | 不涉及 | —— | 第 1 步已闭合 |
| **AC-8** | **本步闭合**（唯一落点） | S7 ＋ 手工 AC-8 / AC-8' | —— |
| **AC-9** | **本步闭合** | S8 ＋ 手工 AC-9 / AC-9' | —— |
| **AC-10** | **本步闭合** | S8 ＋ 手工 AC-10（活路径：`createAiInterviewProject` → `storage/projects.json`）；AC-10' 分支不可达 ⇒ 以 S6 的 `spread=3` 作静态证据 | 真模型不参与 |
| AC-11 | 可验 | §4.1 S5 ＋ K8 | —— |
| AC-12 | 可验 | §4.2 | 第 4 步全量复跑 |
| AC-13 | 可验 | §4.4 | —— |
| AC-14 | 不涉及 | —— | 第 4 步真模型 |

---

## 8. 本步**不做**的事

| 项 | 归属 |
| --- | --- |
| 真模型题量 / 格式判读、`cdp-req13-outline` 双路径 | 第 4 步 |
| 登记表 v2.46 落盘 | 第 4 步 |
| 提纲工作台视觉重排、提示条位置微调（相框/间距） | 不属本需求（另开 UI 单） |
| 上传页模板选择与提纲步联动 | 明确不做（PRD §4.3） |

---

## 9. 登记表口径（本步**不动** `docs/需求登记表.md`）

- REQ-39 状态机在第 4 步一次性推进：`进行中 → 待验收`（v2.46）。
- 本步产出物：`docs/tasks/REQ-39-task-step3.md` ＋ 提交哈希；登记表「备注」列在第 4 步统一补「①契约 ②prompt+mock ③前端 ④回归」四段哈希链。


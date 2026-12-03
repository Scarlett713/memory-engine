# REQ-37 任务单 · AI 访谈场景分类修正（`writingTemplateKey → collectionScenario` 反向映射）

- 执行人：**DS**（本单由 Cline 出稿，**Cline 不碰 `src/`**；2026-12-03）
- 上游（口径唯一来源）：`docs/PRD_REQ-37_AI访谈场景分类修正.md` —— **已定稿**（总管 2026-12-03 审核通过，§7 五条 P-37-1~5 全采纳本稿推荐值）。**D1~D10 / G1~G9 / AC-1~AC-14 一律以 PRD 为准**；本单只把 PRD §8.2 的 S1~S5 拆成可执行动作，**不新增口径**；发现与 PRD 冲突的约束 ⇒ **停止并回报**，不得自行改口径。
- 基线：`HEAD = 0375293`（`docs: update registry to v2.47, formally register REQ-37`）；`git status --short` **空**（2026-12-03 实测）；`src/` `storage/` 零改动
- 本单规模：**3 文件（1 新增）/ 10 hunk / 预计 `+71 −6`**（PRD §8.1 记 `+78 −7`，是按「模块 ≈52 行、W2 记 3 行」的估算；**本单逐字块实测为 48 行 / W2 5 行，以本单为准**，最终以 `git diff --stat` 为准）
- 行数基线（本单实测）：`outline-plan-workspace.tsx` **1100 行** · `new-project-flow.tsx` **354 行**（PRD §8.1 记的 978 / 303 是旧水位，**以本单为准**）；五个写点 `:278 / :360 / :428 / :453 / :489` 与 PRD 逐条复核一致
- 状态：**待实施**（改完按 §9 回报 → Cline 复核 → 总管验收）

> **行号会漂，一律按文本锚点落位。** 本仓库 `src/**` 全为 **LF、无 BOM**（实测：`outline-plan-workspace.tsx` 1100 行 crlf=0、`new-project-flow.tsx` 354 行 crlf=0）⇒ 编辑时**不得**把 LF 归一为 CRLF，否则整份文件进 diff、复核失效；**禁止**用 `Get-Content` 读改中文文件（PowerShell 5.1 按 GBK 解码，行号偏小且回写会二次编码）。

---

## 0. 裁决台账（2026-12-03 · 本单落地依据）

| # | 裁决 | 落地 |
| --- | --- | --- |
| ① | `REQ-37` 号**改指本条**；`SCENARIO_WRITING_TEMPLATE.custom` 死项清理**降级**为「并入下次代码批顺手删」 | `src/lib/writing-rules.ts` 保持 **0 hunk**（G9 硬钉） |
| ② | 实现形态 = **反向映射 + 修 5 处硬编码**，**不新增任何 UI 控件** | §2~§4；只改两个既有文件的既有行 |
| ③ | 优先级 **P2** | 只记于登记表，不影响本单 |
| ④ | **P-37-1** `local_chronicle → urban_memory` ✅ **接受**（L-1 已知局限） | §2 常量表；G4 严格对账、不开例外 |
| ⑤ | **P-37-2** `biography → education_memory` ✅ **接受**（保唯一逆可对账） | 同上；G4 / G5 |
| ⑥ | **P-37-3** `custom` 三臂 label **不带「类」** ⇒ 逐字「援藏故事 / 企业发展史 / 通用访谈」 | §2 + G6 |
| ⑦ | **P-37-4** `general` **落 `custom` ＋「通用访谈」** | §2 + AC-9 |
| ⑧ | **P-37-5** 死项**不同批删** | 同 ① |
| ⑨ | 探针扩展名 **`.mjs → .ts`**（G4/G5 需直调 TS 模块，须 `--experimental-strip-types`） | ✅ 总管 **2026-12-03 认可** ⇒ §5.1 |
| ⑩ | 行号基线 **978 / 303 → 1100 / 354**（本单实测） | ✅ 总管 2026-12-03 认可「实测为准」⇒ 头部基线 / §3 / §4 |
| ⑪ | 规模 **`+78 −7` → `+71 −6`**（模块 48 行、W2 5 行） | ✅ 总管 2026-12-03 认可；**最终以 `git diff --stat` 为准** |
| ⑫ | 新探针 **`git add -f` 入库**（与 REQ-39 同口径；探针是验收证据，仓库已有 5 个被跟踪探针） | ✅ 总管 2026-12-03 裁决 ⇒ §7.2 笔 2 |

---

## 1. 范围与红线

### 1.1 一句话目标

把「用户在提纲步**真正选过**的写作模板」反向推成 `collectionScenario`（`custom` 三臂连带 `customScenarioLabel`），在建项那一刻写进请求体；同时清掉 `outline-plan-workspace.tsx` 里 5 处 `DEFAULT_COLLECTION_SCENARIO` 硬编码。

⇒ **UI 零变化**（不加控件、不改文案、不改布局、不改样式）；**未选模板时行为与改前逐字等价**。

### 1.2 hunk 清单（逐条可勾；新增模块按整文件计，不计入「10 hunk」）

| # | 文件 | 位置（当前水位 · 文本锚点） | 改什么 | 行数 |
| --- | --- | --- | --- | --- |
| **D1** | `src/lib/scenario-derivation.ts` | 新建（整文件） | §2 逐字块 | `+48` |
| **W1** | `outline-plan-workspace.tsx` | `:23` `} from "@/lib/outline-session";` 之后 | 新增 import（§3.1） | `+1` |
| **W2** | 同上 | `:195` `!isChatting;` 之后、`:197` `const chatBottomRef` 之前 | 派生值 5 行（§3.2） | `+5` |
| **W3** | 同上 | `:278` `collectionScenario: DEFAULT_COLLECTION_SCENARIO,` | → `scenarioInput` | `±0` |
| **W4** | 同上 | `:360` 同上 | 同上 | `±0` |
| **W5** | 同上 | `:428` 同上 | 同上 | `±0` |
| **W6** | 同上 | `:453` 同上 | 同上 | `±0` |
| **W7** | 同上 | `:489` 同上 | 同上 ＋ 其后 4 行 label 条件展开（§3.3） | `+4` |
| **F1** | `new-project-flow.tsx` | `:20` `} from "@/lib/outline-session";` 之后 | 新增 import（§4.1） | `+1` |
| **F2** | 同上 | `:182` 守卫块 `}` 与 `:184` `setIsCreating(true);` 之间 | 推导值 3 行（§4.2） | `+3` |
| **F3** | 同上 | `:199` `collectionScenario: profile.collectionScenario,` | → 4 行（§4.3） | `+3 −1` |

合计：**3 文件（1 新增）/ 10 hunk（不含 D1）/ 预计 `+71 −6`**（`+` = 48+1+5+4+5+1+3+4；`−` = 4 处写点各 1 行 ＋ W7 1 行 ＋ F3 1 行）。

### 1.3 守门面（**0 hunk**，违反即返工）

| 路径 | 理由 |
| --- | --- |
| `src/lib/writing-rules.ts` | REQ-14 **145 条**锁定面；正向表 / 关键词 / 兜底一律**只读**（裁决 ①⑧） |
| `src/lib/types/outline.ts` · `src/lib/outline-session.ts` | 不往 profile / 会话加 `customScenarioLabel`（label 只在发请求那一刻现算，PRD §4 尾注） |
| `src/app/**` · `src/lib/server/**` | 服务端 0 hunk：白名单 6 值已含 `custom`、400 校验与落库已就绪（PRD §3.4） |
| `src/components/upload/**` | 上传路径 REQ-32 已覆盖，与本条无关 |
| `src/lib/types/project.ts` · `src/lib/oral-history.ts` | 枚举 / `buildCollectionPlan` 均已支持，只读 |
| `storage/**` · `globals.css` · `package.json` · `tsconfig.json` | 无数据迁移、无样式、无新依赖 |

### 1.4 五条语义红线

1. **空键不臆造**（D5）：`derive("")` / `derive(undefined)` ⇒ `null` ⇒ 调用方回落原值；**不许**把 `general` 或 `urban_memory` 当「默认映射」硬塞进模块。
2. **`custom` 与 label 成对**：`api/projects/ai-interview/route.ts:161-166` 对 `custom` 缺 label 直接 **400** ⇒ 派生结果里两者必须同生同灭。
3. **不新增 400、不扩白名单**：`ALLOWED_COLLECTION_SCENARIOS`（`lib/server/enum.ts:27-28`）**一字不改**。
4. **不动 `DEFAULT_COLLECTION_SCENARIO` 的导出**：`route-chooser.tsx` 仍在 import 它；改后该常量在本文件出现 **2 次**（声明 `:40` ＋ 派生兜底），而 `collectionScenario: DEFAULT_COLLECTION_SCENARIO` 必须 **0 命中**（G7 计数硬断言）。
5. **不改任何用户可见文案**：不新增 label 字段、不改标题、不动「模板已切换」提示条（`appliedTemplateKey` 逻辑与本条无关）。

---

## 2. D1：新建 `src/lib/scenario-derivation.ts`（逐字块，**48 行**）

设计约束：**不 import `@/components/**`**（`src/lib` 不得反向依赖组件层）；入参用 `WritingTemplateKey | ""`（`WritingTemplateSelection` 即该类型，`writing-template-select.tsx:17`，可直接传入）；除类型外不 import 任何常量 —— 本模块只有一个职责：映射。**文件末尾保留 1 个空行**，编码 UTF-8 无 BOM、行尾 **LF**。

```ts
// REQ-37：写作模板 → 采集场景的反向映射。
//
// 背景：AI 访谈建项链路此前恒发 collectionScenario = "urban_memory"
// （outline-plan-workspace.tsx 五处 DEFAULT_COLLECTION_SCENARIO），用户在提纲步选的
// 写作模板既不进建档数据，也不进 collectionPlan。本模块只做一件事：把「用户真实选过的
// 模板」还原成「最贴近的采集场景」，供建项请求回填。
//
// 纯常量 + 纯函数：无 IO、无副作用，可被组件与 tmp 探针直接引用。
import type { InterviewScenario, WritingTemplateKey } from "@/lib/types/project";

export type ScenarioDerivation = {
  collectionScenario: InterviewScenario;
  /** 仅 custom 场景存在。服务端要求 custom 必须带 label（否则 400），故与场景成对返回。 */
  customScenarioLabel?: string;
};

// 三条规则（PRD §0-D3），按优先级：
//   ① 唯一逆元素优先 —— 正向表里只有一个来源场景的模板，取该场景（family_memoir / biography）；
//   ② 多逆取主代表 —— 正向表里多个来源场景的模板，取主代表（local_chronicle → urban_memory，
//      它是正向表第一项，也是本条改动前的唯一取值，变更面最小）；
//   ③ 无逆落 custom —— 正向表到达不了的模板，落 custom + 模板名作 label
//      （tibet_aid / enterprise_history / general）。
// 与正向表的一致性由 tmp/verify-req37-scenario-map.ts 的 G2 / G4 / G5 断言。
const TEMPLATE_SCENARIO: Record<WritingTemplateKey, ScenarioDerivation> = {
  local_chronicle: { collectionScenario: "urban_memory" },
  family_memoir: { collectionScenario: "family_memory" },
  biography: { collectionScenario: "education_memory" },
  tibet_aid: { collectionScenario: "custom", customScenarioLabel: "援藏故事" },
  enterprise_history: {
    collectionScenario: "custom",
    customScenarioLabel: "企业发展史",
  },
  general: { collectionScenario: "custom", customScenarioLabel: "通用访谈" },
};

/**
 * 空串 / undefined = 用户没选模板（「系统自动匹配（推荐）」）⇒ 返回 null，
 * 调用方沿用既有缺省值，不臆造分类（PRD §0-D5）。
 */
export function deriveScenarioFromTemplate(
  templateKey: WritingTemplateKey | "" | undefined,
): ScenarioDerivation | null {
  if (!templateKey) {
    return null;
  }

  return TEMPLATE_SCENARIO[templateKey] ?? null;
}
```

**三点必须照抄的理由**

1. `?? null` 是**运行时兜底**：`templateKey` 来自 `<select>` 的 `event.target.value`（`writing-template-select.tsx:53` 用 `as WritingTemplateSelection` 强转），理论上可能拿到枚举外的值；此时返回 `null` ⇒ 组件回落 `DEFAULT_COLLECTION_SCENARIO`，与服务端「非白名单值 → `urban_memory`」（`ai-interview/route.ts:122-126`）**口径一致**。
2. `ScenarioDerivation` 用**可选** `customScenarioLabel?`：`custom` 三臂必带、其余三臂必不带（G6 断言 label 为空／`undefined`）。
3. 常量名 `TEMPLATE_SCENARIO` **不导出**：G2 通过源码条目计数（`/^ {2}[a-z_]+: \{/gm` 命中 **6**）＋ 六键全部可派生来间接兜住「无遗漏、无多余」，避免为探针多开一个公开面。

---

## 3. W1~W7：`src/components/outline/outline-plan-workspace.tsx`

### 3.1 W1：新增 import（`:23` 之后）

```ts
import { deriveScenarioFromTemplate } from "@/lib/scenario-derivation";
```

> 位置说明：紧跟 `:20-23` 的 `@/lib/outline-session` **值 import 块**之后、`:24` 的 `@/components/ui/writing-template-select` **类型 import** 之前。本仓库该区块不是严格字母序（组件 / lib 混排），**不要为此重排既有行**。

### 3.2 W2：派生值（`:195` 之后、`:197` 之前）

```ts
  // REQ-37：模板 → 场景的反向映射（纯函数）。空键（未选模板 / 系统自动匹配）返回 null
  // ⇒ 下面五处写入点全部沿用 DEFAULT_COLLECTION_SCENARIO，与改动前逐字等价（D5）。
  const scenarioFromTemplate = deriveScenarioFromTemplate(writingTemplateKey);
  const scenarioInput =
    scenarioFromTemplate?.collectionScenario ?? DEFAULT_COLLECTION_SCENARIO;
```

> **5 行**（2 行注释 ＋ 3 行代码）＝ `+5`。放在组件体内、`useEffect` 之前，**不要**放进 `useMemo`（纯函数调用，无需缓存）。

### 3.3 W3~W6：四处 `saveOutlineDraftToSession` / 请求体（逐条 before → after）

| # | 行号 | 所在函数 | before | after |
| --- | --- | --- | --- | --- |
| W3 | `:278` | `handleGenerate` 的 outline route 请求体 | `collectionScenario: DEFAULT_COLLECTION_SCENARIO,` | `collectionScenario: scenarioInput,` |
| W4 | `:360` | `handleChat` 的 outline route 请求体 | 同上 | 同上 |
| W5 | `:428` | `handleConfirm` → `saveOutlineDraftToSession` | 同上 | 同上 |
| W6 | `:453` | `handleSkip` → `saveOutlineDraftToSession` | 同上 | 同上 |

> **只替换 `collectionScenario` 这一行，同行其它字段与缩进一字不动**；四处缩进都是 8 空格（对象字面量在函数内两层）。改完这四处后，全文件 `collectionScenario: DEFAULT_COLLECTION_SCENARIO` 应 **0 命中**。

### 3.4 W7：`handleEnterAiInterview` 建项体（`:489` ＋ 其后 4 行）

before（`:483-493` 片段）：

```ts
        body: JSON.stringify({
          projectName: topic.trim(),
          intervieweeName: subject.trim(),
          institutionName: "",
          // AI 访谈 route 不截断，自由文本全文入档。
          researchFocus: overview.trim(),
          collectionScenario: DEFAULT_COLLECTION_SCENARIO,
          notes: overview.trim(),
          outlineDraftMarkdown: markdown,
          ...(writingTemplateKey ? { writingTemplateKey } : {}),
        }),
```

after（替换 `:489` 那一行，并在**其后、`notes` 之前**插入 4 行）：

```ts
          collectionScenario: scenarioInput,
          // custom 三臂必须自带 label，否则 route 直接 400（route.ts:161-166）。
          ...(scenarioFromTemplate?.customScenarioLabel
            ? { customScenarioLabel: scenarioFromTemplate.customScenarioLabel }
            : {}),
          notes: overview.trim(),
```

> **为什么不给 W3 / W4 也加 label**：两个 outline route 的请求类型里**没有** `customScenarioLabel` 字段（`api/outline/generate/route.ts:11-20`、`api/outline/chat/route.ts:17-28`），传了会被忽略；且它们解析模板时 `templateKey` 优先、场景只是旁参。加进去只会制造「字段存在但无效」的假象 —— **AC-13 会因此失真**。
>
> **为什么不改 `saveOutlineDraftToSession` 的 profile 形状**：`OutlineProjectProfile`（`types/outline.ts:14-21`）**不新增** label 字段；草稿里不存 label，发请求时现算。

---

## 4. F1~F3：`src/components/new-project/new-project-flow.tsx`

### 4.1 F1：新增 import（`:20` 之后）

```ts
import { deriveScenarioFromTemplate } from "@/lib/scenario-derivation";
```

> 紧跟 `:17-20` 的 `@/lib/outline-session` 值 import 块之后。该文件**没有** `import type { WritingTemplateKey }`，**不要**为此新增类型 import（`writingTemplateKey` 的类型来自 `:13-16` 的 `type WritingTemplateSelection`）。

### 4.2 F2：推导值（`:182` `}` 之后、`:184` `setIsCreating(true);` 之前）

```ts
    // REQ-37：建项场景以「用户本次选中的写作模板」反向推导为准 —— state 里的键反映用户在
    // 提纲步的最后一次选择；未选模板时回落草稿里的场景（= 改动前行为，D5）。
    const scenarioFromTemplate = deriveScenarioFromTemplate(writingTemplateKey);
```

> 位置必须在**守卫块之后**（`profile` / `markdown` 已确定为非空）、`setIsCreating(true)` **之前**。**不要**把它提到组件顶层 —— `writingTemplateKey` 是组件级 state，放顶层会让每次渲染都白算一次。

### 4.3 F3：请求体（`:199` 一行 → 4 行）

before：

```ts
        body: JSON.stringify({
          projectName: profile.projectName.trim(),
          intervieweeName: profile.intervieweeName.trim(),
          institutionName: profile.institutionName,
          researchFocus: profile.researchFocus,
          collectionScenario: profile.collectionScenario,
          notes: profile.notes,
          outlineDraftMarkdown: markdown,
          ...(writingTemplateKey ? { writingTemplateKey } : {}),
        }),
```

after（只替换 `collectionScenario` 那一行，其余字段顺序不动）：

```ts
          collectionScenario:
            scenarioFromTemplate?.collectionScenario ?? profile.collectionScenario,
          ...(scenarioFromTemplate?.customScenarioLabel
            ? { customScenarioLabel: scenarioFromTemplate.customScenarioLabel }
            : {}),
```

> **双保险关系**：`:199` 的旧值 `profile.collectionScenario` 本身也已由 `handleConfirm`（`:428` = W5）按同一函数写对；这里再推导一次，是因为「组件 state 的键」与「草稿 profile」经 `persistBasicInfo`（`:137-160`）往返后**理论上可能不同源**（REQ-39 裁决 ⑬ 已在 `:158` 保留 `existing?.writingTemplateKey`，键不会丢，但 `profile.collectionScenario` 仍是上次保存时的值）。取 state 为准 ＋ profile 兜底 ⇒ 任何一条断了都不会退回错值。
>
> **`profile.collectionScenario` 不需要 `as` 断言**：`??` 左侧是 `InterviewScenario | undefined`，与右侧同类型联合后仍是合法值。

---

## 5. 探针（G1~G9 ＋ K8 修订 ＋ 回归 9 支）

### 5.1 新增 `tmp/verify-req37-scenario-map.ts`（**扩展名修正 `.mjs → .ts`，总管 2026-12-03 已认可**）

> PRD §5.1 写的 `.mjs` 应为 **`.ts`**：G4 / G5 需**直调** `src/lib/writing-rules.ts` 的 `SCENARIO_WRITING_TEMPLATE` 与 `resolveWritingTemplate`，而 import TS 模块必须走 `--experimental-strip-types`（与 `tmp/verify/verify-req14-prompts.ts` / `tmp/verify-outline-planning.ts` / `tmp/verify-req39-prompt.ts` 同法）。`tmp/register-alias.mjs` 与 `tmp/alias-loader.mjs` **已就绪，不要改**。

运行（仓库根、PowerShell）：

```powershell
node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify-req37-scenario-map.ts
```

**纪律：先红后绿。** S1 落 D1 ＋ 本文件后 → **G1~G6 绿、G7 / G8 红**（红基线，属预期，**不要**为了让探针变绿而提前改组件）；S2 后 G7 绿；S3 后 G8 绿；S4 修 K8 后 G9 绿。**一份文件一次写全 9 条**，编号与 PRD §5.1 一一对应、不重排。

> **出稿前已预演（2026-12-03，Cline）**：用临时脚本 `tmp/req37-dryrun.ts`（**不入库**）复刻 §2 模块体、直调**真实** `src/lib/writing-rules.ts`，把 G2~G6 的口径跑了一遍 —— **12 条断言全 PASS**（六键全可派生 / 未知键落 `null` / 空键落 `null` / 三条正向对账 `local_chronicle→urban_memory`·`family_memoir→family_memory`·`biography→education_memory` / 三条 `custom` round-trip 回到原键 / 三条 label 不串类）。⇒ **映射表本身已验证自洽**，DS 只需照 §5.1 落正式探针，**不要**再改断言口径或映射表。

| # | 断言 | 实现要点 |
| --- | --- | --- |
| G1 | 模块存在、导出正确、无副作用 | `existsSync(MODULE)` ＋ `/export function deriveScenarioFromTemplate/` ＋ `!/use client|useState|useEffect|fetch\(|sessionStorage/.test(mod)` |
| G2 | 六键全可派生、无多余条目、未知键落 `null` | `WRITING_TEMPLATE_KEYS.length === 6` ＋ `.every((k) => deriveScenarioFromTemplate(k) !== null)` ＋ `(mod.match(/^ {2}[a-z_]+: \{/gm) ?? []).length === 6` ＋ `deriveScenarioFromTemplate("nope" as WritingTemplateKey) === null` |
| G3 | 空键 ⇒ `null`（D5） | `deriveScenarioFromTemplate("") === null && deriveScenarioFromTemplate(undefined) === null` |
| G4 | 三个非 custom 臂与正向表**双向对账** | 硬编码期望表 `{ urban_memory: "local_chronicle", family_memory: "family_memoir", education_memory: "biography" }`：① `SCENARIO_WRITING_TEMPLATE[scenario] === key`；② `derive(key)?.collectionScenario === scenario`；③ `derive(key)?.customScenarioLabel === undefined` |
| G5 | `custom` 三臂 round-trip | `resolveWritingTemplate({ scenario: "custom", customScenarioLabel: label }).key === key`，逐条覆盖 `tibet_aid` / `enterprise_history` / `general` |
| G6 | label 不含**跨类**关键词 | `企业发展史` 不匹配 `/援藏|援派|进藏|援青|援疆/`；`援藏故事` 不匹配 `/企业|公司|集团|厂史|工厂|实业|创业/`；`通用访谈` 两者都不匹配。依据：`matchCustomTemplateKey` 的 haystack 含 label（`writing-rules.ts:149-151`） |
| G7 | 五处替换**无残留** | `count(workspace, "DEFAULT_COLLECTION_SCENARIO") === 2`（声明 `:40` ＋ 派生兜底）且 `workspace.includes("collectionScenario: DEFAULT_COLLECTION_SCENARIO") === false` |
| G8 | flow 侧建项体已改 | `count(flow, "scenarioFromTemplate?.customScenarioLabel") === 1` ＋ `flow.includes("collectionScenario: profile.collectionScenario") === false` |
| G9 | 守门面 **0 hunk** | `git("status --porcelain -- src/lib/writing-rules.ts src/lib/server src/app src/components/upload src/lib/types/outline.ts src/lib/outline-session.ts src/lib/types/project.ts src/lib/oral-history.ts") === ""`（`git()` 内含 `.trim()`，判空即可；返回值以 `ERR:` 开头一律 FAIL） |

**探针骨架**（helper 与既有 `.ts` 探针逐字同法，9 条 `check()` 按上表补全）

```ts
// REQ-37 §5.1 静态臂：写作模板 → 采集场景反向映射（G1~G9）
// 运行：node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify-req37-scenario-map.ts
// 纪律：先红后绿 —— S1 后 G1~G6 绿 / G7+G8 红（红基线）；S2 后 G7 绿；S3 后 G8 绿；S4 后 G9 绿。
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

import { deriveScenarioFromTemplate } from "@/lib/scenario-derivation";
import {
  SCENARIO_WRITING_TEMPLATE,
  WRITING_TEMPLATE_KEYS,
  resolveWritingTemplate,
  type WritingTemplateKey,
} from "@/lib/writing-rules";

const MODULE = "src/lib/scenario-derivation.ts";
const WORKSPACE = "src/components/outline/outline-plan-workspace.tsx";
const FLOW = "src/components/new-project/new-project-flow.tsx";

const read = (p: string) => (existsSync(p) ? readFileSync(p, "utf8") : "");
const count = (t: string, n: string) => (n ? t.split(n).length - 1 : 0);
const git = (args: string) => {
  try {
    return execSync(`git ${args}`, { encoding: "utf8" }).trim();
  } catch (error) {
    return `ERR:${(error as Error).message}`;
  }
};

const results: { name: string; pass: boolean }[] = [];
const check = (name: string, pass: boolean, detail = "") => {
  results.push({ name, pass });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
};

const mod = read(MODULE);
const workspace = read(WORKSPACE).replace(/\r\n/g, "\n");
const flow = read(FLOW).replace(/\r\n/g, "\n");

// ……G1~G9 逐条 check()……

const failed = results.filter((entry) => !entry.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length === 0 ? 0 : 1);
```

### 5.2 K8 修订（**必改，否则 `verify-req33-template-select` 必红**）

文件：`tmp/verify-req33-template-select.mjs`（**已跟踪**，改动须随探针笔入库）

| # | 位置 | before | after |
| --- | --- | --- | --- |
| K8-a | `:121-129` 数组 | `const REQ39_ALLOWED = [ …7 条… ];` | 数组末尾追加一条 `"src/lib/scenario-derivation.ts",`（**共 8 条**，仍逐文件精确路径、**禁通配符 / 禁目录前缀**） |
| K8-b | `:153` | `REQ39_ALLOWED.length === 7 &&` | `REQ39_ALLOWED.length === 8 &&` |
| K8-c | `:117-120` 注释块 | 「7 条一次写全（含 REQ-39 后续步骤才动的 4 条），后续不再改本文件。」 | 追加一行：`// 2026-12-03 REQ-37 修订：+1 条（src/lib/scenario-derivation.ts，新增反向映射模块）⇒ 8 条；口径修订、非回归。` |

> **只有这两处数字会红**：匹配命令是 `git status --porcelain --untracked-files=all -- src/app/api src/lib`（`:136`），新增的**未跟踪**文件同样会被报出 ⇒ `unexpected` 非空。数组改了但 `length === 7` 不改，K8 仍红；反之亦然。
>
> **定性**：**探针口径修订，不是回归**。v2.46 记的「7 条一次写全、不再改本文件」是就 REQ-39 自身而言；新批次新增 `src/lib/**` 文件必须登记，否则 K8 退化成「只要新加文件就红」的一次性断言（与 BUG-17 `D10a` 同一个坑）。**验收报告必须写明这次修订。**

### 5.3 回归 9 支（全部须复跑，留原始输出）

| # | 命令（仓库根） | 期望 | 说明 |
| --- | --- | --- | --- |
| R1 | `node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify/verify-req14-prompts.ts` | **145 / 145** | `writing-rules.ts` **0 hunk** ⇒ 必绿；这是「没碰锁定面」的硬证据 |
| R2 | `node tmp/verify-req39-outline-template.mjs` | **12 / 12** | 未选模板臂 ＋ 模板臂都应绿（本轮不动 prompt 面） |
| R3 | `node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify-req39-prompt.ts` | **17 / 17** | `collectionScenario` 不进 ark prompt 正文，只进 `resolveWritingTemplate` 入参 ⇒ **17/17 一条都不许变** |
| R4 | `node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify-outline-planning.ts` | **18 / 18** | mock 四段式；该探针只断言「引言段为纯文本并含伦理说明」，**不含**场景标签 ⇒ 文案变化不影响 |
| R5 | `node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify/verify-outline-chat.ts` | **15 / 15** | 同上 |
| R6 | `node tmp/verify-phase3.mjs` | **42 / 42** | 全链路；**需先 `npm run dev` 起服务**（首跑前等编译完成，避免假红；历史有已知抖动，重跑一次仍红才报） |
| R7 | `node tmp/verify-req33-template-select.mjs` | **10 / 10** | **必须先完成 §5.2 的 K8-a / K8-b**，否则 K8 必红；K1~K7 / K9 / K10 不受影响 |
| R8 | `node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify-bug12-sanitize.ts` | **21 / 22** | `D10a` 一次性断言**存量豁免**（与本条无关，**不得**顺手改） |
| R9 | `npx tsc --noEmit` · `npx eslint src` | tsc **0 error**；eslint **6 problems 存量不变** | 两处 type-only import ＋ 一个纯函数模块，无类型风险；若 eslint 新增告警 ⇒ 先看是否落在改动行 |

> **顺序要求**：R1~R9 在**同一工作区状态**（代码笔 ＋ 探针笔都落、未 commit 也可）下**连续跑完**并保留完整 stdout；验收报告附表逐支贴「命令 + 末尾计数」。R7 若红，**先自查 K8 两处数字**，不要动 K1~K10 其它断言。

### 5.4 人工走查（mock，5 步）

1. `npm run dev` → `/projects/new` → 填基本信息 → 选「AI 实时访谈」→ 提纲步选模板「**援藏故事类**」→ 生成提纲 → 确认并开始访谈；
2. 项目档案页「口述场景」= **援藏故事**；`storage/projects.json` 里复核 `collectionScenario: "custom"` ＋ `customScenarioLabel: "援藏故事"`，且 `collectionPlan.outline` **3 条**；
3. 换「**家族回忆录类**」重复 ① ⇒ 档案显示「**家族记忆**」，落库 `family_memory`、**无** label；
4. 重复 ① 但**不选模板**（保持「系统自动匹配（推荐）」）⇒ 档案显示「**城市记忆**」（与改前一致）；
5. **上传路径回归**：`/upload` 第 3 步手选「非遗传承」建项 ⇒ 档案显示「非遗传承」（证明 `upload/**` 未受影响）。

> 走查会写 `storage/projects.json`：**跑前备份、跑后恢复**（`git checkout -- storage/projects.json`），并把恢复结果写进验收报告（AC-14）。

---

## 6. AC-1~AC-14 对应关系（PRD §5.3 逐条落点）

| AC | 内容 | 由谁证明 |
| --- | --- | --- |
| AC-1 | 新模块存在、导出正确、无副作用 | **G1** |
| AC-2 | 六键全映射；三臂与正向表对账；`custom` 三臂 round-trip | **G2 ＋ G4 ＋ G5** |
| AC-3 | 未选模板建项 ⇒ `urban_memory`（与改前一致） | 走查 ④ ＋ `storage` 复核 ＋ **G3** |
| AC-4 | 家族回忆录类 ⇒ `family_memory`，label 为空 | 走查 ③ ＋ **G4**（`family_memory ↔ family_memoir` 对账） |
| AC-5 | 人物传记类 ⇒ `education_memory` | 走查（新增一臂）＋ **G4** |
| AC-6 | 地方史志类 ⇒ `urban_memory`（且来自映射而非巧合） | 走查（新增一臂）＋ **G7**（无残留硬编码） |
| AC-7 | 援藏故事类 ⇒ `custom` ＋「援藏故事」，接口 **200** | 走查 ①② ＋ **G5**（round-trip）＋ **G6**（不串类） |
| AC-8 | 企业发展史类 ⇒ `custom` ＋「企业发展史」，200 | 走查（新增一臂）＋ **G5 / G6** |
| AC-9 | 通用访谈类 ⇒ `custom` ＋「通用访谈」，200 | 走查（新增一臂）＋ **G5 / G6** |
| AC-10 | `collectionPlan` 随场景变化且**非空** | 走查 ② 的 `collectionPlan.outline.length === 3` ＋ 其它臂 `>= 3` |
| AC-11 | 档案「口述场景」回显 = label / 枚举中文名 | 走查 ②③④（`project-overview-panel.tsx:76-84`，该文件 **0 hunk**） |
| AC-12 | 守门面 0 hunk | **G9** |
| AC-13 | prompt 不变：未选模板臂逐字一致；选模板臂章标题数 0 | **R2 ＋ R3** |
| AC-14 | 存量项目不被改写 | 走查前后 `git diff -- storage/projects.json` 为空 |

> **AC-3~AC-11 的走查范围**：AC 表里「新增一臂」指在同一份走查里依次换模板再建一次项目；**允许合并到一次走查**（7 个模板臂全走一遍最稳），但每条都要有 `storage` 字段截图或文本摘录。**走查结束必须恢复 `storage/projects.json`**，否则 AC-14 不成立。

---

## 7. 实施序与提交口径

### 7.1 实施序（S1~S5，**单批，不许拆两批交付**）

| 步 | 内容 | 完成判据 |
| --- | --- | --- |
| **S1** | 建 D1（§2 逐字块）＋ 写 `tmp/verify-req37-scenario-map.ts` 的 G1~G9 | G1~G6 **绿**、G7 / G8 **红**（红基线，留输出）；G9 此时应**红**（两个组件还没改） |
| **S2** | 改 W1~W7（§3） | G7 转绿；R2 / R3 仍绿 |
| **S3** | 改 F1~F3（§4） | G8 转绿 |
| **S4** | 修 K8 三处（§5.2）＋ 跑 R7 ＋ 跑 G9 | 探针 **9/9**；R7 **10/10** |
| **S5** | 跑 R1~R9 全量 ＋ 人工走查 5 步 ＋ 回报 | 回归表全绿（或差异有据）＋ 走查全对 ＋ `storage` 已恢复 |

> **禁止**：先改组件再写探针（会失去「先红后绿」证据）；或一次把 3 个文件全改完再补探针 —— **验收报告要贴红基线**。

### 7.2 提交口径（**三笔**，顺序不可换）

| 笔 | 提交信息（英文，照抄） | 内容 | 命令 |
| --- | --- | --- | --- |
| **笔 1 · 代码** | `feat(REQ-37): derive collection scenario from writing template` | `src/lib/scenario-derivation.ts`（新增）· `outline-plan-workspace.tsx` · `new-project-flow.tsx` —— **只 3 个 `src/` 文件，不含 `tmp/`** | `git add -A -- src/` 后核对 `git status --short` 只 3 条再 commit |
| **笔 2 · 探针** | `test(REQ-37): add G1-G9 scenario map arms, extend K8 whitelist to 8` | `tmp/verify-req37-scenario-map.ts`（新增，**须 `git add -f`**：`tmp/` 在 `.gitignore:54`）＋ `tmp/verify-req33-template-select.mjs`（**已跟踪**，K8 三处修订） | `git add -f -- "tmp/verify-req37*"; git add -- "tmp/verify-req33*"; git commit …` |
| **笔 3 · 文档** | 由 **Cline** 出（登记表 v2.48 ＋ `docs/tasks/REQ-37-验收报告.md`） | **DS 不碰 `docs/`**；DS 只需把 §9 的证据交给 Cline | — |

> **`git add -f` 的依据**：`tmp/` 虽被忽略，但仓库**已有 5 个探针被跟踪**（`tmp/verify-req33-template-select.mjs` / `tmp/verify-req39-outline-template.mjs` / `tmp/verify-phase3.mjs` / `tmp/cdp-req13-outline.mjs` / `tmp/verify/verify-req14-prompts.ts`）⇒ 探针入库是本仓库既有惯例；且 K8 修订所在文件本来就已跟踪，**必须**入库，否则 CI 侧口径与仓库不一致。
> **新探针入库方式已裁决（总管 2026-12-03）**：`git add -f` **入库**，与 REQ-39 同口径 —— 探针是**验收证据**，仓库已有 5 个被跟踪探针（见上）。⇒ **笔 2 必须同时包含新探针 `tmp/verify-req37-scenario-map.ts` 与 K8 修订**，**不许**只入库 K8 那一支。
> **提交前门禁**：R1~R9 **全绿**才允许 commit；`git status --short` 里**不得**出现 `storage/`、`docs/`、`package*.json`、`globals.css`。

---

## 8. 死分支澄清：W6 / W7 **不需要验证**

`handleSkip`（`:444-466`）与 `handleEnterAiInterview`（`:470-…`）**只在非 embedded 页面渲染** —— 两个按钮分别被 `:605-609` / `:617-621` 的 `{embedded ? null : ( … )}` 屏蔽；而那个页面（`/outline` 独立页）的 `writingTemplateKey` **恒为空串**：

- 组件内该值只来自 props，默认值 `""`（`:134`）；
- 组件内部**没有任何 setter** —— 写作模板控件 `<WritingTemplateSelect>` 在 `new-project-flow.tsx:306`，**在本组件之外**；`:122` 的注释原文即：「由 `new-project-flow` 的 `WritingTemplateSelect` 下传；本组件只读，不提供切换 UI。」

⇒ `deriveScenarioFromTemplate("")` 返回 `null` ⇒ `scenarioInput === DEFAULT_COLLECTION_SCENARIO`（`"urban_memory"`），W7 的 label 展开**永不触发** ⇒ **运行时与改前逐位等价**。

因此：

1. W6 / W7 **只做文本替换**，目的是让「5 处硬编码全部清零」（G7 计数）；
2. **不需要**任何运行时验证、**不需要**走查 `/outline` 页、**不需要**为它们造行为臂、**不需要**截图；
3. 若替换后这两处出现**任何**运行时差异 ⇒ 说明改错了（多半是把 `scenarioInput` 写成了别的表达式，或误改了 `:457` 的 `""` 实参），**立即回报**；
4. **live 改动面只有 W3（`:278`）、W4（`:360`）、W5（`:428`）＋ F3（`new-project-flow.tsx:199`）** —— 走查只需覆盖「AI 访谈 + 提纲步」这一条入口链。

---

## 9. 回报格式（改完一次性交齐）

按下列 8 条逐条给，**一条不缺**：

1. `git status --short`（应只有 **3 个 `src/` 文件 ＋ 2 个 `tmp/` 探针文件**）；
2. `git diff --stat`（实测值；预计 `3 files changed, ~+71 −6`）；
3. 新探针输出**全文两次**：第一次 S1 后的**红基线**（G1~G6 PASS、G7/G8/G9 FAIL）、最后一次 **9/9 passed**；
4. R1~R9 各支**末尾计数行**（如 `145/145 passed`）＋ 跑测时的 `HEAD` 与是否 commit 状态；
5. 走查 5 步每步的 `storage` 字段摘录：`collectionScenario` / `customScenarioLabel` / `collectionPlan.outline.length`（7 个模板臂全走则按臂列）；
6. `git diff -- storage/projects.json` 为空的证据（走查后恢复）；
7. **与 PRD 的偏差**：逐条列（本单已声明的两处口径修正 = 探针扩展名 `.ts`、行数基线 1100/354，**不算**偏差）；**无偏差也要写「无」**；
8. 三笔 commit hash（笔 1 / 笔 2；笔 3 由 Cline 出，不需 DS 提供）。

> 回报后由 **Cline 复核 → 出验收报告 ＋ 登记表 v2.48**，再报总管终审。






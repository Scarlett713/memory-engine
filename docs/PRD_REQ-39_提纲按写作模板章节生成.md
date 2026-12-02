# PRD_REQ-39 AI 提纲生成按所选写作模板的章节目录反向打通

## 表头

| 编号 | 标题 | 来源 | 优先级 | 状态 | 方案 | 关联需求 |
| --- | --- | --- | --- | --- | --- | --- |
| REQ-39 | AI 提纲生成按所选写作模板的章节目录反向打通 | 总管 2026-12-02 裁定立号（**用户选 D：反向打通，不是脱钩**） | P2 | PRD 已出（待排期） | 方案 D：把写作模板的章节骨架注入提纲 prompt，作为「覆盖维度」；提纲本体仍是四段式 | REQ-31（模板内核）· REQ-32（项目级字段）· REQ-33（建项 UI 入口）· REQ-14（提纲生成链路）· UI-27（提纲格式硬约束）· UI-28（题量收敛，未闭环）· REQ-37（`custom → biography` 死项，**另批**） |

> **编号说明**：登记表 v2.44 的「下一可用号」为 `UI-34 / BUG-19 / REQ-37`，其中 REQ-37 已被记录为「`SCENARIO_WRITING_TEMPLATE.custom` 死项清理」候选，REQ-38 未登记。本条按总管指派取 **REQ-39**，水位由总管复核；REQ-37 **不并入**本条（理由见 §0-D7）。
>
> **修订记录**：**2026-12-02** · 总管追认裁决 ⑫ ⇒ §3.4 行 8 与 §3.6-2 的「两处条件展开」更正为**三处**（补 `handleEnterAiInterview` 的 `POST /api/projects/ai-interview` 建项体），AC-10 明确「所有建项路径都带键、各带各来源」。原措辞属**文档缺陷**（漏点名一条建项路径），功能口径未变，`0 hunk` 面与 D1–D7 裁决均不受影响。

---

## 0. 结论摘要（裁决先行）

| 编号 | 裁决点 | 结论 | 一句话理由 |
| --- | --- | --- | --- |
| D1 | 打通方向 | **模板章节目录 → 提纲的「覆盖维度」**，提纲本体**不出现章标题** | UI-27 / 08 表 1 已把提纲钉成四段式（唯一 `#` 标题 / 引言段 / `1、` 编号问题 / 落款），探针 `tmp/cdp-req13-outline.mjs:263` 硬断言 `titleCount === 1 && sectionCount === 0`；加 `##` 章节会直接打红 |
| D2 | 入参通路 | **前端显式传 `writingTemplateKey`**，服务端不按 `projectId` 查库 | 提纲生成发生在**建项之前**，此时没有 `projectId`；且 AI 访谈项目的 `collectionScenario` 恒为 `DEFAULT_COLLECTION_SCENARIO`（`outline-plan-workspace.tsx:38`），服务端无法从场景反推用户所选模板 |
| D3 | 缺省 / 非法键 | **忽略并回落**，不返 400 | 与 `outline/generate:56-60` · `outline/chat:91-95` 对 `collectionScenario` 的「非法值静默回落」口径一致；与 REQ-32 的 400 不同面（那是**建档数据**，这是**生成参数**）。另可避免旧前端在模板键被裁撤后整条提纲生成 400 |
| D4 | 题量与分组 | 模板存在时按章节顺序成组，**每章 ≥2 题、全篇 8–12 题** | 5 章 → 2×5=10；3 章（`general`）→ 2/3/3=8。既守 `cdp-req13-outline.mjs:263` 的 `questionCount >= 5`，又不撞 `CHECKLIST_MAX_ITEMS = 40` 的静默截断（`interview-prompt.ts:17`） |
| D5 | 换模板后的提纲 | **不自动重生成**；出提示条 + 「按当前模板重新生成」，点击复用既有覆盖确认 | `handleGenerate`（`:231-242`）已有的确认弹窗正是为「不静默覆盖用户编辑与对话历史」而设；自动重排会绕过它 |
| D6 | 会话持久化 | `StoredOutlineSession` 增**可选** `writingTemplateKey` | 不持久化则 route↔outline 往返 / 刷新后模板归零，而建项仍带「当前 state」⇒ 提纲维度与成稿章节不一致，「打通」落空 |
| D7 | REQ-37 是否并入 | **不并入**，独立小批 | REQ-39 只**读**消费 `resolveWritingTemplate`，不触碰 `SCENARIO_WRITING_TEMPLATE:107`；REQ-37 要删死项并连带改写 REQ-14 探针 4 条预期，合并会把「打通」与「清死项」塞进同一 diff，扩大 145 条硬门禁的回归面 |
| D8 | mock provider | **同批适配**（建议） | 不做则 `LLM_PROVIDER=mock` 演示链路看不到模板效果，离线验收也无法断言分组；代价约 +15 行（`mock-llm-provider.ts:45-74`） |
| D9 | 上传路径 | **0 改动** | `interview-upload-form.tsx` 无 AI 提纲生成，模板键在建项第 3 步独立选择并已随 `POST /api/projects` 提交（REQ-33 已交付） |

---

## 1. 现状扫描（只读，2026-12-02 工作区水位）

### 1.1 提纲生成链路（**当前 0 处模板感知**）

```
OutlinePlanWorkspace.handleGenerate  (outline-plan-workspace.tsx:248-262)
  → POST /api/outline/generate       (generate/route.ts:11-20 请求体 · :62-77 调 provider)
      → LlmProvider.generateInterviewOutline(input: LlmOutlineChatInput)
          (types.ts:60-65；profile 六字段 + currentOutline + planningContext)
          → ark prompt 规则 1~11         (ark-llm-provider.ts:411-462)
          → mock buildOutlineMarkdown   (mock-llm-provider.ts:45-74)
```

- 请求体字段（两个 route 逐字相同）：`subject / topic / institution / researchFocus / collectionScenario / events / timePoints / ethicsNotes` —— **无 `writingTemplateKey`**。
- `LlmOutlineChatInput` = `messages / profile / currentOutline / planningContext?` —— **无模板字段**。
- ark 规则 4~9 已把「四段式 + 禁 `##` + 禁 bullet + 禁粗体」写死（`:446-451`）；规则 8 更明确「Do not group the questions under section headings」（`:450`）——**这是 D1 的直接约束来源**。
- `chat` 链路（多轮细化）与 `generate` 共用 `generateInterviewOutline`，故两处必须同时补参数，否则「先按模板生成、再对话改写」会丢模板。

### 1.2 模板侧现状（模板内核齐全，只差「提纲侧消费」）

- 模板库：`writing-rules.ts:35-105` 的 `OUTLINE_WRITING_TEMPLATES`（6 键，章标题逐字）；
- 解析器：`resolveWritingTemplate`（`:140-157`）优先级 = **显式 `templateKey`** > 场景映射（`:111-108`）> `custom` 关键词兜底（`:111-117`）> `FALLBACK_WRITING_TEMPLATE_KEY = "general"`（`:109`）；
- 键白名单：`isWritingTemplateKey` / `WRITING_TEMPLATE_KEYS`（`:258-268`）；
- 现有唯一消费者：**成稿整理链** `process-project.ts:93` → `buildWritingRulesForProject(project)`（`:239-256`，读 `project.writingTemplateKey`）。

**章节骨架清单（逐字取自 `writing-rules.ts`）**

| key | 名称 | 章数 | 章节 |
| --- | --- | --- | --- |
| `tibet_aid` | 援藏故事类 | 5 | 一、进藏背景与初心 / 二、岗位工作与实绩 / 三、典型事迹与故事 / 四、高原生活与感悟 / 五、精神传承与寄语 |
| `local_chronicle` | 地方史志类 | 5 | 一、地域概况与历史沿革 / 二、重大事件与时代变迁 / 三、民俗风物与文化传承 / 四、地方发展与建设成就 / 五、亲历者感悟与记忆 |
| `enterprise_history` | 企业发展史类 | 5 | 一、创业背景与创立历程 / 二、核心发展阶段与关键决策 / 三、产品/业务与市场拓展 / 四、企业文化与团队建设 / 五、未来展望与经验总结 |
| `biography` | 人物传记类 | 5 | 一、生平履历与成长背景 / 二、关键人生节点与抉择 / 三、主要成就与贡献 / 四、人际交往与个人特质 / 五、人生感悟与寄语 |
| `family_memoir` | 家族回忆录类 | 5 | 一、家族渊源与迁徙历程 / 二、家族成员与代际脉络 / 三、家族重要往事与节点 / 四、家风家训与传承故事 / 五、家族记忆与情感寄语 |
| `general` | 通用访谈类 | 3 | 一、背景与缘起 / 二、主要经历与关键事实 / 三、认识、评价与展望 |

### 1.3 现存的三处「弱关联」（都不构成打通）

1. **REQ-33 把模板卡片放在 AI 提纲步**：`new-project-flow.tsx:295-302` 渲染 `<WritingTemplateSelect id="writing-template-key" framed …/>`，在 `OutlinePlanWorkspace` **之外**；选择结果只活在 `new-project-flow` 的 React state（`:72-75`），**不下传**工作台，也不进任何提纲请求。
2. **提纲链路硬编码场景**：`outline-plan-workspace.tsx:258` / `:337` 恒发 `collectionScenario: DEFAULT_COLLECTION_SCENARIO`（`:38` = `urban_memory`）⇒ 即便模板侧有场景映射，提纲侧也永远只可能是 `local_chronicle`，属于「半脱钩」。
3. **成稿侧另有一套提纲**：项目详情 / 导出按 `scenarioTemplateMap` + `buildCollectionPlan`（`oral-history.ts`）生成「访谈提纲」，与 AI 提纲步的 markdown **不是同一份数据**，也不读 `writingTemplateKey`。本需求**不合并这两套**（见 §8）。

### 1.4 五问五答（本轮扫描结论）

| # | 问题 | 结论与证据 |
| --- | --- | --- |
| Q1 | 提纲生成入参是否含 `writingTemplateKey`？ | **否**。`generate/route.ts:11-20` · `chat/route.ts:17-28` · `types.ts:60-65` 全库 **0 命中** |
| Q2 | 提纲 prompt 是否有模板分支？ | **否**。`ark-llm-provider.ts:411-462` 规则 1~11 固定四段式，无章节概念；mock `:45-74` 亦然 |
| Q3 | 模板选择在哪里、何时可用？ | 两处：AI 提纲步（`new-project-flow.tsx:297-302`，本需求落点）与上传第 3 步（`interview-upload-form.tsx`，本需求 0 改动）；均为 `useState<WritingTemplateSelection>("")`，空串 = 「系统自动匹配（推荐）」（`writing-template-select.tsx:29`），**不发键** |
| Q4 | 场景映射与兜底现状？ | `custom → biography`（`writing-rules.ts:107`）实际**不可达**（`custom` 分支先走关键词兜底 `:151-153`），即 REQ-37 死项；兜底键为 `general`（`:109`）。与本需求**不冲突**：显式键优先级最高（`:143-149`） |
| Q5 | 打通的最小改动面？ | **9 个文件**：2 route + provider 类型 + ark prompt + mock + `types/outline.ts` + `outline-session.ts` + 2 组件（详见 §3.4）。`writing-rules.ts` **0 hunk**（只读消费） |

## 2. 目标形态（用户可见的效果）

### 2.1 提纲本体：**格式不变，内容按章节成组**

选 `family_memoir（家族回忆录类）` 后生成（示意，非逐字验收稿）：

```
# 陈秀兰访谈提纲

非常感谢您接受我们的访谈。本次访谈围绕“老城厢家族记忆”展开……

1、您的家族最早是从哪里迁到上海的？长辈们怎么讲述这段迁徙？
2、迁来之后，家族最初落脚在什么地方？当时的居住条件如何？
3、您能依次讲讲家里几代人的经历和彼此的关系吗？
4、家族里有没有哪一年发生的变故，让所有人都记得？
……
9、家里的规矩、习惯或老话，是怎么一代代传下来的？
10、回看这些家族往事，您最希望后人记住什么？

口述史课题组
日期待补
```

- 唯一 `#` 标题、一段引言、`1、` 编号问题、两行落款 —— **与改动前逐字同构**；
- 变化的只有**问题内容与顺序**：第 1~2 题落在「家族渊源与迁徙」、第 3~4 题落在「成员与代际」……依次覆盖 5 章；
- **不出现** `一、家族渊源与迁徙历程` 这类章标题（那是成稿的章节，不是提纲的）。

### 2.2 UI 回显：只在工作台上方一条提示，不进提纲正文

- 模板未变更：不显示任何新增元素（与现状零差别）。
- 已生成提纲后改了模板：工作台顶部出现提示条
  「写作模板已改为「家族回忆录类（5 章）」，当前提纲尚未按该模板重排。」
  ＋ 按钮「按当前模板重新生成」（点击走既有覆盖确认 `:231-242`）。
- 模板为空（系统自动匹配）：不显示提示条。

> **为什么提示条不做进提纲正文**：正文任何附加说明都会破坏四段式（规则 11 明确「Never append a change log, an edit summary or an extra section」，`:453`）。

---

## 3. 契约、prompt 与落点

### 3.1 HTTP 请求契约（两个 route 同形）

`src/app/api/outline/generate/route.ts:11-20`、`src/app/api/outline/chat/route.ts:17-28`：

```ts
type OutlineGenerateRequest = {
  // …既有 8 字段…
  /** REQ-39：用户所选写作模板键；缺省 / 空串 = 未指定（按采集场景派生） */
  writingTemplateKey?: string;
};
```

归一化（两个 route 各一份，与 `ai-interview/route.ts:127-140` 的**校验方式**一致、**处置方式**不同）：

```ts
import { isWritingTemplateKey } from "@/lib/writing-rules";
// ……
// REQ-39 D3：非法 / 缺省 / 空串一律按「未指定」处理，不 400（生成参数，不是建档数据）。
const writingTemplateKey = isWritingTemplateKey(payload.writingTemplateKey)
  ? payload.writingTemplateKey
  : undefined;
```

透传：

```ts
const result = await getLlmProvider().generateInterviewOutline({
  // …既有字段…
  ...(writingTemplateKey ? { writingTemplateKey } : {}),
});
```

> **不发空串**：与 REQ-33 的 `...(writingTemplateKey ? { writingTemplateKey } : {})` 逐字同法（`tmp/verify-req33-template-select.mjs:68` 的 K4 已被探针锁定），避免出现「显式空键」这种第三种语义。

### 3.2 provider 入参

`src/lib/providers/llm/types.ts:60-65`：

```ts
export type LlmOutlineChatInput = {
  messages: OutlineChatMessage[];
  profile: OutlineProjectProfile;
  currentOutline: string;
  planningContext?: OutlinePlanningContext;
  /** REQ-39：显式写作模板键；缺省 = 未指定（provider 侧不派生、不落库） */
  writingTemplateKey?: WritingTemplateKey;
};
```

- 需要新增 `import type { WritingTemplateKey } from "@/lib/types/project";`（`types.ts` 目前只 import outline 类型，无循环依赖：`types/project.ts` 是叶子）。
- `LlmProvider` 接口签名**不变**（只是入参类型多一个可选字段）⇒ `interview-prompt` 等其它调用点 0 改动。

### 3.3 ark prompt 变更（**条件注入，缺省 prompt 逐字不变**）

`src/lib/providers/llm/ark-llm-provider.ts`：

1. 顶部 import：`import { resolveWritingTemplate } from "@/lib/writing-rules";`
2. `generateInterviewOutline` 内、拼 prompt 之前：

```ts
// REQ-39：只有显式键才解析模板；未选模板时 prompt 与改动前逐字一致（回归安全）。
const writingTemplate = input.writingTemplateKey
  ? resolveWritingTemplate({
      scenario: profile.collectionScenario,
      projectName: profile.projectName,
      researchFocus: profile.researchFocus,
      templateKey: input.writingTemplateKey,
    })
  : null;
```

3. 规则区**末尾追加**（仅 `writingTemplate` 非空时 push）：

```
"12. A writing template is supplied below. Its chapter list defines the coverage dimensions of this interview: allocate the numbered questions to those dimensions in the given chapter order, at least two questions per chapter, and keep the whole list within 8 to 12 questions. Consecutive questions should follow the chapter order. Never print the chapter titles, their 「一、」 numbering, or any section heading in the outline — rules 4 to 11 stay in force unchanged, and the outline must remain the four-part document described in rule 4."
```

4. 在 `"Current profile:"` **之前**追加（同样条件）：

```
"Writing template (coverage dimensions only — never print these titles in the outline):",
JSON.stringify({ name: writingTemplate.name, chapters: writingTemplate.chapters }),
```

**不改动的内容（硬约束）**：规则 4~11 原文逐字保留（尤其 4 的四段式、6 的 `1、` 编号、7 的禁 `##`/bullet/bold、8 的禁小标题、11 的「不追加变更说明」），JSON 形状示例、`Current profile` / `Planning context` / `Current outline draft` / `Conversation history` 四段顺序不变。

**为什么用「条件注入」而不是无条件加一段**：`tmp/cdp-req13-outline.mjs` 走真实模型断言 `titleCount === 1 && sectionCount === 0 && questionCount >= 5`（`:263`），未选模板的路径（含探针与存量用户）prompt 必须不变，才能保证该臂零回退。

### 3.4 文件级落点表（9 个生产文件）

| # | 文件 | 位置（当前水位） | 改什么 |
| --- | --- | --- | --- |
| 1 | `src/app/api/outline/generate/route.ts` | `:6` import · `:11-20` 类型 · `:56-60` 之后归一化 · `:62-77` 透传 | 新增可选键 + `isWritingTemplateKey` 守卫 + 条件展开透传 |
| 2 | `src/app/api/outline/chat/route.ts` | `:10` import · `:17-28` 类型 · `:91-95` 之后归一化 · `:97-112` 透传 | 同上（两 route 保持同形） |
| 3 | `src/lib/providers/llm/types.ts` | `:60-65` | `LlmOutlineChatInput` 增可选 `writingTemplateKey` |
| 4 | `src/lib/providers/llm/ark-llm-provider.ts` | `:1-20` import · `:411-462` prompt | 条件解析模板 + 规则 12 + 模板段 |
| 5 | `src/lib/providers/llm/mock-llm-provider.ts` | `:45-74` `buildOutlineMarkdown` | 有模板键时按章节成组出题（每章 2 题） |
| 6 | `src/lib/types/outline.ts` | `:42-48` `StoredOutlineSession` | 增可选 `writingTemplateKey?: WritingTemplateKey` |
| 7 | `src/lib/outline-session.ts` | `:104-128` 空会话 / 归一化 · `:146-170` 保存 | 保存函数加第 3 个可选参数；`normalizeOutlineSession` 用 `isWritingTemplateKey` 过滤非法值 |
| 8 | `src/components/outline/outline-plan-workspace.tsx` | `:78-122` props · `:252-262` generate 体 · `:329-341` chat 体 · `:450-459` AI 访谈建项体 · `:397-404` 保存 · 工作台顶部提示条 | 新增 `writingTemplateKey` prop、**三处**条件展开（generate / chat / `POST /api/projects/ai-interview`）、保存时带键、提示条 + 「重新生成」 |
| 9 | `src/components/new-project/new-project-flow.tsx` | `:72-75` state · `:85-93` 回填 · `:144-150` `persistBasicInfo` · `:303-308` 传 prop | 点击「AI 实时访谈」时从草稿恢复模板键；mount effect 回填；`persistBasicInfo` 保存时**保留**键；给工作台下传 prop |

**0 hunk 面（守门）**：`src/lib/writing-rules.ts`（REQ-14 探针锁定面）· `src/lib/server/process-project.ts`（探针 `:526` 硬断言）· `src/app/api/projects/**` · `src/lib/server/project-store.ts` · `src/components/upload/interview-upload-form.tsx` · `src/lib/server/project-export.ts`（REQ-25 面）。

> **修订（2026-12-02，总管追认）**：本表行 8 原写「两处条件展开」，**漏点名 `handleEnterAiInterview`（`:437-478`）这条建项路径**。现更正为**三处**（generate / chat / ai-interview），并要求静态臂以 `spread=3` 硬断言。
> **可达性补正（同日核查）**：该函数只在非 `embedded` 时出现，而「进入 AI 访谈」按钮（`:583-604`）被 `{embedded ? null : …}` 包住、本仓唯一挂载 `new-project-flow.tsx:303` **恒传 `embedded`** ⇒ 该分支**当前不可达**（与 §3.5「跳过」分支同口径）。**AC-10 的活路径是嵌入流程的 `new-project-flow.tsx:156-195` `createAiInterviewProject()`，其 `:193` 自 REQ-33（`17071d8`）起已带条件展开** ⇒ 本条对工作台的第三处展开属**一致性补全 ＋ 静态臂锚点**（防止将来恢复独立页挂载时退化成 R6），**不是修一条用户可点的活缺陷**。上传路径的 `POST /api/projects` 不在本条内（带的是 `interview-upload-form` 自己的 REQ-33 选择，见 AC-10 **末段**）。

### 3.5 会话持久化（4 处调用：3 处须补传 ＋ 1 处刻意清空 / 1 个读点）

`saveOutlineDraftToSession(markdown, profile?, writingTemplateKey?)` 是**整体覆盖**语义（`outline-session.ts:155-161` 从 `createEmptyOutlineSession()` 重建）⇒ 3 个写点必须显式补传，否则键会被静默清空（第 4 处 `route-chooser.tsx:32` 刻意不传 = 主动清空）：

| 写点 | 现状 | 改法 |
| --- | --- | --- |
| `outline-plan-workspace.tsx:397-404`（确认提纲） | 2 参 | 补第 3 参 `writingTemplateKey` |
| `outline-plan-workspace.tsx:418-425`（跳过，非 embedded 死分支） | 2 参 | 补 `""`（明确不发键）；该分支 `{embedded ? null : …}`（`:571` / `:583`）在本仓不可达，**仅一致性改动** |
| `new-project-flow.tsx:144-150`（`persistBasicInfo`） | 2 参 | 补 `existing?.writingTemplateKey`（**保留**，不覆盖） |
| `route-chooser.tsx:32`（选上传时清空提纲） | 2 参 | **不改**：第 3 参缺省 = undefined ⇒ 键随草稿一并清空；上传路径的模板由第 3 步独立选择（REQ-33），刻意不继承 |

读点（必须写在事件 / effect 里，**不得在渲染期读**，BUG-16 hydration 陷阱见 `new-project-flow.tsx:72-73`）：

- AI 路径：`onSelectAi` 的点击处理里与 `outlineSeed` 同处恢复
  `setWritingTemplateKey(readOutlineDraftSession()?.writingTemplateKey ?? "")`；
- 冷启动：既有 mount effect（`:77-104`）内一并回填模板键（仅 `initialStep === "route" | "outline"` 分支，与 BUG-10 同范围）。

`normalizeOutlineSession` / `readOutlineDraftSession` 对存量草稿（无该键）返回 `undefined` ⇒ 前端回落 `""`，**向后兼容、不写默认模板**（与 REQ-32「禁止补默认值」同口径）。

### 3.6 前端交互细节

1. **props**：`OutlinePlanWorkspaceProps` 增
   `writingTemplateKey?: WritingTemplateSelection`（默认 `""`，类型 import 自 `@/components/ui/writing-template-select` —— 该文件已导出 `WritingTemplateSelection`，不新增类型源）。
2. **请求**：`/api/outline/generate`（`:252-262`）、`/api/outline/chat`（`:329-341`）、`POST /api/projects/ai-interview`（`:450-459`，建项）**三处**各加一行条件展开；`handleGenerate` / `handleChat` / `handleEnterAiInterview` 直接读 prop，无需新增依赖。**三处缺一不可**（第三处是 AC-10 的建项透传，静态臂以 `spread=3` 断言）。
3. **提示条状态**：`const [appliedTemplateKey, setAppliedTemplateKey] = useState<WritingTemplateSelection>(initialMarkdown?.trim() ? (writingTemplateKey ?? "") : "")`；
   - `handleGenerate` 成功后 `setAppliedTemplateKey(writingTemplateKey ?? "")`；`handleChat` 成功后同样（对话改写沿用当前键）；
   - 显示条件：`markdown.trim() && appliedTemplateKey !== (writingTemplateKey ?? "")`；
   - 按钮固定文案「按当前模板重新生成」→ `void handleGenerate()`（覆盖确认由既有逻辑负责）。
4. **不新增**：不加新的按钮位、不改两阶段布局（UI-24）、不改右栏标题（UI-25）、不改表单字段（UI-29）。

---

## 4. 兜底、边界与「不做什么」

### 4.1 兜底层级（自外向内）

1. **前端未选模板** → 不发键 → route 不归一化 → provider 不开模板分支 → **prompt 与改动前逐字一致**（现状行为 100% 保留）。
2. **前端发了非法键**（旧缓存 / 手工改请求） → `isWritingTemplateKey` false → 视同未选；前端 select 的 `value` 若不在 options 内，`normalizeOutlineSession` 已把草稿里的键过滤掉。
3. **provider 收到合法键但模板被裁撤**（未来） → `resolveWritingTemplate` 内 `OUTLINE_WRITING_TEMPLATES[templateKey]` 为 `undefined` ⇒ 回落场景链（`:143-149`）。
4. **LLM 失败 / degraded** → 仍走 `buildFallbackMarkdown`（`:62-76`，16 行通用模板、4 题）——**兜底提纲不体现模板**，属已知接受项（提示条仍在，用户可重试）。

### 4.2 与「场景」的关系（消除半脱钩，不加新分支）

- 显式键优先级最高，`DEFAULT_COLLECTION_SCENARIO` 只在**未指定**时起作用 ⇒ 「提纲恒发 `urban_memory`」不再是问题（那正是现状半脱钩的第 2 条）。
- **不改** `outline-plan-workspace.tsx:258` / `:337` 的 `collectionScenario`：它仍是画像字段与兜底依据，`profile.collectionScenario` 同时喂给模板解析（`custom` 关键词兜底也要用 `projectName` / `researchFocus`）。

### 4.3 明确不做（防范围外溢）

| 不做 | 理由 |
| --- | --- |
| 提纲里出现章标题 / `##` 分节 | UI-27 + 08 表 1 + 探针硬断言；见 D1 |
| 改 `src/lib/writing-rules.ts`（模板库 / 映射 / 规则文本） | REQ-14 探针 145 条锁定面；REQ-31 / REQ-32 亦明令 0 hunk |
| 改导出排版（`project-export.ts`） | REQ-25 面，章标题识别不受影响（模板字面未变） |
| 模板快照写入项目档案 / `versionHistory` | 与 REQ-32「模板快照不做、不预立号」保持一致 |
| 合并「成稿侧提纲」（`buildCollectionPlan`）与 AI 提纲 | 两套数据面不同（一份是 markdown 草稿、一份是采集计划结构），合并属独立需求 |
| 改上传页 / 上传路径建项 | D9 |
| 按模板改引言段 / 落款内容 | 四段式口径统一，模板只作用于「问什么、按什么顺序问」 |
| 题量收敛到 8 题以下或 40 题以上 | UI-28 未闭环，`CHECKLIST_MAX_ITEMS = 40` 硬截断 |

---

## 5. 探针与验收

### 5.1 新增探针（放 `tmp/`，`.gitignore` 覆盖，不入库）

**A. 静态臂 `tmp/verify-req39-outline-template.mjs`**

| 组 | 断言 |
| --- | --- |
| S1 | 两个 outline route 均含 `isWritingTemplateKey`，且 `generateInterviewOutline({…})` 调用体含 `writingTemplateKey` |
| S2 | `LlmOutlineChatInput` 含 `writingTemplateKey?: WritingTemplateKey` |
| S3 | `ark-llm-provider.ts` prompt 含规则 12 首句与 `Writing template (coverage dimensions only`；且规则 4/7/8/11 四条原文**逐字未改**（子串比对） |
| S4 | `ark-llm-provider.ts` / 两个 route **0 处**硬编码章标题（`一、` + 任一章节字面），模板字面唯一真值源仍是 `writing-rules.ts` |
| S5 | `git diff --stat -- src/lib/writing-rules.ts` 为空；`-- src/lib/server/process-project.ts` 为空；`-- src/components/upload` 为空 |
| S6 | `outline-plan-workspace.tsx` 恰 2 处 `...(writingTemplateKey ? { writingTemplateKey } : {})`（generate / chat） |
| S7 | `saveOutlineDraftToSession(` 调用 4 处：2 处带第 3 参（workspace confirm + flow `persistBasicInfo`）、`route-chooser` 与（死分支）skip 各按 §3.5 口径 |
| S8 | 前端两处 payload 均无裸 `writingTemplateKey: ""`（空串不得发送） |

**B. 运行时臂 `tmp/verify-req39-prompt.ts`（stub `fetch`，零外部调用）**

1. 用 `resolveWritingTemplate` 对 6 个键逐一取出 `name` / `chapters`；
2. 构造 ark provider（替换 `requestOutputText` 或 stub `globalThis.fetch`），调用
   `generateInterviewOutline({ …, writingTemplateKey: key })`；
3. 断言捕获到的 prompt：含 `name` 与**全部**章标题逐字；含规则 12；**不含** `##`；`profile` / `planningContext` 段仍在；
4. 对照臂：不传键 ⇒ prompt 与「改动前快照」逐字相同（快照存 `tmp/_req39-baseline-prompt.txt`，由改动前一次性生成）；
5. `mock-llm-provider` 臂：`writingTemplateKey: "family_memoir"` ⇒ 题数 = 10、按章成组；`general` ⇒ 6 题（若采纳 D8）。

### 5.2 既有探针回归（全部须复跑）

| 探针 | 基线 | 预期 |
| --- | --- | --- |
| `tmp/verify/verify-req14-prompts.ts` | **145/145** | 不回退（`writing-rules.ts` 0 hunk ⇒ 应逐条不变） |
| `tmp/verify-req25-export-format.mjs` | **31/31** | 不回退 |
| `tmp/verify-outline-planning.ts` | **18/18** | 不回退（新字段可选，旧请求体照常） |
| `tmp/verify/verify-outline-chat.ts` | **15/15** | 不回退 |
| `tmp/verify-phase3.mjs` | **42/42** | 不回退 |
| `tmp/verify-req33-template-select.mjs` | **10/10** | **K8 必须修订**（见 5.3） |
| `tmp/cdp-req13-outline.mjs` | 23 项（真模型） | 未选模板路径零变化 ⇒ 应仍绿；若真模型抖动按既有惯例复跑判定 |

### 5.3 REQ-33 探针 K8 的必然冲突与处置（**本 PRD 裁决：改白名单**）

`tmp/verify-req33-template-select.mjs:117-123` 的 K8 断言
`git status --porcelain -- src/app/api src/lib` 为空 —— 本需求**必然**改 `src/app/api/outline/**` 与 `src/lib/**`，该臂必红。

- **处置**：K8 由「全量零改动」改为「**排除 REQ-39 白名单**后的零改动」：允许
  `src/app/api/outline/generate/route.ts` · `src/app/api/outline/chat/route.ts` ·
  `src/lib/providers/llm/{types,ark-llm-provider,mock-llm-provider}.ts` ·
  `src/lib/types/outline.ts` · `src/lib/outline-session.ts`，其余仍须为空。
- **保留原意**：K8 的目的是守「REQ-33 自身零服务端改动」，白名单化后该语义仍在。
- **不选**「把 K8 标成跨批必红」：那会让 REQ-33 失去守门价值，且与 BUG-17 的预存红单混流。

### 5.4 验收用例（AC，逐条可测）

| 编号 | 用例 | 通过判据 |
| --- | --- | --- |
| AC-1 | 选 `family_memoir` 生成 | 题数 10；`#` 恰 1、`##` 恰 0、`**` 0、`- ` 0；`1、`~`10、` 连续；相邻 2 题同属一章维度 |
| AC-2 | 选 `general`（3 章）生成 | 题数 ≥6 且 ≤12；每章 ≥2 题；格式判据同 AC-1 |
| AC-3 | 不选模板（`""`）生成 | 请求体**无** `writingTemplateKey` 键；prompt 与基线逐字一致；提纲格式同现状 |
| AC-4 | 传 `writingTemplateKey: ""` / `null` | 同 AC-3（`isWritingTemplateKey` false） |
| AC-5 | 传非法键 `"nope"` | HTTP 200 正常出提纲；prompt 同 AC-3（不 400、不回落 `biography`） |
| AC-6 | prompt 内容 | 含模板名与 5 个章标题逐字；仅 1 段 `Writing template (coverage dimensions only`；不含 `##` |
| AC-7 | 多轮 chat 携带同一键 | 改写后仍 `##`=0、题数 8–12；若用户指令要求「加章节标题」，模型按规则 12 拒绝（人工判读） |
| AC-8 | 生成后切换模板 | 出现提示条 + 「按当前模板重新生成」；点击先弹覆盖确认；取消 ⇒ 提纲与对话历史不变 |
| AC-9 | 持久化 | route↔outline 往返后 select 值 = 原值；`?step=outline` 刷新回 route 再进 outline，值仍为原值；`sessionStorage` 里 `writingTemplateKey` 与所选一致 |
| AC-10 | 建项透传 | **活路径**：嵌入流程「确认提纲，开始访谈」⇒ `new-project-flow.tsx:179-195` `createAiInterviewProject()` 的 `POST /api/projects/ai-interview` 带**提纲步所选键**（`:193`，REQ-33 起已存在）；判据：该记录 `storage/projects.json` 的 `writingTemplateKey` = 提纲步所选值。**一致性面**：`outline-plan-workspace.tsx:437-478` 的同一 POST 也必须带键（该分支当前不可达，见 §3.4 修订注）。**不在本条**：上传路径 `POST /api/projects` 带的是该表单自己的 REQ-33 选择（`store/project-workspace.ts:99-101`），**不继承**提纲步 |
| AC-11 | 守门面 | `git diff --stat -- src/lib/writing-rules.ts src/lib/server/process-project.ts src/app/api/projects` 全空 |
| AC-12 | 回归 | §5.2 各探针达到基线（req33 为 K8 修订后 10/10） |
| AC-13 | 静态质量 | `npx tsc --noEmit` 0 error；`npx eslint src` 无新增（现行 6 项存量不变） |
| AC-14 | 红线 | 任一模板下：`##` 计数 0、`**` 0、`- ` 0、`1. `（Markdown 有序列表）0、`>` 0、表格 0 |

---

## 6. 风险与对策

| # | 风险 | 触发条件 | 对策 |
| --- | --- | --- | --- |
| R1 | **四段式被破坏**（模型把章节写成 `##` 或「一、」标题） | 规则 12 措辞不够硬 / 模型越权 | 规则 12 内**显式重申**「rules 4 to 11 stay in force」；AC-14 全模板扫 `##`；`tmp/cdp-req13-outline.mjs` 真模型臂兜底 |
| R2 | **题量膨胀或塌缩** | 3 章模板按「每章 3 题」只出 9 题、5 章按 4 题出 20 题 | 规则 12 固定「每章 ≥2、全篇 8–12」；AC-1 / AC-2 计数断言 |
| R3 | **静默覆盖用户编辑** | 换模板即自动重排 | D5：只给提示条与按钮，重排走既有 `window.confirm`（`:231-242`） |
| R4 | **hydration mismatch（BUG-16 复发）** | 在渲染期读 `sessionStorage` 拿模板键 | §3.5 明令：只在事件 / effect 内读写；`new-project-flow.tsx:72-73` 的注释同步补一句「模板键同理」 |
| R5 | **键被 `persistBasicInfo` 静默清空** | `saveOutlineDraftToSession` 整体覆盖语义 | §3.5 四处写点逐条点名；AC-9 用「改基本信息 → 回提纲」路径验证 |
| R6 | **模板维度和成稿章节不一致** | 提纲按 A 模板生成，建项却带 B（或空） | D6 持久化 + AC-9 / AC-10 双向验证 |
| R7 | **REQ-33 探针 K8 打红被误判为回归** | 本需求必然改 `src/app/api` / `src/lib` | §5.3 提前修订 K8 白名单，并在验收报告写明「口径修订，非回退」 |
| R8 | **`REQ-14` 145 条打红** | 误改 `writing-rules.ts` | AC-11 硬断言 0 hunk；模板解析一律走 `resolveWritingTemplate`，不复制章节字面 |
| R9 | **mock 演示看不到效果** | 未做 D8 | 若总管砍掉 D8，则须在 PRD 状态栏显式登记「mock 链路已知局限」，且验收改用真实模型（`LLM_PROVIDER=ark`） |
| R10 | **真模型输出漂移**（同一 prompt 两次题数不同） | 生成模型非确定性 | 验收判据取区间（8–12）与格式红线，不逐字比对提纲正文 |

---

## 7. 待确认（需总管裁决，均不阻塞 PRD 定稿）

| 编号 | 问题 | 本稿取向 | 备选 |
| --- | --- | --- | --- |
| P-39-1 | 非法模板键：忽略还是 400？ | **忽略**（与 outline route 对 `collectionScenario` 的回落口径一致） | 400「写作模板类型不合法。」（与 REQ-32 Q4 统一，但会让模板裁撤后的旧前端整条生成失败） |
| P-39-2 | mock provider 是否同批适配？ | **做**（D8） | 不做，登记为已知局限，验收只用真实模型 |
| P-39-3 | 换模板是否允许自动重排（不弹确认）？ | **不允许**（D5） | 允许，但须在提纲未被用户编辑时（`markdown === lastGeneratedRef.current`）才自动 |
| P-39-4 | 模板名是否回显进提纲正文？ | **不回显**（只在 UI 提示条） | 回显 ⇒ 需修订 08 表 1 四段式口径，属另一批 |
| P-39-5 | 题量 8–12 与 UI-28 的关系？ | 本需求**只做区间约束**，不解决「提问质量」 | 与 UI-28 合并出稿（UI-28 仍待上游 REQ-14 提纲模板库裁决） |
| P-39-6 | REQ-37（`custom → biography` 死项）是否同批？ | **不同批**（D7） | 同批 ⇒ 需扩 `writing-rules.ts` 改动面并改写 REQ-14 探针 4 条预期 |

---

## 8. 规模估算与实施序

### 8.1 规模

| 类别 | 数量 | 估算 |
| --- | --- | --- |
| 生产文件 | **9**（§3.4） | 约 `+110 −12` 行 |
| `src/lib/writing-rules.ts` | 0 hunk | — |
| 服务端建档链路 | 0 hunk | — |
| 新增探针 | 2（静态 + 运行时） | `tmp/`，不入库 |
| 修订探针 | 1（REQ-33 K8 白名单） | `tmp/`，不入库 |

### 8.2 建议实施序（单批，6 步）

1. **S1 契约层**：两个 route 加字段 + 归一化 + 透传（AC-3 / AC-4 / AC-5 可先验）；
2. **S2 provider 入参**：`types.ts` 加可选键；
3. **S3 ark prompt**：条件解析 + 规则 12 + 模板段（跑运行时探针 B，验 AC-6）；
4. **S4 mock 适配**（若 D8 采纳）；
5. **S5 会话与前端**：`types/outline.ts` / `outline-session.ts` / 工作台 prop 与提示条 / 流程回填与传参（验 AC-8 / AC-9 / AC-10）；
6. **S6 探针与回归**：新增两臂 + K8 修订 + §5.2 全量复跑 + `tsc` / `eslint`。

> 代码一笔、文档一笔（仓库惯例）。回退口径：单批 `git revert`；因 `writing-rules.ts` 与建档链路 0 hunk，回退不影响成稿侧。

### 8.3 与相邻条目的排期互斥

- **REQ-36**（已实施）：同改 `new-project-flow.tsx` 与 `outline-plan-workspace.tsx`，本需求在其**已落地形态**上叠加，不重排步骤；
- **REQ-33**（实施完成待验收）：同改 `new-project-flow.tsx` 的模板 state 面 —— 若 REQ-33 验收要求截图基线，本需求须等其验收放行后再动该文件（或同批截图）；
- **UI-28**（候选）：与本需求共用 `ark-llm-provider.ts` 提纲 prompt 面，若 UI-28 先启动，规则 12 的措辞须与其「提问质量」规则合并成一段，不得两段并存；
- **REQ-37**（候选）：见 D7，不同批。

---

## 9. 关联与登记

- **上游（只读依赖）**：REQ-31（`general` 模板与显式键通道）、REQ-32（项目级 `writingTemplateKey` 与 `buildWritingRulesForProject`）、REQ-33（两处 `WritingTemplateSelect` 与 `WritingTemplateSelection` 类型）。
- **下游（受益面）**：成稿整理链 `process-project.ts:93`（章节与提纲维度同源 ⇒ 访谈问到的内容更容易落到对应章节）、REQ-25 导出（章标题字面未变，零影响）。
- **登记**：本 PRD 出稿同时更新 `docs/需求登记表.md` —— §1.2 新增 REQ-39 行、§三 新增本条详述、§5.1 编号索引新增一行、表头版本 `v2.44 → v2.45`（2026-12-02）。
- **状态口径**：`PRD 已出（待排期）`；实施前须由总管确认 P-39-1 ~ P-39-6。





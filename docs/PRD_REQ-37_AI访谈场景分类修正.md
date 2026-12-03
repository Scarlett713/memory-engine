# PRD_REQ-37 AI 访谈场景分类修正（写作模板 → 采集场景反向映射）

## 表头

| 编号 | 标题 | 来源 | 优先级 | 状态 | 方案 | 关联需求 |
| --- | --- | --- | --- | --- | --- | --- |
| REQ-37 | AI 访谈场景分类修正（写作模板 → 采集场景反向映射 ＋ 清掉 5 处 `DEFAULT_COLLECTION_SCENARIO` 硬编码） | 总管 2026-12-03 三裁决（**裁决一：REQ-37 号改指「内容速览 / 修 collectionScenario」，死项清理降级**） | **P2** | **PRD 已定稿（2026-12-03 总管审核通过）** → 待出任务单 → 待排期 | 反向映射：建项前用 `writingTemplateKey` 推出 `collectionScenario`（`custom` 分支连带 `customScenarioLabel`）；**不新增任何 UI 控件** | REQ-31（模板内核）· REQ-32（项目级 `writingTemplateKey`）· REQ-33（`WritingTemplateSelect`）· REQ-39（提纲按模板章节；**§0-D7 已把本条另批**）· REQ-14（`writing-rules.ts` 探针锁定面） |

> **编号说明**：`REQ-37` 此前**从未在 §1.2 / §三 / §5.1 正式登记**，只出现在两处旁注 —— v2.44 变更记录「`SCENARIO_WRITING_TEMPLATE.custom` 现为死项，**登记 REQ-37 待清理**」与 REQ-39 的 PRD §0-D7 / §三。按总管 **裁决一**，该旁注**作废**：死项清理降级为「并入下次代码批顺手删一行」，`REQ-37` 号正式**改指本条**。故本 PRD 是 `REQ-37` 首次正式登记，不存在「一号两义」的历史行需要回改（口径变更记于 §9）。
>
> **修订记录**：**2026-12-03** 首稿。三条总管裁决（号码归属 / 实现形态 / 优先级）逐条落成 §0-D1 / D2 / D9；实现形态取「最省做法变体」= **反向映射 + 修 5 处硬编码**，**不新增「内容速览」独立下拉**。
>
> **定稿记录**：**2026-12-03** 总管审核通过，§7 五条（P-37-1~5）**全部采纳本稿推荐值、无修改意见**（→ 已就地标注「✅ 已裁决」）；本文档即 DS 开工与验收的**口径唯一来源**，代码批出现与本文档不一致的做法时以本文档为准、须回报。

---

## 0. 结论摘要（裁决先行）

| 编号 | 裁决点 | 结论 | 一句话理由 |
| --- | --- | --- | --- |
| D1 | 号码归属 | `REQ-37` = **本条（场景分类修正）**；`SCENARIO_WRITING_TEMPLATE.custom → biography` 死项清理**降级**为「并入代码批顺手删」 | 死项清理只是删一行不可达映射，不值得占独立号；号让给有实质内容的数据修正（总管裁决一） |
| D2 | 实现形态 | **反向映射回填**（`writingTemplateKey → collectionScenario`），**不新增下拉 / 控件 / 提示条** | 用户已经在选「写作模板」；再加一个语义重叠的场景下拉是体验倒退（总管裁决二）；真问题是 `urban_memory` 写错了，不是 UI 缺控件 |
| D3 | 映射规则 | **唯一逆元素优先 → 多逆取主代表 → 无逆落 `custom` + 模板名 label** | 与正向表 `SCENARIO_WRITING_TEMPLATE`（`writing-rules.ts:113-123`）可逐条对账，规则可被探针断言（§5.1 G2/G4/G5） |
| D4 | `custom` 分支 | 必须**连同 `customScenarioLabel` 一起发**，两者成对不可拆 | `api/projects/ai-interview/route.ts:161-166`：`collectionScenario === "custom"` 且 label 为空 ⇒ 直接 **400** |
| D5 | 未选模板（「系统自动匹配（推荐）」） | **不臆造**，沿用 `DEFAULT_COLLECTION_SCENARIO`（`urban_memory`）= 改动前行为 | 空键 = 用户没表达倾向，猜一个只会制造第二种错标；同时让 REQ-39「未选模板」回归臂逐字不变 |
| D6 | 提纲 prompt | **逐字不变**（ark 侧完全不变；mock 侧仅引言句的场景标签随映射变化） | ark 侧 `templateKey` 优先于 `scenario`（`writing-rules.ts:164-170`）⇒ 有键时 scenario 根本不参与；mock 引言句未被任何探针逐字锁定（§5.2 已核） |
| D7 | 存量数据 | **不迁移**，只对新项目生效 | 老项目的 `writingTemplateKey` 可能为空，没有可靠回溯依据；批量改历史档案风险远大于收益 |
| D8 | 上传路径 | **0 改动** | 上传第 3 步用户显式选场景（`interview-upload-form.tsx:926-946`）+ `custom` 文本框（`:950-965`）+ 提交前校验（`:663`），不存在缺分类的问题 |
| D9 | 优先级 | **P2** | 每个 AI 访谈项目都在 `storage/projects.json` 写着 `collectionScenario: "urban_memory"` ⇒ 数据正确性问题；但不阻塞现有功能，不是 P1（总管裁决三） |
| D10 | 明确不做 | 不加「内容速览」独立下拉 · 不加提示条 · 不动 `writing-rules.ts` · 不动服务端 · 不动 `types/outline.ts` / `outline-session.ts` · 不改上传页 | 见 §4.3（7 条，防范围外溢） |

---

## 1. 现状扫描（只读，2026-12-03 工作区水位）

### 1.1 五处硬编码（`DEFAULT_COLLECTION_SCENARIO` = `"urban_memory"`，`outline-plan-workspace.tsx:40`）

| # | 行号 | 所在函数 | 写入 / 请求 | 何时可达 | 现状后果 |
| --- | --- | --- | --- | --- | --- |
| 1 | `:278` | `handleGenerate` | `POST /api/outline/generate` 请求体 | embedded + 独立页 | 提纲请求的 `collectionScenario` 恒 `urban_memory`（ark 侧被模板键覆盖；**mock 侧进引言句**「用于城市记忆的资料整理」） |
| 2 | `:360` | `handleChat` | `POST /api/outline/chat` 请求体 | 同上 | 同上 |
| 3 | `:428` | `handleConfirm` | `saveOutlineDraftToSession` 的 `profile.collectionScenario` | **AI 流程 live 唯一写点** | 草稿里写死 `urban_memory` ⇒ 建项沿用 ⇒ **落库错标** |
| 4 | `:453` | `handleSkip` | 同上 | **仅非 embedded**（按钮 `:605-609` 被 `embedded ? null :` 屏蔽） | 该页 `writingTemplateKey` 恒为空 ⇒ 替换后**运行时零变化** |
| 5 | `:489` | `handleEnterAiInterview` | `POST /api/projects/ai-interview` 建项体 | **仅非 embedded**（按钮 `:617-621`） | 同上，零变化 |

> **重要边界（本轮新证据）**：`:453` / `:489` 所在的两个按钮只在**独立提纲页**（`/outline`，REQ-21 遗留形态）渲染，而该页不传 `writingTemplateKey`（prop 缺省 `""`，`:134`）⇒ 这两处替换后 `deriveScenarioFromTemplate("")` 返回 `null`，仍走 `DEFAULT_COLLECTION_SCENARIO`，**逐字等价**。本条的 live 改动面实际只有 `:278` / `:360` / `:428` + `new-project-flow.tsx:199`；其余两处属「按裁决全量替换、但运行时不可观测」。

### 1.2 建项链路（live 只有一条）

```
WritingTemplateSelect            new-project-flow.tsx:306-311（step=outline，工作台之外）
  → writingTemplateKey state     :74-75（初值 ""；冷启动 :89 / 点 AI :344 回填）
OutlinePlanWorkspace             :312-325，prop writingTemplateKey (:318, 只读)
  ├ handleGenerate / handleChat  提纲请求（场景仅作旁参）
  └ handleConfirm                :422-433 写草稿 profile（collectionScenario = DEFAULT ❗）
onContinue → createAiInterviewProject   :165-215
  → POST /api/projects/ai-interview     body :194-203（collectionScenario = 草稿那份 ❗）
  → project-store.createProject         :240-266：collectionPlan = buildCollectionPlan({ scenario }) ❗
```

三处 ❗ 同一个原因：**模板键一路带到了请求里（REQ-39），但「场景」这一列从头到尾没人写对**。

### 1.3 现状落库结果

- `storage/projects.json` 中**每一个 AI 访谈项目**的 `collectionScenario` 都是 `"urban_memory"`，没有第二个取值（复核：`Select-String -Path storage/projects.json -Pattern collectionScenario`）。
- 该字段有**三个消费方**，全部吃到错值：
  1. `collectionPlan`（`project-store.ts:261-266` → `oral-history.ts:294-300` 的 `scenarioTemplateMap[scenario]`）：项目详情的「访谈提纲 / 现场追问 / 安全提示」三块按**城市记忆**模板生成；
  2. 项目档案「口述场景」（`project-overview-panel.tsx:76-84` → `oral-history.ts:259-268`）：显示「城市记忆」；
  3. 提纲请求的 `scenario` 旁参：ark 侧被模板键覆盖（无害），mock 侧进引言句（可见）。
- **消费侧（REQ-39）已经是对的**：成稿章节读 `project.writingTemplateKey`（`writing-rules.ts:252-256`），与 `collectionScenario` 无关。现状因此是「章节对、场景错」，错的恰好是最显眼的那一列。

### 1.4 正向映射与可逆性（`writing-rules.ts:113-123`）

| 模板键 | 名称 | 正向来源场景 | 逆元素个数 |
| --- | --- | --- | --- |
| `local_chronicle` | 地方史志类 | `urban_memory` / `red_memory` / `intangible_heritage` | **3**（非单射） |
| `family_memoir` | 家族回忆录类 | `family_memory` | 1 |
| `biography` | 人物传记类 | `education_memory` | 1 |
| `tibet_aid` | 援藏故事类 | **无**（只有 `custom` 关键词兜底能到达） | 0 |
| `enterprise_history` | 企业发展史类 | **无**（同上） | 0 |
| `general` | 通用访谈类 | **无**（只是兜底键 `FALLBACK_WRITING_TEMPLATE_KEY`，`:109`） | 0 |

- `SCENARIO_WRITING_TEMPLATE.custom = "biography"`（`:122`）是**死项**：`custom` 在 `resolveWritingTemplate` 里先命中关键词分支（`:172-174`），永远走不到 `:177` 的查表 ⇒ 该行不可达。按裁决一「并入代码批删」，**本条不动它**。
- 结论：**3 个模板无逆元素、1 个有 3 个逆元素、2 个唯一** —— 正好对应 §0-D3 的三条规则。

### 1.5 五问五答（本轮扫描结论）

| # | 问题 | 结论与证据 |
| --- | --- | --- |
| Q1 | 代码里有没有任何「自动分类」逻辑？ | **没有**。全库 `classify` / `分类` / `autoDetect` / `auto_` **0 命中**；只有 `resolveWritingTemplate` 一条模板解析链 |
| Q2 | 「系统自动匹配（推荐）」是不是真有匹配？ | **不是**。`NO_WRITING_TEMPLATE_LABEL`（`writing-template-select.tsx:29`）只是空串的展示名；空键 = **不发键**，什么都不匹配。这也是本次不加「内容速览」下拉的旁证：名字已暗示自动，实际没自动 |
| Q3 | 上传路径怎么拿到正确场景？ | 用户在第 3 步下拉显式选（`interview-upload-form.tsx:926-946`，6 项 + `custom` 文本框 `:950-965`），提交前 `:663` 校验 `custom` 必须填 label。**已覆盖，0 改动** |
| Q4 | 项目档案显示什么？ | `getInterviewScenarioDisplayLabel(scenario, customScenarioLabel)`（`project-overview-panel.tsx:79-82`）；`custom` 时**直接返回 label 原文**（`oral-history.ts:263-265`），兜底才是枚举名「自定义主题」⇒ 写对 `custom` + label 就能显示对 |
| Q5 | 反向映射会不会顺带改掉成稿章节？ | **不会**。成稿读 `project.writingTemplateKey`；本条不碰该键，也不碰 `writing-rules.ts`（REQ-14 145 条探针锁定面 0 hunk） |

---

## 2. 目标形态（用户可见的效果）

### 2.1 建项前后对照（`storage/projects.json` 的两个字段）

| 用户在提纲步选的模板 | 改前 `collectionScenario` | 改后 `collectionScenario` | 改后 `customScenarioLabel` | 项目档案显示 |
| --- | --- | --- | --- | --- |
| 未选（系统自动匹配） | `urban_memory` | `urban_memory`（**不变**，D5） | `""` | 城市记忆 |
| 地方史志类 | `urban_memory` | `urban_memory`（变化的只是「不再靠巧合」） | `""` | 城市记忆 |
| 家族回忆录类 | `urban_memory` | **`family_memory`** | `""` | 家族记忆 |
| 人物传记类 | `urban_memory` | **`education_memory`** | `""` | 教育记忆（已知不精确，§4.2） |
| 援藏故事类 | `urban_memory` | **`custom`** | **「援藏故事」** | 援藏故事 |
| 企业发展史类 | `urban_memory` | **`custom`** | **「企业发展史」** | 企业发展史 |
| 通用访谈类 | `urban_memory` | **`custom`** | **「通用访谈」** | 通用访谈 |

> 「地方史志类」一行在数据上与改前相同，但它从「所有项目都这样」变成「只有选了这个模板才这样」—— 这正是本条要修的东西。

### 2.2 UI：零变化清单

| 面 | 变化 |
| --- | --- |
| `WritingTemplateSelect`（模板下拉） | **0 行**（选项、文案、id 全不变） |
| 新增「内容速览 / 采集场景」下拉或只读展示 | **不加**（裁决二） |
| 提纲工作台的提示条 / 说明文案 | **不加**（REQ-39 那条模板提示条也不动） |
| 项目档案「口述场景」 | **0 行**（本来就读 `collectionScenario` + `customScenarioLabel`） |
| 上传页（含 `custom` 文本框与校验） | **0 行** |
| 服务端 / `storage` 结构 / 项目详情其余面板 | **0 行** |

⇒ 用户体感变化只有一处：**建完项目回看档案时，「口述场景」终于是他选的那一类**（而不是清一色「城市记忆」）。

### 2.3 为什么 `custom` + label 可以接受（而非硬塞进 6 枚举）

1. **与上传路径同构**：上传页遇到援藏 / 企业这两类，本来就是「自定义主题 + 手填 label」，AI 路径跟上传路径取得一致，不再一个入口一套分类语义（裁决二明确「AI 访谈路径跟进即可」）。
2. **回显链路现成**：`getInterviewScenarioDisplayLabel` 的 `custom` 分支直接返回 label（`oral-history.ts:263-265`），不需要改任何展示层。
3. **`collectionPlan` 不为空**：`oral-history.ts:238-252` 给 `custom` 备了 3 条通用提纲 + 2 条现场追问 + 2 条安全提示，落 `custom` 不会让项目详情的提纲区空白。
4. **不制造假精度**：「援藏故事」硬标成「城市记忆」是**事实错误**；标成「自定义：援藏故事」是**事实正确但粒度粗**。后者可改进，前者只能算错。

---

## 3. 契约与落点

### 3.1 新增模块 `src/lib/scenario-derivation.ts`（纯函数，约 52 行）

设计约束：**不 import `@/components/**`**（`src/lib` 不得反向依赖组件层）；入参类型用 `WritingTemplateKey | ""`（`WritingTemplateSelection` = `WritingTemplateKey | ""`，`writing-template-select.tsx:17`，可直接传入）；除类型外不 import 任何常量，保持「只有一个职责：映射」。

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
// 与正向表的一致性由 tmp/verify-req37-scenario-map.mjs 的 G2 / G4 / G5 断言。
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

> `?? null` 是运行时兜底：`templateKey` 来自 `<select>` 的 `event.target.value`（`writing-template-select.tsx:53` 用 `as WritingTemplateSelection` 强转），理论上可能拿到枚举外的值。此时返回 `null` ⇒ 组件回落 `DEFAULT_COLLECTION_SCENARIO`，与服务端「非白名单值 → `urban_memory`」（`ai-interview/route.ts:122-126`）口径一致。

### 3.2 `src/components/outline/outline-plan-workspace.tsx`（1 import ＋ 6 处，7 hunk）

**3.2.1 新增 import**（紧随 `@/lib/outline-session` 之后，`:23` 与 `:25` 之间；`src/lib` 内按字母序 `outline-session` < `scenario-derivation` < `writing-rules`）

```ts
import { deriveScenarioFromTemplate } from "@/lib/scenario-derivation";
```

**3.2.2 派生值**（插在 `:195` `canEnterAiInterview` 之后、`:197` `const chatBottomRef` 之前）

```ts
  // REQ-37：模板 → 场景的反向映射（纯函数）。空键（未选模板 / 系统自动匹配）返回 null
  // ⇒ 下面五处写入点全部沿用 DEFAULT_COLLECTION_SCENARIO，与改动前逐字等价（D5）。
  const scenarioFromTemplate = deriveScenarioFromTemplate(writingTemplateKey);
  const scenarioInput =
    scenarioFromTemplate?.collectionScenario ?? DEFAULT_COLLECTION_SCENARIO;
```

> `DEFAULT_COLLECTION_SCENARIO`（`:40`）**保留导出**：`route-chooser.tsx` 仍在 import 它（REQ-21 分流步），本条不动那个文件。改动后该常量在本文件出现 **2 次**（声明 1 + 派生兜底 1），由探针 G7 计数断言。

**3.2.3 五处替换（逐条 before → after）**

| # | 行号 | before | after |
| --- | --- | --- | --- |
| 1 | `:278` | `collectionScenario: DEFAULT_COLLECTION_SCENARIO,` | `collectionScenario: scenarioInput,` |
| 2 | `:360` | 同上 | 同上 |
| 3 | `:428` | 同上 | 同上 |
| 4 | `:453` | 同上 | 同上 |
| 5 | `:489` | 同上 | `collectionScenario: scenarioInput,` ＋ 紧随其后补 label 条件展开（见 3.2.4） |

**3.2.4 建项体补 `customScenarioLabel`**（`:489` 之后、`:490` `notes` 之前）

```ts
          collectionScenario: scenarioInput,
          // custom 三臂必须自带 label，否则 route 直接 400（route.ts:161-166）。
          ...(scenarioFromTemplate?.customScenarioLabel
            ? { customScenarioLabel: scenarioFromTemplate.customScenarioLabel }
            : {}),
```

> **为什么不给 `:278` / `:360` 也加 label**：两个 outline route 的请求类型里没有 `customScenarioLabel` 字段（`generate/route.ts:11-20`、`chat/route.ts:17-28`），传了会被忽略；且它们解析模板时 `templateKey` 优先，场景只是旁参。加进去只会制造「字段存在但无效」的假象。

### 3.3 `src/components/new-project/new-project-flow.tsx`（1 import ＋ 2 处，3 hunk）

**3.3.1 新增 import**（紧随 `@/lib/outline-session` 之后，`:20` 之后）

```ts
import { deriveScenarioFromTemplate } from "@/lib/scenario-derivation";
```

**3.3.2 推导值**（插在 `createAiInterviewProject` 的守卫块之后、`setIsCreating(true)`（`:184`）之前）

```ts
    // REQ-37：建项场景以「用户本次选中的写作模板」反向推导为准 —— state 里的键反映用户在
    // 提纲步的最后一次选择；未选模板时回落草稿里的场景（= 改动前行为，D5）。
    const scenarioFromTemplate = deriveScenarioFromTemplate(writingTemplateKey);
```

**3.3.3 请求体**（`:199` 一行 → 五行）

```ts
          collectionScenario:
            scenarioFromTemplate?.collectionScenario ?? profile.collectionScenario,
          ...(scenarioFromTemplate?.customScenarioLabel
            ? { customScenarioLabel: scenarioFromTemplate.customScenarioLabel }
            : {}),
```

> **双保险关系**：`:199` 的旧值 `profile.collectionScenario` 本身也已由 `handleConfirm`（`:428`）按同一函数写对；这里再推导一次是因为「state 键」与「草稿 profile」经 `persistBasicInfo`（`:137-160`）往返后理论上可能不同源。取 state 为准 + profile 兜底，任何一条断了都不会退回 `urban_memory` 之外的错值。
>
> **为什么不用改 `persistBasicInfo` / `types/outline.ts`**：`OutlineProjectProfile`（`types/outline.ts:14-21`）**不新增** `customScenarioLabel` 字段 —— label 只在发请求那一刻由模板键即时推导，草稿里不需要存它（存了还得在 `saveOutlineDraftToSession` 的整体覆盖语义下逐点补传，等于把 REQ-39 §3.5 的坑再走一遍）。

### 3.4 服务端 0 hunk 的论证

| 检查点 | 事实 | 结论 |
| --- | --- | --- |
| 场景枚举白名单 | `ALLOWED_COLLECTION_SCENARIOS`（`lib/server/enum.ts:27-28`）由 `interviewScenarioOptions` 派生 = 6 值；映射产物全在其中 | 无需扩白名单 |
| `custom` + label | `route.ts:121` 读取 → `:161-166` 强校验（缺 label ⇒ 400）→ `:172` 写入 | 已支持，无需改 |
| 落库与 plan | `project-store.ts:240-266` 已按 `input.collectionScenario` 建 `collectionPlan`，无分支需加 | 无需改 |
| 类型 | `ProjectRecord.customScenarioLabel` 已存在（REQ-32 交付） | 无需改 |

⇒ `src/app/**`、`src/lib/server/**`、`src/lib/types/project.ts` 全部 **0 hunk**。

### 3.5 `collectionPlan` 的前后形状（确认不会变空）

`buildCollectionPlan`（`oral-history.ts:294-312`）按 `scenarioTemplateMap[input.scenario]` 取三块：`custom` 分支（`:238-252`）给的是 3 条通用提纲 / 2 条追问 / 2 条安全提示，`family_memory`、`education_memory`、`urban_memory` 各有专属三块。⇒ 七种模板选择下 `collectionPlan` **全部非空**，且 `local_chronicle` / `urban_memory` 两臂与改动前**逐字一致**。

---

## 4. 兜底、边界与「不做什么」

### 4.1 兜底层级（自组件向服务端）

1. **组件层**：`deriveScenarioFromTemplate` 返回 `null`（空键 / 枚举外键）⇒ 回落 `DEFAULT_COLLECTION_SCENARIO`；
2. **请求层**：`custom` 分支不带 label 时**不会展开该字段**（`scenarioFromTemplate?.customScenarioLabel` 为假即跳过），与第 3 层天然对齐；
3. **服务端**：非白名单值 → `parseEnumValue(..., "urban_memory")`（`ai-interview/route.ts:122-126`）；
4. **服务端**：`custom` 且 label 为空 → **400**（`:161-166`）。

> 四层合起来保证 `scenarioTemplateMap[scenario]`（`oral-history.ts:300`）**永不 miss**（未知值在第 3 层已被改写成 `urban_memory`），不需要额外的防崩逻辑。

### 4.2 已知不精确（2 条，接受并记录）

| # | 不精确 | 现象 | 为什么接受 | 若要更准，改哪里 |
| --- | --- | --- | --- | --- |
| L-1 | `local_chronicle → urban_memory` | 红色记忆 / 非遗传承题材会显示「城市记忆」 | 正向表把三类并到地方史志（`writing-rules.ts:117-119`），反推必须挑一个代表；挑 `urban_memory` 因为它既是正向表第一项、又是现网唯一取值 ⇒ 变更面最小 | 要让粒度更细需在**模板层**拆键（另开 REQ），本条不做 |
| L-2 | `biography → education_memory` | 非教育题材的人物传记会显示「教育记忆」 | `education_memory` 是 `biography` 的**唯一逆元素**，保持正反可对账（探针 G4 才能成立） | 改成 `custom` + 「人物传记」只需改一行（P-37-2），代价是失去唯一逆性质、G4 需开例外 |

### 4.3 明确不做（7 条，防范围外溢）

1. **不加**「内容速览 / 采集场景」独立下拉或只读区块（裁决二：两个语义重叠的下拉是体验倒退）；
2. **不加**任何提示条 / 说明文案（用户不需要知道「系统帮你选了场景」）；
3. **不做**自动分类引擎（按项目名 / 简介关键词反推场景）—— 本条只做「用户已选模板 → 场景」的**确定性**映射；猜项目名会把「援藏」字样误套到无关项目上；
4. **不动** `src/lib/writing-rules.ts`（REQ-14 145 条探针锁定面；正向表本身也不改）；
5. **不动** `src/lib/types/outline.ts` / `src/lib/outline-session.ts`（不往 `OutlineProjectProfile` 加字段，见 §3.3 尾注）；
6. **不动**服务端 / `storage` 结构（无迁移、无补数据脚本，D7）；
7. **不动**上传路径（含 `interview-upload-form.tsx:527` 的 `customScenarioLabel` 初值 —— 若日后要让「提纲步跳过 → 上传页」自动带上 label，须另开小批，且该文件与 UI-33 / BUG-18 同面、排期互斥）。

### 4.4 与相邻条目 / 既有守门面的边界

| 条目 | 关系 |
| --- | --- |
| **REQ-39**（已 closed） | 消费侧：读 `writingTemplateKey` 决定章节；本条生产侧：写 `collectionScenario`。两条共用同一个输入键、互不依赖，但**同改 `outline-plan-workspace.tsx` / `new-project-flow.tsx`** ⇒ 排期与回归须串行（§8.3） |
| **REQ-33**（待验收） | 提供模板下拉；本条不碰控件（探针 K1~K7 / K9 全不受影响），但 K8 需 +1 白名单（§5.2） |
| **REQ-14** | `writing-rules.ts` 145 条 prompt 守门；本条 0 hunk |
| **UI-28**（未闭环） | 共用 ark 提纲 prompt 面；本条不碰 prompt（`ark-llm-provider.ts` 0 hunk） |
| **后续「内容速览」类需求** | 本条已把数据写对；后续面板直接读 `collectionScenario` + `customScenarioLabel` 即可，不需要再改本链路 |

---

## 5. 探针与验收

### 5.1 新增探针（放 `tmp/`，`.gitignore:54` 覆盖，不入库）

**`tmp/verify-req37-scenario-map.mjs`**（静态 + 纯函数直调，G1~G9）

| # | 断言 | 依据 |
| --- | --- | --- |
| G1 | `src/lib/scenario-derivation.ts` 存在且 `export function deriveScenarioFromTemplate` | §3.1 |
| G2 | `TEMPLATE_SCENARIO` 的键集 === `WRITING_TEMPLATE_KEYS`（6 个，从 `writing-rules.ts` 读常量） | 无遗漏、无多余 |
| G3 | `deriveScenarioFromTemplate("")` / `(undefined)` === `null` | D5 |
| G4 | 三个枚举臂：`SCENARIO_WRITING_TEMPLATE[derived.collectionScenario] === 模板键`（`local_chronicle` 为多逆，单独断言等于 `urban_memory`） | 正向表可对账 |
| G5 | 三个 `custom` 臂：`resolveWritingTemplate({ scenario: "custom", customScenarioLabel: label }).key === 模板键`（round-trip） | 规则③自洽 |
| G6 | label 不含**跨类**关键词：`企业发展史` 不含 `/援藏|援派|进藏|援青|援疆/`；`援藏故事` 不含 `/企业|公司|集团|厂史|工厂|实业|创业/`；`通用访谈` 两类都不含 | `matchCustomTemplateKey` 的 haystack 含 label（`writing-rules.ts:149-151`） |
| G7 | `outline-plan-workspace.tsx` 中 `DEFAULT_COLLECTION_SCENARIO` 出现次数 === **2**（声明 + 派生兜底），且 `collectionScenario: DEFAULT_COLLECTION_SCENARIO` **0 命中** | 5 处替换不漏 |
| G8 | `new-project-flow.tsx` 建项体含 `scenarioFromTemplate?.customScenarioLabel` 条件展开，且 `collectionScenario` 不再是裸 `profile.collectionScenario` | §3.3.3 |
| G9 | 守门面 0 hunk：`git status --porcelain -- src/lib/writing-rules.ts src/lib/server src/app src/components/upload src/lib/types/outline.ts src/lib/outline-session.ts` 为空 | §3.4 / §4.3 |

**可选行为臂 `tmp/verify-req37-live.mjs`**（仅验收轮跑一次，不纳入常规回归 —— 会写 `storage/projects.json`）：`LLM_PROVIDER=mock` 下直接 `fetch POST /api/projects/ai-interview` 两次（`family_memoir` / `tibet_aid`），断言响应 200 且落库字段等于 §2.1 表值；跑前备份 `storage/projects.json`，跑后恢复。

### 5.2 既有探针回归（全部须复跑）

| 探针 | 期望 | 说明 |
| --- | --- | --- |
| `verify-req14-prompts` | **145 / 145** | `writing-rules.ts` 0 hunk ⇒ 必绿，作为「没碰锁定面」的证据 |
| `verify-req39-outline-template` | 静态 **12 / 12** | 未选模板臂与模板臂都应绿（§0-D6） |
| `verify-req39-prompt` | **17 / 17** | 未选模板臂 prompt 逐字一致；模板臂 prompt 也不变（`collectionScenario` 不进 ark prompt 正文，只进 `resolveWritingTemplate` 入参） |
| `verify-outline-planning` | **18 / 18** | mock 四段式；该探针只断言「引言段为纯文本并含伦理说明」（`:54`），不含场景标签 |
| `verify-outline-chat` | **15 / 15** | 同上 |
| `verify-phase3` | **42 / 42** | 全链路；不含模板键 ⇒ 逐字等价 |
| `verify-req33-template-select` | **10 / 10（须先按下方修 K8）** | K1~K7 / K9 / K10 不受影响 |
| `verify-bug12-sanitize` | **21 / 22** | `D10a` 一次性断言豁免（存量口径，与本条无关） |
| `tsc --noEmit` / `eslint` | `src` 作用域 0 error / 改动文件 exit 0 | 两处 type-only import + 一个纯函数模块，无类型风险 |

**K8 的必然冲突与处置（本 PRD 裁决：改白名单 2 行）**

- 现状：`tmp/verify-req33-template-select.mjs:121-129` 是 **7 条逐文件白名单**，`:153` 还硬断言 `REQ39_ALLOWED.length === 7`；匹配命令是 `git status --porcelain --untracked-files=all -- src/app/api src/lib`（`:136`）。
- 本条新增 `src/lib/scenario-derivation.ts`（**未跟踪文件同样会被 `--untracked-files=all` 报出**）⇒ `unexpected` 非空 ⇒ **K8 必红**。
- 处置：数组追加 `"src/lib/scenario-derivation.ts"`，并把 `=== 7` 改成 `=== 8`（**两处都要改**，只改数组会因长度断言继续红）。
- 定性：**探针口径修订，不是回归**。v2.46 记的「7 条一次写全、后续不再改本文件」是就 REQ-39 自身而言；新批次新增 `src/lib/**` 文件必须登记，否则 K8 就退化成「只要新加文件就红」的一次性断言（与 BUG-17 `D10a` 同一个坑）。验收报告须写明这次修订。

### 5.3 验收用例（AC，逐条可测）

| AC | 内容 | 验证方式 |
| --- | --- | --- |
| AC-1 | 新模块存在、导出正确、无副作用（无 `useState` / `useEffect` / `fetch` / `sessionStorage` 字面） | G1 + 字面扫描 |
| AC-2 | 六个模板键全部有映射；枚举三臂与正向表对账；`custom` 三臂 round-trip 成立 | G2 / G4 / G5 |
| AC-3 | 未选模板建项 ⇒ `collectionScenario === "urban_memory"`（与改前一致） | mock 走查 + `storage` 复核 |
| AC-4 | 家族回忆录类 ⇒ `family_memory`，`customScenarioLabel` 为空 | `storage` 字段复核 |
| AC-5 | 人物传记类 ⇒ `education_memory` | 同上 |
| AC-6 | 地方史志类 ⇒ `urban_memory`（且写点来自映射而非巧合：G7 证明无残留硬编码） | 同上 + G7 |
| AC-7 | 援藏故事类 ⇒ `custom` + 「援藏故事」，且接口 **200**（不 400） | 同上 |
| AC-8 | 企业发展史类 ⇒ `custom` + 「企业发展史」，200 | 同上 |
| AC-9 | 通用访谈类 ⇒ `custom` + 「通用访谈」，200 | 同上 |
| AC-10 | `collectionPlan` 随场景变化且**非空**：`custom` 落 3 条通用提纲；`family_memory` / `education_memory` 落各自提纲 | 项目详情页 + `collectionPlan.outline.length >= 3` |
| AC-11 | 项目档案「口述场景」回显 = label（`custom` 三臂）/ 枚举中文名（其余） | 页面走查（`project-overview-panel.tsx:76-84`） |
| AC-12 | 守门面 0 hunk（`writing-rules.ts` / `src/app` / `src/lib/server` / `upload` / `types/outline.ts` / `outline-session.ts`） | G9 |
| AC-13 | 提纲 prompt 不变：未选模板臂与改动前逐字一致；选模板臂仍由 `writingTemplateKey` 决定章节（`##` 计数为 0） | `verify-req39-prompt` + `verify-req39-outline-template` |
| AC-14 | 存量项目不被改写：`git diff -- storage/projects.json` 中除本轮走查新建的测试项目外无其他项目变化（走查后应恢复） | `git diff` / `git status` |

### 5.4 人工走查路径（mock 即可，5 步）

1. `/projects/new` → 填基本信息 → 选「AI 实时访谈」→ 选模板「援藏故事类」→ 生成提纲 → 确认并开始访谈；
2. 项目档案页看「口述场景」= **援藏故事**；再开 `storage/projects.json` 复核 `collectionScenario: "custom"` + `customScenarioLabel: "援藏故事"`，且 `collectionPlan.outline` 为 3 条；
3. 换「家族回忆录类」重复 ① ⇒ 档案显示「家族记忆」；
4. 重复 ① 但**不选模板**（保持「系统自动匹配（推荐）」）⇒ 档案显示「城市记忆」（与改动前一致）；
5. 上传路径回归：`/upload` 第 3 步手选「非遗传承」建项 ⇒ 档案显示「非遗传承」（证明上传路径未被影响）。

---

## 6. 风险与对策

| # | 风险 | 影响 | 对策 |
| --- | --- | --- | --- |
| R1 | 映射语义被质疑（`biography → education_memory` 对非教育题材不准） | 少数项目仍显示「教育记忆」 | 已在 §4.2 L-2 记录；若总管要求更准，改一行 + G4 开例外（P-37-2），不改结构 |
| R2 | mock 引言句的场景标签变化（「用于城市记忆的资料整理」→「用于家族记忆的资料整理」）导致人工截图基线不一致 | 截图需重拍 | 已核：`tmp/` 内 `资料整理` **0 命中** ⇒ 无探针逐字锁定该句；`cdp-req13-outline.mjs` 的 R39 臂截图按新文案重拍即可 |
| R3 | 5 处替换漏一处（尤其 `:453` / `:489` 两个非 embedded 分支） | 局部回退成 `urban_memory` | G7 计数断言 + §3.2.3 逐行表；漏一处必然打红 |
| R4 | K8 未同步 +1 白名单 ⇒ REQ-33 探针打红被误判为回归 | 验收结论失真 | §5.2 预置处置 + 验收报告显式记录「口径修订」 |
| R5 | `custom` 落库后项目详情 `collectionPlan` 变成通用提纲，被误读为「功能退化」 | 观感 | §2.3-3 已说明非空；`custom` 本就是上传路径对这两类的既有处理 |
| R6 | 用户在提纲步改模板后回「基本信息」步再回来（`persistBasicInfo` 保留键） | 场景与模板不一致 | 键不丢（REQ-39 §3.5 已修）⇒ 每次确认 / 建项都按当前键现算，天然一致 |
| R7 | 非 embedded 页面（`/outline`）行为被误以为也改了 | 走查范围扩大 | §1.1 尾注：该页 `writingTemplateKey` 恒空 ⇒ 运行时零变化，**无需**走查 |
| R8 | 与 REQ-39 刚验收的文件叠加，回归证据混流 | 定位困难 | §8.3 串行：先跑 REQ-39 基线（12/12 + 17/17）再动手，回归失败可二分 |

---

## 7. 待确认（**已于 2026-12-03 全部裁决**）

> **裁决结论（总管 2026-12-03）**：P-37-1~5 **五条全部采纳本稿推荐值，无修改意见** ⇒ 下表「裁决」列即**最终口径**，DS 照此实施与断言，不再另行确认；若实施中发现与下表冲突的约束，**停止并回报**，不得自行改口径。

| # | 问题 | 裁决（2026-12-03） | 依据 / 落地 |
| --- | --- | --- | --- |
| P-37-1 | `local_chronicle → urban_memory` 是否接受？ | ✅ **接受** | 精度问题属已知局限 **L-1**（§4.2 已记录）、不阻塞；G4 保持严格对账、不开例外 |
| P-37-2 | `biography → education_memory` 是否接受？ | ✅ **接受** | 保「唯一逆可对账」、逻辑清晰；G4 / G5 按唯一逆断言 |
| P-37-3 | `custom` 三臂 label 是否带「类」？ | ✅ **不带** | 与上传路径手填风格一致 ⇒ label 逐字为「援藏故事 / 企业发展史 / 通用访谈」 |
| P-37-4 | `general` 落 `custom` + 「通用访谈」还是仍落 `urban_memory`？ | ✅ **落 `custom`** | `general` 本是兜底模板、`custom` 语义合理；AC-9 / G8 按此断言 |
| P-37-5 | 死项 `SCENARIO_WRITING_TEMPLATE.custom`（`writing-rules.ts:122`）是否同批删？ | ✅ **不同批** | 一行删除并入**下次代码批**，不混进 REQ-37 diff ⇒ `writing-rules.ts` 保持 **0 hunk**（G9 硬钉） |


---

## 8. 规模估算与实施序

### 8.1 规模

| 文件 | 动作 | hunk | 行数 |
| --- | --- | --- | --- |
| `src/lib/scenario-derivation.ts` | **新增** | —（整文件） | **+52** |
| `src/components/outline/outline-plan-workspace.tsx` | 改（1 import ＋ 派生值 ＋ 5 处替换 ＋ 1 处 label） | **7** | **+17 −5**（978 → ≈990） |
| `src/components/new-project/new-project-flow.tsx` | 改（1 import ＋ 派生值 ＋ 请求体） | **3** | **+9 −2**（303 → ≈310） |
| **合计** | **3 文件（1 新增）** | **10** | **+78 −7** |

- **0 hunk 守门面**：`src/lib/writing-rules.ts` · `src/lib/types/outline.ts` · `src/lib/outline-session.ts` · `src/app/**` · `src/lib/server/**` · `src/components/upload/**` · `storage/**` · `globals.css`。
- **探针**：新增 1 支（G1~G9）＋ 修订 1 支（REQ-33 K8 两处）；均在 `tmp/`、不入库。
- **工时**：代码 + 自测 0.5–1 天；文档（任务单 + 验收报告）0.5 天。
- **与总管「2–3 文件 / 3–4 hunk」预估的差异说明**：文件数一致（3 个，其中 1 个新增）；hunk 数为 **10**，因为 5 处硬编码分散在 5 个函数体内、相互间隔 60~80 行，diff 默认 3 行上下文**无法合并**。净行数仅 `+78 −7`，风险与工时仍在原估范围内。

### 8.2 建议实施序（单批，5 步）

| 步 | 内容 | 完成判据 |
| --- | --- | --- |
| S1 | 新建 `src/lib/scenario-derivation.ts` ＋ 写 `tmp/verify-req37-scenario-map.mjs` 的 G1~G6 | G1~G6 全绿（此时 G7/G8 仍红 = 红基线） |
| S2 | 改 `outline-plan-workspace.tsx` 7 处 | G7 转绿 |
| S3 | 改 `new-project-flow.tsx` 3 处 | G8 转绿 |
| S4 | 修 K8 白名单 ＋ 跑 G9 ＋ 人工走查 5 步（可选行为臂） | 探针 9/9 ＋ 走查全对 |
| S5 | 全量回归（§5.2）＋ 写 `docs/tasks/REQ-37-验收报告.md` ＋ 更新登记表状态 | 回归表全绿或差异有据 |

### 8.3 排期互斥

- **REQ-39（已 closed）**：本条直接叠在它的落点上（同两个文件）⇒ 动手前先跑 `verify-req39-outline-template` 12/12 ＋ `verify-req39-prompt` 17/17 作基线；
- **REQ-33（待验收）**：模板下拉面；本条不改控件，但 K8 需 +1 ⇒ 若 REQ-33 正在验收，先把 K8 修订口径报备；
- **UI-28（未闭环）**：共用 `outline-plan-workspace.tsx` ⇒ **不得并行**；
- **任何「内容速览」后续条目**：读同一字段，本条先落地后再排。

### 8.4 回退

单批 `git revert`（3 文件，无数据迁移、无 `storage` 结构变更）⇒ 回退后新建项目恢复 `urban_memory`，**存量项目不受影响**（本条从未改历史行）。

---

## 9. 关联与登记

- **登记表同步（v2.47）**：§1.2 新增 `REQ-37` 行 · §三 新增节 · §5.1 新增行，三处同一 token「**PRD 已定稿（2026-12-03）** · 待出任务单 · 待排期」；
- **编号水位（v2.47 记）**：下一可用 **`REQ-40` / `UI-37` / `BUG-19`**（`UI-34/35/36` 已在总管侧分配但未登记，不补行）；
- **死项清理口径变更**：`SCENARIO_WRITING_TEMPLATE.custom → biography`（`writing-rules.ts:122`）由「REQ-37 待清理」改为「**并入下次代码批顺手删，不占 REQ 号**」；本条不同批（P-37-5）；
- **上游文档**：`docs/PRD_REQ-39_提纲按写作模板章节生成.md` §0-D7（明确 REQ-37 另批）· §3.2（模板键入参）· `docs/PRD_REQ-33_建项UI写作模板选择入口.md`（模板下拉来源）；
- **下游文档**：`docs/tasks/REQ-37-task.md`（任务单，**本笔之后出、不入本次文档提交**）· `docs/tasks/REQ-37-验收报告.md`（验收单，待出）；
- **代码锚点速查**：`outline-plan-workspace.tsx:40 / :278 / :360 / :428 / :453 / :489` · `new-project-flow.tsx:74-75 / :89 / :199 / :165-215` · `writing-rules.ts:109 / :113-123 / :146-179` · `ai-interview/route.ts:121-126 / :161-166` · `project-store.ts:253-266` · `oral-history.ts:238-252 / :259-268 / :294-312` · `project-overview-panel.tsx:76-84`。









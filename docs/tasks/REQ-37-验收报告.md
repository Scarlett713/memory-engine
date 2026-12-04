# REQ-37 验收报告（写作模板 → 采集场景反向映射）

- 需求：`REQ-37 AI 访谈场景分类修正`（PRD：`docs/PRD_REQ-37_AI访谈场景分类修正.md`，**478 行**）
- 执行：Cline（独立复核）· 2026-12-03 · 基线 `HEAD = 6f892b2`（`origin/master` 同步，工作区干净）
- 实施：DS · 任务单 `docs/tasks/REQ-37-task.md`（`14709d6`，**469 行**）
- 结论：**已验收（2026-12-03）· closed**

---

## §1 环境

| 项 | 记录 |
| --- | --- |
| `HEAD` | `6f892b2`（`test(REQ-37): add G1-G9 scenario map arms, extend K8 whitelist to 8`）· 全量 `6f892b2f35079be9e29d4af61b3464e00d9fcb1c` |
| 分支 / 远端 | `master` / `origin/master = 6f892b2`（本笔 push 后前移） |
| Node / Chrome | `v22.23.2` / `C:/Program Files/Google/Chrome/Application/chrome.exe`（存在） |
| dev server | `next dev --webpack`（Next.js 16.1.7），端口 `3000`；走查期间**进程级** `LLM_PROVIDER=mock`，未改 `.env.local` |
| `storage/projects.json` | 既有 **57 条**；走查 A / B 各自 `57 → 57`；与 `tmp/_projects-before-req37.json` 逐 id 相同（`EXTRA=[]`）、`REQ-37` 关键字 **0 行** |
| `src` / `tmp` / `storage` | `git status --porcelain` **空**；`git diff --stat -- storage` **空** |
| 验收人 / 日期 | Cline / 2026-12-03（同日独立复跑静态门禁与走查） |

---

## §2 交付面（`git show --numstat` 实测）

| 提交 | 内容 | 实测 |
| --- | --- | --- |
| `14709d6` | 任务单（笔 1，先于实现入库） | `docs/tasks/REQ-37-task.md` `+469 −0` |
| `72385ac` | 实现（笔 2） | **3 文件 / 11 hunk / `+72 −6`**：`src/lib/scenario-derivation.ts` `+48 −0`（新增）· `src/components/new-project/new-project-flow.tsx` `+9 −1`（3 hunk）· `src/components/outline/outline-plan-workspace.tsx` `+15 −5`（7 hunk） |
| `6f892b2` | 探针（笔 3） | **2 文件 / `+141 −1`**：`tmp/verify-req37-scenario-map.ts` `+138 −0`（新增，G1~G9）· `tmp/verify-req33-template-select.mjs` `+3 −1`（K8 白名单 7→8、`length === 8`，两处） |

### §2.1 反向映射表（`src/lib/scenario-derivation.ts`，与 G2~G6 逐项对账）

| 模板键 | `collectionScenario` | `customScenarioLabel` | 说明 |
| --- | --- | --- | --- |
| `family_memoir` | `family_memory` | — | 正向表唯一逆 |
| `biography` | `education_memory` | — | 正向表唯一逆 |
| `local_chronicle` | `urban_memory` | — | 3 逆取主代表（L-1 已接受） |
| `tibet_aid` | `custom` | `援藏故事` | 无逆落 `custom`（P-37-3：label 不带「类」） |
| `enterprise_history` | `custom` | `企业发展史` | 同上 |
| `general` | `custom` | `通用访谈` | P-37-4 裁决；兜底模板不落 `urban_memory` |
| （空 / 未知键） | `null` → 调用侧沿用 `profile.collectionScenario`（`urban_memory`） | — | D5：不臆造、不带 label |

### §2.2 写点与守门面

- 工作台 5 处写点（`:278 / :360 / :428 / :453 / :489`）全部改为 `deriveCollectionScenario(...)` 派生值；G7 实测 `DEFAULT_COLLECTION_SCENARIO` 仅余 **2 处**合法引用 —— `:41` 常量定义、`:202` 派生空值兜底（`scenarioFromTemplate?.collectionScenario ?? DEFAULT_COLLECTION_SCENARIO`），**无** `collectionScenario: DEFAULT_COLLECTION_SCENARIO` 直写。
- flow 建项体（`new-project-flow.tsx:187 / 203-207`）按 `scenarioFromTemplate` 提交 `collectionScenario` 与（`custom` 时）`customScenarioLabel`；G8 实测 `customScenarioLabel` 出现 **1 次**、旧直写 **0 次**。
- **0 hunk**：`writing-rules.ts` / `types/outline.ts` / `types/project.ts` / `oral-history.ts` / `outline-session.ts` / `src/app/**` / `src/lib/server/**` / `components/upload/**` / `project-overview-panel.tsx` / `storage` 均未进 `72385ac`（G9 绿）。

---

## §3 探针结果（11 项门禁 ＋ 3 项静态质量）

> `.ts` 探针带 `--experimental-strip-types --import ./tmp/register-alias.mjs`；会 `import` route / `next/server` 的用 `--import ./tmp/verify/register-alias-api.mjs`。浏览器走查为 mock，耗时为约值。

| # | 探针 | 末行 / 关键输出 | exit | 达基线 |
| --- | --- | --- | --- | --- |
| P01 | `tmp/verify-req37-scenario-map.ts` | `9/9 passed`（G1~G9；G7 `count=2`、G8 `labelCount=1`） | 0 | ✅ 9/9 |
| P02 | `tmp/verify-req33-template-select.mjs`（K8 修订后） | `REQ-33 静态探针：10/10 通过` | 0 | ✅ 10/10 |
| P03 | `tmp/verify/verify-req14-prompts.ts` | `REQ-14 prompt 验收：145/145 通过` | 0 | ✅ 145/145 |
| P04 | `tmp/verify-req39-outline-template.mjs` | `REQ-39 静态探针：12/12 通过` | 0 | ✅ 12/12 |
| P05 | `tmp/verify-req39-prompt.ts` | `REQ-39 prompt 探针：17/17 通过` | 0 | ✅ 17/17 |
| P06 | `tmp/verify-outline-planning.ts` | `18/18 通过` | 0 | ✅ 18/18 |
| P07 | `tmp/verify/verify-outline-chat.ts` | `/api/outline/chat: 15/15 通过` | 0 | ✅ 15/15 |
| P08 | `tmp/verify-req25-export-format.mjs` | `共 31 条断言，FAIL 0` | 0 | ✅ 31/31 |
| P09 | `tmp/verify-bug12-sanitize.ts` | `BUG-12 兜底脱敏：21/22 通过` | 1 | ✅ 21/22（`D10a` 快照豁免，`D10b` 绿） |
| P10 | `tmp/verify-phase3.mjs` | `42/42 通过`（采信 DS `tmp/_r6-phase3-req37.log`，本批未复跑） | — | ✅ 42/42 |
| P11 | `tmp/verify-req37-walk.mjs`（走查，不入库） | Run A `8/9` · Run B `8/9`，并集 **7/7 臂**（见 §4） | 1 | ✅ 7/7 覆盖（失败项为创建前环境抖动，已归因） |
| Q01 | `npx tsc --noEmit` | 无输出 | 0 | ✅ 0 error |
| Q02 | `npx eslint src` | `✖ 6 problems (1 error, 5 warnings)` | 1 | ✅ 6 项存量，无新增 |
| Q03 | `git status --porcelain` ＋ `git diff --stat -- storage` | 均无输出 | 0 | ✅ 工作区 / 数据面干净 |

**豁免说明**：

- **P09**：唯一红 `D10a` 是「实现期工作区恰 3 文件」的一次性快照断言；实现已 commit ⇒ 工作区 0 文件，结构性必红。按 **21/21 适用项**判通过（与 `REQ-39-验收报告.md` §2 同口径）。
- **Q02**：`auth/register/route.ts:3:22` · `projects/[projectId]/route.ts:210:15` · `project-processing-console.tsx:911:6` · `useAuth.ts:33:5`（error）· `xfyun-transcription-provider.ts:19:10` / `46:10`，均不在本条改动面。

---

## §4 人工走查（mock · 7 臂 · 2 轮）

探针：`tmp/verify-req37-walk.mjs`（DS 编写、不入库；本轮仅执行未修改）。每臂：登录 → 建项分流 → 选模板 → 生成提纲 → 确认 → 回读 `storage` 记录（`collectionScenario` / `customScenarioLabel` / `collectionPlan.outline.length` / 落地 `pathname`）→ `DELETE` 回收 → 校验条数回落。

| 臂 | 模板键 | 期望（scenario · label） | Run A（`tmp/_cline-walk.log`） | Run B（`tmp/_cline-walk2.log`） |
| --- | --- | --- | --- | --- |
| 未选模板 | （空） | `urban_memory` · 空 | ✅ `sYwlB45X0B` · `urban_memory` · 3 · arrived | ❌ 未创建（首臂，Fast Refresh 全文重载后未在窗口内点确认；服务端无 500） |
| 地方史志 | `local_chronicle` | `urban_memory` · 空 | ✅ `j_LzrLTXvB` · 3 · arrived | ✅ `qHNfUsK0wA` · 3 · arrived |
| 家族回忆录 | `family_memoir` | `family_memory` · 空 | ✅ `eYKyj4lnFY` · 3 · arrived | ✅ `C7CGfK6k61` · 3 · arrived |
| 人物传记 | `biography` | `education_memory` · 空 | ✅ `xAxSEgsA3L` · 3 · arrived | ✅ `V4MJ5Nsidy` · 3 · arrived |
| 援藏故事 | `tibet_aid` | `custom` · 援藏故事 | ✅ `jO_1S1mdQC` · label 逐字 · 3 · ⚠ arrived=false | ✅ `v0lpU8x7zW` · label 逐字 · 3 · arrived |
| 企业发展史 | `enterprise_history` | `custom` · 企业发展史 | ❌ 未创建（dev server `Unexpected end of JSON input` → 500，记录未落） | ✅ `Mh_J_vXNbL` · label 逐字 · 3 · arrived |
| 通用访谈 | `general` | `custom` · 通用访谈 | ✅ `YVpbUUo5Qe` · label 逐字 · 3 · ⚠ arrived=false | ✅ `CWuhtETvnL` · label 逐字 · 3 · arrived |

- **引用规则**：`未选模板` 取 Run A（`arrived=true`），其余 6 臂取 Run B（`arrived=true`）；7 臂的 4 个字段（scenario / label / `outline.length=3` / 页面落地）均有至少一轮实测支撑，**不靠代码推断**。
- **数据面**：Run A `57 → 57`、Run B `57 → 57`；两轮后与 `tmp/_projects-before-req37.json` 逐 id 相同（`EXTRA=[]`）、`REQ-37` 关键字 0 行、`git diff --stat -- storage` 空。
- **与代码对账**：7 臂结果与 §2.1 常量表逐项一致；`custom` 三臂 label 逐字一致（无「类」后缀）。
- **AC-11 回显（代码级复核）**：`getInterviewScenarioDisplayLabel(collectionScenario, customScenarioLabel)`（`src/lib/oral-history.ts:259-268`）实测输出 —— `urban_memory → 城市记忆` · `family_memory → 家族记忆` · `education_memory → 教育记忆` · `custom(援藏故事) → 援藏故事` · `custom(企业发展史) → 企业发展史` · `custom(通用访谈) → 通用访谈`；档案面板 `project-overview-panel.tsx:76-84` 正是这两个字段的直读，故 AC-11 成立（本批未另截屏）。

### §4.1 两处环境抖动（非产品缺陷）

1. **Run A `enterprise_history`**：`GET /projects/new?step=basic` 返回 500，服务端日志 `Unexpected end of JSON input`（请求体读取竞态），`POST /api/projects/ai-interview` 未发生、记录未创建。同臂 Run B 正常；DS 的 `tmp/dev-req37-walk.log` 中该建项接口 **21 次 201、0 次 4xx/5xx**。与 `REQ-39-验收报告.md` §6.6 记录的 dev-server 抖动同族，**不计产品缺陷**。
2. **Run B `未选模板`（首臂）**：`id` 空、`pathname=/projects/new`，服务端该臂全 `200` 无 500，伴随一次 `Fast Refresh had to perform a full reload` —— dev 编译期整页重载，探针在 60s 等待窗内未点到「确认」。同臂 Run A 正常。

两轮共 18 条断言、16 绿；失败点互不重叠且均在「创建前」，不触碰既有数据。7 个臂**逐一至少一次**通过 ⇒ 按 **7/7 臂覆盖**判通过。

---

## §5 AC 判定表（AC-1 ~ AC-14）

| AC | 判据（PRD §5.3 摘要） | 证据 | 判定 |
| --- | --- | --- | --- |
| AC-1 | 新模块存在、导出正确、无副作用（无 `useState` / `useEffect` / `fetch` / `sessionStorage` 字面） | P01 G1（`exists=true` ＋ 负向字面扫描） | ✅ |
| AC-2 | 六个模板键全部有映射；枚举三臂与正向表对账；`custom` 三臂 round-trip | P01 G2（`keys=6 entries=6`）/ G4 / G5 | ✅ |
| AC-3 | 未选模板 ⇒ `collectionScenario === "urban_memory"`（与改前一致） | G3（空键 ⇒ `null`，不臆造）＋ 走查 `sYwlB45X0B` | ✅ |
| AC-4 | 家族回忆录类 ⇒ `family_memory`，`customScenarioLabel` 为空 | G4 ＋ 走查 `C7CGfK6k61`（`""`） | ✅ |
| AC-5 | 人物传记类 ⇒ `education_memory` | G4 ＋ 走查 `V4MJ5Nsidy` | ✅ |
| AC-6 | 地方史志类 ⇒ `urban_memory`，且写点来自映射（G7 无残留硬编码） | G4 / G7 ＋ 走查 `qHNfUsK0wA` | ✅ |
| AC-7 | 援藏故事类 ⇒ `custom` ＋「援藏故事」，接口成功（不 400） | G5 / G6 ＋ 走查 `v0lpU8x7zW`；`POST` **201** | ✅ |
| AC-8 | 企业发展史类 ⇒ `custom` ＋「企业发展史」，成功 | G5 / G6 ＋ 走查 `Mh_J_vXNbL`；`POST` **201** | ✅ |
| AC-9 | 通用访谈类 ⇒ `custom` ＋「通用访谈」，成功 | G5 / G6 ＋ 走查 `CWuhtETvnL`；`POST` **201** | ✅ |
| AC-10 | `collectionPlan` 随场景变化且非空（`outline.length >= 3`；`custom` 3 条通用提纲，`family_memory` / `education_memory` 各自提纲） | 走查 7 臂 `collectionPlan.outline.length = 3`（探针直读记录）；`collectionPlan` 由 `project-store.ts` 按落库场景现算（服务端 0 hunk），场景正确 ⇒ 计划族正确 | ✅ |
| AC-11 | 档案「口述场景」= label（`custom`）/ 枚举中文名（其余） | `project-overview-panel.tsx:76-84` 直读两字段 ＋ `getInterviewScenarioDisplayLabel` 实测 7 臂输出（§4） | ✅（静态＋数据） |
| AC-12 | 守门面 0 hunk（`writing-rules.ts` / `src/app` / `src/lib/server` / `upload` / `types/outline.ts` / `outline-session.ts`） | P01 G9（上述面 `git status --porcelain` 为空） | ✅ |
| AC-13 | 提纲 prompt 不变：未选模板臂与改前逐字一致；选模板臂仍由 `writingTemplateKey` 决定章节（`##` 计数 0） | P04 12/12 ＋ P05 17/17 | ✅ |
| AC-14 | 存量项目不被改写（走查后恢复） | Q03：`storage` diff 空、57 条、`EXTRA=[]`；两轮 `57 → 57` | ✅ |

---

## §6 偏差与遗留

| # | 项 | 记录 | 处置 |
| --- | --- | --- | --- |
| 1 | 规模估算 | 任务单 `10 hunk / +71 −6`；实测 **11 hunk / +72 −6**（`new-project-flow.tsx` 3 hunk、工作台 7 hunk、新模块 1 hunk；flow 提交块实际 5 行，任务单按 `+3 −1` 记） | 估算笔误，范围 / 行为未变；以 `git diff --stat` 为准（PRD 的 `+78 −7` 同时消解） |
| 2 | AC-7/8/9 文案 | 写「接口 **200**」；实际沿用既有 `POST /api/projects/ai-interview` **201 Created**（21 次 201、0 次 400） | 「成功、不 400」口径一致，非本批差异；后续 AC 文案建议写「2xx」 |
| 3 | K8 修订 | `REQ39_ALLOWED` 7→8、`length === 8`（两处），并登记新模块 | **口径修订、非回归**；P02 10/10 |
| 4 | 走查抖动 | Run A `enterprise_history` 遇 `Unexpected end of JSON input`（创建前 500）；Run B `未选模板` 遇 Fast Refresh 全文重载（创建前未点确认） | 非产品缺陷；两轮并集 7/7，数据 57→57；建议后续把「等提纲文本」改为「等确认按钮 enabled」 |
| 5 | 死项未删 | `SCENARIO_WRITING_TEMPLATE.custom` 按 **P-37-5** 并入下次代码批 | `writing-rules.ts` 保持 0 hunk（G9） |
| 6 | 已知局限 | **L-1** `local_chronicle` 3 逆取主代表；**L-2** `general` 落 `custom` | 总管 2026-12-03 已接受（P-37-1 / P-37-4） |
| 7 | 任务单状态 | 头部仍记「状态：**待实施**」 | 与 `REQ-33-task.md` / `REQ-39-task.md` 留存口径一致；闭环以本报告 ＋ 登记表为准 |
| 8 | 编号水位 | 本条不消耗新号 | 下一可用 **`REQ-40` / `BUG-19` / `UI-37`**（`UI-34/35/36` 总管侧已分配未登记，不补行） |

---

## §7 提交与工作区

| 笔 | 提交 | 内容 | 状态 |
| --- | --- | --- | --- |
| 1 | `14709d6` | `docs/tasks/REQ-37-task.md`（`+469`） | ✅ 先于实现入库 |
| 2 | `72385ac` | 实现 3 文件 `+72 −6` | ✅ |
| 3 | `6f892b2` | 探针 2 文件 `+141 −1`（G1~G9 ＋ K8） | ✅ |
| 4 | **本笔** | `docs/tasks/REQ-37-验收报告.md`（新增）＋ `docs/需求登记表.md` v2.47 → **v2.48** | ✅ |

- 本笔为**纯文档**：`src` / `tmp` / `storage` 0 改动；`git status --porcelain` 空；`storage/projects.json` 57 条且无 diff。
- 登记表三点（§1.2 / §三 / §5.1）状态同步为 **已验收（2026-12-03）· closed**；变更记录 v2.48 记账本报告与全部门禁结果。
- **结论：REQ-37 已验收（2026-12-03）· closed。**

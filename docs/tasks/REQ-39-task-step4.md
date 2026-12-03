# REQ-39 任务单 · 提纲按写作模板章节生成（**第 4 步 / 共 4 步 · 探针补全 ＋ 全量回归 ＋ 验收闭环**）

- 执行人：**DS**（本单由 Cline 出稿，**Cline 不碰 `src/`**；2026-12-03）
- 状态：**待实施**（执行完按 §9 回报；Cline 复核后交总管验收）
- 上游（口径唯一来源）：`docs/PRD_REQ-39_提纲按写作模板章节生成.md` —— **D1~D9 / AC-1~AC-14 / P-39-1..6 全部以 PRD 为准**；步序以 `docs/tasks/REQ-39-task.md` §7.1 的 **4 步口径**为准（总管 2026-12-02 裁决 ⑥：mock 并入第 2 步）。
- 基线：`HEAD = 9168245`（`test(REQ-39): add S6/S7/S8 static arms, restore phase3 baseline to 42/42`）；开工前 `git status --porcelain` **除本单外为空**；分支 `master`，`origin/master` 同在 `9168245`（**本单三笔不 push**）。
- 前置链路（均已落库）：`87aa286` / `8896fe8`（第 1 步契约层）→ `9800446`（第 2 步 prompt ＋ mock）→ `a527ec6` / `6a87d1a`（第 3 步静态臂 ＋ 前端／会话）→ `9168245`（S6/S7/S8 静态臂）。
- 本步规模：**默认 `src` 0 hunk**；只改探针 ＋ 新增验收报告 ＋ 登记表 / 任务索引 ＋ step3 §4.2 两行口径修正。若真模型验收发现产品缺陷，**停手上报**，不得在本步顺手改 `src`（见 §8 停手条件）。
- 一句话：把第 3 步之后的「探针口径债」一次还清（3 处），用 **`LLM_PROVIDER=ark` 真模型**跑通 **未选模板 / `family_memoir` / `general`** 三臂，逐条判定 **AC-1~AC-14**，最后把 `docs/需求登记表.md` 推进到 **v2.46**。

---

## 0. 本步裁决台账（2026-12-03 · 施工依据）

| # | 事项 | 本单口径 | 依据 / 影响 |
| --- | --- | --- | --- |
| ① | 步序 | **第 4 步 / 共 4 步**；不再使用「第 5/6 步」旧编号 | `REQ-39-task.md` §7.1 ＋ step2 §0.1 裁决 ⑥ |
| ② | `phase3` 的 41/42 | **两个独立问题**：**(a)** `tmp/verify-phase3.mjs:171-178` 仍按 REQ-36 之前的 `?step=route` 断言，现行 Q4 是「DOM 回 route、地址栏可保留 `?step=outline`」⇒ 已改断言，A 臂已 **PASS**；**(b)** 整轮仍有 **G 段已知抖动**（POST 201、项目已建、SPA 未跳，脚本 `:396` 自己就注明「偶发」）⇒ **重启 server 后最多复跑 3 次**，以 **42/42** 为准 | Cline 2026-12-03 修后首跑 **41/42**（A 臂绿、唯一红 = G），同日复跑 **42/42**；`9168245` 只动了 REQ-39 静态探针，并未改 phase3 本体 |
| ③ | `cdp-req13-outline` 的 23 项旧基线 | **不再要求 23/23**。REQ-36 已把上传支路从提纲步拆走，旧 **13-B / 13-C / 13-D** 的「确认并继续 → 分流 → `/upload`」路径当前不可达（Cline 实测在 `13-B` 的 `确认并继续` 处报「找不到按钮」）⇒ 本步只跑 **outline-only 双路径臂**（13-A ＋ 13-E ＋ R39 模板臂），旧臂保留为历史代码、不计门禁 | REQ-36 落地形态；PRD §5.2 的「cdp 真模型臂」按本单收窄解释 |
| ④ | 双路径定义 | **未选模板（`""`）** 与 **已选模板** 两条真实产品路径；已选模板再分 **`family_memoir`（5 章，AC-1 恰 10 题）** 与 **`general`（3 章，AC-2 6–12 题、每章 ≥2）** | PRD §5.4 AC-1/2/3；D4 |
| ⑤ | 真模型 provider | 双路径与人工复核一律 **`LLM_PROVIDER=ark`**、`LLM_MODEL=deepseek-v4-flash`；**不得**用 mock 结果代替 AC-1/2/7/14 的真模型判读 | PRD R9/R10；`.env.local` 现状 |
| ⑥ | 两条**允许的非全绿** | ① `verify-bug12-sanitize.ts` **21/22**，唯一红 = `D10a`（实现期「工作区恰 3 文件」的**一次性**断言；当前已 commit、工作区 0 文件 ⇒ 结构性必红，**豁免**，判定按 **21/21 适用项全过**）；② `eslint src` **6 problems（1 error ＋ 5 warnings）** 为**存量**，不得新增 | BUG-12 探针 `:222-226`；AC-13 原文 |
| ⑦ | `bug19` W4 | Cline 在本机**长驻 dev server** 上实测 **5/6**（W4 停在 `/upload`，W1/W2/W2b/W3/W5 全绿）。**先重启 dev server 再复跑**；重启后仍红 ⇒ 按 §8 停手上报，**不得**写入豁免 | W4 是「导航落到 `/projects/<id>?autostart=1`」的硬断言；长驻 dev server 的 HMR / RSC 缓存是首要嫌疑 |
| ⑧ | 登记表水位 | v2.46 记 **下一可用 `REQ-40` / `BUG-19` / `UI-37`**；`UI-34 / UI-35 / UI-36` 已在总管侧分配但**未登记**，本批**不补行、不占号**；v2.45 的「下一可用 `UI-34`」表述**只在 v2.46 新行更正，不回改历史行** | 总管裁决 ③（`REQ-39-task.md` §0） |
| ⑨ | REQ-37 死项 | `SCENARIO_WRITING_TEMPLATE.custom → biography` 死代码**不在本批清理**；只在登记表 v2.46 的 REQ-39 备注里留一句「REQ-37 另批」 | PRD D7 / P-39-6 |
| ⑩ | 验收 token | REQ-39 三处状态一律 **`已实施（2026-12-03）· 待验收`**；**不得**写「已验收」——只有总管能签验收 | 登记表既有状态机 |


---

## 1. 开工前检查（逐条必须为真，否则停手）

```powershell
git rev-parse --short HEAD          # 期望 9168245
git status --porcelain             # 期望除本单外为空
git log --oneline -4                # 期望含 9800446 / 6a87d1a / 9168245
Get-Content .env.local | Select-String 'LLM_PROVIDER|LLM_MODEL'   # 期望 ark / deepseek-v4-flash
curl.exe -s -o NUL -w "%{http_code}" http://localhost:3000   # 期望 200 或 307（未登录跳 /login）
Test-Path 'C:\Program Files\Google\Chrome\Application\chrome.exe'       # 期望 True
```

> **必须重启 dev server 再做本步**。Cline 预跑时 3000 端口是长驻进程（`next dev --webpack`），`bug19` 的 W4 在该进程上复现红；重启可排除 HMR / RSC 缓存。重启命令按仓库既有方式（`npm run dev`），不要在探针里另起 3000。

环境记录（写进验收报告）：

| 项 | 记录 |
| --- | --- |
| `HEAD` | `9168245` |
| `LLM_PROVIDER` / `LLM_MODEL` | `ark` / `deepseek-v4-flash` |
| dev server 启动时间 | 待填 |
| Chrome 路径 | `C:/Program Files/Google/Chrome/Application/chrome.exe` |
| `storage/projects.json` | 57 条既有业务数据；P03 / P08 跑后必须回落 |
| 验收人 / 日期 | DS / 2026-12-03 |

---

## 2. 探针总表（12 项门禁 ＋ 2 项静态质量）

> 所有命令均在仓库根执行。**加载器不是可选项**：`.ts` 探针用 `--experimental-strip-types --import ./tmp/register-alias.mjs`；会 `import` route / `next/server` 的探针用 `--import ./tmp/verify/register-alias-api.mjs`。Cline 2026-12-03 预跑数字见「预跑」列。

| # | 探针 | 命令（逐字） | 期望 | 预跑（2026-12-03） |
| --- | --- | --- | --- | --- |
| P01 | REQ-39 静态臂 | `node tmp/verify-req39-outline-template.mjs` | **12/12 · exit 0** | **12/12 · exit 0** |
| P02 | REQ-39 prompt 运行时 | `node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify-req39-prompt.ts` | **17/17 · exit 0** | **17/17 · exit 0** |
| P03 | AC-8/9/10 手工臂 | `node tmp/verify-req39-ac8-10.mjs` | **13/13 · exit 0** | 未跑（需 `LLM_PROVIDER=mock` ＋ 重启，见 §4.5） |
| P04 | REQ-14 prompt 锁定 | `node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify/verify-req14-prompts.ts` | **145/145 · exit 0** | **145/145 · exit 0** |
| P05 | REQ-25 导出格式 | `node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify-req25-export-format.mjs` | **31/31 · exit 0** | **31/31 · exit 0**（裸 `node` 会 `ERR_MODULE_NOT_FOUND: @/lib`，**必须带加载器**） |
| P06 | 提纲规划 | `node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify-outline-planning.ts` | **18/18 · exit 0** | **18/18 · exit 0** |
| P07 | 提纲 chat | `node --import ./tmp/verify/register-alias-api.mjs tmp/verify/verify-outline-chat.ts` | **15/15 · exit 0** | **15/15 · exit 0** |
| P08 | 三步流程回归 | `node tmp/verify-phase3.mjs` | **42/42 · exit 0**（重启后；G 抖动最多复跑 3 次） | 修后 **41/42 · exit 1**（A 臂已绿；G 抖动）→ 同日复跑 **42/42 · exit 0** |
| P09 | REQ-33 模板选择 | `node tmp/verify-req33-template-select.mjs` | **10/10 · exit 0** | **10/10 · exit 0** |
| P10 | BUG-12 脱敏 | `node --import ./tmp/verify/register-alias-api.mjs tmp/verify-bug12-sanitize.ts` | **21/22 · exit 1**，`D10a` **豁免**；`D10b` 必须绿 | **21/22 · exit 1**（`D10a` 0 文件） |
| P11 | BUG-19 导航窗口 | `node tmp/verify-bug19-navigation-window.mjs` | **6/6 · exit 0**（重启 server 后） | **5/6 · exit 1**（W4，见 §0⑦） |
| P12 | 双路径真模型 | 见 §4.1 三条命令 | **9/9 ＋ 10/10 ＋ 10/10 · 全 exit 0** | **9/9（未选）· 10/10（family）· 10/10（general）** |
| Q01 | TypeScript | `npx tsc --noEmit` | **0 error · exit 0** | **exit 0** |
| Q02 | ESLint | `npx eslint src` | **6 problems（1 error / 5 warnings）· exit 1**，与基线逐项一致 | **6 problems** |

### 2.1 判定口径

- P01~P12 的「通过」= **末行数字达标 ＋ `exit 0`**；P10 / Q02 是**登记在案的非 exit 0 基线**，判据分别为「`D10b` 绿 ＋ 21 条适用项全绿」与「6 项存量逐项不变」。
- P03 与 P12 的 provider 不同：P03 用 **mock**（验交互与持久化，不判题量质量）；P12 用 **ark**（判 AC-1/2/14）。**不得混用**。
- 任何一项比上表**多红一条**即停手（§8），不得用「历史如此」解释新增红。

---

## 3. 必须先做的 3 处探针修复（C1 提交内容）

> 这 3 处都是**测试口径债**，不是产品缺陷。Cline 已在工作区完成修改并预跑验证（phase3 仍受 G 抖动，见 §3.2）；DS 只负责**复核 diff → 提交 → 复跑**，不要重写。

### 3.1 P05 `req25` 加载器缺失（命令层）

`REQ-39-task-step3.md` §4.2 原命令是裸 `node tmp/verify-req25-export-format.mjs`，在 Node 22 下因 `@/lib` 别名直接崩（`ERR_MODULE_NOT_FOUND`）。**正确命令**：

```powershell
node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify-req25-export-format.mjs
```

在 **C3** 同批把 step3 §4.2 命令块的 `req25` 行补加载器；并把该块 `phase3` 行的 `41/42（R2 存量红）` 及表后第 4 条中的 `41/42` 数字改为 **`42/42（R2 已修；G 抖动最多复跑 3 次）`**，否则 step3 的旧基线与本单冲突。

### 3.2 P08 `phase3` 旧路由断言过期（探针逻辑，已改）

- 文件：`tmp/verify-phase3.mjs:171-178`（Cline 已改，行号以文本定位为准）。
- 旧断言：`redirected.search === "?step=route"`。
- 现行事实（REQ-36 Q4）：307 后**地址栏可保留 `?step=outline`**，但挂载后的 DOM 已回落到 `new-step-route`；`:181` 的 `aIds === ["new-step-route"]` 断言是绿的。
- 新断言：路径为 `/projects/new`，且 `search` ∈ `{ "?step=route", "?step=outline" }`；**DOM 必须为 route**（由 `:181` 守住）。

```js
check(
  "旧路由 307 后经 Q4 回落到分流步（DOM 为 route；URL 允许保留 ?step=outline）",
  redirected.path === "/projects/new" &&
    (redirected.search === "?step=route" || redirected.search === "?step=outline"),
  `${redirected.path}${redirected.search}`,
);
```

- 修后实测：**A 臂 PASS**（`/projects/new?step=route`，`aIds=["new-step-route"]`）。
- **剩余 41/42 不是本断言**：唯一红是 G 段「POST 201 但 SPA 未跳」，脚本 `:396` 注释已把它标为「已知抖动」。处理：**重启 dev server**，整轮最多复跑 **3 次**，取 **42/42**；Cline 同日复跑已取得 **42/42 · exit 0**（同一长驻 server，G 本次通过）。若 DS 3 次都红且 G 持续 `path=/projects/new`，按 §8 停手，贴 `G 段路径变迁` 全文，**不要**改产品代码或删断言。

> **P08 的 storage 副作用**：G / J3 段会真实建项，脚本在成功路径会 `DELETE` 自建项目；但 **G 失败时可能留下 `A-基本步项目名`**。跑前记录 `storage/projects.json` 条数与 id 集合；跑后若多出本次新 id，按日志里的 `gPid` / `j3Pid` 走 `DELETE /api/projects/<id>` 清理。**不要**直接跑 `tmp/cleanup-probe-projects.mjs` 的按名匹配——它会把历史同名项一起删。

### 3.3 P12 `cdp-req13-outline` 增加双路径模式（探针能力）

Cline 已在该文件加入（DS 只需复核）：

| 能力 | 行为 |
| --- | --- |
| `R39_TEMPLATE_KEY` | 空 / 未设 = 未选模板；`family_memoir` / `general` = 进提纲步后等 select hydration，写值并派发 `change` |
| `R39_OUTLINE_ONLY=1` | 跑完 13-E ＋ 13-A ＋ R39 模板臂后**提前退出**，不再进入 REQ-36 已废弃的 13-B/C/D |
| 落盘 | `tmp/_req39-outline-<key|none>-a.md` / `-b.md`，供 AC-1/2/7/14 人工判读 |
| 步骤修复 | `enterOutlineStep()` 改为 `basic → route（点 AI 实时访谈）→ outline`，与 REQ-36 现行步骤序一致 |

> 旧 13-B/C/D 代码**保留但不执行**；不要为了「全绿」去修旧上传分支——它已不是现行产品路径。

### 3.4 C1 提交范围

```powershell
git add -f tmp/cdp-req13-outline.mjs tmp/verify-phase3.mjs
git diff --cached --stat      # 期望 2 files changed，无 src / docs
git commit -m "test(REQ-39): stabilize probe runners and add real-model dual-path arms"
```

- `tmp/` 下**未跟踪文件**被 `.gitignore:54` 屏蔽，**必须 `-f`**；C1 只加这 2 个探针，不要把整个 `tmp/` 入库。现有已入库例外仅 3 个：`tmp/verify-req33-template-select.mjs`、`tmp/verify-req39-outline-template.mjs`、`tmp/verify/verify-req14-prompts.ts`。
- 注意：`tmp/verify-phase3.mjs` 与 `tmp/cdp-req13-outline.mjs` **此前都未被跟踪**，C1 是「以新文件入库」，`git show --stat` 会显示很大的新增量（phase3 约 1.2k 行、cdp 约 550 行），不是重写；复核看 `R39_*` / `?step=outline` 关键段即可。
- `tmp/verify-req39-ac8-10.mjs` **不加入 C1**（C1 必须严格 2 文件）；若本步需要长期留档，C2/C3 之后再另开 `test(...)` 提交，不要混入本单三笔。
- step3 任务单的文档修正**不进 C1**，放 C3，保证 test 提交只含探针。

---

## 4. 真模型验收（P12 ＋ AC-1/2/7/14）

### 4.1 三条命令（逐条跑，逐条记）

```powershell
# ① 未选模板（AC-3 对照臂）
$env:R39_OUTLINE_ONLY='1'; Remove-Item Env:R39_TEMPLATE_KEY -ErrorAction SilentlyContinue
node tmp/cdp-req13-outline.mjs

# ② family_memoir（AC-1：5 章 × 2 题 = 10）
$env:R39_OUTLINE_ONLY='1'; $env:R39_TEMPLATE_KEY='family_memoir'
node tmp/cdp-req13-outline.mjs

# ③ general（AC-2：3 章、6–12 题、每章 ≥2）
$env:R39_OUTLINE_ONLY='1'; $env:R39_TEMPLATE_KEY='general'
node tmp/cdp-req13-outline.mjs

# 跑完清理环境变量
Remove-Item Env:R39_OUTLINE_ONLY, Env:R39_TEMPLATE_KEY -ErrorAction SilentlyContinue
```

每条都要保存 **完整 stdout** 到验收报告附录（至少保留末行汇总 ＋ 三次提纲正文的路径）。Cline 预跑结果：

| 臂 | 结果 | 题数（两次生成） | `#` / `##` | 章标题泄漏 |
| --- | --- | --- | --- | --- |
| 未选模板 | **9/9 · exit 0** | 10 / 10 | 1 / 0 | 不适用 |
| `family_memoir` | **10/10 · exit 0** | 10 / 10 | 1 / 0 | `[]` |
| `general` | **10/10 · exit 0** | 8 / 9（a=8、b=9；模型非确定） | 1 / 0 | `[]` |

### 4.2 AC-1 人工判读（必须做，不能只看计数）

打开 `tmp/_req39-outline-family_memoir-a.md`，逐条核对：

1. 题数 **恰 10**；编号 `1、` ~ `10、` 连续；
2. `#` 恰 1、`##` 0、`**` 0、`- ` 0、`1. ` 0、`>` 0、表格 0；
3. **相邻 2 题同属一章维度**，映射应为：
   - 1–2 → 一、家族渊源与迁徙历程
   - 3–4 → 二、家族成员与代际脉络
   - 5–6 → 三、家族重要往事与节点
   - 7–8 → 四、家风家训与传承故事
   - 9–10 → 五、家族记忆与情感寄语
4. 提纲正文**不得出现**上述章标题字面（`leaked=[]`）。

Cline 预跑样本（2026-12-03）完全符合：10 题、1/0、粗体 0、破折号 0、有序点 0、引用 0、表格 0，且 1–2 / 3–4 / 5–6 / 7–8 / 9–10 的语义分组与五章一一对应。

### 4.3 AC-2 人工判读

打开 `tmp/_req39-outline-general-a.md`：

- 题数 **6 ≤ n ≤ 12**（预跑 a=8 / b=9；**不得**把「=9」写成判据，总管裁决 ⑧ 明确区间不收窄）；
- 每章 ≥2 题；3 章维度为「背景与缘起 / 主要经历与关键事实 / 认识、评价与展望」；
- 格式红线同 AC-1；正文**不得**出现章标题。

### 4.4 AC-7 多轮 chat（真模型 ＋ 人工）

P02 的 B5 已在 mock 侧验「带键多轮后题数不变、仍无 `##`」；**真模型侧仍须人工做一轮**：

1. 在提纲步选 `family_memoir`，生成后打开对话区；
2. 发一条改写指令（如「把第 3、4 题合并，语气更口语」），确认请求体带 `writingTemplateKey`（DevTools Network 或服务端日志）；
3. 再发一条「请给提纲加章节标题」，模型应**拒绝**（规则 12 / 规则 8），输出仍无 `##`；
4. 断言：改写后 `##=0`、题数 8–12、无章标题；保存前后两份 md 与截图。

### 4.5 AC-8 / AC-9 / AC-10（P03，mock 交互臂）

先切 mock 并重启（**P03 专用，不与 P12 同 server**）：

```powershell
# 1) 编辑 .env.local：`LLM_PROVIDER=ark` → `# LLM_PROVIDER=ark`；`# LLM_PROVIDER=mock` → `LLM_PROVIDER=mock`；重启 dev server
# 2) 跑 P03
node tmp/verify-req39-ac8-10.mjs        # 期望 13/13 · exit 0
# 3) 跑完立即改回 ark 并再次重启，做 §4.1 的真模型臂
```

P03 覆盖（13 条）：登录 / 基本信息→选择方式 / 选择方式→提纲步（select 已 hydration）/ 600ms 内选 `family_memoir` 首次即 10 题 / AC-8 提示条出现 / 切换模板不自动重排 / 覆盖确认取消后提纲与历史不变 / AC-9 route↔outline 往返 / `?step=outline` 冷启动回填 / sessionStorage 键一致 / AC-10 建项跳转 / `storage/projects.json` 的 `writingTemplateKey` 与所选一致。

> P03 会真实建项并写 `storage/projects.json`；脚本末尾会清理 `REQ39` 前缀项目。**跑前备份 `storage/projects.json`**，跑后确认只少了测试项。

### 4.6 AC-10 手工补证（活路径）

即使 P03 绿，也要手工留一条 `storage/projects.json` 证据：

```powershell
$p = Get-Content storage/projects.json -Raw -Encoding UTF8 | ConvertFrom-Json
$p | Sort-Object createdAt -Descending |
  Select-Object -First 3 id,projectName,writingTemplateKey,createdAt | Format-Table -AutoSize
```

> `storage/projects.json` 的顶层是**数组**（不是 `{ projects: [...] }`）；上面写法已按实际结构。若 `writingTemplateKey` 列整列为空，先确认最新项目确由 P03 创建，再看 `outlineDraftMarkdown` 是否含模板分组。
>
> **跑 P03 前先记 `$before = $p.Count`，跑完再记 `$p.Count`，应回落到 `$before`**（P03 会 `DELETE` 自建项目）；Cline 预跑基线为 **57 条既有业务数据**，且已删除 P08 两次运行新建的 2 条 `A-基本步项目名`。

判据：最新测试项目的 `writingTemplateKey` = 提纲步所选值（`family_memoir`）；若为空且不是旧项目，AC-10 红。

---

## 5. AC 判定表（DS 逐条填「判定 / 证据」）

| AC | 判据（PRD §5.4） | 本单证据 | 预跑状态 | DS 判定 |
| --- | --- | --- | --- | --- |
| AC-1 | `family_memoir`：题数 10；`#`1 / `##`0 / `**`0 / `- `0；`1、`~`10、` 连续；相邻 2 题同章 | P12 family 10/10 ＋ `tmp/_req39-outline-family_memoir-a.md` 人工映射 | **PASS（10/10，10 题）** | 待填 |
| AC-2 | `general`：6–12 题；每章 ≥2；格式同 AC-1 | P12 general 10/10 ＋ `...-general-a.md` | **PASS（8 题，区间内）** | 待填 |
| AC-3 | 未选模板：请求体**无** `writingTemplateKey`；prompt 与基线逐字一致 | P12 未选 9/9 ＋ P02 的 A1/A2 基线臂 | **PASS（9/9）** | 待填 |
| AC-4 | 传 `""` / `null` 同 AC-3 | P02 17/17（空串 / null 臂） | **PASS** | 待填 |
| AC-5 | 非法键 `"nope"`：HTTP 200 正常出提纲，prompt 同 AC-3，不 400、不回落 `biography` | P02 17/17 | **PASS** | 待填 |
| AC-6 | prompt 含模板名 ＋ 5 章标题逐字；仅 1 段 `Writing template (coverage dimensions only`；不含 `##` | P02 17/17 | **PASS** | 待填 |
| AC-7 | 多轮 chat 同键；改写后 `##`0、题数 8–12；要求加章节标题时拒绝 | P02 B5（mock）＋ §4.4 真模型人工 | **PARTIAL** | 待填 |
| AC-8 | 生成后换模板：提示条 ＋「按当前模板重新生成」；点击弹覆盖确认；取消后提纲 / 历史不变 | P03 13/13 ＋ 截图 | **待跑** | 待填 |
| AC-9 | route↔outline 往返、`?step=outline` 刷新、sessionStorage 键一致 | P03 13/13 ＋ 截图 | **待跑** | 待填 |
| AC-10 | 建项 POST 带提纲步所选键；`storage/projects.json` 一致 | P03 13/13 ＋ §4.6 手工 | **待跑** | 待填 |
| AC-11 | `git diff --stat -- src/lib/writing-rules.ts src/lib/server/process-project.ts src/app/api/projects` **全空** | Cline 实测 `87aa286^..HEAD` 该三面 **0 hunk** | **PASS** | 待填 |
| AC-12 | §2 探针达基线 | P01~P12；P10 豁免、**P11 重启后须 6/6、P08 须 42/42（G 抖动最多 3 次）** | **PARTIAL（P03 / P11 待收口；P08 已 42/42）** | 待填 |
| AC-13 | `tsc` 0 error；`eslint src` 无新增 | Q01 exit 0；Q02 6 项存量 | **PASS** | 待填 |
| AC-14 | 任一模板：`##`0、`**`0、`- `0、`1. `0、`>`0、表格 0 | 六份落盘 md（3 臂 × a/b）全量正则扫描（Cline 实测全部 0） | **PASS（六份均已扫）** | 待填 |

> 判定只能填 **PASS / FAIL / PARTIAL**，并写证据路径 / 命令 / 行号；**不得**用「应该」「看起来」。


---

## 6. 登记表 v2.46 回写清单（C3 提交内容）

> 只改 `docs/需求登记表.md`、`docs/tasks/REQ-39-task.md` 与 `docs/tasks/REQ-39-task-step3.md`（仅 §4.2 两行）；**不改历史版本的正文**，只在 v2.46 新行里更正。行号一律**文本定位**（当前文件 1438 行，新增 1 行变更记录后整体 +1）。

### 6.1 五处状态同步（同一 token）

| 位置 | 现文 | 改为 |
| --- | --- | --- |
| 表头 `- 版本：` | `v2.45` | **`v2.46`** |
| 表头 `- 更新日期：` | `2026-12-02` | **`2026-12-03`** |
| §1.2 REQ-39 行「状态」列 | `**PRD 已出（待排期）** · …` | **`已实施（2026-12-03）· 待验收`** ＋ 实现链 / 验收单 / 探针结论摘要 |
| §三 REQ-39 节首「状态」bullet | `**PRD 已出（待排期）** —— …` | **`已实施（2026-12-03）· 待验收`** —— 保留 PRD 链接，追加实现链与验收结论 |
| §5.1 REQ-39 行「状态」列 | `**PRD 已出（待排期）**` | **`已实施（2026-12-03）· 待验收`** |

### 6.2 新增 v2.46 变更记录（放在 `v2.45` 行之前）

```markdown
- v2.46（2026-12-03）：**REQ-39 第 4 步验收闭环（3 处探针口径修复 ＋ ark 真模型双路径 ＋ 登记表推进）—— 本版只动文档与探针，`src` 0 hunk、`storage` 无新增业务数据** —— ① **探针修复（C1）＋ step3 文档同步（C3）**：`tmp/verify-phase3.mjs:171-178` 的旧路由地址断言按 REQ-36 Q4 改为「DOM 必须 route、URL 允许 `?step=outline`」⇒ **A 臂 PASS**（同日复跑整轮 **42/42**；G 段有已知抖动）；`tmp/cdp-req13-outline.mjs` 增加 `R39_TEMPLATE_KEY` / `R39_OUTLINE_ONLY` 双路径臂并落盘提纲；`REQ-39-task-step3.md` §4.2 的 `req25` 命令补 `--experimental-strip-types --import ./tmp/register-alias.mjs`（裸 `node` 会 `ERR_MODULE_NOT_FOUND`）。② **真模型双路径（ark / deepseek-v4-flash）**：未选模板 **9/9**（10 题、无 `##`）；`family_memoir` **10/10**（恰 10 题、5 章 ×2、零章标题泄漏）；`general` **10/10**（8 题 ∈ [6,12]、零章标题泄漏）。③ **全量回归**：静态 **12/12** · prompt **17/17** · req14 **145/145** · req25 **31/31** · planning **18/18** · chat **15/15** · phase3 **42/42**（首跑 41/42，G 抖动；同日复跑通过） · req33 **10/10** · bug12 **21/22**（`D10a` 一次性断言豁免，`D10b` 绿）· bug19 **5/6**（长驻 server 的 W4；重启后复跑目标 6/6）· `tsc` **0 error** · `eslint` **6 项存量不变**。**DS 必须把本段括注替换为当次实测值。**④ **状态**：REQ-39 三处一律「**已实施（2026-12-03）· 待验收**」；验收报告 `docs/tasks/REQ-39-验收报告.md`；实现链 `87aa286` / `8896fe8` → `9800446` → `a527ec6` → `6a87d1a` → `9168245` ＋ 本版 C1/C2/C3 三笔（哈希待填）。⑤ **编号水位**：本版**不消耗**新号 ⇒ 下一可用 **`REQ-40` / `BUG-19` / `UI-37`**；`UI-34/35/36` 已在总管侧分配但未登记，**不补行**；v2.45 的「下一可用 `UI-34`」以本条为准。⑥ **REQ-37 另批**：`SCENARIO_WRITING_TEMPLATE.custom → biography` 死项不在本批清理。⑦ **行号**：本版新增 1 行变更记录 ⇒ 其后全局 **+1**（§三 REQ-39 约 `:1288`、§5.1 REQ-39 约 `:1386`、`### 5.2` 约 `:1388`）；引用一律**文本定位**、勿按行号跳转。⑧ **工作区**：C1/C2/C3 三笔**未 push**，待总管验收。
```

> 缩进：登记表变更记录是**二级列表**，实际落盘行首要有 **两个空格** ＋ `-`（与 `v2.45` 行一致）；上面代码块为可读性省略了缩进。

### 6.3 §三 REQ-39 追加 bullet（建议 6 条）

1. **实现链（已落库）**：`87aa286` / `8896fe8`（两 route ＋ `types.ts` 契约）→ `9800446`（ark 规则 12 ＋ 模板 JSON 段、mock 按章成组）→ `a527ec6`（S3/S4 静态臂 ＋ req14 断言）→ `6a87d1a`（`types/outline.ts` / `outline-session.ts` / `outline-plan-workspace.tsx` / `new-project-flow.tsx`）→ `9168245`（S6/S7/S8 静态臂）。改动面 **6 文件 / `+169 −28`**；`src/lib/writing-rules.ts` / `src/lib/server/process-project.ts` / `src/app/api/projects/**` / `src/components/upload/**` / `project-export.ts` **0 hunk**。
2. **真模型证据（2026-12-03）**：`family_memoir` 10 题、`general` 8 题；三臂 `#`/`##` = 1/0，`**` / `- ` / `1. ` / `>` / 表格全 0；章标题泄漏 `[]`；提纲样本 `tmp/_req39-outline-{none,family_memoir,general}-a.md`（`tmp/` 除已入库探针外不入库，随工作区留存）。
3. **AC 结论**：AC-1/2/3/4/5/6/11/13/14 PASS；AC-7 真模型人工复核、AC-8/9/10 mock 交互臂（13/13）＋手工证据；AC-12 见验收报告 §2。
4. **两条登记在案的非全绿**：`bug12` 21/22 的 `D10a`（工作区已 commit ⇒ 0 文件，一次性断言必红，按 21/21 适用项判）；`eslint` 6 项存量（1 error / 5 warnings，均不在 REQ-39 改动面）。
5. **已知局限**：LLM 失败兜底 `buildFallbackMarkdown` 不体现模板（PRD §4.1-④）；`SCENARIO_WRITING_TEMPLATE.custom` 仍为死项，**REQ-37 另批**。
6. **验收单**：`docs/tasks/REQ-39-task-step4.md`（本单）＋ `docs/tasks/REQ-39-验收报告.md`（C2 产出）。

---

### 6.4 `REQ-39-task.md` §7.1 索引同步

| 行 | 现文 | 改为 |
| --- | --- | --- |
| 第 4 步 | `待第 3 步落库后编写` / `——` | `docs/tasks/REQ-39-task-step4.md` / **已出稿（2026-12-03），待 DS 实施** |
| 第 2 / 3 步 | 仍写「任务单已下发」 | 若未同步，改为 **✅ 已交付**（第 2 步 `9800446`；第 3 步 `a527ec6` ＋ `6a87d1a`），避免索引与 git 事实脱节 |
| §8 `:429` 历史注记 | 「现为 `PRD 已出（待排期）`…改为『实施中』」 | 改为 **「v2.46 已在 §1.2 / §三 / §5.1 三处同步为『已实施（2026-12-03）· 待验收』，以登记表为准」**，否则与 C3 事实冲突 |

> 只改状态列与文档链接，**不改** §7.1 的 4 步口径说明；但 §8 `:429` 的旧状态注记必须按上表改写，否则 C3 后文档自相矛盾。四步口径以 §7.1 表为准，§7 的 5/6 步行仅作历史留存（其 `:420` 已注明「不再据以施工」）。

---

## 7. 三笔提交（严格按序；不 push）

### C1 — `test(REQ-39): stabilize probe runners and add real-model dual-path arms`

```powershell
git add -f tmp/cdp-req13-outline.mjs tmp/verify-phase3.mjs
git diff --cached --stat      # 期望 2 files changed，无 src / docs
git commit -m "test(REQ-39): stabilize probe runners and add real-model dual-path arms"
```

验收：`git show --stat C1` 只含 2 个文件；`tmp/verify-phase3.mjs` 与 `tmp/cdp-req13-outline.mjs` 必须出现在 `git ls-files tmp/` 中。

### C2 — `docs(REQ-39): add step-4 acceptance report with real-model evidence`

新建 `docs/tasks/REQ-39-验收报告.md`，至少包含：

1. §1 环境（HEAD / provider / model / server 启动时间 / Chrome）；
2. §2 12 项探针**逐条**：命令、末行、exit code、耗时；P10 / Q02 写明豁免与存量；
3. §3 双路径三臂：命令、计数、题数、格式指标、落盘文件名、**AC-1 五章映射表**；
4. §4 AC-1~AC-14 判定表（与 §5 同构，填 PASS/FAIL/PARTIAL ＋ 证据）；
5. §5 手工 / 截图清单（AC-8 提示条、覆盖确认、AC-9 往返、AC-10 `storage` 查询）；
6. §6 偏差与遗留（`D10a`、eslint 存量、LLM fallback、REQ-37 死项）；
7. §7 三笔提交哈希 ＋ 工作区状态。

```powershell
git add docs/tasks/REQ-39-验收报告.md
git commit -m "docs(REQ-39): add step-4 acceptance report with real-model evidence"
```

### C3 — `docs(REQ-39): bump registry to v2.46 and close step 4`

同批修正 `docs/tasks/REQ-39-task-step3.md` §4.2 的 `req25` 命令（补加载器）与 `phase3` 基线（`41/42` → `42/42`，含表后第 4 条中的旧数字），再执行：

```powershell
git add docs/需求登记表.md docs/tasks/REQ-39-task.md docs/tasks/REQ-39-task-step3.md
git diff --cached --stat      # 期望 3 files changed，全部 docs
git commit -m "docs(REQ-39): bump registry to v2.46 and close step 4"
```

验收：

```powershell
git status --porcelain                 # 期望除本单外为空（本单未跟踪，由 Cline 验收后提交）
git log --oneline -3                   # C3 / C2 / C1
Select-String -Path docs/需求登记表.md -Pattern 'v2.46|下一可用 `REQ-40`|UI-37' | Select-Object -First 8
Select-String -Path docs/需求登记表.md -Pattern 'REQ-39' | Measure-Object   # 记录行数
```

---

## 8. 停手条件（任一命中：不提交 C2/C3 的「通过」结论，按 §9 上报）

1. `git diff --stat -- src` **非空**（本步默认 0 hunk；发现产品缺陷另开单）。
2. AC-1 题数 **≠ 10**，或 `##` / `**` / `- ` / `1. ` / `>` / 表格任一 **> 0**，或章标题泄漏非空。
3. AC-2 题数 **不在 [6,12]**，或任一章 **< 2** 题，或格式红线非 0。
4. P02 prompt 基线漂移（与 `8896fe8` 的未选模板 prompt 非逐字一致），或 AC-5 出现 400 / 回落 `biography`。
5. AC-8 取消覆盖后提纲或历史被改动；AC-9 刷新丢提纲 / sessionStorage 键不一致；AC-10 建项键为空或与所选不符。
6. **重启 dev server 后** P11 仍非 **6/6**（尤其 W4 仍停在 `/upload`）。
7. §3.2 修后 P08 **3 次复跑仍非 42/42**（G 段持续 `POST 201` 但 `path=/projects/new`）；或 P01/P02/P04/P05/P06/P07/P09 任一低于基线。
8. Q01 非 0 error；Q02 超过 6 项，或在 REQ-39 改动面新增 error / warning。
9. 任一探针产生 `storage/projects.json` 业务数据未清理（P08 残留按 §3.2 的 `gPid` / `j3Pid` 清理），或误删既有项目。

> 第 6 条与第 7 条是**本步最可能翻车点**：前者先重启再判，后者先复核断言再判；两者都不允许用「历史基线」糊过去。

---

## 9. 交付物与回报格式（DS → Cline）

回报正文**按以下 7 段**，缺一段视为未完成：

1. **HEAD / 工作区**：`git rev-parse --short HEAD`、`git status --porcelain`（提交前 / 后各一次）、`git log --oneline -5`。
2. **探针结果表**：P01~P12 ＋ Q01/Q02 的「末行 / exit code / 是否达基线」三列；P10 / Q02 附豁免说明。
3. **双路径原始证据**：三条命令的末行汇总、三份 `tmp/_req39-outline-*-a.md` 的题数与格式指标、AC-1 五章映射结论、AC-2 每章题数。
4. **AC 判定表**：AC-1~AC-14 全填，**每条带证据**（命令 / 文件 / 截图名）。
5. **手工验收**：AC-8 提示条与覆盖确认、AC-9 往返、AC-10 `storage` 查询结果（贴 3 行表格）。
6. **三笔提交**：C1/C2/C3 哈希 ＋ `git show --stat` 摘要；确认未 push。
7. **偏差 / 阻塞**：任何与 §2 基线不同的项；没有就写「无」。

---

## 10. 交接与角色边界

- **DS**：按本单执行；可以改 `tmp/` 探针与 `docs/`，**不得改 `src/`**。发现产品缺陷 → 停手，附最小复现，由 Cline 另开修复单。
- **Cline**：复核 DS 回报、抽查 `git show` 与落盘提纲、确认 AC 表证据可追溯；**不代替 DS 签「已验收」**。
- **总管**：最终签收 REQ-39；签收前状态只能是「已实施 · 待验收」。
- **完成信号**：C3 提交后 `git status --porcelain` **除本单外为空**（本单未跟踪，由 Cline 验收后提交），且 §9 七段回报齐全。DS 进入 **standby**，等总管 / Cline 复核意见。

---

## 附录 A · Cline 2026-12-03 预跑原始证据（DS 可复现，不作为最终判定）

### A.1 单探针（工作区修改前 / 后）

| 探针 | 实测 | 说明 |
| --- | --- | --- |
| `verify-req39-outline-template.mjs` | **12/12 · exit 0** | S1~S8 静态臂 |
| `verify-req39-prompt.ts` | **17/17 · exit 0** | A1/A2 基线、空串、null、非法键、模板段、`##` 禁令、B5 多轮 |
| `verify/verify-req14-prompts.ts` | **145/145 · exit 0** | REQ-14 未回归 |
| `verify-req25-export-format.mjs` | **31/31 · exit 0** | **带加载器**；裸 `node` 报 `ERR_MODULE_NOT_FOUND: @/lib` |
| `verify-outline-planning.ts` | **18/18 · exit 0** | 17 条规划 ＋ 1 条 NOTE |
| `verify/verify-outline-chat.ts` | **15/15 · exit 0** | 对话 / 持久化 |
| `verify-phase3.mjs`（修后） | **41/42 · exit 1 → 42/42 · exit 0** | A 臂已绿；首跑唯一红 = G 段「POST 201 / id 已出 / SPA 未跳」已知抖动（长驻 server），同日复跑 G 通过、**42/42** |
| `verify-req33-template-select.mjs` | **10/10 · exit 0** | 模板选择未回归 |
| `verify-bug12-sanitize.ts` | **21/22 · exit 1** | `D10a`：期望工作区 3 文件，实际 0（已 commit） |
| `verify-bug19-navigation-window.mjs` | **5/6 · exit 1** | W4 停在 `/upload`；W1/W2/W2b/W3/W5 绿（长驻 server） |
| `tsc --noEmit` | **exit 0** | 0 error |
| `eslint src` | **exit 1 · 6 problems** | 1 error ＋ 5 warnings，均为存量 |

### A.2 旧 `cdp-req13-outline` 的退役证据

- 旧 23 项臂在 **13-B** 失败：脚本找不到「确认并继续」按钮（REQ-36 已把上传支路移出提纲步）；随后 13-C/13-D 不可达。
- 因此本步**不**要求旧 23/23；`R39_OUTLINE_ONLY=1` 只跑 13-E（未选模板）＋ 13-A（`family_memoir`）＋ R39 模板臂，Cline 实测 **9/9 / 10/10 / 10/10**。
- 旧臂代码保留，未来若要恢复上传路径验收，应另立 REQ-36 回归单，不要在本单改产品。

### A.3 三臂提纲样本指标（Cline 落盘）

| 指标 | 未选模板 | `family_memoir` | `general` |
| --- | --- | --- | --- |
| 题数（a / b） | 10 / 10 | **10 / 10** | 8 / 9 |
| `#` / `##` | 1 / 0 | **1 / 0** | 1 / 0 |
| `**` / `- ` / `1. ` / `>` / 表格 | 0 / 0 / 0 / 0 / 0 | **0 / 0 / 0 / 0 / 0** | 0 / 0 / 0 / 0 / 0 |
| 章标题泄漏 | 不适用 | **`[]`** | **`[]`** |
| 末行 | 9/9 | **10/10** | **10/10** |

### A.4 环境（预跑）

- `HEAD 9168245`；`origin/master` 同在 `9168245`；`master`；`tmp/` 中 2 个探针已改（未被跟踪，`git status` 不可见；C1 用 `-f` 入库）。
- `LLM_PROVIDER=ark`；`LLM_MODEL=deepseek-v4-flash`。
- dev server：长驻 `next dev --webpack`（**未重启**；P08 首跑 41/42、复跑 42/42；W4 红的嫌疑源）。
- `storage/projects.json`：**57 条**既有业务数据（P08 两次新建的 2 条 `A-基本步项目名` 已删除）；AC-10 的 P03 跑前/跑后条数应一致。
- Chrome：`C:/Program Files/Google/Chrome/Application/chrome.exe`。

> 附录只证明「这些数在 Cline 机器上出现过」；DS 必须在**重启 server 后**重跑并以自己的输出为准。**任何数字冲突，以 DS 当次输出 ＋ §8 停手规则处理。**

---

## 附录 B · 本单不做（防止范围膨胀）

- 不补 `UI-34/35/36` 行、不改历史版本正文、不动编号水位以外的号段；
- 不清 `SCENARIO_WRITING_TEMPLATE.custom` 死代码（REQ-37）；
- 不为旧 `cdp` 13-B/C/D 恢复上传路径（REQ-36 已改道）；
- 不修 `eslint` 6 项存量、不修 LLM fallback 的模板缺失（PRD §4.1-④ 已登记）；
- 不 push、不打 tag、不写「已验收」。


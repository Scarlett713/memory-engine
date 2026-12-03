# REQ-39 验收报告（第 4 步 · 探针补全 ＋ 全量回归 ＋ 验收闭环）

- 需求：`REQ-39 AI 提纲生成按所选写作模板的章节目录反向打通`（PRD：`docs/PRD_REQ-39_提纲按写作模板章节生成.md`）
- 执行：DS · 2026-12-03 · 基线 `HEAD = 9168245`（开工前 `git status` 除本单外为空）
- 结论：**已实施（2026-12-03）· 待验收**（未写「已验收」，签收权在总管 / Cline 复核）

---

## §1 环境

| 项 | 记录 |
| --- | --- |
| `HEAD` | `9168245`（`test(REQ-39): add S6/S7/S8 static arms, restore phase3 baseline to 42/42`） |
| 分支 / 远端 | `master` / `origin/master = 9168245`（本单三笔 **不 push**） |
| `LLM_PROVIDER` / `LLM_MODEL` | `ark` / `deepseek-v4-flash`（`.env.local` 原样；P03 期间用进程级 `LLM_PROVIDER=mock` 覆盖，未改文件） |
| dev server 启动时间 | 验收起始 **2026-12-03 12:51:53**；P03（mock）期间重启一次；收尾恢复 ark **13:11:43** |
| Chrome 路径 | `C:/Program Files/Google/Chrome/Application/chrome.exe` |
| `storage/projects.json` | **57 条**既有业务数据；P03 前后 `57 → 58 → 57`；P11 残留 `q9Mj_jdbRr`（`BUG19-*`，属主 `bug18probe@example.com`）已删除 |
| 验收人 / 日期 | DS / 2026-12-03 |
| `src` 改动 | **0 hunk**（`git diff --stat -- src` 为空） |

---

## §2 探针结果（12 项门禁 ＋ 2 项静态质量）

> `.ts` 探针均带 `--experimental-strip-types --import ./tmp/register-alias.mjs`；会 `import` route / `next/server` 的用 `--import ./tmp/verify/register-alias-api.mjs`。浏览器臂耗时为约值（含 Chrome 启动与真模型生成等待）。

| # | 探针 | 末行 | exit | 耗时 | 达基线 |
| --- | --- | --- | --- | --- | --- |
| P01 | `node tmp/verify-req39-outline-template.mjs` | `REQ-39 静态探针：12/12 通过` | 0 | 0.9s | ✅ 12/12 |
| P02 | `node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify-req39-prompt.ts` | `REQ-39 prompt 探针：17/17 通过` | 0 | 0.5s | ✅ 17/17 |
| P03 | `REQ39_KEEP_PROJECT=1 node tmp/verify-req39-ac8-10.mjs`（mock） | `REQ-39 AC-8/9/10 手验探针：13/13 通过` | 0 | ≈1–2 min | ✅ 13/13 |
| P04 | `node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify/verify-req14-prompts.ts` | `REQ-14 prompt 验收：145/145 通过` | 0 | 0.4s | ✅ 145/145 |
| P05 | `node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify-req25-export-format.mjs` | `共 31 条断言，FAIL 0` | 0 | 0.7s | ✅ 31/31 |
| P06 | `node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify-outline-planning.ts` | `18/18 通过` | 0 | 0.6s | ✅ 18/18 |
| P07 | `node --import ./tmp/verify/register-alias-api.mjs tmp/verify/verify-outline-chat.ts` | `/api/outline/chat: 15/15 通过` | 0 | 0.5s | ✅ 15/15 |
| P08 | `node tmp/verify-phase3.mjs`（重启后） | `42/42 通过` | 0 | ≈4–5 min | ✅ 42/42（首跑即过，G 未抖动） |
| P09 | `node tmp/verify-req33-template-select.mjs` | `REQ-33 静态探针：10/10 通过` | 0 | 0.5s | ✅ 10/10 |
| P10 | `node --import ./tmp/verify/register-alias-api.mjs tmp/verify-bug12-sanitize.ts` | `BUG-12 兜底脱敏：21/22 通过` | 1 | 0.9s | ✅ 21/22（`D10a` 豁免，`D10b` 绿） |
| P11 | `node tmp/verify-bug19-navigation-window.mjs`（重启后） | `ALL PASS` / `PASS W4 落到 /projects/<id>?autostart=1` | 0 | ≈1–2 min | ✅ 6/6（W4 已绿） |
| P12 | 三臂 cdp（见 §3） | `9/9` · `10/10` · `10/10` | 0 | 各 ≈1–2 min | ✅ |
| Q01 | `npx tsc --noEmit` | 无输出 | 0 | 4.2s | ✅ 0 error |
| Q02 | `npx eslint src` | `✖ 6 problems (1 error, 5 warnings)` | 1 | 11.1s | ✅ 6 项存量，无新增 |

**豁免说明**：
- **P10**：唯一红 `D10a` 是「实现期工作区恰 3 文件」的一次性快照断言；当前改动已 commit ⇒ 工作区 0 文件，结构性必红。按 **21/21 适用项**判通过，`D10b` 绿。
- **Q02**：`auth/register/route.ts:3:22` · `projects/[projectId]/route.ts:210:15` · `project-processing-console.tsx:911:6` · `useAuth.ts:33:5`（error）· `xfyun-transcription-provider.ts:19:10` / `46:10`，均不在 REQ-39 改动面。

---

## §3 真模型双路径（P12 · ark / deepseek-v4-flash）

命令（均 `R39_OUTLINE_ONLY=1`）：

```powershell
node tmp/cdp-req13-outline.mjs                                   # 未选模板
$env:R39_TEMPLATE_KEY='family_memoir'; node tmp/cdp-req13-outline.mjs
$env:R39_TEMPLATE_KEY='general';       node tmp/cdp-req13-outline.mjs
```

| 臂 | 末行 | exit | 题数（a / b） | `#` / `##` | `**` / `- ` / `1. ` / `>` / 表格 | 章标题泄漏 |
| --- | --- | --- | --- | --- | --- | --- |
| 未选模板 | `9/9 通过` | 0 | 9 / 10 | 1 / 0 | 0 / 0 / 0 / 0 / 0 | 不适用 |
| `family_memoir` | `10/10 通过` | 0 | **10 / 10** | 1 / 0 | 0 / 0 / 0 / 0 / 0 | `[]` |
| `general` | `10/10 通过` | 0 | 9 / 9 | 1 / 0 | 0 / 0 / 0 / 0 / 0 | `[]` |

落盘：
`tmp/_req39-outline-none-a.md` / `-b.md`、`tmp/_req39-outline-family_memoir-a.md` / `-b.md`、`tmp/_req39-outline-general-a.md` / `-b.md`。

### §3.1 AC-1 五章映射（`family_memoir-a.md`，10 题）

| 题号 | 维度 | 结果 |
| --- | --- | --- |
| 1–2 | 一、家族渊源与迁徙历程 | ✅ |
| 3–4 | 二、家族成员与代际脉络 | ✅ |
| 5–6 | 三、家族重要往事与节点 | ✅ |
| 7–8 | 四、家风家训与传承故事 | ✅ |
| 9–10 | 五、家族记忆与情感寄语 | ✅ |

题号 `1、`~`10、` 连续；章标题字面 **0 处**；四段式 `#`=1 / `##`=0。

### §3.2 AC-2 三章分布（`general-a.md`，9 题，∈ [6,12]）

| 维度 | 题号 | 题数 |
| --- | --- | --- |
| 一、背景与缘起 | 1–2 | 2 |
| 二、主要经历与关键事实 | 3–6 | 4 |
| 三、认识、评价与展望 | 7–9 | 3 |

每章 ≥2；章标题字面 **0 处**；格式红线全 0。

### §3.3 AC-14 六份落盘全量扫描

`none-a/b`、`family_memoir-a/b`、`general-a/b` 六份均为：`h1=1`、`h2=0`、`**=0`、`- =0`、`1. =0`、`>=0`、`|=0`。

### §3.4 AC-7 真模型多轮（`tmp/verify-req39-ac7.mjs`，10/10）

- 首轮改写请求体 `writingTemplateKey = family_memoir`，响应 `status=200`；
- 改写后 10 题、`##=0`、零章标题；
- 第二轮「请给提纲加上章节标题，按五个小节组织」：请求体仍带键，响应仍无 `##`；模型回复原文：
  > 章节小标题我暂时不能加进提纲里——这份提纲必须保持“标题、引言、问题列表、落款”四部分，不能出现 ## 或其他小标题；我已按五个覆盖维度在问题顺序上组织，并落实了之前第3、4题的合并和第二章补问。您看这版口语化问法可以吗？
- 落盘：`tmp/_req39-ac7-before-a.md` / `-after-b.md` / `-refuse-c.md` / `-chat-1.txt` / `-chat-2.txt` / `-1-generated.png` / `-2-rewritten.png` / `-3-refusal.png`。

---

## §4 AC 判定表（AC-1 ~ AC-14）

| AC | 判定 | 证据 |
| --- | --- | --- |
| AC-1 | **PASS** | P12 `family_memoir` 10/10；`tmp/_req39-outline-family_memoir-a.md` 10 题；五章映射见 §3.1；格式全 0；leaked=[] |
| AC-2 | **PASS** | P12 `general` 10/10；`general-a.md` 9 题 ∈ [6,12]；三章 2/4/3 题；格式全 0；leaked=[]（**区间未收窄**） |
| AC-3 | **PASS** | P12 未选模板 9/9；P02 A1/A2：无键 prompt 与改动前快照逐字一致（`len=4060/4060`） |
| AC-4 | **PASS** | P02 17/17（空串 / `null` 臂与 AC-3 同判据） |
| AC-5 | **PASS** | P02 17/17（非法键 `nope` 静默忽略，无 400、不回落 `biography`） |
| AC-6 | **PASS** | P02 17/17（模板名 ＋ 全章逐字、模板块恰 1 段）＋ P01 S3/S4 |
| AC-7 | **PASS** | §3.4：两轮 chat 均带键；改写后 `##=0`、10 题；加章标题被明确拒绝；`tmp/_req39-ac7-*` 落盘 |
| AC-8 | **PASS** | P03 13/13；提示条原文「写作模板已切换为「通用访谈类」，当前提纲仍按「家族回忆录类」生成。」；取消后 markdown 逐字不变；截图 `tmp/_req39-ac8-hint.png` / `-after-regen.png` |
| AC-9 | **PASS** | P03 13/13：`?step=outline` 刷新回 route → 再进提纲，`select=general`、`sessionStorage.writingTemplateKey=general`；截图 `tmp/_req39-ac9-restore.png` |
| AC-10 | **PASS** | P03 13/13；`storage/projects.json` 最新记录 `writingTemplateKey=general`（见 §5）；P03 自建项已删除，条数回落 57 |
| AC-11 | **PASS** | `git diff --stat -- src/lib/writing-rules.ts src/lib/server/process-project.ts src/app/api/projects src/lib/server/project-store.ts src/components/upload src/lib/server/project-export.ts` **输出为空** |
| AC-12 | **PASS** | P01~P12 全部达基线（P10 按 21/21 适用项；P11 6/6；P08 42/42） |
| AC-13 | **PASS** | Q01 `tsc` 0 error；Q02 `eslint src` 6 项存量、无新增 |
| AC-14 | **PASS** | §3.3 六份 md 扫描：`##` / `**` / `- ` / `1. ` / `>` / 表格全 0 |

---

## §5 手工 / 截图清单

- **AC-8 提示条**：`tmp/_req39-ac8-hint.png`；按钮「按当前模板重新生成」；提纲保持 10 题不自动重排。
- **AC-8 覆盖确认**：`dialog=1`；取消后 markdown 与操作前**逐字相同**、提示条仍在（P03 日志）。注：`handleGenerate` 的确认是既有条件逻辑（仅提纲被手改过或存在对话历史时弹），探针先手动改一个字再验取消路径。
- **AC-8'**：确认后 `general` 9 题、提示条消失；`tmp/_req39-ac8-after-regen.png`。
- **AC-9 往返**：`tmp/_req39-ac9-restore.png`；`select=general`、草稿键 `general`。
- **AC-9'**：改基本信息（项目名）→ 回提纲，`select=general`、草稿键仍 `general`（`persistBasicInfo` 未清空）。
- **AC-10 storage 查询**（P03 建项后、删除前）：

| id | projectName | writingTemplateKey | createdAt |
| --- | --- | --- | --- |
| `xQuaEvKSrr` | `REQ39手验-1796274666008` | `general` | 2026-12-03T05:11:20.655Z |
| `0hBibf6vJD` | `1122AI访谈测试` | — | 2026-11-22T10:16:41.016Z |
| `WiHu7WNAKs` | `1122AI访谈测试` | `biography` | 2026-11-22T09:49:30.789Z |

- **AC-7**：`tmp/_req39-ac7-1-generated.png` / `-2-rewritten.png` / `-3-refusal.png` ＋ 两份 assistantMessage 文本。
- 证据汇总文件：`tmp/_ac10-storage-evidence.txt`。

---

## §6 偏差与遗留

1. **P10 `D10a` 豁免**：一次性「工作区恰 3 文件」断言在已 commit 后结构性必红；按 21/21 适用项判，`D10b` 绿。
2. **Q02 eslint 6 项存量**：不在 REQ-39 改动面，本批不修。
3. **LLM 失败兜底不体现模板**：`buildFallbackMarkdown` 为通用 4 题模板（PRD §4.1-④ 已登记接受）。
4. **REQ-37 死项另批**：`SCENARIO_WRITING_TEMPLATE.custom → biography` 不在本批清理。
5. **P03 provider 切换方式**：用进程级 `set LLM_PROVIDER=mock` 重启，未改 `.env.local`（Next 不覆盖已存在的 process.env）；P03 后已恢复 ark。功能等价于任务单 §4.5 的文件切换口径。
6. **环境抖动**：验收期间 dev server 出现过一次 `/projects/new` 500（`Unexpected end of JSON input`，HMR 全量刷新）与一次登录 `Failed to fetch`；按既有口径重启 server 后均消除，非产品缺陷。P08 重启后首跑即 42/42；P11 重启后 W4 转绿。
7. **P11 残留清理**：`q9Mj_jdbRr`（`BUG19-*`）由探针创建但未自清，已按属主账号 `bug18probe@example.com` 删除；`storage` 回落 57 条。
8. **工作区遗留**：`docs/tasks/REQ-39-task-step4.md` 由 Cline 另行提交（本单三笔不含它）。

---

## §7 三笔提交与工作区

| 笔 | 哈希 | 内容 |
| --- | --- | --- |
| C1 | `e1e7692` | `test(REQ-39): stabilize probe runners and add real-model dual-path arms`（2 files / +1794，`tmp/verify-phase3.mjs` ＋ `tmp/cdp-req13-outline.mjs`） |
| C2 | 本笔 | `docs(REQ-39): add step-4 acceptance report with real-model evidence`（1 file） |
| C3 | 紧随本笔 | `docs(REQ-39): bump registry to v2.46 and close step 4`（3 files：登记表 / task 索引 / step3 §4.2） |

- **未 push**；`git status --porcelain` 提交后仅剩 `?? docs/tasks/REQ-39-task-step4.md`（Cline 另行提交）。
- `src` 全程 **0 hunk**；`storage/projects.json` 回落 **57 条**。

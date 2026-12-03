// REQ-16 Phase 3 验收探针。覆盖 Step 3-6 的 7 行手验表。
// 零依赖：Node 22 内置 WebSocket 直连 CDP。需要 dev server 在 3000。
// 一次性脚本，gitignored，不入 commit。
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 9250, BASE = "http://localhost:3000";
const SESSION_KEY = "memory-engine-outline-session";
const dir = mkdtempSync(path.join(tmpdir(), "cdp-p3-"));
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${dir}`, "--no-first-run", "--no-default-browser-check", "--disable-gpu", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
const check = (name, pass, detail = "") => {
  results.push({ name, pass });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
};
const note = (t) => console.log(`NOTE  ${t}`);
const skip = (name, why) => console.log(`SKIP  ${name}  — ${why}`);

let ws = null;
try {
  let url;
  for (let i = 0; i < 60 && !url; i += 1) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) url = (await r.json()).webSocketDebuggerUrl; } catch { /* 还没起来 */ }
    if (!url) await sleep(250);
  }
  if (!url) throw new Error("Chrome 调试端口未就绪");
  ws = new WebSocket(url);
  await new Promise((r) => (ws.onopen = r));

  let id = 1;
  const pending = new Map(), listeners = new Map();
  let netLog = [];   // 收集 document 请求的响应状态，用于断言 307
  // G 段用：POST /api/projects/ai-interview 的完整往返（断言 201 + 从响应体取项目 id 做清理）。
  // 响应体必须留全文 —— 截断后再 JSON.parse 会拿到 null，项目就漏删了。
  let apiLog = [];
  // G 段用：Document 级请求（= 真·页面重载）。若 POST 之后出现一条 Document，就说明导航被一次
  // 整页重载打断，这就是「POST 201 却停在 /projects/new」的典型成因。
  let docLog = [];
  // K 段用（§1.2 ③ / BUG-16）：hydration 判定要看**两条通道** ——
  //   · consoleLog：页面 console（含 React DevTools / HMR 噪声，可用作「采集通道自证」）；
  //   · excLog：Runtime.exceptionThrown —— React 19 ＋ Next 16 的 hydration 失败经 reportError
  //     抛出、**不走 consoleAPICalled**。BUG-10 那轮只采 consoleLog，于是把「有失败」误读成
  //     「无告警」（见 IMPL_BUG-10 §1.2③ 的口径更正）。
  let consoleLog = [];
  let excLog = [];

  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id);
      m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
      return;
    }
    // 重定向状态码只能从 requestWillBeSent.redirectResponse 拿 —— responseReceived
    // 报的是重定向之后那条最终响应，307 本身在那里看不到。
    if (m.method === "Network.requestWillBeSent" && m.params?.redirectResponse) {
      netLog.push({ url: m.params.redirectResponse.url, status: m.params.redirectResponse.status });
    }
    if (m.method === "Network.requestWillBeSent" && m.params?.request?.url?.includes("/api/projects/ai-interview")) {
      apiLog.push({ requestId: m.params.requestId, postData: m.params.request.postData ?? null, status: null, body: null });
    }
    if (m.method === "Network.responseReceived" && apiLog.some((h) => h.requestId === m.params?.requestId)) {
      apiLog.find((h) => h.requestId === m.params.requestId).status = m.params.response.status;
    }
    if (m.method === "Network.requestWillBeSent" && m.params?.type === "Document") {
      docLog.push({ url: m.params.request.url, ts: Date.now() });
    }
    // K 段用（§1.2 ③）：收集页面 console（React 的 hydration 不匹配警告走 console.error）。
    if (m.method === "Runtime.consoleAPICalled") {
      const text = (m.params?.args ?? [])
        .map((a) => (typeof a.value === "string" ? a.value : (a.description ?? "")))
        .join(" ")
        .trim();
      if (text) consoleLog.push({ type: m.params?.type ?? "?", text: text.slice(0, 240) });
    }
    // K 段 / BUG-16：hydration 失败的另一条（也是实际）通道。
    if (m.method === "Runtime.exceptionThrown") {
      excLog.push((m.params?.exceptionDetails?.exception?.description ?? m.params?.exceptionDetails?.text ?? "").slice(0, 300));
    }
    if (m.method) {
      const k = `${m.sessionId ?? ""}:${m.method}`;
      const a = listeners.get(k);
      if (a?.length) a.shift()(m.params);
    }
  };
  const send = (method, params = {}, sid) => {
    const i = id++;
    ws.send(JSON.stringify({ id: i, method, params, ...(sid ? { sessionId: sid } : {}) }));
    return new Promise((res, rej) => pending.set(i, { resolve: res, reject: rej }));
  };
  const once = (evt, s) => new Promise((res) => { const k = `${s}:${evt}`; listeners.set(k, [...(listeners.get(k) ?? []), res]); });

  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const S = (await send("Target.attachToTarget", { targetId, flatten: true })).sessionId;
  await send("Page.enable", {}, S);
  await send("Runtime.enable", {}, S);
  await send("Network.enable", {}, S);

  const ev = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }, S);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "页面内异常");
    return r.result.value;
  };
  const waitFor = async (expr, tries = 60, ms = 250) => {
    for (let i = 0; i < tries; i += 1) {
      try { if (await ev(expr)) return true; } catch { /* 导航中 */ }
      await sleep(ms);
    }
    return false;
  };
  const goto = async (u, readyExpr = "true") => {
    const l = once("Page.loadEventFired", S);
    await send("Page.navigate", { url: u }, S);
    await l;
    const ok = await waitFor(readyExpr);
    if (!ok) console.log(`WARN 就绪等待超时: ${readyExpr} @ ${u}`);
    await sleep(400);
  };
  const viewport = (w, h, mobile) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile }, S);

  const HELPERS = `
    window.__p3 = {
      set(sel, val) {
        const el = document.querySelector(sel);
        if (!el) return false;
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, val);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      },
      click(sel) { const el = document.querySelector(sel); if (!el) return false; el.click(); return true; },
      clickText(t) {
        const el = [...document.querySelectorAll('button')].find((b) => b.innerText.trim().includes(t));
        if (!el) return false; el.click(); return true;
      },
      // 当前上传页步骤：读 aria-current="step"
      upStep() {
        const b = document.querySelector('button[aria-current="step"]');
        return b ? b.innerText.trim().replace(/\\s+/g, ' ') : null;
      },
      val(sel) { return document.querySelector(sel)?.value ?? null; },
      profile() {
        const raw = sessionStorage.getItem('${SESSION_KEY}');
        if (!raw) return null;
        try { const s = JSON.parse(raw); return { profile: s.profile, mdLen: (s.outlineMarkdown ?? '').length, msgs: (s.messages ?? []).length }; }
        catch { return 'PARSE_ERROR'; }
      },
    };
  `;
  const inject = () => ev(`(() => { ${HELPERS} return true; })()`);

  await viewport(1440, 900, false);
  await goto(`${BASE}/login`);
  const st = await ev(`fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'scrolltest@example.com',password:'Passw0rd123'})}).then(r=>r.status)`);
  check("登录成功", st === 200, `status=${st}`);

  // ── A：/projects/new/outline → 307 → ?step=outline → Q4 回落到分流步 ──
  netLog = [];
  await goto(`${BASE}/projects/new/outline`, `Boolean(document.querySelector('[id^="new-step-"]'))`);
  // REQ-36 Q4：307 的落点仍是 ?step=outline，但组件挂载后必须 goToStep("route")，
  // 最终停靠是分流步 —— 所以状态码与最终 URL 要分开断言。
  await waitFor(`Boolean(document.querySelector('#new-step-route'))`, 60, 250);
  const redirected = await ev(`({ path: location.pathname, search: location.search })`);
  const hit = netLog.find((r) => r.url.endsWith("/projects/new/outline"));
  check("旧路由返回 307（服务端重定向，非 308）", hit?.status === 307, `status=${hit?.status ?? "未捕获"}`);
  // REQ-36 Q4 落地形态（2026-12-03 实测）：307 后地址栏保留 ?step=outline（goToStep 未 replace URL），
  // 但挂载后的 DOM 已回落到 new-step-route ⇒ 本条只断「路径 + 已离开提纲步」，不再把 ?step=route 当唯一合法地址。
  check(
    "旧路由 307 后经 Q4 回落到分流步（DOM 为 route；URL 允许保留 ?step=outline）",
    redirected.path === "/projects/new" &&
      (redirected.search === "?step=route" || redirected.search === "?step=outline"),
    `${redirected.path}${redirected.search}`,
  );
  await inject();
  const aIds = await ev(`[...document.querySelectorAll('[id^="new-step-"]')].map((e) => e.id)`);
  check("旧路由落地渲染分流步（提纲步不再是冷启动落点）", JSON.stringify(aIds) === JSON.stringify(["new-step-route"]), JSON.stringify(aIds));
  // 冷启动直达旧路由时草稿为空 → 回填分支读不到 profile，AI 卡必须仍是灰的。
  const aCold = await ev(`(() => {
    const b = document.querySelector('#route-chooser-realtime');
    return { disabled: b ? b.disabled : null, outline: Boolean(document.querySelector('#new-step-outline')) };
  })()`);
  check("旧路由冷启动无草稿：停在分流步且 AI 卡禁用", aCold.disabled === true && aCold.outline === false, `disabled=${aCold.disabled} outline 残留=${aCold.outline}`);

  // A3（REQ-36 改对象）：有草稿时 ?step=outline 冷启动仍按 Q4 回 route，
  // 但 effect 会先把草稿画像回填进 basicInfo —— 这正是 BUG-10 的懒初始化范围。
  const A3_TOPIC = "冷启动主题A3";
  const A3_SUBJECT = "冷启动受访者A3";
  const A3_DRAFT = JSON.stringify({
    messages: [],
    outlineMarkdown: "",
    profile: { projectName: A3_TOPIC, intervieweeName: A3_SUBJECT, institutionName: "", collectionScenario: "urban_memory", researchFocus: "", notes: "冷启动描述A3" },
    readiness: "drafting",
    updatedAt: new Date().toISOString(),
  });
  await ev(`sessionStorage.setItem(${JSON.stringify(SESSION_KEY)}, ${JSON.stringify(A3_DRAFT)})`);
  await goto(`${BASE}/projects/new?step=outline`, `Boolean(document.querySelector('[id^="new-step-"]'))`);
  await waitFor(`Boolean(document.querySelector('#new-step-route'))`, 60, 250);
  await inject();
  const a3 = await ev(`(() => { const b = document.querySelector('#route-chooser-realtime'); return { search: location.search, disabled: b ? b.disabled : null }; })()`);
  check(
    "Q4 冷启动回填：?step=outline 退到分流步且草稿画像已回填（AI 可点）",
    a3.search === "?step=route" && a3.disabled === false,
    `URL=${a3.search} disabled=${a3.disabled}（期望 ?step=route / false）`,
  );

  // ── C：首页「新建访谈」点击 → /projects/new 步骤一 ──
  await goto(`${BASE}/`, `Boolean(document.querySelector('[data-home-zone="new"] a[href="/projects/new"]'))`);
  await inject();
  const homeHref = await ev(`document.querySelector('[data-home-zone="new"] a')?.getAttribute('href')`);
  check("首页入口 href 已翻转为 /projects/new", homeHref === "/projects/new", String(homeHref));
  const legacyLeft = await ev(`document.querySelectorAll('a[href="/projects/new/outline"]').length`);
  check("首页已无 /projects/new/outline 链接", legacyLeft === 0, `count=${legacyLeft}`);
  await ev(`document.querySelector('[data-home-zone="new"] a').click()`);
  const landedBasic = await waitFor(`Boolean(document.querySelector('#new-step-basic'))`);
  const homeLand = await ev(`({ path: location.pathname, search: location.search })`);
  check("点首页「新建访谈」落 /projects/new 步骤一", landedBasic === true && homeLand.path === "/projects/new" && homeLand.search === "", `${homeLand.path}${homeLand.search}`);

  // ── D：?step=outline 独立访问 → Q4 回落分流步 ──
  await goto(`${BASE}/projects/new?step=outline`, `Boolean(document.querySelector('[id^="new-step-"]'))`);
  await waitFor(`Boolean(document.querySelector('#new-step-route'))`, 60, 250);
  await inject();
  const dState = await ev(`({ ids: [...document.querySelectorAll('[id^="new-step-"]')].map((e) => e.id), search: location.search })`);
  check("/projects/new?step=outline 独立访问回落分流步（Q4）", JSON.stringify(dState.ids) === JSON.stringify(["new-step-route"]) && dState.search === "?step=route", `ids=${JSON.stringify(dState.ids)} search="${dState.search}"`);

  // ── F：上传页无预填参数 → 与 Phase 3 前一致 ──
  await goto(`${BASE}/upload`, `Boolean(document.querySelector('#projectName'))`);
  await inject();
  const bareUpload = await ev(`({ step: window.__p3.upStep(), pn: window.__p3.val('#projectName'), in2: window.__p3.val('#intervieweeName'), sess: window.__p3.profile() })`);
  check("无预填参数时上传页从步骤一开始", bareUpload.step?.startsWith("01") === true, `step="${bareUpload.step}"`);
  check("无预填参数时 #projectName 为空", bareUpload.pn === "", `value="${bareUpload.pn}"`);
  check("无预填参数时不读草稿（步骤一未被跳过）", bareUpload.step?.includes("基础信息") === true);

  // G/E2/E3 共用：不依赖 LLM 的提纲种子（点 AI 时由流程容器从草稿读入）。
  const AI_SEED_MD = "# 探针提纲\n\n## 一、开场与身份确认\n- 请介绍您的姓名与居住经历。\n\n## 二、街区记忆\n- 请描述您记忆中最清楚的一条街。\n\n## 三、收尾\n- 还有什么想补充的吗？";
  const AI_SEED = JSON.stringify({
    messages: [],
    outlineMarkdown: AI_SEED_MD,
    profile: { projectName: "A-基本步项目名", intervieweeName: "A-基本步受访者", institutionName: "", collectionScenario: "urban_memory", researchFocus: "", notes: "A-基本步描述" },
    readiness: "drafting",
    updatedAt: new Date().toISOString(),
  });

  // ── E1：基本信息 → 分流步 → 上传音频路径 —— 草稿延续 ──
  await goto(`${BASE}/projects/new`, `Boolean(document.querySelector('#projectName'))`);
  await inject();
  await ev(`window.__p3.set('#projectName', 'A-基本步项目名')`);
  await ev(`window.__p3.set('#intervieweeName', 'A-基本步受访者')`);
  await ev(`window.__p3.set('#overview', 'A-基本步描述')`);
  await ev(`window.__p3.click('[data-step-next="route"]')`);
  await waitFor(`Boolean(document.querySelector('#new-step-route'))`);
  await inject();
  const afterNext = await ev(`window.__p3.profile()`);
  note(`点「下一步」后草稿 profile = ${JSON.stringify(afterNext?.profile)}`);
  check("改动 C：点「下一步」把基本信息写进草稿", afterNext?.profile?.projectName === "A-基本步项目名" && afterNext?.profile?.intervieweeName === "A-基本步受访者" && afterNext?.profile?.notes === "A-基本步描述", JSON.stringify(afterNext?.profile));

  await ev(`window.__p3.click('#route-chooser-upload')`);
  await waitFor(`location.pathname === '/upload'`, 60, 250);
  // 路径到了 /upload 不等于 React 已渲染：useSearchParams 让整棵上传表单在最近的 Suspense
  // 边界内退化成客户端渲染（interview-upload-form.tsx:214-217 的注释）。
  // REQ-24 §6.3 补遗一：新版分支不渲染步骤条，等待判据与取样口径一并换源。
  await waitFor(`Boolean(document.querySelector('[data-upload-flow="from-route"]'))`, 40, 150);
  await inject();
  const e1Land = await ev(`(() => {
    const s = window.__p3.profile();
    return {
      flow: Boolean(document.querySelector('[data-upload-flow="from-route"]')),
      ariaSteps: document.querySelectorAll('button[aria-current="step"]').length,
      pn: s && s.profile ? s.profile.projectName : null,
      in2: s && s.profile ? s.profile.intervieweeName : null,
      notes: s && s.profile ? s.profile.notes : null,
    };
  })()`);
  check("E1 上传路径→上传：落新版分支（步骤一、二不在 DOM，无步骤条）",
    e1Land.flow === true && e1Land.ariaSteps === 0,
    `flow=${e1Land.flow} aria-current 命中=${e1Land.ariaSteps}`);
  check("E1 上传路径→上传：草稿 projectName 来自基本信息步", e1Land.pn === "A-基本步项目名", `实际="${e1Land.pn}"`);
  check("E1 上传路径→上传：草稿 intervieweeName 来自基本信息步", e1Land.in2 === "A-基本步受访者", `实际="${e1Land.in2}"`);
  check("E1 上传路径→上传：草稿 notes 来自基本信息步（#overview 映射）", e1Land.notes === "A-基本步描述", `实际="${e1Land.notes}"`);

  // ── E2：确认提纲路径 —— 提纲步表单是最终画像来源（REQ-36 语义反转） ──
  // 旧断言是「基本信息不被提纲表单覆盖」；REQ-36 把建项挪到提纲确认后，
  // 用户最后编辑的提纲表单才是提交值（createAiInterviewProject 直接读草稿）。
  // 用 seed 直接进提纲阶段，免得等 LLM；POST 用桩吞掉，不建真项目。
  await goto(`${BASE}/projects/new`, `Boolean(document.querySelector('#projectName'))`);
  await inject();
  await ev(`window.__p3.set('#projectName', 'A-基本步项目名')`);
  await ev(`window.__p3.set('#intervieweeName', 'A-基本步受访者')`);
  await ev(`window.__p3.set('#overview', 'A-基本步描述')`);
  await ev(`window.__p3.click('[data-step-next="route"]')`);
  await waitFor(`Boolean(document.querySelector('#new-step-route'))`);
  await inject();
  await ev(`sessionStorage.setItem(${JSON.stringify(SESSION_KEY)}, ${JSON.stringify(AI_SEED)})`);
  await ev(`(() => {
    window.__p3.e2Post = null;
    const real = window.fetch.bind(window);
    window.fetch = function (input, init) {
      if (String(input).includes('/api/projects/ai-interview') && init && init.body) {
        window.__p3.e2Post = String(init.body);
        return Promise.resolve(new Response(JSON.stringify({ message: 'probe-stub' }), { status: 400, headers: { 'Content-Type': 'application/json' } }));
      }
      return real(input, init);
    };
    return true;
  })()`);
  await ev(`window.__p3.click('#route-chooser-realtime')`);
  await waitFor(`Boolean(document.querySelector('#new-step-outline'))`);
  await inject();
  // 故意填与基本步不同的值，让「谁覆盖谁」可见（抽屉副本在 DOM 里，inert 不挡事件）。
  await ev(`window.__p3.set('#outline-topic', 'B-提纲步主题')`);
  await ev(`window.__p3.set('#outline-subject', 'B-提纲步受访者')`);
  await ev(`window.__p3.clickText('确认提纲，开始访谈')`);
  const e2DraftWait = await waitFor(`(() => { const s = window.__p3.profile(); return Boolean(s && s.profile && s.profile.projectName === 'B-提纲步主题'); })()`, 40, 150);
  const e2Draft = await ev(`window.__p3.profile()`);
  const e2Post = await ev(`window.__p3.e2Post`);
  let e2Body = null;
  try { e2Body = e2Post ? JSON.parse(e2Post) : null; } catch { e2Body = null; }
  note(`点「确认提纲」后草稿 profile = ${JSON.stringify(e2Draft?.profile)}`);
  check(
    "E2 确认提纲：草稿画像以提纲步表单为准（B 值覆盖基本步 A 值）",
    e2DraftWait === true && e2Draft?.profile?.projectName === "B-提纲步主题" && e2Draft?.profile?.intervieweeName === "B-提纲步受访者" && e2Draft?.profile?.notes === "A-基本步描述" && e2Draft?.mdLen === AI_SEED_MD.length,
    `实际="${e2Draft?.profile?.projectName}" / "${e2Draft?.profile?.intervieweeName}" / "${e2Draft?.profile?.notes}" mdLen=${e2Draft?.mdLen}（期望 B-提纲步主题 / B-提纲步受访者 / A-基本步描述 / ${AI_SEED_MD.length}）`,
  );
  check(
    "E2 确认提纲：建项 payload 同步采用提纲步表单值（与草稿一致）",
    e2Body?.projectName === "B-提纲步主题" && e2Body?.intervieweeName === "B-提纲步受访者" && e2Body?.researchFocus === "A-基本步描述" && e2Body?.outlineDraftMarkdown === AI_SEED_MD,
    JSON.stringify(e2Body && { projectName: e2Body.projectName, intervieweeName: e2Body.intervieweeName, researchFocus: e2Body.researchFocus, markdownLen: e2Body.outlineDraftMarkdown.length }),
  );

  // ── G：D7=B′ 主链路 —— 基本信息 → 分流步 → 点 AI → 提纲确认 → 建项并落 /projects/{id}/interview
  // REQ-36 把建项点从分流步挪到提纲确认，主链路变为 basic → route → outline（确认）。
  // 不依赖 LLM：进分流步后直接注入提纲草稿，点 AI 时由流程容器读入作种子（Q2），
  // 确认按钮无需生成即可用。
  await goto(`${BASE}/projects/new`, `Boolean(document.querySelector('#projectName'))`);
  await inject();
  await ev(`window.__p3.set('#projectName', 'A-基本步项目名')`);
  await ev(`window.__p3.set('#intervieweeName', 'A-基本步受访者')`);
  await ev(`window.__p3.set('#overview', 'A-基本步描述')`);
  await ev(`window.__p3.click('[data-step-next="route"]')`);
  await waitFor(`Boolean(document.querySelector('#new-step-route'))`);
  await inject();
  const liveBtn = await ev(`(() => { const b = document.querySelector('#route-chooser-realtime'); return { exists: Boolean(b), disabled: b ? b.disabled : null }; })()`);
  note(`G 段前置：分流步「AI 实时访谈」exists=${liveBtn.exists} disabled=${liveBtn.disabled}（verify-phase2 那条 FAIL 正是死在 disabled 上的静默无操作：click() 不触发、也不报错）`);
  await ev(`sessionStorage.setItem(${JSON.stringify(SESSION_KEY)}, ${JSON.stringify(AI_SEED)})`);
  apiLog = [];
  const gT0 = Date.now();
  const gDocBase = docLog.length;
  await ev(`window.__p3.click('#route-chooser-realtime')`);
  await waitFor(`Boolean(document.querySelector('#new-step-outline'))`);
  await inject();
  const gReadyConfirm = await waitFor(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.includes('确认提纲，开始访谈')); return Boolean(b && !b.disabled); })()`, 40, 150);
  note(`G 段提纲步种子回填 / 确认可用 = ${gReadyConfirm}`);
  await ev(`window.__p3.clickText('确认提纲，开始访谈')`);
  // 着陆判定放在 Node 侧轮询：CDP 侧 Runtime.evaluate 传「以正则字面量开头的表达式」返回值不可靠，
  // verify-phase2 :389 的 waitFor 正是这种写法 —— 它永远为假，表现出来就是「POST 都 201 了却报 path 未变、err=null」。
  const regexProbe = await ev(`/^\\/projects\\/[^/]+\\/interview$/.test('/projects/probe-id/interview')`).catch((e) => `THROW:${e.message}`);
  note(`CDP 侧正则求值探针 = ${JSON.stringify(regexProbe)}（期望 true；假值即证实上述陷阱）`);
  let gPath = "/projects/new";
  const gPoll = [];
  for (let i = 0; i < 60; i += 1) {
    const s = await ev(`({ p: location.pathname, q: location.search, err: document.querySelector('.text-danger')?.innerText?.trim() ?? null, portal: Boolean(document.querySelector('nextjs-portal')) })`).catch(() => null);
    const sig = s ? `${s.p}${s.q} err=${JSON.stringify(s.err)} portal=${s.portal}` : "READ_FAIL";
    if (sig !== gPoll[gPoll.length - 1]) gPoll.push(sig);
    if (typeof s?.p === "string" && /^\/projects\/[^/]+\/interview$/.test(s.p)) { gPath = s.p; break; }
    await sleep(500);
  }
  const gLanded = /^\/projects\/[^/]+\/interview$/.test(gPath);
  note(`G 段路径变迁（去重）= ${gPoll.join(" | ")}`);
  note(`G 段点击后的 Document 级请求 = ${docLog.slice(gDocBase).map((d) => `${d.url}(+${d.ts - gT0}ms)`).join(" | ") || "（无 → 未发生整页重载）"}`);
  const aiHit = apiLog[0] ?? null;
  if (aiHit && aiHit.body === null) {
    try {
      const b = await send("Network.getResponseBody", { requestId: aiHit.requestId }, S);
      aiHit.body = b.base64Encoded ? Buffer.from(b.body, "base64").toString("utf8") : b.body;
    } catch {
      /* 响应体拿不到就只断言状态码 */
    }
  }
  const aiPayload = (() => { try { return JSON.parse(aiHit?.body ?? "null"); } catch { return null; } })();
  const gPid = aiPayload?.project?.id ?? null;
  const gSent = (() => { try { return JSON.parse(aiHit?.postData ?? "null"); } catch { return null; } })();
  check(
    "G D7=B′ 主链路：种子提纲 → 点 AI → 确认 → 建出项目并落 /projects/{id}/interview",
    aiHit?.status === 201 && gPid !== null && gLanded === true && gPath === `/projects/${gPid}/interview` && gSent?.researchFocus === "A-基本步描述" && gSent?.notes === "A-基本步描述" && gSent?.outlineDraftMarkdown === AI_SEED_MD,
    `POST=${aiHit?.status ?? "未捕获"} id=${gPid} path=${gPath} researchFocus/notes=${JSON.stringify(gSent?.researchFocus)}/${JSON.stringify(gSent?.notes)} markdown 直传=${gSent?.outlineDraftMarkdown === AI_SEED_MD}`,
  );
  // ── H8 / H9：R7 访谈页体验（P7 撑满视口 + P8 退出入口）──
  // 复用 G 段的落点：此刻已在 /projects/{id}/interview 且 gPid 尚未清理 —— 不再多发一次
  // POST /api/projects/ai-interview，也就不需要第二套清理。两节都必须在 G 的 DELETE 之前。
  //
  // 等相位离开 initializing：那个相位的 section 里只有 CenteredLoading，一个 button 都没有。
  // G 段偶发「POST 201 但 SPA 没跳」（已知抖动）。项目其实已经建出来了，id 就在响应体里 ——
  // 直接 goto 过去，把 H8/H9 从 G 的抖动里摘出来，否则 G 每抖一次就是 3 条红。不多发 POST，
  // 也就没有第二套清理。
  if (!gLanded && gPid) {
    note(`G 段未跳转（已知抖动），H8/H9 改为直接 goto /projects/${gPid}/interview`);
    await goto(`${BASE}/projects/${gPid}/interview`, `Boolean(document.querySelector('main'))`);
  }

  // 就绪判据必须用访谈页专属标记：'main section button' 在 /projects/new 上同样成立，
  // 拿它当就绪会让「根本没进访谈页」也算就绪（实测踩过，H8 因此假绿过）。
  const interviewReady = await waitFor(`Boolean(document.querySelector('[data-interview-exit="trigger"]'))`, 60, 250);
  note(`H8/H9 前置：访谈控制台已就绪 = ${interviewReady}`);

  // H8 · P7：量「内容区底边到视口底还剩多少空」，**不是** main 的高度 ——
  // min-h-dvh 早就让 main.getBoundingClientRect().height === innerHeight 恒成立，
  // 拿它做断言改前就是绿的、零区分度（留白从来不是高度单位的问题，是里面没有元素
  // 去吸收富余高度）。有区分度的是这个 gap：修好 ≈ main 的 py-1 = 4px；
  // 去掉任一 flex-1 / mt-auto 就回到 ~262px。
  const H8_PROBE = `(() => {
    const s = document.querySelector('main section');
    if (!s) return null;
    // 访谈页专属标记：G 段万一没跳成（HMR 抖动），这里量到的会是 /projects/new 的
    // main section —— 那页同样有 section，gap 甚至能凑巧 <=8，是个假绿。用只有访谈页
    // 才有的退出按钮把测量点钉死，不在访谈页就返回 null，断言随之变红。
    if (!document.querySelector('[data-interview-exit="trigger"]')) return null;
    const m = document.querySelector('main');
    return {
      gap: Math.round(innerHeight - s.getBoundingClientRect().bottom),
      mainH: Math.round(m.getBoundingClientRect().height),
      vh: innerHeight,
    };
  })()`;
  await viewport(375, 812, true);
  await sleep(250);
  const h8 = await ev(H8_PROBE);
  await viewport(1440, 900, false);
  await sleep(150);
  check(
    "H8 R7：375 视口就绪态，内容区底边贴住视口底（无底部留白）",
    h8 !== null && h8.gap <= 8,
    `gap=${h8?.gap}px（期望 <=8） 视口=${h8?.vh} main 高=${h8?.mainH}（这一项修前修后都等于视口高，仅记录，不作断言）`,
  );

  // H9 · P8：退出入口全流程。负向半边是重点 —— 点遮罩只关弹窗，URL 必须纹丝不动
  // （少了卡片上那句 stopPropagation，点卡片内部会冒泡到遮罩把弹窗关掉）。
  const h9Open = await ev(`(() => { const b = document.querySelector('[data-interview-exit="trigger"]'); if (!b) return false; b.click(); return true; })()`);
  const h9Modal = await waitFor(`Boolean(document.querySelector('[data-interview-modal="exit-confirm"]'))`, 20, 150);
  const H9_PROBE = `(() => {
    const el = document.querySelector('[data-interview-modal="exit-confirm"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      position: getComputedStyle(el).position,
      escaped: el.closest('.paper-panel') === null,
      coversViewport: Math.abs(r.width - innerWidth) < 2 && Math.abs(r.height - innerHeight) < 2,
    };
  })()`;
  const h9 = h9Modal ? await ev(H9_PROBE) : null;
  const h9Rect = await ev(`(() => { const el = document.querySelector('[data-interview-modal="exit-confirm"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.left) + 6, y: Math.round(r.top) + 6 }; })()`);
  const h9UrlBefore = await ev(`location.pathname`);
  if (h9Rect) {
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: h9Rect.x, y: h9Rect.y, button: "left", clickCount: 1 }, S);
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: h9Rect.x, y: h9Rect.y, button: "left", clickCount: 1 }, S);
  }
  const h9OverlayClosed = await waitFor(`!document.querySelector('[data-interview-modal="exit-confirm"]')`, 20, 150);
  const h9UrlAfterOverlay = await ev(`location.pathname`);
  // 再开一次，这次走「确认退出」—— 会导航离开访谈页，所以放在本段最后。
  await ev(`(() => { const b = document.querySelector('[data-interview-exit="trigger"]'); if (b) b.click(); return true; })()`);
  await waitFor(`Boolean(document.querySelector('[data-interview-exit="confirm"]'))`, 20, 150);
  await ev(`(() => { const b = document.querySelector('[data-interview-exit="confirm"]'); if (b) b.click(); return true; })()`);
  const h9Home = await waitFor(`location.pathname === '/'`, 60, 250);
  check(
    "H9 R7：退出按钮 → 遮罩真 fixed 且铺满视口；点遮罩只关弹窗不跳转；确认退出回首页",
    h9Open === true && h9Modal === true && h9 !== null && h9.position === "fixed" && h9.escaped === true &&
      h9.coversViewport === true && h9OverlayClosed === true &&
      h9UrlAfterOverlay === h9UrlBefore && h9UrlAfterOverlay.includes("/interview") && h9Home === true,
    `position=${h9?.position} escaped=${h9?.escaped} 铺满=${h9?.coversViewport} 点遮罩后关闭=${h9OverlayClosed} URL=${h9UrlBefore} → ${h9UrlAfterOverlay} 确认退出→首页=${h9Home}`,
  );

  if (gPid) {
    // 清理只认响应体里的 id —— 绝不从路径正则取：/projects/new 的 "new" 会被误当 id（verify-phase2 :985 的坑）。
    const del = await ev(`fetch('/api/projects/${gPid}',{method:'DELETE',credentials:'include'}).then(r=>r.status)`);
    note(`G 段探针项目 ${gPid} 已清理 → DELETE status=${del}`);
  } else {
    note("G 段未产生项目记录，无需清理");
  }

  // ── H：R2 返回导航 —— 三步各自的返回落点 ──
  // 必须排在 B 段之前：B 段会 clearBrowserCookies 做未登录验证，之后所有页面都跳 /login。
  //
  // 选择器用 'header button'，不用 clickText('返回上一步')：clickText 取的是
  // querySelectorAll('button') 的第一个匹配项，那是 DOM 顺序的巧合、不是选择意图，
  // header 布局一变就会静默改测别的元素。header 内当前有且只有一个 button，用它精确锁定。
  // P1 之后分流步自家那个同文案按钮已删（route-chooser.tsx:258-265），
  // header 成为 route 步唯一的返回入口；H3 另断言非 header 里一个都找不到。
  const BACK_LABEL = `(() => { const b = document.querySelector('header button'); return b ? b.innerText.trim().replace(/\\s+/g, ' ') : null; })()`;

  // H1 · basic → 返回首页
  // 只验落点与文案，不验「三步流程的 step 状态已清除」：回首页后 NewProjectFlow 整棵组件
  // 已卸载，step / basicInfo 作为组件内 state 随之消失，没有残留可验 —— 这是取舍，不是遗漏。
  await goto(`${BASE}/projects/new`, `Boolean(document.querySelector('#projectName'))`);
  await inject();
  const h1Label = await ev(BACK_LABEL);
  await ev(`window.__p3.click('header button')`);
  await waitFor(`location.pathname === '/'`, 60, 250);
  const h1Land = await ev(`({ path: location.pathname, search: location.search })`);
  check(
    "R2 返回 1/3：basic 步按钮文案「返回首页」，点后落 /（离开三步流程）",
    h1Label === "返回首页" && h1Land.path === "/" && h1Land.search === "",
    `文案="${h1Label}" 落点=${h1Land.path}${h1Land.search}`,
  );

  // H2 · outline → 返回上一步（REQ-36 新顺序：回 route）
  const H_PN = "H-返回步项目名", H_IN = "H-返回步受访者", H_NOTE = "H-返回步描述";
  await goto(`${BASE}/projects/new`, `Boolean(document.querySelector('#projectName'))`);
  await inject();
  await ev(`window.__p3.set('#projectName', ${JSON.stringify(H_PN)})`);
  await ev(`window.__p3.set('#intervieweeName', ${JSON.stringify(H_IN)})`);
  await ev(`window.__p3.set('#overview', ${JSON.stringify(H_NOTE)})`);
  await ev(`window.__p3.click('[data-step-next="route"]')`);
  await waitFor(`Boolean(document.querySelector('#new-step-route'))`);
  await inject();
  await ev(`window.__p3.click('#route-chooser-realtime')`);
  await waitFor(`Boolean(document.querySelector('#new-step-outline'))`);
  await inject();
  const h2Before = await ev(`window.__p3.profile()`);
  const h2Label = await ev(BACK_LABEL);
  await ev(`window.__p3.click('header button')`);
  // 等 URL，不等 DOM：setStep 立即重渲染，router.replace 提交地址栏是异步的 ——
  // 先等到 #new-step-route 会在 URL 还没提交时读到旧 search（实测假红）。
  await waitFor(`location.search === '?step=route'`, 60, 250);
  await waitFor(`Boolean(document.querySelector('#new-step-route'))`, 20, 150);
  await inject();
  const h2 = await ev(`({
    search: location.search,
    up: Boolean(document.querySelector('#route-chooser-upload')),
    live: Boolean(document.querySelector('#route-chooser-realtime')),
    after: window.__p3.profile(),
  })`);
  // 只比 profile 的三个字段：__p3.profile() 另含 mdLen / msgs，提纲工作台挂载可能带出噪声。
  check(
    "R2 返回 2/3：outline 步按钮文案「返回上一步」，点后回 ?step=route 且分流两卡与草稿保留",
    h2Label === "返回上一步" && h2.search === "?step=route" && h2.up === true && h2.live === true &&
      h2.after?.profile?.projectName === H_PN && h2.after?.profile?.intervieweeName === H_IN && h2.after?.profile?.notes === H_NOTE,
    `文案="${h2Label}" URL=${h2.search} 两卡=上传${h2.up}/实时${h2.live} 草稿 projectName 前=${JSON.stringify(h2Before?.profile?.projectName)} 后=${JSON.stringify(h2.after?.profile?.projectName)}`,
  );

  // H3 · route → 返回上一步（REQ-36 新顺序：回 basic，基本信息保留）
  await goto(`${BASE}/projects/new`, `Boolean(document.querySelector('#projectName'))`);
  await inject();
  await ev(`window.__p3.set('#projectName', ${JSON.stringify(H_PN)})`);
  await ev(`window.__p3.set('#intervieweeName', ${JSON.stringify(H_IN)})`);
  await ev(`window.__p3.set('#overview', ${JSON.stringify(H_NOTE)})`);
  await ev(`window.__p3.click('[data-step-next="route"]')`);
  await waitFor(`Boolean(document.querySelector('#new-step-route'))`);
  await inject();
  const h3Label = await ev(BACK_LABEL);
  // 分流步不得再有第二个返回按钮（P1）：排除 header 后，文案含「返回上一步」的按钮
  // 应该一个都找不到 —— 期望 null。这条不是补充证据，而是把 P1 的约束钉成回归断言：
  // 谁把 route-chooser.tsx 里那个按钮加回来，H3 立刻红。
  const h3Chooser = await ev(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim().includes('返回上一步') && !x.closest('header')); return b ? b.innerText.trim() : null; })()`);
  await ev(`window.__p3.click('header button')`);
  // 同上：先等地址栏提交，再等 DOM。
  await waitFor(`location.search === '?step=basic'`, 60, 250);
  await waitFor(`Boolean(document.querySelector('#new-step-basic'))`, 20, 150);
  await inject();
  // 值必然还在：basicInfo 是 NewProjectFlow 的 React state，三个受控输入随组件重渲染保留。
  const h3 = await ev(`({ search: location.search, pn: window.__p3.val('#projectName'), in2: window.__p3.val('#intervieweeName'), note: window.__p3.val('#overview') })`);
  check(
    "R2 返回 3/3：route 步只剩 header 一个返回按钮，点后回 ?step=basic 且基本信息未丢",
    h3Label === "返回上一步" && h3Chooser === null && h3.search === "?step=basic" &&
      h3.pn === H_PN && h3.in2 === H_IN && h3.note === H_NOTE,
    `文案="${h3Label}"/非header返回按钮=${JSON.stringify(h3Chooser)}（期望 null） URL=${h3.search} 字段=${JSON.stringify([h3.pn, h3.in2, h3.note])}`,
  );

  // ── H4：R3 / P2 embedded 自动生成 —— 唯一能正面证明它的断言 ──
  // 前三条返回断言与 E1/E2/G 都证不了 R3：它们在自动生成进行中就把页面点走了。
  // 本段**全程不调任何 __p3.click*** —— 「未点即进入生成态」正是要证的东西。
  //
  // 600ms 延迟的计时后果：落地瞬间按钮仍读「生成访谈提纲」，之后才转「生成中…」。
  // 所以轮询窗口必须够长（25s ≫ 600ms），而落地那张快照只能当 NOTE ——
  // waitFor + inject 本身可能就花掉几百毫秒，采样落在 600ms 之后读到「生成中…」是正常的，
  // 把它写进断言会假红。
  await goto(`${BASE}/projects/new`, `Boolean(document.querySelector('#projectName'))`);
  // 必须先清草稿：G 段确认时把 AI_SEED 的 markdown 写回了 sessionStorage，
  // 留着它进 H4，点 AI 会走「种子直接可用」路径 —— 自动生成被跳过，H4 就成了假绿。
  await ev(`sessionStorage.removeItem(${JSON.stringify(SESSION_KEY)})`);
  await inject();
  await ev(`window.__p3.set('#projectName', 'H-自动生成主题')`);
  await ev(`window.__p3.set('#intervieweeName', 'H-自动生成受访者')`);
  await ev(`window.__p3.set('#overview', 'H-自动生成描述')`);
  // REQ-36 新顺序：下一步到分流步，再点 AI 进提纲步（自动生成在提纲步挂载后触发）。
  await ev(`window.__p3.click('[data-step-next="route"]')`);
  await waitFor(`Boolean(document.querySelector('#new-step-route'))`);
  await inject();
  await ev(`window.__p3.click('#route-chooser-realtime')`);
  await waitFor(`Boolean(document.querySelector('#new-step-outline'))`);
  // 本段此后**不再点任何按钮** —— 「未点即进入生成态」正是要证的东西。
  await inject();
  const h4Prefill = await ev(`({ topic: window.__p3.val('#outline-topic'), subject: window.__p3.val('#outline-subject') })`);
  const h4Btn = await ev(`(() => { const b = [...document.querySelectorAll('button')].find((x) => /生成访谈提纲|生成中/.test(x.innerText)); return b ? b.innerText.trim() : null; })()`);
  note(`H4 落地瞬间快照（仅记录，不进断言）：按钮="${h4Btn}" 预填=${JSON.stringify(h4Prefill)}`);
  // 观察到「生成中…」即证明自动触发已发生；观察到「确认提纲，开始访谈」变可用即证明它已跑完。
  // 两者任一都足以判过 —— 生成本身要 5-30s，只等「跑完」会把 LLM 的慢算成断言的红。
  let h4Seen = null;
  for (let i = 0; i < 125 && !h4Seen; i += 1) {
    h4Seen = await ev(`(() => {
      if ([...document.querySelectorAll('button')].some((x) => x.innerText.includes('生成中'))) return 'generating';
      const c = [...document.querySelectorAll('button')].find((x) => x.innerText.includes('确认提纲，开始访谈'));
      if (c && !c.disabled) return 'done';
      return null;
    })()`).catch(() => null);
    if (!h4Seen) await sleep(200);
  }
  check(
    "H4 embedded 自动生成：基本信息 → 分流步点 AI 后，未点任何按钮即进入生成态/产出提纲",
    h4Prefill.topic === "H-自动生成主题" && h4Prefill.subject === "H-自动生成受访者" && h4Seen !== null,
    `预填 topic="${h4Prefill.topic}" subject="${h4Prefill.subject}" 信号=${h4Seen ?? "25s 内无（未自动触发）"}`,
  );

  // ── H5：旧版向导完整性（REQ-24 改对象，不删条）──
  // REQ-24 前这条断言「经分流步落步骤三 + 上一步按条件隐藏」。新版分支已不渲染步骤条、
  // 也没有上传页内部「上一步」，那条断言失去对象 —— 但**不得删**：它是「旧版零变化」（M3）
  // 在自动化侧的唯一条目，改对象为「裸 /upload 三步向导完整 + 逐级回退保留输入」。
  //
  // 选按钮用精确文案 '上一步'（trim 后全等），不用 includes：新版底栏是「返回上一步」
  // （a[href]，且根本不是 button），旧版是「上一步」（button）；全等匹配把两者分得干干净净。
  const UPLOAD_BACK = `(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === '上一步'); return b ? b.innerText.trim() : null; })()`;
  // 先清草稿再重载：裸 /upload 也会清（interview-upload-form.tsx:301-307 的 effect），
  // 但那是挂载之后的事 —— 第一跳的步骤可能已按残留草稿落在步骤二/三，所以先跳一次再清再跳。
  await goto(`${BASE}/upload`, `Boolean(document.querySelector('form'))`);
  await ev(`sessionStorage.removeItem(${JSON.stringify(SESSION_KEY)})`);
  await goto(`${BASE}/upload`, `Boolean(document.querySelector('#projectName'))`);
  await inject();
  const h5S1 = await ev(`({
    step: window.__p3.upStep(),
    olButtons: document.querySelectorAll('ol button').length,
    flowAnchor: Boolean(document.querySelector('[data-upload-flow]')),
    pn: window.__p3.val('#projectName'),
    back: ${UPLOAD_BACK},
  })`);
  await ev(`window.__p3.set('#projectName', 'H5-旧版项目名')`);
  await ev(`window.__p3.set('#intervieweeName', 'H5-旧版受访者')`);
  await ev(`window.__p3.clickText('下一步')`);
  // 步骤条只允许回退（canGoBack = stepNumber < step），故等 aria-current 真的挪到步骤二，不靠 sleep。
  await waitFor(`(() => { const b = document.querySelector('button[aria-current="step"]'); return Boolean(b && b.innerText.includes('采集路径')); })()`, 20, 150);
  await inject();
  const h5S2 = await ev(`({ step: window.__p3.upStep(), back: ${UPLOAD_BACK} })`);
  // 逐级回退：点步骤二的「上一步」回步骤一 —— 旧版是 SPA 内部 state，值必须保留。
  await ev(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === '上一步'); if (b) b.click(); return Boolean(b); })()`);
  await waitFor(`(() => { const b = document.querySelector('button[aria-current="step"]'); return Boolean(b && b.innerText.includes('基础信息')); })()`, 20, 150);
  await inject();
  const h5Back = await ev(`({ step: window.__p3.upStep(), pn: window.__p3.val('#projectName'), back: ${UPLOAD_BACK} })`);
  check(
    "H5 旧版对照（REQ-24 改对象）：裸 /upload 三步向导完整 —— 步骤条三步、上一步按 step>1 出现、逐级回退保留输入",
    h5S1.step?.includes("基础信息") === true && h5S1.olButtons === 3 && h5S1.flowAnchor === false &&
      h5S1.pn === "" && h5S1.back === null &&
      h5S2.step?.includes("采集路径") === true && h5S2.back === "上一步" &&
      h5Back.step?.includes("基础信息") === true && h5Back.pn === "H5-旧版项目名" && h5Back.back === null,
    `步骤一：${h5S1.step}／步骤条按钮=${h5S1.olButtons}／新版锚点=${h5S1.flowAnchor}／项目名=${JSON.stringify(h5S1.pn)}／上一步=${h5S1.back ?? "无"} ‖ ` +
      `步骤二：${h5S2.step}／上一步=${h5S2.back ?? "无"} ‖ 回退后：${h5Back.step}／项目名=${JSON.stringify(h5Back.pn)}／上一步=${h5Back.back ?? "无"}`,
  );

  // REQ-36 删除 H6 / H7：route-chooser 不再渲染 outline-required 引导弹窗
  // （「无提纲选 AI」这条前置分支已不存在，data-route-modal 一并移除）。

  // ── I1 / I2 / I3：上传页遗留修复（问题 A confidentialityLevel 默认值 + 问题 B ConsentDialog portal）──
  // 执行顺序 I2 → I3 → I1：I1 结尾会 router.push 离开 /upload，必须放最后。
  //
  // 入口三段共用，照抄 H5 段（新建流程 → 分流步 → 上传音频 → 落新版分支）。
  async function enterUploadStep3() {
    await goto(`${BASE}/projects/new`, `Boolean(document.querySelector('#projectName'))`);
    await inject();
    await ev(`window.__p3.set('#projectName', 'I-上传页项目名')`);
    await ev(`window.__p3.set('#intervieweeName', 'I-上传页受访者')`);
    await ev(`window.__p3.set('#overview', 'I-上传页描述')`);
    await ev(`window.__p3.click('[data-step-next="route"]')`);
    await waitFor(`Boolean(document.querySelector('#new-step-route'))`);
    await inject();
    await ev(`window.__p3.click('#route-chooser-upload')`);
    await waitFor(`location.pathname === '/upload'`, 60, 250);
    // REQ-24：经分流步落地即新版分支，步骤条已不渲染 —— 等新锚点，不再等 aria-current。
    // 该锚点同时保证 step === 3 已生效：旧版分支不输出这个属性，属性出现 = 新版形态就绪。
    await waitFor(`Boolean(document.querySelector('[data-upload-flow="from-route"]'))`, 40, 150);
    await inject();
  }

  // 步骤三那个提交按钮只是开弹窗（handleFormSubmit:417-428 在 step===3 时
  // 只 setConsentOpen(true)）—— 真正跑 submitProject() 的是弹窗里的「我确认」。
  const OPEN_CONSENT = `window.__p3.clickText('开始处理')`;

  await enterUploadStep3();
  // REQ-24 §6.4（D-3）：新版分支不渲染步骤条，旧取样恒为 null。加 flow 字段只进 detail，
  // 判定一字不改（I1 的 (i1.step === null || …) 原本就为此留了口子）。
  const iStep = await ev(`(() => {
    const b = document.querySelector('button[aria-current="step"]');
    return {
      step: b ? b.innerText.trim().replace(/\\s+/g, ' ') : null,
      flow: Boolean(document.querySelector('[data-upload-flow="from-route"]')),
    };
  })()`);
  await ev(OPEN_CONSENT);
  const i2Open = await waitFor(`Boolean(document.querySelector('[data-upload-modal="consent"]'))`, 20, 150);

  // ── I2：弹窗逃出 paper-panel（镜像 H6_PROBE）──
  const I2_PROBE = `(() => {
    const el = document.querySelector('[data-upload-modal="consent"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      position: getComputedStyle(el).position,
      escaped: el.closest('.paper-panel') === null,
      parentIsBody: el.parentElement === document.body,
      coversViewport: Math.abs(r.width - innerWidth) < 2 && Math.abs(r.height - innerHeight) < 2,
      flow: Boolean(document.querySelector('[data-upload-flow="from-route"]')),
    };
  })()`;
  const i2 = i2Open ? await ev(I2_PROBE) : null;
  check(
    "I2 问题B：ConsentDialog 挂到 body、计算样式为 fixed、遮罩铺满视口",
    i2 !== null && i2.position === "fixed" && i2.escaped === true &&
      i2.parentIsBody === true && i2.coversViewport === true,
    `落地 flow=${iStep.flow}／step=${iStep.step ?? "—（新版无步骤条）"} position=${i2?.position} escaped=${i2?.escaped} parentIsBody=${i2?.parentIsBody} 铺满=${i2?.coversViewport}`,
  );

  // ── I3：点遮罩关闭且不触发提交（镜像 H7）──
  // 只验两条：弹窗消失（= onCancel 被调用）+ URL 未变（没有 router.push）。
  // 不在这里引用 window.__i.probe() —— patchFetch() 到 I1 才调用，此处 __i 还没 patch，
  // 那条断言只会抛 TypeError 让 I3 因报错而红，灵敏度变异也分不清。
  const i3Rect = await ev(`(() => { const el = document.querySelector('[data-upload-modal="consent"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.left) + 6, y: Math.round(r.top) + 6 }; })()`);
  const i3UrlBefore = await ev(`location.pathname + location.search`);
  if (i3Rect) {
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: i3Rect.x, y: i3Rect.y, button: "left", clickCount: 1 }, S);
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: i3Rect.x, y: i3Rect.y, button: "left", clickCount: 1 }, S);
  }
  const i3Gone = await waitFor(`!document.querySelector('[data-upload-modal="consent"]')`, 20, 150);
  const i3UrlAfter = await ev(`location.pathname + location.search`);
  check(
    "I3 问题B：点遮罩关闭弹窗且不跳转（onCancel 生效，未触发提交）",
    i3Rect !== null && i3Gone === true && i3UrlAfter === i3UrlBefore && i3UrlAfter.startsWith("/upload"),
    `点击点=(${i3Rect?.x},${i3Rect?.y}) 关闭=${i3Gone} URL=${i3UrlBefore} → ${i3UrlAfter}`,
  );

  // ── I1：默认值使提交不被弹回步骤一 ──
  // 桩掉 POST /api/projects（照抄 tmp/cdp-req14-consent.mjs:100-138 的既有先例）：
  // 本 bug 是纯客户端护栏（submitProject() 里那一判），与建项目的服务端行为无关。
  // 桩掉后零副作用 —— 不建真项目、不需 finally DELETE，也不会经
  // router.push('/projects/{id}?autostart=1') 拉起转写/AI 处理链（probe-noop 不存在）。
  //
  // 命中信息写进 sessionStorage：桩在 fetch 那一刻记录，而那一刻正是护栏刚放行的瞬间 ——
  // 这份快照跨 SPA 导航存活，提交成功跳走之后仍读得到（window.__i 会被软导航清掉）。
  const I_HELPERS = `
    window.__i = {
      calls: [],
      patchFetch() {
        window.__i.calls.length = 0;
        const real = window.fetch.bind(window);
        window.fetch = (input, init) => {
          const url = typeof input === 'string' ? input : (input && input.url) || '';
          const method = String((init && init.method) || (typeof input === 'string' ? 'GET' : input && input.method) || 'GET').toUpperCase();
          // 锚定结尾：只吃 POST /api/projects，不吞 /api/projects/ai-interview 与带 id 的路径。
          if (method === 'POST' && /\\/api\\/projects$/.test(url)) {
            let body = null;
            try {
              if (init && init.body instanceof FormData) {
                body = {};
                for (const [k, v] of init.body.entries()) body[k] = (v instanceof File) ? 'FILE:' + v.name : v;
              }
            } catch { body = 'unreadable'; }
            window.__i.calls.push({ url, body });
            const b = document.querySelector('button[aria-current="step"]');
            sessionStorage.setItem('probe-i', JSON.stringify({
              posts: window.__i.calls.length,
              body,
              stepAtFetch: b ? b.innerText.trim().replace(/\\s+/g, ' ') : null,
              errAtFetch: document.querySelector('.text-danger')?.innerText?.trim() ?? null,
              pathAtFetch: location.pathname + location.search,
            }));
            return Promise.resolve(new Response(JSON.stringify({ project: { id: 'probe-noop' } }), {
              status: 201, headers: { 'Content-Type': 'application/json' },
            }));
          }
          return real(input, init);
        };
        return true;
      },
      setFile(sel, name) {
        const el = document.querySelector(sel);
        if (!el) return 0;
        const dt = new DataTransfer();
        dt.items.add(new File([new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0])], name, { type: 'audio/wav' }));
        el.files = dt.files;
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return el.files.length;
      },
      tick() {
        const d = document.querySelector('[data-upload-modal="consent"]');
        const cb = d ? d.querySelector('input[type="checkbox"]') : null;
        if (!cb) return false;
        if (!cb.checked) cb.click();
        return true;
      },
      confirmEnabled() {
        const d = document.querySelector('[data-upload-modal="consent"]');
        if (!d) return null;
        const btn = [...d.querySelectorAll('button')].find((b) => b.innerText.trim() === '同意并继续');
        return btn ? !btn.disabled : null;
      },
      confirmGo() {
        const d = document.querySelector('[data-upload-modal="consent"]');
        if (!d) return false;
        const btn = [...d.querySelectorAll('button')].find((b) => b.innerText.trim() === '同意并继续');
        if (!btn || btn.disabled) return false;
        btn.click();
        return true;
      },
    };
  `;
  const injectI = () => ev(`(() => { ${I_HELPERS} return true; })()`);

  await ev(`sessionStorage.removeItem('probe-i')`);
  await injectI();
  await ev(`window.__i.patchFetch()`);
  const i1Files = await ev(`window.__i.setFile('input[type="file"]', 'probe-upload.wav')`);
  await ev(OPEN_CONSENT);
  const i1Open = await waitFor(`Boolean(document.querySelector('[data-upload-modal="consent"]'))`, 20, 150);
  await ev(`window.__i.tick()`);
  const i1Enabled = await waitFor(`window.__i.confirmEnabled() === true`, 20, 150);
  await ev(`window.__i.confirmGo()`);
  await waitFor(`Boolean(sessionStorage.getItem('probe-i')) || location.pathname !== '/upload'`, 20, 150);

  const I1_SNAP = `(() => {
    const raw = sessionStorage.getItem('probe-i');
    let hit = null; try { hit = raw ? JSON.parse(raw) : null; } catch { hit = 'PARSE_ERROR'; }
    const b = document.querySelector('button[aria-current="step"]');
    return {
      hit,
      path: location.pathname + location.search,
      step: b ? b.innerText.trim().replace(/\\s+/g, ' ') : null,
      err: document.querySelector('.text-danger')?.innerText?.trim() ?? null,
    };
  })()`;
  const i1 = await ev(I1_SNAP);
  const i1Hit = i1 && typeof i1.hit === "object" && i1.hit !== null ? i1.hit : null;
  check(
    "I1 问题A：从新建流程直落步骤三，未选保密级别也能提交（默认 internal，未弹回步骤一）",
    i1Open === true && i1Enabled === true && i1Hit !== null &&
      i1Hit.posts === 1 && i1Hit.body?.confidentialityLevel === "internal" &&
      i1Hit.body?.audio === "FILE:probe-upload.wav" &&
      (i1.step === null || !i1.step.includes("基础信息")) &&
      !(i1.err ?? "").includes("请选择保密级别"),
    `文件注入=${i1Files} 弹窗=${i1Open} 我确认可点=${i1Enabled} POST=${i1Hit?.posts ?? "未发出"} ` +
      `confidentialityLevel=${JSON.stringify(i1Hit?.body?.confidentialityLevel)} audio=${JSON.stringify(i1Hit?.body?.audio)} ` +
      `fetch 时步骤=${i1Hit?.stepAtFetch ?? "—"} err=${JSON.stringify(i1Hit?.errAtFetch ?? i1.err)} path=${i1?.path}`,
  );

  // ── J1：REQ-24 流程入口 → 上传页新版分支（无步骤条、不渲染步骤一字段、提交控件在位）──
  // REQ-36 新顺序：/projects/new → 基本信息 → 分流步 →「上传音频」。
  await goto(`${BASE}/projects/new`, `Boolean(document.querySelector('#projectName'))`);
  await inject();
  await ev(`window.__p3.set('#projectName', 'J-新版项目名')`);
  await ev(`window.__p3.set('#intervieweeName', 'J-新版受访者')`);
  await ev(`window.__p3.set('#overview', 'J-新版描述')`);
  await ev(`window.__p3.click('[data-step-next="route"]')`);
  await waitFor(`Boolean(document.querySelector('#new-step-route'))`);
  await inject();
  await ev(`window.__p3.click('#route-chooser-upload')`);
  await waitFor(`location.pathname === '/upload'`, 60, 250);
  const j1FlowWait = await waitFor(`Boolean(document.querySelector('[data-upload-flow="from-route"]'))`, 40, 150);
  await inject();
  const J1_PROBE = `(() => {
    const flow = document.querySelector('[data-upload-flow="from-route"]');
    return {
      flow: Boolean(flow),
      flowTag: flow ? flow.tagName : null,
      ariaSteps: document.querySelectorAll('button[aria-current="step"]').length,
      stepBarButtons: document.querySelectorAll('ol button').length,
      hasProjectName: Boolean(document.querySelector('#projectName')),
      hasIntervieweeName: Boolean(document.querySelector('#intervieweeName')),
      hasNotes: Boolean(document.querySelector('#notes')),
      hasFile: Boolean(document.querySelector('input[type="file"]')),
      hasSubmit: [...document.querySelectorAll('button')].some((b) => b.innerText.includes('开始处理')),
      url: location.pathname + location.search,
    };
  })()`;
  const j1 = await ev(J1_PROBE);
  check(
    "J1 REQ-24：经分流步进上传页 → 新版分支（无步骤条、无步骤一字段、提交控件在位）",
    j1FlowWait === true && j1.flow === true && j1.ariaSteps === 0 && j1.stepBarButtons === 0 &&
      j1.hasProjectName === false && j1.hasIntervieweeName === false && j1.hasNotes === false &&
      j1.hasFile === true && j1.hasSubmit === true && j1.url === "/upload?outline=1",
    `flow=${j1.flow}<${j1.flowTag}> 步骤条按钮=${j1.stepBarButtons} aria-current=${j1.ariaSteps} ` +
      `#projectName=${j1.hasProjectName} #intervieweeName=${j1.hasIntervieweeName} #notes=${j1.hasNotes} ` +
      `文件输入=${j1.hasFile} 提交按钮=${j1.hasSubmit} URL=${j1.url}`,
  );

  // ── J2：REQ-24 新版底栏「返回上一步」→ 分流步；再点「上传音频」往返闭合 ──
  await goto(`${BASE}/projects/new`, `Boolean(document.querySelector('#projectName'))`);
  await inject();
  await ev(`window.__p3.set('#projectName', 'J2-往返项目名')`);
  await ev(`window.__p3.set('#intervieweeName', 'J2-往返受访者')`);
  await ev(`window.__p3.set('#overview', 'J2-往返描述')`);
  await ev(`window.__p3.click('[data-step-next="route"]')`);
  await waitFor(`Boolean(document.querySelector('#new-step-route'))`);
  await inject();
  await ev(`window.__p3.click('#route-chooser-upload')`);
  await waitFor(`location.pathname === '/upload'`, 60, 250);
  await waitFor(`Boolean(document.querySelector('[data-upload-back="route-step"]'))`, 40, 150);
  await inject();
  const j2Ctrl = await ev(`(() => {
    const a = document.querySelector('[data-upload-back="route-step"]');
    return {
      tag: a ? a.tagName : null,
      label: a ? a.innerText.trim().replace(/\\s+/g, ' ') : null,
      href: a ? a.getAttribute('href') : null,
      oldBack: [...document.querySelectorAll('button')].some((x) => x.innerText.trim() === '上一步'),
      stepBarButtons: document.querySelectorAll('ol button').length,
    };
  })()`);
  await ev(`window.__p3.click('[data-upload-back="route-step"]')`);
  await waitFor(`location.pathname === '/projects/new'`, 60, 250);
  await inject();
  const j2Land = await ev(`({ search: location.search, up: Boolean(document.querySelector('#route-chooser-upload')), live: Boolean(document.querySelector('#route-chooser-realtime')) })`);
  await ev(`window.__p3.click('#route-chooser-upload')`);
  await waitFor(`location.pathname === '/upload'`, 60, 250);
  const j2Second = await waitFor(`Boolean(document.querySelector('[data-upload-flow="from-route"]'))`, 40, 150);
  await inject();
  const j2Round = await ev(`({ url: location.pathname + location.search, back: Boolean(document.querySelector('[data-upload-back="route-step"]')) })`);
  check(
    "J2 REQ-24：新版底栏「返回上一步」→ 分流步（可再进上传支路，往返无损）",
    j2Ctrl.tag === "A" && j2Ctrl.label === "返回上一步" && j2Ctrl.href === "/projects/new?step=route" &&
      j2Ctrl.oldBack === false && j2Ctrl.stepBarButtons === 0 &&
      j2Land.search === "?step=route" && j2Land.up === true && j2Land.live === true &&
      j2Second === true && j2Round.url === "/upload?outline=1" && j2Round.back === true,
    `控件=<${j2Ctrl.tag}>"${j2Ctrl.label}" href=${j2Ctrl.href} 旧版上一步=${j2Ctrl.oldBack} 步骤条=${j2Ctrl.stepBarButtons} ‖ ` +
      `落点=${j2Land.search} 两卡=上传${j2Land.up}/实时${j2Land.live} ‖ 往返后=${j2Round.url} 返回控件=${j2Round.back}`,
  );

  // ── J3：REQ-24 访谈页顶栏「返回上一步」→ 分流步 ──
  // 入口复用 G 段的建项目契约（同一 payload、同走 UI 的 #route-chooser-realtime）：
  // 分流步注入提纲草稿 → 点 AI（种子回填）→ 提纲步点「确认提纲，开始访谈」→
  // POST /api/projects/ai-interview 得 201 → 落 /projects/{id}/interview。
  // **不依赖 LLM**（提纲由 seed 直接给出）。
  // 独立建、独立删：不复用 gPid，避免与 G 段清理耦合（G 段的 DELETE 在 :434-440，早于此段）。
  await goto(`${BASE}/projects/new`, `Boolean(document.querySelector('#projectName'))`);
  await inject();
  await ev(`window.__p3.set('#projectName', 'A-基本步项目名')`);
  await ev(`window.__p3.set('#intervieweeName', 'A-基本步受访者')`);
  await ev(`window.__p3.set('#overview', 'A-基本步描述')`);
  await ev(`window.__p3.click('[data-step-next="route"]')`);
  await waitFor(`Boolean(document.querySelector('#new-step-route'))`);
  await inject();
  await ev(`sessionStorage.setItem(${JSON.stringify(SESSION_KEY)}, ${JSON.stringify(AI_SEED)})`);
  apiLog = [];
  await ev(`window.__p3.click('#route-chooser-realtime')`);
  await waitFor(`Boolean(document.querySelector('#new-step-outline'))`);
  await inject();
  await ev(`window.__p3.clickText('确认提纲，开始访谈')`);
  let j3Path = "";
  for (let i = 0; i < 60; i += 1) {
    const p = await ev(`location.pathname`).catch(() => null);
    if (typeof p === "string" && /^\/projects\/[^/]+\/interview$/.test(p)) { j3Path = p; break; }
    await sleep(500);
  }
  // 清理只认响应体里的 id —— 绝不从路径正则取（`/projects/new` 的 "new" 会被误当 id，见 G 段注释 :435）。
  const j3Hit = apiLog[0] ?? null;
  if (j3Hit && j3Hit.body === null) {
    try {
      const b = await send("Network.getResponseBody", { requestId: j3Hit.requestId }, S);
      j3Hit.body = b.base64Encoded ? Buffer.from(b.body, "base64").toString("utf8") : b.body;
    } catch { /* 拿不到响应体就只按路径清理 */ }
  }
  const j3Pid = (() => { try { return JSON.parse(j3Hit?.body ?? "null")?.project?.id ?? null; } catch { return null; } })();
  // 与 G 段同法：dev 下偶发「POST 201 但 SPA 未跳」（已知抖动）。项目已建出来、id 在响应体里，
  // 直接 goto 过去继续验访谈页顶栏，避免把抖动记成 3 条红（K1/K3b 都会连锁）。
  if (!j3Path && j3Pid) {
    note(`J3 段未跳转（已知抖动），直接 goto /projects/${j3Pid}/interview 继续验返回入口`);
    j3Path = `/projects/${j3Pid}/interview`;
    await goto(`${BASE}${j3Path}`, `Boolean(document.querySelector('[data-interview-exit="trigger"]'))`);
  }
  await inject();
  const j3Ctrl = await ev(`(() => {
    const a = document.querySelector('[data-interview-back="route-step"]');
    return {
      tag: a ? a.tagName : null,
      label: a ? a.innerText.trim().replace(/\\s+/g, ' ') : null,
      href: a ? a.getAttribute('href') : null,
      hasOutlineReturn: [...document.querySelectorAll('a')].some((x) => x.innerText.includes('返回提纲')),
      exit: Boolean(document.querySelector('[data-interview-exit="trigger"]')),
      path: location.pathname,
    };
  })()`);
  await ev(`(() => { const a = document.querySelector('[data-interview-back="route-step"]'); if (!a) return false; a.click(); return true; })()`);
  await waitFor(`location.pathname === '/projects/new'`, 60, 250);
  await inject();
  const j3Land = await ev(`({ search: location.search, up: Boolean(document.querySelector('#route-chooser-upload')), live: Boolean(document.querySelector('#route-chooser-realtime')) })`);
  // 清理（与 G 段 :436 同法：只认响应体 id）。PRD 写「finally 内」，G 段先例是段末 inline ——
  // IMPL 取 inline（收口效果相同），并把状态码打进 detail。
  let j3Del = "未创建（无 id）";
  if (j3Pid) {
    j3Del = await ev(`fetch('/api/projects/${j3Pid}',{method:'DELETE',credentials:'include'}).then(r=>r.status)`);
    note(`J3 段探针项目 ${j3Pid} 已清理 → DELETE status=${j3Del}`);
  } else if (j3Path) {
    note(`J3 段未取到响应体 id（path=${j3Path}），跳过清理 —— 请用 tmp/cleanup-probe-projects.mjs 复核残留`);
  }
  check(
    "J3 REQ-24：访谈页顶栏「返回上一步」→ 分流步（退出访谈入口仍在）",
    j3Ctrl.tag === "A" && j3Ctrl.label === "返回上一步" && j3Ctrl.href === "/projects/new?step=route" &&
      j3Ctrl.hasOutlineReturn === false && j3Ctrl.exit === true && j3Ctrl.path === j3Path && j3Path !== "" &&
      j3Land.search === "?step=route" && j3Land.up === true && j3Land.live === true,
    `控件=<${j3Ctrl.tag}>"${j3Ctrl.label}" href=${j3Ctrl.href} 残留「返回提纲」=${j3Ctrl.hasOutlineReturn} 退出入口=${j3Ctrl.exit} ` +
      `落地=${j3Ctrl.path} 返回后=${j3Land.search} 两卡=上传${j3Land.up}/实时${j3Land.live} 清理=${j3Del}`,
  );

  // ── K：BUG-10 分流步返回后基本信息回填（懒初始化读回 sessionStorage 草稿）──
  // 触发路径就是上面 J3 那段：访谈页顶栏「返回上一步」是跨路由 <Link>
  // （interview-console.tsx:975-982），落 /projects/new?step=route 会整棵重挂载
  // NewProjectFlow；basicInfo 若只走 React state 就退回 EMPTY_BASIC_INFO ⇒
  // 「AI 实时访谈」disabled（route-chooser.tsx:211）+ 空态提示（:246-250）。
  // 位置：紧跟 J3 之后、B 段清 cookie 之前 —— 此刻仍登录，且**正好**停在 bug 的落地现场，
  // 无须再建项目（K 段零 POST、零清理）。期望值取 AI_SEED 的画像三字段（:306）：
  // 访谈页全程不碰 sessionStorage（src 内 clear/save 只出现在上传页与流程容器），
  // 故这一刻草稿仍是它。
  // BUG-10 探针硬化：返回这一跳在 dev 环境下**可能退化为整页加载**（软导航回退 / 重新 SSR），
  // 这时先出现在 DOM 里的是 SSR 产物（守门分支 ⇒ disabled=true），React 要等 hydration 才回填。
  // 不等 hydration 直接读会拿到「未回填」的假红（实测：同一份修复代码，一轮 K1~K3 全红、
  // 另一轮全绿，且 detail 里草稿明明在场）。故先等 hydration 落地，再对目标状态做有界轮询。
  const HYDRATED = `(() => { const b = document.querySelector('header button'); return Boolean(b) && Object.keys(b).some((k) => k.startsWith('__reactFiber$')); })()`;
  const kHydrated = await waitFor(HYDRATED, 50, 100);
  // performance.now() 很小 ⇒ 这份 document 是刚新建的，即返回这一跳发生了整页加载（记进 detail 备查）。
  const kDocAge = await ev(`Math.round(performance.now())`);
  note(`K 段前置：hydration=${kHydrated} 本 document 年龄=${kDocAge}ms（<1500ms 即返回这一跳是整页加载）`);
  const kEnabled = await waitFor(`(() => { const b = document.querySelector('#route-chooser-realtime'); return Boolean(b) && b.disabled === false; })()`, 30, 100);
  const kUrl = await ev(`location.pathname + location.search`);
  const kBtn = await ev(`(() => { const b = document.querySelector('#route-chooser-realtime'); return { exists: Boolean(b), disabled: b ? b.disabled : null }; })()`);
  const kDraft = await ev(`window.__p3.profile()`);
  check(
    "K1 BUG-10：访谈页返回分流步，URL 落 ?step=route 且「AI 实时访谈」可点（回填生效）",
    kEnabled === true && kUrl === "/projects/new?step=route" && kBtn.exists === true && kBtn.disabled === false &&
      kDraft?.profile?.projectName === "A-基本步项目名" && kDraft?.profile?.intervieweeName === "A-基本步受访者",
    `URL=${kUrl} 按钮 exists=${kBtn.exists} disabled=${kBtn.disabled}（期望 false） hydration=${kHydrated} doc 年龄=${kDocAge}ms 草稿=${JSON.stringify([kDraft?.profile?.projectName, kDraft?.profile?.intervieweeName])}`,
  );

  // K2（V3）：空态提示必须消失。只看叶子节点，免得把外层容器的整段文本算成命中。
  const kHint = await ev(`[...document.querySelectorAll('p,span,div')].filter((e) => e.children.length === 0).map((e) => e.textContent).some((t) => t.includes('AI 实时访谈需要访谈主题与受访者姓名'))`);
  check(
    "K2 BUG-10：分流步不再出现「请先回到上一步填写」空态提示",
    kHint === false,
    `命中叶子节点=${kHint}（期望 false）`,
  );

  // K3（V4）：同一 state 在提纲步的文字证据。分流步**不渲染** #projectName / #intervieweeName
  // （基本信息表单仅 step === "basic" 时挂载，new-project-flow.tsx:178-189），所以「两项是否
  // 回填」在分流步只能靠 K1 的 disabled 侧证，这里补直接证据：三字段的受控值来自
  // initialTopic / initialSubject / initialOverview（:200-202）。
  // 回填后初值非空，提纲步会启动 600ms 自动生成（H4 同机制）—— 本段只读受控输入的 value
  // （由 props 决定，生成不写这两个字段），不等生成完成、不依赖 LLM。
  // 硬化同 K1，并再上一层：dev 环境下 `router.replace` 的过渡**偶尔迟迟不提交**
  // （实测 route→outline 过渡可 >18s 未落地 ⇒ 一次点击不保证落地）。
  // 关键：判定「停在哪一步」必须用**渲染锚点**（#new-step-*），不能用 location.search ——
  // goToStep 的 setStep 是紧急更新、router.replace 是过渡更新，过渡未提交时 URL 仍停在旧步，
  // 而 DOM 已经换到新步。用 URL 当守卫会在这种窗口里重复点击，第二下就打在新步的 header 上
  // 多退一格（实测：K3 读到 -1，K3b 入场时 URL 已是 ?step=basic）。故：
  // ① 只在 DOM 仍在 from 步时才点（点击前二次确认）；② 点完等 **DOM 出现 to 步**，URL 只记 detail。
  async function clickBackUntil(from, to, tries = 3) {
    for (let i = 0; i < tries; i += 1) {
      if (await waitFor(`Boolean(document.querySelector('#new-step-${to}'))`, 4, 250)) return i;
      if (!(await waitFor(`Boolean(document.querySelector('#new-step-${from}'))`, 40, 250))) continue;
      await inject();
      await waitFor(HYDRATED, 20, 100);
      if (!(await ev(`Boolean(document.querySelector('#new-step-${from}'))`))) continue;
      await ev(`window.__p3.click('header button')`).catch(() => null);
      if (await waitFor(`Boolean(document.querySelector('#new-step-${to}'))`, 160, 250)) return i;
    }
    return (await ev(`Boolean(document.querySelector('#new-step-${to}'))`)) ? tries : -1;
  }

  // REQ-36 新顺序：route 的「上一步」去 basic，提纲步只能由「点 AI」进入。
  // 草稿里此刻仍有 J3 确认时写回的 AI_SEED（markdown + 画像 A），点 AI 会以它为种子直接进提纲阶段。
  await inject();
  await waitFor(HYDRATED, 20, 100);
  await ev(`window.__p3.click('#route-chooser-realtime')`);
  const kOutlineUp = await waitFor(`Boolean(document.querySelector('#new-step-outline'))`, 60, 150);
  await inject();
  const kFilled = await waitFor(`(() => { const t = document.querySelector('#outline-topic'); return Boolean(t) && t.value === "A-基本步项目名"; })()`, 60, 150);
  const kBack = await ev(`({ topic: window.__p3.val('#outline-topic'), subject: window.__p3.val('#outline-subject'), overview: window.__p3.val('#outline-overview') })`);
  check(
    "K3 BUG-10：分流步点 AI 进提纲步，主题/受访对象/内容概述三字段已由草稿回填",
    kOutlineUp === true && kFilled === true && kBack.topic === "A-基本步项目名" && kBack.subject === "A-基本步受访者" && kBack.overview === "A-基本步描述",
    `实际=${JSON.stringify(kBack)}（期望 "A-基本步项目名" / "A-基本步受访者" / "A-基本步描述"；修复前三者都应是 ""） 轮询命中=${kFilled} 进提纲步=${kOutlineUp} URL=${await ev(`location.pathname + location.search`)}`,
  );

  // §1.2 ① 实测（**只记 NOTE**）：REQ-36 下这条路径改用草稿种子进入提纲步，
  // autoGeneratedRef 初值 true ⇒ 600ms 自动生成被跳过（R1：不许覆盖用户已编辑的提纲）。
  // 判据看首帧：有种子时确认按钮挂载即可用、不会出现「生成中…」。
  const kAutoSnap = await ev(`(() => {
    const btns = [...document.querySelectorAll('button')];
    const c = btns.find((x) => x.innerText.includes('确认提纲，开始访谈'));
    return {
      generating: btns.some((x) => x.innerText.includes('生成中')),
      confirmDisabled: c ? c.disabled : null,
    };
  })()`).catch(() => null);
  note(`§1.2① 实测：分流步点 AI（带草稿种子）→ 提纲步首帧 generating=${kAutoSnap?.generating}、确认按钮 disabled=${kAutoSnap?.confirmDisabled}（有种子应直接可用，无生成信号）`);

  // K3b（§2.2 说明段允许的追加项）：V4 的**直读形态**。分流步不渲染 #projectName /
  // #intervieweeName，再按新返回链退到 basic（outline → route → basic），直接读两个受控输入的 value。
  const kBackTries1 = await clickBackUntil("outline", "route");
  const kBasicTries = await clickBackUntil("route", "basic");
  // URL 提交是过渡更新，等它落定再把 detail 里的 URL 打出来（判定本身只看 DOM 受控值）。
  await waitFor(`location.search === '?step=basic'`, 40, 150);
  await inject();
  const kBasicPoll = await waitFor(`(() => { const n = document.querySelector('#projectName'); return Boolean(n) && n.value === "A-基本步项目名"; })()`, 60, 150);
  const kBasicRead = await ev(`({ projectName: window.__p3.val('#projectName'), intervieweeName: window.__p3.val('#intervieweeName'), overview: window.__p3.val('#overview') })`);
  check(
    "K3b BUG-10：再退两步到基本信息步，三项受控输入亦为回填值（V4 直读形态）",
    kBackTries1 >= 0 && kBasicTries >= 0 && kBasicPoll === true && kBasicRead.projectName === "A-基本步项目名" && kBasicRead.intervieweeName === "A-基本步受访者" && kBasicRead.overview === "A-基本步描述",
    `实际=${JSON.stringify(kBasicRead)}（期望 "A-基本步项目名" / "A-基本步受访者" / "A-基本步描述"；URL=${await ev(`location.pathname + location.search`)}） 轮询命中=${kBasicPoll} 重试次数=${kBackTries1}/${kBasicTries}`,
  );

  // §1.2① 的**冷启动臂**（**只记 NOTE**）：REQ-36 Q4 之后 ?step=outline 不再渲染提纲步，
  // 而是回 route 并由草稿回填 —— 没有提纲表单初值可读，也就没有自动生成可触发。
  await goto(`${BASE}/projects/new?step=outline`, `Boolean(document.querySelector('[id^="new-step-"]'))`);
  await waitFor(`Boolean(document.querySelector('#new-step-route'))`, 60, 150);
  await inject();
  const kCold = await ev(`({
    search: location.search,
    ids: [...document.querySelectorAll('[id^="new-step-"]')].map((e) => e.id),
    disabled: document.querySelector('#route-chooser-realtime')?.disabled ?? null,
  })`);
  note(`§1.2①′ 实测：有草稿硬加载 ?step=outline（冷启动臂）→ 落 ${JSON.stringify(kCold.ids)}、search=${kCold.search}、AI disabled=${kCold.disabled}（Q4：回 route 回填，不渲染提纲步，故无自动生成信号）`);

  // ── §1.2 ③ / BUG-16：hydration mismatch 回归臂 ──
  // 机理（BUG-10 的修法引入、BUG-16 修掉）：懒初始化在**渲染期**读 sessionStorage ⇒ SSR 期恒空态、
  // 客户端首帧读到草稿，两侧 HTML 不同 ⇒ React 报 hydration 失败、丢弃服务端 HTML 整棵重渲染
  // （页面功能不坏，但有性能损耗 ＋ 报错）。
  // 判据三条、互相独立：
  //   (a) 日志通道：`Runtime.consoleAPICalled` ＋ `Runtime.exceptionThrown` 合并后 hydration 相关 0 条
  //       —— 该失败经 reportError 抛出、**只有 excLog 能看到**（BUG-10 那轮漏报即因此）；
  //   (b) 结构通道：给 SSR 就位的 #route-chooser-realtime 打 JS 标记（addScriptToEvaluateOnNewDocument
  //       先于任何页面脚本），React 若「重新生成整棵树」该节点必被丢弃 ⇒ 标记节点须仍存活、丢弃计数 0。
  //       判据看 `markedAlive`：React 丢的是**祖先层**（如 app 容器下的整棵子树），被移除的那个节点本身
  //       没有标记 ⇒ `removed` 在旧码下实测仍为 0；它是「节点被直接移除」的旁证，不作必要条件。
  //       （旧码实测：markedAlive=false ＋ 异常 1 条 ⇒ 结构通道与日志通道同时变红，见 §1.4 反证。）
  //   (c) 能力通道：回填仍生效（最终 disabled=false ＋ 无空态提示）⇒ BUG-10 的 K1 不回归。
  // 灵敏度反证走「src 回退到 BUG-10 版」复跑本臂（见 IMPL_BUG-16 §1.4），故本臂不自带反向用例。
  const HYDR_MARK = `(() => {
    window.__hyd = { marked: null, removed: 0 };
    const mark = (n) => { if (!n || window.__hyd.marked) return; n.__bug16 = true; window.__hyd.marked = n; };
    const pick = (root) => {
      if (!root || root.nodeType !== 1) return;
      if (root.id === 'route-chooser-realtime') { mark(root); return; }
      const hit = root.querySelector && root.querySelector('#route-chooser-realtime');
      if (hit) mark(hit);
    };
    new MutationObserver((recs) => {
      for (const r of recs) {
        r.addedNodes.forEach(pick);
        r.removedNodes.forEach((n) => { if (n && n.nodeType === 1 && n.__bug16) window.__hyd.removed += 1; });
      }
    }).observe(document, { childList: true, subtree: true });
  })()`;
  await send("Page.addScriptToEvaluateOnNewDocument", { source: HYDR_MARK }, S);
  const hydrState = () => ev(`(() => {
    const w = window.__hyd ?? { marked: null, removed: null };
    const b = document.querySelector('#route-chooser-realtime');
    return {
      markedAlive: Boolean(w.marked) && b === w.marked,
      removed: w.removed,
      exists: Boolean(b),
      disabled: b ? b.disabled : null,
      hint: document.body.innerText.includes('AI 实时访谈需要访谈主题与受访者姓名'),
    };
  })()`);
  const hydrHits = () => [...consoleLog.map((m) => m.text), ...excLog].filter((t) => /hydrat|did not match|server rendered|server-rendered|Text content/i.test(t));

  consoleLog = []; excLog = [];
  await ev(`sessionStorage.setItem(${JSON.stringify(SESSION_KEY)}, ${JSON.stringify(AI_SEED)})`);
  await goto(`${BASE}/projects/new?step=route`, `Boolean(document.querySelector('#route-chooser-realtime'))`);
  await inject();
  await sleep(1500);
  const k5 = await hydrState();
  const k5Hits = hydrHits();
  note(`§1.2③ 实测（BUG-16 后）：有草稿硬加载 ?step=route → console 条目=${consoleLog.length}、异常=${excLog.length}、hydration 相关=${k5Hits.length}${k5Hits.length ? " ｜ " + k5Hits.join(" ‖ ") : "（无）"}；SSR 标记节点存活=${k5.markedAlive}、被丢弃=${k5.removed}；采集通道自证样例=${consoleLog.slice(0, 2).map((m) => `[${m.type}] ${m.text.slice(0, 60)}`).join(" ‖ ") || "（console 为空）"}`);
  check(
    "K5 BUG-16：有草稿硬加载 ?step=route 无 hydration 失败（两通道 0 条 ＋ SSR 节点未被丢弃），且草稿回填仍生效",
    k5Hits.length === 0 && k5.markedAlive === true && k5.removed === 0 && k5.exists === true && k5.disabled === false && k5.hint === false,
    `hydration 条目=${k5Hits.length}（期望 0） 标记节点存活=${k5.markedAlive}（期望 true） 丢弃计数=${k5.removed}（期望 0） disabled=${k5.disabled}（期望 false） 空态提示=${k5.hint}（期望 false）｜命中=${k5Hits.join(" ‖ ") || "无"}`,
  );
  const kV5 = await ev(`(() => { const b = document.querySelector('#route-chooser-realtime'); return { url: location.pathname + location.search, disabled: b ? b.disabled : null }; })()`);
  note(`§6-Q3 V5（同 tab 硬刷新，人工项）机器快照：URL=${kV5.url} 按钮 disabled=${kV5.disabled}（期望 false）`);

  // K4（V6 反证 · 灵敏度）：抽掉草稿再以同一路径进入，K1 必须变红 —— 证明「按钮可点」是
  // 草稿回填驱动的，而不是别的副作用（例如 state 恰好没丢、或 disabled 恒为 false）。
  // 用整页 goto（Document 级）而非点链：与跨路由重挂载同构，且无须再建项目。
  // V5（有草稿时硬刷新等价）按 §6-Q3 裁决不入机器断言，走人工验收。
  // BUG-16 的对照臂（K6）复用这一跳：清空两通道后整页加载，复算「无 hydration 失败」。
  consoleLog = []; excLog = [];
  await ev(`sessionStorage.removeItem(${JSON.stringify(SESSION_KEY)})`);
  await goto(`${BASE}/projects/new?step=route`, `Boolean(document.querySelector('#route-chooser-realtime'))`);
  await inject();
  const kNegHydrated = await waitFor(HYDRATED, 40, 100);
  const kNeg = await ev(`(() => {
    const b = document.querySelector('#route-chooser-realtime');
    return {
      disabled: b ? b.disabled : null,
      hint: [...document.querySelectorAll('p,span,div')].filter((e) => e.children.length === 0).map((e) => e.textContent).some((t) => t.includes('AI 实时访谈需要访谈主题与受访者姓名')),
    };
  })()`);
  check(
    "K4 BUG-10 反证：无草稿时直开 ?step=route，「AI 实时访谈」仍为灰（证明 K1 由草稿回填驱动）",
    kNegHydrated === true && kNeg.disabled === true && kNeg.hint === true,
    `disabled=${kNeg.disabled}（期望 true） 空态提示=${kNeg.hint}（期望 true） hydration=${kNegHydrated}`,
  );

  // K6（BUG-16 对照臂）：与 K5 同通道口径，在「无草稿」这一跳上复算 —— 作为 K5 的基线。
  // 真正的灵敏度反证是「src 回退到 BUG-10 版」时 K5 变红（见 IMPL_BUG-16 §1.4 的实测记录）。
  const k6Hits = hydrHits();
  const k6 = await hydrState();
  check(
    "K6 BUG-16 对照：无草稿硬加载 ?step=route 同样无 hydration 失败（K5 的基线臂，同判据同通道）",
    k6Hits.length === 0 && k6.markedAlive === true && k6.removed === 0 && k6.disabled === true,
    `hydration 条目=${k6Hits.length}（期望 0） 标记节点存活=${k6.markedAlive}（期望 true） 丢弃计数=${k6.removed}（期望 0） disabled=${k6.disabled}（期望 true）`,
  );

  // ── B：未登录访问旧路由 —— middleware 先截 ──
  await send("Network.clearBrowserCookies", {}, S);
  await goto(`${BASE}/projects/new/outline`, "true");
  await waitFor(`location.pathname === '/login'`, 60, 250);
  const unauth = await ev(`({ path: location.pathname, search: location.search, hasOutlineStep: Boolean(document.querySelector('[id^="new-step-"]')) })`);
  check("未登录访问旧路由 → /login（middleware 先截，未进 redirect）", unauth.path === "/login" && unauth.search.includes("redirect") && unauth.hasOutlineStep === false, `${unauth.path}${unauth.search}`);
} catch (err) {
  console.error("探针异常:", err);
  process.exitCode = 2;
} finally {
  try { ws?.close(); chrome.kill(); } catch { /* 尽力而为 */ }
  const failed = results.filter((r) => !r.pass);
  if (results.length) {
    console.log(`\n${results.length - failed.length}/${results.length} 通过`);
    if (failed.length) process.exitCode = 1;
  }
  await sleep(300);
  try { rmSync(dir, { recursive: true, force: true }); } catch { /* teardown flake */ }
}

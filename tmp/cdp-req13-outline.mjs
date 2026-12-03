// REQ-13 浏览器端验收：13-A（分节随事件变）/ 13-B（确认带入上传）/ 13-C（跳过不坏原流程）
//                  / 13-D（LLM 失败有模板兜底）/ 13-E（首页入口）
// 外加：草稿不串味（无标记位进 /upload 必须为空）。
//
// 零依赖：Node 22 自带 WebSocket，直连 CDP。需要 dev server 已在 3000 端口运行。
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 9241;
const BASE = "http://localhost:3000";
const EMAIL = "scrolltest@example.com";
const PASSWORD = "Passw0rd123";
// REQ-24 §6.6：草稿判据改读 sessionStorage（键名与 src/lib/outline-session.ts 一致；
// verify-phase3.mjs:11 已有同名常量，此处补齐）。
const SESSION_KEY = "memory-engine-outline-session";
// REQ-39 第 4 步：可选模板键。不设 = 未选模板（既有 23 项基线）；
// 设 family_memoir / general 时额外断言题量 8–12、零 ##、零章标题。
const TEMPLATE_KEY = (process.env.R39_TEMPLATE_KEY ?? "").trim();
const TEMPLATE_CHAPTERS = {
  family_memoir: [
    "一、家族渊源与迁徙历程",
    "二、家族成员与代际脉络",
    "三、家族重要往事与节点",
    "四、家风家训与传承故事",
    "五、家族记忆与情感寄语",
  ],
  general: ["一、背景与缘起", "二、主要经历与关键事实", "三、认识、评价与展望"],
};

const profileDir = mkdtempSync(path.join(tmpdir(), "cdp-req13-"));
const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profileDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-gpu",
    "about:blank",
  ],
  { stdio: "ignore" },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForVersion() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return (await res.json()).webSocketDebuggerUrl;
    } catch {
      /* 还没起来 */
    }
    await sleep(250);
  }
  throw new Error("Chrome 调试端口未就绪");
}

const results = [];
function check(name, pass, detail = "") {
  results.push({ name, pass });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
}

// 每导航一次就重新注入：React 受控输入必须走原生 setter + input 事件，
// 直接改 .value 不会触发 onChange。
const HELPERS = `
window.__t = {
  set(sel, value) {
    const el = document.querySelector(sel);
    if (!el) throw new Error('找不到 ' + sel);
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  },
  pick(sel, value) {
    const el = document.querySelector(sel);
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, value);
    el.dispatchEvent(new Event('change', { bubbles: true }));
  },
  btn(text) {
    const el = [...document.querySelectorAll('button')].find((b) => b.textContent.includes(text));
    if (!el) throw new Error('找不到按钮 ' + text);
    if (el.disabled) throw new Error('按钮 disabled: ' + text);
    el.click();
    return true;
  },
  md() {
    let el = document.querySelector('textarea[aria-label="访谈提纲草稿"]');
    if (!el) {
      // 提纲区默认预览模式，textarea 不渲染 —— 切回编辑态再读。
      const tab = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '编辑');
      if (!tab) return null;
      tab.click();
      el = document.querySelector('textarea[aria-label="访谈提纲草稿"]');
    }
    return el ? el.value : null;
  },
  outlineDetails() {
    return [...document.querySelectorAll('details')].find((d) => d.textContent.includes('访谈提纲')) ?? null;
  },
  bodyHas(text) { return document.body.textContent.includes(text); },
};
'ok'
`;

async function main() {
  const ws = new WebSocket(await waitForVersion());
  await new Promise((r) => (ws.onopen = r));

  let id = 1;
  const pending = new Map();
  const listeners = new Map();
  let sessionId = null;

  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
      return;
    }
    // confirm() 在 headless 下会阻塞，统一自动接受
    if (m.method === "Page.javascriptDialogOpening") {
      ws.send(
        JSON.stringify({
          id: id++,
          method: "Page.handleJavaScriptDialog",
          params: { accept: true },
          sessionId: m.sessionId,
        }),
      );
      return;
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
    return new Promise((resolve, reject) => pending.set(i, { resolve, reject }));
  };
  const once = (evt, s) =>
    new Promise((res) => {
      const k = `${s}:${evt}`;
      listeners.set(k, [...(listeners.get(k) ?? []), res]);
    });

  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const attached = await send("Target.attachToTarget", { targetId, flatten: true });
  sessionId = attached.sessionId;
  const S = sessionId;

  await send("Page.enable", {}, S);
  await send("Runtime.enable", {}, S);

  const ev = async (expr) => {
    const r = await send(
      "Runtime.evaluate",
      { expression: expr, awaitPromise: true, returnByValue: true },
      S,
    );
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.exception?.description ?? "页面内异常");
    }
    return r.result.value;
  };

  const goto = async (url) => {
    const l = once("Page.loadEventFired", S);
    await send("Page.navigate", { url }, S);
    await l;
    await sleep(700);
    await ev(HELPERS);
  };

  await send("Emulation.setDeviceMetricsOverride",
    { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, S);

  // ── 登录 ────────────────────────────────────────────────
  await goto(`${BASE}/login`);
  const loginStatus = await ev(
    `fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({email:${JSON.stringify(EMAIL)},password:${JSON.stringify(PASSWORD)}})}).then(r=>r.status)`,
  );
  check("登录成功", loginStatus === 200, `status=${loginStatus}`);

  // ── 13-E 首页入口（REQ-16 后：唯一入口在「新建」区，/upload 不再是首页入口）──
  await goto(`${BASE}/`);
  const entries = await ev(`(() => {
    const links = [...document.querySelectorAll('a')].map((a) => ({
      text: a.textContent.trim(), href: a.getAttribute('href'),
    }));
    return {
      newProject: links.filter((l) => l.href === '/projects/new'),
      upload: links.filter((l) => l.href === '/upload'),
    };
  })()`);
  check(
    "13-E 首页有唯一新建入口（/projects/new，文案「新建项目」）",
    entries.newProject.length === 1 && entries.newProject[0].text.includes("新建项目"),
    JSON.stringify(entries.newProject),
  );
  check(
    "13-E 首页已无 /upload 入口（单入口口径，REQ-16 E2 裁决）",
    entries.upload.length === 0,
    JSON.stringify(entries.upload),
  );

  // ── 到达提纲步 ──────────────────────────────────────────
  // REQ-16 后提纲是新建流程内的一步，不再是独立页。脚本统一走完整三步流程
  // （基本信息 → 提纲 → 分流）：冷启动直达 /projects/new?step=outline 时
  // basicInfo 为空，确认提纲那一刻 persistBasicInfo 会把画像字段覆盖成空值。
  const waitFor = async (expr, tries = 60, ms = 250) => {
    for (let i = 0; i < tries; i += 1) {
      if (await ev(expr)) return true;
      await sleep(ms);
    }
    return false;
  };
  const enterOutlineStep = async () => {
    await goto(`${BASE}/projects/new`);
    await ev(`__t.set('#projectName', 'REQ13 探针项目');
              __t.set('#intervieweeName', '陈秀兰');
              __t.set('#overview', '老城厢搬迁与邻里记忆');
              'ok'`);
    // REQ-36：步骤序改为 basic → route → outline，不再是 basic → outline。
    await ev(`(() => { document.querySelector('[data-step-next="route"]').click(); return true; })()`);
    await waitFor(`Boolean(document.querySelector('#route-chooser-realtime'))`);
    await ev(`(() => { document.querySelector('#route-chooser-realtime').click(); return true; })()`);
    if (TEMPLATE_KEY) {
      // 等受控 select 完成 hydration，再写值 + 派发 change；否则会被首帧覆写。
      await waitFor(
        `(() => { const s = document.querySelector('#writing-template-key'); return Boolean(s && Object.keys(s).some((k) => k.startsWith('__reactProps$'))); })()`,
      );
      await ev(`(() => {
        const el = document.querySelector('#writing-template-key');
        const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
        setter.call(el, ${JSON.stringify(TEMPLATE_KEY)});
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return el.value;
      })()`);
    }
    await waitFor(`Boolean(document.querySelector('#outline-topic'))`);
    await ev(HELPERS);
  };
  await enterOutlineStep();
  const landed = await ev(`Boolean(document.querySelector('#outline-topic'))`);
  check("提纲步可访问（已登录，经完整三步流程）", landed === true);

  // ── 13-A 填表 + 生成 ────────────────────────────────────
  // UI-12 把机构 / 场景 / 研究焦点与事件、时间节点合并进单卡三控件
  // （#outline-topic / #outline-subject / #outline-overview），
  // 旧脚本写的 #outline-institution 等六个 id 已不存在，一并删除。
  await ev(`__t.set('#outline-subject', '陈秀兰');
            __t.set('#outline-topic', '老城厢搬迁与邻里记忆');
            'filled'`);

  await ev(`__t.btn('生成访谈提纲')`);

  // ignore 传上一份文本：重新生成时 textarea 里还留着旧值，
  // 只判「非空」会立刻拿到旧内容，永远等不到新结果。
  const waitMd = (ignore) => `(async () => {
    const ignore = ${JSON.stringify(ignore ?? null)};
    for (let i = 0; i < 240; i += 1) {
      const v = window.__t.md();
      if (v && v.trim() && v !== ignore) return v;
      await new Promise((r) => setTimeout(r, 500));
    }
    return null;
  })()`;

  const mdA = await ev(waitMd(null));
  check("13-A 生成出提纲", Boolean(mdA && mdA.trim()), mdA ? `${mdA.length} 字` : "超时/为空");
  // 原先两条「事件 / 时间节点进分节」断言依赖 events/timePoints，
  // 而 UI-12 之后 UI 不再收集这两个字段（只有 API 契约还收），故删除。
  // UI-27 把提纲改成四段式（标题 / 引言段 / 编号问题 / 落款），不再有 ## 分节，
  // 断言改判「唯一 # 标题 + 零 ## 分节 + 字面编号问题 ≥5」；不 pin 具体措辞（由 LLM 决定）。
  const sectionCount = (md) => (md ? (md.match(/^## /gm) ?? []).length : 0);
  const titleCount = (md) => (md ? (md.match(/^# /gm) ?? []).length : 0);
  const questionCount = (md) => (md ? (md.match(/^\d+、/gm) ?? []).length : 0);
  const fourPartOk = (md) =>
    Boolean(md) && titleCount(md) === 1 && sectionCount(md) === 0 && questionCount(md) >= 5;
  check(
    "13-A 提纲为四段式（唯一标题 / 零 ## 分节 / 编号问题 ≥5）",
    fourPartOk(mdA),
    `#=${titleCount(mdA)} ##=${sectionCount(mdA)} 编号问题=${questionCount(mdA)}`,
  );
  if (TEMPLATE_KEY) {
    const qn = questionCount(mdA);
    const leaked = (TEMPLATE_CHAPTERS[TEMPLATE_KEY] ?? []).filter((chapter) => mdA.includes(chapter));
    check(
      `R39 模板臂 ${TEMPLATE_KEY}：题量 8–12 且零章标题`,
      qn >= 8 && qn <= 12 && leaked.length === 0,
      `题数=${qn} leaked=${JSON.stringify(leaked)}`,
    );
  }

  // 换一个主题 → 重新生成（未手改过，不应弹 confirm）
  await ev(`__t.set('#outline-topic', '纺织厂学徒到社区志愿队');
            'ok'`);
  await ev(`__t.btn('生成访谈提纲')`);
  const mdB = await ev(waitMd(mdA));
  check("13-A 换主题后重新生成成功", Boolean(mdB && mdB.trim()));
  check("13-A 两次提纲不同", Boolean(mdA && mdB && mdA !== mdB));
  check(
    "13-A 两次均为四段式",
    fourPartOk(mdA) && fourPartOk(mdB),
    `mdA: #=${titleCount(mdA)} ##=${sectionCount(mdA)} 编号=${questionCount(mdA)} ｜ mdB: #=${titleCount(mdB)} ##=${sectionCount(mdB)} 编号=${questionCount(mdB)}`,
  );

  // REQ-39 第 4 步：REQ-36 已把上传支路从提纲步拆走（outline 现为 AI 终局步），
  // 旧 13-B/13-C/13-D 的「确认并继续 → 分流 → /upload」路径不可达 ⇒ 本探针提供
  // outline-only 模式，只跑真模型提纲臂；全量旧臂不再作为 REQ-39 门禁。
  if (process.env.R39_OUTLINE_ONLY === "1") {
    const tag = TEMPLATE_KEY || "none";
    const outA = path.join(process.cwd(), "tmp", `_req39-outline-${tag}-a.md`);
    const outB = path.join(process.cwd(), "tmp", `_req39-outline-${tag}-b.md`);
    writeFileSync(outA, mdA ?? "", "utf8");
    writeFileSync(outB, mdB ?? "", "utf8");
    console.log(`提纲落盘：${outA} / ${outB}`);
    const passed = results.filter((r) => r.pass).length;
    console.log(`\nREQ-39 双路径提纲臂（${TEMPLATE_KEY || "未选模板"}）：${passed}/${results.length} 通过`);
    ws.close();
    chrome.kill();
    process.exit(passed === results.length ? 0 : 1);
  }

  // ── 13-B 确认带入上传 ───────────────────────────────────
  await ev(`__t.btn('确认并继续')`);
  await waitFor(`Boolean(document.querySelector('#new-step-route'))`);
  await ev(`(() => { document.querySelector('#route-chooser-upload').click(); return true; })()`);
  await waitFor(`location.pathname === '/upload'`);
  await sleep(800);
  await ev(HELPERS);

  // 上传页当前步骤读 aria-current="step"。不能用 body 文案含「基础信息」判断 ——
  // 步骤条把三步标签全渲染出来，step 2 时页面里照样有「基础信息」四个字。
  const UPLOAD_STEP = `(() => { const b = document.querySelector('button[aria-current="step"]'); return b ? b.innerText.trim().replace(/\\s+/g, ' ') : null; })()`;

  // 草稿快照（新增）：REQ-24 把「带入是否生效」的证据从 DOM 移到 sessionStorage ——
  // 新版分支不渲染步骤一，字段值不再可读。
  const DRAFT_SNAP = `(() => {
    const raw = sessionStorage.getItem(${JSON.stringify(SESSION_KEY)});
    if (!raw) return null;
    try {
      const s = JSON.parse(raw);
      return {
        pn: s.profile?.projectName ?? null,
        in2: s.profile?.intervieweeName ?? null,
        notes: s.profile?.notes ?? null,
        md: s.outlineMarkdown ?? null,
      };
    } catch { return 'PARSE_ERROR'; }
  })()`;

  const atUpload = await ev(`(() => ({
    url: location.pathname + location.search,
    step: ${UPLOAD_STEP},
    flow: Boolean(document.querySelector('[data-upload-flow="from-route"]')),
    ariaSteps: document.querySelectorAll('button[aria-current="step"]').length,
  }))()`);
  const atUploadDraft = await ev(DRAFT_SNAP);

  check("13-B 经分流步落到 /upload?outline=1", atUpload.url === "/upload?outline=1", atUpload.url);
  // REQ-24 §6.3：旧判据读步骤条（`step` 含「采集路径」）。新版分支不渲染步骤条，
  // 判据换源为「新版锚点存在 + aria-current 命中数 0」；旧值只进 detail。
  check("13-B 落新版分支（步骤条与步骤一都不渲染）",
    atUpload.flow === true && atUpload.ariaSteps === 0,
    `flow=${atUpload.flow} aria-current 命中=${atUpload.ariaSteps}（旧判据 step="${atUpload.step ?? "null"}"：仅记录）`);
  check("13-B 提纲与画像已写进草稿（profile 两项齐 + 提纲非空）",
    typeof atUploadDraft === "object" && atUploadDraft !== null &&
      atUploadDraft.pn === "REQ13 探针项目" && atUploadDraft.in2 === "陈秀兰" &&
      typeof atUploadDraft.md === "string" && atUploadDraft.md.trim().length > 0,
    `草稿项目名=${JSON.stringify(atUploadDraft?.pn)} 受访者=${JSON.stringify(atUploadDraft?.in2)} ` +
      `草稿提纲=${(atUploadDraft?.md ?? "").length} 字（13-A 的 mdA=${mdA?.length ?? 0} 字，逐字相同=${atUploadDraft?.md === mdA}）`);
  // D-6：端到端证据 —— 提交载荷里必须带着提纲。桩掉 POST /api/projects（口径照抄
  // verify-phase3.mjs:747-813 的 I_HELPERS），零副作用、不建真项目。
  // 假音频注入照抄 verify-phase3.mjs:782-790 的 setFile。
  await ev(`(() => {
    window.__r24 = { hit: null };
    const real = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      const method = String((init && init.method) || (typeof input === 'string' ? 'GET' : input && input.method) || 'GET').toUpperCase();
      if (method === 'POST' && /\\/api\\/projects$/.test(url)) {
        const body = {};
        try { if (init && init.body instanceof FormData) { for (const [k, v] of init.body.entries()) body[k] = (v instanceof File) ? 'FILE:' + v.name : v; } } catch { /* ignore */ }
        try { sessionStorage.setItem('probe-r24-13b', JSON.stringify({ url, body })); } catch { /* ignore */ }
        return Promise.resolve(new Response(JSON.stringify({ project: { id: 'probe-noop' } }), {
          status: 201, headers: { 'Content-Type': 'application/json' },
        }));
      }
      return real(input, init);
    };
    const el = document.querySelector('input[type="file"]');
    if (el) {
      const dt = new DataTransfer();
      dt.items.add(new File([new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0])], 'probe-r24.wav', { type: 'audio/wav' }));
      el.files = dt.files;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return true;
  })()`);
  await ev(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.includes('开始处理')); if (b) b.click(); return true; })()`);
  await waitFor(`Boolean(document.querySelector('[data-upload-modal="consent"]'))`);
  await ev(`(() => { const d = document.querySelector('[data-upload-modal="consent"]'); const cb = d ? d.querySelector('input[type="checkbox"]') : null; if (cb && !cb.checked) cb.click(); return true; })()`);
  await waitFor(`(() => { const d = document.querySelector('[data-upload-modal="consent"]'); if (!d) return false; const b = [...d.querySelectorAll('button')].find((x) => x.innerText.trim() === '同意并继续'); return Boolean(b && !b.disabled); })()`, 20, 150);
  await ev(`(() => { const d = document.querySelector('[data-upload-modal="consent"]'); const b = d ? [...d.querySelectorAll('button')].find((x) => x.innerText.trim() === '同意并继续') : null; if (b && !b.disabled) b.click(); return true; })()`);
  await waitFor(`Boolean(sessionStorage.getItem('probe-r24-13b')) || location.pathname !== '/upload'`, 20, 150);
  const b13 = await ev(`(() => { const raw = sessionStorage.getItem('probe-r24-13b'); try { return raw ? JSON.parse(raw) : null; } catch { return 'PARSE_ERROR'; } })()`);
  check("13-B 提交载荷携带提纲（新版分支的端到端证据）",
    typeof b13 === "object" && b13 !== null &&
      b13.body?.outlineDraftMarkdown === atUploadDraft?.md &&
      typeof b13.body?.outlineDraftMarkdown === "string" && b13.body.outlineDraftMarkdown.trim().length > 0 &&
      b13.body?.audio === "FILE:probe-r24.wav" && b13.body?.projectName === "REQ13 探针项目",
    `POST 命中=${b13 !== null} 载荷提纲=${(b13?.body?.outlineDraftMarkdown ?? "").length} 字（草稿=${(atUploadDraft?.md ?? "").length} 字，逐字相同=${b13?.body?.outlineDraftMarkdown === atUploadDraft?.md}） ` +
      `audio=${b13?.body?.audio} projectName=${JSON.stringify(b13?.body?.projectName)}`);

  // ── 草稿不串味：无标记位进 /upload 必须为空 ─────────────
  await goto(`${BASE}/upload`);
  const plain = await ev(`(() => {
    const ta = document.querySelector('#outlineDraftMarkdown');
    const d = window.__t.outlineDetails();
    return { url: location.pathname + location.search, filled: ta ? ta.value.length : -1, open: d ? d.open : null };
  })()`);
  check("无标记位：/upload 不带 query", plain.url === "/upload", plain.url);
  check("无标记位：提纲框为空（不串味）", plain.filled === 0, `${plain.filled} 字`);
  check("无标记位：折叠区不展开", plain.open === false);

  // ── 13-C 跳过 ───────────────────────────────────────────
  await enterOutlineStep();
  await ev(`__t.btn('跳过')`);
  await waitFor(`Boolean(document.querySelector('#new-step-route'))`);
  await ev(`(() => { document.querySelector('#route-chooser-upload').click(); return true; })()`);
  await waitFor(`location.pathname === '/upload'`);
  await sleep(800);
  await ev(HELPERS);
  const afterSkip = await ev(`(() => ({
    url: location.pathname + location.search,
    step: ${UPLOAD_STEP},
    flow: Boolean(document.querySelector('[data-upload-flow="from-route"]')),
    canSubmit: Boolean(document.querySelector('form')),
    draft: ${DRAFT_SNAP},
  }))()`);
  // RouteChooser 的上传入口恒定带 outline=1（route-chooser.tsx:136-138），
  // 与旧独立页「跳过 → 裸 /upload」的口径不同 —— flag 用于阻止上传页清掉草稿。
  check("13-C 跳过 → 仍经分流步落到 /upload?outline=1", afterSkip.url === "/upload?outline=1", afterSkip.url);
  // REQ-24 §6.3：旧判据读步骤条成分。新版分支无步骤条，改判「新锚点 + 向导表单在位」。
  check("13-C 跳过 → 落新版分支且向导表单正常",
    afterSkip.flow === true && afterSkip.canSubmit === true,
    `flow=${afterSkip.flow} canSubmit=${afterSkip.canSubmit}（旧判据 step="${afterSkip.step ?? "null"}"：仅记录）`);
  // 原「点回步骤一 → 读 #outlineDraftMarkdown 为空」：新版无步骤一可回，判据换源为草稿里没有提纲。
  // 注意跳过路径下草稿**不是空的**（persistBasicInfo 已写 profile），空的只是提纲字段。
  check("13-C 跳过 → 草稿里没有提纲（不串味）",
    typeof afterSkip.draft === "object" && afterSkip.draft !== null &&
      (afterSkip.draft.md ?? "").length === 0 && afterSkip.draft.pn === "REQ13 探针项目",
    `草稿提纲=${JSON.stringify(afterSkip.draft?.md)} 草稿项目名=${JSON.stringify(afterSkip.draft?.pn)}`);

  // ── 13-D UI 半边：LLM 失败 → 模板兜底 ───────────────────
  await enterOutlineStep();
  await ev(`(() => {
    const real = window.fetch;
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url.includes('/api/outline/generate')) {
        return Promise.resolve(new Response(JSON.stringify({ error: '生成提纲失败，请稍后重试。' }),
          { status: 500, headers: { 'Content-Type': 'application/json' } }));
      }
      return real(input, init);
    };
    return 'patched';
  })()`);
  await ev(`__t.set('#outline-subject', '陈秀兰');
            __t.set('#outline-topic', '老城厢搬迁与邻里记忆');
            'ok'`);
  await ev(`__t.btn('生成访谈提纲')`);

  const failedState = await ev(`(async () => {
    for (let i = 0; i < 40; i += 1) {
      if (document.body.textContent.includes('已载入通用模板')) break;
      await new Promise((r) => setTimeout(r, 250));
    }
    // 提纲区默认预览模式，textarea 不渲染。切「编辑」后 React 要过一个微任务才重渲染，
    // 单次 md() 会读到 null —— 这里先点、再让出一拍。
    const editTab = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '编辑');
    if (editTab) {
      editTab.click();
      await new Promise((r) => setTimeout(r, 0));
    }
    const md = window.__t.md();
    return {
      notice: document.body.textContent.includes('LLM 生成失败，已载入通用模板，可手动调整'),
      md,
      alive: Boolean(document.querySelector('main')),
      hasTopic: md ? md.includes('老城厢搬迁与邻里记忆') : false,
      // UI-27：通用模板改成四段式（标题 / 引言段 / 编号问题 / 落款）。
      // 注意：本段整体是 ev() 的模板字符串，正则里的 \d 必须写成 \\d，
      // 否则会被模板字面量吃掉变成字母 d（曾是 13-D 假失败的真因）。
      fourPart: md
        ? (md.match(/^## /gm) ?? []).length === 0 &&
          (md.match(/^# /gm) ?? []).length === 1 &&
          (md.match(/^\\d+、/gm) ?? []).length >= 4 &&
          md.includes('日期待补')
        : false,
      diag: md
        ? {
            h2: (md.match(/^## /gm) ?? []).length,
            h1: (md.match(/^# /gm) ?? []).length,
            num: (md.match(/^\\d+、/gm) ?? []).length,
            date: md.includes('日期待补'),
            len: md.length,
            head: md.slice(0, 30),
            tail: md.slice(-30),
          }
        : null,
    };
  })()`);

  check("13-D 出现失败提示", failedState.notice === true);
  check("13-D 载入了四段式模板提纲（标题 / 引言段 / 编号问题 / 落款）", failedState.fourPart === true,
    JSON.stringify(failedState.diag));
  check("13-D 模板里带上了主题", failedState.hasTopic === true);
  check("13-D 页面没白屏", failedState.alive === true);

  ws.close();
  chrome.kill();

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} 通过`);
  process.exitCode = failed.length ? 1 : 0;
}

main()
  .catch((err) => {
    console.error("测试脚本异常:", err);
    process.exitCode = 2;
  })
  .finally(() => {
    try {
      chrome.kill();
      rmSync(profileDir, { recursive: true, force: true });
    } catch {
      /* 清理尽力而为 */
    }
  });

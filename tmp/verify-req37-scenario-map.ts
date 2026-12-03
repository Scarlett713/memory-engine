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

// G1 模块存在、导出正确、无副作用
check(
  "G1 模块存在、导出正确、无副作用",
  existsSync(MODULE) &&
    /export function deriveScenarioFromTemplate/.test(mod) &&
    !/use client|useState|useEffect|fetch\(|sessionStorage/.test(mod),
  `exists=${existsSync(MODULE)}`,
);

// G2 六键全可派生、无多余条目、未知键落 null
const entryCount = (mod.match(/^ {2}[a-z_]+: \{/gm) ?? []).length;
check(
  "G2 六键全可派生、无多余条目、未知键落 null",
  WRITING_TEMPLATE_KEYS.length === 6 &&
    WRITING_TEMPLATE_KEYS.every((key) => deriveScenarioFromTemplate(key) !== null) &&
    entryCount === 6 &&
    deriveScenarioFromTemplate("nope" as WritingTemplateKey) === null,
  `keys=${WRITING_TEMPLATE_KEYS.length} entries=${entryCount}`,
);

// G3 空键 ⇒ null（D5）
check(
  "G3 空键 ⇒ null（D5）",
  deriveScenarioFromTemplate("") === null &&
    deriveScenarioFromTemplate(undefined) === null,
);

// G4 三个非 custom 臂与正向表双向对账
const FORWARD: Array<[keyof typeof SCENARIO_WRITING_TEMPLATE, WritingTemplateKey]> = [
  ["urban_memory", "local_chronicle"],
  ["family_memory", "family_memoir"],
  ["education_memory", "biography"],
];
const forwardOk = FORWARD.every(([scenario, key]) => {
  const derived = deriveScenarioFromTemplate(key);
  return (
    SCENARIO_WRITING_TEMPLATE[scenario] === key &&
    derived?.collectionScenario === scenario &&
    derived?.customScenarioLabel === undefined
  );
});
check("G4 三个非 custom 臂与正向表双向对账", forwardOk);

// G5 custom 三臂 round-trip
const CUSTOM_ARMS: Array<[WritingTemplateKey, string]> = [
  ["tibet_aid", "援藏故事"],
  ["enterprise_history", "企业发展史"],
  ["general", "通用访谈"],
];
const customOk = CUSTOM_ARMS.every(([key, label]) => {
  const derived = deriveScenarioFromTemplate(key);
  return (
    derived?.collectionScenario === "custom" &&
    derived.customScenarioLabel === label &&
    resolveWritingTemplate({ scenario: "custom", customScenarioLabel: label }).key === key
  );
});
check("G5 custom 三臂 round-trip", customOk);

// G6 label 不含跨类关键词
const TIBET = /援藏|援派|进藏|援青|援疆/;
const ENTERPRISE = /企业|公司|集团|厂史|工厂|实业|创业/;
const tibetLabel = deriveScenarioFromTemplate("tibet_aid")?.customScenarioLabel ?? "";
const enterpriseLabel = deriveScenarioFromTemplate("enterprise_history")?.customScenarioLabel ?? "";
const generalLabel = deriveScenarioFromTemplate("general")?.customScenarioLabel ?? "";
check(
  "G6 label 不含跨类关键词",
  !ENTERPRISE.test(tibetLabel) &&
    !TIBET.test(enterpriseLabel) &&
    !TIBET.test(generalLabel) &&
    !ENTERPRISE.test(generalLabel),
  `tibet=${tibetLabel} enterprise=${enterpriseLabel} general=${generalLabel}`,
);

// G7 五处替换无残留
const defaultHits = count(workspace, "DEFAULT_COLLECTION_SCENARIO");
check(
  "G7 工作台五处替换无残留",
  defaultHits === 2 &&
    !workspace.includes("collectionScenario: DEFAULT_COLLECTION_SCENARIO"),
  `count=${defaultHits}`,
);

// G8 flow 侧建项体已改
check(
  "G8 flow 建项体已改",
  count(flow, "scenarioFromTemplate?.customScenarioLabel") === 1 &&
    !flow.includes("collectionScenario: profile.collectionScenario"),
  `labelCount=${count(flow, "scenarioFromTemplate?.customScenarioLabel")}`,
);

// G9 守门面 0 hunk
const gate = git(
  "status --porcelain -- src/lib/writing-rules.ts src/lib/server src/app src/components/upload src/lib/types/outline.ts src/lib/outline-session.ts src/lib/types/project.ts src/lib/oral-history.ts",
);
check("G9 守门面 0 hunk", gate === "" && !gate.startsWith("ERR:"), gate);

const failed = results.filter((entry) => !entry.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length === 0 ? 0 : 1);

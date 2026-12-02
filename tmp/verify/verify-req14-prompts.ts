// REQ-14 §6.3 / §3 模块 3：两份 prompt 模板的离线验收（7 组断言）。
//
// 运行：node --experimental-strip-types --import ./tmp/register-alias.mjs tmp/verify/verify-req14-prompts.ts
// 必须在仓库根目录执行：alias-loader 以 process.cwd() 为根解析 "@/..."。
//
// 1. 枚举覆盖    6 个 collectionScenario 全部解析到 5 类模板之一；custom 关键词兜底
// 2. 模板逐字    5 类 25 条章标题与 07 docx 逐字一致（docx 存在时直读比对）
// 2b.通用模板    REQ-31 第 6 键（3 章默认骨架）＋ 显式键通道；既有 5 类 / 两张映射表 / mock 守门
// 3. 零占位符    两份 prompt 渲染后不残留 {{XXX}}
// 4. 体积与切片  Prompt A 骨架 / Prompt B 全渲染 ≤2400 字符；checklist、转写按 §12 截断
// 5. JSON 容错    围栏、前后解释、尾逗号、缺字段、截断、非字符串
// 6. 追问上限    followUpCount ≥2 时 isFollowUp 硬强制 false
// 7. 脱敏口径    Prompt B 与 ark provider 的「严禁自行脱敏」口径一致；OUTPUT_GRADE 固定学术级

import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";

import {
  CHECKLIST_MAX_ITEMS,
  INTERVIEW_QUESTION_PROMPT_TEMPLATE,
  INTERVIEW_QUESTION_TIMEOUT_MS,
  MAX_FOLLOW_UP_COUNT,
  buildInterviewQuestionPrompt,
  parseInterviewQuestionOutput,
  type InterviewQuestionPromptInput,
} from "../../src/lib/interview-prompt.ts";
import {
  CUSTOM_TEMPLATE_KEYWORDS,
  OUTLINE_WRITING_TEMPLATES,
  OUTPUT_GRADE,
  SCENARIO_WRITING_TEMPLATE,
  WRITING_RULES_TEMPLATE,
  buildWritingRules,
  buildWritingRulesForProject,
  isWritingTemplateKey,
  resolveWritingTemplate,
  type WritingTemplate,
  type WritingTemplateKey,
} from "../../src/lib/writing-rules.ts";
import { interviewScenarioOptions } from "../../src/lib/oral-history.ts";

let passed = 0;
let failed = 0;

function brief(value: unknown): string {
  const text = JSON.stringify(value) ?? "undefined";
  return text.length > 240 ? `${text.slice(0, 240)}...(共 ${text.length} 字符)` : text;
}

function check(group: string, name: string, actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) {
    passed += 1;
    return;
  }

  failed += 1;
  console.error(`FAIL [${group}] ${name}\n  实际: ${brief(actual)}\n  期望: ${brief(expected)}`);
}

function checkTrue(group: string, name: string, value: boolean, detail = "") {
  check(group, detail ? `${name}｜${detail}` : name, value, true);
}

const sampleChecklist = Array.from({ length: 40 }, (_, index) => ({
  id: `q${index + 1}`,
  text: `提纲问题 ${index + 1}：请谈谈第 ${index + 1} 个方面的经历`,
}));

const sampleInput: InterviewQuestionPromptInput = {
  projectName: "上海援藏 30 周年口述史",
  intervieweeName: "李建国",
  scenario: "custom",
  customScenarioLabel: "援藏故事",
  researchFocus: "援藏期间的岗位工作与高原生活",
  language: "cn",
  checklist: sampleChecklist,
  coveredItemIds: ["q1", "q2"],
  recentTranscript: "主持人：请您先讲讲进藏前的经历。受访者：我是 1995 年进藏工作的……",
  followUpCount: 1,
};// ---- 1. 枚举覆盖 -------------------------------------------------------
const EXPECTED_SCENARIO_TEMPLATE: Record<string, string> = {
  urban_memory: "地方史志类",
  red_memory: "地方史志类",
  intangible_heritage: "地方史志类",
  family_memory: "家族回忆录类",
  education_memory: "人物传记类",
  // REQ-33 追加批：兜底键 biography → general（custom 无关键词命中时走通用 3 章）。
  custom: "通用访谈类",
};

check("1.枚举覆盖", "scenario 数量", interviewScenarioOptions.length, 6);

for (const option of interviewScenarioOptions) {
  const template = resolveWritingTemplate({
    scenario: option.value,
    customScenarioLabel: option.label,
    projectName: `测试项目（${option.label}）`,
    researchFocus: "",
  });

  check("1.枚举覆盖", option.value, template.name, EXPECTED_SCENARIO_TEMPLATE[option.value]);
}

const customCases: Array<[string, string, string]> = [
  ["上海援藏 30 周年口述史", "", "援藏故事类"],
  ["某公司发展史采集", "", "企业发展史类"],
  ["高原上的青春", "援藏干部口述", "援藏故事类"],
  // REQ-33 追加批：无关键词命中 → 兜底键已改为 general（通用访谈类 3 章）。
  ["", "家族记忆专题", "通用访谈类"],
  ["普通人物访谈", "普通主题", "通用访谈类"],
];

for (const [projectName, customScenarioLabel, expected] of customCases) {
  const template = resolveWritingTemplate({ scenario: "custom", projectName, customScenarioLabel });
  check(
    "1.custom关键词兜底",
    `${projectName || "(空)"} / ${customScenarioLabel || "(空)"}`,
    template.name,
    expected,
  );
}

const enumPreferred = resolveWritingTemplate({
  scenario: "family_memory",
  customScenarioLabel: "某公司",
  projectName: "某公司家族记忆采集",
});

check("1.枚举优先", "关键词不覆盖枚举映射", enumPreferred.name, "家族回忆录类");

const unknownScenario = resolveWritingTemplate({
  scenario: "garbage" as never,
  projectName: "x",
});

// REQ-33 追加批：枚举外场景同走兜底键，故落通用访谈类。
check("1.运行时兜底", "枚举外场景落通用访谈类", unknownScenario.name, "通用访谈类");// ---- 2. 模板逐字（对照 07 docx）----------------------------------------
const EXPECTED_TEMPLATES: Record<WritingTemplateKey, { name: string; chapters: string[] }> = {
  tibet_aid: {
    name: "援藏故事类",
    chapters: [
      "一、进藏背景与初心",
      "二、岗位工作与实绩",
      "三、典型事迹与故事",
      "四、高原生活与感悟",
      "五、精神传承与寄语",
    ],
  },
  local_chronicle: {
    name: "地方史志类",
    chapters: [
      "一、地域概况与历史沿革",
      "二、重大事件与时代变迁",
      "三、民俗风物与文化传承",
      "四、地方发展与建设成就",
      "五、亲历者感悟与记忆",
    ],
  },
  enterprise_history: {
    name: "企业发展史类",
    chapters: [
      "一、创业背景与创立历程",
      "二、核心发展阶段与关键决策",
      "三、产品/业务与市场拓展",
      "四、企业文化与团队建设",
      "五、未来展望与经验总结",
    ],
  },
  biography: {
    name: "人物传记类",
    chapters: [
      "一、生平履历与成长背景",
      "二、关键人生节点与抉择",
      "三、主要成就与贡献",
      "四、人际交往与个人特质",
      "五、人生感悟与寄语",
    ],
  },
  family_memoir: {
    name: "家族回忆录类",
    chapters: [
      "一、家族渊源与迁徙历程",
      "二、家族成员与代际脉络",
      "三、家族重要往事与节点",
      "四、家风家训与传承故事",
      "五、家族记忆与情感寄语",
    ],
  },
};

check(
  "2.模板逐字",
  "既有五类齐全（总数见 2b 组）",
  Object.keys(EXPECTED_TEMPLATES).filter((key) => key in OUTLINE_WRITING_TEMPLATES).length,
  5,
);

const ORDINALS = ["一、", "二、", "三、", "四、", "五、"];
const templateKeys = Object.keys(EXPECTED_TEMPLATES) as WritingTemplateKey[];

for (const key of templateKeys) {
  const template = OUTLINE_WRITING_TEMPLATES[key];

  check("2.模板逐字", `${key}.name`, template.name, EXPECTED_TEMPLATES[key].name);
  check("2.模板逐字", `${key}.chapters`, template.chapters, EXPECTED_TEMPLATES[key].chapters);
  check("2.模板逐字", `${key}.章数`, template.chapters.length, 5);
  check(
    "2.模板逐字",
    `${key}.章序号顺序`,
    template.chapters.map((chapter) => chapter.slice(0, 2)),
    ORDINALS,
  );
  checkTrue("2.模板逐字", `${key} 章标题无重复`, new Set(template.chapters).size === 5);
}// 07 docx 属外部素材（在 D:\Users\25425\Documents\SHSE-Cup\midterm\1.内容\，不在仓库内）：
// 存在时直读比对，缺失或格式不符时跳过并明确提示，避免把「素材缺失」误判成断言通过。
const DOCX_PATH = "D:\\Users\\25425\\Documents\\SHSE-Cup\\midterm\\1.内容\\07_口述史写作模板.docx";

function readDocxPlainText(filePath: string): string | null {
  try {
    const buffer = readFileSync(filePath);

    // 这份 docx 的本地头里 compressedSize 为 0（尺寸写在数据描述符中），
    // 所以必须走中央目录：中央目录里的 compressedSize 才可信。
    const eocd = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    if (eocd < 0) return null;

    const entryCount = buffer.readUInt16LE(eocd + 10);
    let offset = buffer.readUInt32LE(eocd + 16);

    for (let index = 0; index < entryCount; index += 1) {
      if (buffer.readUInt32LE(offset) !== 0x02014b50) return null;

      const method = buffer.readUInt16LE(offset + 10);
      const compressedSize = buffer.readUInt32LE(offset + 20);
      const nameLength = buffer.readUInt16LE(offset + 28);
      const extraLength = buffer.readUInt16LE(offset + 30);
      const commentLength = buffer.readUInt16LE(offset + 32);
      const localOffset = buffer.readUInt32LE(offset + 42);
      const name = buffer.toString("utf8", offset + 46, offset + 46 + nameLength);

      if (name === "word/document.xml") {
        if (buffer.readUInt32LE(localOffset) !== 0x04034b50) return null;

        const localNameLength = buffer.readUInt16LE(localOffset + 26);
        const localExtraLength = buffer.readUInt16LE(localOffset + 28);
        const dataStart = localOffset + 30 + localNameLength + localExtraLength;
        const data = buffer.subarray(dataStart, dataStart + compressedSize);
        const xml = method === 0 ? data.toString("utf8") : inflateRawSync(data).toString("utf8");

        return xml.replace(/<\/w:p>/g, "\n").replace(/<[^>]+>/g, "");
      }

      offset += 46 + nameLength + extraLength + commentLength;
    }

    return null;
  } catch {
    return null;
  }
}
const docxText = readDocxPlainText(DOCX_PATH);

if (!docxText) {
  console.log("  [2.模板逐字] 跳过 docx 直读比对：未找到 07 docx，或压缩头无尺寸字段");
} else {
  const docxLines = docxText
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const docxNames = docxLines.filter((line) => /^模板[一二三四五]：.*类$/.test(line));
  const docxChapters = docxLines.filter((line) => /^[一二三四五]、/.test(line));
  const expectedChapters = templateKeys.flatMap((key) => EXPECTED_TEMPLATES[key].chapters);

  check("2.模板逐字(docx)", "模板名 5 条", docxNames, [
    "模板一：援藏故事类",
    "模板二：地方史志类",
    "模板三：企业发展史类",
    "模板四：人物传记类",
    "模板五：家族回忆录类",
  ]);
  check("2.模板逐字(docx)", `章标题 ${expectedChapters.length} 条逐字`, docxChapters, expectedChapters);

  console.log(`  [2.模板逐字] docx 直读：${docxNames.length} 个模板名 + ${docxChapters.length} 条章标题`);
}// ---- 3. 零占位符 -------------------------------------------------------
checkTrue(
  "3.零占位符",
  "模板本身含占位符（防退化成硬编码）",
  INTERVIEW_QUESTION_PROMPT_TEMPLATE.includes("{{CHECKLIST}}") &&
    WRITING_RULES_TEMPLATE.includes("{{TEMPLATE_CHAPTERS}}") &&
    WRITING_RULES_TEMPLATE.includes("{{OUTPUT_GRADE}}"),
);

const promptA = buildInterviewQuestionPrompt(sampleInput);
const promptB = buildWritingRules({ scenario: "custom", customScenarioLabel: "援藏故事" });

checkTrue("3.零占位符", "Prompt A 无 {{}} 残留", !promptA.includes("{{") && !promptA.includes("}}"));
checkTrue("3.零占位符", "Prompt B 无 {{}} 残留", !promptB.includes("{{") && !promptB.includes("}}"));

for (const option of interviewScenarioOptions) {
  const rules = buildWritingRules({ scenario: option.value });
  const skeleton = buildInterviewQuestionPrompt({
    ...sampleInput,
    scenario: option.value,
    checklist: [],
    outlineMarkdown: "",
    recentTranscript: "",
    followUpCount: 0,
  });

  checkTrue("3.零占位符", `Prompt B（${option.value}）`, !rules.includes("{{"));
  checkTrue("3.零占位符", `Prompt A 空输入（${option.value}）`, !skeleton.includes("{{"));
}

const markdownFallback = buildInterviewQuestionPrompt({
  ...sampleInput,
  checklist: [],
  outlineMarkdown: "# 提纲\n一、进藏背景与初心",
});

checkTrue("3.零占位符", "Prompt A 回退 markdown 分支", !markdownFallback.includes("{{"));
checkTrue("3.零占位符", "回退分支保留 markdown 原文", markdownFallback.includes("一、进藏背景与初心"));
check("3.幂等", "同一输入两次渲染一致", buildInterviewQuestionPrompt(sampleInput), promptA);// ---- 4. 体积与切片 -----------------------------------------------------
const skeletonA = buildInterviewQuestionPrompt({
  ...sampleInput,
  intervieweeName: "",
  language: "",
  checklist: [],
  outlineMarkdown: "",
  coveredItemIds: [],
  recentTranscript: "",
  followUpCount: 0,
});

const renderCase: Record<WritingTemplateKey, () => string> = {
  tibet_aid: () => buildWritingRules({ scenario: "custom", projectName: "援藏故事采集" }),
  enterprise_history: () => buildWritingRules({ scenario: "custom", projectName: "某公司发展史" }),
  local_chronicle: () => buildWritingRules({ scenario: "urban_memory" }),
  family_memoir: () => buildWritingRules({ scenario: "family_memory" }),
  biography: () => buildWritingRules({ scenario: "education_memory" }),
  general: () => buildWritingRules({ scenario: "custom", templateKey: "general" }),
};

console.log(
  `  [4.体积] Prompt A 骨架 ${skeletonA.length} 字符 ｜ Prompt A 全量 ${promptA.length} 字符（40 条 checklist + 短转写）`,
);

checkTrue("4.体积", "Prompt A 骨架 ≤ 2400 字符", skeletonA.length <= 2400, `${skeletonA.length} 字符`);
checkTrue("4.体积", "Prompt A 全量 ≤ 8000 字符", promptA.length <= 8000, `${promptA.length} 字符`);

for (const key of templateKeys) {
  const rules = renderCase[key]();
  const template = EXPECTED_TEMPLATES[key];

  console.log(`  [4.体积] Prompt B（${template.name}）${rules.length} 字符`);

  check("4.模板注入", `${key} 模板名注入`, rules.includes(`本项目适用模板：${template.name}。`), true);
  checkTrue(
    "4.模板注入",
    `${key} 5 条章标题全部注入`,
    template.chapters.every((chapter) => rules.includes(chapter)),
  );
  checkTrue("4.体积", `Prompt B（${template.name}）≤ 2400 字符`, rules.length <= 2400, `${rules.length} 字符`);
}

const longChecklist = Array.from({ length: 55 }, (_, index) => ({
  id: `x${index + 1}`,
  text: `超长提纲问题 ${index + 1}`,
}));
const capped = buildInterviewQuestionPrompt({
  ...sampleInput,
  checklist: longChecklist,
  recentTranscript: "字".repeat(9000),
});

check(
  "4.切片",
  `checklist 截到 ${CHECKLIST_MAX_ITEMS} 条`,
  (capped.match(/"x\d+"/g) ?? []).length,
  CHECKLIST_MAX_ITEMS,
);
checkTrue(
  "4.切片",
  "转写只保留尾部 4000 字符",
  capped.includes("字".repeat(4000)) && !capped.includes("字".repeat(4001)),
);
check("4.常量", "INTERVIEW_QUESTION_TIMEOUT_MS", INTERVIEW_QUESTION_TIMEOUT_MS, 15000);
check("4.常量", "MAX_FOLLOW_UP_COUNT", MAX_FOLLOW_UP_COUNT, 2);// ---- 5. 出参 JSON 容错 -------------------------------------------------
const jsonCases: Array<[string, unknown, unknown]> = [
  [
    "标准 JSON",
    "{\"question\":\"您进藏前在哪个单位工作？\",\"isFollowUp\":false,\"coveredItemIds\":[\"q1\"],\"isComplete\":false}",
    {
      question: "您进藏前在哪个单位工作？",
      isFollowUp: false,
      coveredItemIds: ["q1"],
      isComplete: false,
    },
  ],
  [
    "围栏 ```json",
    "```json\n{\"question\":\"当时的生活条件怎么样？\",\"isFollowUp\":true,\"coveredItemIds\":[],\"isComplete\":false}\n```",
    {
      question: "当时的生活条件怎么样？",
      isFollowUp: true,
      coveredItemIds: [],
      isComplete: false,
    },
  ],
  [
    "前后夹解释文字",
    "好的，这是下一个问题：{\"question\":\"您印象最深的一件事是什么？\",\"isFollowUp\":false,\"coveredItemIds\":[],\"isComplete\":false} 希望有帮助。",
    {
      question: "您印象最深的一件事是什么？",
      isFollowUp: false,
      coveredItemIds: [],
      isComplete: false,
    },
  ],
  [
    "尾逗号",
    "{\"question\":\"您和同事之间怎么配合？\",\"isFollowUp\":false,\"coveredItemIds\":[\"q1\",],}",
    {
      question: "您和同事之间怎么配合？",
      isFollowUp: false,
      coveredItemIds: ["q1"],
      isComplete: false,
    },
  ],
  [
    "字符串布尔 + 覆盖 id 去重截断",
    "{\"question\":\"那年您多大？\",\"isFollowUp\":\"true\",\"coveredItemIds\":[\"q1\",\"q1\",\"q2\",\"q3\",\"q4\"],\"isComplete\":\"否\"}",
    {
      question: "那年您多大？",
      isFollowUp: true,
      coveredItemIds: ["q1", "q2", "q3"],
      isComplete: false,
    },
  ],
  ["缺 question", "{\"isFollowUp\":false,\"coveredItemIds\":[],\"isComplete\":false}", null],
  ["question 空白", "{\"question\":\"   \",\"isFollowUp\":false}", null],
  ["截断 JSON", "{\"question\":\"您后来为什么选择留下？\",\"isFollowUp\"", null],
  ["无花括号", "抱歉，我无法回答。", null],
  ["数组而非对象", "[1,2,3]", null],
  ["非字符串：null", null, null],
  ["非字符串：对象", { question: "x" }, null],
  ["非字符串：数字", 42, null],
  ["非字符串：空串", "", null],
];

for (const [name, raw, expected] of jsonCases) {
  check("5.JSON容错", name, parseInterviewQuestionOutput(raw), expected);
}

const filteredIds = parseInterviewQuestionOutput(
  "{\"question\":\"您还记得当时的同事吗？\",\"coveredItemIds\":[\"q1\",\"虚构条目\",\"q2\"],\"isComplete\":false}",
  { checklistIds: ["q1", "q2"] },
);

check("5.覆盖态过滤", "提纲外 id 被过滤", filteredIds?.coveredItemIds, ["q1", "q2"]);
check(
  "5.覆盖态过滤",
  "全部越权时为空数组",
  parseInterviewQuestionOutput("{\"question\":\"x\",\"coveredItemIds\":[\"nope\"]}", {
    checklistIds: ["q1"],
  })?.coveredItemIds,
  [],
);// ---- 6. 追问上限硬强制 -------------------------------------------------
const followUpRaw =
  "{\"question\":\"您能再具体说说那次抢修吗？\",\"isFollowUp\":true,\"coveredItemIds\":[\"q1\"],\"isComplete\":false}";

check("6.追问上限", "followUpCount=0 保留追问", parseInterviewQuestionOutput(followUpRaw, { followUpCount: 0 })?.isFollowUp, true);
check("6.追问上限", "followUpCount=1 保留追问", parseInterviewQuestionOutput(followUpRaw, { followUpCount: 1 })?.isFollowUp, true);
check("6.追问上限", "followUpCount=2 强制推进", parseInterviewQuestionOutput(followUpRaw, { followUpCount: 2 })?.isFollowUp, false);
check("6.追问上限", "followUpCount=9 强制推进", parseInterviewQuestionOutput(followUpRaw, { followUpCount: 9 })?.isFollowUp, false);
check(
  "6.追问上限",
  "字符串 \"是\" 同样受强制",
  parseInterviewQuestionOutput("{\"question\":\"x\",\"isFollowUp\":\"是\",\"isComplete\":true}", { followUpCount: 2 })?.isFollowUp,
  false,
);
check(
  "6.追问上限",
  "isComplete 不受强制影响",
  parseInterviewQuestionOutput("{\"question\":\"x\",\"isFollowUp\":true,\"isComplete\":true}", { followUpCount: 5 })?.isComplete,
  true,
);
checkTrue(
  "6.追问上限",
  "question 文案不被改写",
  parseInterviewQuestionOutput(followUpRaw, { followUpCount: 5 })?.question === "您能再具体说说那次抢修吗？",
);

// ---- 7. 脱敏与写作口径 -------------------------------------------------
check("7.脱敏口径", "OUTPUT_GRADE 固定学术级", OUTPUT_GRADE, "学术级");
check("7.脱敏口径", "Prompt B 两处输出等级均已渲染", (promptB.match(/学术级/g) ?? []).length, 2);
checkTrue("7.脱敏口径", "Prompt B 含「严禁自行脱敏」", promptB.includes("严禁自行脱敏"));
checkTrue("7.脱敏口径", "Prompt B 含「只标记、不替换、不删除」", promptB.includes("只标记、不替换、不删除"));
checkTrue("7.脱敏口径", "Prompt B 不含脱敏占位符指引", !promptB.includes("[已脱敏") && !promptB.includes("***"));
checkTrue("7.脱敏口径", "Prompt A 不含脱敏占位符指引", !promptA.includes("[已脱敏") && !promptA.includes("***"));
checkTrue(
  "7.脱敏口径",
  "Prompt B 要求 aiDraft 按章组织",
  promptB.includes("aiDraft 必须按本项目写作模板的章节结构组织"),
);
checkTrue(
  "7.脱敏口径",
  "Prompt B 要求 structuredSections 对齐章节",
  promptB.includes("structuredSections 必须与上述章节一一对应"),
);

const arkSource = readFileSync(
  new URL("../../src/lib/providers/llm/ark-llm-provider.ts", import.meta.url),
  "utf8",
);
const processSource = readFileSync(
  new URL("../../src/lib/server/process-project.ts", import.meta.url),
  "utf8",
);

checkTrue("7.脱敏口径", "provider 既有口径未被顶替", arkSource.includes("严禁自行脱敏"));
checkTrue("7.脱敏口径", "provider 已接写作规则插槽", arkSource.includes("input.writingRules"));
checkTrue(
  "7.脱敏口径",
  "插槽位于 Transcript 之前",
  arkSource.indexOf("input.writingRules") < arkSource.indexOf("\"Transcript:\"") && arkSource.indexOf("input.writingRules") > 0,
);
checkTrue(
  "7.脱敏口径",
  "整理链路已注入写作规则",
  processSource.includes("buildWritingRulesForProject(project)"),
);

// ---- 2b. 通用模板（REQ-31 新增 20 条）-----------------------------------
const GENERAL_KEY = "general" as const;
const generalTemplate: WritingTemplate =
  OUTLINE_WRITING_TEMPLATES[GENERAL_KEY as WritingTemplateKey];

check("2b.通用模板", "模板总数", Object.keys(OUTLINE_WRITING_TEMPLATES).length, 6);
checkTrue("2b.通用模板", "general 键存在", Boolean(generalTemplate));
check("2b.通用模板", "general.key 自洽", generalTemplate.key, GENERAL_KEY);
check("2b.通用模板", "general.name", generalTemplate.name, "通用访谈类");
check("2b.通用模板", "默认骨架章数", generalTemplate.chapters.length, 3);
checkTrue("2b.通用模板", "不强制五章", generalTemplate.chapters.length !== 5);
checkTrue(
  "2b.通用模板",
  "章标题无重复",
  new Set(generalTemplate.chapters).size === generalTemplate.chapters.length,
);
check(
  "2b.通用模板",
  "章序号顺序",
  generalTemplate.chapters.map((chapter) => chapter.slice(0, 2)),
  ["一、", "二、", "三、"],
);

check(
  "2b.显式键",
  "覆盖枚举映射",
  resolveWritingTemplate({ scenario: "family_memory", templateKey: GENERAL_KEY }).name,
  "通用访谈类",
);
check(
  "2b.显式键",
  "覆盖关键词兜底",
  resolveWritingTemplate({
    scenario: "custom",
    projectName: "某公司发展史采集",
    templateKey: GENERAL_KEY,
  }).name,
  "通用访谈类",
);
check(
  "2b.显式键",
  "既有键同样可用",
  resolveWritingTemplate({ scenario: "custom", projectName: "x", templateKey: "tibet_aid" }).name,
  "援藏故事类",
);
check(
  "2b.显式键",
  "非法键回落既有链路",
  resolveWritingTemplate({ scenario: "urban_memory", templateKey: "nope" as never }).name,
  "地方史志类",
);

const generalRules = buildWritingRules({ scenario: "custom", templateKey: GENERAL_KEY });

check("2b.通用模板", "模板名注入", generalRules.includes("本项目适用模板：通用访谈类。"), true);
checkTrue(
  "2b.通用模板",
  "3 条章标题全部注入",
  generalTemplate.chapters.every((chapter) => generalRules.includes(chapter)),
);
checkTrue("2b.通用模板", "Prompt B ≤ 2400 字符", generalRules.length <= 2400, `${generalRules.length} 字符`);
checkTrue(
  "2b.通用模板",
  "Prompt B 无 {{}} 残留",
  !generalRules.includes("{{") && !generalRules.includes("}}"),
);
checkTrue(
  "2b.通用模板",
  "章节插槽保留（规则正文未改）",
  WRITING_RULES_TEMPLATE.includes("\n{{TEMPLATE_CHAPTERS}}\n"),
);

check(
  "2b.守门",
  "场景映射未接入 general",
  (Object.values(SCENARIO_WRITING_TEMPLATE) as string[]).includes(GENERAL_KEY),
  false,
);
check(
  "2b.守门",
  "关键词兜底未接入 general",
  CUSTOM_TEMPLATE_KEYWORDS.some((entry) => (entry.key as string) === GENERAL_KEY),
  false,
);

const mockSource = readFileSync(
  new URL("../../src/lib/providers/llm/mock-llm-provider.ts", import.meta.url),
  "utf8",
);

// REQ-39：mock 按裁决接入显式模板键，守门语义翻转为「已接」。
checkTrue("2b.守门", "REQ-39 起 mock 接显式键（源码级）", mockSource.includes("templateKey"));

// ---- 2c. 项目级模板键（REQ-32 新增）-------------------------------------
const chapterLines = (text: string) =>
  text.split("\n").filter((line) => /^[一二三四五六七八九十]+、/.test(line)).length;

const baseProject = {
  projectName: "某市城市记忆采集",
  customScenarioLabel: "",
  collectionScenario: "urban_memory" as const,
  researchFocus: "",
};

const keyedRules = buildWritingRulesForProject({
  ...baseProject,
  writingTemplateKey: GENERAL_KEY,
});
checkTrue("2c.项目级", "透传接通（模板名）", keyedRules.includes("本项目适用模板：通用访谈类。"));
check("2c.项目级", "章数 = 3", chapterLines(keyedRules), 3);

const plainRules = buildWritingRulesForProject(baseProject);
check("2c.项目级", "无键 = 5 章", chapterLines(plainRules), 5);
check(
  "2c.项目级",
  "无键 = 既有链路（逐字等价）",
  plainRules,
  buildWritingRules({ scenario: "urban_memory" }),
);
check(
  "2c.项目级",
  "非法键回落（与无键逐字相同）",
  buildWritingRulesForProject({ ...baseProject, writingTemplateKey: "nope" as never }),
  plainRules,
);
checkTrue(
  "2c.项目级",
  "显式键压过关键词兜底",
  buildWritingRulesForProject({
    projectName: "某公司发展史采集",
    customScenarioLabel: "",
    collectionScenario: "custom",
    researchFocus: "",
    writingTemplateKey: GENERAL_KEY,
  }).includes("本项目适用模板：通用访谈类。"),
);

checkTrue("2c.守门", "守卫识别 general", isWritingTemplateKey("general"));
checkTrue(
  "2c.守门",
  "守卫拒绝非法 / 空 / null",
  !isWritingTemplateKey("nope") && !isWritingTemplateKey("") && !isWritingTemplateKey(null),
);

const storeSource = readFileSync(
  new URL("../../src/lib/server/project-store.ts", import.meta.url),
  "utf8",
);
checkTrue(
  "2c.守门",
  "归一化未补默认模板",
  !/writingTemplateKey\s*\|\|/.test(storeSource),
);

console.log(`\nREQ-14 prompt 验收：${passed}/${passed + failed} 通过${failed ? `，${failed} 条失败` : ""}`);

process.exit(failed ? 1 : 0);
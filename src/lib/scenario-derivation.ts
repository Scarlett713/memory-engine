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

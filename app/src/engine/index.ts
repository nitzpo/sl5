export {
  getAiCapability,
  AI_AFTER_TOP_RATES,
  DEFAULT_AI_AFTER_2030,
  aiAfterTopRateOf,
  isAiAfter2030,
} from "./ai-curve";
export {
  blockEffectiveness,
  categoryScore,
  overallSlScore,
  computeCategoryScores,
  counterRelevance,
  getStateEffectiveness,
  aiDegradation,
  enablementFactor,
  SUPPORTING_WEIGHT,
} from "./scoring";
export type { RelevanceWeights } from "./scoring";
export { counterRetention } from "./breach";
export {
  SCORE_TO_P,
  STRONG_MULTIPLIER,
  LADDER,
  DETECTION_BLOCKS,
  DETECTION_AI_EROSION,
  GOVERNMENT_RELIEF,
  DESIGN_TIER_RELIEF,
  DEFENDER_AI_SHARE,
  ABOVE_TOP_SPEED_SHARE,
  acBand,
  aiAfterTopRateFor,
  erosionInputTier,
  erosionTier,
  baseFeasibility,
  campaignSuccess,
  effectiveTier,
  engineConstants,
  stackCounters,
} from "./vector-model";
export type { EngineConstants, ModelOptions } from "./vector-model";
export {
  applyLinkOverrides,
  applyStructuralP,
  applyVectorAiShift,
  gapLinkOverrides,
  GAP_HOSTS,
  GAP_METER,
  OPERATOR_MANIPULATION_GAP,
} from "./overrides";
export type { EngineOverrides, LinkOverride, LinkStrength, GapId, GapState, StructuralVectorId } from "./overrides";
export {
  SL_BAR_PRESETS,
  DEFAULT_SL_BAR,
  DEFAULT_AI_PROPENSITY,
  DEFAULT_SL_PROGRESS,
  heldMargin,
  isSlProgress,
  bandWord,
  icd203Word,
  progressToward,
  securityLevel,
} from "./threat-sl";
export type { BandWord, Icd203Word, SlProgress } from "./threat-sl";
export { applyBudgetConstraint, blockCostBasis } from "./budget";
export { BUDGET_RANGE, DEFAULT_BUDGET_MILLIONS, DEFAULT_SLIDERS, budgetMaxMillions } from "./defaults";
export { applyDependencyConstraint } from "./dependencies";
export {
  scorePosture,
  scoreTiers,
  effectivePosture,
  orderAfterActivating,
  threatRelevance,
  targetSl,
} from "./posture";
export type { PostureInput, PostureScore, TierResult, ApproachResult, SlResult, BlockRelevance, TiersScore } from "./posture";
export { LEGACY_BLOCK_IDS, migrateBlockStates, migrateBlockOrder } from "./catalogue";
export {
  distillationProgress,
  distillationDefenseReduction,
  monthlyExtractionRate,
  isModelCompromised,
} from "./distillation";
export { blockStateAtYear, nextBlockState, stateIndex } from "./maturation";
export type * from "./types";

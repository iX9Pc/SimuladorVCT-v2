/**
 * Centralized Balance Configuration, Feature Flags, Seeded Determinism,
 * and Stable Player ID Helpers for InstaVal v2, Legend Social Systems,
 * and Manager Locker Room / Rivalries (Plan v2 — Phase 0).
 *
 * Every numeric cap, diminishing return, decay threshold, and storage limit
 * lives in this single file so Phase 4 calibration can tune it cleanly.
 */

export const FEATURE_FLAGS = {
  instavalV2: true,
  socialGraph: true,
  dayOff: true,
  playoffTalk: true,
  managerTalks: true,
  h2hPreview: true
} as const;

export const BALANCE_CONFIG = {
  storage: {
    maxInstaValPosts: 80,
    maxReplyThreads: 60,
    maxSocialEvents: 100,
    maxProRivalries: 8,
    maxRecentRepliesPerAuthor: 6,
    maxRivalryHistoryEntries: 5,
    maxManualCaptionLength: 220
  },
  instaVal: {
    maxPostsGeneratedPerWeek: 4,
    maxRewardedManualPostsPerWeek: 1,
    maxRewardedRepliesPerWeek: 2,
    maxRewardedLikesPerWeek: 3,
    antiRepeatTemplateWindow: 12,
    likeHypeDelta: 1,
    manualPostHypeDelta: 3,
    manualPostRepDelta: 1,
    manualPostMoraleDelta: 1,
    samePersonDiminishAfter: 2, // 3rd+ interaction with same actor -> x0.5
    samePersonDiminishMult: 0.5,
    sameToneDiminishAfter: 2, // 3rd consecutive same tone -> x0.5
    sameToneDiminishMult: 0.5
  },
  socialBudget: {
    /** Global weekly social cap across InstaVal + Day Off + Playoff Talk */
    maxWeeklyMoraleDelta: 10,
    minWeeklyMoraleDelta: -10,
    maxWeeklyHypeDelta: 10,
    minWeeklyHypeDelta: -10,
    maxWeeklyAffinityPerTeammate: 6,
    minWeeklyAffinityPerTeammate: -6,
    maxWeeklyRivalryPerPro: 8,
    minWeeklyRivalryPerPro: -8
  },
  socialGraph: {
    defaultTeammateAffinity: 56,
    convertedRivalInitialAffinity: 44,
    decayIdleWeeks: 4,
    affinityDecayStep: 2, // pulls toward 50
    affinityNeutralTarget: 50,
    rivalryDecayStep: 3, // pulls toward 0
    synergyThresholdHigh: 75,
    synergyThresholdElite: 88,
    rivalDuelHypeBonus: 4,
    rivalDuelConfBonus: 2
  },
  dayOff: {
    teamDinnerAffinity: 7, // capped <= 8/week
    teamDinnerMorale: 5,
    teamDinnerFatigue: -6,
    rivalDuoIntensity: 6,
    rivalDuoHype: 3,
    rivalDuoFatigue: -3,
    personalRestFatigue: -16,
    personalRestMorale: 4,
    coachCoffeeTrust: 5,
    coachCoffeeMorale: 2,
    coachCoffeeFatigue: -4,
    freeAgentProTrainHype: 3,
    freeAgentProTrainFatigue: -4,
    freeAgentAgentCallRep: 3,
    freeAgentAgentCallMorale: 3
  },
  playoffTalk: {
    maxMatchMod: 0.035, // +3.5% bounded series modifier
    minMatchMod: -0.015, // -1.5% mild backfire if poorly matched
    leaderThresholdIgl: 74,
    fireThresholdConf: 76,
    tacticalThresholdUtil: 72,
    humorChemThreshold: 60
  },
  managerTalks: {
    maxTalksPerWeek: 2,
    playerCooldownWeeks: 3,
    promiseWindowWeeks: 3,
    promiseFulfillMorale: 6,
    promiseFulfillChem: 4,
    /** Breach penalty is strictly larger than the original talk benefit */
    promiseBreachMorale: -14,
    promiseBreachChem: -9,
    promiseBreachUnhappyDelta: 2
  },
  managerRivalries: {
    clasicoHeatThreshold: 60,
    nemesisHeatThreshold: 82,
    rivalryHeatThreshold: 35,
    respectWinMorale: 2,
    respectLossMorale: -1,
    respectBoardDelta: 1,
    /** Calentar el Clásico is a real bet: higher upside on win, heavier downside on loss */
    hypeWinMorale: 6,
    hypeWinBoard: 4,
    hypeWinPrepBonus: 0.012,
    hypeLossMorale: -7,
    hypeLossBoard: -5
  }
} as const;

/**
 * Deterministic 32-bit FNV-1a hash used for seeded templates, replies,
 * and anti-save-scumming variation.
 */
export function fnv1aHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Stable deterministic player ID derived from canonical player name so
 * bonds, rivalries, promises, and cooldowns survive renames/transfers cleanly.
 */
export function makeStablePlayerId(name: string): string {
  const clean = name
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return `pl_${clean || "unknown"}`;
}

export function clampNumber(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function parseWeekKeyOrdinal(weekKey: string): number {
  const m = /^(\d+)-(\d+)$/.exec(weekKey);
  if (!m) return 0;
  return Number(m[1]) * 100 + Number(m[2]);
}

export function makeAbsoluteWeek(season: number, week: number): number {
  return season * 40 + week;
}

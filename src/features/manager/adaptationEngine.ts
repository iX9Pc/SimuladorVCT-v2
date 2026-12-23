import { fnv1aHash } from "../../core/balanceConfig.ts";
import { getStablePlayerId } from "../../core/realPlayers.ts";
import type { ManagerClub, ManagerPlayer, TrainingModeId } from "./types.ts";

export type AdaptationSpeed = "prodigy" | "normal" | "slow" | "project";
export type AdaptationOrigin =
  | "academy"
  | "rookie_draft"
  | "scouted_t2"
  | "transfer_import"
  | "free_agent"
  | "transfer_same_reg";

export interface AdaptationSpeedMeta {
  id: AdaptationSpeed;
  prob: number;
  timeMult: number;
  label: string;
  shortLabel: string;
  tone: "ok" | "neutral" | "warn" | "bad";
}

export interface AdaptationOriginMeta {
  id: AdaptationOrigin;
  initPct: number;
  baseWeeks: number;
  indivWeight: number;
  shockWeight: number;
  label: string;
}

/**
 * Centralized calibration parameters for Individual Adaptation & Continuous Experience Shock.
 * Every constant can be tuned in one place and validated via scripts/test_adaptation_and_real_legend.ts.
 */
export const ADAPTATION_CONFIG = {
  speeds: {
    prodigy: {
      id: "prodigy",
      prob: 0.15,
      timeMult: 0.6,
      label: "Adaptación Rápida",
      shortLabel: "Rápida",
      tone: "ok"
    },
    normal: {
      id: "normal",
      prob: 0.45,
      timeMult: 1.0,
      label: "Adaptación Estándar",
      shortLabel: "Estándar",
      tone: "neutral"
    },
    slow: {
      id: "slow",
      prob: 0.28,
      timeMult: 1.45,
      label: "Adaptación Lenta",
      shortLabel: "Lenta",
      tone: "warn"
    },
    project: {
      id: "project",
      prob: 0.12,
      timeMult: 1.95,
      label: "Proyecto Largo",
      shortLabel: "Proyecto",
      tone: "bad"
    }
  } as Record<AdaptationSpeed, AdaptationSpeedMeta>,

  origins: {
    academy: {
      id: "academy",
      initPct: 15,
      baseWeeks: 9.2,
      indivWeight: 0.045,
      shockWeight: 1.0,
      label: "Academia"
    },
    rookie_draft: {
      id: "rookie_draft",
      initPct: 15,
      baseWeeks: 9.2,
      indivWeight: 0.045,
      shockWeight: 1.0,
      label: "Rookie Draft"
    },
    scouted_t2: {
      id: "scouted_t2",
      initPct: 18,
      baseWeeks: 8.4,
      indivWeight: 0.045,
      shockWeight: 1.0,
      label: "Red de Ojeo T2"
    },
    transfer_import: {
      id: "transfer_import",
      initPct: 38,
      baseWeeks: 6.5,
      indivWeight: 0.036,
      shockWeight: 0.5,
      label: "Traspaso Importado"
    },
    free_agent: {
      id: "free_agent",
      initPct: 48,
      baseWeeks: 5.2,
      indivWeight: 0.034,
      shockWeight: 0.5,
      label: "Agente Libre VCT"
    },
    transfer_same_reg: {
      id: "transfer_same_reg",
      initPct: 58,
      baseWeeks: 4.2,
      indivWeight: 0.032,
      shockWeight: 0.5,
      label: "Traspaso Regional"
    }
  } as Record<AdaptationOrigin, AdaptationOriginMeta>,

  roleFactors: {
    starterMatch: 1.0,
    starterBye: 0.75,
    offseason: 0.5,
    bench: 0.38,
    injured: 0.15
  },

  benchCap: {
    maxPctWithoutMaps: 75,
    minOfficialMapsToFinish: 4
  },

  context: {
    mentorshipMinAdaptedVeterans: 3,
    mentorshipVeteranMinPct: 85,
    mentorshipLeaderMinIgl: 82,
    mentorshipLeaderMinAge: 24,
    mentorshipBonus: 0.35,
    commsBonus: 0.35,
    coachDevCenter: 80,
    coachDevSlope: 0.01,
    coachDevMin: -0.1,
    coachDevMax: 0.2,
    moraleHighThreshold: 80,
    moraleHighBonus: 0.1,
    moraleLowThreshold: 55,
    moraleLowPenalty: -0.2,
    groupBrakePerDeficit: 0.13,
    minFactor: 0.6,
    maxFactor: 1.5
  },

  shock: {
    collectiveSlope: 0.026,
    deficitFreeThreshold: 1.35
  },

  progression: {
    adaptGrowthBase: 0.55,
    adaptGrowthSpan: 0.45,
    academyMatchMult: 1.75
  },

  reveal: {
    officialMatches: 3,
    weeksInClub: 4
  },

  scoutingCosts: {
    academyReport: 5000,
    scoutDeep: 6000,
    draftCombine: 3000,
    marketLockerRoom: 5000
  },

  playerModFloor: -0.145,
  playerModCeil: 0.065
};

function clampVal(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function rollDeterministicAdaptationSpeed(seedKey: string): AdaptationSpeed {
  const u = (fnv1aHash(seedKey) % 10000) / 10000;
  const s = ADAPTATION_CONFIG.speeds;
  if (u < s.prodigy.prob) return "prodigy";
  if (u < s.prodigy.prob + s.normal.prob) return "normal";
  if (u < s.prodigy.prob + s.normal.prob + s.slow.prob) return "slow";
  return "project";
}

/**
 * Ensures a player has a fixed adaptationSpeed without ever re-rolling it on signing.
 */
export function ensurePlayerAdaptationSpeed(
  p: ManagerPlayer,
  seedSalt = "vct-2027"
): AdaptationSpeed {
  if (
    p.adaptationSpeed === "prodigy" ||
    p.adaptationSpeed === "normal" ||
    p.adaptationSpeed === "slow" ||
    p.adaptationSpeed === "project"
  ) {
    return p.adaptationSpeed;
  }
  const pid = getStablePlayerId(p, false);
  const speed = rollDeterministicAdaptationSpeed(`${seedSalt}|adapt|${pid}|${p.n}`);
  p.adaptationSpeed = speed;
  return speed;
}

export function getPlayerAdaptationPct(p: Pick<ManagerPlayer, "adaptationPct">): number {
  if (typeof p.adaptationPct === "number" && Number.isFinite(p.adaptationPct)) {
    return clampVal(p.adaptationPct, 0, 100);
  }
  return 100;
}

export function getPlayerAdaptationOrigin(
  p: Pick<ManagerPlayer, "adaptationOrigin" | "isAcademy">
): AdaptationOrigin {
  if (p.adaptationOrigin && ADAPTATION_CONFIG.origins[p.adaptationOrigin]) {
    return p.adaptationOrigin;
  }
  return p.isAcademy ? "academy" : "transfer_same_reg";
}

/**
 * Initializes adaptation when a player joins a club (user or AI).
 * Preserves prior clubAdaptationHistory so releasing & re-signing never resets or inflates adaptation.
 */
export function initializePlayerAdaptationForClub(
  p: ManagerPlayer,
  clubName: string,
  origin: AdaptationOrigin,
  saveId = "default"
): void {
  ensurePlayerAdaptationSpeed(p, saveId);
  const originCfg = ADAPTATION_CONFIG.origins[origin] || ADAPTATION_CONFIG.origins.academy;
  if (!p.clubAdaptationHistory || typeof p.clubAdaptationHistory !== "object") {
    p.clubAdaptationHistory = {};
  }
  const prevPct = p.clubAdaptationHistory[clubName];
  if (typeof prevPct === "number" && Number.isFinite(prevPct)) {
    // Returning to a former club restores stored familiarity without giving free progress
    p.adaptationPct = clampVal(Math.round(prevPct), originCfg.initPct, 100);
  } else {
    p.adaptationPct = originCfg.initPct;
    p.adaptationMapsInClub = 0;
    p.adaptationMatchesInClub = 0;
    p.adaptationWeeksInClub = 0;
  }
  p.adaptationOrigin = origin;
  p.clubAdaptationHistory[clubName] = p.adaptationPct;
  if (typeof p.adaptationRevealed !== "boolean") {
    p.adaptationRevealed = false;
  }
}

export function markPlayerFullyAdapted(
  p: ManagerPlayer,
  clubName?: string,
  saveId = "default"
): void {
  ensurePlayerAdaptationSpeed(p, saveId);
  p.adaptationPct = 100;
  if (typeof p.adaptationRevealed !== "boolean") {
    p.adaptationRevealed = false;
  }
  p.adaptationMapsInClub = Math.max(
    ADAPTATION_CONFIG.benchCap.minOfficialMapsToFinish,
    p.adaptationMapsInClub || 0
  );
  if (clubName) {
    if (!p.clubAdaptationHistory) p.clubAdaptationHistory = {};
    p.clubAdaptationHistory[clubName] = 100;
  }
}

export interface LineupAdaptationEvaluation {
  experienceDeficit: number; // D
  collectivePenalty: number; // <= 0
  hasMentorship: boolean;
  adaptingCount: number;
  indivPenalties: Record<string, number>;
  stateLabel: "Consolidado" | "Arropado" | "En transición" | "Choque de Experiencia";
  tone: "ok" | "info" | "warn" | "bad";
  summary: string;
}

export function getPlayerIndividualAdaptationPenalty(p: ManagerPlayer): number {
  const pct = getPlayerAdaptationPct(p);
  if (pct >= 100) return 0;
  const origin = getPlayerAdaptationOrigin(p);
  const weight = ADAPTATION_CONFIG.origins[origin].indivWeight;
  return -((1 - pct / 100) * weight);
}

/**
 * Evaluates a 5-player starting lineup for continuous experience deficit D,
 * mentorship eligibility, individual penalties, and collective rookie shock.
 * Applied identically to BOTH user and AI clubs.
 */
export function evaluateLineupAdaptation(
  starters: ManagerPlayer[]
): LineupAdaptationEvaluation {
  const active = starters.slice(0, 5);
  let D = 0;
  let adaptedVeterans = 0;
  let hasLeaderVeteran = false;
  let adaptingCount = 0;
  const indivPenalties: Record<string, number> = {};

  for (const p of active) {
    const pct = getPlayerAdaptationPct(p);
    const origin = getPlayerAdaptationOrigin(p);
    const oCfg = ADAPTATION_CONFIG.origins[origin];
    const remaining = Math.max(0, 1 - pct / 100);

    if (pct < 100) {
      adaptingCount++;
      D += remaining * oCfg.shockWeight;
      indivPenalties[p.n] = -(remaining * oCfg.indivWeight);
    } else {
      indivPenalties[p.n] = 0;
    }

    if (pct >= ADAPTATION_CONFIG.context.mentorshipVeteranMinPct) {
      adaptedVeterans++;
      if (
        p.igl >= ADAPTATION_CONFIG.context.mentorshipLeaderMinIgl ||
        (p.age || 21) >= ADAPTATION_CONFIG.context.mentorshipLeaderMinAge
      ) {
        hasLeaderVeteran = true;
      }
    }
  }

  const hasMentorship =
    adaptedVeterans >= ADAPTATION_CONFIG.context.mentorshipMinAdaptedVeterans &&
    hasLeaderVeteran &&
    adaptingCount > 0;

  const excessD = Math.max(0, D - ADAPTATION_CONFIG.shock.deficitFreeThreshold);
  const collectivePenalty = Number(
    (-ADAPTATION_CONFIG.shock.collectiveSlope * excessD).toFixed(4)
  );

  let stateLabel: LineupAdaptationEvaluation["stateLabel"] = "Consolidado";
  let tone: LineupAdaptationEvaluation["tone"] = "ok";
  let summary = "Quinteto rodado y sin déficit de adaptación.";

  if (D > 2.0) {
    stateLabel = "Choque de Experiencia";
    tone = "bad";
    summary = `Déficit alto (D=${D.toFixed(2)}): penalización colectiva ${(collectivePenalty * 100).toFixed(1)}% y adaptación frenada.`;
  } else if (D > 1.0) {
    stateLabel = "En transición";
    tone = "warn";
    summary = `Quinteto en ajuste (D=${D.toFixed(2)}): penalización colectiva ${(collectivePenalty * 100).toFixed(1)}%.`;
  } else if (adaptingCount > 0) {
    stateLabel = "Arropado";
    tone = "info";
    summary = hasMentorship
      ? `Sin choque colectivo · Mentoría activa (+30% ritmo de adaptación).`
      : `Sin choque colectivo (D=${D.toFixed(2)}).`;
  }

  return {
    experienceDeficit: Number(D.toFixed(3)),
    collectivePenalty,
    hasMentorship,
    adaptingCount,
    indivPenalties,
    stateLabel,
    tone,
    summary
  };
}

export interface WeeklyAdaptationTickOptions {
  club: ManagerClub;
  starters: ManagerPlayer[];
  lineupEval: LineupAdaptationEvaluation;
  training: TrainingModeId;
  hasOfficialMatchThisWeek: boolean;
  isOffseason: boolean;
  saveId?: string;
}

export interface WeeklyAdaptationTickResult {
  revealedNow: boolean;
  completedNow: boolean;
  hitBenchCap: boolean;
}

/**
 * Advances one week of adaptation for a single player in a club.
 * Enforces bench cap (75% without 4 official maps), mentorship, comms, coach dev,
 * morale, and collective group brake.
 */
export function advanceWeeklyPlayerAdaptation(
  p: ManagerPlayer,
  opts: WeeklyAdaptationTickOptions
): WeeklyAdaptationTickResult {
  const { club, lineupEval, training, hasOfficialMatchThisWeek, isOffseason, saveId } = opts;
  ensurePlayerAdaptationSpeed(p, saveId || "default");

  let revealedNow = false;
  let completedNow = false;
  let hitBenchCap = false;

  const prevPct = getPlayerAdaptationPct(p);
  p.adaptationWeeksInClub = (p.adaptationWeeksInClub || 0) + 1;

  // Organic reveal after 3 official matches OR 4 weeks in first team
  if (
    !p.adaptationRevealed &&
    ((p.adaptationMatchesInClub || 0) >= ADAPTATION_CONFIG.reveal.officialMatches ||
      (p.adaptationWeeksInClub || 0) >= ADAPTATION_CONFIG.reveal.weeksInClub)
  ) {
    p.adaptationRevealed = true;
    revealedNow = true;
  }

  if (prevPct >= 100) {
    if (!p.clubAdaptationHistory) p.clubAdaptationHistory = {};
    p.clubAdaptationHistory[club.name] = 100;
    return { revealedNow, completedNow: false, hitBenchCap: false };
  }

  const origin = getPlayerAdaptationOrigin(p);
  const oCfg = ADAPTATION_CONFIG.origins[origin];
  const sCfg = ADAPTATION_CONFIG.speeds[p.adaptationSpeed || "normal"];

  const baseWeeklyGain = (100 - oCfg.initPct) / (oCfg.baseWeeks * sCfg.timeMult);

  let roleFactor = ADAPTATION_CONFIG.roleFactors.starterMatch;
  if (p.injuredWeeks > 0) {
    roleFactor = ADAPTATION_CONFIG.roleFactors.injured;
  } else if (p.sub) {
    roleFactor = ADAPTATION_CONFIG.roleFactors.bench;
  } else if (isOffseason) {
    roleFactor = ADAPTATION_CONFIG.roleFactors.offseason;
  } else if (!hasOfficialMatchThisWeek) {
    roleFactor = ADAPTATION_CONFIG.roleFactors.starterBye;
  }

  const c = ADAPTATION_CONFIG.context;
  const mentorshipMod = !p.sub && lineupEval.hasMentorship ? c.mentorshipBonus : 0;
  const commsMod = training === "comms_team" ? c.commsBonus : 0;
  const coachMod = clampVal(
    ((club.coach?.dev ?? 80) - c.coachDevCenter) * c.coachDevSlope,
    c.coachDevMin,
    c.coachDevMax
  );
  const moraleMod =
    p.morale >= c.moraleHighThreshold
      ? c.moraleHighBonus
      : p.morale <= c.moraleLowThreshold
        ? c.moraleLowPenalty
        : 0;
  const groupBrake =
    !p.sub && lineupEval.experienceDeficit > 1.0
      ? -c.groupBrakePerDeficit * (lineupEval.experienceDeficit - 1.0)
      : 0;

  const contextFactor = clampVal(
    1 + mentorshipMod + commsMod + coachMod + moraleMod + groupBrake,
    c.minFactor,
    c.maxFactor
  );

  let nextPct = prevPct + baseWeeklyGain * roleFactor * contextFactor;

  // Anti-exploit bench cap: cannot exceed 75% without playing at least 4 official maps for the club
  const mapsPlayedForClub = p.adaptationMapsInClub || 0;
  if (
    mapsPlayedForClub < ADAPTATION_CONFIG.benchCap.minOfficialMapsToFinish &&
    nextPct > ADAPTATION_CONFIG.benchCap.maxPctWithoutMaps
  ) {
    nextPct = ADAPTATION_CONFIG.benchCap.maxPctWithoutMaps;
    hitBenchCap = true;
  }

  nextPct = clampVal(Number(nextPct.toFixed(1)), 0, 100);
  if (nextPct >= 99.6) {
    nextPct = 100;
  }
  p.adaptationPct = nextPct;

  if (!p.clubAdaptationHistory) p.clubAdaptationHistory = {};
  p.clubAdaptationHistory[club.name] = nextPct;

  if (prevPct < 100 && nextPct >= 100) {
    completedNow = true;
    p.adaptationRevealed = true;
  }

  return { revealedNow, completedNow, hitBenchCap };
}

export function recordPlayerOfficialMatchForAdaptation(
  p: ManagerPlayer,
  mapsPlayed: number
): boolean {
  p.adaptationMapsInClub = (p.adaptationMapsInClub || 0) + mapsPlayed;
  p.adaptationMatchesInClub = (p.adaptationMatchesInClub || 0) + 1;
  if (
    !p.adaptationRevealed &&
    p.adaptationMatchesInClub >= ADAPTATION_CONFIG.reveal.officialMatches
  ) {
    p.adaptationRevealed = true;
    return true;
  }
  return false;
}

export function getAdaptationGrowthFactor(p: ManagerPlayer): number {
  const pct = getPlayerAdaptationPct(p);
  return (
    ADAPTATION_CONFIG.progression.adaptGrowthBase +
    ADAPTATION_CONFIG.progression.adaptGrowthSpan * (pct / 100)
  );
}

export function estimateRemainingAdaptationWeeks(
  p: ManagerPlayer,
  originOverride?: AdaptationOrigin
): number {
  const pct = getPlayerAdaptationPct(p);
  if (pct >= 100) return 0;
  const origin = originOverride || getPlayerAdaptationOrigin(p);
  const oCfg = ADAPTATION_CONFIG.origins[origin];
  const sCfg = ADAPTATION_CONFIG.speeds[p.adaptationSpeed || "normal"];
  const baseWeeklyGain = (100 - oCfg.initPct) / (oCfg.baseWeeks * sCfg.timeMult);
  return Math.max(1, Math.round((100 - pct) / Math.max(0.5, baseWeeklyGain)));
}

export function estimateFullOriginWeeks(
  speed: AdaptationSpeed,
  origin: AdaptationOrigin
): number {
  const oCfg = ADAPTATION_CONFIG.origins[origin];
  const sCfg = ADAPTATION_CONFIG.speeds[speed];
  return Math.max(2, Math.round(oCfg.baseWeeks * sCfg.timeMult));
}

export function formatAdaptationSpeedDisplay(
  p: ManagerPlayer,
  originOverride?: AdaptationOrigin
): {
  revealed: boolean;
  label: string;
  shortLabel: string;
  estWeeksText: string;
  tone: "ok" | "neutral" | "warn" | "bad";
} {
  if (!p.adaptationRevealed) {
    return {
      revealed: false,
      label: "Sin evaluar",
      shortLabel: "Sin evaluar",
      estWeeksText: "Ritmo oculto",
      tone: "neutral"
    };
  }
  const speed = p.adaptationSpeed || "normal";
  const meta = ADAPTATION_CONFIG.speeds[speed];
  const origin = originOverride || getPlayerAdaptationOrigin(p);
  const weeks =
    getPlayerAdaptationPct(p) < 100 && p.adaptationOrigin
      ? estimateRemainingAdaptationWeeks(p, origin)
      : estimateFullOriginWeeks(speed, origin);
  return {
    revealed: true,
    label: meta.label,
    shortLabel: meta.shortLabel,
    estWeeksText: weeks > 0 ? `~${weeks} sem.` : "100%",
    tone: meta.tone
  };
}

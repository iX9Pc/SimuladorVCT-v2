import type { LegendPlayerState } from "./types.ts";

/**
 * Deterministic hidden potential range system (POT ?) for Legend Mode.
 *
 * Rules (Plan v2):
 * - Width: w = max(2, 8 - seasonsPlayed - privateCoachLevel)
 * - Non-centered fixed fractional offset f in [0.15, 0.85] seeded from player identity
 * - min = potTrue - round(f * w), max = min + w (clamped to [ovr, 99] while always containing potTrue)
 * - Nested refinement: newMin = max(prevMin, calcMin), newMax = min(prevMax, calcMax)
 * - Reveal conditions: age >= 23 OR (seasonsPlayed >= 3 && privateCoachLevel >= 2) OR ovr >= potTrue - 2
 * - UI must NEVER read player.pot while potRevealed === false; always use formatLegendPotDisplay().
 */

export interface PotRangeEstimate {
  potEstMin: number;
  potEstMax: number;
  potRevealed: boolean;
  potScoutTag: string;
  potOffsetSeed: number;
}

const POT_MIN_BOUND = 60;
const POT_MAX_BOUND = 99;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function hashStringToUnitFloat(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const normalized = (h >>> 0) / 4294967295;
  // Fixed fractional offset strictly in [0.15, 0.85] so midpoint != potTrue
  return 0.15 + normalized * 0.7;
}

export function computePotScoutTag(estMax: number, revealed: boolean, potTrue: number): string {
  const ref = revealed ? potTrue : estMax;
  if (revealed) {
    if (ref >= 94) return "Techo Generacional";
    if (ref >= 90) return "Estrella Tier 1";
    if (ref >= 86) return "Titular Sólido";
    return "Techo Confirmado";
  }
  if (ref >= 94) return "Proyección Generacional";
  if (ref >= 90) return "Techo Tier 1";
  if (ref >= 85) return "Proyección Sólida";
  return "En Evaluación";
}

export function shouldRevealLegendPot(params: {
  age: number;
  seasonsPlayed: number;
  privateCoachLevel: number;
  ovr: number;
  potTrue: number;
}): boolean {
  const { age, seasonsPlayed, privateCoachLevel, ovr, potTrue } = params;
  if (age >= 23) return true;
  if (seasonsPlayed >= 3 && privateCoachLevel >= 2) return true;
  if (ovr >= potTrue - 2) return true;
  return false;
}

export function computeInitialPotRange(params: {
  potTrue: number;
  ovr: number;
  age: number;
  seasonsPlayed: number;
  privateCoachLevel: number;
  seedKey: string;
  existingSeed?: number;
  forceReveal?: boolean;
}): PotRangeEstimate {
  const potTrue = clamp(Math.round(params.potTrue), POT_MIN_BOUND, POT_MAX_BOUND);
  const ovr = clamp(Math.round(params.ovr), 40, POT_MAX_BOUND);
  const offset =
    typeof params.existingSeed === "number" &&
    Number.isFinite(params.existingSeed) &&
    params.existingSeed >= 0.15 &&
    params.existingSeed <= 0.85
      ? params.existingSeed
      : hashStringToUnitFloat(params.seedKey);

  const revealed =
    Boolean(params.forceReveal) ||
    shouldRevealLegendPot({
      age: params.age,
      seasonsPlayed: params.seasonsPlayed,
      privateCoachLevel: params.privateCoachLevel,
      ovr,
      potTrue
    });

  if (revealed) {
    return {
      potEstMin: potTrue,
      potEstMax: potTrue,
      potRevealed: true,
      potScoutTag: computePotScoutTag(potTrue, true, potTrue),
      potOffsetSeed: offset
    };
  }

  const width = Math.max(2, 8 - Math.max(0, params.seasonsPlayed) - Math.max(0, params.privateCoachLevel));
  let estMin = potTrue - Math.round(offset * width);
  let estMax = estMin + width;

  if (estMax > POT_MAX_BOUND) {
    estMax = POT_MAX_BOUND;
    estMin = Math.min(potTrue, Math.max(POT_MIN_BOUND, estMax - width));
  }
  const floorMin = Math.min(potTrue, Math.max(POT_MIN_BOUND, ovr));
  if (estMin < floorMin) {
    estMin = floorMin;
    estMax = Math.min(POT_MAX_BOUND, Math.max(potTrue, estMin + width));
  }
  // Guarantee potTrue is strictly inside [estMin, estMax]
  estMin = Math.min(estMin, potTrue);
  estMax = Math.max(estMax, potTrue);

  return {
    potEstMin: estMin,
    potEstMax: estMax,
    potRevealed: false,
    potScoutTag: computePotScoutTag(estMax, false, potTrue),
    potOffsetSeed: offset
  };
}

/**
 * Refines an existing POT range without EVER widening it and always preserving potTrue inside [min, max].
 */
export function refineLegendPotRange(params: {
  player: Pick<
    LegendPlayerState,
    "username" | "countryCode" | "age" | "pot" | "potEstMin" | "potEstMax" | "potRevealed" | "potOffsetSeed"
  >;
  ovr: number;
  seasonsPlayed: number;
  privateCoachLevel: number;
}): PotRangeEstimate {
  const { player, ovr, seasonsPlayed, privateCoachLevel } = params;
  const potTrue = clamp(Math.round(player.pot), POT_MIN_BOUND, POT_MAX_BOUND);
  const seedKey = `${player.username}|${player.countryCode}|${potTrue}`;
  const fresh = computeInitialPotRange({
    potTrue,
    ovr,
    age: player.age,
    seasonsPlayed,
    privateCoachLevel,
    seedKey,
    existingSeed: player.potOffsetSeed,
    forceReveal: Boolean(player.potRevealed)
  });

  if (fresh.potRevealed) {
    return fresh;
  }

  const prevMin =
    typeof player.potEstMin === "number" && Number.isFinite(player.potEstMin)
      ? Math.min(Math.round(player.potEstMin), potTrue)
      : fresh.potEstMin;
  const prevMax =
    typeof player.potEstMax === "number" && Number.isFinite(player.potEstMax)
      ? Math.max(Math.round(player.potEstMax), potTrue)
      : fresh.potEstMax;

  // Strict nested intersection: range never widens and always contains potTrue
  let nextMin = Math.max(prevMin, fresh.potEstMin);
  let nextMax = Math.min(prevMax, fresh.potEstMax);

  if (nextMin > potTrue) nextMin = potTrue;
  if (nextMax < potTrue) nextMax = potTrue;
  if (nextMin > nextMax) {
    nextMin = potTrue;
    nextMax = potTrue;
  }

  // If intersection collapsed to exact single value, reveal it
  if (nextMin === nextMax) {
    return {
      potEstMin: potTrue,
      potEstMax: potTrue,
      potRevealed: true,
      potScoutTag: computePotScoutTag(potTrue, true, potTrue),
      potOffsetSeed: fresh.potOffsetSeed
    };
  }

  return {
    potEstMin: nextMin,
    potEstMax: nextMax,
    potRevealed: false,
    potScoutTag: computePotScoutTag(nextMax, false, potTrue),
    potOffsetSeed: fresh.potOffsetSeed
  };
}

/**
 * Returns the maximum value any individual attribute can reach in Legend Mode.
 * - Real Pro careers ("real_pro") have NO fixed potential cap (can grow up to 99 based on performance).
 * - Custom rookie careers remain bounded by pot + 2 (capped at 99).
 */
export function getLegendStatCap(
  originMode: "custom" | "real_pro" | undefined,
  playerPot: number
): number {
  if (originMode === "real_pro") return POT_MAX_BOUND;
  return Math.min(POT_MAX_BOUND, Math.round(playerPot) + 2);
}

/**
 * Single safe formatter for UI components. Never reads player.pot when potRevealed === false.
 * When uncapped === true (real pro Legend careers), displays dynamic uncapped growth ("∞").
 */
export function formatLegendPotDisplay(
  player: Pick<LegendPlayerState, "pot" | "potEstMin" | "potEstMax" | "potRevealed">,
  fallbackOvr = 74,
  uncapped = false
): { text: string; revealed: boolean; estMin: number; estMax: number; uncapped?: boolean } {
  if (uncapped) {
    return {
      text: "∞",
      revealed: true,
      estMin: POT_MAX_BOUND,
      estMax: POT_MAX_BOUND,
      uncapped: true
    };
  }
  if (player.potRevealed) {
    const val = clamp(Math.round(player.pot), POT_MIN_BOUND, POT_MAX_BOUND);
    return { text: `${val}`, revealed: true, estMin: val, estMax: val };
  }
  const estMin =
    typeof player.potEstMin === "number" && Number.isFinite(player.potEstMin)
      ? clamp(Math.round(player.potEstMin), POT_MIN_BOUND, POT_MAX_BOUND)
      : clamp(fallbackOvr, POT_MIN_BOUND, POT_MAX_BOUND - 4);
  const estMax =
    typeof player.potEstMax === "number" && Number.isFinite(player.potEstMax)
      ? clamp(Math.round(player.potEstMax), estMin, POT_MAX_BOUND)
      : clamp(estMin + 6, estMin, POT_MAX_BOUND);
  return {
    text: `${estMin}–${estMax}?`,
    revealed: false,
    estMin,
    estMax
  };
}

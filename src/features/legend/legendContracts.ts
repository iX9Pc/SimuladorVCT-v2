import { OPEN_CIRCUIT_CLUBS, PARTNER_MIN_SALARY } from "./constants.ts";
import type {
  LegendCareerState,
  LegendClubTier,
  LegendContractOffer,
  LegendContractStatusLabel,
  LegendRenewalOffer
} from "./types.ts";

/**
 * Expiring contracts, Season Performance Rating (RT 0..100), and Free Agency rules (Plan v2).
 *
 * RT = 40% Rating normalizado + 30% Objetivos + 20% % Victorias + 10% Consistencia
 * Off-Season resolution when contractSeasonsLeft === 0:
 *   RT >= 65 -> Renewal with raise (+10%..+25%, 2 seasons)
 *   45..64   -> Renewal without raise (0%, 1 season)
 *   < 45     -> Non-renewal -> Free Agent (isFreeAgent = true)
 *
 * Critical Invariant: ensureFallbackOffer() guarantees >= 1 Open Circuit offer (1 season)
 * whenever the player is Free Agent so the career can never soft-lock.
 */

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function getClubTierSalary(tier: LegendClubTier, clubOvr: number): number {
  if (tier === "PARTNER") {
    return Math.round((PARTNER_MIN_SALARY + Math.max(0, clubOvr - 76) * 6500) / 1000) * 1000;
  }
  if (tier === "VISITOR_CN") {
    return Math.round((28000 + Math.max(0, clubOvr - 72) * 2800) / 1000) * 1000;
  }
  if (tier === "GAME_CHANGERS") {
    return Math.round((22000 + Math.max(0, clubOvr - 70) * 2200) / 1000) * 1000;
  }
  return Math.round((18000 + Math.max(0, clubOvr - 70) * 2000) / 1000) * 1000;
}

export interface ContractPerformanceEval {
  rt: number;
  statusLabel: LegendContractStatusLabel;
  note: string;
  avgRating: number;
  winRatePct: number;
  objectivesScore: number;
}

export function calcSeasonContractRT(career: LegendCareerState): ContractPerformanceEval {
  const p = career.player;
  const maps = Math.max(0, p.seasonMaps || 0);
  const avgRating = maps > 0 ? p.seasonRatingSum / maps : 1.02;

  // 1) Rating 2.0 normalized: 0.70 -> 0, 1.00 -> 60, 1.30 -> 100
  const ratingNorm = clamp(((avgRating - 0.7) / 0.6) * 100, 0, 100);

  // 2) Objectives score based on club tier & qualification progress
  let objectivesScore = 52;
  if (career.club.tier === "PARTNER") {
    if (career.qualifiedToMasters1 || career.qualifiedToMasters2) objectivesScore += 28;
    if (career.phaseLog.CHAMPIONS?.status === "CHAMPION") objectivesScore = 100;
    else if (career.phaseLog.CHAMPIONS?.status === "QUALIFIED") objectivesScore += 20;
    if (career.partnerDroppedToPlayIns) objectivesScore -= 28;
  } else {
    if (career.openPayoutsEarned.kickoffOrCup) objectivesScore += 26;
    if (career.openPayoutsEarned.masters) objectivesScore += 22;
    if (career.openPayoutsEarned.champions) objectivesScore = 100;
    if (career.phaseLog.OQ1?.status === "ELIMINATED" && career.phaseLog.OQ2?.status === "ELIMINATED") {
      objectivesScore -= 24;
    }
  }
  objectivesScore = clamp(objectivesScore, 10, 100);

  // 3) Win rate across season series (or phaseWins/phaseLosses fallback)
  const sWins = (career.seasonSeriesWins ?? 0) || career.phaseWins;
  const sLosses = (career.seasonSeriesLosses ?? 0) || career.phaseLosses;
  const totalSeries = sWins + sLosses;
  const winRatePct = totalSeries > 0 ? (sWins / totalSeries) * 100 : 50;

  // 4) Consistency (player cons stat + coachTrust blend)
  const consistencyScore = clamp(p.cons * 0.65 + p.coachTrust * 0.35, 10, 100);

  const rt = Math.round(
    clamp(
      ratingNorm * 0.4 + objectivesScore * 0.3 + winRatePct * 0.2 + consistencyScore * 0.1,
      0,
      100
    )
  );

  const seasonsLeft = Math.max(0, p.contractSeasonsLeft ?? 1);
  let statusLabel: LegendContractStatusLabel;
  let note: string;

  if (rt >= 65) {
    statusLabel = "Seguro";
    note =
      seasonsLeft <= 1
        ? `La directiva de ${career.club.name} está encantada (RT ${rt}/100) y prepara renovación con aumento.`
        : `Titular indiscutido en ${career.club.name} (RT ${rt}/100). Tu puesto está consolidado.`;
  } else if (rt >= 45) {
    statusLabel = "Estable";
    note =
      seasonsLeft <= 1
        ? `Rendimiento aceptable (RT ${rt}/100). ${career.club.name} evalúa renovarte 1 temporada sin aumento.`
        : `Nivel parejo (RT ${rt}/100). El staff pide mayor regularidad en series clave.`;
  } else {
    statusLabel = "En riesgo";
    note =
      seasonsLeft <= 1
        ? `Alarma contractual (RT ${rt}/100): si no repuntas, ${career.club.name} no renovará tu vínculo.`
        : `Presión del vestuario (RT ${rt}/100). Tu continuidad futura está bajo evaluación.`;
  }

  return { rt, statusLabel, note, avgRating, winRatePct, objectivesScore };
}

export type ContractExpiryResolution =
  | { outcome: "RENEWAL_RAISE"; offer: LegendRenewalOffer }
  | { outcome: "RENEWAL_FLAT"; offer: LegendRenewalOffer }
  | { outcome: "NON_RENEWAL"; reason: string; rtScore: number };

export function resolveContractOutcome(
  career: LegendCareerState,
  rtOverride?: number
): ContractExpiryResolution {
  const evalRes = calcSeasonContractRT(career);
  const rt = typeof rtOverride === "number" ? clamp(Math.round(rtOverride), 0, 100) : evalRes.rt;
  const currentSalary = Math.max(12000, career.player.annualSalary || getClubTierSalary(career.club.tier, 76));

  if (rt >= 65) {
    // +10% to +25% raise scaled by RT (65..100)
    const raisePct = 0.1 + ((rt - 65) / 35) * 0.15;
    const proposedSalary = Math.round((currentSalary * (1 + raisePct)) / 1000) * 1000;
    return {
      outcome: "RENEWAL_RAISE",
      offer: {
        clubName: career.club.name,
        clubCode: career.club.code,
        clubColor: career.club.color,
        tier: career.club.tier,
        proposedSalary,
        previousSalary: currentSalary,
        proposedSeasons: 2,
        contractType: career.player.contractType,
        rosterRole: rt >= 80 ? "STAR" : career.player.rosterRole,
        rtScore: rt,
        note: `Temporada sobresaliente (RT ${rt}/100). ${career.club.name} te ofrece 2 temporadas con mejora salarial (+${Math.round(raisePct * 100)}%).`
      }
    };
  }

  if (rt >= 45) {
    return {
      outcome: "RENEWAL_FLAT",
      offer: {
        clubName: career.club.name,
        clubCode: career.club.code,
        clubColor: career.club.color,
        tier: career.club.tier,
        proposedSalary: currentSalary,
        previousSalary: currentSalary,
        proposedSeasons: 1,
        contractType: career.player.contractType,
        rosterRole: career.player.rosterRole,
        rtScore: rt,
        note: `Campaña irregular pero cumplidora (RT ${rt}/100). ${career.club.name} propone 1 temporada puente con el mismo salario.`
      }
    };
  }

  return {
    outcome: "NON_RENEWAL",
    rtScore: rt,
    reason: `Bajo rendimiento en año de contrato (RT ${rt}/100). ${career.club.name} decidió no renovar tu vínculo.`
  };
}

/**
 * Applies Free Agency market salary discount (-20% to -35%) deterministically by club/season.
 */
export function applyFreeAgentMarketDiscount(baseSalary: number, seed = 0): number {
  const pct = 0.2 + ((Math.abs(seed) % 16) / 100); // 0.20 .. 0.35
  return Math.max(10000, Math.round((baseSalary * (1 - pct)) / 1000) * 1000);
}

/**
 * Critical Invariant: Guarantees at least 1 Open Circuit fallback offer (1 season)
 * so the player can NEVER get soft-locked in Free Agency.
 */
export function ensureFallbackOffer(career: LegendCareerState): LegendContractOffer[] {
  const existing = Array.isArray(career.offers) ? [...career.offers] : [];
  const hasOpenOffer = existing.some(
    (o) => o.tier === "OPEN" || o.tier === "GAME_CHANGERS" || o.tier === "VISITOR_CN"
  );
  if (hasOpenOffer) return existing;

  const sameTerritory = OPEN_CIRCUIT_CLUBS.filter(
    (c) => c.territory === career.player.territory && c.name !== career.club.name
  );
  const pool =
    sameTerritory.length > 0
      ? sameTerritory
      : OPEN_CIRCUIT_CLUBS.filter((c) => c.name !== career.club.name);
  const pick = pool[(career.season + career.player.username.length) % Math.max(1, pool.length)] || OPEN_CIRCUIT_CLUBS[0];

  const baseSalary = getClubTierSalary(pick.tier, pick.baseOvr);
  const salary = career.isFreeAgent
    ? applyFreeAgentMarketDiscount(baseSalary, career.season + pick.name.length)
    : baseSalary;

  const fallbackOffer: LegendContractOffer = {
    id: `fallback-open-${career.season}-${pick.code}`,
    clubName: pick.name,
    clubCode: pick.code,
    clubColor: pick.color,
    territory: pick.territory,
    subregionId: pick.subregionId,
    tier: pick.tier,
    clubOvr: pick.baseOvr,
    annualSalary: salary,
    contractType: pick.tier === "VISITOR_CN" ? "VISITOR" : "OPEN_SPLIT",
    contractYears: 1,
    rosterRole: "STARTER",
    isEmergency: true,
    residencyOk: true,
    residencyNote: "Plaza titular garantizada en Circuito Abierto",
    reason: career.isFreeAgent
      ? "Respaldo de Agencia Libre: proyecto de Circuito Abierto listo para relanzar tu carrera."
      : "Proyecto de Circuito Abierto busca liderazgo inmediato para la próxima temporada.",
    expiresInSteps: 99
  };

  return [...existing, fallbackOffer];
}

export function getContractEndSeason(season: number, seasonsLeft: number): number {
  const left = Math.max(0, Math.round(seasonsLeft));
  return left <= 0 ? season : season + left - 1;
}

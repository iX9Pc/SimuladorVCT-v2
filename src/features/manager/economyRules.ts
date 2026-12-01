import {
  calcManagerReputation,
  calcPlayerOvr,
  calcPlayerSalary,
  calcPlayerValue,
  calcRosterOvr,
  clamp,
  computeStageStandings
} from "./managerHelpers.ts";
import type {
  ActiveSponsor,
  ClubFacilities,
  DifficultyId,
  ManagerCareerState,
  ManagerClub,
  ManagerPlayer,
  SponsorReqType
} from "./types.ts";

/**
 * Escalado realista para Agentes Libres:
 * Evita armar un superequipo de estrellas (Leo, Less, Meteor, Demon1, Jinggg, nAts, s0m)
 * por $44k-$63k. Los jugadores élite OVR 87+ exigen prima de fichaje sustancial.
 */
export function calcFreeAgentSigningBonus(
  p: ManagerPlayer,
  costMult = 1.0
): number {
  const ovr = calcPlayerOvr(p);
  const baseVal = calcPlayerValue(p);

  let mult = 0.42;
  let elitePremium = 0;
  if (ovr >= 91) {
    mult = 1.08;
    elitePremium = 85000;
  } else if (ovr >= 89) {
    mult = 0.92;
    elitePremium = 55000;
  } else if (ovr >= 87) {
    mult = 0.76;
    elitePremium = 30000;
  } else if (ovr >= 85) {
    mult = 0.58;
    elitePremium = 10000;
  }

  return Math.round(((baseVal * mult + elitePremium) * costMult) / 1000) * 1000;
}

export function calcFreeAgentRequiredRep(p: ManagerPlayer): number {
  const ovr = calcPlayerOvr(p);
  if (ovr >= 91) return 68;
  if (ovr >= 89) return 60;
  if (ovr >= 87) return 54;
  return 0;
}

export function calcFreeAgentDemandSalary(p: ManagerPlayer): number {
  const ovr = calcPlayerOvr(p);
  const base = p.salary || 2500;
  if (ovr >= 90) return Math.round((base * 1.45) / 100) * 100;
  if (ovr >= 88) return Math.round((base * 1.28) / 100) * 100;
  if (ovr >= 86) return Math.round((base * 1.12) / 100) * 100;
  return base;
}

/**
 * Tope salarial semanal del club (Salary Cap) basado en ingresos por sponsors,
 * prestigio deportivo del roster y dificultad.
 */
export function calcClubSalaryCap(
  club: ManagerClub,
  difficulty: DifficultyId = "normal"
): number {
  const ovr = calcRosterOvr(club.players, club.coach);
  const baseBySponsors = Math.round((club.sponsorWeekly * 0.88 + 9000) / 500) * 500;
  const prestigeAllowance = Math.max(0, Math.round((ovr - 82) * 1100));
  const diffMult = difficulty === "easy" ? 1.15 : difficulty === "hard" ? 0.88 : 1.0;
  return Math.round(((baseBySponsors + prestigeAllowance) * diffMult) / 500) * 500;
}

export function calcWeeklyLuxuryTax(payroll: number, salaryCap: number): number {
  if (payroll <= salaryCap) return 0;
  const excess = payroll - salaryCap;
  return Math.round((excess * 1.4) / 100) * 100;
}

/* ============================================================================
 * INFRAESTRUCTURA DEL CLUB (Gaming House, Cantera, Departamento de Análisis)
 * ========================================================================== */

export type FacilityKey = keyof ClubFacilities;

export interface FacilityDef {
  key: FacilityKey;
  name: string;
  shortName: string;
  maxLevel: number;
  upgradeCosts: readonly [number, number, number, number]; // Lv 1->2, 2->3, 3->4, 4->5
  weeklyUpkeepPerExtraLevel: number;
  effectSummary: (lvl: number) => string;
  nextBenefit: (nextLvl: number) => string;
}

export const DEFAULT_CLUB_FACILITIES: ClubFacilities = {
  gamingHouse: 1,
  academyLab: 1,
  analyticsDept: 1
};

export const FACILITY_DEFS: readonly FacilityDef[] = [
  {
    key: "gamingHouse",
    name: "Gaming House & Rendimiento",
    shortName: "Gaming House",
    maxLevel: 5,
    upgradeCosts: [180000, 340000, 580000, 920000],
    weeklyUpkeepPerExtraLevel: 1800,
    effectSummary: (lvl) => {
      const extra = Math.max(0, lvl - 1);
      return extra === 0
        ? "Estándar (0% reducción fatiga)"
        : `-${extra * 14}% fatiga semanal · -${extra * 2} recuperación extra`;
    },
    nextBenefit: (nextLvl) => {
      const extra = Math.max(0, nextLvl - 1);
      return `-${extra * 14}% fatiga semanal y menor riesgo de lesión`;
    }
  },
  {
    key: "academyLab",
    name: "Instalaciones de Cantera",
    shortName: "Cantera",
    maxLevel: 5,
    upgradeCosts: [210000, 390000, 650000, 1050000],
    weeklyUpkeepPerExtraLevel: 2000,
    effectSummary: (lvl) => {
      const extra = Math.max(0, lvl - 1);
      return extra === 0
        ? "Calidad base del club"
        : `+${(extra * 0.9).toFixed(1)} calidad de cantera (más joyas POT 90+)`;
    },
    nextBenefit: (nextLvl) => {
      const extra = Math.max(0, nextLvl - 1);
      return `+${(extra * 0.9).toFixed(1)} puntos a la calidad de cantera`;
    }
  },
  {
    key: "analyticsDept",
    name: "Departamento de Análisis",
    shortName: "Análisis",
    maxLevel: 5,
    upgradeCosts: [195000, 370000, 620000, 980000],
    weeklyUpkeepPerExtraLevel: 2200,
    effectSummary: (lvl) => {
      const extra = Math.max(0, lvl - 1);
      return extra === 0
        ? "Sin bono permanente de mapa"
        : `+${(extra * 1.0).toFixed(1)}% preparación permanente en todos los mapas`;
    },
    nextBenefit: (nextLvl) => {
      const extra = Math.max(0, nextLvl - 1);
      return `+${(extra * 1.0).toFixed(1)}% bono táctico permanente en mapas`;
    }
  }
];

export function getClubFacilities(club?: ManagerClub | null): ClubFacilities {
  const f = club?.facilities;
  return {
    gamingHouse: clamp(f?.gamingHouse ?? 1, 1, 5),
    academyLab: clamp(f?.academyLab ?? 1, 1, 5),
    analyticsDept: clamp(f?.analyticsDept ?? 1, 1, 5)
  };
}

export function getFacilityUpgradeCost(key: FacilityKey, currentLevel: number): number | null {
  const def = FACILITY_DEFS.find((d) => d.key === key);
  if (!def || currentLevel >= def.maxLevel) return null;
  return def.upgradeCosts[currentLevel - 1] ?? null;
}

export function calcFacilityWeeklyUpkeep(club?: ManagerClub | null): number {
  const f = getClubFacilities(club);
  let total = 0;
  for (const def of FACILITY_DEFS) {
    total += Math.max(0, f[def.key] - 1) * def.weeklyUpkeepPerExtraLevel;
  }
  return total;
}

export function getAnalyticsMapPrepBonus(club?: ManagerClub | null): number {
  const f = getClubFacilities(club);
  return Number(((f.analyticsDept - 1) * 0.01).toFixed(4));
}

export function getAcademyFacilityBonus(club?: ManagerClub | null): number {
  const f = getClubFacilities(club);
  return Number(((f.academyLab - 1) * 0.9).toFixed(1));
}

export function getGamingHouseFatigueConfig(club?: ManagerClub | null): {
  gainMult: number;
  passiveRecovery: number;
  injuryMult: number;
} {
  const extra = getClubFacilities(club).gamingHouse - 1;
  return {
    gainMult: Number(Math.max(0.44, 1 - extra * 0.14).toFixed(2)),
    passiveRecovery: extra * 2,
    injuryMult: Number(Math.max(0.55, 1 - extra * 0.11).toFixed(2))
  };
}

/* ============================================================================
 * RENOVACIONES EXIGENTES PARA CAMPEONES
 * ========================================================================== */

export function calcChampionRenewalDemands(
  p: ManagerPlayer,
  diffCostMult = 1.0
): {
  wantedSalary: number;
  wantedWinBonus: number;
  titlePremiumPct: number;
  reasonTag: string | null;
} {
  const major = p.majorTitlesWon || 0;
  const total = p.titlesWon || 0;
  const regionalOnly = Math.max(0, total - major);
  const titlePremiumPct = Math.min(0.65, major * 0.24 + regionalOnly * 0.1);

  const baseSal = Math.max(p.salary || 2500, calcPlayerSalary(p));
  const unhappinessMult = p.transferRequested ? 1.25 : 1.05;
  const wantedSalary =
    Math.round((baseSal * (unhappinessMult + titlePremiumPct) * diffCostMult) / 100) * 100;

  const baseBonus = p.winBonus || 2500;
  const wantedWinBonus =
    Math.round((baseBonus + major * 3000 + regionalOnly * 1000) / 500) * 500;

  const reasonTag =
    major > 0
      ? `Campeón Internacional (${major}x) · exige +${Math.round(titlePremiumPct * 100)}% sueldo y prima`
      : regionalOnly > 0
        ? `Campeón Regional (${regionalOnly}x) · exige +${Math.round(titlePremiumPct * 100)}% sueldo`
        : null;

  return { wantedSalary, wantedWinBonus, titlePremiumPct, reasonTag };
}

/* ============================================================================
 * SPONSORS CON VIGENCIA Y REQUISITOS VIVOS
 * ========================================================================== */

export function createSponsorContractMeta(
  name: string,
  tier: "regional" | "masters" | "champions",
  weekly: number,
  season: number
): ActiveSponsor {
  const hash = name.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const totalWeeks = tier === "champions" ? 26 : tier === "masters" ? 22 : 18;

  let reqType: SponsorReqType;
  let reqTarget: number;
  let reqLabel: string;

  if (tier === "champions") {
    if (hash % 2 === 0) {
      reqType = "rep";
      reqTarget = 82;
      reqLabel = "Mantener Rep ≥ 82";
    } else {
      reqType = "board";
      reqTarget = 55;
      reqLabel = "Confianza Directiva ≥ 55";
    }
  } else if (tier === "masters") {
    if (hash % 2 === 0) {
      reqType = "rep";
      reqTarget = 72;
      reqLabel = "Mantener Rep ≥ 72";
    } else {
      reqType = "top4";
      reqTarget = 4;
      reqLabel = "Mantener Top 4 Regional";
    }
  } else {
    if (hash % 2 === 0) {
      reqType = "top4";
      reqTarget = 4;
      reqLabel = "Quedar Top 4 Regional";
    } else {
      reqType = "winrate";
      reqTarget = 50;
      reqLabel = "Winrate carrera ≥ 50%";
    }
  }

  return {
    name,
    weekly,
    season,
    weeksRemaining: totalWeeks,
    totalWeeks,
    reqType,
    reqTarget,
    reqLabel,
    breachWeeks: 0
  };
}

export function normalizeActiveSponsor(sp: ActiveSponsor): Required<ActiveSponsor> {
  if (sp.weeksRemaining !== undefined && sp.reqLabel && sp.reqType) {
    return {
      name: sp.name,
      weekly: sp.weekly,
      season: sp.season,
      weeksRemaining: sp.weeksRemaining,
      totalWeeks: sp.totalWeeks ?? Math.max(18, sp.weeksRemaining),
      reqType: sp.reqType,
      reqTarget: sp.reqTarget ?? 70,
      reqLabel: sp.reqLabel,
      breachWeeks: sp.breachWeeks ?? 0
    };
  }
  const tier: "regional" | "masters" | "champions" =
    sp.weekly >= 22000 ? "champions" : sp.weekly >= 12000 ? "masters" : "regional";
  const built = createSponsorContractMeta(sp.name, tier, sp.weekly, sp.season);
  return {
    name: sp.name,
    weekly: sp.weekly,
    season: sp.season,
    weeksRemaining: sp.weeksRemaining ?? 16,
    totalWeeks: sp.totalWeeks ?? built.totalWeeks!,
    reqType: sp.reqType ?? built.reqType!,
    reqTarget: sp.reqTarget ?? built.reqTarget!,
    reqLabel: sp.reqLabel ?? built.reqLabel!,
    breachWeeks: sp.breachWeeks ?? 0
  };
}

export function evaluateSponsorCompliance(
  M: ManagerCareerState,
  spRaw: ActiveSponsor
): { ok: boolean; currentText: string; reqLabel: string } {
  const sp = normalizeActiveSponsor(spRaw);
  const totalGames = M.career.wins + M.career.losses;

  if (sp.reqType === "rep") {
    const rep = calcManagerReputation(M);
    return {
      ok: rep >= sp.reqTarget,
      currentText: `Rep ${rep}/${sp.reqTarget}`,
      reqLabel: sp.reqLabel
    };
  }
  if (sp.reqType === "board") {
    return {
      ok: M.boardConfidence >= sp.reqTarget,
      currentText: `Conf ${M.boardConfidence}/${sp.reqTarget}`,
      reqLabel: sp.reqLabel
    };
  }
  if (sp.reqType === "winrate") {
    const wr = totalGames > 0 ? Math.round((M.career.wins / totalGames) * 100) : 100;
    return {
      ok: totalGames < 3 || wr >= sp.reqTarget,
      currentText: `${wr}% WR`,
      reqLabel: sp.reqLabel
    };
  }

  // top4 regional standing (Challengers or VCT)
  if (M.customClub?.isCustomClub && M.customClub.division === "challengers" && M.schedule.challengers) {
    const chSplit = M.week >= 15 ? M.schedule.challengers.split2 : M.schedule.challengers.split1;
    const anyChPlayed = chSplit.matches.some((m) => m.played);
    if (!anyChPlayed) {
      return { ok: true, currentText: "Inicio Split", reqLabel: sp.reqLabel };
    }
    const chTbl = computeStageStandings(
      {
        leagueName: chSplit.leagueName,
        leagueTeams: chSplit.leagueTeams,
        matches: chSplit.matches,
        playoffs: chSplit.playoffs,
        masters: [],
        poSeeded: chSplit.poSeeded,
        mastersSeeded: false,
        regChamp: chSplit.splitChamp,
        mastersChamp: null
      },
      M.clubs
    );
    const chPos = chTbl.findIndex((x) => x.team === M.userTeam) + 1;
    return {
      ok: chPos <= 0 || chPos <= sp.reqTarget,
      currentText: chPos > 0 ? `#${chPos} Challengers` : "Top 4",
      reqLabel: sp.reqLabel
    };
  }

  const stageObj = M.week >= 15 ? M.schedule.stage2 : M.schedule.stage1;
  const anyPlayed = stageObj.matches.some((m) => m.played);
  if (!anyPlayed) {
    return { ok: true, currentText: "Inicio Stage", reqLabel: sp.reqLabel };
  }
  const st = computeStageStandings(stageObj, M.clubs);
  const pos = st.findIndex((x) => x.team === M.userTeam) + 1;
  return {
    ok: pos <= 0 || pos <= sp.reqTarget,
    currentText: pos > 0 ? `#${pos} Liga` : "Top 4",
    reqLabel: sp.reqLabel
  };
}

/**
 * Limpia el año duplicado en nombres de trofeos antiguos y nuevos.
 * Ej: (2027, "Stage 1 · VCT Americas 2027") -> "VCT AMERICAS STAGE 1"
 * Ej: (2027, "VCT Masters 1 (2027)") -> "VCT MASTERS 1"
 */
export function formatCleanTrophyTitle(season: number, rawTitle: string): string {
  const yearRe = new RegExp(`\\(?\\s*${season}\\s*\\)?`, "g");
  let clean = rawTitle
    .replace(yearRe, "")
    .replace(/\(\s*\)/g, "")
    .replace(/\s+/g, " ")
    .trim();

  // Normalize "Stage 1 · VCT Americas" -> "VCT Americas Stage 1"
  const stMatch = clean.match(/^Stage\s*(\d+)\s*·\s*(.+)$/i);
  if (stMatch) {
    clean = `${stMatch[2].trim()} Stage ${stMatch[1]}`;
  }

  // Remove trailing punctuation/separators
  clean = clean.replace(/[·\-–—\s]+$/, "").replace(/^[·\-–—\s]+/, "").trim();
  return clean.toUpperCase();
}

export interface RosterChemistrySummary {
  chemistry: number;
  adaptationWeeks: number;
  label: string;
  tone: "ok" | "warn" | "bad";
  matchMod: number;
}

export function getRosterChemistrySummary(
  chemistry: number,
  adaptationWeeks: number
): RosterChemistrySummary {
  const chem = clamp(Math.round(chemistry), 40, 100);
  const adaptPenalty = adaptationWeeks > 0 ? adaptationWeeks * 0.009 : 0;
  const chemDelta = (chem - 80) * 0.0012;
  const matchMod = Number(clamp(chemDelta - adaptPenalty, -0.045, 0.025).toFixed(4));

  if (adaptationWeeks > 0 || chem < 68) {
    return {
      chemistry: chem,
      adaptationWeeks,
      label: adaptationWeeks > 0 ? `EN ADAPTACIÓN (${adaptationWeeks}S)` : "TENSA",
      tone: chem < 62 ? "bad" : "warn",
      matchMod
    };
  }
  if (chem >= 86) {
    return {
      chemistry: chem,
      adaptationWeeks: 0,
      label: "ÉLITE",
      tone: "ok",
      matchMod
    };
  }
  return {
    chemistry: chem,
    adaptationWeeks: 0,
    label: "ESTABLE",
    tone: "ok",
    matchMod
  };
}

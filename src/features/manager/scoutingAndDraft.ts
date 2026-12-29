import type { AcademiesJson, Player, TeamMeta } from "../../core/index.ts";
import {
  calcAcademyPriceByPot,
  calcPlayerOvr,
  clamp,
  collectUsedNames,
  generateAcademyProspect
} from "./managerHelpers.ts";
import { rollUncertainPotRange } from "./managerProfile.ts";
import type {
  ManagerCareerState,
  RookieDraftProspect,
  RookieDraftState,
  ScoutMission,
  ScoutRegionId,
  ScoutedProspect
} from "./types.ts";

export const SCOUT_REGIONS: ReadonlyArray<{
  id: ScoutRegionId;
  label: string;
  cost: number;
  weeks: number;
  desc: string;
}> = [
  { id: "AMERICAS", label: "Americas Challengers", cost: 14000, weeks: 1, desc: "Duelistas explosivos y jóvenes IGL de NA/LATAM/BR." },
  { id: "EMEA", label: "EMEA Ascension", cost: 16000, weeks: 2, desc: "Fundamentos tácticos, centinelas fríos e iniciadores élite." },
  { id: "PACIFIC", label: "Pacific Tier 2", cost: 15000, weeks: 1, desc: "Mecánica agresiva, reflejos top y flex versátiles." },
  { id: "CHINA", label: "CN Youth Circuit", cost: 12000, weeks: 1, desc: "Talento joven muy económico con alto techo mecánico." },
  { id: "TIER2_GLOBAL", label: "Red Global Elite", cost: 24000, weeks: 2, desc: "Búsqueda internacional de joyas generacionales (mayor prob. POT 93+)." }
];

const PROSPECT_TRAITS = [
  "Clutch frío (+temple 1vX)",
  "Prodigio de Aim (+crecimiento mecánico)",
  "Líder nato (+IGL y moral)",
  "Especialista Eco (peligroso sin compra)",
  "Consistencia LAN (mínima varianza)",
  "Mentalidad de acero (resiste presión)",
  "Diamante en bruto (alto techo)",
  "Propenso a tilt (requiere gestión)"
] as const;

export function pickTraitForProspect(p: { clutch: number; aim: number; igl: number; pot: number }): string {
  if (p.clutch >= 81) return PROSPECT_TRAITS[0];
  if (p.aim >= 83) return PROSPECT_TRAITS[1];
  if (p.igl >= 78) return PROSPECT_TRAITS[2];
  if (p.pot >= 93) return PROSPECT_TRAITS[6];
  return PROSPECT_TRAITS[Math.floor(Math.random() * PROSPECT_TRAITS.length)];
}

export function createScoutMission(region: ScoutRegionId): ScoutMission {
  const cfg = SCOUT_REGIONS.find((r) => r.id === region) || SCOUT_REGIONS[0];
  return {
    id: `scout-${region}-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    region,
    cost: cfg.cost,
    weeksLeft: cfg.weeks,
    totalWeeks: cfg.weeks
  };
}

export function resolveScoutMissionProspects(
  mission: ScoutMission,
  M: ManagerCareerState,
  dbTeams: Record<string, Player[]>,
  academiesData: AcademiesJson | null,
  teamMeta: Record<string, TeamMeta>
): ScoutedProspect[] {
  const used = collectUsedNames(M, dbTeams);
  (M.scoutedPool || []).forEach((sp) => used.add(sp.player.n.toLowerCase()));
  const count = mission.region === "TIER2_GLOBAL" ? 4 : 3;
  const out: ScoutedProspect[] = [];

  const acadLvl = clamp(M.clubs?.[M.userTeam]?.facilities?.academyLab ?? 1, 1, 5);

  for (let i = 0; i < count; i++) {
    const p = generateAcademyProspect(
      used,
      M.userTeam,
      academiesData,
      teamMeta,
      M.clubs,
      null
    );
    if (mission.region === "TIER2_GLOBAL") {
      p.pot = clamp(p.pot + 2, 82, 97);
    }
    const pOvr = calcPlayerOvr(p);
    p.pot = Math.max(p.pot, pOvr);
    const unc = rollUncertainPotRange(p.pot, pOvr, acadLvl);
    p.potRevealed = false;
    p.potEstMin = unc.potEstMin;
    p.potEstMax = unc.potEstMax;
    p.potScoutTag = unc.potScoutTag;
    p.potIndivScouted = false;
    p.adaptationOrigin = "scouted_t2";
    p.adaptationRevealed = false;

    const trait = pickTraitForProspect(p);
    p.trait = trait;
    const estMid = Math.round((unc.potEstMin + unc.potEstMax) / 2);
    p.hireCost = calcAcademyPriceByPot(estMid);

    out.push({
      id: `sp-${p.n}-${Date.now()}-${i}`,
      region: mission.region,
      player: p,
      potMin: unc.potEstMin,
      potMax: unc.potEstMax,
      scoutedLevel: 1,
      trait,
      discoveredWeek: M.week,
      discoveredSeason: M.season
    });
  }

  return out;
}

export function generateAnnualRookieDraft(
  M: ManagerCareerState,
  dbTeams: Record<string, Player[]>,
  academiesData: AcademiesJson | null,
  teamMeta: Record<string, TeamMeta>
): RookieDraftState {
  const used = collectUsedNames(M, dbTeams);
  (M.scoutedPool || []).forEach((sp) => used.add(sp.player.n.toLowerCase()));

  const prospects: RookieDraftProspect[] = [];
  for (let i = 0; i < 12; i++) {
    const p = generateAcademyProspect(used, M.userTeam, academiesData, teamMeta, M.clubs, null);
    // Elevate top Combine talent so the Rookie Draft feels truly exciting
    if (i < 3) {
      p.pot = clamp(Math.max(p.pot, 92 + Math.floor(Math.random() * 5)), 92, 97);
      p.aim = clamp(p.aim + 3, 75, 90);
      p.util = clamp(p.util + 2, 72, 89);
    } else if (i < 7) {
      p.pot = clamp(Math.max(p.pot, 87 + Math.floor(Math.random() * 5)), 87, 94);
    }
    p.age = 17 + Math.floor(Math.random() * 3);
    p.salary = 1200; // Super cap-friendly Rookie Scale contract!
    p.contractYears = 3;
    p.promisedRole = "prospect";
    const trait = pickTraitForProspect(p);
    p.trait = trait;
    const pOvr = calcPlayerOvr(p);
    p.pot = Math.max(p.pot, pOvr);

    const acadLvl = clamp(M.clubs?.[M.userTeam]?.facilities?.academyLab ?? 1, 1, 5);
    const unc = rollUncertainPotRange(p.pot, pOvr, Math.min(5, acadLvl + 1));
    p.potRevealed = false;
    p.potEstMin = unc.potEstMin;
    p.potEstMax = unc.potEstMax;
    p.potScoutTag = unc.potScoutTag;
    p.adaptationOrigin = "rookie_draft";
    p.adaptationRevealed = false;

    prospects.push({
      id: `draft-${M.season}-${i}-${p.n}`,
      player: p,
      combineRank: i + 1,
      potMin: unc.potEstMin,
      potMax: unc.potEstMax,
      trait,
      draftedBy: null,
      pickNumber: null
    });
  }

  prospects.sort((a, b) => calcPlayerOvr(b.player) + b.potMax - (calcPlayerOvr(a.player) + a.potMax));
  prospects.forEach((pr, idx) => {
    pr.combineRank = idx + 1;
  });

  // Draft order favors rebuilding clubs (lower VCT points -> earlier pick!)
  const sortedByPoints = Object.keys(M.clubs).sort(
    (a, b) => (M.schedule.vctPoints[a] || 0) - (M.schedule.vctPoints[b] || 0)
  );
  const rankFromBottom = Math.max(0, sortedByPoints.indexOf(M.userTeam));
  const userPickNumber = clamp(Math.ceil(((rankFromBottom + 1) / Math.max(1, sortedByPoints.length)) * 8), 1, 8);

  // AI clubs pick before userPickNumber
  const aiClubs = Object.keys(M.clubs)
    .filter((c) => c !== M.userTeam)
    .sort(() => Math.random() - 0.5);

  for (let pick = 1; pick < userPickNumber; pick++) {
    const avail = prospects.filter((pr) => !pr.draftedBy);
    if (!avail.length) break;
    const chosen = avail[Math.min(avail.length - 1, Math.floor(Math.random() * Math.min(2, avail.length)))];
    chosen.draftedBy = aiClubs[(pick - 1) % aiClubs.length] || "Club VCT";
    chosen.pickNumber = pick;
  }

  return {
    season: M.season,
    userPickNumber,
    completed: false,
    userDraftedPlayer: null,
    prospects
  };
}

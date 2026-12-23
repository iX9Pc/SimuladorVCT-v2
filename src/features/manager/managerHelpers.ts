import {
  AGENTS,
  DEFAULT_ACTIVE_MAPS,
  HUSH_MASTERY,
  PLAYER_AGENTS,
  ROLE_DEFAULT_AGENTS,
  getPrimaryRoleFromStr,
  getRegionalVenue,
  getSeasonVenues,
  getStablePlayerId,
  parsePlayerRoles
} from "../../core/index.ts";
import type { AcademiesJson, Coach, Player, Region, RoleName, TeamMeta } from "../../core/index.ts";
import {
  ADAPTATION_CONFIG,
  ensurePlayerAdaptationSpeed
} from "./adaptationEngine.ts";
import {
  ACADEMY_NICKS,
  ACADEMY_ROLES,
  AGENT_COMPLEXITY,
  BOARD_EXPECTATIONS,
  DIFFICULTY_CFG,
  FALLBACK_ACADEMIES,
  FREE_AGENTS_SEED,
  FREE_COACHES_SEED,
  MARKET_PACE_CFG,
  ROLE_DISTANCE
} from "./constants.ts";
import type { BoardExpectationConfig, DifficultyConfig, MarketPaceConfig } from "./constants.ts";
import {
  DEFAULT_MANAGER_PROFILE,
  normalizeManagerProfile,
  rollUncertainPotRange
} from "./managerProfile.ts";
import type {
  BoardTierId,
  ManagerCareerState,
  ManagerClub,
  ManagerMatch,
  ManagerPlayer,
  ObjectiveStatusId,
  SeasonObjectiveState,
  SeasonSchedule,
  StageSchedule
} from "./types.ts";

// Mapa de solo lectura con los pools de agentes de Free Agents reales (sin mutar PLAYER_AGENTS global)
const FREE_AGENT_DEFAULT_POOLS: Record<string, string[]> = {};
for (const fa of FREE_AGENTS_SEED) {
  if (fa.agents.length) {
    FREE_AGENT_DEFAULT_POOLS[fa.n] = [...fa.agents];
  }
}

function buildIsolatedAgentPool(
  name: string,
  role: string,
  preferred?: string[],
  learned?: string[],
  hasFullHush = false
): string[] {
  const base =
    Array.isArray(preferred) && preferred.length
      ? preferred
      : PLAYER_AGENTS[name]?.length
        ? PLAYER_AGENTS[name]
        : FREE_AGENT_DEFAULT_POOLS[name]?.length
          ? FREE_AGENT_DEFAULT_POOLS[name]
          : (ROLE_DEFAULT_AGENTS[getPrimaryRoleFromStr(role)] || ROLE_DEFAULT_AGENTS.Flex).slice(0, 4);
  const merged: string[] = [];
  if (hasFullHush && AGENTS.Hush) merged.push("Hush");
  if (Array.isArray(learned)) {
    for (const a of learned) {
      if (AGENTS[a] && !merged.includes(a)) merged.push(a);
    }
  }
  for (const a of base) {
    if (AGENTS[a] && !merged.includes(a)) merged.push(a);
  }
  return merged;
}

export const clamp = (v: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, v));

export const fmtMoney = (n: number): string =>
  `${n < 0 ? "-$" : "$"}${Math.abs(Math.round(n)).toLocaleString("en-US")}`;

export const calcPlayerOvr = (
  p: Pick<Player, "aim" | "fd" | "clutch" | "entry" | "util">
): number =>
  Math.round(p.aim * 0.35 + p.fd * 0.18 + p.clutch * 0.15 + p.entry * 0.15 + p.util * 0.17);

export function calcRosterOvr(players: ManagerPlayer[], coach?: Coach | null): number {
  const starters = players.filter((p) => !p.sub && !(p.injuredWeeks > 0)).slice(0, 5);
  const active = starters.length === 5 ? starters : players.slice(0, 5);
  if (!active.length) return 70;
  const avg =
    active.reduce(
      (a, p) =>
        a + (p.aim * 0.35 + p.fd * 0.18 + p.clutch * 0.15 + p.entry * 0.15 + p.util * 0.17),
      0
    ) / active.length;
  const cb = coach ? ((coach.macro + coach.micro + coach.disc) / 3 - 80) * 0.18 : 0;
  return Number((avg + cb).toFixed(1));
}

export function getDiffCfg(career: ManagerCareerState | null): DifficultyConfig {
  const id = career?.settings?.difficulty || "normal";
  return DIFFICULTY_CFG[id] || DIFFICULTY_CFG.normal;
}

export function getMarketCfg(career: ManagerCareerState | null): MarketPaceConfig {
  const id = career?.settings?.marketPace || "normal";
  return MARKET_PACE_CFG[id] || MARKET_PACE_CFG.normal;
}

export function calcPlayerSalary(p: Partial<ManagerPlayer> & Player): number {
  const ovr = calcPlayerOvr(p);
  if (p.isAcademy && ovr <= 80) {
    return Math.round((900 + Math.max(0, ovr - 70) * 110) / 100) * 100;
  }
  return Math.round((1000 + Math.pow(Math.max(1, ovr - 72), 1.44) * 68) / 100) * 100;
}

export function calcPlayerValue(p: Partial<ManagerPlayer> & Player): number {
  const ovr = calcPlayerOvr(p);
  const potGap = Math.max(0, (p.pot || ovr) - ovr);
  const age = p.age || 21;
  const ageMult = age <= 20 ? 1.2 : age <= 23 ? 1.08 : age >= 27 ? 0.78 : 1.0;
  const base = Math.pow(Math.max(1, ovr - 68), 2.05) * 240;
  const potBonus = potGap * 9500;
  const hushBonus =
    (HUSH_MASTERY[p.n] ?? 0) >= 0.9 || (p._hushMastery ?? 0) >= 0.9 ? 22000 : 0;
  return Math.round(((base + potBonus + hushBonus) * ageMult) / 1000) * 1000;
}

export function calcAcademyPriceByPot(pot: number): number {
  return Math.round((12000 + Math.pow(Math.max(1, pot - 76), 2.05) * 320) / 1000) * 1000;
}

export function isRookiePlayer(p: ManagerPlayer): boolean {
  return Boolean(p.isAcademy || (p.age || 21) <= 20 || (p.conf || 80) < 74);
}

export function enrichPlayer(
  raw: Partial<ManagerPlayer> & Omit<Player, "sub"> & { sub?: number; agents?: string[] },
  isFreeAgent = false
): ManagerPlayer {
  const basePlayer: Player = {
    id: getStablePlayerId(raw, isFreeAgent && !raw.isAcademy),
    vlrId: raw.vlrId,
    n: raw.n,
    r: raw.r,
    aim: raw.aim,
    fd: raw.fd,
    clutch: raw.clutch,
    entry: raw.entry,
    util: raw.util,
    igl: raw.igl,
    conf: raw.conf,
    cons: raw.cons,
    pot: raw.pot,
    sub: raw.sub ? 1 : 0
  };
  const ovr = calcPlayerOvr(basePlayer);
  basePlayer.pot = Math.max(basePlayer.pot || ovr, ovr);
  const gap = Math.max(0, basePlayer.pot - ovr);
  const estAge =
    raw.age || clamp(24 - Math.round(gap * 0.55) + (raw.conf < 72 ? -2 : 0), 18, 28);
  const hushInit = HUSH_MASTERY[raw.n] ?? raw._hushMastery ?? 0;
  const initialPool = buildIsolatedAgentPool(
    raw.n,
    raw.r,
    Array.isArray(raw._agentPool) && raw._agentPool.length
      ? raw._agentPool
      : Array.isArray(raw.agents) && raw.agents.length
        ? raw.agents
        : undefined,
    raw.learnedAgents,
    hushInit >= 1.0
  );

  const obj: ManagerPlayer = {
    ...basePlayer,
    age: estAge,
    isAcademy: Boolean(raw.isAcademy),
    matchesPlayed: raw.matchesPlayed || 0,
    morale: isFreeAgent ? 76 : clamp(76 + Math.round((raw.conf - 80) * 0.35), 65, 90),
    fatigue: isFreeAgent ? 6 : 10,
    injuredWeeks: 0,
    injuryType: "",
    plan: raw.plan || "balanced",
    learning: null,
    learnedAgents: Array.isArray(raw.learnedAgents) ? [...raw.learnedAgents] : [],
    learnedRoles: Array.isArray(raw.learnedRoles) ? [...raw.learnedRoles] : [],
    xp: 0,
    _hushMastery: hushInit,
    _agentPool: initialPool,
    hushProgress: Math.round(hushInit * 100),
    deltas: { aim: 0, fd: 0, clutch: 0, entry: 0, util: 0, igl: 0, conf: 0, cons: 0 },
    seasonMaps: 0,
    seasonRatingSum: 0,
    contractYears: raw.contractYears || (raw.isAcademy ? 3 : estAge <= 21 ? 3 : 2),
    promisedRole:
      raw.promisedRole || (raw.isAcademy ? "prospect" : basePlayer.sub ? "rotation" : "starter"),
    winBonus: raw.winBonus || (raw.isAcademy ? 1000 : 2500),
    forSale: false,
    weeksOnMarket: 0,
    unhappyWeeks: 0,
    transferRequested: false,
    sellOn: raw.sellOn || null,
    salary: 2500,
    releaseClause: 50000,
    askingPrice: 50000,
    adaptationPct:
      typeof raw.adaptationPct === "number"
        ? raw.adaptationPct
        : raw.isAcademy
          ? ADAPTATION_CONFIG.origins.academy.initPct
          : isFreeAgent
            ? ADAPTATION_CONFIG.origins.free_agent.initPct
            : 100,
    adaptationSpeed: raw.adaptationSpeed,
    adaptationRevealed:
      typeof raw.adaptationRevealed === "boolean" ? raw.adaptationRevealed : false,
    adaptationOrigin:
      raw.adaptationOrigin ||
      (raw.isAcademy ? "academy" : isFreeAgent ? "free_agent" : undefined),
    adaptationMapsInClub:
      typeof raw.adaptationMapsInClub === "number"
        ? raw.adaptationMapsInClub
        : !isFreeAgent && !raw.isAcademy
          ? ADAPTATION_CONFIG.benchCap.minOfficialMapsToFinish
          : 0,
    adaptationMatchesInClub: raw.adaptationMatchesInClub || 0,
    adaptationWeeksInClub: raw.adaptationWeeksInClub || 0,
    clubAdaptationHistory: raw.clubAdaptationHistory ? { ...raw.clubAdaptationHistory } : {}
  };
  ensurePlayerAdaptationSpeed(obj, `gen|${raw.n}|${estAge}|${basePlayer.pot}`);
  obj.salary = calcPlayerSalary(obj);
  obj.releaseClause =
    raw.releaseClause || Math.round((calcPlayerValue(obj) * 1.35) / 1000) * 1000;
  obj.askingPrice = Math.round((calcPlayerValue(obj) * 1.18) / 1000) * 1000;
  return obj;
}

export interface AcademyClubSummary {
  quality: number;
  rank: number | null;
  source: string;
  jewelMult: number;
  jewelChancePct: number;
  tierLabel: string;
}

export function getClubAcademyInfo(
  clubName: string,
  academiesData: AcademiesJson | null,
  teamMeta: Record<string, TeamMeta>,
  careerClubs?: Record<string, ManagerClub>
): AcademyClubSummary {
  const cfg = academiesData || FALLBACK_ACADEMIES;
  const entry = cfg.clubs?.[clubName];
  const reg: Region =
    careerClubs?.[clubName]?.reg || teamMeta[clubName]?.reg || "AMERICAS";
  const hasOwn = Boolean(entry && entry.hasOwnAcademy && typeof entry.quality === "number");
  const baseQuality = hasOwn ? (entry!.quality as number) : cfg.regionalTier2?.[reg] || 5.0;
  const facLvl = clamp(careerClubs?.[clubName]?.facilities?.academyLab ?? 1, 1, 5);
  const facBoost = (facLvl - 1) * 0.9;
  const quality = clamp(baseQuality + facBoost, 1, 10);
  const jewelMult = Number((0.45 + (quality / 10) * 1.45).toFixed(2));
  const jewelChancePct = Math.min(38, Math.round(10 * jewelMult));
  const tierLabel =
    quality >= 9.0
      ? "ÉLITE MUNDIAL"
      : quality >= 7.2
        ? "ALTA"
        : quality >= 5.0
          ? "MEDIA"
          : "EN DESARROLLO";
  return {
    quality: Number(quality.toFixed(1)),
    rank: hasOwn ? entry!.rank : null,
    source:
      facLvl > 1
        ? hasOwn
          ? `Academia Propia (#${entry!.rank}) · Nv.${facLvl}`
          : `Cantera Club · Nv.${facLvl}`
        : hasOwn
          ? `Academia Propia (#${entry!.rank})`
          : `Escena Tier 2 ${reg}`,
    jewelMult,
    jewelChancePct,
    tierLabel
  };
}

export function collectUsedNames(
  career: ManagerCareerState | null,
  dbTeams: Record<string, Player[]>
): Set<string> {
  const used = new Set<string>();
  if (career) {
    for (const c of Object.keys(career.clubs)) {
      career.clubs[c].players.forEach((p) => used.add(p.n.toLowerCase()));
    }
    career.freeAgents.forEach((p) => used.add(p.n.toLowerCase()));
    career.academy.forEach((p) => used.add(p.n.toLowerCase()));
    (career.scoutedPool || []).forEach((sp) => used.add(sp.player.n.toLowerCase()));
    (career.rookieDraft?.prospects || []).forEach((rp) => used.add(rp.player.n.toLowerCase()));
  }
  for (const t of Object.keys(dbTeams)) {
    dbTeams[t].forEach((p) => used.add(p.n.toLowerCase()));
  }
  return used;
}

function pickUniqueNick(usedSet: Set<string>): string {
  const avail = ACADEMY_NICKS.filter((n) => !usedSet.has(n.toLowerCase()));
  if (avail.length) {
    const chosen = avail[Math.floor(Math.random() * avail.length)];
    usedSet.add(chosen.toLowerCase());
    return chosen;
  }
  const base = ACADEMY_NICKS[Math.floor(Math.random() * ACADEMY_NICKS.length)];
  let num = 2;
  while (usedSet.has(`${base}${num}`.toLowerCase())) num++;
  const full = `${base}${num}`;
  usedSet.add(full.toLowerCase());
  return full;
}

export function generateAcademyProspect(
  usedSet: Set<string>,
  clubName: string,
  academiesData: AcademiesJson | null,
  teamMeta: Record<string, TeamMeta>,
  careerClubs?: Record<string, ManagerClub>,
  forcedRole: string | null = null
): ManagerPlayer {
  const nick = pickUniqueNick(usedSet);
  const role = forcedRole || ACADEMY_ROLES[Math.floor(Math.random() * ACADEMY_ROLES.length)];
  const rLow = role.toLowerCase();
  const acadInfo = getClubAcademyInfo(clubName, academiesData, teamMeta, careerClubs);

  const pElite = clamp(0.05 * acadInfo.jewelMult, 0.02, 0.16);
  const pJewel = clamp(0.14 * acadInfo.jewelMult, 0.06, 0.3);
  const pSolid = clamp(0.36 + (acadInfo.quality - 5) * 0.02, 0.28, 0.48);
  const roll = Math.random();

  let pot: number;
  if (roll < pElite) pot = 94 + Math.floor(Math.random() * 4);
  else if (roll < pElite + pJewel) pot = 90 + Math.floor(Math.random() * 4);
  else if (roll < pElite + pJewel + pSolid) pot = 85 + Math.floor(Math.random() * 5);
  else pot = clamp(78 + Math.floor(Math.random() * 7) + Math.round((acadInfo.quality - 5) * 0.4), 76, 85);

  const age = 16 + Math.floor(Math.random() * 4);
  const qBaseBoost = Math.round((acadInfo.quality - 5.5) * 0.65);
  const base = clamp(71 + Math.floor(Math.random() * 6) + qBaseBoost + (pot >= 92 ? 2 : 0), 68, 82);

  const isDuel = rLow.includes("duelista");
  const isInit = rLow.includes("iniciador");
  const isCtrl = rLow.includes("controlador");
  const isSent = rLow.includes("centinela");
  const isIgl = rLow.includes("igl");
  const jitter = () => Math.floor(Math.random() * 5) - 2;

  const prim: RoleName = isDuel
    ? "Duelista"
    : isInit
      ? "Iniciador"
      : isCtrl
        ? "Controlador"
        : isSent
          ? "Centinela"
          : "Flex";
  const prospectPool = (ROLE_DEFAULT_AGENTS[prim] || ROLE_DEFAULT_AGENTS.Flex)
    .slice()
    .sort(() => Math.random() - 0.5)
    .slice(0, 4);

  const prospect = enrichPlayer(
    {
      n: nick,
      r: role,
      aim: clamp(base + (isDuel ? 6 : isSent ? 3 : 1) + jitter(), 68, 87),
      fd: clamp(base + (isDuel ? 7 : -1) + jitter(), 65, 86),
      clutch: clamp(base + (isSent ? 6 : isCtrl ? 4 : 0) + jitter(), 66, 85),
      entry: clamp(base + (isDuel ? 8 : -2) + jitter(), 64, 87),
      util: clamp(base + (isInit || isCtrl ? 8 : isDuel ? -4 : 2) + jitter(), 64, 87),
      igl: clamp(isIgl ? 76 + Math.floor(Math.random() * 7) : 58 + Math.floor(Math.random() * 10), 56, 85),
      conf: clamp(58 + Math.floor(Math.random() * 15), 55, 74),
      cons: clamp(base - 2 + Math.floor(Math.random() * 6), 65, 83),
      pot,
      age,
      isAcademy: true,
      _agentPool: prospectPool,
      sub: 0
    },
    true
  );

  // Potencial incierto ligado al nivel de Instalaciones de Cantera (70% dentro / 15% sleeper / 15% bust)
  const facLvl = clamp(careerClubs?.[clubName]?.facilities?.academyLab ?? 1, 1, 5);
  const pOvr = calcPlayerOvr(prospect);
  const uncertain = rollUncertainPotRange(prospect.pot, pOvr, facLvl);
  prospect.potRevealed = false;
  prospect.potEstMin = uncertain.potEstMin;
  prospect.potEstMax = uncertain.potEstMax;
  prospect.potScoutTag = uncertain.potScoutTag;
  prospect.potIndivScouted = false;

  // El coste se calcula sobre el punto medio visible para no delatar sleepers ni busts
  const estMidPot = Math.round((uncertain.potEstMin + uncertain.potEstMax) / 2);
  prospect.hireCost = calcAcademyPriceByPot(estMidPot);
  // Pre-roll hidden adaptation profile at generation time (anti-save-scum)
  prospect.adaptationSpeed = undefined;
  ensurePlayerAdaptationSpeed(
    prospect,
    `acad|${clubName}|${prospect.n}|${prospect.aim}|${prospect.pot}|${Math.floor(Math.random() * 1e9)}`
  );
  prospect.adaptationPct = ADAPTATION_CONFIG.origins.academy.initPct;
  prospect.adaptationOrigin = "academy";
  prospect.adaptationRevealed = false;
  prospect.adaptationMapsInClub = 0;
  prospect.adaptationMatchesInClub = 0;
  prospect.adaptationWeeksInClub = 0;
  return prospect;
}

export function generateAcademyBatch(
  count: number,
  clubName: string,
  career: ManagerCareerState | null,
  dbTeams: Record<string, Player[]>,
  academiesData: AcademiesJson | null,
  teamMeta: Record<string, TeamMeta>
): ManagerPlayer[] {
  const used = collectUsedNames(career, dbTeams);
  const guaranteed = [
    "Duelista",
    "Iniciador",
    "Controlador",
    "Centinela",
    "Flex",
    "Iniciador/IGL",
    "Duelista/Flex",
    "Controlador/IGL"
  ];
  const batch: ManagerPlayer[] = [];
  for (let i = 0; i < count; i++) {
    batch.push(
      generateAcademyProspect(
        used,
        clubName,
        academiesData,
        teamMeta,
        career?.clubs,
        i < guaranteed.length ? guaranteed[i] : null
      )
    );
  }
  return batch.sort(
    (a, b) =>
      (b.potEstMax ?? b.pot) - (a.potEstMax ?? a.pot) ||
      calcPlayerOvr(b) - calcPlayerOvr(a)
  );
}

export function getPlayerRoleDistance(player: Pick<Player, "r">, targetRole: RoleName): number {
  const parsed = parsePlayerRoles(player.r);
  if (parsed.primary === targetRole || parsed.secondary === targetRole) return 0;
  const d1 = ROLE_DISTANCE[parsed.primary]?.[targetRole] ?? 1;
  const d2 = parsed.secondary ? (ROLE_DISTANCE[parsed.secondary]?.[targetRole] ?? 9) : 9;
  return Math.min(d1, d2);
}

export function getKnownAgentsForPlayer(p: ManagerPlayer): string[] {
  const base = Array.isArray(p._agentPool)
    ? p._agentPool
    : PLAYER_AGENTS[p.n] || FREE_AGENT_DEFAULT_POOLS[p.n] || [];
  const learned = Array.isArray(p.learnedAgents) ? p.learnedAgents : [];
  return Array.from(new Set([...learned, ...base])).filter((a) => Boolean(AGENTS[a]));
}

export function calcLearningWeeks(
  p: ManagerPlayer,
  type: "agent" | "role",
  target: string
): number {
  if (type === "agent") {
    const ag = AGENTS[target];
    if (!ag) return 2;
    if (target === "Hush") {
      const curHush = Math.max(HUSH_MASTERY[p.n] || 0, p._hushMastery || 0);
      if (curHush >= 0.5 && curHush < 0.9) return 2;
      const dist = getPlayerRoleDistance(p, "Duelista");
      return clamp(3 + dist, 3, 4);
    }
    const comp = AGENT_COMPLEXITY[target] || 2;
    const dist = getPlayerRoleDistance(p, ag.role);
    return clamp(comp + dist, 1, 4);
  }

  if (target === "IGL") {
    return p.igl >= 76 ? 2 : p.igl >= 66 ? 3 : 4;
  }
  const dist = getPlayerRoleDistance(p, target as RoleName);
  if (target === "Flex") return 3;
  return clamp(dist === 0 ? 1 : dist === 1 ? 2 : 4, 2, 4);
}

export function syncLearnedPoolsFromCareer(
  career: ManagerCareerState,
  legacyAcademyPools?: Record<string, string[]>
): void {
  const hydratePlayerPool = (p: ManagerPlayer) => {
    const preferred =
      Array.isArray(p._agentPool) && p._agentPool.length
        ? p._agentPool
        : legacyAcademyPools && Array.isArray(legacyAcademyPools[p.n]) && legacyAcademyPools[p.n].length
          ? legacyAcademyPools[p.n]
          : undefined;
    p._agentPool = buildIsolatedAgentPool(
      p.n,
      p.r,
      preferred,
      p.learnedAgents,
      (p._hushMastery || 0) >= 1.0
    );
  };

  for (const cName of Object.keys(career.clubs)) {
    career.clubs[cName].players.forEach(hydratePlayerPool);
  }
  (career.freeAgents || []).forEach(hydratePlayerPool);
  (career.academy || []).forEach(hydratePlayerPool);
  (career.scoutedPool || []).forEach((sp) => hydratePlayerPool(sp.player));
  (career.rookieDraft?.prospects || []).forEach((rp) => hydratePlayerPool(rp.player));
}

export function calcManagerReputation(career: ManagerCareerState | null): number {
  if (!career) return 50;
  const c = career.career;
  const total = c.wins + c.losses;
  const wr = total >= 3 ? c.wins / total : 0.5;
  const wrBonus = total >= 3 ? (wr - 0.5) * 38 : 0;
  const trophyBonus =
    c.regionalTitles * 7 + c.mastersTitles * 14 + c.championsTitles * 24;
  const streakBonus = Math.min(8, Math.max(0, (career.bestStreak || 0) - 2) * 1.5);
  const boardFactor = (career.boardConfidence - 50) * 0.14;
  const objBonus = c.objectiveRepBonus || 0;
  return clamp(Math.round(50 + wrBonus + trophyBonus + streakBonus + boardFactor + objBonus), 12, 99);
}

export function getClubRequiredRep(club: ManagerClub): number {
  const ovr = calcRosterOvr(club.players, club.coach);
  return clamp(Math.round(40 + (ovr - 79) * 3.4), 38, 86);
}

export function getClubPersonality(club: ManagerClub): {
  id: "ambitious" | "seller" | "balanced";
  label: string;
  sellMult: number;
  sellOnPref: number;
} {
  const ovr = calcRosterOvr(club.players, club.coach);
  if (ovr >= 87.5) return { id: "ambitious", label: "Ambicioso", sellMult: 1.16, sellOnPref: 0.7 };
  if (ovr <= 83.5 || club.budget < 180000) {
    return { id: "seller", label: "Vendedor", sellMult: 0.94, sellOnPref: 1.35 };
  }
  return { id: "balanced", label: "Equilibrado", sellMult: 1.04, sellOnPref: 1.0 };
}

export const isTravelWeek = (w: number): boolean =>
  w === 9 || w === 10 || w === 22 || w === 23 || w === 27 || w === 28;

export function getWeekPhaseName(
  w: number,
  season?: number,
  region?: Region,
  isChallengers = false
): string {
  if (isChallengers) {
    const regTag = region ? ` ${region}` : "";
    if (w === 1) return `PRETEMPORADA CHALLENGERS${regTag}`;
    if (w <= 8) return `CHALLENGERS${regTag} SPLIT 1 · J${w - 1}/7`;
    if (w === 9) return `CHALLENGERS${regTag} SPLIT 1 · SEMIFINALES`;
    if (w === 10) return `CHALLENGERS${regTag} SPLIT 1 · GRAN FINAL`;
    if (w <= 13) return `DESCANSO ENTRE SPLITS (MASTERS 1 EN CURSO)`;
    if (w === 14) return `VENTANA DE MITAD DE TEMPORADA`;
    if (w <= 21) return `CHALLENGERS${regTag} SPLIT 2 · J${w - 14}/7`;
    if (w === 22) return `CHALLENGERS${regTag} SPLIT 2 · SEMIFINALES`;
    if (w === 23) return `CHALLENGERS${regTag} SPLIT 2 · GRAN FINAL`;
    if (w <= 27) return `PREPARACIÓN RUMBO A VCT ASCENSION${regTag}`;
    if (w === 28) return `VCT ASCENSION${regTag} · SEMIFINALES`;
    if (w === 29) return `VCT ASCENSION${regTag} · PREVIA GRAN FINAL`;
    if (w === 30) return `VCT ASCENSION${regTag} · GRAN FINAL POR EL ASCENSO`;
    if (w <= 32) return `CIERRE DE CIRCUITO (CHAMPIONS VCT EN CURSO)`;
    return `CIERRE DE TEMPORADA & ASCENSO VCT`;
  }

  const venues = season ? getSeasonVenues(season) : null;
  const regVenue = region ? getRegionalVenue(region) : null;
  const regSuffix = regVenue ? ` · ${regVenue.city.toUpperCase()} (${regVenue.arena.toUpperCase()})` : "";
  const m1Label = venues
    ? `MASTERS ${venues.masters1.city.toUpperCase()} • ${venues.masters1.arena.toUpperCase()}`
    : "VCT MASTERS 1";
  const m2Label = venues
    ? `MASTERS ${venues.masters2.city.toUpperCase()} • ${venues.masters2.arena.toUpperCase()}`
    : "VCT MASTERS 2";
  const chLabel = venues
    ? `CHAMPIONS ${venues.champions.city.toUpperCase()} • ${venues.champions.arena.toUpperCase()}`
    : "VALORANT CHAMPIONS";

  if (w === 1) return "PRETEMPORADA & MERCADO";
  if (w <= 6) return `STAGE 1 · LIGA J${w - 1}/5${regSuffix}`;
  if (w === 7) return `STAGE 1 · SEMIFINALES REGIONALES${regSuffix}`;
  if (w === 8) return `STAGE 1 · GRAN FINAL REGIONAL${regSuffix}`;
  if (w === 9 || w === 10) return `VIAJE Y DESCANSO PRE-${venues ? `MASTERS ${venues.masters1.city.toUpperCase()}` : "MASTERS 1"} (SEM ${w - 8}/2)`;
  if (w <= 13) return `${m1Label} · ${w === 11 ? "CUARTOS" : w === 12 ? "SEMIS" : "GRAN FINAL"}`;
  if (w === 14) return "VENTANA DE MITAD DE TEMPORADA";
  if (w <= 19) return `STAGE 2 · LIGA J${w - 14}/5${regSuffix}`;
  if (w === 20) return `STAGE 2 · SEMIFINALES REGIONALES${regSuffix}`;
  if (w === 21) return `STAGE 2 · GRAN FINAL REGIONAL${regSuffix}`;
  if (w === 22 || w === 23) return `VIAJE Y DESCANSO PRE-${venues ? `MASTERS ${venues.masters2.city.toUpperCase()}` : "MASTERS 2"} (SEM ${w - 21}/2)`;
  if (w <= 26) return `${m2Label} · ${w === 24 ? "CUARTOS" : w === 25 ? "SEMIS" : "GRAN FINAL"}`;
  if (w === 27 || w === 28) return `VIAJE Y DESCANSO PRE-${venues ? `CHAMPIONS ${venues.champions.city.toUpperCase()}` : "CHAMPIONS"} (SEM ${w - 26}/2)`;
  if (w === 29) return `${chLabel} · OCTAVOS (R16)`;
  if (w === 30) return `${chLabel} · CUARTOS`;
  if (w === 31) return `${chLabel} · SEMIFINALES`;
  if (w === 32) return `${chLabel} · GRAN FINAL`;
  return "CIERRE DE TEMPORADA & GALA VCT";
}

const VIRTUAL_BYE = "__BYE__";

export interface BergerRound {
  pairs: Array<[string, string]>;
  byeTeam: string | null;
}

/**
 * Generalized Berger circle round-robin generator supporting both even (6, 8)
 * and odd (7) club leagues across `roundsCount` rounds (default 5).
 * - Zero rematches within the same stage.
 * - For odd team counts, inserts a virtual BYE slot so each club rests at most once.
 */
export function generateBergerSchedule(
  teams: string[],
  roundsCount = 5
): BergerRound[] {
  if (teams.length < 2) return [];
  const slots = teams.slice();
  if (slots.length % 2 === 1) slots.push(VIRTUAL_BYE);

  const n = slots.length;
  const maxUniqueRounds = n - 1;
  const totalRounds = Math.min(roundsCount, maxUniqueRounds);
  const fixed = slots[0];
  const rot = slots.slice(1);
  const rounds: BergerRound[] = [];

  for (let r = 0; r < totalRounds; r++) {
    const pairs: Array<[string, string]> = [];
    let byeTeam: string | null = null;

    const addPair = (a: string, b: string) => {
      if (a === VIRTUAL_BYE) {
        byeTeam = b;
      } else if (b === VIRTUAL_BYE) {
        byeTeam = a;
      } else {
        pairs.push([a, b]);
      }
    };

    // Standard Berger pairings for round r
    addPair(fixed, rot[0]);
    for (let i = 1; i < n / 2; i++) {
      addPair(rot[i], rot[rot.length - i]);
    }

    rounds.push({ pairs, byeTeam });
    const last = rot.pop();
    if (last !== undefined) rot.unshift(last);
  }

  return rounds;
}

function shuffledCopy<T>(arr: T[]): T[] {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}||${b}` : `${b}||${a}`;
}

export function buildRegionalLeagueForStage(
  clubs: Record<string, ManagerClub>,
  userTeam: string,
  season: number,
  stageNum: 1 | 2,
  startWeek: number,
  excludeUserFromVct = false,
  priorStage?: StageSchedule | null
): StageSchedule {
  const userClub = clubs[userTeam];
  const userReg = userClub.reg;
  const vctPool = Object.keys(clubs)
    .filter((t) => !clubs[t].isChallengersClub && (!excludeUserFromVct || t !== userTeam))
    .sort(
      (a, b) =>
        calcRosterOvr(clubs[b].players, clubs[b].coach) -
        calcRosterOvr(clubs[a].players, clubs[a].coach)
    );

  const regionalClubs = vctPool.filter((t) => clubs[t].reg === userReg);
  const leagueTeams: string[] = excludeUserFromVct ? [] : [userTeam];
  regionalClubs
    .filter((t) => t !== userTeam)
    .forEach((t) => {
      if (leagueTeams.length < 8) leagueTeams.push(t);
    });

  let leagueName = `Stage ${stageNum} · VCT ${userReg}`;
  // Solo fusionar si la región aún tiene menos de 4 clubes (compatibilidad previa a Fase 3C)
  if (leagueTeams.length < 4) {
    leagueName = `Stage ${stageNum} · VCT Pacific-Asia`;
    vctPool
      .filter((t) => !leagueTeams.includes(t) && (clubs[t].reg === "CHINA" || clubs[t].reg === "PACIFIC"))
      .forEach((t) => {
        if (leagueTeams.length < 6) leagueTeams.push(t);
      });
  }
  if (leagueTeams.length < 4) {
    vctPool
      .filter((t) => !leagueTeams.includes(t))
      .forEach((t) => {
        if (leagueTeams.length < 6) leagueTeams.push(t);
      });
  }

  // En Stage 2 priorizar cruces no jugados en Stage 1 y dar BYE a clubes que no descansaron en Stage 1
  let chosenRounds: BergerRound[];
  if (priorStage && priorStage.matches.length > 0) {
    const priorPairs = new Set<string>(
      priorStage.matches
        .filter((m) => m.teamA && m.teamB)
        .map((m) => pairKey(m.teamA!, m.teamB!))
    );
    const priorByes = new Set<string>(Object.values(priorStage.byesByWeek || {}));
    const missingByeTeams = leagueTeams.filter((t) => !priorByes.has(t));

    let bestScore = -Infinity;
    let bestRounds = generateBergerSchedule(shuffledCopy(leagueTeams), 5);

    for (let attempt = 0; attempt < 32; attempt++) {
      const candidateOrder = shuffledCopy(leagueTeams);
      // En ligas impares (7 clubes), si colocamos al equipo fijo de Berger entre quienes YA tuvieron BYE
      // en Stage 1, el slot virtual BYE rota principalmente sobre quienes NO descansaron en Stage 1.
      if (leagueTeams.length % 2 === 1 && priorByes.size > 0 && attempt < 16) {
        const hadBye = candidateOrder.filter((t) => priorByes.has(t));
        const noBye = candidateOrder.filter((t) => !priorByes.has(t));
        candidateOrder.splice(0, candidateOrder.length, ...noBye, ...hadBye);
      }
      const rounds = generateBergerSchedule(candidateOrder, 5);
      let freshPairCount = 0;
      let freshByeCount = 0;
      rounds.forEach((rd) => {
        rd.pairs.forEach(([a, b]) => {
          if (!priorPairs.has(pairKey(a, b))) freshPairCount++;
        });
        if (rd.byeTeam && missingByeTeams.includes(rd.byeTeam)) {
          freshByeCount++;
        }
      });
      // Prioridad fuerte a cruces nuevos y a equilibrar descansos entre Stage 1 y Stage 2
      const score = freshPairCount * 4 + freshByeCount * 6;
      if (score > bestScore) {
        bestScore = score;
        bestRounds = rounds;
      }
    }
    chosenRounds = bestRounds;
  } else {
    chosenRounds = generateBergerSchedule(shuffledCopy(leagueTeams), 5);
  }

  const matches: ManagerMatch[] = [];
  const byesByWeek: Record<number, string> = {};
  chosenRounds.forEach((rd, idx) => {
    const w = startWeek + idx;
    if (rd.byeTeam) {
      byesByWeek[w] = rd.byeTeam;
    }
    rd.pairs.forEach(([a, b], mIdx) => {
      matches.push({
        id: `S${season}-ST${stageNum}-W${w}-M${mIdx + 1}`,
        week: w,
        stage: stageNum === 1 ? "stage1_league" : "stage2_league",
        label: `${leagueName} · J${idx + 1}`,
        teamA: a,
        teamB: b,
        fmt: 3,
        played: false,
        scoreA: 0,
        scoreB: 0,
        winner: null,
        mapsLine: ""
      });
    });
  });

  const poWeek = startWeek + 5;
  const msWeek = poWeek + 4;

  const playoffs: ManagerMatch[] = [
    { id: `S${season}-ST${stageNum}-SF1`, week: poWeek, stage: `stage${stageNum}_po`, roundKey: "SF", label: `Stage ${stageNum} Playoffs · Semifinal 1 (1° vs 4°)`, teamA: null, teamB: null, fmt: 3, played: false, scoreA: 0, scoreB: 0, winner: null, mapsLine: "", nextId: `S${season}-ST${stageNum}-GF`, nextSlot: 0 },
    { id: `S${season}-ST${stageNum}-SF2`, week: poWeek, stage: `stage${stageNum}_po`, roundKey: "SF", label: `Stage ${stageNum} Playoffs · Semifinal 2 (2° vs 3°)`, teamA: null, teamB: null, fmt: 3, played: false, scoreA: 0, scoreB: 0, winner: null, mapsLine: "", nextId: `S${season}-ST${stageNum}-GF`, nextSlot: 1 },
    { id: `S${season}-ST${stageNum}-GF`, week: poWeek + 1, stage: `stage${stageNum}_po`, roundKey: "GF", label: `Stage ${stageNum} · Gran Final Regional (Bo5)`, teamA: null, teamB: null, fmt: 5, played: false, scoreA: 0, scoreB: 0, winner: null, mapsLine: "", nextId: null, nextSlot: null }
  ];

  const seasonVenues = getSeasonVenues(season);
  const mVenue = stageNum === 1 ? seasonVenues.masters1 : seasonVenues.masters2;
  const mTitle = `VCT Masters ${mVenue.city}`;

  const masters: ManagerMatch[] = [
    { id: `S${season}-M${stageNum}-QF1`, week: msWeek, stage: `masters${stageNum}`, roundKey: "QF", label: `${mTitle} · Cuartos 1`, teamA: null, teamB: null, fmt: 3, played: false, scoreA: 0, scoreB: 0, winner: null, mapsLine: "", nextId: `S${season}-M${stageNum}-SF1`, nextSlot: 0 },
    { id: `S${season}-M${stageNum}-QF2`, week: msWeek, stage: `masters${stageNum}`, roundKey: "QF", label: `${mTitle} · Cuartos 2`, teamA: null, teamB: null, fmt: 3, played: false, scoreA: 0, scoreB: 0, winner: null, mapsLine: "", nextId: `S${season}-M${stageNum}-SF1`, nextSlot: 1 },
    { id: `S${season}-M${stageNum}-QF3`, week: msWeek, stage: `masters${stageNum}`, roundKey: "QF", label: `${mTitle} · Cuartos 3`, teamA: null, teamB: null, fmt: 3, played: false, scoreA: 0, scoreB: 0, winner: null, mapsLine: "", nextId: `S${season}-M${stageNum}-SF2`, nextSlot: 0 },
    { id: `S${season}-M${stageNum}-QF4`, week: msWeek, stage: `masters${stageNum}`, roundKey: "QF", label: `${mTitle} · Cuartos 4`, teamA: null, teamB: null, fmt: 3, played: false, scoreA: 0, scoreB: 0, winner: null, mapsLine: "", nextId: `S${season}-M${stageNum}-SF2`, nextSlot: 1 },
    { id: `S${season}-M${stageNum}-SF1`, week: msWeek + 1, stage: `masters${stageNum}`, roundKey: "SF", label: `${mTitle} · Semifinal 1`, teamA: null, teamB: null, fmt: 3, played: false, scoreA: 0, scoreB: 0, winner: null, mapsLine: "", nextId: `S${season}-M${stageNum}-GF`, nextSlot: 0 },
    { id: `S${season}-M${stageNum}-SF2`, week: msWeek + 1, stage: `masters${stageNum}`, roundKey: "SF", label: `${mTitle} · Semifinal 2`, teamA: null, teamB: null, fmt: 3, played: false, scoreA: 0, scoreB: 0, winner: null, mapsLine: "", nextId: `S${season}-M${stageNum}-GF`, nextSlot: 1 },
    { id: `S${season}-M${stageNum}-GF`, week: msWeek + 2, stage: `masters${stageNum}`, roundKey: "GF", label: `${mTitle} · Gran Final (Bo5)`, teamA: null, teamB: null, fmt: 5, played: false, scoreA: 0, scoreB: 0, winner: null, mapsLine: "", nextId: null, nextSlot: null }
  ];

  return {
    leagueName,
    leagueTeams,
    matches,
    playoffs,
    masters,
    poSeeded: false,
    mastersSeeded: false,
    regChamp: null,
    mastersChamp: null,
    byesByWeek: Object.keys(byesByWeek).length > 0 ? byesByWeek : undefined
  };
}

export function buildChampionsBracket(seasonYear: number): ManagerMatch[] {
  const chVenue = getSeasonVenues(seasonYear).champions;
  const chTitle = `Champions ${chVenue.city}`;
  const ch: ManagerMatch[] = [];
  for (let i = 1; i <= 8; i++) {
    const qfNum = Math.ceil(i / 2);
    ch.push({
      id: `S${seasonYear}-CH-R16-${i}`,
      week: 29,
      stage: "champions",
      roundKey: "R16",
      label: `${chTitle} · Octavos ${i}`,
      teamA: null,
      teamB: null,
      fmt: 3,
      played: false,
      scoreA: 0,
      scoreB: 0,
      winner: null,
      mapsLine: "",
      nextId: `S${seasonYear}-CH-QF-${qfNum}`,
      nextSlot: ((i - 1) % 2) as 0 | 1
    });
  }
  for (let i = 1; i <= 4; i++) {
    const sfNum = Math.ceil(i / 2);
    ch.push({
      id: `S${seasonYear}-CH-QF-${i}`,
      week: 30,
      stage: "champions",
      roundKey: "QF",
      label: `${chTitle} · Cuartos ${i}`,
      teamA: null,
      teamB: null,
      fmt: 3,
      played: false,
      scoreA: 0,
      scoreB: 0,
      winner: null,
      mapsLine: "",
      nextId: `S${seasonYear}-CH-SF-${sfNum}`,
      nextSlot: ((i - 1) % 2) as 0 | 1
    });
  }
  ch.push(
    { id: `S${seasonYear}-CH-SF-1`, week: 31, stage: "champions", roundKey: "SF", label: `${chTitle} · Semifinal 1`, teamA: null, teamB: null, fmt: 3, played: false, scoreA: 0, scoreB: 0, winner: null, mapsLine: "", nextId: `S${seasonYear}-CH-GF`, nextSlot: 0 },
    { id: `S${seasonYear}-CH-SF-2`, week: 31, stage: "champions", roundKey: "SF", label: `${chTitle} · Semifinal 2`, teamA: null, teamB: null, fmt: 3, played: false, scoreA: 0, scoreB: 0, winner: null, mapsLine: "", nextId: `S${seasonYear}-CH-GF`, nextSlot: 1 },
    { id: `S${seasonYear}-CH-GF`, week: 32, stage: "champions", roundKey: "GF", label: `CHAMPIONS ${chVenue.city.toUpperCase()} • ${chVenue.arena.toUpperCase()} · GRAN FINAL (Bo5)`, teamA: null, teamB: null, fmt: 5, played: false, scoreA: 0, scoreB: 0, winner: null, mapsLine: "", nextId: null, nextSlot: null }
  );
  return ch;
}

export function getBoardExpectationByOvr(ovr: number): BoardExpectationConfig {
  if (ovr >= 87) return BOARD_EXPECTATIONS.giant;
  if (ovr >= 84) return BOARD_EXPECTATIONS.contender;
  return BOARD_EXPECTATIONS.rebuild;
}

export function buildSeasonObjective(ovr: number): SeasonObjectiveState {
  const cfg = getBoardExpectationByOvr(ovr);
  return {
    id: cfg.legacyId,
    tier: cfg.tier,
    tierLabel: cfg.tierLabel,
    shortLabel: cfg.shortLabel,
    label: cfg.label,
    rewardBudget: cfg.rewardBudget,
    rewardRep: cfg.rewardRep,
    rewarded: false,
    meetingTriggered: false,
    meetingResolved: false,
    academyStarterPromoted: false,
    missedInternationalsNotified: []
  };
}

export interface ObjectiveCriterion {
  label: string;
  done: boolean;
  failed: boolean;
  detail: string;
}

export interface ObjectiveEvaluation {
  tier: BoardTierId;
  tierLabel: string;
  shortLabel: string;
  label: string;
  status: ObjectiveStatusId;
  statusLabel: string;
  summary: string;
  criteria: ObjectiveCriterion[];
  canTriggerEarlyReward: boolean;
  failedAfterStage2: boolean;
  failedSeasonFinal: boolean;
  giantNoTitle: boolean;
  failureReason: string;
}

function isEliminatedInBracket(matches: ManagerMatch[], teamName: string): boolean {
  return matches.some(
    (m) =>
      m.played &&
      (m.teamA === teamName || m.teamB === teamName) &&
      m.winner !== null &&
      m.winner !== teamName
  );
}

export function evaluateSeasonObjective(M: ManagerCareerState): ObjectiveEvaluation {
  const club = M.clubs[M.userTeam];
  const sc = M.schedule;

  // Dedicated objective evaluation when competing in Challengers / Ascension
  if (M.customClub?.isCustomClub && M.customClub.division === "challengers" && sc.challengers) {
    const ch = sc.challengers;
    const playedPO1 =
      ch.split1.poSeeded &&
      ch.split1.playoffs.some((m) => m.teamA === M.userTeam || m.teamB === M.userTeam);
    const playedPO2 =
      ch.split2.poSeeded &&
      ch.split2.playoffs.some((m) => m.teamA === M.userTeam || m.teamB === M.userTeam);
    const playedAnyPO = playedPO1 || playedPO2;
    const inAscension =
      ch.ascensionSeeded &&
      ch.ascension.some((m) => m.teamA === M.userTeam || m.teamB === M.userTeam);
    const wonAscension = ch.ascensionChamp === M.userTeam;
    const cashPositive = club.budget >= 0;

    const poFailed = ch.split1.poSeeded && ch.split2.poSeeded && !playedAnyPO;
    const completed = wonAscension || (playedAnyPO && inAscension && cashPositive);
    const failedAtClose = M.week >= 33 && !playedAnyPO;
    const failed = poFailed || failedAtClose;
    const atRisk = !completed && !failed && (!cashPositive || (ch.split1.poSeeded && !playedPO1));

    const status: ObjectiveStatusId = completed
      ? "completed"
      : failed
        ? "failed"
        : atRisk
          ? "at_risk"
          : "on_track";

    return {
      tier: "rebuild",
      tierLabel: `CHALLENGERS ${ch.region}`,
      shortLabel: "Playoffs Challengers y pelear VCT Ascension",
      label: `Clasificar a Playoffs de Challengers ${ch.region}, mantener caja positiva y competir en VCT Ascension`,
      status,
      statusLabel:
        status === "completed"
          ? "CUMPLIDO"
          : status === "failed"
            ? "FALLADO"
            : status === "at_risk"
              ? "EN RIESGO"
              : "EN CAMINO",
      summary: wonAscension
        ? `¡ASCENSO LOGRADO! ${M.userTeam} conquistó VCT Ascension ${ch.region} y sube a VCT.`
        : completed
          ? "Gran temporada Challengers: clasificación a VCT Ascension y finanzas sanas."
          : failed
            ? "No se alcanzó el Top 4 de Challengers en ninguno de los dos Splits."
            : atRisk
              ? "Revisa la caja o aprieta en el Split 2 para entrar en Playoffs y sumar puntos Ascension."
              : "Proyecto en marcha rumbo a los Playoffs de Challengers y VCT Ascension.",
      criteria: [
        {
          label: "Clasificar a Playoffs de Challengers (Split 1 o Split 2)",
          done: playedAnyPO,
          failed: poFailed,
          detail: playedAnyPO
            ? playedPO1 && playedPO2
              ? "Split 1 y Split 2"
              : playedPO1
                ? "Split 1 cumplido"
                : "Split 2 cumplido"
            : poFailed
              ? "Fuera del Top 4"
              : "Top 4 regional"
        },
        {
          label: "Clasificar al Bracket de VCT Ascension (Top 4 anual)",
          done: inAscension || wonAscension,
          failed: ch.ascensionSeeded && !inAscension,
          detail: wonAscension
            ? "CAMPEÓN ASCENSION"
            : inAscension
              ? "En carrera por el ascenso"
              : ch.ascensionSeeded
                ? "Fuera de Ascension"
                : "Se define en Sem 24"
        },
        {
          label: "Mantener caja saludable (>= $0)",
          done: cashPositive,
          failed: !cashPositive && M.week >= 33,
          detail: fmtMoney(club.budget)
        }
      ],
      canTriggerEarlyReward: completed && !(sc.objective?.rewarded),
      failedAfterStage2: false,
      failedSeasonFinal: failed,
      giantNoTitle: false,
      failureReason: "No se lograron los Playoffs de Challengers esta temporada."
    };
  }

  const obj = sc.objective || buildSeasonObjective(calcRosterOvr(club.players, club.coach));
  const tier = obj.tier || getBoardExpectationByOvr(calcRosterOvr(club.players, club.coach)).tier;

  const seasonTitles = M.trophies.filter((t) => t.season === M.season && t.club === M.userTeam);
  const wonAnyTitle = seasonTitles.length > 0;
  const wonRegTitle = sc.stage1.regChamp === M.userTeam || sc.stage2.regChamp === M.userTeam;

  const playedPO1 =
    sc.stage1.poSeeded &&
    sc.stage1.playoffs.some((m) => m.teamA === M.userTeam || m.teamB === M.userTeam);
  const playedPO2 =
    sc.stage2.poSeeded &&
    sc.stage2.playoffs.some((m) => m.teamA === M.userTeam || m.teamB === M.userTeam);
  const playedAnyPO = playedPO1 || playedPO2;

  const inMasters1 =
    sc.stage1.mastersSeeded &&
    sc.stage1.masters.some((m) => m.teamA === M.userTeam || m.teamB === M.userTeam);
  const missedMasters1 = sc.stage1.mastersSeeded && !inMasters1;

  const inMasters2 =
    sc.stage2.mastersSeeded &&
    sc.stage2.masters.some((m) => m.teamA === M.userTeam || m.teamB === M.userTeam);
  const missedMasters2 = sc.stage2.mastersSeeded && !inMasters2;

  const inChampions =
    sc.championsSeeded &&
    sc.champions.some((m) => m.teamA === M.userTeam || m.teamB === M.userTeam);
  const missedChampions = sc.championsSeeded && !inChampions;

  const reachedChampionsTop4 = sc.champions.some(
    (m) => m.roundKey === "SF" && (m.teamA === M.userTeam || m.teamB === M.userTeam)
  );
  const eliminatedBeforeChTop4 =
    missedChampions ||
    sc.champions.some(
      (m) =>
        (m.roundKey === "R16" || m.roundKey === "QF") &&
        m.played &&
        (m.teamA === M.userTeam || m.teamB === M.userTeam) &&
        m.winner !== M.userTeam
    );

  const aliveS1Reg =
    !sc.stage1.regChamp && (!sc.stage1.poSeeded || (playedPO1 && !isEliminatedInBracket(sc.stage1.playoffs, M.userTeam)));
  const aliveM1 =
    !sc.stage1.mastersChamp && (!sc.stage1.mastersSeeded || (inMasters1 && !isEliminatedInBracket(sc.stage1.masters, M.userTeam)));
  const aliveS2Reg =
    !sc.stage2.regChamp && (!sc.stage2.poSeeded || (playedPO2 && !isEliminatedInBracket(sc.stage2.playoffs, M.userTeam)));
  const aliveM2 =
    !sc.stage2.mastersChamp && (!sc.stage2.mastersSeeded || (inMasters2 && !isEliminatedInBracket(sc.stage2.masters, M.userTeam)));
  const aliveCh =
    !sc.championsChamp && (!sc.championsSeeded || (inChampions && !isEliminatedInBracket(sc.champions, M.userTeam)));

  const canStillWinTitle = wonAnyTitle || aliveS1Reg || aliveM1 || aliveS2Reg || aliveM2 || aliveCh;

  const hasAcademyStarterNow = club.players.some(
    (p) => p.isAcademy && !p.sub && !(p.injuredWeeks > 0)
  );
  const academyStarterDone = Boolean(obj.academyStarterPromoted || hasAcademyStarterNow);
  const cashPositive = club.budget >= 0;

  if (tier === "giant") {
    const titleFailed = !wonAnyTitle && !canStillWinTitle;
    const top4Failed = !reachedChampionsTop4 && eliminatedBeforeChTop4;
    const completed = wonAnyTitle && reachedChampionsTop4;
    const failed = titleFailed || top4Failed;
    const atRisk =
      !completed &&
      !failed &&
      ((M.week >= 14 && !wonAnyTitle) ||
        missedMasters1 ||
        missedMasters2 ||
        (sc.stage2.mastersSeeded && !wonAnyTitle && !inMasters2) ||
        M.boardConfidence <= 15);

    const status: ObjectiveStatusId = completed
      ? "completed"
      : failed
        ? "failed"
        : atRisk
          ? "at_risk"
          : "on_track";

    const criteria: ObjectiveCriterion[] = [
      {
        label: "Ganar al menos 1 título (Regional / Masters / Champions)",
        done: wonAnyTitle,
        failed: titleFailed,
        detail: wonAnyTitle
          ? `${seasonTitles.length} trofeo(s) esta temporada`
          : titleFailed
            ? "Sin títulos en toda la campaña"
            : "Pendiente de levantar copa"
      },
      {
        label: "Alcanzar Top 4 en VALORANT Champions",
        done: reachedChampionsTop4,
        failed: top4Failed,
        detail: reachedChampionsTop4
          ? "Semifinales alcanzadas"
          : top4Failed
            ? missedChampions
              ? "No clasificó a Champions"
              : "Eliminado antes de Semifinales"
            : inChampions
              ? "En carrera en Champions"
              : "Clasificación pendiente (Sem 26)"
      }
    ];

    const failureReason = !wonAnyTitle
      ? "Cerraste el ciclo sin levantar ningún título oficial."
      : "No alcanzaste el Top 4 en VALORANT Champions.";

    return {
      tier,
      tierLabel: obj.tierLabel,
      shortLabel: obj.shortLabel,
      label: obj.label,
      status,
      statusLabel:
        status === "completed"
          ? "CUMPLIDO"
          : status === "failed"
            ? "FALLADO"
            : status === "at_risk"
              ? "EN RIESGO"
              : "EN CAMINO",
      summary: completed
        ? "Misión de gigante superada con autoridad."
        : failed
          ? failureReason
          : atRisk
            ? "Presión máxima: sin margen de error en los torneos restantes."
            : "En carrera por el título y las semifinales de Champions.",
      criteria,
      canTriggerEarlyReward: completed && !obj.rewarded,
      failedAfterStage2: false,
      failedSeasonFinal: failed,
      giantNoTitle: !wonAnyTitle && (titleFailed || M.week >= 33 || (top4Failed && !canStillWinTitle)),
      failureReason
    };
  }

  if (tier === "contender") {
    const intlRouteDone = inMasters1 && inMasters2 && inChampions;
    const completed = wonRegTitle || intlRouteDone;
    const regClosed = Boolean(sc.stage1.regChamp && sc.stage2.regChamp);
    const failedAfterStage2 = !completed && regClosed && (missedMasters1 || missedMasters2);
    const failed = failedAfterStage2 || (!completed && missedChampions && regClosed);
    const atRisk =
      !completed &&
      !failed &&
      (missedMasters1 || missedMasters2 || (sc.stage2.poSeeded && !playedPO2 && !wonRegTitle));

    const status: ObjectiveStatusId = completed
      ? "completed"
      : failed
        ? "failed"
        : atRisk
          ? "at_risk"
          : "on_track";

    const criteria: ObjectiveCriterion[] = [
      {
        label: "Clasificar a Masters 1 y Masters 2",
        done: inMasters1 && inMasters2,
        failed: !wonRegTitle && (missedMasters1 || missedMasters2),
        detail: `${inMasters1 ? "M1 OK" : missedMasters1 ? "M1 FALLO" : "M1 PEND"} · ${
          inMasters2 ? "M2 OK" : missedMasters2 ? "M2 FALLO" : "M2 PEND"
        }`
      },
      {
        label: "Clasificar a VALORANT Champions",
        done: inChampions,
        failed: !wonRegTitle && missedChampions,
        detail: inChampions ? "Top 16 asegurado" : missedChampions ? "Fuera del Top 16" : "Por definir (Sem 26)"
      },
      {
        label: "Alternativa directa: Ganar Liga Regional (Stage 1 o 2)",
        done: wonRegTitle,
        failed: regClosed && !wonRegTitle,
        detail: wonRegTitle ? "Campeón Regional" : regClosed ? "Sin título regional" : "En disputa"
      }
    ];

    const failureReason = missedChampions
      ? "Quedaste fuera de VALORANT Champions y sin título regional."
      : "Perdiste plaza en Masters y no lograste salvar la temporada ganando el Stage 2 regional.";

    return {
      tier,
      tierLabel: obj.tierLabel,
      shortLabel: obj.shortLabel,
      label: obj.label,
      status,
      statusLabel:
        status === "completed"
          ? "CUMPLIDO"
          : status === "failed"
            ? "FALLADO"
            : status === "at_risk"
              ? "EN RIESGO"
              : "EN CAMINO",
      summary: completed
        ? wonRegTitle
          ? "Título regional conseguido: objetivo asegurado antes de tiempo."
          : "Presencia perfecta en los 2 Masters y Champions."
        : failed
          ? failureReason
          : atRisk
            ? "Te quedaste fuera de un Masters: necesitas ganar el Stage 2 regional."
            : "Ruta internacional y regional abierta.",
      criteria,
      canTriggerEarlyReward: completed && !obj.rewarded,
      failedAfterStage2,
      failedSeasonFinal: failed,
      giantNoTitle: false,
      failureReason
    };
  }

  // tier === "rebuild" (OVR < 84)
  const poFailed = sc.stage1.poSeeded && sc.stage2.poSeeded && !playedAnyPO;
  const completed = playedAnyPO && cashPositive && academyStarterDone;
  const failedAfterStage2 = poFailed && sc.stage2.mastersSeeded;
  const failedAtClose = M.week >= 33 && !completed;
  const failed = poFailed || failedAtClose;
  const atRisk =
    !completed &&
    !failed &&
    (!cashPositive ||
      (sc.stage1.poSeeded && !playedPO1) ||
      (M.week >= 16 && !academyStarterDone));

  const status: ObjectiveStatusId = completed
    ? "completed"
    : failed
      ? "failed"
      : atRisk
        ? "at_risk"
        : "on_track";

  const criteria: ObjectiveCriterion[] = [
    {
      label: "Clasificar a Playoffs Regionales (Stage 1 o Stage 2)",
      done: playedAnyPO,
      failed: poFailed,
      detail: playedAnyPO
        ? playedPO1 && playedPO2
          ? "Stage 1 y Stage 2"
          : playedPO1
            ? "Stage 1 cumplido"
            : "Stage 2 cumplido"
        : poFailed
          ? "Sin Playoffs en todo el año"
          : "En lucha por Top 4"
    },
    {
      label: "Mantener saldo positivo en caja (>= $0)",
      done: cashPositive,
      failed: !cashPositive && M.week >= 33,
      detail: fmtMoney(club.budget)
    },
    {
      label: "Subir al menos 1 jugador de Academia al quinteto titular",
      done: academyStarterDone,
      failed: !academyStarterDone && M.week >= 33,
      detail: academyStarterDone
        ? "Canterano consolidado en el 5 titular"
        : "Alinea a un juvenil de Academia en Plantilla"
    }
  ];

  const missingParts: string[] = [];
  if (!playedAnyPO) missingParts.push("sin Playoffs regionales");
  if (!cashPositive) missingParts.push("caja en déficit");
  if (!academyStarterDone) missingParts.push("sin promover titular de Academia");
  const failureReason = `Proyecto incompleto: ${missingParts.join(", ")}.`;

  return {
    tier,
    tierLabel: obj.tierLabel,
    shortLabel: obj.shortLabel,
    label: obj.label,
    status,
    statusLabel:
      status === "completed"
        ? "CUMPLIDO"
        : status === "failed"
          ? "FALLADO"
          : status === "at_risk"
            ? "EN RIESGO"
            : "EN CAMINO",
    summary: completed
      ? "Reconstrucción ejemplar: objetivo cumplido."
      : failed
        ? failureReason
        : atRisk
          ? "Revisa caja, alineación de canterano o clasificación a Playoffs."
          : "Crecimiento estable rumbo a las metas del proyecto.",
    criteria,
    canTriggerEarlyReward: completed && !obj.rewarded,
    failedAfterStage2,
    failedSeasonFinal: failedAtClose || failedAfterStage2,
    giantNoTitle: false,
    failureReason
  };
}

export function buildFullYearSchedule(
  clubs: Record<string, ManagerClub>,
  userTeam: string,
  seasonYear: number,
  options?: {
    isChallengers?: boolean;
    challengersSchedule?: import("./types.ts").ChallengersSchedule | null;
  }
): SeasonSchedule {
  const isChallengers = Boolean(options?.isChallengers);
  const vctPoints: Record<string, number> = {};
  for (const c of Object.keys(clubs)) {
    if (!clubs[c].isChallengersClub && (!isChallengers || c !== userTeam)) {
      vctPoints[c] = 0;
    }
  }

  const st1 = buildRegionalLeagueForStage(clubs, userTeam, seasonYear, 1, 2, isChallengers);
  const st2 = buildRegionalLeagueForStage(clubs, userTeam, seasonYear, 2, 15, isChallengers, st1);
  const champions = buildChampionsBracket(seasonYear);

  const myOvr = calcRosterOvr(clubs[userTeam].players, clubs[userTeam].coach);
  const objective = isChallengers
    ? {
        id: "playoffs" as const,
        tier: "rebuild" as const,
        tierLabel: `CHALLENGERS ${clubs[userTeam].reg}`,
        shortLabel: "Playoffs Challengers y VCT Ascension",
        label: `Clasificar a Playoffs de Challengers ${clubs[userTeam].reg} y pelear por VCT Ascension`,
        rewardBudget: 75000,
        rewardRep: 8,
        rewarded: false,
        meetingTriggered: false,
        meetingResolved: false,
        academyStarterPromoted: true,
        missedInternationalsNotified: []
      }
    : buildSeasonObjective(myOvr);

  return {
    vctPoints,
    stage1: st1,
    stage2: st2,
    champions,
    championsSeeded: false,
    championsChamp: null,
    objective,
    seasonClosed: false,
    challengers: options?.challengersSchedule ?? null
  };
}

export function getMatchesForWeek(sc: SeasonSchedule, w: number): ManagerMatch[] {
  const ch = sc.challengers;
  return [
    ...(ch ? ch.split1.matches.filter((m) => m.week === w) : []),
    ...(ch ? ch.split1.playoffs.filter((m) => m.week === w && m.teamA && m.teamB) : []),
    ...(ch ? ch.split2.matches.filter((m) => m.week === w) : []),
    ...(ch ? ch.split2.playoffs.filter((m) => m.week === w && m.teamA && m.teamB) : []),
    ...(ch ? ch.ascension.filter((m) => m.week === w && m.teamA && m.teamB) : []),
    ...sc.stage1.matches.filter((m) => m.week === w),
    ...sc.stage1.playoffs.filter((m) => m.week === w && m.teamA && m.teamB),
    ...sc.stage1.masters.filter((m) => m.week === w && m.teamA && m.teamB),
    ...sc.stage2.matches.filter((m) => m.week === w),
    ...sc.stage2.playoffs.filter((m) => m.week === w && m.teamA && m.teamB),
    ...sc.stage2.masters.filter((m) => m.week === w && m.teamA && m.teamB),
    ...sc.champions.filter((m) => m.week === w && m.teamA && m.teamB)
  ];
}

export interface UserByeInfo {
  stageNum: 1 | 2;
  leagueName: string;
  roundNum: number;
  weekMatchesCount: number;
}

/**
 * Returns BYE info if `clubName` is part of an odd-team regional VCT league
 * (e.g., 7-team VCT Pacific) and rests during `week`.
 */
export function getUserByeInfoForWeek(
  sc: SeasonSchedule,
  clubName: string,
  week: number
): UserByeInfo | null {
  const checks: Array<{ stageNum: 1 | 2; stage: StageSchedule; startWeek: number }> = [
    { stageNum: 1, stage: sc.stage1, startWeek: 2 },
    { stageNum: 2, stage: sc.stage2, startWeek: 15 }
  ];
  for (const { stageNum, stage, startWeek } of checks) {
    if (week < startWeek || week > startWeek + 4) continue;
    if (!stage.leagueTeams.includes(clubName)) continue;
    const weekStageMatches = stage.matches.filter((m) => m.week === week);
    if (weekStageMatches.length === 0) continue;
    const isExplicitBye = stage.byesByWeek?.[week] === clubName;
    const hasMatchThisWeek = weekStageMatches.some(
      (m) => m.teamA === clubName || m.teamB === clubName
    );
    if (isExplicitBye || !hasMatchThisWeek) {
      return {
        stageNum,
        leagueName: stage.leagueName,
        roundNum: week - startWeek + 1,
        weekMatchesCount: weekStageMatches.length
      };
    }
  }
  return null;
}

export interface StageStandingRow {
  team: string;
  pj: number;
  g: number;
  p: number;
  mw: number;
  ml: number;
  pts: number;
  winPct: number;
  mapDiff: number;
  hasBye?: boolean;
}

/**
 * Deterministic regional standings supporting 6, 7 (with BYEs), and 8 clubs:
 * 1) Win% (W / PJ; unbeaten 0-0 BYE club ranks neutral 0.50 above 0-1 in Round 1)
 * 2) Direct Head-to-Head (H2H) within tied Win% groups (2-way direct winner or mini-table)
 * 3) Map Difference (mw - ml)
 * 4) Relative Map Difference ((mw - ml) / PJ) for uneven games played
 * 5) Total Wins (g)
 * 6) Club OVR -> alphabetical team name (100% deterministic)
 */
export function computeStageStandings(
  stageObj: StageSchedule,
  clubs: Record<string, ManagerClub>
): StageStandingRow[] {
  const byeTeams = new Set<string>(Object.values(stageObj.byesByWeek || {}));
  const tbl: Record<string, StageStandingRow> = {};
  stageObj.leagueTeams.forEach((t) => {
    tbl[t] = {
      team: t,
      pj: 0,
      g: 0,
      p: 0,
      mw: 0,
      ml: 0,
      pts: 0,
      winPct: 0,
      mapDiff: 0,
      hasBye: byeTeams.has(t)
    };
  });

  const playedMatches = stageObj.matches.filter((m) => m.played && m.teamA && m.teamB);
  playedMatches.forEach((m) => {
    const a = tbl[m.teamA!];
    const b = tbl[m.teamB!];
    if (!a || !b) return;
    a.pj++;
    b.pj++;
    a.mw += m.scoreA;
    a.ml += m.scoreB;
    b.mw += m.scoreB;
    b.ml += m.scoreA;
    if (m.winner === m.teamA) {
      a.g++;
      a.pts += 3;
      b.p++;
    } else {
      b.g++;
      b.pts += 3;
      a.p++;
    }
  });

  const rows = Object.values(tbl);
  const anyPlayed = playedMatches.length > 0;
  rows.forEach((r) => {
    r.winPct = r.pj > 0 ? r.g / r.pj : 0;
    r.mapDiff = r.mw - r.ml;
  });

  const effWinPct = (r: StageStandingRow): number => {
    if (r.pj > 0) return r.g / r.pj;
    return anyPlayed ? 0.5 : 0;
  };

  // Precompute H2H mini-tables strictly within each identical effWinPct tie group
  const groupsByPct = new Map<string, StageStandingRow[]>();
  rows.forEach((r) => {
    const key = effWinPct(r).toFixed(6);
    const list = groupsByPct.get(key) || [];
    list.push(r);
    groupsByPct.set(key, list);
  });

  const h2hGroupStats: Record<
    string,
    { played: number; wins: number; mapDiff: number; validForGroup: boolean }
  > = {};

  groupsByPct.forEach((group) => {
    if (group.length < 2) return;
    const memberSet = new Set(group.map((r) => r.team));
    const local: Record<string, { played: number; wins: number; mapDiff: number }> = {};
    group.forEach((r) => {
      local[r.team] = { played: 0, wins: 0, mapDiff: 0 };
    });

    playedMatches.forEach((m) => {
      if (!m.teamA || !m.teamB) return;
      if (!memberSet.has(m.teamA) || !memberSet.has(m.teamB)) return;
      local[m.teamA].played++;
      local[m.teamB].played++;
      local[m.teamA].mapDiff += m.scoreA - m.scoreB;
      local[m.teamB].mapDiff += m.scoreB - m.scoreA;
      if (m.winner === m.teamA) local[m.teamA].wins++;
      else if (m.winner === m.teamB) local[m.teamB].wins++;
    });

    // Apply mini-table H2H only when every team in the tied subset played at least 1 mutual match
    const allHaveMutual = group.every((r) => local[r.team].played > 0);
    group.forEach((r) => {
      h2hGroupStats[r.team] = {
        ...local[r.team],
        validForGroup: allHaveMutual
      };
    });
  });

  // Direct pairwise H2H lookup for 2-team comparisons (even inside larger partial-H2H groups)
  const directH2H = (teamA: string, teamB: string): number => {
    let diff = 0;
    for (const m of playedMatches) {
      if (m.teamA === teamA && m.teamB === teamB) {
        diff += m.winner === teamA ? 1 : -1;
      } else if (m.teamA === teamB && m.teamB === teamA) {
        diff += m.winner === teamA ? 1 : -1;
      }
    }
    return diff;
  };

  const getClubOvrSafe = (teamName: string): number => {
    const c = clubs[teamName];
    return c ? calcRosterOvr(c.players, c.coach) : 75;
  };

  return rows.sort((x, y) => {
    // 1. Win%
    const wpDiff = effWinPct(y) - effWinPct(x);
    if (Math.abs(wpDiff) > 1e-9) return wpDiff;

    // 2. Head-to-Head (mini-table for complete tie groups, or direct H2H for 2-team ties)
    const hx = h2hGroupStats[x.team];
    const hy = h2hGroupStats[y.team];
    if (hx?.validForGroup && hy?.validForGroup) {
      const h2hPctDiff = hy.wins / hy.played - hx.wins / hx.played;
      if (Math.abs(h2hPctDiff) > 1e-9) return h2hPctDiff;
      if (hy.mapDiff !== hx.mapDiff) return hy.mapDiff - hx.mapDiff;
    } else {
      const groupKey = effWinPct(x).toFixed(6);
      if ((groupsByPct.get(groupKey)?.length || 0) === 2) {
        const direct = directH2H(y.team, x.team);
        if (direct !== 0) return direct;
      }
    }

    // 3. Map Difference
    if (y.mapDiff !== x.mapDiff) return y.mapDiff - x.mapDiff;

    // 4. Relative Map Difference (when games played differ due to BYE)
    const relY = y.pj > 0 ? y.mapDiff / y.pj : 0;
    const relX = x.pj > 0 ? x.mapDiff / x.pj : 0;
    if (Math.abs(relY - relX) > 1e-9) return relY - relX;

    // 5. Total Wins
    if (y.g !== x.g) return y.g - x.g;

    // 6. Club OVR -> alphabetical (100% deterministic)
    const ovrDiff = getClubOvrSafe(y.team) - getClubOvrSafe(x.team);
    if (Math.abs(ovrDiff) > 1e-9) return ovrDiff;
    return x.team.localeCompare(y.team);
  });
}

const VCT_REGIONS: Region[] = ["AMERICAS", "EMEA", "PACIFIC", "CHINA"];

/**
 * Selects balanced Masters qualifiers: 2 per region (2 AMER + 2 EMEA + 2 PAC + 2 CHINA = 8),
 * and produces 4 Quarterfinal pairings with zero intra-region first-round clashes.
 */
export function selectBalancedMastersSeedings(
  clubs: Record<string, ManagerClub>,
  vctPoints: Record<string, number>,
  userReg: Region,
  regChamp: string,
  regRunnerUp: string,
  isVctEligible: (teamName: string) => boolean,
  jitterScale = 2.0
): { qualifiers: string[]; qfPairs: Array<[string, string]> } {
  const byRegion: Record<Region, string[]> = {
    AMERICAS: [],
    EMEA: [],
    PACIFIC: [],
    CHINA: []
  };

  byRegion[userReg] = [regChamp, regRunnerUp];
  const used = new Set<string>([regChamp, regRunnerUp]);

  const scoreClub = (t: string): number => {
    const c = clubs[t];
    const ovr = c ? calcRosterOvr(c.players, c.coach) : 78;
    const pts = vctPoints[t] || 0;
    const jitter = jitterScale > 0 ? Math.random() * jitterScale : 0;
    return pts * 1.35 + ovr + jitter;
  };

  for (const reg of VCT_REGIONS) {
    if (reg === userReg) continue;
    const candidates = Object.keys(clubs)
      .filter((t) => isVctEligible(t) && clubs[t].reg === reg && !used.has(t))
      .map((t) => ({ t, score: scoreClub(t) }))
      .sort((a, b) => b.score - a.score)
      .map((x) => x.t);

    for (const c of candidates) {
      if (byRegion[reg].length < 2) {
        byRegion[reg].push(c);
        used.add(c);
      }
    }
  }

  // Fallback top-up if any region had <2 eligible clubs
  const remaining = Object.keys(clubs)
    .filter((t) => isVctEligible(t) && !used.has(t))
    .map((t) => ({ t, score: scoreClub(t) }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.t);

  for (const reg of VCT_REGIONS) {
    while (byRegion[reg].length < 2 && remaining.length > 0) {
      const next = remaining.shift()!;
      byRegion[reg].push(next);
      used.add(next);
    }
  }

  const orderedRegions: Region[] = [
    userReg,
    ...VCT_REGIONS.filter((r) => r !== userReg)
  ];

  // Cross-region Quarterfinals: Reg[i]#1 vs Reg[(i+1)%4]#2 (0 intra-region QF clashes)
  const seed1 = orderedRegions.map((r) => byRegion[r][0]);
  const seed2 = orderedRegions.map((r) => byRegion[r][1]);
  const qfPairs: Array<[string, string]> = [
    [seed1[0], seed2[1]],
    [seed1[2], seed2[3]],
    [seed1[1], seed2[2]],
    [seed1[3], seed2[0]]
  ];

  const qualifiers = [...seed1, ...seed2].filter(Boolean);
  return { qualifiers, qfPairs };
}

/**
 * Selects balanced VALORANT Champions qualifiers: 4 per region (4 AMER + 4 EMEA + 4 PAC + 4 CHINA = 16),
 * locking guaranteed tournament champions first and filling remaining regional quotas by VCT Points -> OVR.
 * Generates 8 cross-region R16 pairings (#1 vs other #4, #2 vs other #3) with zero R16 civil wars.
 */
export function selectBalancedChampionsSeedings(
  clubs: Record<string, ManagerClub>,
  vctPoints: Record<string, number>,
  guaranteedChamps: string[],
  isVctEligible: (teamName: string) => boolean
): { qualifiers: string[]; r16Pairs: Array<[string, string]> } {
  const byRegion: Record<Region, string[]> = {
    AMERICAS: [],
    EMEA: [],
    PACIFIC: [],
    CHINA: []
  };
  const used = new Set<string>();

  const sortByStanding = (a: string, b: string): number => {
    const ptsDiff = (vctPoints[b] || 0) - (vctPoints[a] || 0);
    if (ptsDiff !== 0) return ptsDiff;
    const ovrDiff =
      calcRosterOvr(clubs[b].players, clubs[b].coach) -
      calcRosterOvr(clubs[a].players, clubs[a].coach);
    if (Math.abs(ovrDiff) > 1e-9) return ovrDiff;
    return a.localeCompare(b);
  };

  // 1. Lock guaranteed champions into their home region quota first
  for (const champ of guaranteedChamps) {
    if (!clubs[champ] || !isVctEligible(champ) || used.has(champ)) continue;
    const reg = clubs[champ].reg;
    if (byRegion[reg].length < 4) {
      byRegion[reg].push(champ);
      used.add(champ);
    }
  }

  // 2. Fill each region up to 4 qualifiers by VCT Points -> OVR
  for (const reg of VCT_REGIONS) {
    const regRanked = Object.keys(clubs)
      .filter((c) => isVctEligible(c) && clubs[c].reg === reg && !used.has(c))
      .sort(sortByStanding);
    for (const c of regRanked) {
      if (byRegion[reg].length < 4) {
        byRegion[reg].push(c);
        used.add(c);
      }
    }
    // Order the 4 seeds within each region (guaranteed champs stay top if tied, otherwise VCT Points -> OVR)
    byRegion[reg].sort(sortByStanding);
  }

  // 3. Fallback top-up if a region temporarily has <4 clubs (e.g. 21-club DB prior to Phase 3C)
  const fallbackPool = Object.keys(clubs)
    .filter((c) => isVctEligible(c) && !used.has(c))
    .sort(sortByStanding);
  for (const reg of VCT_REGIONS) {
    while (byRegion[reg].length < 4 && fallbackPool.length > 0) {
      const next = fallbackPool.shift()!;
      byRegion[reg].push(next);
      used.add(next);
    }
  }

  // 4. Cross-region R16 bracket (no intra-region R16 matchups; seeds 1..4 balanced across halves)
  const r = VCT_REGIONS;
  const r16Pairs: Array<[string, string]> = [
    [byRegion[r[0]][0], byRegion[r[1]][3]], // AMER #1 vs EMEA #4
    [byRegion[r[2]][1], byRegion[r[3]][2]], // PAC  #2 vs CN   #3
    [byRegion[r[1]][0], byRegion[r[2]][3]], // EMEA #1 vs PAC  #4
    [byRegion[r[3]][1], byRegion[r[0]][2]], // CN   #2 vs AMER #3
    [byRegion[r[2]][0], byRegion[r[3]][3]], // PAC  #1 vs CN   #4
    [byRegion[r[0]][1], byRegion[r[1]][2]], // AMER #2 vs EMEA #3
    [byRegion[r[3]][0], byRegion[r[0]][3]], // CN   #1 vs AMER #4
    [byRegion[r[1]][1], byRegion[r[2]][2]]  // EMEA #2 vs PAC  #3
  ];

  const qualifiers = r16Pairs.flat().filter(Boolean);
  return { qualifiers, r16Pairs };
}

export function validateStartingLineup(club: ManagerClub): {
  ok: boolean;
  count: number;
  hasDup: boolean;
} {
  const starters = club.players.filter((p) => !p.sub && !(p.injuredWeeks > 0));
  const names = starters.map((p) => p.n.toLowerCase());
  const hasDup = new Set(names).size !== names.length;
  return { ok: starters.length === 5 && !hasDup, count: starters.length, hasDup };
}

export function getAgentSpecLabel(agName: string): string {
  const ag = AGENTS[agName];
  if (!ag) return "";
  if (ag.smokeType === "pure") return "Smoker Puro";
  if (ag.smokeType === "hybrid_wall") return "Híbrido Muro (req. Smoker Puro)";
  if (ag.smokeType === "hybrid_dome") return "Híbrido Corto Alcance";
  if (ag.sentinelType === "pure") return "Centinela Puro";
  if (ag.sentinelType === "hybrid") return `Híbrido ${ag.secondaryRole || ""}`.trim();
  if (ag.initType === "recon") return "Recon / Info";
  if (ag.initType === "flash") return "Flash / Apoyo";
  if (ag.initType === "hybrid") return "Info + Flash";
  if (ag.entryType === "dive") return "Entry Dive";
  if (ag.entryType === "contact") return "Contacto (no solo entry)";
  return ag.secondaryRole ? `Híbrido ${ag.secondaryRole}` : ag.role;
}

export function calcCareerScore(career: ManagerCareerState): {
  score: number;
  grade: "S" | "A" | "B" | "C" | "D" | "F";
  verdict: string;
} {
  const c = career.career;
  const totalMatches = c.wins + c.losses;
  const wr = totalMatches > 0 ? c.wins / totalMatches : 0.5;
  const club = career.clubs[career.userTeam];
  const diffBonus =
    career.settings?.difficulty === "hard" ? 8 : career.settings?.difficulty === "easy" ? -5 : 0;

  const titlePts = Math.min(
    40,
    c.regionalTitles * 8 + c.mastersTitles * 16 + c.championsTitles * 26
  );
  const wrPts = totalMatches >= 3 ? Math.round(wr * 30) : 12;
  const boardPts = Math.round(clamp((career.boardConfidence + 40) / 140, 0, 1) * 15);
  const econDelta = club.budget - (career.startBudget || club.budget);
  const econPts = club.budget < 0 ? 2 : clamp(8 + Math.round(econDelta / 150000), 4, 15);

  const score = clamp(
    titlePts + wrPts + boardPts + econPts + diffBonus - (career.fired ? 15 : 0),
    5,
    100
  );
  const grade =
    score >= 90 ? "S" : score >= 78 ? "A" : score >= 65 ? "B" : score >= 50 ? "C" : score >= 35 ? "D" : "F";
  const verdict =
    score >= 90
      ? "Dinastía Histórica VCT"
      : score >= 78
        ? "Proyecto de Élite Internacional"
        : score >= 65
          ? "Gestión Sólida y Competitiva"
          : score >= 50
            ? "Etapa Irregular con Altibajos"
            : "Ciclo Fallido";
  return { score, grade, verdict };
}

export function migrateCareerState(raw: ManagerCareerState): ManagerCareerState {
  const career = JSON.parse(JSON.stringify(raw)) as ManagerCareerState;
  if (!career.settings) career.settings = { difficulty: "normal", marketPace: "normal" };
  if (typeof career.lossStreak !== "number") career.lossStreak = 0;
  if (!Array.isArray(career.boardHistory)) {
    career.boardHistory = [
      { s: career.season || 2027, w: career.week || 1, val: career.boardConfidence ?? 45 }
    ];
  }
  if (!career.careerPlayerStats) career.careerPlayerStats = {};
  if (!career.customComps) career.customComps = {};
  if (!career.mapPrep) career.mapPrep = {};
  if (career.coachCourse === undefined) career.coachCourse = null;
  if (typeof career.ended !== "boolean") career.ended = false;
  if (!career.negCooldown) career.negCooldown = {};
  if (!Array.isArray(career.activeMapPool) || career.activeMapPool.length !== 7) {
    career.activeMapPool = [...DEFAULT_ACTIVE_MAPS];
  }
  if (!Array.isArray(career.news)) career.news = [];
  if (!career.career.applyCooldown) career.career.applyCooldown = {};

  const ensureContractFields = (p: ManagerPlayer) => {
    const curOvr = calcPlayerOvr(p);
    if (typeof p.pot !== "number" || p.pot < curOvr) {
      p.pot = curOvr;
    }
    if (typeof p.contractYears !== "number") p.contractYears = p.isAcademy ? 3 : 2;
    if (!p.promisedRole) p.promisedRole = p.isAcademy ? "prospect" : p.sub ? "rotation" : "starter";
    if (typeof p.releaseClause !== "number") {
      p.releaseClause = Math.round((calcPlayerValue(p) * 1.35) / 1000) * 1000;
    }
    if (typeof p.winBonus !== "number") p.winBonus = p.isAcademy ? 1000 : 2500;
    if (typeof p.forSale !== "boolean") p.forSale = false;
    if (typeof p.askingPrice !== "number") {
      p.askingPrice = Math.round((calcPlayerValue(p) * 1.18) / 1000) * 1000;
    }
    if (typeof p.weeksOnMarket !== "number") p.weeksOnMarket = 0;
    if (typeof p.unhappyWeeks !== "number") p.unhappyWeeks = 0;
    if (typeof p.transferRequested !== "boolean") p.transferRequested = false;
    if (p.sellOn === undefined) p.sellOn = null;
    if (!p.deltas) {
      p.deltas = { aim: 0, fd: 0, clutch: 0, entry: 0, util: 0, igl: 0, conf: 0, cons: 0 };
    }
    if (!Array.isArray(p.learnedAgents)) p.learnedAgents = [];
    if (!Array.isArray(p.learnedRoles)) p.learnedRoles = [];
  };

  for (const cName of Object.keys(career.clubs || {})) {
    const cl = career.clubs[cName];
    (cl.players || []).forEach(ensureContractFields);
    if (cl.coach) {
      const avg = Math.round(
        (cl.coach.macro + cl.coach.micro + cl.coach.adapt + cl.coach.dev + cl.coach.disc) / 5
      );
      if (typeof cl.coach.pot !== "number") cl.coach.pot = clamp(avg + 4, 84, 96);
      if (typeof cl.coach.exp !== "number") cl.coach.exp = 5;
      if (!cl.coach.tier) cl.coach.tier = "established";
    }
  }
  (career.freeAgents || []).forEach(ensureContractFields);
  (career.academy || []).forEach(ensureContractFields);

  if (typeof career.startBudget !== "number" && career.clubs?.[career.userTeam]) {
    career.startBudget = career.clubs[career.userTeam].budget;
  }

  if (Array.isArray(career.freeCoaches)) {
    const existingNames = new Set(career.freeCoaches.map((x) => x.n));
    FREE_COACHES_SEED.forEach((seed) => {
      if (!existingNames.has(seed.n) && seed.tier === "prospect") {
        career.freeCoaches.push({ ...seed });
      }
    });
    career.freeCoaches.forEach((c) => {
      const avg = Math.round((c.macro + c.micro + c.adapt + c.dev + c.disc) / 5);
      if (typeof c.pot !== "number") c.pot = clamp(avg + 4, 84, 96);
      if (typeof c.exp !== "number") c.exp = 4;
      if (!c.tier) c.tier = "established";
    });
  }

  if (typeof career.career.objectiveRepBonus !== "number") {
    career.career.objectiveRepBonus = 0;
  }
  if (career.pendingBoardMeeting === undefined) {
    career.pendingBoardMeeting = null;
  }
  if (career.schedule && career.clubs?.[career.userTeam]) {
    const curClub = career.clubs[career.userTeam];
    const baseObj = buildSeasonObjective(calcRosterOvr(curClub.players, curClub.coach));
    const prevObj = career.schedule.objective as Partial<SeasonObjectiveState> | undefined;
    if (!prevObj || !prevObj.tier) {
      career.schedule.objective = {
        ...baseObj,
        academyStarterPromoted: curClub.players.some((p) => p.isAcademy && (!p.sub || p.matchesPlayed > 0))
      };
    } else {
      career.schedule.objective = {
        ...baseObj,
        ...prevObj,
        missedInternationalsNotified: Array.isArray(prevObj.missedInternationalsNotified)
          ? prevObj.missedInternationalsNotified
          : []
      };
    }
  }


  // v4 expansion fields (safe defaults for v3 saves)
  if (typeof career.rosterChemistry !== "number") career.rosterChemistry = 84;
  if (typeof career.adaptationWeeks !== "number") career.adaptationWeeks = 0;
  if (career.pendingDilemma === undefined) career.pendingDilemma = null;
  if (typeof career.lastDilemmaWeek !== "number") career.lastDilemmaWeek = 0;
  if (!career.rivalries || typeof career.rivalries !== "object") career.rivalries = {};
  if (!Array.isArray(career.scoutMissions)) career.scoutMissions = [];
  if (!Array.isArray(career.scoutedPool)) career.scoutedPool = [];
  career.scoutedPool.forEach((sp) => ensureContractFields(sp.player));
  if (career.rookieDraft === undefined) career.rookieDraft = null;
  if (career.rookieDraft?.prospects) {
    career.rookieDraft.prospects.forEach((rp) => ensureContractFields(rp.player));
  }
  if (!Array.isArray(career.seasonAwards)) career.seasonAwards = [];
  if (!Array.isArray(career.hallOfFame)) career.hallOfFame = [];
  if (!Array.isArray(career.achievements)) career.achievements = [];
  if (typeof career.liveCoachingCalls !== "number") career.liveCoachingCalls = 0;
  if (typeof career.clasicoWins !== "number") career.clasicoWins = 0;
  if (career.activeChallenge === undefined) career.activeChallenge = null;

  // Club facilities & sponsor contract normalization for existing saves
  for (const cName of Object.keys(career.clubs || {})) {
    const cl = career.clubs[cName];
    if (!cl.facilities) {
      cl.facilities = { gamingHouse: 1, academyLab: 1, analyticsDept: 1 };
    }
    if (!Array.isArray(cl.activeSponsors)) cl.activeSponsors = [];
  }

  // Manager profile, season recap & uncertain potential backfill for existing academy prospects
  career.managerProfile = normalizeManagerProfile(career.managerProfile || DEFAULT_MANAGER_PROFILE);
  if (career.pendingSeasonRecap === undefined) career.pendingSeasonRecap = null;
  if (!Array.isArray(career.retiredLegends)) career.retiredLegends = [];

  const userAcadLvl = clamp(career.clubs?.[career.userTeam]?.facilities?.academyLab ?? 1, 1, 5);
  (career.academy || []).forEach((kid) => {
    if (kid.potRevealed === undefined) {
      const kOvr = calcPlayerOvr(kid);
      const unc = rollUncertainPotRange(kid.pot, kOvr, userAcadLvl);
      kid.potRevealed = false;
      kid.potEstMin = unc.potEstMin;
      kid.potEstMax = unc.potEstMax;
      kid.potScoutTag = unc.potScoutTag;
      kid.potIndivScouted = false;
      const mid = Math.round((unc.potEstMin + unc.potEstMax) / 2);
      kid.hireCost = calcAcademyPriceByPot(mid);
    }
  });

  // Backfill budgetHistory for saves created before budget sparkline existed
  if (!Array.isArray(career.budgetHistory) || career.budgetHistory.length === 0) {
    const uClub = career.clubs?.[career.userTeam];
    if (uClub) {
      const pts: Array<{ s: number; w: number; val: number }> = [];
      const logs = Array.isArray(career.financeLog) ? career.financeLog : [];
      if (logs.length > 0) {
        // Reconstruct weekly snapshots backwards from current budget
        let running = uClub.budget;
        const byTick = new Map<string, { s: number; w: number; val: number }>();
        byTick.set(`${career.season}-${career.week}`, {
          s: career.season,
          w: career.week,
          val: running
        });
        for (const f of logs) {
          running -= f.amount;
          const key = `${f.s}-${Math.max(1, f.w - 1)}`;
          byTick.set(key, { s: f.s, w: Math.max(1, f.w - 1), val: running });
        }
        const sorted = Array.from(byTick.values()).sort((a, b) => a.s - b.s || a.w - b.w);
        pts.push(...sorted.slice(-36));
      } else {
        pts.push({ s: career.season, w: career.week, val: uClub.budget });
      }
      career.budgetHistory = pts;
    } else {
      career.budgetHistory = [];
    }
  }

  return career;
}

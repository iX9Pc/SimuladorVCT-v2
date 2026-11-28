import { buildSeries, calcCoachOvr, getPrimaryRoleFromStr } from "../../core/index.ts";
import type { Coach, MapName, Player, SeriesFormat, SeriesResult } from "../../core/index.ts";
import { calcManagerReputation, calcPlayerOvr, calcRosterOvr } from "./managerHelpers.ts";
import { calcClubSalaryCap } from "./economyRules.ts";
import { formatManagerDisplay } from "./managerProfile.ts";
import type {
  AchievementRecord,
  ChallengeMedal,
  HallOfFameEntry,
  ManagerCareerState,
  SeasonAwardRecord
} from "./types.ts";

/* ═══════════════════════════════════════════════════════════════
   FASE 4A — PREMIOS DE FIN DE TEMPORADA
═══════════════════════════════════════════════════════════════ */
export function computeSeasonAwards(M: ManagerCareerState): SeasonAwardRecord {
  const allPlayers: Array<{
    name: string;
    club: string;
    role: string;
    age: number;
    clutch: number;
    ovr: number;
    rating: number;
    acs: number;
    isRookie: boolean;
  }> = [];

  for (const cName of Object.keys(M.clubs)) {
    for (const p of M.clubs[cName].players) {
      const ovr = calcPlayerOvr(p);
      const careerStat = M.careerPlayerStats?.[p.n];
      const avgRating =
        p.seasonMaps > 0
          ? p.seasonRatingSum / p.seasonMaps
          : careerStat && careerStat.maps > 0
            ? careerStat.ratingSum / careerStat.maps
            : 0.92 + (ovr - 80) * 0.022;
      const avgAcs =
        careerStat && careerStat.maps > 0
          ? Math.round(careerStat.acsSum / careerStat.maps)
          : Math.round(185 + (ovr - 78) * 5.2);

      allPlayers.push({
        name: p.n,
        club: cName,
        role: p.r,
        age: p.age || 21,
        clutch: p.clutch,
        ovr,
        rating: avgRating,
        acs: avgAcs,
        isRookie: Boolean(p.isAcademy || (p.age || 21) <= 20)
      });
    }
  }

  allPlayers.sort((a, b) => b.rating - a.rating || b.ovr - a.ovr);
  const mvpP = allPlayers[0];

  const rookies = allPlayers
    .filter((p) => p.isRookie)
    .sort((a, b) => b.rating - a.rating || b.ovr - a.ovr);
  const roy = rookies[0] || allPlayers[Math.min(1, allPlayers.length - 1)];

  const clutchSorted = allPlayers
    .slice()
    .sort((a, b) => b.clutch * 0.7 + b.rating * 25 - (a.clutch * 0.7 + a.rating * 25));
  const clutchP = clutchSorted[0];

  // Best Head Coach by titles this season + coach OVR + VCT points
  const seasonTitleCount: Record<string, number> = {};
  const addChamp = (name: string | null) => {
    if (!name) return;
    seasonTitleCount[name] = (seasonTitleCount[name] || 0) + 1;
  };
  addChamp(M.schedule.stage1.regChamp);
  addChamp(M.schedule.stage1.mastersChamp);
  addChamp(M.schedule.stage2.regChamp);
  addChamp(M.schedule.stage2.mastersChamp);
  addChamp(M.schedule.championsChamp);
  if (M.schedule.championsChamp) addChamp(M.schedule.championsChamp); // double weight

  const bestClubForCoach = Object.keys(M.clubs).sort((a, b) => {
    const scoreA =
      (seasonTitleCount[a] || 0) * 18 +
      calcCoachOvr(M.clubs[a].coach) +
      (M.schedule.vctPoints[a] || 0) * 0.6;
    const scoreB =
      (seasonTitleCount[b] || 0) * 18 +
      calcCoachOvr(M.clubs[b].coach) +
      (M.schedule.vctPoints[b] || 0) * 0.6;
    return scoreB - scoreA;
  })[0];
  const bestCoachObj = M.clubs[bestClubForCoach].coach;

  // All-VCT First Team (1 per core role + Flex)
  const slots = ["Duelista", "Iniciador", "Controlador", "Centinela", "Flex"] as const;
  const pickedNames = new Set<string>();
  const allVctTeam = slots.map((slot) => {
    const cand =
      allPlayers.find((p) => !pickedNames.has(p.name) && getPrimaryRoleFromStr(p.role) === slot) ||
      allPlayers.find((p) => !pickedNames.has(p.name)) ||
      mvpP;
    pickedNames.add(cand.name);
    return {
      slot,
      name: cand.name,
      club: cand.club,
      rating: cand.rating.toFixed(2)
    };
  });

  return {
    season: M.season,
    mvp: {
      name: mvpP.name,
      club: mvpP.club,
      role: mvpP.role,
      rating: mvpP.rating.toFixed(2),
      acs: mvpP.acs
    },
    rookieOfYear: {
      name: roy.name,
      club: roy.club,
      role: roy.role,
      age: roy.age,
      rating: roy.rating.toFixed(2)
    },
    coachOfYear: {
      name: bestCoachObj.n,
      club: bestClubForCoach,
      ovr: calcCoachOvr(bestCoachObj),
      titles: seasonTitleCount[bestClubForCoach] || 0
    },
    clutchKing: {
      name: clutchP.name,
      club: clutchP.club,
      clutch: clutchP.clutch,
      rating: clutchP.rating.toFixed(2)
    },
    allVctTeam
  };
}

/* ═══════════════════════════════════════════════════════════════
   FASE 4B — SALÓN DE LA FAMA DEL CLUB
═══════════════════════════════════════════════════════════════ */
export function getHallOfFameCandidates(M: ManagerCareerState): HallOfFameEntry[] {
  const club = M.clubs[M.userTeam];
  const inductedNames = new Set((M.hallOfFame || []).map((h) => h.name.toLowerCase()));
  const clubTitles = M.trophies.filter((t) => t.club === M.userTeam).length;
  const out: HallOfFameEntry[] = [];

  for (const p of club.players) {
    if (inductedNames.has(p.n.toLowerCase())) continue;
    const ovr = calcPlayerOvr(p);
    const stat = M.careerPlayerStats?.[p.n];
    const maps = stat?.maps || p.matchesPlayed || 0;
    const avgR = stat && stat.maps > 0 ? (stat.ratingSum / stat.maps).toFixed(2) : "1.08";
    if (ovr >= 88 || maps >= 12 || clubTitles >= 1) {
      out.push({
        id: `hof-p-${p.n}`,
        kind: "player",
        name: p.n,
        role: p.r,
        club: M.userTeam,
        inductedSeason: M.season,
        peakOvr: Math.max(ovr, stat?.bestOvr || ovr),
        titlesWon: clubTitles,
        mapsPlayed: maps,
        avgRating: avgR,
        blurb: `Pilar histórico de ${M.userTeam} (${p.r}, pico OVR ${Math.max(ovr, stat?.bestOvr || ovr)}).`
      });
    }
  }

  const c = club.coach;
  if (!inductedNames.has(c.n.toLowerCase()) && (calcCoachOvr(c) >= 85 || clubTitles >= 1)) {
    out.push({
      id: `hof-c-${c.n}`,
      kind: "coach",
      name: c.n,
      role: "Head Coach",
      club: M.userTeam,
      inductedSeason: M.season,
      peakOvr: calcCoachOvr(c),
      titlesWon: clubTitles,
      mapsPlayed: M.career.wins + M.career.losses,
      avgRating: `OVR ${calcCoachOvr(c)}`,
      blurb: `Arquitecto táctico de ${M.userTeam} (MAC ${c.macro} · ADP ${c.adapt}).`
    });
  }

  // El propio Manager puede entrar al Salón de la Fama al acumular 2+ títulos o ganar Champions
  const mgrDisplay = formatManagerDisplay(M.managerProfile);
  const totalMgrTitles = M.trophies.length;
  const mgrEligible = totalMgrTitles >= 2 || M.career.championsTitles >= 1;
  const alreadyInductedMgr = (M.hallOfFame || []).some(
    (h) => h.kind === "manager" || h.name.toLowerCase() === mgrDisplay.toLowerCase()
  );
  if (mgrEligible && !alreadyInductedMgr) {
    const rep = calcManagerReputation(M);
    const totalMatches = M.career.wins + M.career.losses;
    const wrPct = totalMatches > 0 ? Math.round((M.career.wins / totalMatches) * 100) : 0;
    out.push({
      id: `hof-mgr-${M.season}`,
      kind: "manager",
      name: mgrDisplay,
      role: "Manager General",
      club: M.userTeam,
      inductedSeason: M.season,
      peakOvr: rep,
      titlesWon: totalMgrTitles,
      mapsPlayed: totalMatches,
      avgRating: `${M.career.wins}W-${M.career.losses}L (${wrPct}%)`,
      blurb: `Leyenda de los despachos y banquillos con ${totalMgrTitles} trofeo(s) oficiales y Reputación ${rep}/99.`
    });
  }

  return out;
}

/* ═══════════════════════════════════════════════════════════════
   FASE 4C — SISTEMA DE LOGROS DE CARRERA (16 HITOS)
═══════════════════════════════════════════════════════════════ */
export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  repBonus: number;
  check: (M: ManagerCareerState) => boolean;
}

export const ACHIEVEMENTS_CATALOG: readonly AchievementDef[] = [
  {
    id: "first_win",
    title: "Primera Sangre en el Banquillo",
    desc: "Gana tu primer partido oficial como Manager.",
    repBonus: 1,
    check: (M) => M.career.wins >= 1
  },
  {
    id: "streak_5",
    title: "Imparables",
    desc: "Alcanza una racha de 5 victorias consecutivas.",
    repBonus: 2,
    check: (M) => (M.bestStreak || 0) >= 5
  },
  {
    id: "streak_10",
    title: "Era de Dominio",
    desc: "Encadena 10 victorias seguidas sin perder.",
    repBonus: 4,
    check: (M) => (M.bestStreak || 0) >= 10
  },
  {
    id: "regional_champ",
    title: "Rey de la Región",
    desc: "Conquista un título de Liga Regional (Stage 1 o 2).",
    repBonus: 2,
    check: (M) => M.career.regionalTitles >= 1
  },
  {
    id: "masters_champ",
    title: "Gloria Internacional",
    desc: "Levanta un trofeo de VCT Masters.",
    repBonus: 3,
    check: (M) => M.career.mastersTitles >= 1
  },
  {
    id: "champions_champ",
    title: "Campeón del Mundo",
    desc: "Gana VALORANT Champions.",
    repBonus: 5,
    check: (M) => M.career.championsTitles >= 1
  },
  {
    id: "triple_crown",
    title: "Triplete Histórico",
    desc: "Consigue 3 o más trofeos en una misma temporada.",
    repBonus: 5,
    check: (M) => {
      const bySeason: Record<number, number> = {};
      M.trophies.forEach((t) => {
        bySeason[t.season] = (bySeason[t.season] || 0) + 1;
      });
      return Object.values(bySeason).some((c) => c >= 3);
    }
  },
  {
    id: "live_mastermind",
    title: "Pizarra en Directo",
    desc: "Ejecuta 3 pausas tácticas en vivo con tu Head Coach.",
    repBonus: 2,
    check: (M) => (M.liveCoachingCalls || 0) >= 3
  },
  {
    id: "clasico_winner",
    title: "Dueño del Clásico",
    desc: "Gana un partido oficial en estado de Clásico VCT (Calor ≥ 60).",
    repBonus: 2,
    check: (M) => (M.clasicoWins || 0) >= 1
  },
  {
    id: "academy_gem",
    title: "Cazatalentos de Oro",
    desc: "Desarrolla un jugador de Academia o Draft hasta OVR 87+ en tu club.",
    repBonus: 3,
    check: (M) =>
      M.clubs[M.userTeam].players.some((p) => p.isAcademy && calcPlayerOvr(p) >= 87)
  },
  {
    id: "cap_master",
    title: "Ingeniería Financiera",
    desc: "Gana un título oficial respetando el Tope Salarial Semanal.",
    repBonus: 3,
    check: (M) => {
      const club = M.clubs[M.userTeam];
      const payroll = club.players.reduce((s, p) => s + (p.salary || 2500), 0);
      const cap = calcClubSalaryCap(club, M.settings.difficulty);
      return M.trophies.some((t) => t.club === M.userTeam) && payroll <= cap;
    }
  },
  {
    id: "elite_coach",
    title: "Mente Maestra en el Staff",
    desc: "Dirige un club con un Head Coach nivel Mastermind (OVR ≥ 87).",
    repBonus: 2,
    check: (M) => calcCoachOvr(M.clubs[M.userTeam].coach) >= 87
  },
  {
    id: "elite_roster",
    title: "Escuadrón Galáctico",
    desc: "Construye una alineación con OVR de equipo ≥ 90.0.",
    repBonus: 3,
    check: (M) => calcRosterOvr(M.clubs[M.userTeam].players, M.clubs[M.userTeam].coach) >= 90
  },
  {
    id: "hof_curator",
    title: "Guardián del Legado",
    desc: "Inmortaliza a tu primera leyenda en el Salón de la Fama del club.",
    repBonus: 2,
    check: (M) => (M.hallOfFame || []).length >= 1
  },
  {
    id: "millionaire_club",
    title: "Imperio Económico",
    desc: "Supera $1,200,000 en caja sin caer en déficit.",
    repBonus: 2,
    check: (M) => M.clubs[M.userTeam].budget >= 1200000
  },
  {
    id: "veteran_manager",
    title: "Leyenda de los Banquillos",
    desc: "Alcanza 25 victorias oficiales en tu trayectoria.",
    repBonus: 4,
    check: (M) => M.career.wins >= 25
  }
];

export function evaluateAndUnlockAchievements(M: ManagerCareerState): AchievementDef[] {
  if (!M.achievements) M.achievements = [];
  const owned = new Set(M.achievements.map((a) => a.id));
  const newlyUnlocked: AchievementDef[] = [];

  for (const def of ACHIEVEMENTS_CATALOG) {
    if (owned.has(def.id)) continue;
    if (def.check(M)) {
      const rec: AchievementRecord = {
        id: def.id,
        unlockedAtSeason: M.season,
        unlockedAtWeek: M.week,
        club: M.userTeam
      };
      M.achievements.push(rec);
      M.career.objectiveRepBonus = (M.career.objectiveRepBonus || 0) + def.repBonus;
      newlyUnlocked.push(def);
    }
  }
  return newlyUnlocked;
}

/* ═══════════════════════════════════════════════════════════════
   FASE 5 — MODO DESAFÍOS Y ESCENARIOS HISTÓRICOS VCT
═══════════════════════════════════════════════════════════════ */
export interface VctChallengeDef {
  id: string;
  title: string;
  eraTag: string;
  kind: "match" | "season";
  difficulty: "Medio" | "Difícil" | "Leyenda";
  summary: string;
  bronzeGoal: string;
  silverGoal: string;
  goldGoal: string;
  /** Para escenarios de partido jugable directo */
  matchConfig?: {
    fmt: SeriesFormat;
    forcedMap?: MapName;
    userPresetTeam?: string;
    oppPresetTeam?: string;
    userHandicapMod?: number;
    oppBoostMod?: number;
  };
  /** Para retos de carrera corta */
  careerConfig?: {
    budgetOverride?: number;
    boardConfOverride?: number;
    forceRebuildClub?: boolean;
  };
}

export const VCT_CHALLENGES_CATALOG: readonly VctChallengeDef[] = [
  {
    id: "masters_reverse_sweep",
    title: "Remontada Imposible en Masters",
    eraTag: "ESCENARIO HISTÓRICO · BO5",
    kind: "match",
    difficulty: "Leyenda",
    summary:
      "Te enfrentas al rival más fuerte del circuito en una Gran Final Bo5 con tu plantel bajo presión mental. Usa las pausas tácticas de tu Head Coach para dar la vuelta a la serie.",
    bronzeGoal: "Ganar al menos 1 mapa en la serie Bo5",
    silverGoal: "Llevar la serie al 5º mapa (Decider)",
    goldGoal: "Ganar la Gran Final Bo5 completa",
    matchConfig: { fmt: 5, userHandicapMod: -0.015, oppBoostMod: 0.015 }
  },
  {
    id: "decider_ascent_pressure",
    title: "Mapa Decisivo en Ascent",
    eraTag: "ESCENARIO TÁCTICO · BO1",
    kind: "match",
    difficulty: "Medio",
    summary:
      "Todo se decide a un único mapa en Ascent. Cada pausa táctica del Head Coach puede inclinar la balanza en las rondas finales.",
    bronzeGoal: "Sumar 9+ rondas en el mapa",
    silverGoal: "Ganar el mapa decisivo",
    goldGoal: "Ganar el mapa con diferencia de 4+ rondas",
    matchConfig: { fmt: 1, forcedMap: "Ascent" }
  },
  {
    id: "underdog_bo3_upset",
    title: "Batacazo del Underdog",
    eraTag: "ESCENARIO TÁCTICO · BO3",
    kind: "match",
    difficulty: "Difícil",
    summary:
      "Un duelo Bo3 en desventaja de potencia de fuego frente a un gigante internacional. Sobrevive en economía y castiga sus errores.",
    bronzeGoal: "Forzar un Mapa 3",
    silverGoal: "Ganar la serie Bo3 (2-1)",
    goldGoal: "Barrer la serie 2-0 sin ceder mapa",
    matchConfig: { fmt: 3, userHandicapMod: -0.025, oppBoostMod: 0.02 }
  },
  {
    id: "masterminds_clash",
    title: "Duelo de Masterminds en Haven",
    eraTag: "ESCENARIO HISTÓRICO · BO3",
    kind: "match",
    difficulty: "Difícil",
    summary:
      "Dos potencias tácticas chocan abriendo en Haven. Las lecturas en pausa del DT definen quién domina los tres sites.",
    bronzeGoal: "Ganar el primer mapa (Haven)",
    silverGoal: "Ganar la serie Bo3",
    goldGoal: "Ganar 2-0 usando al menos 1 pausa táctica",
    matchConfig: { fmt: 3, forcedMap: "Haven" }
  },
  {
    id: "moneyball_vct",
    title: "Operación Moneyball",
    eraTag: "RETO CARRERA · GESTIÓN",
    kind: "season",
    difficulty: "Difícil",
    summary:
      "Arrancas la temporada con presupuesto recortado ($140,000) y tope salarial estricto. Confía en el ojeo regional y en contratos de cantera para meterte en Playoffs.",
    bronzeGoal: "Cerrar la temporada con saldo positivo",
    silverGoal: "Clasificar a Playoffs Regionales respetando el tope salarial",
    goldGoal: "Ganar un título oficial sin superar nunca el tope salarial",
    careerConfig: { budgetOverride: 140000 }
  },
  {
    id: "emergency_rescue",
    title: "Rescate de Emergencia",
    eraTag: "RETO CARRERA · PRESIÓN",
    kind: "season",
    difficulty: "Leyenda",
    summary:
      "Asumes un proyecto en crisis con confianza de la directiva en +10 y sin semanas de gracia. Una mala racha significa despido inmediato.",
    bronzeGoal: "Sobrevivir hasta la Semana 15 sin ser cesado",
    silverGoal: "Alcanzar +40 de confianza directiva",
    goldGoal: "Clasificar a un torneo internacional (Masters o Champions)",
    careerConfig: { boardConfOverride: 10 }
  },
  {
    id: "youth_revolution",
    title: "Revolución Sub-21",
    eraTag: "RETO CARRERA · CANTERA",
    kind: "season",
    difficulty: "Medio",
    summary:
      "Apuesta total por el futuro: promociona talento de la Academia y del Ojeo Regional para competir contra las superestrellas del circuito.",
    bronzeGoal: "Alinear 1 titular de Academia en partidos oficiales",
    silverGoal: "Alinear 2 titulares de Academia y entrar en Playoffs",
    goldGoal: "Ganar un Split con al menos 2 canteranos en el quinteto",
    careerConfig: { budgetOverride: 260000 }
  },
  {
    id: "dynasty_defense",
    title: "Defensa de la Dinastía",
    eraTag: "RETO CARRERA · ÉLITE",
    kind: "season",
    difficulty: "Leyenda",
    summary:
      "Con toda la liga cazando tu corona, debes sostener química de élite, ganar Clásicos VCT y levantar múltiples trofeos en un solo año.",
    bronzeGoal: "Ganar 1 título oficial en la temporada",
    silverGoal: "Ganar 2 títulos oficiales en la temporada",
    goldGoal: "Conquistar VALORANT Champions",
    careerConfig: {}
  }
];

const CHALLENGE_MEDALS_KEY = "vct_sim_2027_challenge_medals_v1";

export function loadChallengeMedals(): Record<string, ChallengeMedal> {
  try {
    const raw = localStorage.getItem(CHALLENGE_MEDALS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, ChallengeMedal>;
  } catch {
    return {};
  }
}

const MEDAL_RANK: Record<ChallengeMedal, number> = { bronze: 1, silver: 2, gold: 3 };

export function saveChallengeMedal(challengeId: string, medal: ChallengeMedal): Record<string, ChallengeMedal> {
  const cur = loadChallengeMedals();
  if (!cur[challengeId] || MEDAL_RANK[medal] > MEDAL_RANK[cur[challengeId]]) {
    cur[challengeId] = medal;
    try {
      localStorage.setItem(CHALLENGE_MEDALS_KEY, JSON.stringify(cur));
    } catch {
      // ignore storage quota
    }
  }
  return cur;
}

export function evaluateMatchChallengeResult(
  challengeId: string,
  series: SeriesResult,
  userTeamIdx: 0 | 1,
  usedCoachTimeout: boolean
): ChallengeMedal | null {
  const myMaps = series.seriesScore[userTeamIdx];
  const oppMaps = series.seriesScore[1 - userTeamIdx];
  const wonSeries = myMaps > oppMaps;

  if (challengeId === "masters_reverse_sweep") {
    if (wonSeries) return "gold";
    if (myMaps >= 2) return "silver";
    if (myMaps >= 1) return "bronze";
    return null;
  }
  if (challengeId === "decider_ascent_pressure") {
    const m = series.maps[0];
    if (!m) return null;
    const myR = m.sc[userTeamIdx];
    const oppR = m.sc[1 - userTeamIdx];
    if (myR > oppR && myR - oppR >= 4) return "gold";
    if (myR > oppR) return "silver";
    if (myR >= 9) return "bronze";
    return null;
  }
  if (challengeId === "underdog_bo3_upset") {
    if (wonSeries && oppMaps === 0) return "gold";
    if (wonSeries) return "silver";
    if (myMaps >= 1) return "bronze";
    return null;
  }
  if (challengeId === "masterminds_clash") {
    const wonFirst = series.maps[0] && series.maps[0].sc[userTeamIdx] > series.maps[0].sc[1 - userTeamIdx];
    if (wonSeries && oppMaps === 0 && usedCoachTimeout) return "gold";
    if (wonSeries) return "silver";
    if (wonFirst) return "bronze";
    return null;
  }
  return wonSeries ? "gold" : myMaps >= 1 ? "bronze" : null;
}

export function buildMatchChallengeSeries(
  challenge: VctChallengeDef,
  userTeamName: string,
  userPlayers: Player[],
  userCoach: Coach,
  oppTeamName: string,
  oppPlayers: Player[],
  oppCoach: Coach,
  activeMaps: readonly MapName[]
): SeriesResult {
  const cfg = challenge.matchConfig!;
  const uMod = cfg.userHandicapMod || 0;
  const oMod = cfg.oppBoostMod || 0;

  return buildSeries(
    {
      name: userTeamName,
      coach: userCoach,
      players: userPlayers.map((p) => ({ ...p, _mgrMod: uMod }))
    },
    {
      name: oppTeamName,
      coach: oppCoach,
      players: oppPlayers.map((p) => ({ ...p, _mgrMod: oMod }))
    },
    cfg.fmt,
    {
      activeMaps,
      forcedFirstMap: cfg.forcedMap || "AUTO",
      startProgressive: true
    }
  );
}

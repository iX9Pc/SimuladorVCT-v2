import { create } from "zustand";
import {
  ALL_MAPS,
  DEFAULT_ACTIVE_MAPS,
  PRE_2027_INTL_TITLES,
  ROLE_DEFAULT_AGENTS,
  STORAGE_KEYS,
  buildRecordNewsDrafts,
  checkRecordAnniversaries,
  computeManagerRecordBonuses,
  createInitialVctRecordBook,
  evaluateClubIntlTitlesRecord,
  evaluateClubSeriesOutcome,
  evaluateSeriesForRecords,
  findPendingRecordRematch,
  generateCoachTimeoutPrompt,
  getPlayerActiveWorldRecords,
  getPrimaryRoleFromStr,
  getRecordMarketValueMultiplier,
  getRecordSalaryDemandMultiplier,
  getSeasonVenues,
  getWorldThresholdsSnapshot,
  resetRecordBookSeasonBests,
  resimulateMapFromCheckpoint,
  resolveCareerMetaPatch,
  rollNextSeasonMetaPatch,
  rotateActiveMapPool,
  runCoachVeto,
  sanitizeVctRecordBook,
  shouldCoachCallLiveTimeout,
  simMatch
} from "../core/index.ts";
import { useAudioStore } from "./useAudioStore.ts";
import type {
  LiveRecordBreakAlert,
  LiveTimeoutPrompt,
  MapName,
  RecordBreakEvent,
  RecordId,
  RecordNewsDraft,
  SeriesFormat,
  SeriesResult,
  TacticalDirective,
  TeamInput,
  VctRecordBook
} from "../core/index.ts";
import { applyTeamColorsForPair, computeSeriesStats } from "../features/broadcast/stats.ts";
import {
  buildChallengeMatchMeta,
  buildManagerMatchMeta
} from "../features/broadcast/broadcastMeta.ts";
import {
  COACH_COURSES,
  DIFFICULTY_CFG,
  FREE_AGENTS_SEED,
  FREE_COACHES_SEED,
  INJURIES_CATALOG,
  MARKET_PACE_CFG,
  PLAYER_PLANS,
  ROLE_PROMISE_LABELS,
  SPONSORS_CATALOG,
  TRAINING_MODES
} from "../features/manager/constants.ts";
import {
  DEFAULT_CLUB_FACILITIES,
  FACILITY_DEFS,
  calcChampionRenewalDemands,
  calcClubSalaryCap,
  calcFacilityWeeklyUpkeep,
  calcFreeAgentDemandSalary,
  calcFreeAgentRequiredRep,
  calcFreeAgentSigningBonus,
  calcWeeklyLuxuryTax,
  createSponsorContractMeta,
  evaluateSponsorCompliance,
  formatCleanTrophyTitle,
  getAnalyticsMapPrepBonus,
  getClubFacilities,
  getFacilityUpgradeCost,
  getGamingHouseFatigueConfig,
  getRosterChemistrySummary,
  normalizeActiveSponsor
} from "../features/manager/economyRules.ts";
import type { FacilityKey } from "../features/manager/economyRules.ts";
import {
  isClasicoHeat,
  maybeGenerateWeeklyDilemma,
  seedHistoricRivalries,
  updateRivalryAfterMatch
} from "../features/manager/dilemmasAndRivalries.ts";
import {
  CURRENT_MANAGER_SCHEMA_VERSION,
  createDefaultCustomClubState,
  createEmptyManagerTalkState,
  hydrateManagerCareer
} from "../features/manager/managerMigrations.ts";
import {
  buildChallengersRivalClubs,
  buildChallengersSchedule,
  computeChallengersStandings,
  evaluateMarketOpportunity,
  getCustomClubStartingBudget,
  renameUserClubInCareer,
  type ClubIdentityUpdateInput
} from "../features/manager/customClubEngine.ts";
import {
  evaluateDuePromises,
  resolvePlayerTalk
} from "../features/manager/managerTalks.ts";
import {
  SCOUT_REGIONS,
  createScoutMission,
  generateAnnualRookieDraft,
  resolveScoutMissionProspects
} from "../features/manager/scoutingAndDraft.ts";
import {
  VCT_CHALLENGES_CATALOG,
  buildMatchChallengeSeries,
  computeSeasonAwards,
  evaluateAndUnlockAchievements,
  evaluateMatchChallengeResult,
  loadChallengeMedals,
  saveChallengeMedal
} from "../features/manager/legacyAndChallenges.ts";
import {
  buildFullYearSchedule,
  buildRegionalLeagueForStage,
  buildSeasonObjective,
  calcAcademyPriceByPot,
  calcLearningWeeks,
  calcManagerReputation,
  calcPlayerOvr,
  calcPlayerSalary,
  calcPlayerValue,
  calcRosterOvr,
  clamp,
  collectUsedNames,
  computeStageStandings,
  enrichPlayer,
  evaluateSeasonObjective,
  fmtMoney,
  generateAcademyBatch,
  generateAcademyProspect,
  getClubPersonality,
  getClubRequiredRep,
  getDiffCfg,
  getKnownAgentsForPlayer,
  getMarketCfg,
  getMatchesForWeek,
  getUserByeInfoForWeek,
  isRookiePlayer,
  isTravelWeek,
  migrateCareerState,
  selectBalancedChampionsSeedings,
  selectBalancedMastersSeedings,
  syncLearnedPoolsFromCareer,
  validateStartingLineup
} from "../features/manager/managerHelpers.ts";
import {
  buildBoardMeetingNews,
  buildManagerClubSwitchNews,
  buildMapPoolNews,
  buildMatchStarNews,
  buildMatchThrillerNews,
  buildMatchUpsetNews,
  buildMetaPatchNews,
  buildObjectiveCompletedNews,
  buildObjectiveRiskNews,
  buildSeasonStartNews,
  buildTitleNews,
  buildTransferNews,
  buildWeeklyDramaNews,
  buildWeeklyRumorNews
} from "../features/manager/newsTemplates.ts";
import type { NewsDraft } from "../features/manager/newsTemplates.ts";
import {
  DEFAULT_MANAGER_PROFILE,
  formatPlayerPotDisplay,
  getManagerTag,
  isPlayerPotHidden,
  normalizeManagerProfile,
  refineUncertainPotRange
} from "../features/manager/managerProfile.ts";
import {
  ADAPTATION_CONFIG,
  advanceWeeklyPlayerAdaptation,
  ensurePlayerAdaptationSpeed,
  evaluateLineupAdaptation,
  formatAdaptationSpeedDisplay,
  getAdaptationGrowthFactor,
  getPlayerAdaptationPct,
  initializePlayerAdaptationForClub,
  markPlayerFullyAdapted,
  recordPlayerOfficialMatchForAdaptation
} from "../features/manager/adaptationEngine.ts";
import type {
  ActiveNegotiation,
  ActiveRenewal,
  ChallengeMedal,
  CustomClubCreateInput,
  DeltaStatKey,
  DifficultyId,
  HallOfFameEntry,
  ManagerCareerState,
  ManagerClub,
  ManagerMatch,
  ManagerPlayer,
  ManagerProfile,
  ManagerSaveV3Payload,
  ManagerTabId,
  ManagerViewerPayload,
  MarketPaceId,
  NewsCategory,
  PlayerPlanId,
  PromisedRole,
  RetiredPlayerSummary,
  RivalryPreMatchStance,
  ScoutRegionId,
  SeasonRecapData,
  TrainingModeId
} from "../features/manager/types.ts";
import { VCTSound } from "../lib/sound.ts";
import { useDbStore } from "./useDbStore.ts";
import { useUiStore } from "./useUiStore.ts";

let mgrLiveTimer: number | null = null;
function clearMgrLiveInterval() {
  if (mgrLiveTimer !== null) {
    window.clearInterval(mgrLiveTimer);
    mgrLiveTimer = null;
  }
}

interface LiveWeekSyncContext {
  baseCareer: ManagerCareerState;
  userMatchId: string;
  otherSeriesEntries: Array<[string, SeriesResult]>;
  baseCoachingCalls: number;
  callsAppliedThisMatch: number;
}

let liveWeekCtx: LiveWeekSyncContext | null = null;
let recentLiveDirectiveIds: string[] = [];

function recordShownDirectives(ids: string[]): void {
  const next = [...ids, ...recentLiveDirectiveIds.filter((x) => !ids.includes(x))];
  recentLiveDirectiveIds = next.slice(0, 14);
}

function cloneCareer(c: ManagerCareerState): ManagerCareerState {
  return JSON.parse(JSON.stringify(c)) as ManagerCareerState;
}

function persistCareer(career: ManagerCareerState | null): void {
  try {
    if (career) {
      career.lastSavedAt = new Date().toTimeString().slice(0, 5);
      localStorage.setItem(STORAGE_KEYS.MANAGER_CAREER, JSON.stringify(career));
    } else {
      localStorage.removeItem(STORAGE_KEYS.MANAGER_CAREER);
    }
  } catch {
    // noop
  }
}

function loadInitialCareer(): ManagerCareerState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.MANAGER_CAREER);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ManagerCareerState;
    if (!parsed?.userTeam || !parsed?.clubs?.[parsed.userTeam]) return null;
    const migrated = hydrateManagerCareer(migrateCareerState(parsed));
    syncLearnedPoolsFromCareer(migrated);
    return migrated;
  } catch {
    return null;
  }
}

function addInbox(M: ManagerCareerState, tag: string, title: string, text: string): void {
  M.inbox.unshift({
    id: `MSG-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    season: M.season,
    week: M.week,
    tag,
    title,
    text
  });
  if (M.inbox.length > 50) M.inbox = M.inbox.slice(0, 50);
}

function pushNewsDraft(M: ManagerCareerState, draft: NewsDraft): void {
  M.news = M.news || [];
  M.news.unshift({
    id: `N-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    s: M.season,
    w: M.week,
    ...draft
  });
  if (M.news.length > 55) M.news = M.news.slice(0, 55);
}

function ensureRecordBook(M: ManagerCareerState): VctRecordBook {
  if (!M.recordBook || !M.recordBook.worldRecords) {
    M.recordBook = sanitizeVctRecordBook(M.recordBook, M.season || 2027);
  }
  return M.recordBook;
}

function buildActivePlayerClubMap(M: ManagerCareerState): Record<string, string> {
  const map: Record<string, string> = {};
  for (const [clubName, club] of Object.entries(M.clubs || {})) {
    for (const pl of club.players || []) {
      map[pl.n.trim().toLowerCase()] = clubName;
    }
  }
  return map;
}

function pushRecordDraftsToManager(M: ManagerCareerState, drafts: RecordNewsDraft[]): void {
  if (!drafts.length) return;
  M.news = M.news || [];
  for (const d of drafts) {
    M.news.unshift({
      id: `REC-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      s: M.season,
      w: M.week,
      cat: d.cat,
      headline: d.title,
      body: d.body,
      quote: d.quote,
      source: d.source,
      teams: d.teams,
      hot: d.hot,
      recordTier: d.tier,
      recordId: d.recordId,
      recordComparison: d.comparison,
      isNearMiss: d.isNearMiss,
      isBitterFeat: d.isBitterFeat
    });
  }
  if (M.news.length > 55) M.news = M.news.slice(0, 55);
}

function applyManagerRecordEventsAndBonuses(
  M: ManagerCareerState,
  events: RecordBreakEvent[],
  activeMap: Record<string, string>
): void {
  if (!events.length) return;
  const drafts = buildRecordNewsDrafts(events, { activePlayerClubMap: activeMap });
  pushRecordDraftsToManager(M, drafts);

  // Boost rivalry heat when a dethronement creates a rematch involving userTeam
  const book = ensureRecordBook(M);
  for (const ev of events) {
    if (ev.tier === "world" && ev.kind === "broken" && ev.dethronedHolders.length > 0) {
      const deth = ev.dethronedHolders[0];
      const dClub = activeMap[deth.name.trim().toLowerCase()] || deth.club || "";
      if (dClub && dClub !== ev.holderClub) {
        const rivalClub =
          ev.holderClub === M.userTeam ? dClub : dClub === M.userTeam ? ev.holderClub : null;
        if (rivalClub && M.clubs[rivalClub]) {
          M.rivalries = M.rivalries || {};
          const prev = M.rivalries[rivalClub];
          M.rivalries[rivalClub] = {
            opponent: rivalClub,
            heat: Math.min(100, (prev?.heat || 25) + 14),
            wins: prev?.wins || 0,
            losses: prev?.losses || 0,
            lastSeason: M.season,
            lastWeek: M.week,
            reason: `Revancha por récord histórico (${ev.recordLabel})`,
            history: prev?.history || [],
            streak: prev?.streak || 0,
            preMatchStance: prev?.preMatchStance ?? null
          };
        }
      }
    }
  }

  // Apply capped Manager Mode bonuses if user club/player achieved a record
  const bon = computeManagerRecordBonuses(events, M.userTeam);
  if (bon.boardDelta > 0 || bon.cashBonus > 0 || bon.teamMoraleDelta > 0) {
    if (bon.boardDelta > 0) {
      adjustBoard(M, bon.boardDelta, "Récord Histórico VCT");
    }
    if (bon.cashBonus > 0 && M.clubs[M.userTeam]) {
      M.clubs[M.userTeam].budget += bon.cashBonus;
      M.financeLog.unshift({
        s: M.season,
        w: M.week,
        concept: `Bono comercial por Récord VCT (${bon.summaryLabels[0] || "Hito"})`,
        amount: bon.cashBonus
      });
    }
    if (bon.repDelta > 0) {
      M.career.objectiveRepBonus = (M.career.objectiveRepBonus || 0) + bon.repDelta;
    }
    const myClub = M.clubs[M.userTeam];
    if (myClub) {
      myClub.players.forEach((p) => {
        const extra = bon.protagonistMorale[p.n] || 0;
        const delta = extra > 0 ? extra : !p.sub ? bon.teamMoraleDelta : 0;
        if (delta > 0) p.morale = clamp(p.morale + delta, 15, 100);
      });
    }
    addInbox(
      M,
      "RÉCORD",
      `¡Récord VCT en ${M.userTeam}!`,
      `${bon.summaryLabels.join(" · ")}. Impacto: +${bon.boardDelta} Confianza, +${fmtMoney(bon.cashBonus)} comercial y +${bon.teamMoraleDelta} Moral al equipo.`
    );
  }
  void book;
}

function evaluateManagerMatchRecords(
  M: ManagerCareerState,
  m: ManagerMatch,
  series: SeriesResult
): { liveAlerts: LiveRecordBreakAlert[]; preMatchThresholds: Record<RecordId, number> } {
  const book = ensureRecordBook(M);
  const preMatchThresholds = getWorldThresholdsSnapshot(book);
  if (!m.teamA || !m.teamB) return { liveAlerts: [], preMatchThresholds };

  const isOfficialVct = !m.stage.startsWith("challengers") && m.stage !== "ascension";
  const activeMap = buildActivePlayerClubMap(M);
  const tournamentLabel = m.label || m.stage.toUpperCase();

  // Check if this match resolves a pending record rematch
  const pendingRematch = findPendingRecordRematch(book, m.teamA, m.teamB);
  if (pendingRematch) {
    pendingRematch.resolved = true;
    const winClub = series.seriesScore[0] >= series.seriesScore[1] ? m.teamA : m.teamB;
    const loseClub = winClub === m.teamA ? m.teamB : m.teamA;
    pushNewsDraft(M, {
      cat: "DRAMA",
      source: "VLR.GG · REVANCHA HISTÓRICA",
      headline: `Revancha por el récord resuelta: ${winClub} se impone ${series.seriesScore[0]}-${series.seriesScore[1]} a ${loseClub}`,
      body: `El esperado reencuentro entre ${pendingRematch.newHolderName} (${pendingRematch.newHolderClub}) y el destronado ${pendingRematch.dethronedName} (${pendingRematch.dethronedClub}) tras el récord de ${pendingRematch.recordLabel.toLowerCase()} cayó del lado de ${winClub} en ${tournamentLabel}.`,
      quote: `"Estos partidos con historia detrás se juegan con el corazón a mil." — Broadcast Desk`,
      teams: [m.teamA, m.teamB],
      hot: m.teamA === M.userTeam || m.teamB === M.userTeam
    });
  }

  const res = evaluateSeriesForRecords(book, series, {
    matchId: `M_${M.season}_W${M.week}_${m.id}`,
    tournament: tournamentLabel,
    season: M.season,
    week: M.week,
    regionA: M.clubs[m.teamA]?.reg,
    regionB: M.clubs[m.teamB]?.reg,
    userClub: M.userTeam,
    isOfficialVct,
    activePlayerClubMap: activeMap
  });

  const winnerClub = series.seriesScore[0] >= series.seriesScore[1] ? m.teamA : m.teamB;
  const loserClub = winnerClub === m.teamA ? m.teamB : m.teamA;
  const streakEvs = evaluateClubSeriesOutcome(book, {
    matchId: `M_${M.season}_W${M.week}_${m.id}`,
    winnerClub,
    loserClub,
    tournament: tournamentLabel,
    season: M.season,
    week: M.week,
    isOfficialVct
  });

  applyManagerRecordEventsAndBonuses(M, [...res.events, ...streakEvs], activeMap);
  return { liveAlerts: res.liveAlerts, preMatchThresholds };
}

function countClubIntlTitlesInCareer(M: ManagerCareerState, clubName: string): number {
  let total = PRE_2027_INTL_TITLES[clubName] || 0;
  for (const sh of M.seasonHistory || []) {
    if (sh.m1 === clubName) total++;
    if (sh.m2 === clubName) total++;
    if (sh.champions === clubName) total++;
  }
  // Include current season completed titles if not yet pushed into seasonHistory
  if (!M.schedule.seasonClosed) {
    if (M.schedule.stage1.mastersChamp === clubName) total++;
    if (M.schedule.stage2.mastersChamp === clubName) total++;
    if (M.schedule.championsChamp === clubName) total++;
  }
  return total;
}

function adjustBoard(M: ManagerCareerState, delta: number, reason: string | null = null): void {
  if (delta === 0) return;
  const cfg = getDiffCfg(M);
  let eff = delta > 0 ? Math.round(delta * cfg.gainMult) : Math.round(delta * cfg.lossPenMult);
  if (delta < 0 && M.graceWeeks > 0) eff = Math.min(-1, Math.round(eff * 0.45));
  M.boardConfidence = clamp(M.boardConfidence + eff, -100, 100);
  if (reason && Math.abs(eff) >= 6) {
    addInbox(
      M,
      "DIRECTIVA",
      `${eff > 0 ? "+" : ""}${eff} Confianza · ${reason}`,
      `La valoración actual de la directiva es ${M.boardConfidence > 0 ? "+" : ""}${M.boardConfidence} (umbral de despido: ${cfg.fireThreshold}).`
    );
  }
}

function recordBoardSnapshot(M: ManagerCareerState): void {
  M.boardHistory = M.boardHistory || [];
  const last = M.boardHistory[M.boardHistory.length - 1];
  if (!last || last.s !== M.season || last.w !== M.week) {
    M.boardHistory.push({ s: M.season, w: M.week, val: M.boardConfidence });
    if (M.boardHistory.length > 120) M.boardHistory.shift();
  } else {
    last.val = M.boardConfidence;
  }
}

function ensureHealthyLineupForAI(M: ManagerCareerState, club: ManagerClub): void {
  const db = useDbStore.getState();
  const healthy = club.players.filter((p) => !(p.injuredWeeks > 0));
  if (healthy.length < 5) {
    const used = collectUsedNames(M, db.teams);
    const need = 5 - healthy.length;
    for (let i = 0; i < need; i++) {
      const kid = generateAcademyProspect(used, club.name, db.academies, db.teamMeta, M.clubs);
      initializePlayerAdaptationForClub(kid, club.name, "academy", M.saveId);
      kid.sub = 0;
      club.players.push(kid);
    }
  }
  const starters = club.players.filter((p) => !p.sub && !(p.injuredWeeks > 0));
  if (starters.length < 5) {
    club.players.forEach((p) => {
      if (p.injuredWeeks > 0) p.sub = 1;
    });
    let activeCount = club.players.filter((p) => !p.sub && !(p.injuredWeeks > 0)).length;
    for (const p of club.players) {
      if (activeCount >= 5) break;
      if (p.sub && !(p.injuredWeeks > 0)) {
        p.sub = 0;
        activeCount++;
      }
    }
  }
}

function getPlayerMgrMod(p: ManagerPlayer, extraPrep = 0): number {
  const moraleMod = ((p.morale - 75) / 100) * 0.1;
  const fatiguePen = p.fatigue > 55 ? -((p.fatigue - 55) / 45) * 0.06 : 0;
  return clamp(
    moraleMod + fatiguePen + extraPrep,
    ADAPTATION_CONFIG.playerModFloor,
    ADAPTATION_CONFIG.playerModCeil
  );
}

function buildTeamPayloadForEngine(M: ManagerCareerState, clubName: string): TeamInput {
  const club = M.clubs[clubName];
  if (clubName !== M.userTeam) ensureHealthyLineupForAI(M, club);
  const diffCfg = getDiffCfg(M);
  const isUser = clubName === M.userTeam;
  const prep = isUser ? M.nextMatchPrepBonus || 0 : 0;
  const chemMod = isUser
    ? getRosterChemistrySummary(M.rosterChemistry ?? 84, M.adaptationWeeks ?? 0).matchMod
    : 0;
  const diffMod = isUser ? 0 : diffCfg.rivalMod;

  const starters = club.players
    .filter((p) => !p.sub && !(p.injuredWeeks > 0))
    .slice(0, 5);
  const adaptEval = evaluateLineupAdaptation(starters);

  const activePlayers = starters.map((p) => {
    const adaptMod = (adaptEval.indivPenalties[p.n] || 0) + adaptEval.collectivePenalty;
    return { ...p, _mgrMod: getPlayerMgrMod(p, prep + chemMod + diffMod + adaptMod) };
  });

  // Permanent Analytics Dept map prep bonus across all active maps
  let mergedMapPrep: Partial<Record<MapName, number>> | undefined = undefined;
  if (isUser) {
    const analyticsBonus = getAnalyticsMapPrepBonus(club);
    const basePrep = M.mapPrep || {};
    mergedMapPrep = { ...basePrep };
    if (analyticsBonus > 0) {
      for (const mName of M.activeMapPool) {
        mergedMapPrep[mName] = Number(
          Math.min(0.085, (mergedMapPrep[mName] || 0) + analyticsBonus).toFixed(4)
        );
      }
    }
  }

  return {
    name: clubName,
    players: activePlayers,
    coach: { ...club.coach },
    customComp: isUser ? M.customComps || {} : undefined,
    mapPrep: mergedMapPrep
  };
}

function simManagerSeries(
  M: ManagerCareerState,
  teamAName: string,
  teamBName: string,
  fmt: SeriesFormat
): SeriesResult {
  const pA = buildTeamPayloadForEngine(M, teamAName);
  const pB = buildTeamPayloadForEngine(M, teamBName);
  const metaPatch = resolveCareerMetaPatch(M.season, M.activeMetaPatch);
  const vetoData = runCoachVeto(pA, pB, fmt, {
    forcedFirstMap: "AUTO",
    activeMaps: M.activeMapPool,
    metaPatch
  });
  const needed = Math.ceil(fmt / 2);
  const maps = [];
  const seriesScore: [number, number] = [0, 0];

  for (let i = 0; i < vetoData.scheduledMaps.length; i++) {
    if (seriesScore[0] >= needed || seriesScore[1] >= needed) break;
    const m = simMatch(pA, pB, vetoData.scheduledMaps[i], { metaPatch });
    maps.push(m);
    if (m.sc[0] > m.sc[1]) seriesScore[0]++;
    else seriesScore[1]++;
  }

  return {
    format: fmt,
    vetoData,
    maps,
    seriesScore,
    revealedMaps: maps.length,
    activeTab: fmt > 1 ? "SERIES" : 0
  };
}

function checkPlayerInjury(
  M: ManagerCareerState,
  club: ManagerClub,
  p: ManagerPlayer,
  extraMult: number,
  isUser: boolean
): void {
  if (p.injuredWeeks > 0 || p.fatigue < 76 || extraMult <= 0) return;
  const discMit = 1 - Math.max(0, club.coach.disc - 75) / 140;
  const rookieMult = isRookiePlayer(p) ? 1.65 : 0.55;
  const risk = ((p.fatigue - 74) / 26) * 0.065 * extraMult * discMit * rookieMult;
  if (Math.random() < risk) {
    const inj = INJURIES_CATALOG[Math.floor(Math.random() * INJURIES_CATALOG.length)];
    const weeks = inj.minW + Math.floor(Math.random() * (inj.maxW - inj.minW + 1));
    p.injuredWeeks = weeks;
    p.injuryType = inj.name;
    p.morale = clamp(p.morale - 8, 15, 100);
    p.sub = 1;
    if (isUser) {
      const healthySub = club.players.find((x) => x.sub && !(x.injuredWeeks > 0) && x.n !== p.n);
      let extra = "Sin suplentes sanos: ve a Plantilla o Academia antes del próximo partido.";
      if (healthySub) {
        healthySub.sub = 0;
        extra = `${healthySub.n} tomó su lugar automáticamente en el quinteto titular.`;
      }
      addInbox(
        M,
        "MÉDICO",
        `LESIÓN: ${p.n} (${weeks} sem.)`,
        `${p.n} (${isRookiePlayer(p) ? "Rookie" : "Consolidado"}) sufrió ${inj.name} con Fatiga ${p.fatigue}%. ${extra}`
      );
    }
  }
}

function maybeRevealPlayerPotential(
  M: ManagerCareerState,
  p: ManagerPlayer,
  isUser: boolean,
  forceSplitCheck = false
): void {
  if (p.potRevealed !== false) return;
  const targetMaps = p.potRevealMapsTarget ?? 6;
  const signedSeason = p.potSignedSeason ?? M.season;
  const signedWeek = p.potSignedWeek ?? M.week;
  const elapsedWeeks = (M.season - signedSeason) * 33 + (M.week - signedWeek);

  const reachedMaps = (p.seasonMaps || 0) >= targetMaps || (p.matchesPlayed || 0) >= 4;
  const reachedSplit = forceSplitCheck && elapsedWeeks >= 12;
  if (!reachedMaps && !reachedSplit) return;

  const ovr = calcPlayerOvr(p);
  p.pot = Math.max(p.pot || ovr, ovr);
  const estMin = p.potEstMin ?? p.pot;
  const estMax = p.potEstMax ?? p.pot;
  p.potRevealed = true;

  if (!isUser) return;

  if (p.pot > estMax) {
    addInbox(
      M,
      "SCOUTING",
      `¡SLEEPER DESCUBIERTO! ${p.n} supera las proyecciones (POT ${p.pot})`,
      `Tras evaluarlo en competición oficial, ${p.n} superó su rango inicial (${estMin}–${estMax}?) y confirma un techo real de POT ${p.pot}. ¡Gema oculta encontrada!`
    );
  } else if (p.pot < estMin) {
    addInbox(
      M,
      "SCOUTING",
      `Proyección ajustada: ${p.n} se estanca por debajo de lo esperado (POT ${p.pot})`,
      `El análisis en escenario oficial rebaja las expectativas sobre ${p.n}: su techo real es POT ${p.pot} (frente al rango inicial ${estMin}–${estMax}?).`
    );
  } else {
    addInbox(
      M,
      "SCOUTING",
      `Potencial confirmado: ${p.n} (POT ${p.pot})`,
      `Tras acumular rodaje oficial, el cuerpo técnico confirma el potencial real de ${p.n} en POT ${p.pot} (dentro del rango ${estMin}–${estMax}?).`
    );
  }
}

function grantPlayerProgression(
  M: ManagerCareerState,
  p: ManagerPlayer,
  coach: ManagerClub["coach"],
  rawXp: number,
  preferredKeys: DeltaStatKey[],
  isUser: boolean,
  fromMatch = false,
  hushMult = 1.0
): void {
  const ovr = calcPlayerOvr(p);
  p.pot = Math.max(p.pot || ovr, ovr);
  const potGap = p.pot - ovr;
  const planObj = PLAYER_PLANS[p.plan || "balanced"] || PLAYER_PLANS.balanced;

  if ((planObj.trainsHush || hushMult > 1.2) && p._hushMastery < 1.0) {
    const baseHush = planObj.trainsHush ? rawXp * 0.72 : rawXp * 0.35;
    const gain = Math.round(baseHush * hushMult * (1 + (coach.dev - 75) / 100));
    p.hushProgress = clamp((p.hushProgress || 0) + gain, 0, 100);
    if (p.hushProgress >= 100 && p._hushMastery < 1.0) {
      p._hushMastery = 1.0;
      const curPool = getKnownAgentsForPlayer(p);
      if (!curPool.includes("Hush")) p._agentPool = ["Hush", ...curPool];
      if (!p.learnedAgents.includes("Hush")) p.learnedAgents.unshift("Hush");
      if (isUser) {
        addInbox(
          M,
          "PROGRESO",
          `${p.n} domina a Hush`,
          `${p.n} completó el 100% de Maestría Hush y ahora recibe bono completo al jugarlo.`
        );
      }
    } else if (p.hushProgress >= 55 && p._hushMastery < 0.55) {
      p._hushMastery = 0.55;
    }
  }

  if (potGap <= 0 && p.age >= 25) return;

  const devMult = 0.76 + (coach.dev - 70) * 0.022;
  const ageMult = p.age <= 19 ? 1.65 : p.age <= 21 ? 1.35 : p.age <= 24 ? 1.0 : 0.5;
  const gapMult = potGap > 0 ? 0.8 + Math.min(1.8, potGap * 0.16) : 0.15;
  const moraleMult = p.morale >= 80 ? 1.15 : p.morale <= 45 ? 0.7 : 1.0;
  const academyMatchMult =
    p.isAcademy && fromMatch
      ? ADAPTATION_CONFIG.progression.academyMatchMult
      : p.isAcademy
        ? 1.25
        : 1.0;
  const adaptGrowthFactor =
    getPlayerAdaptationPct(p) < 100 ? getAdaptationGrowthFactor(p) : 1.0;

  p.xp =
    (p.xp || 0) +
    rawXp * devMult * ageMult * gapMult * moraleMult * academyMatchMult * adaptGrowthFactor;

  while (p.xp >= 100) {
    p.xp -= 100;
    const curOvr = calcPlayerOvr(p);
    if (curOvr >= (p.pot || 95)) break;

    const candidateKeys = Array.from(new Set([...planObj.keys, ...preferredKeys]));
    const valid = candidateKeys.filter(
      (k) => typeof p[k] === "number" && p[k] < Math.min(97, (p.pot || 94) + 2)
    );
    if (!valid.length) break;
    const chosen = valid[Math.floor(Math.random() * valid.length)];
    p[chosen] = Math.min(97, p[chosen] + 1);
    p.deltas[chosen] = (p.deltas[chosen] || 0) + 1;
    const updatedOvr = calcPlayerOvr(p);
    if (p.pot < updatedOvr) p.pot = updatedOvr;
    p.salary = calcPlayerSalary(p);

    if (isUser) {
      if (updatedOvr > curOvr) {
        VCTSound.ovrUp();
      }
      addInbox(
        M,
        "PROGRESO",
        `${p.n} sube +1 ${chosen.toUpperCase()}`,
        `OVR ${updatedOvr} / POT ${formatPlayerPotDisplay(p, updatedOvr)}${
          p.isAcademy ? ` (Academia · ${p.matchesPlayed} partidos)` : ""
        }.`
      );
    }
  }
}

function advancePlayerLearning(M: ManagerCareerState, p: ManagerPlayer, club: ManagerClub): void {
  if (!p.learning || p.injuredWeeks > 0) return;
  p.learning.done = Math.min(p.learning.total, (p.learning.done || 0) + 1);
  if (p.learning.done < p.learning.total) return;

  const { type, target } = p.learning;
  p.learning = null;

  if (type === "agent") {
    if (!p.learnedAgents.includes(target)) p.learnedAgents.unshift(target);
    const cur = getKnownAgentsForPlayer(p);
    p._agentPool = cur.includes(target) ? cur : [target, ...cur];
    if (target === "Hush") {
      p._hushMastery = 1.0;
      p.hushProgress = 100;
    }
    p.morale = clamp((p.morale || 75) + 4, 15, 100);
    addInbox(
      M,
      "MAESTRÍA",
      `${p.n} domina a ${target}`,
      `${p.n} completó su entrenamiento y añadió a ${target} a su pool competitivo de confort.`
    );
  } else if (type === "role") {
    if (!p.learnedRoles.includes(target)) p.learnedRoles.push(target);
    const primary = (p.r || "Flex").split("/")[0].trim();
    if (target === "IGL") {
      if (!p.r.toLowerCase().includes("igl")) p.r = `${primary}/IGL`;
      const gain = Math.min(90, Math.max(p.igl + 5, 78)) - p.igl;
      if (gain > 0) {
        p.igl += gain;
        p.deltas.igl = (p.deltas.igl || 0) + gain;
      }
    } else {
      if (primary.toLowerCase() !== target.toLowerCase()) p.r = `${primary}/${target}`;
      const cur = getKnownAgentsForPlayer(p);
      const starterAgents = (
        ROLE_DEFAULT_AGENTS[target as keyof typeof ROLE_DEFAULT_AGENTS] || []
      ).slice(0, 2);
      starterAgents.forEach((a) => {
        if (!cur.includes(a)) cur.push(a);
        if (!p.learnedAgents.includes(a)) p.learnedAgents.push(a);
      });
      p._agentPool = cur;
      const roleStatKey: DeltaStatKey =
        target === "Duelista"
          ? "entry"
          : target === "Centinela"
            ? "clutch"
            : target === "Flex"
              ? "cons"
              : "util";
      if (p[roleStatKey] < 95) {
        p[roleStatKey] = Math.min(95, p[roleStatKey] + 2);
        p.deltas[roleStatKey] = (p.deltas[roleStatKey] || 0) + 2;
      }
      const afterOvr = calcPlayerOvr(p);
      if (p.pot < afterOvr) p.pot = afterOvr;
    }
    p.morale = clamp((p.morale || 75) + 5, 15, 100);
    addInbox(
      M,
      "MAESTRÍA",
      `${p.n} aprendió el rol ${target}`,
      `${p.n} amplió su versatilidad táctica (nuevo perfil: ${p.r}) gracias al trabajo con DT ${club.coach.n}.`
    );
  }
}

function advanceCoachCourse(M: ManagerCareerState): void {
  if (!M.coachCourse) return;
  const cc = M.coachCourse;
  cc.done++;
  if (cc.done < cc.weeks) return;

  const coach = M.clubs[M.userTeam].coach;
  const isProspect = coach.tier === "prospect" || (coach.exp || 5) <= 2;
  const cap = Math.min(99, coach.pot || 94);
  const gains: string[] = [];
  cc.stats.forEach((k) => {
    const step = cc.id === "pro" ? (isProspect ? 2 : 1) : isProspect ? 4 : 2;
    const before = coach[k] || 80;
    const after = Math.min(cap, before + step);
    if (after > before) {
      coach[k] = after;
      gains.push(`${k.toUpperCase()} +${after - before}`);
    }
  });
  coach.exp = (coach.exp || 1) + 1;
  M.coachCourse = null;
  addInbox(
    M,
    "STAFF",
    `DT ${coach.n} completó ${cc.name}`,
    gains.length
      ? `Mejoras: ${gains.join(" · ")} (POT ${cap}).`
      : `El DT alcanzó su techo actual (POT ${cap}).`
  );
}

function applySellOnPayout(
  M: ManagerCareerState,
  player: ManagerPlayer,
  saleAmount: number,
  sellerName: string
): number {
  if (!player.sellOn || !player.sellOn.pct || !M.clubs[player.sellOn.club]) return 0;
  if (player.sellOn.club === sellerName) return 0;
  const cut = Math.round((saleAmount * (player.sellOn.pct / 100)) / 500) * 500;
  if (cut <= 0) return 0;
  M.clubs[player.sellOn.club].budget += cut;
  if (player.sellOn.club === M.userTeam) {
    M.financeLog.unshift({
      s: M.season,
      w: M.week,
      concept: `Cláusula % venta (${player.sellOn.pct}%) de ${player.n}`,
      amount: cut
    });
    addInbox(
      M,
      "FINANZAS",
      `Ingreso por % de venta: ${player.n}`,
      `Recibiste ${fmtMoney(cut)} (${player.sellOn.pct}%) por el traspaso de ${player.n}.`
    );
  } else if (sellerName === M.userTeam) {
    M.financeLog.unshift({
      s: M.season,
      w: M.week,
      concept: `Pago % futura venta a ${player.sellOn.club} (${player.n})`,
      amount: -cut
    });
  }
  return cut;
}

function executeTransferDeal(
  M: ManagerCareerState,
  buyerName: string,
  sellerName: string,
  playerName: string,
  cash: number,
  swapPlayerName: string,
  sellOnPct: number,
  contractObj: {
    years?: number;
    salary?: number;
    promisedRole?: PromisedRole;
    releaseClause?: number;
    winBonus?: number;
  } | null
): boolean {
  const buyer = M.clubs[buyerName];
  const seller = M.clubs[sellerName];
  if (!buyer || !seller) return false;
  const pIdx = seller.players.findIndex((p) => p.n === playerName);
  if (pIdx < 0) return false;

  const [moved] = seller.players.splice(pIdx, 1);
  const prevSellCut = applySellOnPayout(M, moved, cash, sellerName);

  buyer.budget -= cash;
  seller.budget += cash - prevSellCut;

  const transferOrigin = buyer.reg === seller.reg ? "transfer_same_reg" : "transfer_import";

  if (swapPlayerName) {
    const sIdx = buyer.players.findIndex((p) => p.n === swapPlayerName);
    if (sIdx >= 0) {
      const [swapped] = buyer.players.splice(sIdx, 1);
      swapped.sub = 1;
      swapped.forSale = false;
      swapped.transferRequested = false;
      initializePlayerAdaptationForClub(swapped, sellerName, transferOrigin, M.saveId);
      seller.players.push(swapped);
    }
  }

  if (seller.players.length < 5 && sellerName !== M.userTeam) {
    if (M.freeAgents.length) {
      const rep = M.freeAgents.shift()!;
      rep.sub = 0;
      initializePlayerAdaptationForClub(rep, sellerName, "free_agent", M.saveId);
      seller.players.push(rep);
    } else {
      ensureHealthyLineupForAI(M, seller);
    }
  }

  moved.forSale = false;
  moved.weeksOnMarket = 0;
  moved.transferRequested = false;
  moved.unhappyWeeks = 0;
  moved.morale = 86;
  moved.sellOn = sellOnPct > 0 ? { club: sellerName, pct: sellOnPct } : null;

  if (contractObj) {
    moved.contractYears = clamp(contractObj.years || 2, 1, 4);
    moved.salary = contractObj.salary || moved.salary;
    moved.promisedRole = contractObj.promisedRole || "starter";
    moved.releaseClause = Math.max(
      calcPlayerValue(moved),
      contractObj.releaseClause || moved.releaseClause
    );
    moved.winBonus = contractObj.winBonus || 2500;
  }

  initializePlayerAdaptationForClub(moved, buyerName, transferOrigin, M.saveId);
  const activeCount = buyer.players.filter((p) => !p.sub && !(p.injuredWeeks > 0)).length;
  moved.sub = activeCount >= 5 ? 1 : 0;
  buyer.players.push(moved);

  const isUserBuy = buyerName === M.userTeam;
  if (isUserBuy) {
    M.rosterChemistry = clamp((M.rosterChemistry ?? 84) - 6, 45, 100);
  }
  const swapTxt = swapPlayerName ? ` (+ ${swapPlayerName})` : "";
  const sellTxt = sellOnPct > 0 ? ` · ${sellOnPct}% fut. venta` : "";

  M.transferLog.unshift({
    s: M.season,
    w: M.week,
    type: isUserBuy ? "FICHAJE" : "VENTA",
    player: moved.n,
    from: sellerName,
    to: buyerName,
    fee: cash
  });
  if (isUserBuy || sellerName === M.userTeam) {
    M.financeLog.unshift({
      s: M.season,
      w: M.week,
      concept: `${isUserBuy ? "Fichaje" : "Venta"} ${moved.n} (${
        isUserBuy ? sellerName : buyerName
      }${swapTxt}${sellTxt})`,
      amount: isUserBuy ? -cash : cash
    });
    addInbox(
      M,
      "FICHAJE",
      `TRASPASO CERRADO: ${moved.n}`,
      `${moved.n} pasa de ${sellerName} a ${buyerName} por ${fmtMoney(cash)}${swapTxt}${sellTxt}.`
    );
  }
  if (cash >= 90000 || isUserBuy || sellerName === M.userTeam) {
    pushNewsDraft(
      M,
      buildTransferNews({
        playerName: moved.n,
        playerRole: moved.r,
        playerOvr: calcPlayerOvr(moved),
        playerAge: moved.age,
        buyerName,
        sellerName,
        cash,
        cashFormatted: fmtMoney(cash),
        swapPlayer: swapPlayerName,
        sellOnPct
      })
    );
  }
  return true;
}

function runAiTransferMarket(M: ManagerCareerState): void {
  const db = useDbStore.getState();
  const mktCfg = getMarketCfg(M);
  const movesTarget = mktCfg.aiMovesPerWindow || 5;
  const aiClubs = Object.keys(M.clubs).filter((c) => c !== M.userTeam);
  let movesDone = 0;

  for (let attempt = 0; attempt < movesTarget * 3 && movesDone < movesTarget; attempt++) {
    const clubName = aiClubs[Math.floor(Math.random() * aiClubs.length)];
    const club = M.clubs[clubName];
    const roll = Math.random();

    if (roll < 0.28 && club.players.length < 7) {
      const used = collectUsedNames(M, db.teams);
      const kid = generateAcademyProspect(used, clubName, db.academies, db.teamMeta, M.clubs);
      initializePlayerAdaptationForClub(kid, clubName, "academy", M.saveId);
      kid.sub = club.players.length >= 5 ? 1 : 0;
      club.players.push(kid);
      M.transferLog.unshift({
        s: M.season,
        w: M.week,
        type: "ACADEMIA",
        player: kid.n,
        from: `Academia ${clubName}`,
        to: clubName,
        fee: 0
      });
      if (kid.pot >= 92) {
        addInbox(
          M,
          "MERCADO IA",
          `Joya promovida en ${clubName}: ${kid.n}`,
          `${clubName} sube desde su cantera a ${kid.n} (${kid.r}, ${kid.age} años, POT ${kid.pot}).`
        );
      }
      movesDone++;
      continue;
    }

    if (roll < 0.68 && M.freeAgents.length) {
      const sortedFa = M.freeAgents
        .map((p, idx) => ({ p, idx }))
        .sort((a, b) => calcPlayerOvr(b.p) - calcPlayerOvr(a.p));
      const worst = club.players.slice().sort((a, b) => calcPlayerOvr(a) - calcPlayerOvr(b))[0];
      const pick = sortedFa.find(
        (x) =>
          calcPlayerOvr(x.p) >= calcPlayerOvr(worst) + 1 &&
          club.budget >= calcFreeAgentSigningBonus(x.p, 0.85)
      );
      if (pick) {
        const fee = calcFreeAgentSigningBonus(pick.p, 0.85);
        const [fa] = M.freeAgents.splice(pick.idx, 1);
        club.budget -= fee;
        fa.salary = calcFreeAgentDemandSalary(fa);
        initializePlayerAdaptationForClub(fa, clubName, "free_agent", M.saveId);
        fa.sub = club.players.length >= 5 ? 1 : 0;
        club.players.push(fa);
        M.transferLog.unshift({
          s: M.season,
          w: M.week,
          type: "FICHAJE",
          player: fa.n,
          from: "Agente Libre",
          to: clubName,
          fee
        });
        if (calcPlayerOvr(fa) >= 87) {
          addInbox(
            M,
            "MERCADO IA",
            `${clubName} ficha libre a ${fa.n}`,
            `${clubName} pagó ${fmtMoney(fee)} de prima por ${fa.n} (OVR ${calcPlayerOvr(fa)}).`
          );
        }
        movesDone++;
        continue;
      }
    }

    const sellers = aiClubs.filter((c) => c !== clubName && M.clubs[c].players.length >= 6);
    if (!sellers.length) continue;
    const sellerName = sellers[Math.floor(Math.random() * sellers.length)];
    const seller = M.clubs[sellerName];
    const worstMine = club.players.slice().sort((a, b) => calcPlayerOvr(a) - calcPlayerOvr(b))[0];
    const candidate = seller.players.find(
      (p) =>
        calcPlayerOvr(p) >= calcPlayerOvr(worstMine) + 2 &&
        club.budget >= calcPlayerValue(p) * 1.15
    );
    if (candidate) {
      const fee = Math.round((calcPlayerValue(candidate) * 1.12) / 1000) * 1000;
      executeTransferDeal(M, clubName, sellerName, candidate.n, fee, "", 0, null);
      if (calcPlayerOvr(candidate) >= 89) {
        addInbox(
          M,
          "MERCADO IA",
          `BOMBAZO: ${candidate.n} ficha por ${clubName}`,
          `${clubName} pagó ${fmtMoney(fee)} a ${sellerName} por ${candidate.n} (OVR ${calcPlayerOvr(candidate)}).`
        );
      }
      movesDone++;
    }
  }
}

function rewardUserTitle(
  M: ManagerCareerState,
  tier: "regional" | "masters" | "champions",
  titleLabel: string,
  prizeMoney: number,
  confBoost: number,
  finalCtx?: { match?: ManagerMatch; series?: SeriesResult; vctPoints?: number }
): void {
  const club = M.clubs[M.userTeam];
  const cleanTitle = formatCleanTrophyTitle(M.season, titleLabel);
  club.budget += prizeMoney;

  // Extract final match opponent, score, and full-series MVP if available
  const fm = finalCtx?.match;
  const fs = finalCtx?.series;
  let opponent: string | undefined;
  let score: string | undefined;
  let mapsLine: string | undefined;
  let mvpName: string | undefined;
  let mvpRole: string | undefined;
  let mvpAgent: string | undefined;
  let mvpKda: string | undefined;
  let mvpRating: string | undefined;
  let mvpAcs: number | undefined;

  if (fm && fm.teamA && fm.teamB) {
    const userIsA = fm.teamA === M.userTeam;
    opponent = userIsA ? fm.teamB : fm.teamA;
    score = userIsA ? `${fm.scoreA}-${fm.scoreB}` : `${fm.scoreB}-${fm.scoreA}`;
    mapsLine =
      fs && fs.maps.length > 0
        ? fs.maps
            .map((mp) => {
              const uSc = userIsA ? mp.sc[0] : mp.sc[1];
              const oSc = userIsA ? mp.sc[1] : mp.sc[0];
              return `${mp.mapName.slice(0, 3).toUpperCase()} ${uSc}-${oSc}`;
            })
            .join(" · ")
        : fm.mapsLine || undefined;
  }

  if (fs && fs.maps.length > 0) {
    const allStats = Object.values(computeSeriesStats(fs, fs.maps.length, true));
    const winnerIdx: 0 | 1 = fs.seriesScore[0] >= fs.seriesScore[1] ? 0 : 1;
    const champStats = allStats.filter((st) => st.ti === winnerIdx);
    const pool = champStats.length > 0 ? champStats : allStats;
    pool.sort((a, b) => {
      const rDiff = parseFloat(b.rating) - parseFloat(a.rating);
      if (Math.abs(rDiff) > 0.001) return rDiff;
      return b.acs - a.acs;
    });
    const top = pool[0];
    if (top) {
      const agCounts: Record<string, number> = {};
      for (const mp of fs.maps) {
        const unit = mp.teams[top.ti]?.units.find((u) => u.p.n === top.u.p.n);
        if (unit?.agent) agCounts[unit.agent] = (agCounts[unit.agent] || 0) + 1;
      }
      const bestAg = Object.entries(agCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || top.u.agent;
      mvpName = top.u.p.n;
      mvpRole = top.u.p.r;
      mvpAgent = bestAg;
      mvpKda = `${top.k}/${top.d}/${top.a}`;
      mvpRating = top.rating;
      mvpAcs = top.acs;
    }
  } else if (club?.players?.length) {
    const bestP = club.players
      .slice()
      .sort(
        (a, b) =>
          (b.seasonMaps > 0 ? b.seasonRatingSum / b.seasonMaps : 0) -
          (a.seasonMaps > 0 ? a.seasonRatingSum / a.seasonMaps : 0)
      )[0];
    if (bestP) {
      mvpName = bestP.n;
      mvpRole = bestP.r;
      mvpRating =
        bestP.seasonMaps > 0 ? (bestP.seasonRatingSum / bestP.seasonMaps).toFixed(2) : undefined;
    }
  }

  M.trophies.push({
    season: M.season,
    title: cleanTitle,
    club: M.userTeam,
    matchId: fm?.id,
    tier,
    opponent,
    score,
    mapsLine,
    mvpName,
    mvpRole,
    mvpAgent,
    mvpKda,
    mvpRating,
    mvpAcs,
    prizeMoney,
    vctPoints: finalCtx?.vctPoints,
    format: fm?.fmt || 5
  });
  if (tier === "regional") M.career.regionalTitles++;
  else if (tier === "masters") M.career.mastersTitles++;
  else M.career.championsTitles++;

  // Title prestige on roster + automatic title bonuses (primas por título)
  const bonusMult = tier === "champions" ? 3.5 : tier === "masters" ? 2.0 : 1.0;
  let totalTitleBonuses = 0;
  club.players.forEach((p) => {
    p.titlesWon = (p.titlesWon || 0) + 1;
    if (tier === "masters" || tier === "champions") {
      p.majorTitlesWon = (p.majorTitlesWon || 0) + 1;
    }
    p.morale = clamp(p.morale + (tier === "champions" ? 16 : 10), 15, 100);
    if (!p.sub) {
      totalTitleBonuses += Math.round(((p.winBonus || 2500) * bonusMult) / 500) * 500;
    }
  });

  if (totalTitleBonuses > 0) {
    club.budget -= totalTitleBonuses;
    M.financeLog.unshift({
      s: M.season,
      w: M.week,
      concept: `Primas de plantilla por título (${cleanTitle})`,
      amount: -totalTitleBonuses
    });
  }

  M.boardConfidence = clamp(M.boardConfidence + confBoost, -100, 100);
  M.financeLog.unshift({
    s: M.season,
    w: M.week,
    concept: `Premio Título: ${cleanTitle}`,
    amount: prizeMoney
  });
  addInbox(
    M,
    "TÍTULO",
    `CAMPEONES: ${cleanTitle}`,
    `Premio de ${fmtMoney(prizeMoney)} acreditado (+${confBoost} Confianza). Primas abonadas al roster: ${fmtMoney(totalTitleBonuses)}.`
  );
  pushNewsDraft(
    M,
    buildTitleNews({
      teamName: M.userTeam,
      titleLabel: cleanTitle,
      prizeFormatted: fmtMoney(prizeMoney),
      coachName: club.coach.n,
      tier,
      managerName: getManagerTag(M.managerProfile)
    })
  );

  const candidates = SPONSORS_CATALOG.filter((sp) => sp.tier === tier);
  const sp = candidates[Math.floor(Math.random() * candidates.length)] || SPONSORS_CATALOG[0];
  M.pendingSponsorOffer = { ...sp, reason: cleanTitle };
  addInbox(
    M,
    "SPONSOR",
    `Oferta de patrocinio: ${sp.name}`,
    `Tras ganar ${titleLabel}, ${sp.name} ofrece ${fmtMoney(sp.upfront)} al contado + ${fmtMoney(sp.weekly)}/sem.`
  );

  const otherClubs = Object.keys(M.clubs)
    .filter((c) => c !== M.userTeam)
    .sort(
      (a, b) =>
        calcRosterOvr(M.clubs[b].players, M.clubs[b].coach) -
        calcRosterOvr(M.clubs[a].players, M.clubs[a].coach)
    );
  const topPicks = otherClubs
    .slice(0, 8)
    .sort(() => Math.random() - 0.5)
    .slice(0, 2);
  M.pendingJobOffers = topPicks.map((cName) => ({
    club: cName,
    reg: M.clubs[cName].reg,
    ovr: calcRosterOvr(M.clubs[cName].players, M.clubs[cName].coach),
    budget: M.clubs[cName].budget,
    reason: `Campeón de ${titleLabel}`
  }));
  addInbox(
    M,
    "OFERTA DT",
    "Clubes top te ofrecen el banquillo",
    `${topPicks.join(" y ")} quieren ficharte como Manager tras levantar ${titleLabel}.`
  );
}

function applyMatchImpactToClub(
  M: ManagerCareerState,
  clubName: string,
  series: SeriesResult,
  teamIdx: 0 | 1,
  matchStage: string
): void {
  const club = M.clubs[clubName];
  const isUser = clubName === M.userTeam;
  const won =
    (teamIdx === 0 && series.seriesScore[0] > series.seriesScore[1]) ||
    (teamIdx === 1 && series.seriesScore[1] > series.seriesScore[0]);
  const mapsPlayed = series.maps.length;
  const S = computeSeriesStats(series, series.maps.length, true);

  const byName: Record<string, (typeof S)[string]> = {};
  for (const id of Object.keys(S)) {
    if (S[id].ti === teamIdx) byName[S[id].u.p.n] = S[id];
  }

  club.players.forEach((p) => {
    const perf = byName[p.n];
    if (perf) {
      const rat = parseFloat(perf.rating) || 1.0;
      p.matchesPlayed = (p.matchesPlayed || 0) + 1;
      p.seasonMaps = (p.seasonMaps || 0) + mapsPlayed;
      p.seasonRatingSum = (p.seasonRatingSum || 0) + rat * mapsPlayed;

      if (isUser && p.isAcademy && M.schedule.objective) {
        M.schedule.objective.academyStarterPromoted = true;
      }

      if (isUser) {
        const cs = M.careerPlayerStats[p.n] || {
          name: p.n,
          role: p.r,
          club: clubName,
          maps: 0,
          ratingSum: 0,
          acsSum: 0,
          bestOvr: calcPlayerOvr(p)
        };
        cs.maps += mapsPlayed;
        cs.ratingSum += rat * mapsPlayed;
        cs.acsSum += (perf.acs || 190) * mapsPlayed;
        cs.bestOvr = Math.max(cs.bestOvr, calcPlayerOvr(p));
        cs.club = clubName;
        M.careerPlayerStats[p.n] = cs;
      }

      const fatGain = Math.round(mapsPlayed * 5.2 * (1 - (club.coach.disc - 75) / 180));
      p.fatigue = clamp(p.fatigue + fatGain, 0, 100);
      const moraleDelta = (won ? 5 : -4) + Math.round((rat - 1.0) * 14);
      p.morale = clamp(p.morale + moraleDelta, 15, 100);

      if (p.conf < 86 && Math.random() < (p.isAcademy ? 0.65 : won ? 0.45 : 0.2)) {
        p.conf = Math.min(95, p.conf + 1);
        p.deltas.conf = (p.deltas.conf || 0) + 1;
      }

      const matchXp = (won ? 18 : 12) + Math.max(0, (rat - 0.92) * 28);
      grantPlayerProgression(M, p, club.coach, matchXp, ["aim", "clutch", "cons", "fd"], isUser, true, 1.0);

      if (p.isAcademy && p.matchesPlayed % 2 === 0 && calcPlayerOvr(p) < p.pot) {
        grantPlayerProgression(M, p, club.coach, 55, ["aim", "util", "cons"], isUser, true, 1.0);
      }

      const revealedByMatch = recordPlayerOfficialMatchForAdaptation(p, mapsPlayed);
      if (isUser && revealedByMatch && getPlayerAdaptationPct(p) < 100) {
        const disp = formatAdaptationSpeedDisplay(p);
        addInbox(
          M,
          "ADAPTACIÓN",
          `Ritmo de adaptación evaluado: ${p.n}`,
          `Tras 3 partidos oficiales, el cuerpo técnico confirma el perfil de ${p.n}: ${disp.label} (${disp.estWeeksText} restantes).`
        );
      }

      maybeRevealPlayerPotential(M, p, isUser, false);
      checkPlayerInjury(M, club, p, 1.0, isUser);
    } else if (!(p.injuredWeeks > 0)) {
      p.fatigue = clamp(p.fatigue - 14, 0, 100);
      if (calcPlayerOvr(p) >= 84) p.morale = clamp(p.morale - 2, 20, 100);
    }
  });

  if (won && (matchStage === "stage1_league" || matchStage === "stage2_league")) {
    M.schedule.vctPoints[clubName] = (M.schedule.vctPoints[clubName] || 0) + 1;
  }

  if (isUser) {
    const oppName = series.maps[0].teams[1 - teamIdx].name;
    const myOvr = calcRosterOvr(club.players, club.coach);
    const oppOvr = M.clubs[oppName]
      ? calcRosterOvr(M.clubs[oppName].players, M.clubs[oppName].coach)
      : myOvr;
    const ovrDiff = myOvr - oppOvr;
    const diffCfg = getDiffCfg(M);

    if (won) {
      M.career.wins++;
      M.career.clubStintWins = (M.career.clubStintWins ?? M.career.wins - 1) + 1;
      M.lossStreak = 0;
      const basePrize =
        matchStage === "champions"
          ? 60000
          : matchStage.startsWith("masters")
            ? 40000
            : matchStage.endsWith("_po")
              ? 28000
              : 18000;
      const matchPrize = Math.round((basePrize * diffCfg.prizeMult) / 500) * 500;
      club.budget += matchPrize;
      M.financeLog.unshift({
        s: M.season,
        w: M.week,
        concept: `Victoria vs ${oppName} (${matchStage.toUpperCase()})`,
        amount: matchPrize
      });

      M.winStreak = (M.winStreak || 0) + 1;
      M.bestStreak = Math.max(M.bestStreak || 0, M.winStreak);

      const baseGain = matchStage === "champions" ? 7 : matchStage.startsWith("masters") ? 5 : 3;
      const upsetBonus = ovrDiff <= -3.0 ? 4 : ovrDiff <= -1.5 ? 2 : ovrDiff >= 3.0 ? -1 : 0;
      adjustBoard(M, Math.max(1, baseGain + upsetBonus));

      if (M.winStreak >= 5) {
        const streakBonus =
          Math.round(((20000 + (M.winStreak - 5) * 10000) * diffCfg.prizeMult) / 500) * 500;
        club.budget += streakBonus;
        adjustBoard(M, 3);
        M.financeLog.unshift({
          s: M.season,
          w: M.week,
          concept: `Bono Racha Ganadora (${M.winStreak}W)`,
          amount: streakBonus
        });
        addInbox(
          M,
          "RACHA",
          `BONO DE RACHA: ${M.winStreak} VICTORIAS SEGUIDAS`,
          `La directiva premia tu racha con ${fmtMoney(streakBonus)}.`
        );
      }
    } else {
      M.career.losses++;
      M.career.clubStintLosses = (M.career.clubStintLosses ?? M.career.losses - 1) + 1;
      M.winStreak = 0;
      M.lossStreak = (M.lossStreak || 0) + 1;

      const baseLoss = matchStage === "champions" ? -5 : matchStage.startsWith("masters") ? -6 : -7;
      const upsetPen = ovrDiff >= 2.5 ? -4 : ovrDiff <= -3.0 ? 2 : 0;
      const streakPen = M.lossStreak >= 2 ? -(M.lossStreak * 2) : 0;
      adjustBoard(
        M,
        baseLoss + upsetPen + streakPen,
        M.lossStreak >= 3 ? `Mala racha (${M.lossStreak} derrotas)` : null
      );
    }
  }
}

function recordMatchNews(M: ManagerCareerState, m: ManagerMatch, s: SeriesResult): void {
  if (!m.winner || !m.teamA || !m.teamB) return;
  const wTeam = m.winner;
  const lTeam = wTeam === m.teamA ? m.teamB : m.teamA;
  const winnerIsA = wTeam === m.teamA;
  const wClub = M.clubs[wTeam];
  const lClub = M.clubs[lTeam];
  const wOvr = calcRosterOvr(wClub.players, wClub.coach);
  const lOvr = calcRosterOvr(lClub.players, lClub.coach);
  const S = computeSeriesStats(s, s.maps.length, true);
  const topP = Object.values(S).sort((a, b) => parseFloat(b.rating) - parseFloat(a.rating))[0];

  // Orientar SIEMPRE marcador y parciales desde la perspectiva del GANADOR (ej. 2-0, HAV 13-5 · SUN 13-6)
  const winScoreTxt = winnerIsA ? `${m.scoreA}-${m.scoreB}` : `${m.scoreB}-${m.scoreA}`;
  const winMapsLine =
    s.maps.length > 0
      ? s.maps
          .map((mp) => {
            const wSc = winnerIsA ? mp.sc[0] : mp.sc[1];
            const lSc = winnerIsA ? mp.sc[1] : mp.sc[0];
            return `${mp.mapName.slice(0, 3).toUpperCase()} ${wSc}-${lSc}`;
          })
          .join(" · ")
      : m.mapsLine;

  if (lOvr - wOvr >= 1.8) {
    pushNewsDraft(
      M,
      buildMatchUpsetNews({
        winner: wTeam,
        loser: lTeam,
        wOvr,
        lOvr,
        scoreTxt: winScoreTxt,
        label: m.label,
        mapsLine: winMapsLine,
        mvpName: topP?.u.p.n,
        mvpRating: topP?.rating,
        mvpAcs: topP?.acs,
        winnerCoach: wClub.coach.n,
        loserCoach: lClub.coach.n
      })
    );
    return;
  }

  if (topP && parseFloat(topP.rating) >= 1.36) {
    const pTeam = s.maps[0].teams[topP.ti].name;
    const oppTeam = pTeam === m.teamA ? m.teamB : m.teamA;
    const pWon = pTeam === wTeam;
    const pIsA = pTeam === m.teamA;
    const starScoreTxt = pWon
      ? winScoreTxt
      : pIsA
        ? `${m.scoreA}-${m.scoreB}`
        : `${m.scoreB}-${m.scoreA}`;
    const starMapsLine = pWon
      ? winMapsLine
      : s.maps.length > 0
        ? s.maps
            .map((mp) => {
              const pSc = pIsA ? mp.sc[0] : mp.sc[1];
              const oSc = pIsA ? mp.sc[1] : mp.sc[0];
              return `${mp.mapName.slice(0, 3).toUpperCase()} ${pSc}-${oSc}`;
            })
            .join(" · ")
        : m.mapsLine;

    pushNewsDraft(
      M,
      buildMatchStarNews({
        playerName: topP.u.p.n,
        playerRole: topP.u.p.r,
        playerTeam: pTeam,
        oppTeam,
        rating: topP.rating,
        acs: topP.acs,
        kda: `${topP.k}/${topP.d}/${topP.a}`,
        scoreTxt: starScoreTxt,
        label: m.label,
        mapsLine: starMapsLine,
        won: pWon
      })
    );
    return;
  }

  const isCloseSeries = (m.fmt === 3 && s.maps.length === 3) || (m.fmt === 5 && s.maps.length === 5);
  const isBigStage =
    m.stage.startsWith("masters") || m.stage === "champions" || m.stage.endsWith("_po");
  const involvesUser = m.teamA === M.userTeam || m.teamB === M.userTeam;

  if (isCloseSeries && (isBigStage || involvesUser)) {
    pushNewsDraft(
      M,
      buildMatchThrillerNews({
        winner: wTeam,
        loser: lTeam,
        scoreTxt: winScoreTxt,
        label: m.label,
        mapsLine: winMapsLine,
        mvpName: topP?.u.p.n,
        mvpRating: topP?.rating,
        isInternational: m.stage.startsWith("masters") || m.stage === "champions"
      })
    );
  }
}

function generateWeeklyRumorsAndDrama(M: ManagerCareerState): void {
  const allClubs = Object.keys(M.clubs);
  const mktPace = getMarketCfg(M).id;
  const rumorProb = mktPace === "active" ? 0.85 : mktPace === "normal" ? 0.62 : 0.38;

  if (Math.random() < rumorProb) {
    const buyer = allClubs[Math.floor(Math.random() * allClubs.length)];
    const otherClubs = allClubs.filter((c) => c !== buyer);
    const seller = otherClubs[Math.floor(Math.random() * otherClubs.length)];
    const sellerStar = M.clubs[seller].players
      .slice()
      .sort((a, b) => calcPlayerOvr(b) - calcPlayerOvr(a))[0];

    if (sellerStar && Math.random() < 0.65) {
      pushNewsDraft(
        M,
        buildWeeklyRumorNews({
          buyer,
          seller,
          playerName: sellerStar.n,
          playerRole: sellerStar.r,
          playerOvr: calcPlayerOvr(sellerStar),
          playerAge: sellerStar.age,
          contractYears: sellerStar.contractYears,
          buyerBudgetFormatted: fmtMoney(M.clubs[buyer].budget),
          isFreeAgent: false
        })
      );
    } else if (M.freeAgents.length) {
      const fa = M.freeAgents[Math.floor(Math.random() * Math.min(6, M.freeAgents.length))];
      pushNewsDraft(
        M,
        buildWeeklyRumorNews({
          buyer,
          playerName: fa.n,
          playerRole: fa.r,
          playerOvr: calcPlayerOvr(fa),
          playerAge: fa.age,
          buyerBudgetFormatted: fmtMoney(M.clubs[buyer].budget),
          isFreeAgent: true
        })
      );
    }
  }

  if (Math.random() < 0.42) {
    const userClub = M.clubs[M.userTeam];
    const unhappyUserP = userClub.players.find((p) => p.transferRequested || p.morale <= 45);
    const risingKid = userClub.players.find((p) => p.isAcademy && !p.sub && p.pot >= 88);

    const mgrName = getManagerTag(M.managerProfile);
    if (unhappyUserP) {
      pushNewsDraft(
        M,
        buildWeeklyDramaNews({
          type: "unhappy_player",
          clubName: M.userTeam,
          coachName: userClub.coach.n,
          playerName: unhappyUserP.n,
          playerMorale: unhappyUserP.morale,
          managerName: mgrName
        })
      );
    } else if ((M.lossStreak || 0) >= 3) {
      pushNewsDraft(
        M,
        buildWeeklyDramaNews({
          type: "losing_streak",
          clubName: M.userTeam,
          coachName: userClub.coach.n,
          lossStreak: M.lossStreak,
          boardConfidence: M.boardConfidence,
          managerName: mgrName
        })
      );
    } else if (risingKid && Math.random() < 0.35) {
      pushNewsDraft(
        M,
        buildWeeklyDramaNews({
          type: "academy_hype",
          clubName: M.userTeam,
          coachName: userClub.coach.n,
          playerName: risingKid.n,
          playerPot: risingKid.pot,
          playerPotDisplay: formatPlayerPotDisplay(risingKid, calcPlayerOvr(risingKid)),
          managerName: mgrName
        })
      );
    } else {
      const rndClub = allClubs[Math.floor(Math.random() * allClubs.length)];
      const rndCoach = M.clubs[rndClub].coach.n;
      const kinds = ["coach_debate", "secret_strats", "staff_rumor"] as const;
      const chosen = kinds[Math.floor(Math.random() * kinds.length)];
      pushNewsDraft(
        M,
        buildWeeklyDramaNews({
          type: chosen,
          clubName: rndClub,
          coachName: rndCoach,
          activeMapsSample: M.activeMapPool.slice(0, 3).join(", ")
        })
      );
    }
  }
}

function runWeeklyTrainingAndHealth(M: ManagerCareerState): void {
  const travel = isTravelWeek(M.week);
  const weekMatches = getMatchesForWeek(M.schedule, M.week);

  for (const clubName of Object.keys(M.clubs)) {
    const club = M.clubs[clubName];
    const isUser = clubName === M.userTeam;
    const mode = isUser ? TRAINING_MODES[M.training] || TRAINING_MODES.balanced : TRAINING_MODES.balanced;

    if (isUser) {
      M.nextMatchPrepBonus = mode.matchPrepBonus || 0;
      if (mode.cost > 0 && club.budget >= mode.cost) {
        club.budget -= mode.cost;
        M.financeLog.unshift({ s: M.season, w: M.week, concept: mode.name, amount: -mode.cost });
      }
      if (mode.trainsMap) {
        const targetMap: MapName = M.prepMapTarget || M.activeMapPool[0] || "Ascent";
        const prev = M.mapPrep[targetMap] || 0;
        if (prev < 0.045) {
          M.mapPrep[targetMap] = Number(Math.min(0.045, prev + 0.015).toFixed(3));
          addInbox(
            M,
            "TÁCTICA",
            `Preparación de ${targetMap}`,
            `El equipo elevó su dominio táctico en ${targetMap} a +${(M.mapPrep[targetMap]! * 100).toFixed(1)}%.`
          );
        }
      }
    }

    const payroll = club.players.reduce((s, p) => s + (p.salary || 2500), 0);
    const salaryCap = isUser ? calcClubSalaryCap(club, M.settings.difficulty) : Infinity;
    const luxuryTax = isUser ? calcWeeklyLuxuryTax(payroll, salaryCap) : 0;
    const facilityUpkeep = isUser ? calcFacilityWeeklyUpkeep(club) : 0;
    const net = club.sponsorWeekly - payroll - luxuryTax - facilityUpkeep;
    club.budget += net;
    if (isUser) {
      M.financeLog.unshift({
        s: M.season,
        w: M.week,
        concept: `Semanal (Sponsors ${fmtMoney(club.sponsorWeekly)} - Nómina ${fmtMoney(payroll)})`,
        amount: club.sponsorWeekly - payroll
      });
      if (facilityUpkeep > 0) {
        M.financeLog.unshift({
          s: M.season,
          w: M.week,
          concept: "Mantenimiento de Infraestructura",
          amount: -facilityUpkeep
        });
      }
      if (luxuryTax > 0) {
        M.financeLog.unshift({
          s: M.season,
          w: M.week,
          concept: `Impuesto de Lujo (Nómina > Tope ${fmtMoney(salaryCap)})`,
          amount: -luxuryTax
        });
        adjustBoard(M, -2);
      }

      // Vigencia y cumplimiento de Sponsors extra activos
      if (Array.isArray(club.activeSponsors) && club.activeSponsors.length > 0) {
        const remainingSponsors = [];
        for (const rawSp of club.activeSponsors) {
          const sp = normalizeActiveSponsor(rawSp);
          const comp = evaluateSponsorCompliance(M, sp);
          sp.weeksRemaining = Math.max(0, sp.weeksRemaining - 1);
          sp.breachWeeks = comp.ok ? 0 : sp.breachWeeks + 1;

          if (sp.breachWeeks >= 3) {
            club.sponsorWeekly = Math.max(12000, club.sponsorWeekly - sp.weekly);
            addInbox(
              M,
              "SPONSOR",
              `Rescisión de contrato: ${sp.name}`,
              `${sp.name} canceló su acuerdo (-${fmtMoney(sp.weekly)}/sem) por incumplir 3 semanas seguidas la cláusula "${sp.reqLabel}".`
            );
            continue;
          }

          if (sp.weeksRemaining <= 0) {
            club.sponsorWeekly = Math.max(12000, club.sponsorWeekly - sp.weekly);
            const loyaltyBonus = sp.weekly * 2;
            club.budget += loyaltyBonus;
            M.financeLog.unshift({
              s: M.season,
              w: M.week,
              concept: `Bono cierre contrato Sponsor: ${sp.name}`,
              amount: loyaltyBonus
            });
            addInbox(
              M,
              "SPONSOR",
              `Contrato completado: ${sp.name}`,
              `Finalizó el vínculo con ${sp.name} cumpliendo objetivos. Recibiste un bono de fidelidad de ${fmtMoney(loyaltyBonus)}.`
            );
            continue;
          }

          remainingSponsors.push(sp);
        }
        club.activeSponsors = remainingSponsors;
      }

      if (M.financeLog.length > 160) M.financeLog = M.financeLog.slice(0, 160);

      // Química de plantilla y recuperación de adaptación
      if ((M.adaptationWeeks || 0) > 0) {
        M.adaptationWeeks = Math.max(0, M.adaptationWeeks - 1);
      }
      const chemGain = M.training === "comms_team" ? 7 : 3;
      M.rosterChemistry = clamp((M.rosterChemistry ?? 84) + chemGain, 45, 100);

      if (club.budget < 0) {
        const defPen = club.budget < -60000 ? -6 : -3;
        adjustBoard(M, defPen, club.budget < -60000 ? "Déficit severo" : null);
        if (club.budget < -50000) {
          addInbox(
            M,
            "FINANZAS",
            "Alerta de Déficit",
            `Tu caja está en ${fmtMoney(club.budget)}. Ajusta sueldos o vende jugadores.`
          );
        }
      }
      const startersNow = club.players.filter((p) => !p.sub && !(p.injuredWeeks > 0));
      if (startersNow.length) {
        const avgMor = startersNow.reduce((s, p) => s + p.morale, 0) / startersNow.length;
        const avgFat = startersNow.reduce((s, p) => s + p.fatigue, 0) / startersNow.length;
        if (avgMor < 55) adjustBoard(M, -3);
        if (avgFat > 74) adjustBoard(M, -2);
      }
    }

    const ghCfg = isUser
      ? getGamingHouseFatigueConfig(club)
      : { gainMult: 1, passiveRecovery: 0, injuryMult: 1 };
    const byeClubWeek = Boolean(getUserByeInfoForWeek(M.schedule, clubName, M.week));
    const clubStarters = club.players.filter((p) => !p.sub && !(p.injuredWeeks > 0)).slice(0, 5);
    const lineupAdapt = evaluateLineupAdaptation(clubStarters);
    const hasClubMatchThisWeek = weekMatches.some(
      (m) => m.teamA === clubName || m.teamB === clubName
    );

    club.players.forEach((p) => {
      const adaptTick = advanceWeeklyPlayerAdaptation(p, {
        club,
        starters: clubStarters,
        lineupEval: lineupAdapt,
        training: isUser ? M.training : "balanced",
        hasOfficialMatchThisWeek: hasClubMatchThisWeek,
        isOffseason: false,
        saveId: M.saveId
      });
      if (isUser && adaptTick.revealedNow && !adaptTick.completedNow && getPlayerAdaptationPct(p) < 100) {
        const disp = formatAdaptationSpeedDisplay(p);
        addInbox(
          M,
          "ADAPTACIÓN",
          `Ritmo de adaptación evaluado: ${p.n}`,
          `Tras 4 semanas en el primer equipo, el staff confirma el perfil de ${p.n}: ${disp.label} (${disp.estWeeksText} restantes).`
        );
      }
      if (isUser && adaptTick.completedNow) {
        addInbox(
          M,
          "ADAPTACIÓN",
          `Adaptación completada: ${p.n} (100%)`,
          `${p.n} se integró por completo al sistema de ${M.userTeam} y rinde sin penalización de adaptación.`
        );
      }

      if (p.injuredWeeks > 0) {
        p.injuredWeeks--;
        p.fatigue = clamp(
          p.fatigue - (travel ? 30 : byeClubWeek ? 28 : 24) - ghCfg.passiveRecovery,
          0,
          100
        );
        if (p.injuredWeeks === 0) {
          const prevInj = p.injuryType;
          p.injuryType = "";
          p.morale = clamp(p.morale + 6, 20, 100);
          if (isUser) {
            addInbox(M, "MÉDICO", `ALTA MÉDICA: ${p.n}`, `${p.n} superó su ${prevInj} y vuelve a estar disponible.`);
          }
        }
        return;
      }

      const discFactor = 1 - Math.max(0, club.coach.disc - 75) / 160;
      let fDelta =
        mode.fatigueDelta > 0
          ? Math.round(mode.fatigueDelta * discFactor * ghCfg.gainMult)
          : mode.fatigueDelta;
      fDelta -= ghCfg.passiveRecovery;
      if (travel) fDelta -= 15;
      else if (byeClubWeek) fDelta -= 12;
      p.fatigue = clamp(p.fatigue + fDelta, 0, 100);
      p.morale = clamp(p.morale + mode.moraleDelta + (travel ? 2 : byeClubWeek ? 2 : 0), 15, 100);

      let focusKeys: DeltaStatKey[] = mode.focus;
      if (mode.roleAdaptive) {
        const pr = getPrimaryRoleFromStr(p.r);
        focusKeys =
          pr === "Duelista"
            ? ["aim", "fd", "entry"]
            : pr === "Iniciador"
              ? ["util", "igl", "cons"]
              : pr === "Controlador"
                ? ["util", "clutch", "igl"]
                : pr === "Centinela"
                  ? ["clutch", "aim", "cons"]
                  : ["aim", "util", "cons"];
      }
      grantPlayerProgression(
        M,
        p,
        club.coach,
        (mode.xpBase || 17) * (p.sub ? 0.65 : 1.0),
        focusKeys,
        isUser,
        false,
        mode.hushMult || 1.0
      );
      checkPlayerInjury(
        M,
        club,
        p,
        (travel ? mode.injuryMult * 0.35 : mode.injuryMult * 0.75) * ghCfg.injuryMult,
        isUser
      );

      if (isUser) {
        advancePlayerLearning(M, p, club);
        if (mode.extraLearnTick && p.learning && Math.random() < 0.45) {
          advancePlayerLearning(M, p, club);
        }

        if (p.forSale) p.weeksOnMarket = (p.weeksOnMarket || 0) + 1;
        if (p.promisedRole === "starter" && p.sub && !(p.injuredWeeks > 0)) {
          p.unhappyWeeks = (p.unhappyWeeks || 0) + 1;
          p.morale = clamp(p.morale - 6, 15, 100);
          if (p.unhappyWeeks === 2) {
            addInbox(
              M,
              "CONTRATO",
              `${p.n} reclama titularidad`,
              `${p.n} tiene promesa de Titular garantizado y lleva 2 semanas en banca (Moral ${p.morale}).`
            );
          } else if (p.unhappyWeeks >= 3 && !p.transferRequested) {
            p.transferRequested = true;
            p.forSale = true;
            adjustBoard(M, -3);
            addInbox(
              M,
              "CONTRATO",
              `${p.n} PIDE SALIR DEL CLUB`,
              `Por incumplir su promesa de titularidad, ${p.n} pidió traspaso y entró al mercado.`
            );
          }
        } else if (!p.sub) {
          p.unhappyWeeks = Math.max(0, (p.unhappyWeeks || 0) - 1);
        }
      }
    });
    if (isUser) {
      club.players.forEach((p) => {
        maybeRevealPlayerPotential(M, p, true, true);
      });
    }
  }

  advanceCoachCourse(M);

  // Avance de misiones activas de la Red de Ojeo
  if (Array.isArray(M.scoutMissions) && M.scoutMissions.length) {
    const db = useDbStore.getState();
    const stillActive = [];
    for (const ms of M.scoutMissions) {
      ms.weeksLeft--;
      if (ms.weeksLeft <= 0) {
        const found = resolveScoutMissionProspects(ms, M, db.teams, db.academies, db.teamMeta);
        M.scoutedPool = [...found, ...(M.scoutedPool || [])].slice(0, 18);
        const regCfg = SCOUT_REGIONS.find((r) => r.id === ms.region);
        addInbox(
          M,
          "OJEO",
          `Informe completado: ${regCfg?.label || ms.region}`,
          `Tus ojeadores descubrieron ${found.length} prospectos (${found.map((f) => f.player.n).join(", ")}). Revisa Academia → Red de Ojeo para realizar informe profundo.`
        );
      } else {
        stillActive.push(ms);
      }
    }
    M.scoutMissions = stillActive;
  }
}

function processStageTransitions(
  M: ManagerCareerState,
  stageNum: 1 | 2,
  seriesByMatchId?: Map<string, SeriesResult>
): void {
  const stageObj = stageNum === 1 ? M.schedule.stage1 : M.schedule.stage2;

  if (!stageObj.poSeeded && stageObj.matches.every((m) => m.played)) {
    const st = computeStageStandings(stageObj, M.clubs);
    stageObj.playoffs[0].teamA = st[0].team;
    stageObj.playoffs[0].teamB = st[3].team;
    stageObj.playoffs[1].teamA = st[1].team;
    stageObj.playoffs[1].teamB = st[2].team;
    stageObj.poSeeded = true;

    const myPos = st.findIndex((x) => x.team === M.userTeam) + 1;
    if (myPos > 0 && myPos <= 4) {
      M.boardConfidence = clamp(M.boardConfidence + 6, -100, 100);
      addInbox(
        M,
        "LIGA",
        `Stage ${stageNum}: Clasificados a Playoffs (#${myPos})`,
        `${M.userTeam} aseguró su lugar en Semifinales Bo3.`
      );
    } else if (myPos > 4) {
      adjustBoard(M, -12, `Stage ${stageNum}: Fuera de Playoffs (#${myPos})`);
      addInbox(
        M,
        "LIGA",
        `Stage ${stageNum}: Fuera de Playoffs (#${myPos})`,
        "No se alcanzó el Top 4 regional. Usa las semanas libres para entrenar o fichar."
      );
    }
  }

  const gfReg = stageObj.playoffs[2];
  if (!stageObj.mastersSeeded && gfReg.played && gfReg.winner && gfReg.teamA && gfReg.teamB) {
    stageObj.regChamp = gfReg.winner;
    const runnerUp = gfReg.winner === gfReg.teamA ? gfReg.teamB : gfReg.teamA;
    M.schedule.vctPoints[stageObj.regChamp] = (M.schedule.vctPoints[stageObj.regChamp] || 0) + 5;
    M.schedule.vctPoints[runnerUp] = (M.schedule.vctPoints[runnerUp] || 0) + 3;

    if (stageObj.regChamp === M.userTeam) {
      rewardUserTitle(M, "regional", stageObj.leagueName, 100000, 25, {
        match: gfReg,
        series: seriesByMatchId?.get(gfReg.id),
        vctPoints: 5
      });
    } else if (runnerUp === M.userTeam) {
      M.clubs[M.userTeam].budget += 55000;
      M.boardConfidence = clamp(M.boardConfidence + 10, -100, 100);
      M.financeLog.unshift({
        s: M.season,
        w: M.week,
        concept: `Subcampeón ${stageObj.leagueName}`,
        amount: 55000
      });
      const venues = getSeasonVenues(M.season);
      const mVenue = stageNum === 1 ? venues.masters1 : venues.masters2;
      addInbox(
        M,
        "MASTERS",
        `Clasificados a VCT Masters ${mVenue.city} (${mVenue.arena})`,
        `Premio de $55,000 (+10 Confianza). Tienes 2 semanas de viaje hacia ${mVenue.city}, ${mVenue.country} antes de Cuartos de Final.`
      );
    }

    const isUserChallengers = Boolean(
      M.customClub?.isCustomClub && M.customClub.division === "challengers"
    );
    const isVctEligible = (t: string) =>
      !M.clubs[t]?.isChallengersClub && !(isUserChallengers && t === M.userTeam);

    const userReg = M.clubs[stageObj.regChamp]?.reg || M.clubs[M.userTeam].reg;
    const { qfPairs } = selectBalancedMastersSeedings(
      M.clubs,
      M.schedule.vctPoints,
      userReg,
      stageObj.regChamp,
      runnerUp,
      isVctEligible,
      2.0
    );

    const ms = stageObj.masters;
    qfPairs.forEach(([teamA, teamB], idx) => {
      if (ms[idx]) {
        ms[idx].teamA = teamA;
        ms[idx].teamB = teamB;
      }
    });
    stageObj.mastersSeeded = true;
  }

  const gfMs = stageObj.masters[6];
  if (!stageObj.mastersChamp && gfMs.played && gfMs.winner && gfMs.teamA && gfMs.teamB) {
    stageObj.mastersChamp = gfMs.winner;
    const runnerUp = gfMs.winner === gfMs.teamA ? gfMs.teamB : gfMs.teamA;
    M.schedule.vctPoints[stageObj.mastersChamp] =
      (M.schedule.vctPoints[stageObj.mastersChamp] || 0) + 7;
    M.schedule.vctPoints[runnerUp] = (M.schedule.vctPoints[runnerUp] || 0) + 4;

    const isUserChal = Boolean(
      M.customClub?.isCustomClub && M.customClub.division === "challengers"
    );
    Object.keys(M.clubs).forEach((c) => {
      if (
        !M.clubs[c].isChallengersClub &&
        !(isUserChal && c === M.userTeam) &&
        !stageObj.leagueTeams.includes(c)
      ) {
        const ovr = calcRosterOvr(M.clubs[c].players, M.clubs[c].coach);
        M.schedule.vctPoints[c] =
          (M.schedule.vctPoints[c] || 0) + Math.max(1, Math.round((ovr - 80) * 0.55 + Math.random() * 3));
      }
    });

    const mVenueEnd = stageNum === 1 ? getSeasonVenues(M.season).masters1 : getSeasonVenues(M.season).masters2;
    if (stageObj.mastersChamp === M.userTeam) {
      rewardUserTitle(M, "masters", `VCT Masters ${mVenueEnd.city}`, 350000, 35, {
        match: gfMs,
        series: seriesByMatchId?.get(gfMs.id),
        vctPoints: 7
      });
    } else if (runnerUp === M.userTeam) {
      M.clubs[M.userTeam].budget += 150000;
      M.boardConfidence = clamp(M.boardConfidence + 16, -100, 100);
      M.financeLog.unshift({
        s: M.season,
        w: M.week,
        concept: `Subcampeón VCT Masters ${mVenueEnd.city}`,
        amount: 150000
      });
      addInbox(
        M,
        "MASTERS",
        `Subcampeones de VCT Masters ${mVenueEnd.city} (${mVenueEnd.arena})`,
        "Gran campaña internacional: +$150,000 (+16 Confianza)."
      );
    }

    // Check VCT all-time international titles record
    const book = ensureRecordBook(M);
    const totalTitles = countClubIntlTitlesInCareer(M, stageObj.mastersChamp);
    const titleEvs = evaluateClubIntlTitlesRecord(book, {
      matchId: `M_${M.season}_MASTERS${stageNum}_${gfMs.id}`,
      clubName: stageObj.mastersChamp,
      totalIntlTitles: totalTitles,
      tournament: `VCT Masters ${mVenueEnd.city}`,
      season: M.season,
      week: M.week
    });
    applyManagerRecordEventsAndBonuses(M, titleEvs, buildActivePlayerClubMap(M));
  }
}

function seedChampionsIfReady(M: ManagerCareerState): void {
  const sc = M.schedule;
  if (sc.championsSeeded || !sc.stage2.mastersChamp) return;

  const guaranteed = Array.from(
    new Set(
      [
        sc.stage1.regChamp,
        sc.stage1.mastersChamp,
        sc.stage2.regChamp,
        sc.stage2.mastersChamp
      ].filter((x): x is string => Boolean(x))
    )
  );

  const isUserChallengers = Boolean(
    M.customClub?.isCustomClub && M.customClub.division === "challengers"
  );
  const isVctEligible = (c: string) =>
    !M.clubs[c]?.isChallengersClub && !(isUserChallengers && c === M.userTeam);

  const { qualifiers: top16, r16Pairs } = selectBalancedChampionsSeedings(
    M.clubs,
    sc.vctPoints,
    guaranteed,
    isVctEligible
  );

  r16Pairs.forEach(([teamA, teamB], i) => {
    if (sc.champions[i]) {
      sc.champions[i].teamA = teamA;
      sc.champions[i].teamB = teamB;
    }
  });
  sc.championsSeeded = true;

  if (isUserChallengers) return;

  const chVenue = getSeasonVenues(M.season).champions;
  if (top16.includes(M.userTeam)) {
    M.boardConfidence = clamp(M.boardConfidence + 10, -100, 100);
    addInbox(
      M,
      "CHAMPIONS",
      `CLASIFICADOS A CHAMPIONS ${chVenue.city.toUpperCase()} ${M.season}`,
      `${M.userTeam} entra al cuadro de 16 (4 cupos/región) rumbo al ${chVenue.arena} (${chVenue.city}, ${chVenue.country}). Tienes 2 semanas de viaje y preparación antes de Octavos (Semana 29).`
    );
  } else {
    adjustBoard(M, -14, "Sin clasificación a Champions");
    addInbox(
      M,
      "CHAMPIONS",
      `Fuera de VALORANT Champions ${chVenue.city} ${M.season}`,
      `${M.userTeam} no alcanzó los 4 cupos regionales ni título directo para Champions ${chVenue.city}.`
    );
  }
}

function processChallengersTransitions(
  M: ManagerCareerState,
  seriesByMatchId?: Map<string, SeriesResult>
): void {
  const ch = M.schedule.challengers;
  if (!ch) return;

  const processSplit = (splitNum: 1 | 2) => {
    const split = splitNum === 1 ? ch.split1 : ch.split2;
    if (!split.poSeeded && split.matches.every((m) => m.played)) {
      const st = computeChallengersStandings(split, M.clubs);
      if (st.length >= 4) {
        split.playoffs[0].teamA = st[0].team;
        split.playoffs[0].teamB = st[3].team;
        split.playoffs[1].teamA = st[1].team;
        split.playoffs[1].teamB = st[2].team;
        split.poSeeded = true;

        // Regular season Ascension points
        st.forEach((row, idx) => {
          const pts = idx === 0 ? 4 : idx === 1 ? 3 : idx <= 3 ? 2 : idx <= 5 ? 1 : 0;
          ch.ascensionPoints[row.team] = (ch.ascensionPoints[row.team] || 0) + pts;
        });

        const myPos = st.findIndex((x) => x.team === M.userTeam) + 1;
        if (myPos > 0 && myPos <= 4) {
          M.boardConfidence = clamp(M.boardConfidence + 7, -100, 100);
          addInbox(
            M,
            "CHALLENGERS",
            `Challengers Split ${splitNum}: Clasificados a Playoffs (#${myPos})`,
            `${M.userTeam} aseguró Top 4 en Challengers ${ch.region} y disputa las Semifinales Bo3.`
          );
        } else if (myPos > 4) {
          adjustBoard(M, -8, `Challengers Split ${splitNum}: Fuera de Playoffs (#${myPos})`);
          addInbox(
            M,
            "CHALLENGERS",
            `Challengers Split ${splitNum}: Fuera de Playoffs (#${myPos})`,
            `No se alcanzó el Top 4 del Split ${splitNum}. Aprovecha la ventana para reforzar el roster con descartes de academia.`
          );
        }
      }
    }

    const gf = split.playoffs[2];
    if (!split.splitChamp && gf.played && gf.winner && gf.teamA && gf.teamB) {
      split.splitChamp = gf.winner;
      const runnerUp = gf.winner === gf.teamA ? gf.teamB : gf.teamA;
      ch.ascensionPoints[split.splitChamp] = (ch.ascensionPoints[split.splitChamp] || 0) + 6;
      ch.ascensionPoints[runnerUp] = (ch.ascensionPoints[runnerUp] || 0) + 3;

      if (split.splitChamp === M.userTeam) {
        rewardUserTitle(M, "regional", `Challengers ${ch.region} Split ${splitNum}`, 42000, 14, {
          match: gf,
          series: seriesByMatchId?.get(gf.id)
        });
      } else if (runnerUp === M.userTeam) {
        M.clubs[M.userTeam].budget += 22000;
        M.boardConfidence = clamp(M.boardConfidence + 8, -100, 100);
        M.financeLog.unshift({
          s: M.season,
          w: M.week,
          concept: `Subcampeón Challengers ${ch.region} Split ${splitNum}`,
          amount: 22000
        });
        addInbox(
          M,
          "CHALLENGERS",
          `Subcampeones de Challengers Split ${splitNum}`,
          `+$22,000 en caja y +3 puntos clave rumbo a VCT Ascension ${ch.region}.`
        );
      }
    }
  };

  processSplit(1);
  processSplit(2);

  // Seed VCT Ascension (Top 4 regional Challengers) once Split 2 concludes
  if (!ch.ascensionSeeded && ch.split2.splitChamp) {
    const guaranteed = Array.from(
      new Set([ch.split1.splitChamp, ch.split2.splitChamp].filter((x): x is string => Boolean(x)))
    );
    const ranked = ch.split2.leagueTeams.slice().sort((a, b) => {
      const diff = (ch.ascensionPoints[b] || 0) - (ch.ascensionPoints[a] || 0);
      if (diff !== 0) return diff;
      const ovrB = M.clubs[b] ? calcRosterOvr(M.clubs[b].players, M.clubs[b].coach) : 75;
      const ovrA = M.clubs[a] ? calcRosterOvr(M.clubs[a].players, M.clubs[a].coach) : 75;
      return ovrB - ovrA;
    });
    const top4 = [...guaranteed];
    ranked.forEach((t) => {
      if (top4.length < 4 && !top4.includes(t)) top4.push(t);
    });

    if (top4.length === 4) {
      ch.ascension[0].teamA = top4[0];
      ch.ascension[0].teamB = top4[3];
      ch.ascension[1].teamA = top4[1];
      ch.ascension[1].teamB = top4[2];
      ch.ascensionSeeded = true;

      if (top4.includes(M.userTeam)) {
        M.boardConfidence = clamp(M.boardConfidence + 12, -100, 100);
        addInbox(
          M,
          "ASCENSION",
          `CLASIFICADOS A VCT ASCENSION ${ch.region} ${M.season}`,
          `${M.userTeam} está entre los 4 finalistas de ${ch.region}. ¡Gana el torneo en Semanas 28–30 para ascender oficialmente a la liga VCT!`
        );
      } else {
        addInbox(
          M,
          "ASCENSION",
          `Fuera de VCT Ascension ${ch.region}`,
          `Los 4 clasificados a Ascension son: ${top4.join(", ")}. Prepara el proyecto para atacar el ascenso la próxima temporada.`
        );
      }
    }
  }

  // Resolve Ascension Champion -> Promote to VCT next season!
  const ascGf = ch.ascension[2];
  if (!ch.ascensionChamp && ascGf.played && ascGf.winner && ascGf.teamA && ascGf.teamB) {
    ch.ascensionChamp = ascGf.winner;
    const runnerUp = ascGf.winner === ascGf.teamA ? ascGf.teamB : ascGf.teamA;

    if (ch.ascensionChamp === M.userTeam) {
      rewardUserTitle(M, "regional", `VCT Ascension ${ch.region}`, 160000, 32, {
        match: ascGf,
        series: seriesByMatchId?.get(ascGf.id)
      });
      if (M.customClub) {
        M.customClub.pendingPromotion = true;
      }
      pushNewsDraft(M, {
        cat: "OFICIAL",
        source: `VCT ASCENSION ${ch.region}`,
        headline: `¡HISTORIA PURA! ${M.userTeam} conquista VCT Ascension ${ch.region} y asciende a VCT`,
        body: `Nacido desde cero en Challengers con talentos de academias rivales, ${M.userTeam} derrotó a ${runnerUp} (${ascGf.scoreA}-${ascGf.scoreB}) en la Gran Final y jugará la liga oficial VCT ${ch.region} la próxima temporada.`,
        quote: `"Nos cerraron las puertas en Tier-1; abrimos nuestra propia puerta ganando Ascension." — ${M.userTeam}`,
        teams: [M.userTeam, runnerUp],
        hot: true
      });
      addInbox(
        M,
        "ASCENSO VCT",
        `¡ASCENSO OFICIAL A VCT ${ch.region}!`,
        `Conquistaste VCT Ascension ${ch.region} (+$160,000). Al iniciar la próxima temporada entrarás a la liga oficial VCT con ingresos de franquicia, sponsors Tier-1 y acceso al mercado élite.`
      );
    } else if (runnerUp === M.userTeam) {
      M.clubs[M.userTeam].budget += 65000;
      M.boardConfidence = clamp(M.boardConfidence + 12, -100, 100);
      M.financeLog.unshift({
        s: M.season,
        w: M.week,
        concept: `Subcampeón VCT Ascension ${ch.region}`,
        amount: 65000
      });
      addInbox(
        M,
        "ASCENSION",
        `A un paso de VCT: Subcampeón de Ascension ${ch.region}`,
        `${ch.ascensionChamp} se llevó el boleto a VCT, pero tu campaña suma +$65,000 y gran reputación para volver más fuerte el próximo año.`
      );
    }
  }
}

function triggerBoardSacking(M: ManagerCareerState, title: string, detail: string): void {
  M.fired = true;
  M.pendingBoardMeeting = null;
  const rescueClubs = Object.keys(M.clubs)
    .filter((c) => c !== M.userTeam)
    .sort(
      (a, b) =>
        calcRosterOvr(M.clubs[a].players, M.clubs[a].coach) -
        calcRosterOvr(M.clubs[b].players, M.clubs[b].coach)
    )
    .slice(0, 6)
    .sort(() => Math.random() - 0.5)
    .slice(0, 3);
  M.pendingJobOffers = rescueClubs.map((c) => ({
    club: c,
    reg: M.clubs[c].reg,
    ovr: calcRosterOvr(M.clubs[c].players, M.clubs[c].coach),
    budget: M.clubs[c].budget,
    reason: "Proyecto de reconstrucción"
  }));
  addInbox(M, "DESPIDO", title, detail);
}

function evaluateObjectiveProgressAndMeetings(M: ManagerCareerState, isSeasonClose = false): void {
  const club = M.clubs[M.userTeam];
  const obj = M.schedule.objective;
  if (!obj || M.fired || M.ended) return;

  if (club.players.some((p) => p.isAcademy && !p.sub && !(p.injuredWeeks > 0))) {
    obj.academyStarterPromoted = true;
  }

  if (obj.tier === "contender") {
    const wonReg = M.schedule.stage1.regChamp === M.userTeam || M.schedule.stage2.regChamp === M.userTeam;
    if (!wonReg) {
      const sVenues = getSeasonVenues(M.season);
      const checks: Array<{ key: number; seeded: boolean; inEvent: boolean; label: string; pen: number }> = [
        {
          key: 1,
          seeded: M.schedule.stage1.mastersSeeded,
          inEvent: M.schedule.stage1.masters.some((m) => m.teamA === M.userTeam || m.teamB === M.userTeam),
          label: `VCT Masters ${sVenues.masters1.city}`,
          pen: -12
        },
        {
          key: 2,
          seeded: M.schedule.stage2.mastersSeeded,
          inEvent: M.schedule.stage2.masters.some((m) => m.teamA === M.userTeam || m.teamB === M.userTeam),
          label: `VCT Masters ${sVenues.masters2.city}`,
          pen: -12
        },
        {
          key: 3,
          seeded: M.schedule.championsSeeded,
          inEvent: M.schedule.champions.some((m) => m.teamA === M.userTeam || m.teamB === M.userTeam),
          label: `VALORANT Champions ${sVenues.champions.city} ${M.season}`,
          pen: -10
        }
      ];

      for (const c of checks) {
        if (c.seeded && !c.inEvent && !obj.missedInternationalsNotified.includes(c.key)) {
          obj.missedInternationalsNotified.push(c.key);
          adjustBoard(M, c.pen, `Fuera de ${c.label}`);
          pushNewsDraft(
            M,
            buildObjectiveRiskNews({
              teamName: M.userTeam,
              eventLabel: c.label,
              boardConfidence: M.boardConfidence
            })
          );
        }
      }
    }
  }

  const evalRes = evaluateSeasonObjective(M);

  if (evalRes.canTriggerEarlyReward) {
    obj.rewarded = true;
    const diffCfg = getDiffCfg(M);
    const bonusBudget = Math.round((obj.rewardBudget * diffCfg.prizeMult) / 1000) * 1000;
    const early = M.week < 33;
    club.budget += bonusBudget;
    M.career.objectiveRepBonus = (M.career.objectiveRepBonus || 0) + obj.rewardRep;
    adjustBoard(M, 12, "Objetivo de temporada cumplido");
    M.financeLog.unshift({
      s: M.season,
      w: M.week,
      concept: `Bono Objetivo ${obj.tierLabel}${early ? " (Anticipado)" : ""}`,
      amount: bonusBudget
    });
    addInbox(
      M,
      "DIRECTIVA",
      `OBJETIVO CUMPLIDO: +${fmtMoney(bonusBudget)} y +${obj.rewardRep} REP`,
      `Completaste "${obj.label}". La directiva liberó ${fmtMoney(bonusBudget)} extra para fichajes y tu reputación de manager subió +${obj.rewardRep} puntos.`
    );
    pushNewsDraft(
      M,
      buildObjectiveCompletedNews({
        teamName: M.userTeam,
        tierLabel: obj.tierLabel,
        objectiveLabel: obj.label,
        bonusFormatted: fmtMoney(bonusBudget),
        repGain: obj.rewardRep,
        early,
        managerName: getManagerTag(M.managerProfile)
      })
    );
    return;
  }

  const shouldTriggerMeeting =
    !obj.meetingTriggered &&
    !obj.meetingResolved &&
    !M.pendingBoardMeeting &&
    (evalRes.failedAfterStage2 ||
      (isSeasonClose && evalRes.failedSeasonFinal) ||
      (evalRes.tier === "giant" && evalRes.failedSeasonFinal));

  if (shouldTriggerMeeting) {
    obj.meetingTriggered = true;
    M.pendingBoardMeeting = {
      season: M.season,
      week: M.week,
      phaseLabel: isSeasonClose ? `CIERRE TEMPORADA ${M.season}` : "FIN DE STAGE 2",
      tier: evalRes.tier,
      tierLabel: evalRes.tierLabel,
      objectiveLabel: evalRes.label,
      reason: evalRes.failureReason,
      giantNoTitle: evalRes.giantNoTitle
    };
    addInbox(
      M,
      "DIRECTIVA",
      "CONVOCATORIA URGENTE: REUNIÓN FINAL DE DIRECTIVA",
      `Incumplimiento del objetivo (${evalRes.failureReason}). Debes comparecer ante la junta antes de continuar.`
    );
  }
}

function closeCurrentSeason(
  M: ManagerCareerState,
  seriesByMatchId?: Map<string, SeriesResult>
): void {
  const sc = M.schedule;
  if (sc.seasonClosed) return;
  sc.seasonClosed = true;

  const closeVenues = getSeasonVenues(M.season);
  const gfCh = sc.champions[sc.champions.length - 1];
  if (gfCh && gfCh.played && gfCh.winner && gfCh.teamA && gfCh.teamB) {
    sc.championsChamp = gfCh.winner;
    const runnerUp = gfCh.winner === gfCh.teamA ? gfCh.teamB : gfCh.teamA;
    if (sc.championsChamp === M.userTeam) {
      rewardUserTitle(M, "champions", `VALORANT Champions ${closeVenues.champions.city}`, 1000000, 50, {
        match: gfCh,
        series: seriesByMatchId?.get(gfCh.id)
      });
    } else if (runnerUp === M.userTeam) {
      M.clubs[M.userTeam].budget += 400000;
      M.boardConfidence = clamp(M.boardConfidence + 25, -100, 100);
      M.financeLog.unshift({
        s: M.season,
        w: 33,
        concept: `Subcampeón Champions ${closeVenues.champions.city} ${M.season}`,
        amount: 400000
      });
      addInbox(
        M,
        "CHAMPIONS",
        `Subcampeones del Mundo en ${closeVenues.champions.city} (${M.season})`,
        `Premio de $400,000 ingresado (+25 Confianza) en el ${closeVenues.champions.arena}.`
      );
    }

    // Check VCT all-time international titles record for Champions winner
    const book = ensureRecordBook(M);
    const prevCount =
      (PRE_2027_INTL_TITLES[sc.championsChamp] || 0) +
      (M.seasonHistory || []).reduce(
        (acc, sh) =>
          acc +
          (sh.m1 === sc.championsChamp ? 1 : 0) +
          (sh.m2 === sc.championsChamp ? 1 : 0) +
          (sh.champions === sc.championsChamp ? 1 : 0),
        0
      ) +
      (sc.stage1.mastersChamp === sc.championsChamp ? 1 : 0) +
      (sc.stage2.mastersChamp === sc.championsChamp ? 1 : 0) +
      1;
    const chTitleEvs = evaluateClubIntlTitlesRecord(book, {
      matchId: `M_${M.season}_CHAMPIONS_${gfCh.id}`,
      clubName: sc.championsChamp,
      totalIntlTitles: prevCount,
      tournament: `VALORANT Champions ${closeVenues.champions.city}`,
      season: M.season,
      week: M.week
    });
    applyManagerRecordEventsAndBonuses(M, chTitleEvs, buildActivePlayerClubMap(M));
  }

  M.seasonHistory.unshift({
    season: M.season,
    club: M.userTeam,
    m1: sc.stage1.mastersChamp || "-",
    m2: sc.stage2.mastersChamp || "-",
    champions: sc.championsChamp || "-",
    ovrEnd: calcRosterOvr(M.clubs[M.userTeam].players, M.clubs[M.userTeam].coach)
  });

  // Gala de Premios de Temporada antes de limpiar seasonMaps/seasonRatingSum
  const awardRec = computeSeasonAwards(M);
  M.seasonAwards = [awardRec, ...(M.seasonAwards || [])].slice(0, 12);
  addInbox(
    M,
    "GALA VCT",
    `Premios de Temporada ${M.season}`,
    `MVP: ${awardRec.mvp.name} (${awardRec.mvp.club}, ${awardRec.mvp.rating}) · Novato: ${awardRec.rookieOfYear.name} (${awardRec.rookieOfYear.club}) · Mejor Coach: ${awardRec.coachOfYear.name} (${awardRec.coachOfYear.club}).`
  );

  evaluateObjectiveProgressAndMeetings(M, true);

  const db = useDbStore.getState();
  const retiredPlayers: RetiredPlayerSummary[] = [];
  const expiredUserPlayers: string[] = [];
  let totalExpiredLeague = 0;

  // Revelar potenciales pendientes del club del usuario al cerrar el año
  M.clubs[M.userTeam].players.forEach((p) => {
    if (p.potRevealed === false) {
      p.potRevealed = true;
      p.pot = Math.max(p.pot || calcPlayerOvr(p), calcPlayerOvr(p));
    }
  });

  for (const cName of Object.keys(M.clubs)) {
    const clubObj = M.clubs[cName];
    const retiringHere: ManagerPlayer[] = [];

    clubObj.players.forEach((p) => {
      p.age = (p.age || 21) + 1;
      p.fatigue = clamp(p.fatigue - 50, 5, 30);
      p.injuredWeeks = 0;
      p.injuryType = "";
      if (p.age >= 29 && Math.random() < 0.5) {
        p.aim = Math.max(70, p.aim - 1);
        p.entry = Math.max(65, p.entry - 1);
        p.deltas.aim = (p.deltas.aim || 0) - 1;
      }
      const curOvr = calcPlayerOvr(p);
      if (p.pot < curOvr) p.pot = curOvr;

      p.seasonMaps = 0;
      p.seasonRatingSum = 0;
      p.contractYears = (p.contractYears || 2) - 1;

      // Retiros realistas de veteranos (29-30+ años)
      if (p.age >= 29) {
        const retireChance = p.age >= 31 ? 0.8 : p.age === 30 ? 0.5 : 0.24;
        if (Math.random() < retireChance) {
          retiringHere.push(p);
        }
      }
    });

    // Ejecutar retiros (protegiendo que los clubes IA no queden por debajo de 5 jugadores)
    retiringHere.forEach((retP) => {
      const idx = clubObj.players.indexOf(retP);
      if (idx < 0) return;
      if (cName === M.userTeam && clubObj.players.length <= 5 && M.freeAgents.length === 0) return;
      clubObj.players.splice(idx, 1);

      const summary: RetiredPlayerSummary = {
        name: retP.n,
        club: cName,
        role: retP.r,
        age: retP.age,
        finalOvr: calcPlayerOvr(retP),
        season: M.season,
        titlesWon: retP.titlesWon || 0
      };
      retiredPlayers.push(summary);

      if (cName === M.userTeam) {
        addInbox(
          M,
          "RETIRO",
          `Retiro oficial: ${retP.n} (${retP.age} años)`,
          `Tras una carrera memorable en ${cName} (OVR final ${summary.finalOvr}), ${retP.n} anunció su retiro del VALORANT competitivo.`
        );
      }

      // Si un club IA baja de 5 jugadores por retiro, promueve un juvenil automáticamente
      if (cName !== M.userTeam && clubObj.players.length < 5) {
        const used = collectUsedNames(M, db.teams);
        const replacement = generateAcademyProspect(used, cName, db.academies, db.teamMeta, M.clubs);
        initializePlayerAdaptationForClub(replacement, cName, "academy", M.saveId);
        replacement.sub = 0;
        replacement.potRevealed = true;
        clubObj.players.push(replacement);
      }
    });

    const expired = clubObj.players.filter((p) => p.contractYears <= 0);
    expired.forEach((expP) => {
      if (cName !== M.userTeam && clubObj.players.length <= 5) {
        expP.contractYears = 1;
        return;
      }
      const idx = clubObj.players.indexOf(expP);
      if (idx >= 0) {
        clubObj.players.splice(idx, 1);
        expP.sub = 0;
        expP.forSale = false;
        expP.contractYears = 2;
        M.freeAgents.unshift(expP);
        totalExpiredLeague++;
        if (cName === M.userTeam) {
          expiredUserPlayers.push(expP.n);
          addInbox(
            M,
            "CONTRATO",
            `Contrato vencido: ${expP.n}`,
            `${expP.n} finalizó su vínculo sin renovación y quedó como Agente Libre.`
          );
        }
      }
    });
  }

  // Envejecer y retirar veteranos muy mayores en Agentes Libres
  M.freeAgents = M.freeAgents.filter((p) => {
    p.age = (p.age || 22) + 1;
    if (p.age >= 31 && Math.random() < 0.7) {
      retiredPlayers.push({
        name: p.n,
        club: "Agente Libre",
        role: p.r,
        age: p.age,
        finalOvr: calcPlayerOvr(p),
        season: M.season,
        titlesWon: p.titlesWon || 0
      });
      return false;
    }
    return true;
  });

  if (retiredPlayers.length > 0) {
    M.retiredLegends = [...retiredPlayers, ...(M.retiredLegends || [])].slice(0, 40);
    const headlineRetired = retiredPlayers
      .slice()
      .sort((a, b) => b.finalOvr - a.finalOvr)[0];
    if (headlineRetired) {
      pushNewsDraft(M, {
        cat: "OFICIAL",
        source: "GALA DE CIERRE VCT",
        headline: `Adiós a una era: ${headlineRetired.name} encabeza los retiros de la temporada ${M.season}`,
        body: `${retiredPlayers.length} veterano(s) colgaron el ratón al finalizar la campaña ${M.season}, encabezados por ${headlineRetired.name} (${headlineRetired.club}, ${headlineRetired.age} años, OVR ${headlineRetired.finalOvr}). La escena abre paso a la nueva generación del Rookie Draft.`,
        teams: headlineRetired.club !== "Agente Libre" ? [headlineRetired.club] : [],
        hot: headlineRetired.finalOvr >= 85
      });
    }
  }

  M.academy = generateAcademyBatch(12, M.userTeam, M, db.teams, db.academies, db.teamMeta);
  M.rookieDraft = generateAnnualRookieDraft(M, db.teams, db.academies, db.teamMeta);

  // Pre-calcular la rotación de Map Pool y el cambio de meta anual para el Resumen de Pretemporada
  const nextRot = rotateActiveMapPool(M.activeMapPool, 2);
  const nextMetaPatch = rollNextSeasonMetaPatch(M.season + 1, M.activeMetaPatch?.id);
  M.pendingSeasonRecap = {
    season: M.season,
    userTeam: M.userTeam,
    masters1Champ: sc.stage1.mastersChamp || "-",
    masters2Champ: sc.stage2.mastersChamp || "-",
    championsChamp: sc.championsChamp || "-",
    awards: awardRec,
    retiredPlayers,
    expiredUserPlayers,
    totalExpiredLeague,
    nextMapsOut: nextRot.outMaps,
    nextMapsIn: nextRot.inMaps,
    nextActivePool: nextRot.activePool,
    nextMetaPatch
  };

  addInbox(
    M,
    "CIERRE",
    `Fin de Temporada ${M.season} · Roster Mania & Rookie Draft`,
    `Masters ${closeVenues.masters1.city}: ${sc.stage1.mastersChamp} · Masters ${closeVenues.masters2.city}: ${sc.stage2.mastersChamp} · Champions ${closeVenues.champions.city}: ${sc.championsChamp}. Retiros: ${retiredPlayers.length} · Rookie Draft (Pick #${M.rookieDraft.userPickNumber}) abierto.`
  );
}

function maybeGenerateIncomingOffer(M: ManagerCareerState): void {
  if (M.pendingOffer) return;
  const myClub = M.clubs[M.userTeam];
  const mktCfg = getMarketCfg(M);
  const listed = myClub.players.filter(
    (p) => p.forSale && (p.weeksOnMarket || 0) >= 1 && !(p.injuredWeeks > 0)
  );

  let target: ManagerPlayer | null = null;
  let isListedBid = false;

  if (listed.length && Math.random() < Math.min(0.65, mktCfg.offerChance * 2.2 + 0.14)) {
    target = listed[Math.floor(Math.random() * listed.length)];
    isListedBid = true;
  } else if (myClub.players.length > 5 && Math.random() < mktCfg.offerChance) {
    const candidates = myClub.players.filter((p) => !(p.injuredWeeks > 0));
    if (candidates.length) target = candidates[Math.floor(Math.random() * candidates.length)];
  }
  if (!target) return;

  const baseVal = calcPlayerValue(target);
  const otherClubs = Object.keys(M.clubs).filter(
    (c) => c !== M.userTeam && M.clubs[c].budget >= baseVal * 0.85
  );
  if (!otherClubs.length) return;
  const buyer = otherClubs[Math.floor(Math.random() * otherClubs.length)];
  const mult = isListedBid ? 1.06 + Math.random() * 0.24 : 0.98 + Math.random() * 0.18;
  const targetRef = isListedBid ? Math.max(baseVal, target.askingPrice || baseVal) : baseVal;
  const amount = Math.min(
    M.clubs[buyer].budget,
    Math.round((targetRef * mult) / 1000) * 1000
  );
  const sellOnPct = Math.random() < 0.35 ? 10 : 0;

  M.pendingOffer = { buyer, player: target.n, amount, sellOnPct, isListedBid };
  addInbox(
    M,
    "OFERTA",
    `${isListedBid ? "Oferta por jugador en venta" : "Oferta de"} ${buyer}: ${target.n}`,
    `${buyer} ofrece ${fmtMoney(amount)}${
      sellOnPct ? ` + ${sellOnPct}% futura venta` : ""
    } por ${target.n}. Puedes aceptar, contraofertar o rechazar.`
  );
}

function checkBoardFiring(M: ManagerCareerState): void {
  recordBoardSnapshot(M);
  if (M.graceWeeks > 0 || M.pendingBoardMeeting) return;
  const fireAt = getDiffCfg(M).fireThreshold;
  if (M.boardConfidence <= fireAt && !M.fired) {
    triggerBoardSacking(
      M,
      `CESADO DE ${M.userTeam.toUpperCase()}`,
      `Tu confianza directiva cayó a ${M.boardConfidence} (límite ${fireAt}). La junta decidió rescindir tu contrato.`
    );
  }
}

function findBracketListForMatch(M: ManagerCareerState, m: ManagerMatch): ManagerMatch[] | null {
  if (m.stage === "stage1_po") return M.schedule.stage1.playoffs;
  if (m.stage === "masters1") return M.schedule.stage1.masters;
  if (m.stage === "stage2_po") return M.schedule.stage2.playoffs;
  if (m.stage === "masters2") return M.schedule.stage2.masters;
  if (m.stage === "champions") return M.schedule.champions;
  if (m.stage === "challengers1_po") return M.schedule.challengers?.split1.playoffs ?? null;
  if (m.stage === "challengers2_po") return M.schedule.challengers?.split2.playoffs ?? null;
  if (m.stage === "ascension") return M.schedule.challengers?.ascension ?? null;
  return null;
}

function switchManagerToClub(
  M: ManagerCareerState,
  targetClubName: string,
  sourceLabel: string
): void {
  const oldTeam = M.userTeam;
  const wasFired = Boolean(M.fired);
  const oldTrophies = M.trophies.filter((t) => t.club === oldTeam);
  const oldClubChampions = oldTrophies.filter(
    (t) => t.tier === "champions" || t.title.toUpperCase().includes("CHAMPIONS")
  ).length;
  const oldClubMasters = oldTrophies.filter(
    (t) => t.tier === "masters" || t.title.toUpperCase().includes("MASTERS")
  ).length;
  const isFirstClub = (M.career.clubsManaged || []).length <= 1;
  const stintWins =
    M.career.clubStintWins !== undefined ? M.career.clubStintWins : isFirstClub ? M.career.wins : 0;
  const stintLosses =
    M.career.clubStintLosses !== undefined
      ? M.career.clubStintLosses
      : isFirstClub
        ? M.career.losses
        : 0;
  const rep = calcManagerReputation(M);
  const mgrProf = normalizeManagerProfile(M.managerProfile);

  M.userTeam = targetClubName;
  M.rivalries = seedHistoricRivalries(targetClubName, M.clubs, M.rivalries);
  M.fired = false;
  M.boardConfidence = 68;
  M.graceWeeks = 8;
  M.winStreak = 0;
  M.career.clubStintWins = 0;
  M.career.clubStintLosses = 0;
  M.pendingJobOffers = [];
  M.pendingOffer = null;
  M.pendingSponsorOffer = null;
  M.pendingBoardMeeting = null;
  if (!M.career.clubsManaged.includes(targetClubName)) {
    M.career.clubsManaged.push(targetClubName);
  }

  const newOvr = calcRosterOvr(M.clubs[targetClubName].players, M.clubs[targetClubName].coach);

  if (M.week <= 1) {
    M.schedule = buildFullYearSchedule(M.clubs, M.userTeam, M.season);
  } else {
    if (M.week <= 14) {
      M.schedule.stage2 = buildRegionalLeagueForStage(
        M.clubs,
        M.userTeam,
        M.season,
        2,
        15,
        false,
        M.schedule.stage1
      );
    }
    M.schedule.objective = buildSeasonObjective(newOvr);
  }

  pushNewsDraft(
    M,
    buildManagerClubSwitchNews({
      managerName: mgrProf.name,
      managerFlag: mgrProf.flag,
      oldClub: oldTeam,
      newClub: targetClubName,
      newClubOvr: newOvr,
      oldClubTitles: oldTrophies.length,
      oldClubChampions,
      oldClubMasters,
      stintWins,
      stintLosses,
      wasFired,
      rep
    })
  );

  addInbox(
    M,
    "OFERTA DT",
    `Nuevo Manager de ${targetClubName}`,
    `Llegaste desde ${oldTeam} (${sourceLabel}). La directiva te recibe con +68 de confianza y 8 semanas de período de gracia.`
  );
}

interface ManagerStoreState {
  career: ManagerCareerState | null;
  activeTab: ManagerTabId;
  setupSettings: { difficulty: DifficultyId; marketPace: MarketPaceId };
  setupProfile: ManagerProfile;
  tacticsMap: MapName;
  showMapPoolEditor: boolean;
  newsFilter: "ALL" | NewsCategory;
  marketFilter: {
    source: "ALL" | "FREE" | "OPPORTUNITIES" | "CLUBS";
    role: string;
    query: string;
    view: "players" | "coaches";
  };
  clubsFilter: { reg: string; selectedClub: string | null };
  activeNeg: ActiveNegotiation | null;
  activeRenew: ActiveRenewal | null;

  lastSeriesRef: ManagerViewerPayload | null;
  viewerOpen: boolean;
  viewerPayload: ManagerViewerPayload | null;
  viewerLiveFinished: boolean;
  viewerLiveMapIdx: number;
  viewerLiveShown: number;
  viewerRevealedMaps: number;
  viewerActiveTab: number | "SERIES";
  viewerAutoPlaying: boolean;
  viewerTimeoutPrompt: LiveTimeoutPrompt | null;
  viewerUsedTimeoutsByMap: Record<number, number>;
  viewerLastPromptedRound: number;
  viewerChallengeUsedTimeout: boolean;
  challengeMedals: Record<string, ChallengeMedal>;

  setSetupOpt: <K extends "difficulty" | "marketPace">(key: K, val: ManagerStoreState["setupSettings"][K]) => void;
  setSetupProfile: (profile: Partial<ManagerProfile>) => void;
  updateManagerProfile: (profile: Partial<ManagerProfile>) => void;
  startCareer: (teamName: string, profileOverride?: Partial<ManagerProfile>) => void;
  startCustomClubCareer: (input: CustomClubCreateInput) => { ok: true } | { ok: false; err: string };
  updateCustomClubIdentity: (patch: ClubIdentityUpdateInput) => { ok: true } | { ok: false; err: string };
  endCareer: () => void;
  resetToClubSelect: () => void;
  dismissSeasonRecap: () => void;
  setActiveTab: (tab: ManagerTabId) => void;
  setTacticsMap: (map: MapName) => void;
  toggleMapPoolEditor: () => void;
  setNewsFilter: (cat: "ALL" | NewsCategory) => void;
  setMarketFilter: <K extends keyof ManagerStoreState["marketFilter"]>(
    key: K,
    val: ManagerStoreState["marketFilter"][K]
  ) => void;
  setClubsFilter: <K extends keyof ManagerStoreState["clubsFilter"]>(
    key: K,
    val: ManagerStoreState["clubsFilter"][K]
  ) => void;

  advanceWeek: (watchLive: boolean) => void;
  skipToNextMatch: () => void;
  resolveBoardMeeting: (choice: "promise" | "defend" | "resign" | "accept_sack") => void;
  resolveDilemma: (choiceId: string) => void;
  runPlayerTalk: (playerIdx: number, choiceId: string) => void;
  setRivalryPreMatchStance: (opponent: string, stance: RivalryPreMatchStance) => void;

  setTraining: (modeId: TrainingModeId) => void;
  setPrepMap: (mapName: MapName) => void;
  setPlayerPlan: (idx: number, planId: PlayerPlanId) => void;
  toggleStarter: (idx: number) => void;
  autoFillLineup: () => void;
  physioPlayer: (idx: number) => void;
  startLearning: (idx: number, type: "agent" | "role", target: string) => void;
  cancelLearning: (idx: number) => void;
  buyCoachCourse: (courseId: string) => void;

  setCompAgent: (playerName: string, agentName: string) => void;
  resetMapComp: () => void;
  toggleMapInPool: (mapName: MapName) => void;
  manualRotatePool: () => void;

  hireAcademy: (idx: number) => void;
  refineAcademyProspect: (idx: number) => void;
  scoutMoreAcademy: () => void;
  launchScoutMission: (region: ScoutRegionId) => void;
  deepScoutProspect: (prospectId: string) => void;
  signScoutedProspect: (prospectId: string) => void;
  pickRookieDraftProspect: (prospectId: string) => void;
  interviewDraftProspect: (prospectId: string) => void;
  skipRookieDraft: () => void;
  signFreeAgent: (faIdx: number) => void;
  scoutMarketPlayerAdaptation: (clubName: string | null, playerName: string) => void;
  hireCoach: (coachIdx: number) => void;
  toggleForSale: (idx: number) => void;
  setAskingPrice: (idx: number, val: number) => void;

  openRenew: (idx: number) => void;
  updateRenew: (field: keyof Omit<ActiveRenewal, "idx" | "playerName" | "feedback">, val: number | PromisedRole) => void;
  closeRenew: () => void;
  submitRenew: () => void;

  openBuyNeg: (sellerName: string, playerName: string) => void;
  openSellNeg: () => void;
  updateNeg: (field: string, val: string | number) => void;
  closeNeg: () => void;
  submitNeg: () => void;
  acceptCounter: () => void;

  respondOffer: (accept: boolean) => void;
  respondSponsor: (accept: boolean) => void;
  upgradeFacility: (key: FacilityKey) => void;
  acceptJobOffer: (offerIdx: number) => void;
  dismissJobOffers: () => void;
  applyForClub: (targetClub: string) => void;

  inductHallOfFame: (entry: HallOfFameEntry) => void;
  launchMatchChallenge: (challengeId: string) => void;
  launchCareerChallenge: (challengeId: string) => void;

  getSaveJsonString: () => string | null;
  exportSave: () => void;
  importSave: (rawJson: unknown) => { ok: true; summary: string } | { ok: false; err: string };

  openLastBoxscore: (autoPlay: boolean) => void;
  closeViewer: () => void;
  stepViewerRound: () => void;
  toggleViewerAutoPlay: () => void;
  stopViewerLive: () => void;
  selectViewerTab: (tab: number | "SERIES") => void;
  chooseLiveTimeoutDirective: (directive: TacticalDirective) => void;
  autoDecideLiveTimeout: () => void;
}

export const useManagerStore = create<ManagerStoreState>((set, get) => {
  const commit = (next: ManagerCareerState, extra: Partial<ManagerStoreState> = {}) => {
    persistCareer(next);
    set({ career: next, ...extra });
  };

  const notify = (msg: string, tone: "info" | "success" | "warn" | "error" = "warn") => {
    useUiStore.getState().notify(msg, tone);
  };

  const finalizeChallengeIfNeeded = (
    payload: ManagerViewerPayload,
    usedTimeout: boolean
  ) => {
    if (!payload.challengeId || payload.userTeamIdx === undefined) return;
    const medal = evaluateMatchChallengeResult(
      payload.challengeId,
      payload.series,
      payload.userTeamIdx,
      usedTimeout
    );
    if (medal) {
      const updated = saveChallengeMedal(payload.challengeId, medal);
      set({ challengeMedals: updated });
      const medalLabel = medal === "gold" ? "ORO" : medal === "silver" ? "PLATA" : "BRONCE";
      notify(`¡Desafío completado! Medalla de ${medalLabel} desbloqueada.`, "success");
    } else {
      notify("Desafío finalizado sin medalla. ¡Inténtalo de nuevo ajustando tus pausas!", "info");
    }
  };

  const advanceViewerRound = (): boolean => {
    const st = get();
    if (st.viewerTimeoutPrompt) {
      st.stopViewerLive();
      return false;
    }
    const payload = st.viewerPayload;
    const series = payload?.series;
    if (!payload || !series || st.viewerLiveFinished) {
      st.stopViewerLive();
      return false;
    }

    const activeM = series.maps[st.viewerLiveMapIdx];
    if (!activeM) {
      st.stopViewerLive();
      return false;
    }

    // Fase 1: Head Coach evalúa si pedir Pausa Táctica en vivo antes de la siguiente ronda
    if (
      payload.interactiveLive &&
      payload.userTeamIdx !== undefined &&
      st.viewerLiveShown > 0 &&
      st.viewerLiveShown < activeM.rounds.length
    ) {
      const usedThisMap = st.viewerUsedTimeoutsByMap[st.viewerLiveMapIdx] || 0;
      const check = shouldCoachCallLiveTimeout(
        activeM,
        st.viewerLiveShown,
        payload.userTeamIdx,
        usedThisMap,
        st.viewerLastPromptedRound
      );
      if (check.trigger) {
        clearMgrLiveInterval();
        VCTSound.timeout();
        const prompt = generateCoachTimeoutPrompt(
          activeM,
          st.viewerLiveMapIdx,
          st.viewerLiveShown,
          payload.userTeamIdx,
          check.reason,
          usedThisMap,
          recentLiveDirectiveIds
        );
        recordShownDirectives(prompt.options.map((o) => o.id));
        set({
          viewerAutoPlaying: false,
          viewerActiveTab: st.viewerLiveMapIdx,
          viewerTimeoutPrompt: prompt,
          viewerLastPromptedRound: st.viewerLiveShown
        });
        return false;
      }
    }

    if (st.viewerLiveShown < activeM.rounds.length) {
      const nextShown = st.viewerLiveShown + 1;
      const justPlayed = activeM.rounds[nextShown - 1];
      const mapDoneNow = nextShown >= activeM.rounds.length;
      const seriesDoneNow = mapDoneNow && st.viewerLiveMapIdx === series.maps.length - 1;

      if (justPlayed) {
        if (mapDoneNow) VCTSound.mapEnd();
        else if (justPlayed.hl.some((h) => h.t === "ace")) VCTSound.ace();
        else if (justPlayed.cl && justPlayed.cl.won && justPlayed.cl.x >= 2) VCTSound.clutch();
        else if (justPlayed.timeouts.length) VCTSound.timeout();
        else VCTSound.roundEnd();
      }

      if (seriesDoneNow) {
        clearMgrLiveInterval();
        set({
          viewerActiveTab: st.viewerLiveMapIdx,
          viewerLiveShown: nextShown,
          viewerLiveFinished: true,
          viewerRevealedMaps: series.maps.length,
          viewerAutoPlaying: false
        });
        finalizeChallengeIfNeeded(payload, st.viewerChallengeUsedTimeout);
        return false;
      }

      set({ viewerActiveTab: st.viewerLiveMapIdx, viewerLiveShown: nextShown });
      return true;
    }

    if (st.viewerLiveMapIdx + 1 < series.maps.length) {
      const nextIdx = st.viewerLiveMapIdx + 1;
      const nextM = series.maps[nextIdx];
      const doneNow = 1 >= nextM.rounds.length && nextIdx === series.maps.length - 1;
      if (doneNow) {
        clearMgrLiveInterval();
        set({
          viewerLiveMapIdx: nextIdx,
          viewerRevealedMaps: series.maps.length,
          viewerActiveTab: nextIdx,
          viewerLiveShown: 1,
          viewerLiveFinished: true,
          viewerAutoPlaying: false,
          viewerLastPromptedRound: -10
        });
        finalizeChallengeIfNeeded(payload, st.viewerChallengeUsedTimeout);
        return false;
      }
      set({
        viewerLiveMapIdx: nextIdx,
        viewerRevealedMaps: Math.max(st.viewerRevealedMaps, nextIdx + 1),
        viewerActiveTab: nextIdx,
        viewerLiveShown: 1,
        viewerLastPromptedRound: -10
      });
      return true;
    }

    clearMgrLiveInterval();
    set({
      viewerLiveFinished: true,
      viewerRevealedMaps: series.maps.length,
      viewerAutoPlaying: false
    });
    finalizeChallengeIfNeeded(payload, st.viewerChallengeUsedTimeout);
    return false;
  };

  const finalizeWeekWithUserSeries = (
    M: ManagerCareerState,
    userMatchId: string | null,
    userSeries: SeriesResult | null,
    otherSeriesMap: Map<string, SeriesResult>,
    opts: { watchLive: boolean; isResync: boolean; extraCoachingCalls?: number }
  ): ManagerViewerPayload | null => {
    const weekSeriesMap = new Map<string, SeriesResult>(otherSeriesMap);
    let userSeriesPlayed: ManagerViewerPayload | null = null;

    if (opts.extraCoachingCalls) {
      M.liveCoachingCalls = (M.liveCoachingCalls || 0) + opts.extraCoachingCalls;
    }

    if (userMatchId && userSeries) {
      const weekMatches = getMatchesForWeek(M.schedule, M.week);
      const m = weekMatches.find((x) => x.id === userMatchId);
      if (m && m.teamA && m.teamB) {
        weekSeriesMap.set(m.id, userSeries);
        m.scoreA = userSeries.seriesScore[0];
        m.scoreB = userSeries.seriesScore[1];
        m.winner = m.scoreA > m.scoreB ? m.teamA : m.teamB;
        m.played = true;
        m.mapsLine = userSeries.maps
          .map((mp) => `${mp.mapName.slice(0, 3).toUpperCase()} ${mp.sc[0]}-${mp.sc[1]}`)
          .join(" · ");

        applyMatchImpactToClub(M, m.teamA, userSeries, 0, m.stage);
        applyMatchImpactToClub(M, m.teamB, userSeries, 1, m.stage);
        recordMatchNews(M, m, userSeries);
        const userRecordEval = evaluateManagerMatchRecords(M, m, userSeries);

        if (m.nextId) {
          const list = findBracketListForMatch(M, m);
          const nextM = list?.find((x) => x.id === m.nextId);
          if (nextM) {
            if (m.nextSlot === 0) nextM.teamA = m.winner;
            else nextM.teamB = m.winner;
          }
        }

        if (m.teamA === M.userTeam || m.teamB === M.userTeam) {
          const userIdx: 0 | 1 = m.teamA === M.userTeam ? 0 : 1;
          const oppName = userIdx === 0 ? m.teamB : m.teamA;
          const userWon = m.winner === M.userTeam;
          const prevHeat = M.rivalries?.[oppName]?.heat || 0;
          const wasClasico = isClasicoHeat(prevHeat);
          const scoreStrForUser =
            userIdx === 0 ? `${m.scoreA}-${m.scoreB}` : `${m.scoreB}-${m.scoreA}`;
          const rivRes = updateRivalryAfterMatch(
            M,
            oppName,
            userWon,
            m.stage,
            Math.abs(m.scoreA - m.scoreB),
            scoreStrForUser
          );
          if (wasClasico && userWon) {
            M.clasicoWins = (M.clasicoWins || 0) + 1;
            adjustBoard(M, 5, `Victoria en Clásico VCT ante ${oppName}`);
            M.clubs[M.userTeam].players.forEach((p) => {
              p.morale = clamp(p.morale + 4, 15, 100);
            });
            addInbox(
              M,
              "RIVALIDAD",
              `TRIUNFO EN CLÁSICO VCT vs ${oppName}`,
              `Venciste a tu rival clásico ${oppName} (${scoreStrForUser}). La directiva celebra el resultado (+5 Confianza extra) y el vestuario se dispara (+4 Moral).`
            );
          }
          if (rivRes.stanceOutcome.summary) {
            const stOutcome = rivRes.stanceOutcome;
            if (stOutcome.boardDelta) adjustBoard(M, stOutcome.boardDelta, `Previa ante ${oppName}`);
            if (stOutcome.chemistryDelta) {
              M.rosterChemistry = clamp((M.rosterChemistry ?? 80) + stOutcome.chemistryDelta, 20, 100);
            }
            if (stOutcome.moraleDelta) {
              M.clubs[M.userTeam].players.forEach((p) => {
                p.morale = clamp(p.morale + stOutcome.moraleDelta, 15, 100);
              });
            }
            addInbox(M, "RIVALIDAD", `Postura previa vs ${oppName}`, stOutcome.summary!);
          }
          if (rivRes.becameClasico) {
            addInbox(
              M,
              "RIVALIDAD",
              `NUEVO CLÁSICO VCT: ${M.userTeam} vs ${oppName}`,
              `La tensión entre ambos clubes alcanzó Calor ${rivRes.record.heat}/100 (${rivRes.record.reason}). Los próximos enfrentamientos serán de alto voltaje.`
            );
            pushNewsDraft(M, {
              cat: "DRAMA",
              source: "VLR.GG RIVALIDADES",
              headline: `Nace una rivalidad feroz: ${M.userTeam} y ${oppName} encienden el circuito`,
              body: `Tras su último cruce (${rivRes.record.reason}), el cara a cara marcha ${rivRes.record.wins}-${rivRes.record.losses}. Cada serie futura tendrá impacto extra en moral y directiva.`,
              quote: `"Contra ${oppName} ya no existen partidos amistosos." — Vestuario de ${M.userTeam}`,
              teams: [M.userTeam, oppName],
              hot: true
            });
          }

          M.lastPlayedMatch = {
            label: m.label,
            teamA: m.teamA,
            teamB: m.teamB,
            scoreA: m.scoreA,
            scoreB: m.scoreB,
            mapsLine: m.mapsLine,
            fmt: m.fmt
          };
          const stageLeagueName =
            m.stage === "ascension"
              ? `VCT Ascension ${M.clubs[M.userTeam]?.reg || ""}`.trim()
              : m.stage.startsWith("challengers2")
                ? M.schedule.challengers?.split2.leagueName || M.schedule.stage2.leagueName
                : m.stage.startsWith("challengers1")
                  ? M.schedule.challengers?.split1.leagueName || M.schedule.stage1.leagueName
                  : m.stage.startsWith("stage2")
                    ? M.schedule.stage2.leagueName
                    : M.schedule.stage1.leagueName;
          const matchMeta = buildManagerMatchMeta({
            stage: m.stage,
            roundKey: m.roundKey,
            label: m.label,
            fmt: m.fmt,
            leagueName: stageLeagueName,
            season: M.season,
            week: m.week,
            userTeam: M.userTeam,
            prizeMult: getDiffCfg(M).prizeMult
          });
          userSeriesPlayed = {
            teamA: m.teamA,
            teamB: m.teamB,
            series: userSeries,
            label: `${matchMeta.tournamentName}${matchMeta.phaseName ? ` · ${matchMeta.phaseName}` : ""} · ${matchMeta.formatLabel}`,
            meta: matchMeta,
            matchId: m.id,
            interactiveLive: opts.watchLive,
            userTeamIdx: userIdx,
            liveRecordAlerts: userRecordEval.liveAlerts,
            preMatchRecordThresholds: userRecordEval.preMatchThresholds
          };
        }
      }
    }

    M.nextMatchPrepBonus = 0;

    processStageTransitions(M, 1, weekSeriesMap);
    processStageTransitions(M, 2, weekSeriesMap);
    processChallengersTransitions(M, weekSeriesMap);
    seedChampionsIfReady(M);
    evaluateObjectiveProgressAndMeetings(M, false);
    maybeGenerateIncomingOffer(M);
    generateWeeklyRumorsAndDrama(M);
    const annDrafts = checkRecordAnniversaries(M.recordBook, M.season, M.week);
    if (annDrafts.length > 0) pushRecordDraftsToManager(M, annDrafts);

    if (M.graceWeeks > 0) M.graceWeeks--;
    M.week++;

    const promiseEval = evaluateDuePromises(M);
    promiseEval.fulfilled.forEach((msg) => {
      addInbox(M, "VESTUARIO", "Promesa de vestuario cumplida", msg);
    });
    promiseEval.breached.forEach((msg) => {
      addInbox(M, "VESTUARIO", "Promesa de vestuario incumplida", msg);
    });
    if (!opts.isResync) {
      if (promiseEval.breached.length > 0) {
        notify(promiseEval.breached[0], "warn");
      } else if (promiseEval.fulfilled.length > 0) {
        notify(promiseEval.fulfilled[0], "success");
      }
    }

    if (
      M.week === 2 ||
      M.week === 14 ||
      M.week === 33 ||
      (getMarketCfg(M).id === "active" && M.week % 7 === 0)
    ) {
      runAiTransferMarket(M);
    }
    if (M.week === 14) {
      const db = useDbStore.getState();
      M.academy = generateAcademyBatch(12, M.userTeam, M, db.teams, db.academies, db.teamMeta);
      const isUserChalMid = Boolean(
        M.customClub?.isCustomClub && M.customClub.division === "challengers"
      );
      if (!isUserChalMid && !M.schedule.stage2.leagueTeams.includes(M.userTeam)) {
        M.schedule.stage2 = buildRegionalLeagueForStage(
          M.clubs,
          M.userTeam,
          M.season,
          2,
          15,
          false,
          M.schedule.stage1
        );
      }
      addInbox(
        M,
        "MERCADO",
        "Ventana de Mitad de Temporada (Semana 14)",
        "Se abrió el mercado intermedio con actividad de clubes IA y nueva camada en tu Academia."
      );
    }
    if (M.week === 28) {
      const expiring = M.clubs[M.userTeam].players
        .filter((p) => (p.contractYears || 2) <= 1)
        .map((p) => p.n);
      if (expiring.length) {
        addInbox(
          M,
          "CONTRATO",
          `Contratos por vencer (${expiring.length})`,
          `Quedan 5 semanas de temporada y finalizan contrato: ${expiring.join(", ")}. Renuévalos desde Plantilla.`
        );
      }
    }
    if (M.week === 29 && !opts.isResync) {
      useAudioStore.getState().playChampionsAnthem(M.season);
    }
    if (M.week === 33) {
      closeCurrentSeason(M, weekSeriesMap);
    }

    M.budgetHistory = M.budgetHistory || [];
    M.budgetHistory.push({ s: M.season, w: M.week, val: M.clubs[M.userTeam].budget });
    if (M.budgetHistory.length > 42) M.budgetHistory = M.budgetHistory.slice(-42);

    if (!M.pendingBoardMeeting && !M.fired && !M.ended) {
      const dil = maybeGenerateWeeklyDilemma(M);
      if (dil) {
        M.pendingDilemma = dil;
        M.lastDilemmaWeek = M.week;
      }
    }

    const unlocked = evaluateAndUnlockAchievements(M);
    unlocked.forEach((ach) => {
      addInbox(
        M,
        "LOGRO",
        `LOGRO DESBLOQUEADO: ${ach.title} (+${ach.repBonus} REP)`,
        ach.desc
      );
    });
    if (!opts.isResync && unlocked.length) {
      notify(`Logro desbloqueado: ${unlocked[0].title} (+${unlocked[0].repBonus} REP)`, "success");
    }

    if (M.activeChallenge && !M.fired) {
      const cid = M.activeChallenge.id;
      const clubNow = M.clubs[M.userTeam];
      const payrollNow = clubNow.players.reduce((s, p) => s + (p.salary || 2500), 0);
      const capNow = calcClubSalaryCap(clubNow, M.settings.difficulty);
      let earned: ChallengeMedal | null = null;
      if (cid === "moneyball_vct") {
        if (M.trophies.length > 0 && payrollNow <= capNow) earned = "gold";
        else if ((M.schedule.stage1.poSeeded || M.schedule.stage2.poSeeded) && payrollNow <= capNow) earned = "silver";
        else if (M.week >= 33 && clubNow.budget > 0) earned = "bronze";
      } else if (cid === "emergency_rescue") {
        const inIntl =
          M.schedule.stage1.masters.some((x) => x.teamA === M.userTeam || x.teamB === M.userTeam) ||
          M.schedule.stage2.masters.some((x) => x.teamA === M.userTeam || x.teamB === M.userTeam) ||
          M.schedule.champions.some((x) => x.teamA === M.userTeam || x.teamB === M.userTeam);
        if (inIntl) earned = "gold";
        else if (M.boardConfidence >= 40) earned = "silver";
        else if (M.week >= 15) earned = "bronze";
      } else if (cid === "youth_revolution") {
        const acadStarters = clubNow.players.filter((p) => p.isAcademy && !p.sub).length;
        if (M.trophies.length > 0 && acadStarters >= 2) earned = "gold";
        else if (acadStarters >= 2 && (M.schedule.stage1.poSeeded || M.schedule.stage2.poSeeded)) earned = "silver";
        else if (acadStarters >= 1 && M.career.wins >= 1) earned = "bronze";
      } else if (cid === "dynasty_defense") {
        if (M.career.championsTitles >= 1) earned = "gold";
        else if (M.trophies.length >= 2) earned = "silver";
        else if (M.trophies.length >= 1) earned = "bronze";
      }
      if (earned) {
        const updatedMedals = saveChallengeMedal(cid, earned);
        set({ challengeMedals: updatedMedals });
      }
    }

    checkBoardFiring(M);
    return userSeriesPlayed;
  };

  const openPayloadInViewer = (payload: ManagerViewerPayload, autoPlay: boolean) => {
    clearMgrLiveInterval();
    const db = useDbStore.getState();
    applyTeamColorsForPair(db.teamMeta, payload.teamA, payload.teamB);
    const lastIdx = Math.max(0, payload.series.maps.length - 1);

    set({
      viewerOpen: true,
      viewerPayload: payload,
      viewerLiveFinished: !autoPlay,
      viewerLiveMapIdx: autoPlay ? 0 : lastIdx,
      viewerLiveShown: autoPlay ? 0 : payload.series.maps[lastIdx]?.rounds.length ?? 0,
      viewerRevealedMaps: autoPlay ? 1 : payload.series.maps.length,
      viewerActiveTab: autoPlay ? 0 : payload.series.format > 1 ? "SERIES" : 0,
      viewerAutoPlaying: autoPlay,
      viewerTimeoutPrompt: null,
      viewerUsedTimeoutsByMap: {},
      viewerLastPromptedRound: -10,
      viewerChallengeUsedTimeout: false
    });

    if (autoPlay) {
      if (advanceViewerRound()) {
        mgrLiveTimer = window.setInterval(() => {
          if (!advanceViewerRound()) get().stopViewerLive();
        }, 340);
      }
    }
  };

  const initialCareer = loadInitialCareer();

  return {
    career: initialCareer,
    activeTab: "hub",
    setupSettings: { difficulty: "normal", marketPace: "normal" },
    tacticsMap: (initialCareer?.activeMapPool[0] || "Ascent") as MapName,
    showMapPoolEditor: false,
    newsFilter: "ALL",
    marketFilter: { source: "ALL", role: "ALL", query: "", view: "players" },
    clubsFilter: { reg: "ALL", selectedClub: null },
    activeNeg: null,
    activeRenew: null,

    lastSeriesRef: null,
    viewerOpen: false,
    viewerPayload: null,
    viewerLiveFinished: true,
    viewerLiveMapIdx: 0,
    viewerLiveShown: 0,
    viewerRevealedMaps: 0,
    viewerActiveTab: 0,
    viewerAutoPlaying: false,
    viewerTimeoutPrompt: null,
    viewerUsedTimeoutsByMap: {},
    viewerLastPromptedRound: -10,
    viewerChallengeUsedTimeout: false,
    challengeMedals: loadChallengeMedals(),
    setupProfile: { ...DEFAULT_MANAGER_PROFILE },

    setSetupOpt: (key, val) =>
      set((s) => ({ setupSettings: { ...s.setupSettings, [key]: val } })),

    setSetupProfile: (profile) =>
      set((s) => ({ setupProfile: normalizeManagerProfile({ ...s.setupProfile, ...profile }) })),

    updateManagerProfile: (profile) => {
      const cur = get().career;
      const merged = normalizeManagerProfile({ ...(cur?.managerProfile || get().setupProfile), ...profile });
      set({ setupProfile: merged });
      if (!cur) return;
      const M = cloneCareer(cur);
      M.managerProfile = merged;
      commit(M);
      notify(`Perfil actualizado: ${merged.flag} ${merged.name}.`, "success");
    },

    dismissSeasonRecap: () => {
      const cur = get().career;
      if (!cur || !cur.pendingSeasonRecap) return;
      const M = cloneCareer(cur);
      M.pendingSeasonRecap = null;
      commit(M);
    },

    startCareer: (teamName, profileOverride) => {
      const db = useDbStore.getState();
      if (!db.teams[teamName]) return;
      const { setupSettings, setupProfile } = get();
      const managerProfile = normalizeManagerProfile(
        profileOverride ? { ...setupProfile, ...profileOverride } : setupProfile
      );
      set({ setupProfile: managerProfile });
      const diffCfg = DIFFICULTY_CFG[setupSettings.difficulty] || DIFFICULTY_CFG.normal;
      const mktCfg = MARKET_PACE_CFG[setupSettings.marketPace] || MARKET_PACE_CFG.normal;

      const clubs: Record<string, ManagerClub> = {};
      for (const t of Object.keys(db.teams)) {
        const meta = db.teamMeta[t] || {
          reg: "AMERICAS" as const,
          color: "#EF231A",
          code: t.slice(0, 3).toUpperCase(),
          logo: "vct.png",
          logoCls: ""
        };
        const players = db.teams[t].map((p) => {
          const ep = enrichPlayer(p, false);
          markPlayerFullyAdapted(ep, t);
          return ep;
        });
        const baseC = db.coaches[t] || { n: "Coach", macro: 82, micro: 82, adapt: 82, dev: 82, disc: 82 };
        const cAvg = Math.round((baseC.macro + baseC.micro + baseC.adapt + baseC.dev + baseC.disc) / 5);
        const coach = { ...baseC, pot: clamp(cAvg + 4, 84, 96), exp: 5, tier: "established" as const };
        const ovr = calcRosterOvr(players, coach);
        const mult = t === teamName ? diffCfg.budgetMult : 1.0;
        const startBudget =
          Math.round(((360000 + Math.max(0, ovr - 80) * 40000) * mult) / 5000) * 5000;
        const sponsorWeekly = Math.round((24000 + Math.max(0, ovr - 78) * 1500) / 500) * 500;
        clubs[t] = {
          name: t,
          reg: meta.reg,
          color: meta.color,
          code: meta.code,
          players,
          coach,
          budget: startBudget,
          sponsorWeekly,
          activeSponsors: [],
          facilities: { ...DEFAULT_CLUB_FACILITIES }
        };
      }

      const activePool: MapName[] = [...DEFAULT_ACTIVE_MAPS];
      const schedule = buildFullYearSchedule(clubs, teamName, 2027);
      const saveId = `save-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      const M: ManagerCareerState = {
        saveId,
        userTeam: teamName,
        season: 2027,
        week: 1,
        settings: { difficulty: diffCfg.id, marketPace: mktCfg.id },
        boardConfidence: diffCfg.startConf,
        graceWeeks: diffCfg.graceWeeks,
        boardHistory: [{ s: 2027, w: 1, val: diffCfg.startConf }],
        fired: false,
        ended: false,
        winStreak: 0,
        lossStreak: 0,
        bestStreak: 0,
        startBudget: clubs[teamName].budget,
        training: "balanced",
        prepMapTarget: activePool[0],
        nextMatchPrepBonus: 0,
        mapPrep: {},
        customComps: {},
        activeMapPool: activePool,
        news: [],
        coachCourse: null,
        careerPlayerStats: {},
        negCooldown: {},
        career: {
          wins: 0,
          losses: 0,
          regionalTitles: 0,
          mastersTitles: 0,
          championsTitles: 0,
          clubsManaged: [teamName],
          applyCooldown: {},
          objectiveRepBonus: 0
        },
        clubs,
        freeAgents: FREE_AGENTS_SEED.map((p) => enrichPlayer(p, true)),
        freeCoaches: FREE_COACHES_SEED.map((c) => ({ ...c })),
        academy: [],
        inbox: [],
        transferLog: [],
        financeLog: [],
        trophies: [],
        seasonHistory: [],
        schedule,
        lastPlayedMatch: null,
        pendingOffer: null,
        pendingSponsorOffer: null,
        pendingJobOffers: [],
        pendingBoardMeeting: null,
        rosterChemistry: 84,
        adaptationWeeks: 0,
        pendingDilemma: null,
        lastDilemmaWeek: 0,
        rivalries: seedHistoricRivalries(teamName, clubs),
        recordBook: createInitialVctRecordBook("2027-01-01", 2027),
        scoutMissions: [],
        scoutedPool: [],
        rookieDraft: null,
        seasonAwards: [],
        hallOfFame: [],
        achievements: [],
        liveCoachingCalls: 0,
        clasicoWins: 0,
        activeChallenge: null,
        budgetHistory: [{ s: 2027, w: 1, val: clubs[teamName].budget }],
        managerProfile,
        pendingSeasonRecap: null,
        retiredLegends: [],
        schemaVersion: CURRENT_MANAGER_SCHEMA_VERSION,
        talks: createEmptyManagerTalkState(2027, 1),
        customClub: createDefaultCustomClubState(2027)
      };

      M.academy = generateAcademyBatch(12, teamName, M, db.teams, db.academies, db.teamMeta);
      M.rookieDraft = generateAnnualRookieDraft(M, db.teams, db.academies, db.teamMeta);

      pushNewsDraft(
        M,
        buildSeasonStartNews({
          teamName,
          season: M.season,
          coachName: clubs[teamName].coach.n,
          ovr: calcRosterOvr(clubs[teamName].players, clubs[teamName].coach),
          diffLabel: diffCfg.label,
          tier: M.schedule.objective.tier,
          objectiveLabel: M.schedule.objective.label,
          managerName: managerProfile.name
        })
      );
      addInbox(
        M,
        "DIRECTIVA",
        `Contrato firmado con ${teamName} (${diffCfg.label} · Mercado ${mktCfg.label})`,
        `Bienvenido ${managerProfile.flag} ${managerProfile.name}. Inicias con +${diffCfg.startConf} de confianza, ${diffCfg.graceWeeks} semanas de gracia y despido en <= ${diffCfg.fireThreshold}. Presupuesto inicial: ${fmtMoney(clubs[teamName].budget)}. Objetivo anual: ${M.schedule.objective.label}.`
      );

      commit(M, {
        activeTab: "hub",
        tacticsMap: activePool[0],
        activeNeg: null,
        activeRenew: null,
        lastSeriesRef: null,
        viewerOpen: false,
        viewerPayload: null
      });
    },

    startCustomClubCareer: (input) => {
      const db = useDbStore.getState();
      const { setupSettings, setupProfile } = get();
      const cleanName = input.name.trim().replace(/\s+/g, " ").slice(0, 28);
      const cleanCode = input.code
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "")
        .slice(0, 4);
      const cleanColor = /^#[0-9A-Fa-f]{6}$/.test(input.color.trim())
        ? input.color.trim().toUpperCase()
        : "#10B981";

      if (cleanName.length < 2) {
        return { ok: false, err: "El nombre del club debe tener al menos 2 caracteres." };
      }
      if (cleanCode.length < 2) {
        return { ok: false, err: "El tag del club debe tener entre 2 y 4 caracteres." };
      }
      if (input.players.length < 5) {
        return { ok: false, err: "Debes draftear al menos 5 jugadores titulares para fundar el club." };
      }

      const managerProfile = normalizeManagerProfile(
        input.profileOverride ? { ...setupProfile, ...input.profileOverride } : setupProfile
      );
      set({ setupProfile: managerProfile });
      const diffCfg = DIFFICULTY_CFG[setupSettings.difficulty] || DIFFICULTY_CFG.normal;
      const mktCfg = MARKET_PACE_CFG[setupSettings.marketPace] || MARKET_PACE_CFG.normal;

      // 1. Seed all VCT Tier-1 clubs in the world (they compete in VCT in parallel and supply castoff talent)
      const clubs: Record<string, ManagerClub> = {};
      const usedNames = new Set<string>();
      for (const t of Object.keys(db.teams)) {
        if (t.toLowerCase() === cleanName.toLowerCase()) {
          return { ok: false, err: `Ya existe un club VCT llamado "${t}". Elige un nombre distinto.` };
        }
        const meta = db.teamMeta[t] || {
          reg: "AMERICAS" as const,
          color: "#EF231A",
          code: t.slice(0, 3).toUpperCase(),
          logo: "vct.png",
          logoCls: ""
        };
        const players = db.teams[t].map((p) => {
          usedNames.add(p.n.toLowerCase());
          const ep = enrichPlayer(p, false);
          markPlayerFullyAdapted(ep, t);
          return ep;
        });
        const baseC = db.coaches[t] || { n: "Coach", macro: 82, micro: 82, adapt: 82, dev: 82, disc: 82 };
        const cAvg = Math.round((baseC.macro + baseC.micro + baseC.adapt + baseC.dev + baseC.disc) / 5);
        const coach = { ...baseC, pot: clamp(cAvg + 4, 84, 96), exp: 5, tier: "established" as const };
        const ovr = calcRosterOvr(players, coach);
        const startBudget =
          Math.round((360000 + Math.max(0, ovr - 80) * 40000) / 5000) * 5000;
        const sponsorWeekly = Math.round((24000 + Math.max(0, ovr - 78) * 1500) / 500) * 500;
        clubs[t] = {
          name: t,
          reg: meta.reg,
          color: meta.color,
          code: meta.code,
          players,
          coach,
          budget: startBudget,
          sponsorWeekly,
          activeSponsors: [],
          facilities: { ...DEFAULT_CLUB_FACILITIES },
          isChallengersClub: false
        };
      }

      const saveId = `save-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      // Reserve drafted player names before building Challengers rival rosters
      const draftedPlayers = input.players.map((p, idx) => {
        const cloned = structuredClone(p);
        cloned.sub = idx < 5 ? 0 : 1;
        cloned.morale = 84;
        markPlayerFullyAdapted(cloned, cleanName, saveId);
        usedNames.add(cloned.n.toLowerCase());
        return cloned;
      });

      // 2. Build regional Challengers rivals (reusing Legend Mode Open Qualifiers clubs)
      const rivalChallengers = buildChallengersRivalClubs(input.reg, usedNames);
      for (const rName of Object.keys(rivalChallengers)) {
        if (rName.toLowerCase() === cleanName.toLowerCase()) {
          return {
            ok: false,
            err: `El nombre "${cleanName}" coincide con un rival de Challengers ${input.reg}. Elige otro.`
          };
        }
        rivalChallengers[rName].players.forEach((rp) => markPlayerFullyAdapted(rp, rName, saveId));
        clubs[rName] = rivalChallengers[rName];
      }
      const challengersClubNames = Object.keys(rivalChallengers);

      // 3. Create the user's Custom Club with modest Challengers budget, Lv.1 facilities & basic sponsor
      const totalStartBudget = getCustomClubStartingBudget(diffCfg.id);
      const remainingBudget = Math.max(25000, totalStartBudget - Math.max(0, Math.round(input.signingSpend)));
      const starterSponsorWeekly = 10500;
      const customCoach = structuredClone(input.coach);

      clubs[cleanName] = {
        name: cleanName,
        reg: input.reg,
        color: cleanColor,
        code: cleanCode,
        players: draftedPlayers,
        coach: customCoach,
        budget: remainingBudget,
        sponsorWeekly: starterSponsorWeekly,
        activeSponsors: [
          createSponsorContractMeta("Peripherals Local Cup", "regional", 3500, 2027)
        ],
        facilities: { ...DEFAULT_CLUB_FACILITIES },
        isChallengersClub: false
      };

      const activePool: MapName[] = [...DEFAULT_ACTIVE_MAPS];
      const challengersSchedule = buildChallengersSchedule(
        input.reg,
        cleanName,
        challengersClubNames,
        2027
      );
      const schedule = buildFullYearSchedule(clubs, cleanName, 2027, {
        isChallengers: true,
        challengersSchedule
      });

      const M: ManagerCareerState = {
        saveId,
        userTeam: cleanName,
        season: 2027,
        week: 1,
        settings: { difficulty: diffCfg.id, marketPace: mktCfg.id },
        boardConfidence: Math.max(55, diffCfg.startConf),
        graceWeeks: Math.max(10, diffCfg.graceWeeks),
        boardHistory: [{ s: 2027, w: 1, val: Math.max(55, diffCfg.startConf) }],
        fired: false,
        ended: false,
        winStreak: 0,
        lossStreak: 0,
        bestStreak: 0,
        startBudget: remainingBudget,
        training: "balanced",
        prepMapTarget: activePool[0],
        nextMatchPrepBonus: 0,
        mapPrep: {},
        customComps: {},
        activeMapPool: activePool,
        news: [],
        coachCourse: null,
        careerPlayerStats: {},
        negCooldown: {},
        career: {
          wins: 0,
          losses: 0,
          regionalTitles: 0,
          mastersTitles: 0,
          championsTitles: 0,
          clubsManaged: [cleanName],
          applyCooldown: {},
          objectiveRepBonus: 0
        },
        clubs,
        freeAgents: FREE_AGENTS_SEED.map((p) => enrichPlayer(p, true)),
        freeCoaches: FREE_COACHES_SEED.map((c) => ({ ...c })),
        academy: [],
        inbox: [],
        recordBook: createInitialVctRecordBook("2027-01-01", 2027),
        transferLog: draftedPlayers.map((p) => ({
          s: 2027,
          w: 1,
          type: "DRAFT" as const,
          player: p.n,
          from: p.originClub || "Draft Challengers",
          to: cleanName,
          fee: 0
        })),
        financeLog: [
          {
            s: 2027,
            w: 1,
            concept: `Fundación ${cleanName} · Draft inicial y cuerpo técnico`,
            amount: -Math.max(0, Math.round(input.signingSpend))
          }
        ],
        trophies: [],
        seasonHistory: [],
        schedule,
        lastPlayedMatch: null,
        pendingOffer: null,
        pendingSponsorOffer: null,
        pendingJobOffers: [],
        pendingBoardMeeting: null,
        rosterChemistry: 76,
        adaptationWeeks: 0,
        pendingDilemma: null,
        lastDilemmaWeek: 0,
        rivalries: seedHistoricRivalries(cleanName, clubs),
        scoutMissions: [],
        scoutedPool: [],
        rookieDraft: null,
        seasonAwards: [],
        hallOfFame: [],
        achievements: [],
        liveCoachingCalls: 0,
        clasicoWins: 0,
        activeChallenge: null,
        budgetHistory: [{ s: 2027, w: 1, val: remainingBudget }],
        managerProfile,
        pendingSeasonRecap: null,
        retiredLegends: [],
        schemaVersion: CURRENT_MANAGER_SCHEMA_VERSION,
        talks: createEmptyManagerTalkState(2027, 1),
        customClub: {
          isCustomClub: true,
          logoDataUrl: input.logoDataUrl,
          division: "challengers",
          foundedSeason: 2027,
          ascendedSeason: null,
          ascensionSeasonsInVct: 0,
          challengersClubs: challengersClubNames,
          relegatedVctClub: null,
          pendingPromotion: false
        }
      };

      M.academy = generateAcademyBatch(10, cleanName, M, db.teams, db.academies, db.teamMeta);
      M.rookieDraft = generateAnnualRookieDraft(M, db.teams, db.academies, db.teamMeta);

      const startOvr = calcRosterOvr(draftedPlayers, customCoach);
      pushNewsDraft(M, {
        cat: "OFICIAL",
        source: `CHALLENGERS ${input.reg}`,
        headline: `Nace ${cleanName} [${cleanCode}]: nuevo proyecto desde Challengers ${input.reg}`,
        body: `Dirigido por ${managerProfile.flag} ${managerProfile.name} junto al coach ${customCoach.n}, ${cleanName} (OVR ${startOvr}) debuta en Challengers ${input.reg} apostando por jóvenes descartes de academias rivales y talento hambriento de minutos.`,
        quote: `"Venimos desde abajo, sin excusas. Nuestra meta es conquistar VCT Ascension ${input.reg}." — ${cleanName}`,
        teams: [cleanName],
        hot: true
      });
      addInbox(
        M,
        "FUNDACIÓN",
        `¡Bienvenido a ${cleanName} · Challengers ${input.reg}!`,
        `Arrancas con ${fmtMoney(remainingBudget)} en caja tras el Draft, instalaciones Nv.1 y 7 rivales reales del circuito Open Qualifiers (${challengersClubNames.slice(0, 4).join(", ")}...). Usa la sección "Sin Minutos / Academias" en Fichajes para cazar talento bloqueado y gana VCT Ascension para subir a VCT.`
      );

      commit(M, {
        activeTab: "hub",
        tacticsMap: activePool[0],
        activeNeg: null,
        activeRenew: null,
        lastSeriesRef: null,
        viewerOpen: false,
        viewerPayload: null
      });
      return { ok: true };
    },

    updateCustomClubIdentity: (patch) => {
      const cur = get().career;
      if (!cur) return { ok: false, err: "No hay carrera activa." };
      const M = cloneCareer(cur);
      if (!M.customClub) {
        M.customClub = createDefaultCustomClubState(M.season);
      }
      const res = renameUserClubInCareer(M, patch);
      if (!res.ok) return res;
      commit(M);
      notify(`Identidad del club actualizada: ${M.userTeam} [${M.clubs[M.userTeam].code}].`, "success");
      return { ok: true };
    },

    endCareer: () => {
      const cur = get().career;
      if (!cur) return;
      useUiStore.getState().openConfirm({
        title: "Finalizar carrera de Manager",
        message: "¿Finalizar esta carrera para ver el resumen completo y tu calificación final?",
        confirmLabel: "Finalizar carrera",
        onConfirm: () => {
          const latest = get().career;
          if (!latest) return;
          const M = cloneCareer(latest);
          recordBoardSnapshot(M);
          M.ended = true;
          commit(M, { activeNeg: null, activeRenew: null });
        }
      });
    },

    resetToClubSelect: () => {
      clearMgrLiveInterval();
      liveWeekCtx = null;
      persistCareer(null);
      set({
        career: null,
        activeTab: "hub",
        activeNeg: null,
        activeRenew: null,
        lastSeriesRef: null,
        viewerOpen: false,
        viewerPayload: null,
        viewerAutoPlaying: false
      });
    },

    setActiveTab: (tab) => set({ activeTab: tab }),
    setTacticsMap: (map) => set({ tacticsMap: map }),
    toggleMapPoolEditor: () => set((s) => ({ showMapPoolEditor: !s.showMapPoolEditor })),
    setNewsFilter: (cat) => set({ newsFilter: cat }),
    setMarketFilter: (key, val) =>
      set((s) => ({ marketFilter: { ...s.marketFilter, [key]: val } })),
    setClubsFilter: (key, val) =>
      set((s) => ({ clubsFilter: { ...s.clubsFilter, [key]: val } })),

    advanceWeek: (watchLive) => {
      const cur = get().career;
      if (!cur || cur.fired || cur.ended || cur.pendingBoardMeeting) return;
      const M = cloneCareer(cur);

      if (M.week >= 33) {
        const recap = M.pendingSeasonRecap;
        M.season++;
        M.week = 1;
        M.pendingOffer = null;
        M.pendingSponsorOffer = null;
        M.pendingBoardMeeting = null;
        M.pendingSeasonRecap = null;
        if (M.recordBook) resetRecordBookSeasonBests(M.recordBook);
        const rot =
          recap && recap.nextActivePool.length === 7
            ? {
                outMaps: recap.nextMapsOut,
                inMaps: recap.nextMapsIn,
                activePool: recap.nextActivePool
              }
            : rotateActiveMapPool(M.activeMapPool, 2);
        M.activeMapPool = rot.activePool;
        const nextMetaPatch =
          recap?.nextMetaPatch && recap.nextMetaPatch.season === M.season
            ? recap.nextMetaPatch
            : rollNextSeasonMetaPatch(M.season, M.activeMetaPatch?.id);
        M.activeMetaPatch = nextMetaPatch;
        pushNewsDraft(
          M,
          buildMapPoolNews({
            season: M.season,
            outMaps: rot.outMaps,
            inMaps: rot.inMaps,
            activePool: rot.activePool
          })
        );
        if (nextMetaPatch.id !== "baseline_2027") {
          pushNewsDraft(M, buildMetaPatchNews(nextMetaPatch));
        }
        addInbox(
          M,
          "TEMPORADA",
          `Comienza ${M.season} · Map Pool & ${nextMetaPatch.versionLabel}`,
          `Salen ${rot.outMaps.join(" y ")} · Entran ${rot.inMaps.join(" y ")}. Cambio de meta: ${nextMetaPatch.title}. Revisa tus composiciones en Táctica & Comps.`
        );

        // Handle Challengers -> VCT Ascension promotion & VCT Partner consolidation
        if (M.customClub?.isCustomClub) {
          const userClub = M.clubs[M.userTeam];
          if (M.customClub.division === "challengers" && M.customClub.pendingPromotion) {
            M.customClub.division = "vct_ascension";
            M.customClub.pendingPromotion = false;
            M.customClub.ascendedSeason = M.season;
            M.customClub.ascensionSeasonsInVct = 0;

            // Relegate lowest-ranked VCT club from the user's region to maintain regional balance
            const regionalVct = Object.keys(M.clubs)
              .filter((c) => c !== M.userTeam && !M.clubs[c].isChallengersClub && M.clubs[c].reg === userClub.reg)
              .sort((a, b) => (M.schedule.vctPoints[a] || 0) - (M.schedule.vctPoints[b] || 0));
            if (regionalVct.length > 0) {
              const relegated = regionalVct[0];
              M.clubs[relegated].isChallengersClub = true;
              M.customClub.relegatedVctClub = relegated;
            }

            // Upgrade financial profile to Tier-1 VCT baseline
            userClub.sponsorWeekly = Math.max(userClub.sponsorWeekly, 24000);
            userClub.budget += 90000;
            M.financeLog.unshift({
              s: M.season,
              w: 1,
              concept: `Bono de Derechos de Liga VCT ${userClub.reg} (Ascenso)`,
              amount: 90000
            });
            addInbox(
              M,
              "VCT TIER-1",
              `¡DEBUT EN VCT ${userClub.reg} ${M.season}!`,
              `${M.userTeam} ocupa oficialmente su plaza en VCT ${userClub.reg} (+$90,000 derechos de liga, sponsor base ${fmtMoney(userClub.sponsorWeekly)}/sem). Sostén tu lugar 2 temporadas en VCT para consolidarte como VCT Partner.`
            );
            M.schedule = buildFullYearSchedule(M.clubs, M.userTeam, M.season);
          } else if (M.customClub.division === "challengers") {
            const chalSched = buildChallengersSchedule(
              userClub.reg,
              M.userTeam,
              M.customClub.challengersClubs,
              M.season
            );
            M.schedule = buildFullYearSchedule(M.clubs, M.userTeam, M.season, {
              isChallengers: true,
              challengersSchedule: chalSched
            });
          } else {
            if (M.customClub.division === "vct_ascension") {
              M.customClub.ascensionSeasonsInVct = (M.customClub.ascensionSeasonsInVct || 0) + 1;
              if (M.customClub.ascensionSeasonsInVct >= 2) {
                M.customClub.division = "vct_partner";
                addInbox(
                  M,
                  "VCT PARTNER",
                  `${M.userTeam} consolidado como Franquicia VCT Partner`,
                  `Tras 2 temporadas compitiendo en la élite VCT ${userClub.reg}, Riot otorga a ${M.userTeam} el estatus permanente de VCT Partner.`
                );
              }
            }
            M.schedule = buildFullYearSchedule(M.clubs, M.userTeam, M.season);
          }
        } else {
          M.schedule = buildFullYearSchedule(M.clubs, M.userTeam, M.season);
        }
        commit(M, { tacticsMap: rot.activePool[0] });
        return;
      }

      const myClub = M.clubs[M.userTeam];
      const weekMatches = getMatchesForWeek(M.schedule, M.week);
      const userMatch = weekMatches.find(
        (m) => !m.played && (m.teamA === M.userTeam || m.teamB === M.userTeam)
      );

      if (userMatch) {
        const check = validateStartingLineup(myClub);
        if (!check.ok) {
          notify(
            `Alineación inválida para ${userMatch.label}: necesitas 5 titulares sanos sin duplicados (actual: ${check.count}/5${
              check.hasDup ? ", hay duplicados" : ""
            }).`,
            "error"
          );
          set({ activeTab: "squad" });
          return;
        }
      }

      liveWeekCtx = null;
      runWeeklyTrainingAndHealth(M);

      // 1) Simular primero todos los partidos de otros clubes de la semana
      const otherSeriesMap = new Map<string, SeriesResult>();
      weekMatches.forEach((m) => {
        if (m.played || !m.teamA || !m.teamB) return;
        if (userMatch && m.id === userMatch.id) return;
        const s = simManagerSeries(M, m.teamA, m.teamB, m.fmt);
        otherSeriesMap.set(m.id, s);
        m.scoreA = s.seriesScore[0];
        m.scoreB = s.seriesScore[1];
        m.winner = m.scoreA > m.scoreB ? m.teamA : m.teamB;
        m.played = true;
        m.mapsLine = s.maps
          .map((mp) => `${mp.mapName.slice(0, 3).toUpperCase()} ${mp.sc[0]}-${mp.sc[1]}`)
          .join(" · ");

        applyMatchImpactToClub(M, m.teamA, s, 0, m.stage);
        applyMatchImpactToClub(M, m.teamB, s, 1, m.stage);
        recordMatchNews(M, m, s);
        evaluateManagerMatchRecords(M, m, s);

        if (m.nextId) {
          const list = findBracketListForMatch(M, m);
          const nextM = list?.find((x) => x.id === m.nextId);
          if (nextM) {
            if (m.nextSlot === 0) nextM.teamA = m.winner;
            else nextM.teamB = m.winner;
          }
        }
      });

      // 2) Si el usuario juega su partido en vivo, guardamos snapshot previo a resolver su serie
      // para que cualquier pausa táctica que cambie el marcador/ganador resincronice 100% noticias, directiva, rivalidades y tabla.
      let initialUserSeries: SeriesResult | null = null;
      if (userMatch && !userMatch.played && userMatch.teamA && userMatch.teamB) {
        if (watchLive) {
          liveWeekCtx = {
            baseCareer: cloneCareer(M),
            userMatchId: userMatch.id,
            otherSeriesEntries: Array.from(otherSeriesMap.entries()),
            baseCoachingCalls: M.liveCoachingCalls || 0,
            callsAppliedThisMatch: 0
          };
        }
        initialUserSeries = simManagerSeries(M, userMatch.teamA, userMatch.teamB, userMatch.fmt);
      }

      // 3) Resolver el partido del usuario y cerrar la semana con el pipeline único autoritativo
      const userSeriesPlayed = finalizeWeekWithUserSeries(
        M,
        userMatch ? userMatch.id : null,
        initialUserSeries,
        otherSeriesMap,
        { watchLive, isResync: false }
      );

      commit(M, userSeriesPlayed ? { lastSeriesRef: userSeriesPlayed } : {});

      if (watchLive && userSeriesPlayed) {
        openPayloadInViewer(userSeriesPlayed, true);
      }
    },

    skipToNextMatch: () => {
      let safety = 0;
      while (safety++ < 22) {
        const cur = get().career;
        if (!cur || cur.fired || cur.ended || cur.pendingBoardMeeting || cur.week >= 33) break;
        const wm = getMatchesForWeek(cur.schedule, cur.week);
        const hasUser = wm.some(
          (m) => !m.played && (m.teamA === cur.userTeam || m.teamB === cur.userTeam)
        );
        if (hasUser) break;
        get().advanceWeek(false);
      }
    },

    resolveBoardMeeting: (choice) => {
      const cur = get().career;
      if (!cur?.pendingBoardMeeting) return;
      const M = cloneCareer(cur);
      const mt = M.pendingBoardMeeting!;
      const club = M.clubs[M.userTeam];
      const fireAt = getDiffCfg(M).fireThreshold;
      const rep = calcManagerReputation(M);
      const total = M.career.wins + M.career.losses;
      const wr = total > 0 ? M.career.wins / total : 0.5;

      if (mt.giantNoTitle) {
        const fierce = choice === "defend";
        pushNewsDraft(
          M,
          buildBoardMeetingNews({
            teamName: M.userTeam,
            outcome: "fired",
            reason: mt.reason,
            giantNoTitle: true,
            managerName: getManagerTag(M.managerProfile)
          })
        );
        triggerBoardSacking(
          M,
          `CESADO DE ${M.userTeam.toUpperCase()} · TEMPORADA SIN TÍTULOS`,
          fierce
            ? `Defendiste tu récord en la reunión, pero la directiva de ${M.userTeam} fue tajante: en un gigante solo cuentan los trofeos.`
            : `Aceptaste la resolución de la junta de ${M.userTeam}: sin títulos oficiales, el ciclo llega a su fin.`
        );
        commit(M);
        return;
      }

      if (choice === "resign") {
        M.schedule.objective.meetingResolved = true;
        M.career.objectiveRepBonus = (M.career.objectiveRepBonus || 0) - 2;
        pushNewsDraft(
          M,
          buildBoardMeetingNews({
            teamName: M.userTeam,
            outcome: "resigned",
            reason: mt.reason,
            managerName: getManagerTag(M.managerProfile)
          })
        );
        triggerBoardSacking(
          M,
          `RENUNCIA PRESENTADA EN ${M.userTeam.toUpperCase()}`,
          `Decidiste dar un paso al costado tras la reunión final (${mt.reason}). Varios clubes se interesaron de inmediato en tu disponibilidad.`
        );
        commit(M);
        return;
      }

      let survived = false;
      if (choice === "promise") {
        survived =
          mt.tier === "giant"
            ? M.boardConfidence >= 10 || rep >= 65
            : M.boardConfidence >= fireAt + 12 || rep >= 56;
      } else if (choice === "defend") {
        let points = 0;
        if (wr >= 0.5) points++;
        if (club.budget >= 180000) points++;
        if (rep >= 58) points++;
        if (
          M.schedule.objective.academyStarterPromoted ||
          M.trophies.some((t) => t.season === M.season && t.club === M.userTeam)
        ) {
          points++;
        }
        survived = mt.tier === "giant" ? points >= 3 : points >= 2;
      }

      if (survived) {
        M.schedule.objective.meetingResolved = true;
        M.pendingBoardMeeting = null;
        if (choice === "promise") {
          M.boardConfidence = clamp(Math.max(fireAt + 14, M.boardConfidence - 8), fireAt + 10, 35);
          M.graceWeeks = 0;
        } else {
          M.boardConfidence = clamp(Math.max(fireAt + 18, M.boardConfidence - 4), fireAt + 15, 45);
          M.graceWeeks = 2;
        }
        addInbox(
          M,
          "DIRECTIVA",
          `RESPALDO CONDICIONADO EN ${M.userTeam.toUpperCase()}`,
          choice === "promise"
            ? `La directiva aceptó tu ultimátum. Sigues en el cargo con Confianza ${M.boardConfidence} y 0 semanas de gracia.`
            : `Tus argumentos deportivos y económicos convencieron a la junta. Continúas al frente con Confianza ${M.boardConfidence}.`
        );
        pushNewsDraft(
          M,
          buildBoardMeetingNews({
            teamName: M.userTeam,
            outcome: "survived",
            reason: mt.reason,
            managerName: getManagerTag(M.managerProfile)
          })
        );
        commit(M);
        return;
      }

      pushNewsDraft(
        M,
        buildBoardMeetingNews({
          teamName: M.userTeam,
          outcome: "fired",
          reason: mt.reason,
          managerName: getManagerTag(M.managerProfile)
        })
      );
      triggerBoardSacking(
        M,
        `CESADO TRAS REUNIÓN FINAL · ${M.userTeam.toUpperCase()}`,
        `Tus argumentos no convencieron a la directiva (${mt.reason}). El club decidió rescindir tu contrato.`
      );
      commit(M);
    },

    setTraining: (modeId) => {
      const cur = get().career;
      if (!cur || !TRAINING_MODES[modeId]) return;
      const M = cloneCareer(cur);
      M.training = modeId;
      commit(M);
    },

    setPrepMap: (mapName) => {
      const cur = get().career;
      if (!cur || !ALL_MAPS[mapName]) return;
      const M = cloneCareer(cur);
      M.prepMapTarget = mapName;
      commit(M);
    },

    setPlayerPlan: (idx, planId) => {
      const cur = get().career;
      if (!cur || !PLAYER_PLANS[planId]) return;
      const M = cloneCareer(cur);
      const p = M.clubs[M.userTeam].players[idx];
      if (!p) return;
      p.plan = planId;
      commit(M);
    },

    toggleStarter: (idx) => {
      const cur = get().career;
      if (!cur) return;
      const M = cloneCareer(cur);
      const roster = M.clubs[M.userTeam].players;
      const target = roster[idx];
      if (!target) return;
      if (target.injuredWeeks > 0) {
        notify(`${target.n} está lesionado (${target.injuryType}) por ${target.injuredWeeks} semana(s).`, "error");
        return;
      }
      if (target.sub) {
        const activeStarters = roster.filter((p) => !p.sub && !(p.injuredWeeks > 0));
        if (activeStarters.length >= 5) {
          notify("Ya tienes 5 titulares activos. Primero pasa a la banca a un titular para dejar espacio.", "warn");
          return;
        }
        if (activeStarters.some((p) => p.n.toLowerCase() === target.n.toLowerCase())) {
          notify(`Ya existe un jugador duplicado llamado ${target.n} en la alineación.`, "error");
          return;
        }
        target.sub = 0;
        target.morale = clamp(target.morale + 4, 15, 100);
      } else {
        target.sub = 1;
      }
      commit(M);
    },

    autoFillLineup: () => {
      const cur = get().career;
      if (!cur) return;
      const M = cloneCareer(cur);
      const roster = M.clubs[M.userTeam].players;
      const healthy = roster
        .filter((p) => !(p.injuredWeeks > 0))
        .sort((a, b) => calcPlayerOvr(b) - calcPlayerOvr(a));
      const seen = new Set<string>();
      let count = 0;
      roster.forEach((p) => {
        p.sub = 1;
      });
      healthy.forEach((p) => {
        const k = p.n.toLowerCase();
        if (count < 5 && !seen.has(k)) {
          p.sub = 0;
          seen.add(k);
          count++;
        }
      });
      commit(M);
    },

    physioPlayer: (idx) => {
      const cur = get().career;
      if (!cur) return;
      const M = cloneCareer(cur);
      const club = M.clubs[M.userTeam];
      const p = club.players[idx];
      if (!p || !(p.injuredWeeks > 0)) return;
      const cost = 15000;
      if (club.budget < cost) {
        notify("Presupuesto insuficiente ($15,000).", "error");
        return;
      }
      club.budget -= cost;
      p.injuredWeeks = Math.max(0, p.injuredWeeks - 1);
      p.fatigue = clamp(p.fatigue - 16, 0, 100);
      M.financeLog.unshift({
        s: M.season,
        w: M.week,
        concept: `Fisioterapia privada (${p.n})`,
        amount: -cost
      });
      if (p.injuredWeeks === 0) {
        p.injuryType = "";
        addInbox(M, "MÉDICO", `Alta acelerada: ${p.n}`, `Fisioterapia exitosa: ${p.n} está listo para volver.`);
      }
      commit(M);
    },

    startLearning: (idx, type, target) => {
      const cur = get().career;
      if (!cur) return;
      const existing = cur.clubs[cur.userTeam].players[idx];
      if (!existing) return;

      const applyLearning = () => {
        const latest = get().career;
        if (!latest) return;
        const M = cloneCareer(latest);
        const p = M.clubs[M.userTeam].players[idx];
        if (!p) return;
        const total = calcLearningWeeks(p, type, target);
        p.learning = { type, target, done: 0, total };
        commit(M);
      };

      if (existing.learning && existing.learning.done > 0) {
        useUiStore.getState().openConfirm({
          title: "Reemplazar aprendizaje activo",
          message: `${existing.n} ya lleva ${existing.learning.done}/${existing.learning.total} semanas aprendiendo ${existing.learning.target}. ¿Reemplazar por ${target}?`,
          confirmLabel: "Reemplazar",
          onConfirm: applyLearning
        });
        return;
      }
      applyLearning();
    },

    cancelLearning: (idx) => {
      const cur = get().career;
      if (!cur) return;
      const M = cloneCareer(cur);
      const p = M.clubs[M.userTeam].players[idx];
      if (!p || !p.learning) return;
      p.learning = null;
      commit(M);
    },

    buyCoachCourse: (courseId) => {
      const cur = get().career;
      if (!cur) return;
      if (cur.coachCourse) {
        notify(`DT ${cur.clubs[cur.userTeam].coach.n} ya está cursando "${cur.coachCourse.name}".`, "warn");
        return;
      }
      const course = COACH_COURSES.find((c) => c.id === courseId);
      if (!course) return;
      const M = cloneCareer(cur);
      const club = M.clubs[M.userTeam];
      const effCost = Math.round((course.cost * getDiffCfg(M).costMult) / 1000) * 1000;
      if (club.budget < effCost) {
        notify(`Necesitas ${fmtMoney(effCost)} para inscribir al Head Coach.`, "error");
        return;
      }
      club.budget -= effCost;
      M.coachCourse = { ...course, cost: effCost, done: 0 };
      M.financeLog.unshift({
        s: M.season,
        w: M.week,
        concept: `Curso DT ${club.coach.n}: ${course.name}`,
        amount: -effCost
      });
      addInbox(
        M,
        "STAFF",
        `Curso iniciado: ${course.name}`,
        `DT ${club.coach.n} completará la formación en ${course.weeks} semana(s).`
      );
      commit(M);
    },

    setCompAgent: (playerName, agentName) => {
      const cur = get().career;
      if (!cur) return;
      const map = get().tacticsMap;
      const M = cloneCareer(cur);
      const mapEntry = { ...(M.customComps[map] || {}) };
      if (!agentName) {
        delete mapEntry[playerName];
      } else {
        for (const p of Object.keys(mapEntry)) {
          if (mapEntry[p] === agentName && p !== playerName) delete mapEntry[p];
        }
        mapEntry[playerName] = agentName;
      }
      M.customComps[map] = mapEntry;
      commit(M);
    },

    resetMapComp: () => {
      const cur = get().career;
      if (!cur) return;
      const map = get().tacticsMap;
      const M = cloneCareer(cur);
      delete M.customComps[map];
      commit(M);
    },

    toggleMapInPool: (mapName) => {
      const cur = get().career;
      if (!cur || !ALL_MAPS[mapName]) return;
      const M = cloneCareer(cur);
      if (M.activeMapPool.includes(mapName)) {
        notify(
          "El pool competitivo debe tener 7 mapas activos. Selecciona primero un mapa inactivo para entrar o usa 'Rotar 2 Mapas Ahora'.",
          "info"
        );
        return;
      }
      if (M.activeMapPool.length >= 7) M.activeMapPool.shift();
      M.activeMapPool.push(mapName);
      const nextTac = M.activeMapPool.includes(get().tacticsMap)
        ? get().tacticsMap
        : M.activeMapPool[0];
      commit(M, { tacticsMap: nextTac });
    },

    manualRotatePool: () => {
      const cur = get().career;
      if (!cur) return;
      const M = cloneCareer(cur);
      const rot = rotateActiveMapPool(M.activeMapPool, 2);
      M.activeMapPool = rot.activePool;
      pushNewsDraft(
        M,
        buildMapPoolNews({
          season: M.season,
          outMaps: rot.outMaps,
          inMaps: rot.inMaps,
          activePool: rot.activePool,
          isManual: true
        })
      );
      addInbox(
        M,
        "MAP POOL",
        `Nuevo Map Pool (${M.season})`,
        `Salen: ${rot.outMaps.join(", ")} · Entran: ${rot.inMaps.join(", ")}.`
      );
      const nextTac = rot.activePool.includes(get().tacticsMap)
        ? get().tacticsMap
        : rot.activePool[0];
      commit(M, { tacticsMap: nextTac });
    },

    hireAcademy: (idx) => {
      const cur = get().career;
      if (!cur || !cur.academy[idx]) return;
      const M = cloneCareer(cur);
      const club = M.clubs[M.userTeam];
      const kid = M.academy[idx];
      const estMid =
        typeof kid.potEstMin === "number" && typeof kid.potEstMax === "number"
          ? Math.round((kid.potEstMin + kid.potEstMax) / 2)
          : kid.pot;
      const cost = kid.hireCost || calcAcademyPriceByPot(estMid);
      const potTxt = formatPlayerPotDisplay(kid, calcPlayerOvr(kid));
      if (club.budget < cost) {
        notify(`Necesitas ${fmtMoney(cost)} para contratar a ${kid.n} (POT ${potTxt}).`, "error");
        return;
      }
      club.budget -= cost;
      M.academy.splice(idx, 1);
      const activeCount = club.players.filter((p) => !p.sub && !(p.injuredWeeks > 0)).length;
      kid.sub = activeCount >= 5 ? 1 : 0;
      kid.morale = 86;
      if (isPlayerPotHidden(kid)) {
        kid.potRevealMapsTarget = 5 + Math.floor(Math.random() * 4); // 5-8 mapas oficiales
        kid.potSignedSeason = M.season;
        kid.potSignedWeek = M.week;
      }
      initializePlayerAdaptationForClub(kid, M.userTeam, "academy", M.saveId);
      const adaptDisp = formatAdaptationSpeedDisplay(kid, "academy");
      club.players.push(kid);
      M.transferLog.unshift({
        s: M.season,
        w: M.week,
        type: "ACADEMIA",
        player: kid.n,
        from: "Cantera",
        to: M.userTeam,
        fee: cost
      });
      M.financeLog.unshift({
        s: M.season,
        w: M.week,
        concept: `Contrato Academia: ${kid.n} (POT ${potTxt})`,
        amount: -cost
      });
      addInbox(
        M,
        "ACADEMIA",
        `Fichaje juvenil: ${kid.n}`,
        `${kid.n} (${kid.r}, ${kid.age} años, OVR ${calcPlayerOvr(kid)} / POT ${potTxt}) se incorpora al club con ${kid.adaptationPct}% de adaptación (${adaptDisp.revealed ? `${adaptDisp.label} · ${adaptDisp.estWeeksText}` : "ritmo por evaluar en 3 partidos o 4 semanas"}).${
          isPlayerPotHidden(kid)
            ? ` Su techo real se revelará tras disputar ${kid.potRevealMapsTarget} mapas oficiales o completar 1 split.`
            : ""
        }`
      );
      commit(M);
      notify(`${kid.n} promovido al primer equipo.`, "success");
    },

    refineAcademyProspect: (idx) => {
      const cur = get().career;
      if (!cur || !cur.academy[idx]) return;
      const M = cloneCareer(cur);
      const club = M.clubs[M.userTeam];
      const kid = M.academy[idx];
      if (kid.potIndivScouted && kid.adaptationRevealed) return;
      const cost = ADAPTATION_CONFIG.scoutingCosts.academyReport;
      if (club.budget < cost) {
        notify(`Necesitas ${fmtMoney(cost)} para pedir un informe individual de ${kid.n}.`, "error");
        return;
      }
      club.budget -= cost;
      const acadLvl = clamp(club.facilities?.academyLab ?? 1, 1, 5);
      const ovr = calcPlayerOvr(kid);
      const refined = refineUncertainPotRange(kid.pot, ovr, acadLvl);
      if (kid.potRevealed === false) {
        kid.potEstMin = refined.potEstMin;
        kid.potEstMax = refined.potEstMax;
        kid.potScoutTag = refined.potScoutTag;
      }
      kid.potIndivScouted = true;
      ensurePlayerAdaptationSpeed(kid, M.saveId);
      kid.adaptationRevealed = true;
      const adaptDisp = formatAdaptationSpeedDisplay(kid, "academy");
      M.financeLog.unshift({
        s: M.season,
        w: M.week,
        concept: `Informe individual de Academia: ${kid.n}`,
        amount: -cost
      });
      commit(M);
      notify(
        `Informe de ${kid.n}: POT ${refined.potEstMin}–${refined.potEstMax}? · ${adaptDisp.label} (${adaptDisp.estWeeksText}).`,
        "success"
      );
    },

    scoutMoreAcademy: () => {
      const cur = get().career;
      if (!cur) return;
      const M = cloneCareer(cur);
      const club = M.clubs[M.userTeam];
      const cost = 10000;
      if (club.budget < cost) {
        notify("Necesitas $10,000 para enviar ojeadores.", "error");
        return;
      }
      club.budget -= cost;
      const db = useDbStore.getState();
      M.academy = generateAcademyBatch(12, M.userTeam, M, db.teams, db.academies, db.teamMeta);
      M.financeLog.unshift({
        s: M.season,
        w: M.week,
        concept: "Campaña de Ojeo Juvenil (12 prospectos)",
        amount: -cost
      });
      commit(M);
      notify("Nueva camada de 12 prospectos explorada.", "success");
    },

    signFreeAgent: (faIdx) => {
      const cur = get().career;
      if (!cur || !cur.freeAgents[faIdx]) return;
      const M = cloneCareer(cur);
      const club = M.clubs[M.userTeam];
      const fa = M.freeAgents[faIdx];
      const reqRep = calcFreeAgentRequiredRep(fa);
      const myRep = calcManagerReputation(M);
      const oppInfo = evaluateMarketOpportunity(M, null, fa, myRep);
      if (oppInfo.blockedByChallengersPrestige && oppInfo.blockReason) {
        notify(`${fa.n} rechaza la oferta: ${oppInfo.blockReason}`, "error");
        return;
      }
      if (reqRep > 0 && myRep < reqRep) {
        notify(
          `${fa.n} (OVR ${calcPlayerOvr(fa)}) exige Reputación de Manager ≥ ${reqRep} (tu Rep actual: ${myRep}).`,
          "error"
        );
        return;
      }

      const signBonus = calcFreeAgentSigningBonus(fa, getDiffCfg(M).costMult);
      if (club.budget < signBonus) {
        notify(`Necesitas ${fmtMoney(signBonus)} de prima para fichar a ${fa.n}.`, "error");
        return;
      }
      const demandedSalary = calcFreeAgentDemandSalary(fa);
      club.budget -= signBonus;
      M.freeAgents.splice(faIdx, 1);
      const activeCount = club.players.filter((p) => !p.sub && !(p.injuredWeeks > 0)).length;
      fa.sub = activeCount >= 5 ? 1 : 0;
      fa.morale = 85;
      fa.salary = demandedSalary;
      initializePlayerAdaptationForClub(fa, M.userTeam, "free_agent", M.saveId);
      const adaptDisp = formatAdaptationSpeedDisplay(fa, "free_agent");
      club.players.push(fa);

      M.rosterChemistry = clamp((M.rosterChemistry ?? 84) - 7, 45, 100);

      M.transferLog.unshift({
        s: M.season,
        w: M.week,
        type: "FICHAJE",
        player: fa.n,
        from: "Agente Libre",
        to: M.userTeam,
        fee: signBonus
      });
      M.financeLog.unshift({
        s: M.season,
        w: M.week,
        concept: `Fichaje libre: ${fa.n} (Salario ${fmtMoney(demandedSalary)}/sem)`,
        amount: -signBonus
      });
      addInbox(
        M,
        "FICHAJE",
        `Fichado: ${fa.n}`,
        `${fa.n} (OVR ${calcPlayerOvr(fa)} / POT ${fa.pot}) se une a ${M.userTeam} por ${fmtMoney(signBonus)} de prima y ${fmtMoney(demandedSalary)}/sem. Adaptación inicial: ${fa.adaptationPct}% (${adaptDisp.revealed ? `${adaptDisp.label} · ${adaptDisp.estWeeksText}` : "ritmo por evaluar"}).`
      );
      evaluateAndUnlockAchievements(M);
      const payrollNow = club.players.reduce((s, p) => s + (p.salary || 2500), 0);
      const cap = calcClubSalaryCap(club, M.settings.difficulty);
      commit(M);
      if (payrollNow > cap) {
        notify(
          `${fa.n} fichado. Aviso: tu nómina (${fmtMoney(payrollNow)}) supera el Tope Salarial (${fmtMoney(cap)}) y pagará impuesto de lujo.`,
          "warn"
        );
      } else {
        notify(`${fa.n} fichado como Agente Libre (${fmtMoney(signBonus)}).`, "success");
      }
    },

    scoutMarketPlayerAdaptation: (clubName, playerName) => {
      const cur = get().career;
      if (!cur) return;
      const M = cloneCareer(cur);
      const userClub = M.clubs[M.userTeam];
      const cost = ADAPTATION_CONFIG.scoutingCosts.marketLockerRoom;
      if (userClub.budget < cost) {
        notify(`Necesitas ${fmtMoney(cost)} para pedir un Informe de Vestuario.`, "error");
        return;
      }

      let target: ManagerPlayer | undefined;
      let origin: "free_agent" | "transfer_same_reg" | "transfer_import" = "free_agent";
      if (!clubName) {
        target = M.freeAgents.find((p) => p.n === playerName);
        origin = "free_agent";
      } else {
        const srcClub = M.clubs[clubName];
        target = srcClub?.players.find((p) => p.n === playerName);
        origin = srcClub && srcClub.reg === userClub.reg ? "transfer_same_reg" : "transfer_import";
      }
      if (!target || target.adaptationRevealed) return;

      userClub.budget -= cost;
      ensurePlayerAdaptationSpeed(target, M.saveId);
      target.adaptationRevealed = true;
      const disp = formatAdaptationSpeedDisplay(target, origin);
      M.financeLog.unshift({
        s: M.season,
        w: M.week,
        concept: `Informe de Vestuario: ${target.n}`,
        amount: -cost
      });
      commit(M);
      notify(
        `Informe de Vestuario (${target.n}): ${disp.label} (${disp.estWeeksText} en tu club).`,
        "success"
      );
    },

    hireCoach: (coachIdx) => {
      const cur = get().career;
      if (!cur || !cur.freeCoaches[coachIdx]) return;
      const M = cloneCareer(cur);
      const club = M.clubs[M.userTeam];
      const c = M.freeCoaches[coachIdx];
      const effFee = Math.round(((c.fee || 45000) * getDiffCfg(M).costMult) / 1000) * 1000;
      if (club.budget < effFee) {
        notify(`Necesitas ${fmtMoney(effFee)} para contratar a ${c.n}.`, "error");
        return;
      }
      club.budget -= effFee;
      const oldCoach = {
        ...club.coach,
        fee: club.coach.tier === "prospect" ? 24000 : 45000
      };
      M.freeCoaches.splice(coachIdx, 1);
      M.freeCoaches.push(oldCoach);
      club.coach = {
        n: c.n,
        macro: c.macro,
        micro: c.micro,
        adapt: c.adapt,
        dev: c.dev,
        disc: c.disc,
        pot: c.pot || 90,
        exp: c.exp || 3,
        tier: c.tier || "established"
      };
      M.coachCourse = null;
      M.financeLog.unshift({
        s: M.season,
        w: M.week,
        concept: `Contratación DT ${c.n}`,
        amount: -effFee
      });
      addInbox(
        M,
        "STAFF",
        `Nuevo Head Coach: ${c.n}`,
        `${c.n} (${club.coach.tier === "prospect" ? "Promesa" : "Consagrado"} · POT ${club.coach.pot}) asume el banquillo.`
      );
      commit(M);
      notify(`Nuevo Head Coach contratado: ${c.n}.`, "success");
    },

    toggleForSale: (idx) => {
      const cur = get().career;
      if (!cur) return;
      const M = cloneCareer(cur);
      const p = M.clubs[M.userTeam].players[idx];
      if (!p) return;
      p.forSale = !p.forSale;
      p.weeksOnMarket = 0;
      if (p.forSale) {
        p.askingPrice = Math.round((calcPlayerValue(p) * 1.18) / 1000) * 1000;
        addInbox(
          M,
          "MERCADO",
          `${p.n} puesto en el mercado`,
          `Precio objetivo: ${fmtMoney(p.askingPrice)}. Los clubes interesados enviarán ofertas en las próximas semanas.`
        );
      }
      commit(M);
    },

    setAskingPrice: (idx, val) => {
      const cur = get().career;
      if (!cur) return;
      const M = cloneCareer(cur);
      const p = M.clubs[M.userTeam].players[idx];
      if (!p) return;
      p.askingPrice = Math.max(10000, Math.round((val || calcPlayerValue(p)) / 1000) * 1000);
      commit(M);
    },

    openRenew: (idx) => {
      const cur = get().career;
      if (!cur) return;
      const p = cur.clubs[cur.userTeam].players[idx];
      if (!p) return;
      const diffMult = getDiffCfg(cur).costMult;
      const demands = calcChampionRenewalDemands(p, diffMult);
      const recSalMult = getRecordSalaryDemandMultiplier(cur.recordBook, p.n);
      const recValMult = getRecordMarketValueMultiplier(cur.recordBook, p.n);
      const heldRecords = getPlayerActiveWorldRecords(cur.recordBook, p.n);
      const wantedSalary = Math.round((demands.wantedSalary * recSalMult) / 100) * 100;
      const reasonParts = [
        demands.reasonTag,
        heldRecords.length > 0 ? `Poseedor de Récord Histórico VCT (+${Math.round((recSalMult - 1) * 100)}% caché)` : ""
      ].filter(Boolean);
      set({
        activeNeg: null,
        activeRenew: {
          idx,
          playerName: p.n,
          years: 2,
          salary: wantedSalary,
          promisedRole: calcPlayerOvr(p) >= 85 ? "starter" : p.promisedRole || "rotation",
          releaseClause: Math.round((calcPlayerValue(p) * recValMult * 1.4) / 1000) * 1000,
          winBonus: demands.wantedWinBonus,
          feedback: reasonParts.length > 0 ? `Nota del agente: ${reasonParts.join(" · ")}.` : ""
        }
      });
    },

    updateRenew: (field, val) =>
      set((s) => (s.activeRenew ? { activeRenew: { ...s.activeRenew, [field]: val } } : s)),

    closeRenew: () => set({ activeRenew: null }),

    submitRenew: () => {
      const { career: cur, activeRenew } = get();
      if (!cur || !activeRenew) return;
      const M = cloneCareer(cur);
      const p = M.clubs[M.userTeam].players[activeRenew.idx];
      if (!p) {
        set({ activeRenew: null });
        return;
      }

      const diffMult = getDiffCfg(M).costMult;
      const ovr = calcPlayerOvr(p);
      const demands = calcChampionRenewalDemands(p, diffMult);
      const recSalMult = getRecordSalaryDemandMultiplier(M.recordBook, p.n);
      const heldRecords = getPlayerActiveWorldRecords(M.recordBook, p.n);
      const wantedSal = Math.round((demands.wantedSalary * recSalMult) / 100) * 100;
      const wantsStarter = ovr >= 86;

      if (wantsStarter && activeRenew.promisedRole !== "starter" && activeRenew.salary < wantedSal * 1.18) {
        set({
          activeRenew: {
            ...activeRenew,
            feedback: `${p.n} (OVR ${ovr}) exige rol de Titular garantizado o un salario >= ${fmtMoney(wantedSal * 1.18)}/sem.`
          }
        });
        return;
      }
      if (activeRenew.salary < wantedSal * 0.94) {
        const extraTag = [demands.reasonTag, heldRecords.length > 0 ? "Poseedor de Récord VCT" : ""]
          .filter(Boolean)
          .join(" · ");
        set({
          activeRenew: {
            ...activeRenew,
            feedback: `Oferta rechazada: ${p.n} pide al menos ${fmtMoney(wantedSal)}/sem${
              extraTag ? ` (${extraTag})` : ""
            } para renovar ${activeRenew.years} temporada(s).`
          }
        });
        return;
      }
      if ((p.majorTitlesWon || 0) > 0 && activeRenew.winBonus < demands.wantedWinBonus * 0.85) {
        set({
          activeRenew: {
            ...activeRenew,
            feedback: `Como campeón internacional, ${p.n} exige una prima por título de al menos ${fmtMoney(demands.wantedWinBonus)}.`
          }
        });
        return;
      }

      p.contractYears = clamp(activeRenew.years, 1, 4);
      p.salary = activeRenew.salary;
      p.promisedRole = activeRenew.promisedRole;
      p.releaseClause = Math.max(calcPlayerValue(p), activeRenew.releaseClause);
      p.winBonus = activeRenew.winBonus;
      p.transferRequested = false;
      p.unhappyWeeks = 0;
      p.morale = clamp(p.morale + 10, 15, 100);
      addInbox(
        M,
        "CONTRATO",
        `Renovación cerrada: ${p.n}`,
        `${p.n} firmó por ${p.contractYears} temp. (${fmtMoney(p.salary)}/sem · ${ROLE_PROMISE_LABELS[p.promisedRole]} · Prima ${fmtMoney(p.winBonus)} · Cláusula ${fmtMoney(p.releaseClause)}).`
      );
      commit(M, { activeRenew: null });
      notify(`Renovación cerrada con ${p.n}.`, "success");
    },

    openBuyNeg: (sellerName, playerName) => {
      const cur = get().career;
      if (!cur || sellerName === cur.userTeam) return;
      const cdKey = `${sellerName}::${playerName}`;
      const nowTick = cur.season * 100 + cur.week;
      if (cur.negCooldown[cdKey] && nowTick < cur.negCooldown[cdKey]) {
        notify(
          `${sellerName} rompió conversaciones por ${playerName}. Espera ${cur.negCooldown[cdKey] - nowTick} semana(s).`,
          "warn"
        );
        return;
      }
      const seller = cur.clubs[sellerName];
      const target = seller?.players.find((p) => p.n === playerName);
      if (!target) return;

      const myRep = calcManagerReputation(cur);
      const oppInfo = evaluateMarketOpportunity(cur, sellerName, target, myRep);
      if (oppInfo.blockedByChallengersPrestige && oppInfo.blockReason) {
        notify(`${target.n} (${sellerName}): ${oppInfo.blockReason}`, "warn");
        return;
      }

      const recValMult = getRecordMarketValueMultiplier(cur.recordBook, target.n);
      const rawVal = Math.round(((calcPlayerValue(target) || 50000) * recValMult) / 1000) * 1000;
      const val = Math.round((rawVal * oppInfo.discountMult) / 1000) * 1000;
      const targetClause = target.releaseClause || Math.round((rawVal * 1.35) / 1000) * 1000;
      const baseSal = target.salary || calcPlayerSalary(target);

      set({
        activeRenew: null,
        activeNeg: {
          dir: "buy",
          clubName: sellerName,
          playerName: target.n,
          round: 1,
          cash: Math.round((val * 0.95) / 1000) * 1000,
          swapPlayer: "",
          sellOnPct: 0,
          years: 2,
          salary: Math.round((Math.max(baseSal, calcPlayerSalary(target)) * 1.05) / 100) * 100,
          promisedRole: oppInfo.isOpportunity || calcPlayerOvr(target) >= 85 ? "starter" : "rotation",
          releaseClause: Math.round((val * 1.45) / 1000) * 1000,
          winBonus: target.winBonus || 2500,
          counter: null,
          status: "open",
          log: [
            `Negociación abierta con ${sellerName} (${getClubPersonality(seller).label}) por ${target.n} (Valor est. ${fmtMoney(val)} · Cláusula ${fmtMoney(targetClause)})${
              oppInfo.opportunityTag ? ` · Oportunidad: ${oppInfo.opportunityTag}` : ""
            }.`
          ]
        }
      });
    },

    openSellNeg: () => {
      const cur = get().career;
      if (!cur?.pendingOffer) return;
      const off = cur.pendingOffer;
      const target = cur.clubs[cur.userTeam].players.find((p) => p.n === off.player);
      if (!target) return;

      set({
        activeRenew: null,
        activeNeg: {
          dir: "sell",
          clubName: off.buyer,
          playerName: off.player,
          round: 1,
          cash: off.amount,
          swapPlayer: off.swapPlayer || "",
          sellOnPct: off.sellOnPct || 0,
          years: 2,
          salary: target.salary,
          promisedRole: target.promisedRole,
          releaseClause: target.releaseClause,
          winBonus: target.winBonus,
          counter: null,
          status: "open",
          log: [
            `${off.buyer} ofrece ${fmtMoney(off.amount)}${
              off.sellOnPct ? ` + ${off.sellOnPct}% futura venta` : ""
            } por ${off.player}. Puedes aceptar, contraofertar o rechazar.`
          ]
        }
      });
    },

    updateNeg: (field, val) =>
      set((s) => {
        if (!s.activeNeg) return s;
        return {
          activeNeg: {
            ...s.activeNeg,
            [field]: val
          }
        };
      }),

    closeNeg: () => set({ activeNeg: null }),

    submitNeg: () => {
      const { career: cur, activeNeg } = get();
      if (!cur || !activeNeg) return;
      const M = cloneCareer(cur);
      const neg: ActiveNegotiation = { ...activeNeg, log: [...activeNeg.log] };
      const diffMult = getDiffCfg(M).costMult;

      if (neg.dir === "buy") {
        const buyer = M.clubs[M.userTeam];
        const seller = M.clubs[neg.clubName];
        const target = seller?.players.find((p) => p.n === neg.playerName);
        if (!target) {
          set({ activeNeg: null });
          return;
        }

        const offerCash = Number(neg.cash) || 0;
        const offerSellOn = Number(neg.sellOnPct) || 0;
        const offerSal = Number(neg.salary) || calcPlayerSalary(target);

        if (buyer.budget < offerCash) {
          neg.log.unshift(`Presupuesto insuficiente: ofreces ${fmtMoney(offerCash)} y tienes ${fmtMoney(buyer.budget)}.`);
          set({ activeNeg: neg });
          return;
        }
        if (neg.swapPlayer && buyer.players.length <= 5) {
          neg.log.unshift("No puedes incluir un jugador en intercambio si tu plantilla tiene 5 jugadores.");
          set({ activeNeg: neg });
          return;
        }

        const pers = getClubPersonality(seller);
        const baseVal = calcPlayerValue(target) || 50000;
        const targetClause = target.releaseClause || Math.round((baseVal * 1.35) / 1000) * 1000;
        const contractYrs = target.contractYears || 2;
        const targetSal = target.salary || calcPlayerSalary(target);

        const sortedOvr = seller.players.slice().sort((a, b) => calcPlayerOvr(b) - calcPlayerOvr(a));
        const isKeyStar = sortedOvr.slice(0, 2).some((x) => x.n === target.n);
        const sameRoleCnt = seller.players.filter(
          (x) => getPrimaryRoleFromStr(x.r) === getPrimaryRoleFromStr(target.r)
        ).length;
        const needMult =
          (isKeyStar ? 1.14 : 1.0) * (sameRoleCnt <= 1 ? 1.09 : 0.96) * (contractYrs <= 1 ? 0.85 : 1.0);

        const oppInfo = evaluateMarketOpportunity(M, neg.clubName, target, calcManagerReputation(M));
        const clauseCap = Math.round((targetClause * diffMult) / 1000) * 1000;
        const starterOppBonus = oppInfo.isOpportunity && neg.promisedRole === "starter" ? 0.9 : 1.0;
        const valuationReq =
          Math.round((baseVal * pers.sellMult * needMult * diffMult * oppInfo.discountMult * starterOppBonus) / 1000) * 1000;
        const requiredClubVal = Math.min(clauseCap, valuationReq);

        let swapVal = 0;
        if (neg.swapPlayer) {
          const sp = buyer.players.find((p) => p.n === neg.swapPlayer);
          if (sp) {
            const fillsNeed =
              getPrimaryRoleFromStr(sp.r) === getPrimaryRoleFromStr(target.r) ? 1.08 : 0.88;
            swapVal = calcPlayerValue(sp) * fillsNeed;
          }
        }
        const sellOnVal =
          (offerSellOn / 100) * baseVal * 0.55 * pers.sellOnPref * ((target.age || 22) <= 22 ? 1.25 : 0.85);
        const offeredTotal = offerCash + swapVal + sellOnVal;

        const minSal =
          Math.round((Math.max(targetSal, calcPlayerSalary(target)) * (oppInfo.isOpportunity ? 0.85 : 0.96) * diffMult) / 100) * 100;
        const wantsStarter = calcPlayerOvr(target) >= 86 || oppInfo.isOpportunity;
        const contractBad =
          offerSal < minSal || (wantsStarter && neg.promisedRole !== "starter" && offerSal < minSal * 1.2);
        const clauseTriggered = offerCash >= targetClause;

        if ((clauseTriggered || offeredTotal >= requiredClubVal * 0.97) && !contractBad) {
          executeTransferDeal(M, M.userTeam, neg.clubName, target.n, offerCash, neg.swapPlayer, offerSellOn, neg);
          commit(M, { activeNeg: null });
          notify(`Traspaso cerrado: ${target.n} llega a ${M.userTeam}.`, "success");
          return;
        }

        if (!clauseTriggered && (offeredTotal < requiredClubVal * 0.65 || neg.round >= 3)) {
          M.negCooldown[`${neg.clubName}::${target.n}`] = M.season * 100 + M.week + 4;
          neg.status = "rejected";
          neg.log.unshift(
            `${neg.clubName} RECHAZA y cierra negociaciones (oferta muy por debajo de su valoración de ${fmtMoney(requiredClubVal)}).`
          );
          commit(M, { activeNeg: neg });
          return;
        }

        neg.round++;
        const gap = Math.max(0, requiredClubVal - offeredTotal);
        const counterCash = Math.max(10000, Math.round((offerCash + gap * 1.06) / 1000) * 1000);
        const counterSellOn = pers.id === "seller" ? Math.max(offerSellOn, 15) : offerSellOn;
        const counterSal = contractBad ? Math.round((minSal * 1.08) / 100) * 100 : offerSal;
        const counterRole: PromisedRole = wantsStarter ? "starter" : neg.promisedRole;

        neg.counter = {
          cash: counterCash,
          swapPlayer: neg.swapPlayer,
          sellOnPct: counterSellOn,
          salary: counterSal,
          promisedRole: counterRole
        };
        neg.log.unshift(
          `${neg.clubName} CONTRAOFERTA (Ronda ${neg.round}/3): pide ${fmtMoney(counterCash)}${
            neg.swapPlayer ? ` + ${neg.swapPlayer}` : ""
          }${counterSellOn ? ` + ${counterSellOn}% fut. venta` : ""}${
            contractBad
              ? ` · ${target.n} exige ${fmtMoney(counterSal)}/sem y ${ROLE_PROMISE_LABELS[counterRole]}`
              : ""
          }.`
        );
        set({ activeNeg: neg });
        return;
      }

      const myClub = M.clubs[M.userTeam];
      const buyer = M.clubs[neg.clubName];
      const target = myClub.players.find((p) => p.n === neg.playerName);
      if (!target || !buyer) {
        set({ activeNeg: null });
        return;
      }
      if (myClub.players.length <= 5 && !neg.swapPlayer) {
        neg.log.unshift("No puedes quedar con menos de 5 jugadores (pide un jugador en intercambio o ficha antes).");
        set({ activeNeg: neg });
        return;
      }

      const pers = getClubPersonality(buyer);
      const baseVal = calcPlayerValue(target);
      const maxWilling = Math.min(
        buyer.budget,
        Math.round((baseVal * (pers.id === "ambitious" ? 1.32 : 1.18) / diffMult) / 1000) * 1000
      );

      let swapCost = 0;
      if (neg.swapPlayer) {
        const sp = buyer.players.find((p) => p.n === neg.swapPlayer);
        if (sp) swapCost = calcPlayerValue(sp) * 1.1;
      }
      const sellOnCost = (neg.sellOnPct / 100) * baseVal * 0.45;
      const demandTotal = neg.cash + swapCost + sellOnCost;

      if (demandTotal <= maxWilling && neg.cash <= buyer.budget) {
        executeTransferDeal(M, neg.clubName, M.userTeam, target.n, neg.cash, neg.swapPlayer, neg.sellOnPct, null);
        M.pendingOffer = null;
        commit(M, { activeNeg: null });
        notify(`Venta cerrada: ${target.n} pasa a ${neg.clubName}.`, "success");
        return;
      }

      if (demandTotal > maxWilling * 1.28 || neg.round >= 3) {
        neg.status = "rejected";
        neg.log.unshift(
          `${neg.clubName} RETIRA su oferta por ${target.n}: tus exigencias (${fmtMoney(demandTotal)}) exceden su límite.`
        );
        M.pendingOffer = null;
        commit(M, { activeNeg: neg });
        return;
      }

      neg.round++;
      const counterCash = Math.min(
        buyer.budget,
        Math.round((Math.min(maxWilling, demandTotal * 0.9) - sellOnCost) / 1000) * 1000
      );
      neg.counter = {
        cash: Math.max(15000, counterCash),
        swapPlayer: "",
        sellOnPct: Math.min(neg.sellOnPct, 15)
      };
      neg.log.unshift(
        `${neg.clubName} CONTRAOFERTA: llega hasta ${fmtMoney(neg.counter.cash)}${
          neg.counter.sellOnPct ? ` + ${neg.counter.sellOnPct}% fut. venta` : ""
        } (sin intercambio).`
      );
      set({ activeNeg: neg });
    },

    acceptCounter: () => {
      const { career: cur, activeNeg } = get();
      if (!cur || !activeNeg?.counter) return;
      const M = cloneCareer(cur);
      const ct = activeNeg.counter;

      if (activeNeg.dir === "buy") {
        if (M.clubs[M.userTeam].budget < ct.cash) {
          notify(`No tienes presupuesto suficiente (${fmtMoney(ct.cash)}).`, "error");
          return;
        }
        executeTransferDeal(
          M,
          M.userTeam,
          activeNeg.clubName,
          activeNeg.playerName,
          ct.cash,
          ct.swapPlayer,
          ct.sellOnPct,
          {
            years: activeNeg.years,
            salary: ct.salary,
            promisedRole: ct.promisedRole,
            releaseClause: activeNeg.releaseClause,
            winBonus: activeNeg.winBonus
          }
        );
      } else {
        executeTransferDeal(
          M,
          activeNeg.clubName,
          M.userTeam,
          activeNeg.playerName,
          ct.cash,
          ct.swapPlayer,
          ct.sellOnPct,
          null
        );
        M.pendingOffer = null;
      }
      commit(M, { activeNeg: null });
      notify(`Acuerdo cerrado por ${activeNeg.playerName}.`, "success");
    },

    respondOffer: (accept) => {
      const cur = get().career;
      if (!cur?.pendingOffer) return;
      const M = cloneCareer(cur);
      const off = M.pendingOffer!;
      M.pendingOffer = null;
      if (accept) {
        const club = M.clubs[M.userTeam];
        if (club.players.length <= 5) {
          notify("No puedes quedar con menos de 5 jugadores.", "error");
          commit(M);
          return;
        }
        executeTransferDeal(M, off.buyer, M.userTeam, off.player, off.amount, "", off.sellOnPct || 0, null);
      }
      commit(M);
    },

    respondSponsor: (accept) => {
      const cur = get().career;
      if (!cur?.pendingSponsorOffer) return;
      const M = cloneCareer(cur);
      const sp = M.pendingSponsorOffer!;
      M.pendingSponsorOffer = null;
      if (accept) {
        const club = M.clubs[M.userTeam];
        club.budget += sp.upfront;
        club.sponsorWeekly += sp.weekly;
        club.activeSponsors = club.activeSponsors || [];
        const contract = createSponsorContractMeta(sp.name, sp.tier, sp.weekly, M.season);
        club.activeSponsors.push(contract);
        M.boardConfidence = clamp(M.boardConfidence + 6, -100, 100);
        M.financeLog.unshift({
          s: M.season,
          w: M.week,
          concept: `Contrato Sponsor: ${sp.name} (+${fmtMoney(sp.weekly)}/sem)`,
          amount: sp.upfront
        });
        addInbox(
          M,
          "SPONSOR",
          `Acuerdo firmado con ${sp.name}`,
          `Ingresaste ${fmtMoney(sp.upfront)} (+${fmtMoney(sp.weekly)}/sem durante ${contract.totalWeeks} sem · Cláusula: ${contract.reqLabel}).`
        );
        VCTSound.sponsorSign();
      }
      commit(M);
    },

    upgradeFacility: (key) => {
      const cur = get().career;
      if (!cur) return;
      const M = cloneCareer(cur);
      const club = M.clubs[M.userTeam];
      const fac = getClubFacilities(club);
      const curLvl = fac[key];
      const cost = getFacilityUpgradeCost(key, curLvl);
      const def = FACILITY_DEFS.find((d) => d.key === key);
      if (!def || cost === null) {
        notify("Esta instalación ya está al nivel máximo (Nv. 5).", "info");
        return;
      }
      if (club.budget < cost) {
        notify(`Fondos insuficientes: necesitas ${fmtMoney(cost)} para mejorar ${def.name}.`, "error");
        return;
      }

      const nextLvl = curLvl + 1;
      club.budget -= cost;
      club.facilities = { ...fac, [key]: nextLvl };
      M.financeLog.unshift({
        s: M.season,
        w: M.week,
        concept: `Inversión Infraestructura: ${def.shortName} Nv.${nextLvl}`,
        amount: -cost
      });
      M.budgetHistory = M.budgetHistory || [];
      M.budgetHistory.push({ s: M.season, w: M.week, val: club.budget });
      if (M.budgetHistory.length > 42) M.budgetHistory = M.budgetHistory.slice(-42);

      adjustBoard(M, 2);
      addInbox(
        M,
        "INFRAESTRUCTURA",
        `${def.name} mejorada a Nv.${nextLvl}`,
        `Inversión de ${fmtMoney(cost)}. Beneficio activo: ${def.effectSummary(nextLvl)}.`
      );
      commit(M);
      notify(`${def.shortName} mejorada a Nivel ${nextLvl}/5.`, "success");
    },

    acceptJobOffer: (offerIdx) => {
      const cur = get().career;
      if (!cur?.pendingJobOffers?.[offerIdx]) return;
      const M = cloneCareer(cur);
      const offer = M.pendingJobOffers[offerIdx];
      switchManagerToClub(M, offer.club, offer.reason);
      commit(M, { activeTab: "hub", activeNeg: null, activeRenew: null });
    },

    dismissJobOffers: () => {
      const cur = get().career;
      if (!cur) return;
      const M = cloneCareer(cur);
      M.pendingJobOffers = [];
      commit(M);
    },

    applyForClub: (targetClub) => {
      const cur = get().career;
      if (!cur || targetClub === cur.userTeam || !cur.clubs[targetClub]) return;
      const nowTick = cur.season * 100 + cur.week;
      const cdMap = cur.career.applyCooldown || {};
      if (cdMap[targetClub] && nowTick < cdMap[targetClub]) {
        notify(
          `Ya te postulaste recientemente a ${targetClub}. Espera ${cdMap[targetClub] - nowTick} semana(s) antes de volver a aplicar.`,
          "warn"
        );
        return;
      }

      const rep = calcManagerReputation(cur);
      const req = getClubRequiredRep(cur.clubs[targetClub]);
      const diff = rep - req;
      let accepted = false;
      if (diff >= 2) accepted = true;
      else if (diff >= -5) accepted = Math.random() < 0.55 + diff * 0.08;
      else if (diff >= -10) accepted = Math.random() < 0.12;

      if (accepted) {
        useUiStore.getState().openConfirm({
          title: `¡${targetClub} aceptó tu postulación!`,
          message: `Tu reputación (${rep}) cumplió la exigencia de ${targetClub} (~${req}). ¿Quieres dejar ${cur.userTeam} y asumir ahora?`,
          confirmLabel: `Dirigir ${targetClub}`,
          onConfirm: () => {
            const latest = get().career;
            if (!latest) return;
            const M = cloneCareer(latest);
            switchManagerToClub(M, targetClub, `Postulación aceptada · Rep ${rep}`);
            commit(M, { activeTab: "hub", activeNeg: null, activeRenew: null });
          }
        });
      } else {
        const M = cloneCareer(cur);
        M.career.applyCooldown[targetClub] = nowTick + 4;
        addInbox(
          M,
          "POSTULACIÓN",
          `${targetClub} rechazó tu candidatura`,
          `Tu reputación actual (${rep}) no convenció a ${targetClub} (exigen ~${req}). Vuelve a intentarlo en 4 semanas.`
        );
        commit(M);
        notify(`${targetClub} rechazó tu postulación (Tu Rep: ${rep} / Exigencia: ~${req}).`, "error");
      }
    },

    getSaveJsonString: () => {
      const M = get().career;
      if (!M) return null;
      const academyAgentPools: Record<string, string[]> = {};
      for (const c of Object.keys(M.clubs)) {
        M.clubs[c].players.forEach((p) => {
          if (p.isAcademy) {
            const pool = getKnownAgentsForPlayer(p);
            if (pool.length) academyAgentPools[p.n] = pool;
          }
        });
      }
      M.academy.forEach((p) => {
        const pool = getKnownAgentsForPlayer(p);
        if (pool.length) academyAgentPools[p.n] = pool;
      });
      (M.scoutedPool || []).forEach((sp) => {
        const pool = getKnownAgentsForPlayer(sp.player);
        if (pool.length) academyAgentPools[sp.player.n] = pool;
      });
      (M.rookieDraft?.prospects || []).forEach((rp) => {
        const pool = getKnownAgentsForPlayer(rp.player);
        if (pool.length) academyAgentPools[rp.player.n] = pool;
      });

      const payload: ManagerSaveV3Payload = {
        format: "vct-sim-manager-save",
        version: 4,
        exportedAt: new Date().toISOString(),
        academyAgentPools,
        career: M
      };
      return JSON.stringify(payload, null, 2);
    },

    exportSave: () => {
      const M = get().career;
      const rawJson = get().getSaveJsonString();
      if (!M || !rawJson) return;
      const blob = new Blob([rawJson], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const slug = M.userTeam.replace(/[^a-z0-9]/gi, "").toLowerCase();
      const a = document.createElement("a");
      a.href = url;
      a.download = `vct-career-${slug}-T${M.season}-S${M.week}.json`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },

    importSave: (rawJson) => {
      if (!rawJson || typeof rawJson !== "object") {
        return { ok: false, err: "Archivo JSON vacío o inválido." };
      }
      const parsed = rawJson as Partial<ManagerSaveV3Payload> & Partial<ManagerCareerState>;
      const careerData = (parsed.career ?? parsed) as Partial<ManagerCareerState>;
      if (!careerData?.userTeam || !careerData?.clubs?.[careerData.userTeam]) {
        return { ok: false, err: "El archivo no corresponde a una partida válida de VCT Manager." };
      }
      const legacyPools =
        parsed.academyAgentPools && typeof parsed.academyAgentPools === "object"
          ? parsed.academyAgentPools
          : undefined;
      const migrated = hydrateManagerCareer(migrateCareerState(careerData as ManagerCareerState));
      syncLearnedPoolsFromCareer(migrated, legacyPools);

      commit(migrated, {
        activeTab: "hub",
        tacticsMap: migrated.activeMapPool[0] || "Ascent",
        activeNeg: null,
        activeRenew: null,
        viewerOpen: false,
        viewerPayload: null,
        viewerTimeoutPrompt: null
      });
      return {
        ok: true,
        summary: `Partida cargada: ${migrated.userTeam} (Temporada ${migrated.season}, Semana ${migrated.week}).`
      };
    },

    resolveDilemma: (choiceId) => {
      const cur = get().career;
      if (!cur?.pendingDilemma) return;
      const M = cloneCareer(cur);
      const dil = M.pendingDilemma!;
      const ch = dil.choices.find((c) => c.id === choiceId);
      if (!ch) return;
      const club = M.clubs[M.userTeam];

      if (ch.budgetDelta) {
        if (ch.budgetDelta < 0 && club.budget < Math.abs(ch.budgetDelta)) {
          notify(`No tienes ${fmtMoney(Math.abs(ch.budgetDelta))} en caja para esta opción.`, "error");
          return;
        }
        club.budget += ch.budgetDelta;
        M.financeLog.unshift({
          s: M.season,
          w: M.week,
          concept: `Decisión: ${dil.title}`,
          amount: ch.budgetDelta
        });
      }
      if (ch.boardDelta) adjustBoard(M, ch.boardDelta, dil.title);
      if (ch.chemistryDelta) {
        M.rosterChemistry = clamp((M.rosterChemistry ?? 84) + ch.chemistryDelta, 45, 100);
      }
      if (ch.prepBonus) {
        M.nextMatchPrepBonus = Number(((M.nextMatchPrepBonus || 0) + ch.prepBonus).toFixed(4));
      }
      if (ch.moraleDelta || ch.fatigueDelta) {
        club.players.forEach((p) => {
          if (ch.moraleDelta) p.morale = clamp(p.morale + ch.moraleDelta, 15, 100);
          if (ch.fatigueDelta) p.fatigue = clamp(p.fatigue + ch.fatigueDelta, 0, 100);
        });
      }
      if (ch.newsHeadline) {
        pushNewsDraft(M, {
          cat: ch.newsCat || "DRAMA",
          source: "VLR.GG INSIDE",
          headline: ch.newsHeadline,
          body: ch.outcomeText,
          quote: `"Tomamos una decisión firme pensando en el futuro de ${M.userTeam}."`,
          teams: [M.userTeam],
          hot: true
        });
      }
      addInbox(M, dil.category, `Resuelto: ${dil.title}`, ch.outcomeText);
      M.pendingDilemma = null;
      commit(M);
      notify(ch.outcomeText, "success");
    },

    runPlayerTalk: (playerIdx, choiceId) => {
      const cur = get().career;
      if (!cur) return;
      const M = cloneCareer(cur);
      const res = resolvePlayerTalk(M, playerIdx, choiceId);
      if (!res.ok) {
        notify(res.error, "warn");
        return;
      }
      addInbox(M, "VESTUARIO", "Charla 1-a-1 en vestuario", res.summary);
      commit(M);
      notify(res.summary, "success");
    },

    setRivalryPreMatchStance: (opponent, stance) => {
      const cur = get().career;
      if (!cur || !opponent) return;
      const M = cloneCareer(cur);
      M.rivalries = M.rivalries || {};
      const prev = M.rivalries[opponent];
      const prevStance = prev?.preMatchStance ?? null;
      if (prevStance === stance) return;

      // Apply or revert modest prep bonus when toggling "hype"
      if (stance === "hype" && prevStance !== "hype") {
        M.nextMatchPrepBonus = Number(((M.nextMatchPrepBonus || 0) + 0.012).toFixed(4));
      } else if (stance !== "hype" && prevStance === "hype") {
        M.nextMatchPrepBonus = Number(Math.max(0, (M.nextMatchPrepBonus || 0) - 0.012).toFixed(4));
      }

      M.rivalries[opponent] = {
        opponent,
        heat: prev?.heat ?? 15,
        wins: prev?.wins ?? 0,
        losses: prev?.losses ?? 0,
        lastSeason: prev?.lastSeason ?? M.season,
        lastWeek: prev?.lastWeek ?? M.week,
        reason: prev?.reason ?? "Próximo cruce oficial",
        history: Array.isArray(prev?.history) ? prev.history : [],
        streak: prev?.streak ?? 0,
        preMatchStance: stance
      };
      commit(M);
      notify(
        stance === "hype"
          ? `Calentaste la previa contra ${opponent} (+1.2% empuje · apuesta alta en moral y directiva).`
          : `Postura de respeto táctico fijada ante ${opponent} (bajo riesgo mediático).`,
        "info"
      );
    },

    launchScoutMission: (region) => {
      const cur = get().career;
      if (!cur) return;
      const M = cloneCareer(cur);
      const club = M.clubs[M.userTeam];
      const cfg = SCOUT_REGIONS.find((r) => r.id === region);
      if (!cfg) return;
      if ((M.scoutMissions || []).length >= 2) {
        notify("Ya tienes 2 misiones de ojeo activas en paralelo.", "warn");
        return;
      }
      if (club.budget < cfg.cost) {
        notify(`Necesitas ${fmtMoney(cfg.cost)} para enviar ojeadores a ${cfg.label}.`, "error");
        return;
      }
      club.budget -= cfg.cost;
      const mission = createScoutMission(region);
      M.scoutMissions = [...(M.scoutMissions || []), mission];
      M.financeLog.unshift({
        s: M.season,
        w: M.week,
        concept: `Red de Ojeo: ${cfg.label} (${cfg.weeks} sem)`,
        amount: -cfg.cost
      });
      addInbox(
        M,
        "OJEO",
        `Ojeadores enviados a ${cfg.label}`,
        `Inversión de ${fmtMoney(cfg.cost)}. Recibirás el reporte completo en ${cfg.weeks} semana(s).`
      );
      commit(M);
      notify(`Misión lanzada en ${cfg.label} (${cfg.weeks} sem).`, "success");
    },

    deepScoutProspect: (prospectId) => {
      const cur = get().career;
      if (!cur) return;
      const M = cloneCareer(cur);
      const club = M.clubs[M.userTeam];
      const target = (M.scoutedPool || []).find((sp) => sp.id === prospectId);
      if (!target || target.scoutedLevel >= 2) return;
      const cost = ADAPTATION_CONFIG.scoutingCosts.scoutDeep;
      if (club.budget < cost) {
        notify(`Necesitas ${fmtMoney(cost)} para realizar un informe profundo.`, "error");
        return;
      }
      club.budget -= cost;
      target.scoutedLevel = 2;
      const acadLvl = clamp(club.facilities?.academyLab ?? 1, 1, 5);
      const refined = refineUncertainPotRange(target.player.pot, calcPlayerOvr(target.player), acadLvl);
      target.potMin = refined.potEstMin;
      target.potMax = refined.potEstMax;
      target.player.potEstMin = refined.potEstMin;
      target.player.potEstMax = refined.potEstMax;
      target.player.potScoutTag = refined.potScoutTag;
      target.player.potIndivScouted = true;
      ensurePlayerAdaptationSpeed(target.player, M.saveId);
      target.player.adaptationRevealed = true;
      const adaptDisp = formatAdaptationSpeedDisplay(target.player, "scouted_t2");
      target.player.hireCost = Math.round(((target.player.hireCost || calcAcademyPriceByPot(target.player.pot)) * 0.85) / 1000) * 1000;
      M.financeLog.unshift({
        s: M.season,
        w: M.week,
        concept: `Informe profundo: ${target.player.n}`,
        amount: -cost
      });
      commit(M);
      notify(
        `Informe completo: ${target.player.n} proyecta ${refined.potEstMin}–${refined.potEstMax}? · ${adaptDisp.label} (${adaptDisp.estWeeksText}) y 15% dto.`,
        "success"
      );
    },

    signScoutedProspect: (prospectId) => {
      const cur = get().career;
      if (!cur) return;
      const M = cloneCareer(cur);
      const club = M.clubs[M.userTeam];
      const idx = (M.scoutedPool || []).findIndex((sp) => sp.id === prospectId);
      if (idx < 0) return;
      const sp = M.scoutedPool[idx];
      const kid = sp.player;
      const cost = kid.hireCost || calcAcademyPriceByPot(Math.round((sp.potMin + sp.potMax) / 2));
      if (club.budget < cost) {
        notify(`Necesitas ${fmtMoney(cost)} para fichar a ${kid.n}.`, "error");
        return;
      }
      club.budget -= cost;
      M.scoutedPool.splice(idx, 1);
      const activeCount = club.players.filter((p) => !p.sub && !(p.injuredWeeks > 0)).length;
      kid.sub = activeCount >= 5 ? 1 : 0;
      kid.morale = 86;
      kid.potRevealed = false;
      kid.potEstMin = sp.potMin;
      kid.potEstMax = sp.potMax;
      kid.potRevealMapsTarget = 5 + Math.floor(Math.random() * 4);
      kid.potSignedSeason = M.season;
      kid.potSignedWeek = M.week;
      initializePlayerAdaptationForClub(kid, M.userTeam, "scouted_t2", M.saveId);
      club.players.push(kid);
      const potTxt = formatPlayerPotDisplay(kid, calcPlayerOvr(kid));
      M.transferLog.unshift({
        s: M.season,
        w: M.week,
        type: "ACADEMIA",
        player: kid.n,
        from: `Ojeo ${sp.region}`,
        to: M.userTeam,
        fee: cost
      });
      M.financeLog.unshift({
        s: M.season,
        w: M.week,
        concept: `Fichaje Ojeo (${sp.region}): ${kid.n}`,
        amount: -cost
      });
      addInbox(
        M,
        "OJEO",
        `Prospecto fichado: ${kid.n}`,
        `${kid.n} (${kid.r}, OVR ${calcPlayerOvr(kid)} / POT ${potTxt} · ${sp.trait}) se suma a ${M.userTeam} con ${kid.adaptationPct}% de adaptación inicial.`
      );
      commit(M);
      notify(`${kid.n} fichado desde la Red de Ojeo.`, "success");
    },

    pickRookieDraftProspect: (prospectId) => {
      const cur = get().career;
      if (!cur?.rookieDraft || cur.rookieDraft.completed) return;
      const M = cloneCareer(cur);
      const draft = M.rookieDraft!;
      const target = draft.prospects.find((p) => p.id === prospectId && !p.draftedBy);
      if (!target) return;

      const club = M.clubs[M.userTeam];
      const kid = target.player;
      target.draftedBy = M.userTeam;
      target.pickNumber = draft.userPickNumber;
      draft.userDraftedPlayer = kid.n;
      draft.completed = true;

      // Remaining AI clubs pick remaining top talent
      const aiClubs = Object.keys(M.clubs).filter((c) => c !== M.userTeam);
      let nextPick = draft.userPickNumber + 1;
      for (const pr of draft.prospects) {
        if (!pr.draftedBy && nextPick <= 12) {
          pr.draftedBy = aiClubs[(nextPick - 1) % aiClubs.length] || "Club VCT";
          pr.pickNumber = nextPick++;
        }
      }

      const activeCount = club.players.filter((p) => !p.sub && !(p.injuredWeeks > 0)).length;
      kid.sub = activeCount >= 5 ? 1 : 0;
      kid.morale = 90;
      kid.salary = 1200;
      kid.contractYears = 3;
      kid.potRevealed = false;
      kid.potEstMin = target.potMin;
      kid.potEstMax = target.potMax;
      kid.potRevealMapsTarget = 5 + Math.floor(Math.random() * 4);
      kid.potSignedSeason = M.season;
      kid.potSignedWeek = M.week;
      initializePlayerAdaptationForClub(kid, M.userTeam, "rookie_draft", M.saveId);
      club.players.push(kid);
      const potTxt = formatPlayerPotDisplay(kid, calcPlayerOvr(kid));

      M.transferLog.unshift({
        s: M.season,
        w: M.week,
        type: "DRAFT",
        player: kid.n,
        from: `Rookie Draft #${draft.userPickNumber}`,
        to: M.userTeam,
        fee: 0
      });
      addInbox(
        M,
        "DRAFT",
        `Pick #${draft.userPickNumber}: ${kid.n} elegido en el Rookie Draft`,
        `${kid.n} (${kid.r}, ${kid.age} años, OVR ${calcPlayerOvr(kid)} / POT ${potTxt} · ${target.trait}) firma contrato Rookie Scale de $1,200/sem por 3 temporadas (adaptación inicial ${kid.adaptationPct}%).`
      );
      pushNewsDraft(M, {
        cat: "OFICIAL",
        source: "VCT ROOKIE DRAFT",
        headline: `${M.userTeam} elige a ${kid.n} con el Pick #${draft.userPickNumber} del Rookie Draft`,
        body: `La joven promesa (${kid.r}, ${kid.age} años) llega con contrato de escala novato ($1,200/sem) para reforzar el proyecto sin presionar el tope salarial.`,
        quote: `"Soñaba con competir en el circuito VCT con ${M.userTeam}." — ${kid.n}`,
        teams: [M.userTeam],
        hot: false
      });
      commit(M);
      notify(`¡Draft completado! ${kid.n} se une con contrato Rookie ($1,200/sem).`, "success");
    },

    interviewDraftProspect: (prospectId) => {
      const cur = get().career;
      if (!cur?.rookieDraft || cur.rookieDraft.completed) return;
      const M = cloneCareer(cur);
      const club = M.clubs[M.userTeam];
      const target = M.rookieDraft!.prospects.find((p) => p.id === prospectId && !p.draftedBy);
      if (!target || target.player.adaptationRevealed) return;
      const cost = ADAPTATION_CONFIG.scoutingCosts.draftCombine;
      if (club.budget < cost) {
        notify(`Necesitas ${fmtMoney(cost)} para realizar la Entrevista Combine.`, "error");
        return;
      }
      club.budget -= cost;
      ensurePlayerAdaptationSpeed(target.player, M.saveId);
      target.player.adaptationRevealed = true;
      const disp = formatAdaptationSpeedDisplay(target.player, "rookie_draft");
      M.financeLog.unshift({
        s: M.season,
        w: M.week,
        concept: `Entrevista Combine: ${target.player.n}`,
        amount: -cost
      });
      commit(M);
      notify(
        `Combine (${target.player.n}): ${disp.label} (${disp.estWeeksText}).`,
        "success"
      );
    },

    skipRookieDraft: () => {
      const cur = get().career;
      if (!cur?.rookieDraft || cur.rookieDraft.completed) return;
      const M = cloneCareer(cur);
      M.rookieDraft!.completed = true;
      commit(M);
      notify("Has pasado tu turno en el Rookie Draft de esta temporada.", "info");
    },

    inductHallOfFame: (entry) => {
      const cur = get().career;
      if (!cur) return;
      const M = cloneCareer(cur);
      M.hallOfFame = M.hallOfFame || [];
      if (M.hallOfFame.some((h) => h.name.toLowerCase() === entry.name.toLowerCase())) {
        notify(`${entry.name} ya forma parte del Salón de la Fama.`, "info");
        return;
      }
      M.hallOfFame.unshift(entry);
      adjustBoard(M, 3);
      addInbox(
        M,
        "LEGADO",
        `SALÓN DE LA FAMA: ${entry.name} inmortalizado`,
        `${entry.name} (${entry.role}) ingresa al Salón de la Fama oficial de ${entry.club}.`
      );
      const unlocked = evaluateAndUnlockAchievements(M);
      commit(M);
      if (unlocked.length) {
        notify(`${entry.name} inmortalizado · Logro: ${unlocked[0].title}!`, "success");
      } else {
        notify(`${entry.name} ingresó al Salón de la Fama del club.`, "success");
      }
    },

    launchMatchChallenge: (challengeId) => {
      const ch = VCT_CHALLENGES_CATALOG.find((c) => c.id === challengeId && c.kind === "match");
      if (!ch || !ch.matchConfig) return;
      const db = useDbStore.getState();
      const cur = get().career;

      let userName = cur?.userTeam || Object.keys(db.teams)[0];
      let userPlayers = cur
        ? cur.clubs[userName].players
            .filter((p) => !p.sub && !(p.injuredWeeks > 0))
            .slice(0, 5)
            .map((p) => ({ ...p }))
        : db.teams[userName].slice(0, 5).map((p) => ({ ...p }));
      if (userPlayers.length < 5 && db.teams[userName]) {
        userPlayers = db.teams[userName].slice(0, 5).map((p) => ({ ...p }));
      }
      const userCoach = cur
        ? { ...cur.clubs[userName].coach }
        : db.coaches[userName]
          ? { ...db.coaches[userName] }
          : { n: "Head Coach", macro: 86, micro: 85, adapt: 87, dev: 84, disc: 84 };

      // Pick strongest rival team from DB for epic challenge tension
      const allTeams = Object.keys(db.teams).filter((t) => t !== userName);
      const rankedOpp = allTeams.sort((a, b) => {
        const oa = db.teams[a].reduce((s, p) => s + p.aim + p.clutch + p.util, 0);
        const ob = db.teams[b].reduce((s, p) => s + p.aim + p.clutch + p.util, 0);
        return ob - oa;
      });
      const oppName = rankedOpp[Math.floor(Math.random() * Math.min(4, rankedOpp.length))] || allTeams[0];
      const oppPlayers = db.teams[oppName].slice(0, 5).map((p) => ({ ...p }));
      const oppCoach = db.coaches[oppName]
        ? { ...db.coaches[oppName] }
        : { n: "Rival Coach", macro: 88, micro: 86, adapt: 88, dev: 85, disc: 85 };
      const pool = cur?.activeMapPool?.length === 7 ? [...cur.activeMapPool] : [...DEFAULT_ACTIVE_MAPS];

      const series = buildMatchChallengeSeries(
        ch,
        userName,
        userPlayers,
        userCoach,
        oppName,
        oppPlayers,
        oppCoach,
        pool
      );

      const challengeMeta = buildChallengeMatchMeta({
        challengeTitle: ch.title,
        challengeGoal: ch.goldGoal,
        fmt: ch.matchConfig.fmt,
        userTeam: userName
      });

      openPayloadInViewer(
        {
          teamA: userName,
          teamB: oppName,
          series,
          label: `${challengeMeta.tournamentName} · ${challengeMeta.phaseName} · ${challengeMeta.formatLabel}`,
          meta: challengeMeta,
          interactiveLive: true,
          userTeamIdx: 0,
          challengeId: ch.id
        },
        true
      );
    },

    launchCareerChallenge: (challengeId) => {
      const ch = VCT_CHALLENGES_CATALOG.find((c) => c.id === challengeId && c.kind === "season");
      if (!ch) return;
      const cur = get().career;
      const db = useDbStore.getState();
      const targetTeam = cur?.userTeam || Object.keys(db.teams)[0];

      const startChallengeRun = () => {
        get().startCareer(targetTeam);
        const latest = get().career;
        if (!latest) return;
        const M = cloneCareer(latest);
        const club = M.clubs[M.userTeam];
        if (ch.careerConfig?.budgetOverride !== undefined) {
          club.budget = ch.careerConfig.budgetOverride;
          M.startBudget = club.budget;
        }
        if (ch.careerConfig?.boardConfOverride !== undefined) {
          M.boardConfidence = ch.careerConfig.boardConfOverride;
          M.graceWeeks = 0;
          M.boardHistory = [{ s: M.season, w: 1, val: M.boardConfidence }];
        }
        M.activeChallenge = {
          id: ch.id,
          title: ch.title,
          kind: ch.kind,
          goalSummary: ch.goldGoal,
          startedSeason: M.season,
          startedWeek: M.week
        };
        addInbox(
          M,
          "DESAFÍO",
          `MODO DESAFÍO ACTIVO: ${ch.title}`,
          `${ch.summary} Meta Oro: ${ch.goldGoal}.`
        );
        commit(M, { activeTab: "hub" });
        notify(`Desafío de carrera iniciado: ${ch.title}`, "success");
      };

      if (cur) {
        useUiStore.getState().openConfirm({
          title: `Iniciar Desafío: ${ch.title}`,
          message: `Esto iniciará una nueva carrera con ${targetTeam} bajo las reglas especiales de "${ch.title}" (reemplazará tu carrera actual en progreso). ¿Continuar?`,
          confirmLabel: "Iniciar Desafío",
          onConfirm: startChallengeRun
        });
      } else {
        startChallengeRun();
      }
    },

    openLastBoxscore: (autoPlay) => {
      const ref = get().lastSeriesRef;
      if (!ref) return;
      openPayloadInViewer(ref, autoPlay);
    },

    closeViewer: () => {
      clearMgrLiveInterval();
      liveWeekCtx = null;
      set({ viewerOpen: false, viewerAutoPlaying: false, viewerTimeoutPrompt: null });
    },

    stopViewerLive: () => {
      clearMgrLiveInterval();
      if (get().viewerAutoPlaying) set({ viewerAutoPlaying: false });
    },

    stepViewerRound: () => {
      const st = get();
      if (st.viewerTimeoutPrompt) return;
      get().stopViewerLive();
      if (!st.viewerPayload) return;
      if (st.viewerLiveFinished) {
        set({
          viewerLiveFinished: false,
          viewerLiveMapIdx: 0,
          viewerLiveShown: 0,
          viewerRevealedMaps: 1,
          viewerActiveTab: 0
        });
      }
      advanceViewerRound();
    },

    toggleViewerAutoPlay: () => {
      const st = get();
      if (st.viewerTimeoutPrompt) return;
      if (mgrLiveTimer !== null) {
        get().stopViewerLive();
        return;
      }
      if (!st.viewerPayload) return;
      if (st.viewerLiveFinished) {
        set({
          viewerLiveFinished: false,
          viewerLiveMapIdx: 0,
          viewerLiveShown: 0,
          viewerRevealedMaps: 1,
          viewerActiveTab: 0,
          viewerAutoPlaying: true
        });
      } else {
        set({ viewerActiveTab: st.viewerLiveMapIdx, viewerAutoPlaying: true });
      }

      if (!advanceViewerRound()) return;
      mgrLiveTimer = window.setInterval(() => {
        if (!advanceViewerRound()) get().stopViewerLive();
      }, 340);
    },

    selectViewerTab: (tab) => {
      get().stopViewerLive();
      const st = get();
      const series = st.viewerPayload?.series;
      if (!series) return;
      if (tab === "SERIES") {
        if (!st.viewerLiveFinished) return;
        set({ viewerActiveTab: "SERIES" });
        return;
      }
      if (tab < 0 || tab >= series.maps.length) return;
      if (!st.viewerLiveFinished && tab > st.viewerLiveMapIdx) return;
      set({ viewerActiveTab: tab });
    },

    chooseLiveTimeoutDirective: (directive) => {
      const st = get();
      const prompt = st.viewerTimeoutPrompt;
      const payload = st.viewerPayload;
      if (!prompt || !payload) return;

      const series = payload.series;
      const mapIdx = prompt.mapIdx;
      const activeM = series.maps[mapIdx];
      if (!activeM) {
        set({ viewerTimeoutPrompt: null });
        return;
      }

      const resimMap = resimulateMapFromCheckpoint(
        activeM,
        st.viewerLiveShown,
        prompt.teamIdx,
        directive
      );

      // Recalculate series progression in case the tactical directive flipped the map winner!
      const needed = Math.ceil(series.format / 2);
      const nextMaps = series.maps.slice(0, mapIdx);
      nextMaps.push(resimMap);

      const newScore: [number, number] = [0, 0];
      for (const mp of nextMaps) {
        if (mp.sc[0] > mp.sc[1]) newScore[0]++;
        else newScore[1]++;
      }

      let cursor = mapIdx + 1;
      while (
        newScore[0] < needed &&
        newScore[1] < needed &&
        cursor < series.vetoData.scheduledMaps.length
      ) {
        const existingFuture = series.maps[cursor];
        let futMap = existingFuture;
        if (!futMap) {
          const tA: TeamInput = {
            name: activeM.teams[0].name,
            players: activeM.teams[0].units.map((u) => u.p),
            coach: activeM.teams[0].coach
          };
          const tB: TeamInput = {
            name: activeM.teams[1].name,
            players: activeM.teams[1].units.map((u) => u.p),
            coach: activeM.teams[1].coach
          };
          const liveCareer = get().career;
          const liveMetaPatch = liveCareer
            ? resolveCareerMetaPatch(liveCareer.season, liveCareer.activeMetaPatch)
            : null;
          futMap = simMatch(tA, tB, series.vetoData.scheduledMaps[cursor], {
            metaPatch: liveMetaPatch
          });
        }
        nextMaps.push(futMap);
        if (futMap.sc[0] > futMap.sc[1]) newScore[0]++;
        else newScore[1]++;
        cursor++;
      }

      const updatedSeries: SeriesResult = {
        ...series,
        maps: nextMaps,
        seriesScore: newScore
      };
      const updatedPayload: ManagerViewerPayload = {
        ...payload,
        series: updatedSeries
      };

      const nextUsedMap = {
        ...st.viewerUsedTimeoutsByMap,
        [mapIdx]: (st.viewerUsedTimeoutsByMap[mapIdx] || 0) + 1
      };

      // Sync career state authoritatively if this is a career match
      const curCareer = st.career;
      if (curCareer && !payload.challengeId) {
        recordShownDirectives([directive.id]);
        if (liveWeekCtx && payload.matchId && liveWeekCtx.userMatchId === payload.matchId) {
          liveWeekCtx.callsAppliedThisMatch += 1;
          const rebuiltM = cloneCareer(liveWeekCtx.baseCareer);
          const otherSeriesMap = new Map<string, SeriesResult>(liveWeekCtx.otherSeriesEntries);
          const resyncedPayload = finalizeWeekWithUserSeries(
            rebuiltM,
            payload.matchId,
            updatedSeries,
            otherSeriesMap,
            {
              watchLive: Boolean(payload.interactiveLive),
              isResync: true,
              extraCoachingCalls: liveWeekCtx.callsAppliedThisMatch
            }
          );
          const finalPayload: ManagerViewerPayload = {
            ...updatedPayload,
            liveRecordAlerts: resyncedPayload?.liveRecordAlerts ?? updatedPayload.liveRecordAlerts,
            preMatchRecordThresholds:
              resyncedPayload?.preMatchRecordThresholds ?? updatedPayload.preMatchRecordThresholds
          };
          commit(rebuiltM, {
            lastSeriesRef: finalPayload,
            viewerPayload: finalPayload,
            viewerTimeoutPrompt: null,
            viewerUsedTimeoutsByMap: nextUsedMap,
            viewerChallengeUsedTimeout: true
          });
        } else {
          // Fallback si no hay snapshot en memoria (p. ej. tras recarga manual)
          const M = cloneCareer(curCareer);
          M.liveCoachingCalls = (M.liveCoachingCalls || 0) + 1;
          const mapsLine = updatedSeries.maps
            .map((mp) => `${mp.mapName.slice(0, 3).toUpperCase()} ${mp.sc[0]}-${mp.sc[1]}`)
            .join(" · ");
          if (M.lastPlayedMatch) {
            M.lastPlayedMatch = {
              ...M.lastPlayedMatch,
              scoreA: newScore[0],
              scoreB: newScore[1],
              mapsLine
            };
          }
          if (payload.matchId) {
            const allLists = [
              M.schedule.stage1.matches,
              M.schedule.stage1.playoffs,
              M.schedule.stage1.masters,
              M.schedule.stage2.matches,
              M.schedule.stage2.playoffs,
              M.schedule.stage2.masters,
              M.schedule.champions,
              ...(M.schedule.challengers
                ? [
                    M.schedule.challengers.split1.matches,
                    M.schedule.challengers.split1.playoffs,
                    M.schedule.challengers.split2.matches,
                    M.schedule.challengers.split2.playoffs,
                    M.schedule.challengers.ascension
                  ]
                : [])
            ];
            for (const list of allLists) {
              const found = list.find((m) => m.id === payload.matchId);
              if (found) {
                found.scoreA = newScore[0];
                found.scoreB = newScore[1];
                found.winner = newScore[0] > newScore[1] ? found.teamA : found.teamB;
                found.mapsLine = mapsLine;
                if (found.nextId) {
                  const nextM = list.find((x) => x.id === found.nextId);
                  if (nextM) {
                    if (found.nextSlot === 0) nextM.teamA = found.winner;
                    else nextM.teamB = found.winner;
                  }
                }
                break;
              }
            }
          }
          evaluateAndUnlockAchievements(M);
          commit(M, {
            lastSeriesRef: updatedPayload,
            viewerPayload: updatedPayload,
            viewerTimeoutPrompt: null,
            viewerUsedTimeoutsByMap: nextUsedMap,
            viewerChallengeUsedTimeout: true
          });
        }
      } else {
        set({
          viewerPayload: updatedPayload,
          viewerTimeoutPrompt: null,
          viewerUsedTimeoutsByMap: nextUsedMap,
          viewerChallengeUsedTimeout: true
        });
      }

      notify(`Ajuste aplicado: ${directive.title} (${directive.durationRounds} rondas).`, "success");
      get().toggleViewerAutoPlay();
    },

    autoDecideLiveTimeout: () => {
      const prompt = get().viewerTimeoutPrompt;
      if (!prompt || !prompt.options.length) return;
      // Head Coach picks their Mastermind signature play if available, else the top-weighted situational call
      const best =
        prompt.options.find((o) => o.tierRequired === "mastermind") || prompt.options[0];
      get().chooseLiveTimeoutDirective(best);
    }
  };
});

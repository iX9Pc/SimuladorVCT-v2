import { create } from "zustand";
import {
  AGENTS,
  ALL_MAPS,
  DEFAULT_ACTIVE_MAPS,
  PRE_2027_INTL_TITLES,
  ROLE_DEFAULT_AGENTS,
  STORAGE_KEYS,
  buildRecordNewsDrafts,
  checkRecordAnniversaries,
  computeLegendRecordBonuses,
  createInitialVctRecordBook,
  evaluateClubIntlTitlesRecord,
  evaluateClubSeriesOutcome,
  evaluateSeriesForRecords,
  formatTournamentVenueBanner,
  getSeasonVenues,
  getWorldThresholdsSnapshot,
  resetRecordBookSeasonBests,
  resimulateMapFromCheckpoint,
  resolveCareerMetaPatch,
  rollNextSeasonMetaPatch,
  rotateActiveMapPool,
  runCoachVeto,
  sanitizeVctRecordBook,
  simMatch
} from "../core/index.ts";
import type {
  Coach,
  LiveRecordBreakAlert,
  MapName,
  MatchResult,
  Player,
  RecordId,
  Region,
  RoleName,
  SeriesResult,
  TeamInput,
  TeamMeta,
  VctRecordBook
} from "../core/index.ts";
import { applyTeamColorsForPair, computeSeriesStats } from "../features/broadcast/stats.ts";
import {
  LEGEND_ACHIEVEMENTS_CATALOG,
  LEGEND_COUNTRIES,
  LEGEND_DILEMMAS,
  LEGEND_INJURIES_CATALOG,
  LEGEND_TRAININGS,
  MATCH_FOCUS_MODES,
  OPEN_CIRCUIT_CLUBS,
  PARTNER_MIN_SALARY,
  PERSONAL_INVESTMENTS,
  REGION_OPEN_PAYOUTS,
  SCOUTING_ORIGINS,
  SUBREGIONS
} from "../features/legend/constants.ts";
import {
  assignPartnerClubTeammatesForTransfer,
  buildLegendMatchMeta,
  buildOpponentFixture,
  buildUserTeamInputForEngine,
  calcClubAvgOvr,
  calcLegendOvr,
  calcStatUpgradeCost,
  checkResidencyCompliance,
  clamp,
  computeInitialLegendStats,
  createInitialPhaseLog,
  evaluateLegendAchievements,
  fmtMoney,
  generateLegendOffers,
  generateLivePlayerDecision,
  generateOpenSquadTeammates,
  getPhaseMeta,
  resolveLivePlayerDecision
} from "../features/legend/legendHelpers.ts";
import { createRealProLegendCareer } from "../features/legend/realProCareer.ts";
import {
  buildLegendSeasonRecap,
  generateMvpInterview,
  resolveMvpInterviewChoice
} from "../features/legend/legendEvents.ts";
import {
  buildUserMatchEditorialNews,
  generateGlobalLegendNewsBatch,
  normalizeLegendNewsItem,
  prependLegendNews
} from "../features/legend/legendNewsEngine.ts";
import {
  createInitialStreamingState,
  ensureStreamingState,
  executeStreamActivity,
  getStreamAvailability
} from "../features/legend/legendStreamer.ts";
import {
  applyFreeAgentMarketDiscount,
  calcSeasonContractRT,
  ensureFallbackOffer,
  getContractEndSeason,
  resolveContractOutcome
} from "../features/legend/legendContracts.ts";
import {
  BALANCE_CONFIG,
  fnv1aHash,
  makeStablePlayerId
} from "../core/balanceConfig.ts";
import {
  applyInstaValLike,
  applyInstaValReply,
  buildUserAuthorRef,
  createManualInstaValPost,
  generateAmbientProPost,
  getInstaValWeekKey,
  pushInstaValPost,
  seedInitialInstaValFeed
} from "../features/legend/legendInstaVal.ts";
import {
  CURRENT_LEGEND_SAVE_VERSION,
  hydrateLegendCareer as migrateLegendSave
} from "../features/legend/legendMigrations.ts";
import {
  computeInitialPotRange,
  getLegendStatCap,
  refineLegendPotRange
} from "../features/legend/legendPot.ts";
import {
  appendSocialEvent,
  applyActorSocialDelta,
  applyBudgetedMoraleHype,
  applySocialDecay,
  createEmptySocialBudget,
  createEmptySocialGraph,
  evaluatePlayoffTalk,
  getAverageTeammateBond,
  isPlayoffTalkEligible,
  pickProForDayOff,
  recordMatchH2HInSocialGraph,
  syncSocialBudget,
  syncSocialGraphRoster
} from "../features/legend/legendSocialGraph.ts";
import type {
  InstaValManualPostCategory,
  InstaValReplyTone,
  LegendCareerState,
  LegendCircuitLeaderboardRow,
  LegendClubState,
  LegendContractOffer,
  LegendDayOffPlanId,
  LegendDecisionOutcome,
  LegendDecisionPrompt,
  LegendInjuryState,
  LegendInvestmentKey,
  LegendMatchFixture,
  LegendMatchFocusId,
  LegendNewsItem,
  LegendPhaseId,
  LegendPlayoffTalkApproach,
  LegendRecessActivityId,
  LegendSavePayload,
  LegendStatKey,
  LegendStreamActivityId,
  LegendTabId,
  LegendTrainingId,
  LegendViewerPayload,
  ScoutingOriginId
} from "../features/legend/types.ts";
import { VCTSound } from "../lib/sound.ts";
import { useAudioStore } from "./useAudioStore.ts";
import { useDbStore } from "./useDbStore.ts";
import { useUiStore } from "./useUiStore.ts";

let legendLiveTimer: number | null = null;

function clearLegendLiveTimer(): void {
  if (legendLiveTimer !== null) {
    window.clearInterval(legendLiveTimer);
    legendLiveTimer = null;
  }
}

function nowTimeStr(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function cloneLegendCareer(c: LegendCareerState): LegendCareerState {
  return JSON.parse(JSON.stringify(c)) as LegendCareerState;
}

function persistLegendCareer(career: LegendCareerState | null): void {
  try {
    if (career) {
      career.lastSavedAt = nowTimeStr();
      localStorage.setItem(STORAGE_KEYS.LEGEND_CAREER, JSON.stringify(career));
    } else {
      localStorage.removeItem(STORAGE_KEYS.LEGEND_CAREER);
    }
  } catch {
    // noop
  }
}

function hydrateLegendCareer(raw: LegendCareerState): LegendCareerState {
  if (!Array.isArray(raw.activeMapPool) || raw.activeMapPool.length !== 7) {
    raw.activeMapPool = [...DEFAULT_ACTIVE_MAPS];
  }
  raw.news = Array.isArray(raw.news)
    ? raw.news.map((n) => normalizeLegendNewsItem(n, raw.club.name, raw.season))
    : [];
  const inv = raw.player.investments || ({} as Partial<LegendCareerState["player"]["investments"]>);
  raw.player.investments = {
    setup: inv.setup || 0,
    privateCoach: inv.privateCoach || 0,
    psychologist: inv.psychologist || 0,
    physiotherapist: inv.physiotherapist || 0,
    mediaAdvisor: inv.mediaAdvisor || 0,
    brandAgent: inv.brandAgent || 0,
    residence: inv.residence || 0,
    lifestyle: inv.lifestyle || 0,
    ownAcademy: inv.ownAcademy || 0,
    openClubStake: inv.openClubStake || 0,
    peripheralBrand: inv.peripheralBrand || 0
  };
  raw.streaming = ensureStreamingState(raw);
  if (raw.injury === undefined) raw.injury = null;
  if (raw.pendingMvpInterview === undefined) raw.pendingMvpInterview = null;
  if (raw.pendingSeasonRecap === undefined) raw.pendingSeasonRecap = null;
  if (!Array.isArray(raw.seasonRecaps)) raw.seasonRecaps = [];
  if (typeof raw.mvpInterviewsCompleted !== "number") raw.mvpInterviewsCompleted = 0;
  if (!Array.isArray(raw.recordMilestones)) raw.recordMilestones = [];
  const intlCounts: Record<string, number> = {};
  if (Array.isArray(raw.trophies)) {
    for (const tr of raw.trophies) {
      if ((tr.tier === "MASTERS" || tr.tier === "CHAMPIONS") && tr.club) {
        intlCounts[tr.club] = (intlCounts[tr.club] || 0) + 1;
      }
    }
  }
  raw.recordBook = sanitizeVctRecordBook(raw.recordBook, raw.season || 2027, {
    existingIntlTitlesByClub: intlCounts,
    legacyCareerHistoryCount: Array.isArray(raw.seasonHistory) ? raw.seasonHistory.length : 0
  });
  return migrateLegendSave(raw);
}

const OFFICIAL_VCT_LEGEND_PHASES = new Set<string>([
  "KICKOFF",
  "MASTERS_1",
  "PLAYINS_C1",
  "CUP_1",
  "MASTERS_2",
  "PLAYINS_C2",
  "CUP_2",
  "CHAMPIONS"
]);

function isLegendFixtureOfficialVct(fixture: LegendMatchFixture): boolean {
  return OFFICIAL_VCT_LEGEND_PHASES.has(fixture.phase);
}

function ensureLegendRecordBook(C: LegendCareerState): VctRecordBook {
  if (!C.recordBook || !C.recordBook.worldRecords) {
    C.recordBook = sanitizeVctRecordBook(C.recordBook, C.season || 2027);
  }
  return C.recordBook;
}

function buildLegendActivePlayerMap(
  teamsDb: Record<string, Player[]>
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const [club, roster] of Object.entries(teamsDb || {})) {
    for (const pl of roster || []) {
      map[pl.n.trim().toLowerCase()] = club;
    }
  }
  return map;
}

function previewLegendLiveRecordAlerts(
  C: LegendCareerState,
  fixture: LegendMatchFixture,
  series: SeriesResult,
  teamsDb: Record<string, Player[]>
): { liveRecordAlerts: LiveRecordBreakAlert[]; preMatchRecordThresholds: Record<RecordId, number> } {
  const cloneBook = structuredClone(ensureLegendRecordBook(C));
  const preMatchRecordThresholds = getWorldThresholdsSnapshot(cloneBook);
  const res = evaluateSeriesForRecords(cloneBook, series, {
    matchId: `L_${C.season}_${fixture.id}_preview`,
    tournament: fixture.stageLabel,
    season: C.season,
    week: C.stepInSeason + 1,
    regionA: C.club.territory,
    regionB: fixture.opponentTerritory,
    userClub: C.club.name,
    userPlayerName: C.player.username,
    isOfficialVct: isLegendFixtureOfficialVct(fixture),
    activePlayerClubMap: buildLegendActivePlayerMap(teamsDb)
  });
  return { liveRecordAlerts: res.liveAlerts, preMatchRecordThresholds };
}

function maybeTriggerFatigueInjury(C: LegendCareerState, cause: string): LegendInjuryState | null {
  if (C.player.fatigue < 100) return null;
  if (C.injury && C.injury.weeksRemaining > 0) return null;

  const bp = LEGEND_INJURIES_CATALOG[Math.floor(Math.random() * LEGEND_INJURIES_CATALOG.length)];
  const physioLvl = C.player.investments.physiotherapist || 0;
  const rawWeeks = bp.minWeeks + Math.floor(Math.random() * (bp.maxWeeks - bp.minWeeks + 1));
  const weeks = Math.max(1, rawWeeks - (physioLvl >= 2 ? 1 : 0));

  const injury: LegendInjuryState = {
    id: `INJ-${bp.id}-${Date.now().toString(36)}`,
    name: bp.name,
    severity: bp.severity,
    weeksRemaining: weeks,
    totalWeeks: weeks,
    blocksRankedStream: bp.blocksRankedStream,
    cause,
    desc: bp.desc
  };

  C.injury = injury;
  C.player.morale = clamp(C.player.morale - 8, 15, 100);
  C.player.fatigue = 92; // Drops slightly below 100 while medical leave takes effect

  pushNews(
    C,
    "DRAMA",
    `PARTE MÉDICO: ${C.player.username} sufre ${injury.name} y estará ${weeks} semana(s) de baja`,
    `La fatiga llegó al 100% (${cause}). El cuerpo médico de ${C.club.name} ordena ${weeks} semana(s) de rehabilitación competitiva. Durante la baja, ${C.player.username} mantendrá su canal activo en Modo Streamer.`,
    {
      cat: "DRAMA",
      source: "PARTE MÉDICO VCT",
      quote: `"La salud física es prioridad. Aprovecharé estas semanas en stream con la comunidad mientras vuelvo al 100%." — ${C.player.username}`,
      teams: [C.club.name],
      hot: true
    }
  );

  return injury;
}

function loadInitialLegendCareer(): LegendCareerState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LEGEND_CAREER);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LegendCareerState;
    if (!parsed?.player?.username || !parsed?.club?.name) return null;
    return hydrateLegendCareer(parsed);
  } catch {
    return null;
  }
}

function pushNews(
  C: LegendCareerState,
  tag: NonNullable<LegendNewsItem["tag"]>,
  headline: string,
  body: string,
  extra?: {
    cat?: LegendNewsItem["cat"];
    source?: string;
    quote?: string;
    teams?: string[];
    hot?: boolean;
  }
): void {
  const phaseMeta = getPhaseMeta(C.phase, C.season, C.club.territory);
  const defaultCat: LegendNewsItem["cat"] =
    extra?.cat ??
    (tag === "DRAMA" || tag === "PLAY-INS"
      ? "DRAMA"
      : tag === "SCOUTING"
        ? "RUMOR"
        : "OFICIAL");
  const defaultSource =
    extra?.source ??
    (tag === "TROFEO"
      ? "VLR.GG CRÓNICA"
      : tag === "FICHAJE"
        ? "MERCADO VCT"
        : tag === "SCOUTING"
          ? "VLR.GG INSIDER"
          : tag === "PLAY-INS"
            ? "MESA DE CASTERS"
            : tag === "RANKED"
              ? "COBERTURA OPEN QUALIFIER"
              : tag === "DRAMA"
                ? "SPIKE.GG ANÁLISIS"
                : "VCT OFICIAL");

  const defaultQuote =
    extra?.quote ??
    (tag === "TROFEO"
      ? `"Noche histórica para ${C.club.name} y un salto definitivo en la carrera de ${C.player.username}." — Caster Desk`
      : tag === "PLAY-INS"
        ? `"En el formato VCT ${C.season} nadie tiene el sitio regalado; cada Play-In se juega al límite." — Mesa de Análisis`
        : tag === "FICHAJE"
          ? `"Un movimiento que sacude el mercado y eleva las expectativas para el próximo split." — VLR.GG Insider`
          : undefined);

  const item: LegendNewsItem = {
    id: `LN-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    season: C.season,
    phaseLabel: phaseMeta.short,
    cat: defaultCat,
    source: defaultSource,
    headline,
    body,
    quote: defaultQuote,
    teams: extra?.teams && extra.teams.length > 0 ? extra.teams : [C.club.name],
    hot: extra?.hot ?? (tag === "TROFEO" || tag === "PLAY-INS" || tag === "DRAMA"),
    tag
  };

  prependLegendNews(C, [item]);
}

function pushFinance(C: LegendCareerState, concept: string, amount: number): void {
  if (amount === 0) return;
  const phaseMeta = getPhaseMeta(C.phase, C.season, C.club.territory);
  C.player.balance += Math.round(amount);
  if (amount > 0) C.player.careerEarnings += Math.round(amount);
  C.financeLog = [
    {
      id: `LF-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      season: C.season,
      phaseLabel: phaseMeta.short,
      concept,
      amount: Math.round(amount)
    },
    ...(C.financeLog || [])
  ].slice(0, 60);
}

function buildInitialCpTable(
  userClub: LegendClubState,
  dbTeams: Record<string, Player[]>,
  dbMeta: Record<string, TeamMeta>
): LegendCircuitLeaderboardRow[] {
  const rows: LegendCircuitLeaderboardRow[] = [
    {
      clubName: userClub.name,
      code: userClub.code,
      color: userClub.color,
      tier: userClub.tier,
      points: userClub.championshipPoints,
      isUser: true,
      inPlayIns: false
    }
  ];

  const regionPartners = Object.keys(dbTeams)
    .filter((t) => dbMeta[t]?.reg === userClub.territory && t !== userClub.name)
    .slice(0, 8);

  regionPartners.forEach((name) => {
    const meta = dbMeta[name];
    rows.push({
      clubName: name,
      code: meta?.code || name.slice(0, 3).toUpperCase(),
      color: meta?.color || "#38BDF8",
      tier: "PARTNER",
      points: 0,
      isUser: false,
      inPlayIns: false
    });
  });

  const openPeers = OPEN_CIRCUIT_CLUBS.filter(
    (c) => c.territory === userClub.territory && c.name !== userClub.name
  ).slice(0, 3);
  openPeers.forEach((oc) => {
    rows.push({
      clubName: oc.name,
      code: oc.code,
      color: oc.color,
      tier: oc.tier,
      points: 0,
      isUser: false,
      inPlayIns: false
    });
  });

  return rows;
}

function tickCpTableRivals(C: LegendCareerState, phase: LegendPhaseId): void {
  const isPointsPhase =
    phase === "KICKOFF" ||
    phase === "MASTERS_1" ||
    phase === "CUP_1" ||
    phase === "MASTERS_2" ||
    phase === "CUP_2";

  C.cpTable = C.cpTable
    .map((row) => {
      if (row.isUser) {
        return {
          ...row,
          clubName: C.club.name,
          code: C.club.code,
          color: C.club.color,
          tier: C.club.tier,
          points: C.club.championshipPoints,
          inPlayIns: C.partnerDroppedToPlayIns
        };
      }
      const gain = isPointsPhase
        ? row.tier === "PARTNER"
          ? Math.floor(Math.random() * 4) + 1
          : Math.floor(Math.random() * 3)
        : Math.random() < 0.35
          ? 1
          : 0;
      return {
        ...row,
        points: row.points + gain,
        inPlayIns:
          row.tier === "PARTNER" &&
          (phase === "KICKOFF" || phase === "CUP_1") &&
          Math.random() < 0.5
      };
    })
    .sort((a, b) => b.points - a.points);
}

function updateRosterLock(C: LegendCareerState): void {
  const lockedPhases: LegendPhaseId[] = ["KICKOFF", "MASTERS_1", "CUP_1", "MASTERS_2", "CUP_2", "CHAMPIONS"];
  if (lockedPhases.includes(C.phase) && !C.eliminatedCurrentSplit) {
    C.rosterLocked = true;
    C.rosterLockReason = `Roster Lock activo durante ${getPhaseMeta(C.phase, C.season, C.club.territory).label} (reglamento VCT ${C.season}).`;
  } else {
    C.rosterLocked = false;
    C.rosterLockReason = "";
  }
}

function advanceLearningOneStep(C: LegendCareerState, steps = 1): void {
  const p = C.player;
  if (!p.learning) return;
  p.learning.done = Math.min(p.learning.total, p.learning.done + steps);
  if (p.learning.done < p.learning.total) return;

  const { type, target } = p.learning;
  p.learning = null;

  if (type === "agent") {
    if (!p.learnedAgents.includes(target)) p.learnedAgents.unshift(target);
    if (!p._agentPool.includes(target)) p._agentPool.unshift(target);
    if (target === "Hush") {
      p._hushMastery = 1.0;
      p.hushProgress = 100;
    }
    p.morale = clamp(p.morale + 4, 15, 100);
    pushNews(
      C,
      "OFICIAL",
      `${p.username} domina a ${target}`,
      `Tras completar su preparación individual, ${p.username} añade a ${target} a su pool competitivo de confort.`
    );
  } else if (type === "role") {
    p.secondaryRole = target as RoleName | "IGL";
    if (target === "IGL") {
      p.igl = clamp(p.igl + 4, 50, 99);
      p.deltas.igl += 4;
    } else {
      const defaults = (ROLE_DEFAULT_AGENTS[target as RoleName] || []).slice(0, 2);
      defaults.forEach((ag) => {
        if (!p._agentPool.includes(ag)) p._agentPool.push(ag);
        if (!p.learnedAgents.includes(ag)) p.learnedAgents.push(ag);
      });
    }
    p.coachTrust = clamp(p.coachTrust + 6, 0, 100);
    pushNews(
      C,
      "OFICIAL",
      `${p.username} desbloquea rol secundario: ${target}`,
      `Su versatilidad táctica crece y el cuerpo técnico de ${C.club.name} celebra la nueva opción.`
    );
  }
}

function applyWeeklyStepEconomicsAndTraining(C: LegendCareerState): void {
  const p = C.player;
  const tr = LEGEND_TRAININGS.find((t) => t.id === C.weeklyTraining) || LEGEND_TRAININGS[0];
  const psychLvl = p.investments.psychologist || 0;
  const physioLvl = p.investments.physiotherapist || 0;
  const mediaLvl = p.investments.mediaAdvisor || 0;
  const brandLvl = p.investments.brandAgent || 0;
  const setupLvl = p.investments.setup || 0;
  const resLvl = p.investments.residence || 0;
  const lifeLvl = p.investments.lifestyle || 0;

  // Weekly training XP & fatigue (Physiotherapist + Psychologist reduce wear)
  const fatigueMult = Math.max(0.28, 1 - psychLvl * 0.15 - physioLvl * 0.18);
  const rawFatigue = tr.fatigueDelta > 0 ? Math.round(tr.fatigueDelta * fatigueMult) : tr.fatigueDelta;
  const passiveRecovery = physioLvl * 4 + lifeLvl * 2;
  p.fatigue = clamp(p.fatigue + rawFatigue - passiveRecovery, 0, 100);
  p.morale = clamp(p.morale + tr.moraleDelta + resLvl * 2 + lifeLvl * 2, 15, 100);
  p.coachTrust = clamp(p.coachTrust + tr.coachTrustDelta, 0, 100);

  if (lifeLvl > 0) {
    p.hype = clamp(p.hype + lifeLvl * 2, 0, 100);
  }
  if (mediaLvl > 0) {
    p.reputation = clamp(p.reputation + mediaLvl, 0, 100);
  }

  // XP scaled by training quality, age curve & Setup investment
  const ageMult = p.age <= 18 ? 1.25 : p.age <= 20 ? 1.1 : 0.95;
  const clubMult = 0.85 + (C.club.trainingQuality / 10) * 0.35;
  const setupMult = 1 + setupLvl * 0.12;
  const xpGain = Math.round(tr.xpBonus * ageMult * clubMult * setupMult);
  p.xp += xpGain;
  while (p.xp >= 100) {
    p.xp -= 100;
    p.skillPoints += 1;
  }

  // Advance active agent/role learning
  advanceLearningOneStep(C, 1);

  // Economics: Partner salary installment vs Open basic living expenses
  if (p.contractType === "PARTNER_PROTECTED") {
    const installment = Math.round(p.annualSalary / 14);
    pushFinance(C, `Salario Partner (${C.club.name})`, installment);
  } else if (p.contractType === "VISITOR") {
    const installment = Math.round(p.annualSalary / 14);
    pushFinance(C, `Estipendio Visitor CN (${C.club.name})`, installment);
  } else {
    // Open team living expenses (light pressure to qualify for the $100k payout or sign Partner)
    pushFinance(C, "Gastos básicos de competición Open", -650);
  }

  // Personal brand sponsor income & passive hype
  if (brandLvl > 0) {
    pushFinance(C, `Sponsors personales (Marca Nv.${brandLvl})`, brandLvl * 1800);
    p.hype = clamp(p.hype + brandLvl * 2, 0, 100);
  }

  // Late-game legacy investments recurring income & prestige
  const acadLvl = p.investments.ownAcademy || 0;
  if (acadLvl > 0) {
    pushFinance(C, `Regalías Academia VCT Propia (Nv.${acadLvl})`, acadLvl * 14000);
    p.reputation = clamp(p.reputation + acadLvl * 2, 0, 100);
    p.coachTrust = clamp(p.coachTrust + acadLvl * 2, 0, 100);
  }
  const stakeLvl = p.investments.openClubStake || 0;
  if (stakeLvl > 0) {
    pushFinance(C, `Dividendos Equipo Open Circuit (Nv.${stakeLvl})`, stakeLvl * 22000);
    p.hype = clamp(p.hype + stakeLvl * 3, 0, 100);
    p.morale = clamp(p.morale + stakeLvl * 2, 15, 100);
  }
  const periphLvl = p.investments.peripheralBrand || 0;
  if (periphLvl > 0) {
    pushFinance(C, `Regalías Marca de Periféricos Pro (Nv.${periphLvl})`, periphLvl * 18000);
    p.hype = clamp(p.hype + periphLvl * 2, 0, 100);
  }

  // Parallel Tier 1 Content Creator Brand salary & stream hype boost
  const creatorBrand = C.streaming?.creatorBrand;
  if (creatorBrand) {
    const creatorPay = Math.round(creatorBrand.monthlySalary / 2);
    pushFinance(C, `Contrato Creador Tier 1 (${creatorBrand.orgName})`, creatorPay);
    if (C.streaming) {
      C.streaming.streamHype = clamp(C.streaming.streamHype + Math.max(1, Math.floor(creatorBrand.hypeBonus / 2)), 0, 100);
    }
  }

  // Economic stability morale impact
  if (p.balance < 0) {
    p.morale = clamp(p.morale - 4, 15, 100);
  } else if (p.balance >= 25000) {
    p.morale = clamp(p.morale + 2, 15, 100);
  }
}

function simulateSeriesForFixture(
  C: LegendCareerState,
  fixture: LegendMatchFixture
): { series: SeriesResult; userTeamInput: TeamInput; oppTeamInput: TeamInput } {
  const userTeamInput = buildUserTeamInputForEngine(C);

  // Subtle bounded teammate synergy bonus (max +2 clutch/+1 entry when avg bond >= 85)
  const avgBond = getAverageTeammateBond(C.socialGraph, C.club.teammates);
  const bondBoost =
    avgBond >= BALANCE_CONFIG.socialGraph.synergyThresholdElite
      ? 2
      : avgBond >= BALANCE_CONFIG.socialGraph.synergyThresholdHigh
        ? 1
        : 0;
  // Active one-shot Playoff/LAN locker room talk bonus bound strictly to this fixture ID
  const activeTalk =
    C.playoffTalkBonus && C.playoffTalkBonus.appliedMatchId === fixture.id
      ? C.playoffTalkBonus
      : null;
  const talkStatAdj = activeTalk ? Math.round(activeTalk.matchMod * 100) : 0;

  if (bondBoost !== 0 || activeTalk) {
    userTeamInput.players = userTeamInput.players.map((pl) => ({
      ...pl,
      clutch: clamp(pl.clutch + bondBoost + (activeTalk?.clutchBoost || 0) + talkStatAdj, 40, 99),
      entry: clamp(pl.entry + (bondBoost >= 2 ? 1 : 0) + (activeTalk?.entryBoost || 0), 40, 99),
      conf: clamp(pl.conf + bondBoost + talkStatAdj, 40, 99)
    }));
  }

  const oppTeamInput: TeamInput = {
    name: fixture.opponentName,
    players: fixture.opponentPlayers.map((p) => ({ ...p })),
    coach: { ...fixture.opponentCoach }
  };

  const metaPatch = resolveCareerMetaPatch(C.season, C.activeMetaPatch);
  const vetoData = runCoachVeto(userTeamInput, oppTeamInput, fixture.format, {
    activeMaps: C.activeMapPool,
    metaPatch
  });

  const maps: MatchResult[] = [];
  let wA = 0;
  let wB = 0;
  const need = Math.ceil(fixture.format / 2);

  for (let i = 0; i < vetoData.scheduledMaps.length; i++) {
    if (wA >= need || wB >= need) break;
    const m = simMatch(userTeamInput, oppTeamInput, vetoData.scheduledMaps[i], { metaPatch });
    maps.push(m);
    if (m.sc[0] > m.sc[1]) wA++;
    else wB++;
  }

  const series: SeriesResult = {
    format: fixture.format,
    vetoData,
    maps,
    seriesScore: [wA, wB],
    revealedMaps: maps.length,
    activeTab: 0
  };

  return { series, userTeamInput, oppTeamInput };
}

function transitionAfterMatch(
  C: LegendCareerState,
  fixture: LegendMatchFixture,
  won: boolean,
  userWasMvp: boolean,
  seriesScore: string
): { moneyBonus: number; cpBonus: number } {
  const p = C.player;
  const venues = getSeasonVenues(C.season);
  const m1City = venues.masters1.city;
  const m2City = venues.masters2.city;
  const chCity = venues.champions.city;
  const m1Banner = formatTournamentVenueBanner("MASTERS_1", C.season);
  const m2Banner = formatTournamentVenueBanner("MASTERS_2", C.season);
  const chBanner = formatTournamentVenueBanner("CHAMPIONS", C.season);
  const isOpenFamily = C.club.tier === "OPEN" || C.club.tier === "GAME_CHANGERS";
  const psychLvl = p.investments.psychologist || 0;
  let moneyBonus = 0;
  let cpBonus = 0;

  if (won) C.phaseWins++;
  else C.phaseLosses++;

  const phase = C.phase;
  const idx = C.phaseMatchIndex;

  // --- OQ1 ---
  if (phase === "OQ1") {
    if (won) {
      if (idx === 0) {
        C.phaseMatchIndex = 1;
      } else {
        C.phaseLog.OQ1 = { phase: "OQ1", status: "QUALIFIED", note: "Clasificado a Qualifier Playoffs" };
        C.phaseLog.OQ2 = { phase: "OQ2", status: "SKIPPED", note: "Clasificado en OQ #1" };
        C.phase = "QUAL_PLAYOFFS";
        C.phaseMatchIndex = 0;
        C.phaseWins = 0;
        C.phaseLosses = 0;
        C.phaseLog.QUAL_PLAYOFFS = { phase: "QUAL_PLAYOFFS", status: "ACTIVE", note: "En juego por boleto a Kickoff LAN" };
        cpBonus = 2;
        pushNews(
          C,
          "OFICIAL",
          `${C.club.name} conquista el Open Qualifier #1`,
          `Con ${p.username} como pieza clave (${seriesScore} vs ${fixture.opponentName}), el equipo avanza directo a Qualifier Playoffs sin necesitar OQ #2.`
        );
      }
    } else {
      C.phaseLog.OQ1 = { phase: "OQ1", status: "ELIMINATED", note: `Eliminado en OQ #1 (${seriesScore} vs ${fixture.opponentName})` };
      C.phase = "OQ2";
      C.phaseMatchIndex = 0;
      C.phaseWins = 0;
      C.phaseLosses = 0;
      C.phaseLog.OQ2 = { phase: "OQ2", status: "ACTIVE", note: "Segunda oportunidad pre-temporada" };
      pushNews(
        C,
        "OFICIAL",
        `${C.club.name} cae en OQ #1 y va al Open Qualifier #2`,
        `Aún queda la segunda oportunidad pre-temporada para alcanzar Qualifier Playoffs.`
      );
    }
  }
  // --- OQ2 ---
  else if (phase === "OQ2") {
    if (won) {
      if (idx === 0) {
        C.phaseMatchIndex = 1;
      } else {
        C.phaseLog.OQ2 = { phase: "OQ2", status: "QUALIFIED", note: "Clasificado a Qualifier Playoffs" };
        C.phase = "QUAL_PLAYOFFS";
        C.phaseMatchIndex = 0;
        C.phaseWins = 0;
        C.phaseLosses = 0;
        C.phaseLog.QUAL_PLAYOFFS = { phase: "QUAL_PLAYOFFS", status: "ACTIVE", note: "En juego por boleto a Kickoff LAN" };
        cpBonus = 1;
        pushNews(
          C,
          "OFICIAL",
          `${C.club.name} sobrevive en OQ #2`,
          `${p.username} lidera el pase de último minuto hacia Qualifier Playoffs.`
        );
      }
    } else {
      C.phaseLog.OQ2 = { phase: "OQ2", status: "ELIMINATED", note: "Fuera de Kickoff LAN · Receso hasta Play-Ins Cup 1" };
      C.phaseLog.QUAL_PLAYOFFS = { phase: "QUAL_PLAYOFFS", status: "SKIPPED", note: "No clasificado" };
      C.phaseLog.KICKOFF = { phase: "KICKOFF", status: "SKIPPED", note: "Sin cupo LAN en Kickoff" };
      C.phaseLog.MASTERS_1 = { phase: "MASTERS_1", status: "SKIPPED", note: `No clasificado a ${m1City}` };
      C.eliminatedCurrentSplit = true;
      C.recessWeeksRemaining = 2;
      p.morale = clamp(p.morale - Math.max(4, 10 - psychLvl * 3), 15, 100);
      pushNews(
        C,
        "DRAMA",
        `${C.club.name} se queda sin Kickoff LAN`,
        `Tras caer en ambos Open Qualifiers, ${p.username} entra en Modo Receso Competitivo (2 semanas de entrenamiento/streaming/mercado) antes de los Play-Ins de Cup 1.`
      );
    }
  }
  // --- QUAL_PLAYOFFS ---
  else if (phase === "QUAL_PLAYOFFS") {
    if (won) {
      if (idx === 0) {
        C.phaseMatchIndex = 1;
      } else {
        C.phaseLog.QUAL_PLAYOFFS = { phase: "QUAL_PLAYOFFS", status: "CHAMPION", note: "Boleto a Kickoff LAN + $100,000 Open" };
        C.phase = "KICKOFF";
        C.phaseMatchIndex = 0;
        C.phaseWins = 0;
        C.phaseLosses = 0;
        C.phaseLog.KICKOFF = { phase: "KICKOFF", status: "ACTIVE", note: "Compitiendo en Kickoff LAN Tier 1" };
        cpBonus = 3;
        if (isOpenFamily) {
          moneyBonus += Math.round(REGION_OPEN_PAYOUTS.KICKOFF_OR_CUP / 5);
          C.openPayoutsEarned.kickoffOrCup = true;
        } else {
          moneyBonus += 6000;
        }
        C.trophies.unshift({
          id: `TR-QP-${C.season}-${Date.now().toString(36)}`,
          season: C.season,
          title: `Qualifier Playoffs ${C.club.territory}`,
          club: C.club.name,
          tier: "OPEN",
          score: seriesScore,
          opponent: fixture.opponentName,
          wasMvp: userWasMvp
        });
        pushNews(
          C,
          "TROFEO",
          `¡${C.club.name} clasifica a Kickoff LAN y cobra $100,000 USD!`,
          `${p.username} rompe la barrera hacia el Tier 1 presencial. Tu parte del pago fijo garantizado ($20,000) ya entró a tu patrimonio.`
        );
      }
    } else {
      C.phaseLog.QUAL_PLAYOFFS = { phase: "QUAL_PLAYOFFS", status: "ELIMINATED", note: "Cayó en Playoffs · Receso hasta Play-Ins Cup 1" };
      C.phaseLog.KICKOFF = { phase: "KICKOFF", status: "SKIPPED", note: "Sin cupo LAN en Kickoff" };
      C.phaseLog.MASTERS_1 = { phase: "MASTERS_1", status: "SKIPPED", note: `No clasificado a ${m1City}` };
      C.eliminatedCurrentSplit = true;
      C.recessWeeksRemaining = 2;
      p.morale = clamp(p.morale - Math.max(4, 9 - psychLvl * 2), 15, 100);
      pushNews(
        C,
        "DRAMA",
        `${C.club.name} se queda a un paso del Kickoff LAN`,
        `Dura caída en Qualifier Playoffs (${seriesScore}). Aprovecha las semanas de Receso Competitivo para entrenar, hacer streaming o escuchar ofertas.`
      );
    }
  }
  // --- KICKOFF ---
  else if (phase === "KICKOFF") {
    if (won) {
      cpBonus = idx === 2 ? 4 : 2;
      if (idx === 0) {
        C.phaseMatchIndex = 1;
      } else if (idx === 1) {
        C.qualifiedToMasters1 = true;
        C.partnerDroppedToPlayIns = false;
        C.phaseMatchIndex = 2;
        if (isOpenFamily && !C.openPayoutsEarned.masters) {
          moneyBonus += Math.round(REGION_OPEN_PAYOUTS.MASTERS / 5);
          C.openPayoutsEarned.masters = true;
        } else {
          moneyBonus += 12000;
        }
        pushNews(
          C,
          "OFICIAL",
          `¡${C.club.name} clasifica a VCT Masters ${m1City}!`,
          `${p.username} asegura boleto internacional a ${m1Banner} y pase directo a Cup 1 LAN sin pasar por Play-Ins.`
        );
      } else {
        C.phaseLog.KICKOFF = { phase: "KICKOFF", status: "CHAMPION", note: `Campeón Kickoff (${seriesScore} vs ${fixture.opponentName})` };
        C.phase = "MASTERS_1";
        C.phaseMatchIndex = 0;
        C.phaseWins = 0;
        C.phaseLosses = 0;
        C.phaseLog.MASTERS_1 = { phase: "MASTERS_1", status: "ACTIVE", note: `Compitiendo en Masters ${m1City}` };
        moneyBonus += 18000;
        C.trophies.unshift({
          id: `TR-KO-${C.season}-${Date.now().toString(36)}`,
          season: C.season,
          title: `VCT ${C.club.territory} Kickoff`,
          club: C.club.name,
          tier: "REGIONAL",
          score: seriesScore,
          opponent: fixture.opponentName,
          wasMvp: userWasMvp
        });
        pushNews(
          C,
          "TROFEO",
          `¡${C.club.name} CAMPEÓN DEL KICKOFF ${C.club.territory}!`,
          `${p.username} levanta el título regional (${seriesScore} vs ${fixture.opponentName}) rumbo a ${m1Banner}.`
        );
      }
    } else {
      if (idx === 2) {
        C.phaseLog.KICKOFF = { phase: "KICKOFF", status: "QUALIFIED", note: `Subcampeón · Clasificado a Masters ${m1City}` };
        C.phase = "MASTERS_1";
        C.phaseMatchIndex = 0;
        C.phaseWins = 0;
        C.phaseLosses = 0;
        C.phaseLog.MASTERS_1 = { phase: "MASTERS_1", status: "ACTIVE", note: `Compitiendo en Masters ${m1City}` };
        moneyBonus += 8000;
      } else {
        C.qualifiedToMasters1 = false;
        const isPartner = C.club.tier === "PARTNER";
        C.partnerDroppedToPlayIns = isPartner;
        C.phaseLog.KICKOFF = {
          phase: "KICKOFF",
          status: isPartner ? "RELEGATED_PLAYIN" : "ELIMINATED",
          note: isPartner
            ? "Partner sin Masters · Cae a Play-Ins Cup 1"
            : "Eliminado en Kickoff · Va a Play-Ins Cup 1"
        };
        C.phaseLog.MASTERS_1 = { phase: "MASTERS_1", status: "SKIPPED", note: `No clasificado a ${m1City}` };
        C.phase = "PLAYINS_C1";
        C.phaseMatchIndex = 0;
        C.phaseWins = 0;
        C.phaseLosses = 0;
        C.phaseLog.PLAYINS_C1 = {
          phase: "PLAYINS_C1",
          status: "ACTIVE",
          note: isPartner
            ? "ALERTA PARTNER: Pelea tu plaza LAN contra equipos Open"
            : "En juego por boleto a Cup 1 LAN"
        };
        p.morale = clamp(p.morale - Math.max(3, 8 - psychLvl * 2), 15, 100);
        pushNews(
          C,
          "PLAY-INS",
          isPartner
            ? `¡TERREMOTO VCT ${C.season}! ${C.club.name} falla Kickoff y cae a Play-Ins`
            : `${C.club.name} termina su paso por Kickoff y prepara Play-Ins de Cup 1`,
          isPartner
            ? `Sin pase a Masters ${m1City}, la franquicia Partner pierde su protección y deberá defender su plaza LAN de Cup 1 ante los ganadores del circuito abierto.`
            : `Buena experiencia en LAN para ${p.username}. Ahora toca luchar en los Play-Ins por el cupo a Cup 1.`
        );
      }
    }
  }
  // --- MASTERS 1 ---
  else if (phase === "MASTERS_1") {
    if (won) {
      cpBonus = idx === 2 ? 6 : 3;
      if (idx < 2) {
        C.phaseMatchIndex++;
        moneyBonus += 10000;
      } else {
        C.phaseLog.MASTERS_1 = { phase: "MASTERS_1", status: "CHAMPION", note: `CAMPEÓN MASTERS ${m1City.toUpperCase()} (${seriesScore})` };
        C.phaseLog.PLAYINS_C1 = { phase: "PLAYINS_C1", status: "SKIPPED", note: "Pase directo a Cup 1 por Masters" };
        C.phase = "CUP_1";
        C.phaseMatchIndex = 0;
        C.phaseWins = 0;
        C.phaseLosses = 0;
        C.phaseLog.CUP_1 = { phase: "CUP_1", status: "ACTIVE", note: "Clasificado directo a Cup 1 LAN" };
        moneyBonus += 45000;
        p.pot = clamp(p.pot + 1, 89, 98);
        C.trophies.unshift({
          id: `TR-M1-${C.season}-${Date.now().toString(36)}`,
          season: C.season,
          title: `VCT Masters ${m1City}`,
          club: C.club.name,
          tier: "MASTERS",
          score: seriesScore,
          opponent: fixture.opponentName,
          wasMvp: userWasMvp
        });
        pushNews(
          C,
          "TROFEO",
          `¡${p.username} Y ${C.club.name} CAMPEONES DE MASTERS ${m1City.toUpperCase()}!`,
          `Victoria histórica en ${m1Banner} (${seriesScore} vs ${fixture.opponentName}). Tu techo de potencial sube +1 POT y tu nombre recorre el mundo.`
        );
      }
    } else {
      C.phaseLog.MASTERS_1 = { phase: "MASTERS_1", status: "ELIMINATED", note: `Eliminado en Masters ${m1City} (${seriesScore})` };
      C.phaseLog.PLAYINS_C1 = { phase: "PLAYINS_C1", status: "SKIPPED", note: "Pase directo a Cup 1 por Masters" };
      C.phase = "CUP_1";
      C.phaseMatchIndex = 0;
      C.phaseWins = 0;
      C.phaseLosses = 0;
      C.phaseLog.CUP_1 = { phase: "CUP_1", status: "ACTIVE", note: "Clasificado directo a Cup 1 LAN" };
      moneyBonus += 9000;
    }
  }
  // --- PLAYINS_C1 ---
  else if (phase === "PLAYINS_C1") {
    if (won) {
      if (idx === 0) {
        C.phaseMatchIndex = 1;
      } else {
        C.partnerDroppedToPlayIns = false;
        C.phaseLog.PLAYINS_C1 = { phase: "PLAYINS_C1", status: "QUALIFIED", note: "Sobrevivió Play-Ins · Entra a Cup 1 LAN" };
        C.phase = "CUP_1";
        C.phaseMatchIndex = 0;
        C.phaseWins = 0;
        C.phaseLosses = 0;
        C.phaseLog.CUP_1 = { phase: "CUP_1", status: "ACTIVE", note: "Compitiendo en Cup 1 LAN" };
        cpBonus = 2;
        if (isOpenFamily) {
          moneyBonus += Math.round(REGION_OPEN_PAYOUTS.KICKOFF_OR_CUP / 5);
          C.openPayoutsEarned.kickoffOrCup = true;
        } else {
          moneyBonus += 8000;
        }
        pushNews(
          C,
          "PLAY-INS",
          `${C.club.name} supera los Play-Ins y entra a Cup 1 LAN`,
          `${p.username} responde bajo máxima presión (${seriesScore} vs ${fixture.opponentName}) y asegura su presencia en la LAN regional.`
        );
      }
    } else {
      C.phaseLog.PLAYINS_C1 = { phase: "PLAYINS_C1", status: "ELIMINATED", note: `ELIMINADO en Play-Ins (${seriesScore})` };
      C.phaseLog.CUP_1 = { phase: "CUP_1", status: "SKIPPED", note: "Fuera de Cup 1 LAN" };
      C.phaseLog.MASTERS_2 = { phase: "MASTERS_2", status: "SKIPPED", note: `Sin acceso a Masters ${m2City}` };
      C.eliminatedCurrentSplit = true;
      C.recessWeeksRemaining = 3;
      p.morale = clamp(p.morale - Math.max(5, 14 - psychLvl * 3), 15, 100);
      p.hype = clamp(p.hype - 8, 5, 100);
      p.coachTrust = clamp(p.coachTrust - 6, 10, 100);
      pushNews(
        C,
        "DRAMA",
        C.club.tier === "PARTNER"
          ? `DESASTRE EN PLAY-INS: ${C.club.name} pierde su plaza en Cup 1 LAN`
          : `${C.club.name} queda fuera de Cup 1 LAN tras caer en Play-Ins`,
        `Quedan 3 semanas de Modo Receso Competitivo antes de los Play-Ins de Cup 2: aprovecha para Bootcamp, Watchparties en Modo Streamer o escuchar ofertas.`
      );
    }
  }
  // --- CUP_1 ---
  else if (phase === "CUP_1") {
    if (won) {
      cpBonus = idx === 2 ? 5 : 2;
      if (idx === 0) {
        C.phaseMatchIndex = 1;
      } else if (idx === 1) {
        C.qualifiedToMasters2 = true;
        C.partnerDroppedToPlayIns = false;
        C.phaseMatchIndex = 2;
        if (isOpenFamily && !C.openPayoutsEarned.masters) {
          moneyBonus += Math.round(REGION_OPEN_PAYOUTS.MASTERS / 5);
          C.openPayoutsEarned.masters = true;
        } else {
          moneyBonus += 14000;
        }
        pushNews(
          C,
          "OFICIAL",
          `¡${C.club.name} clasifica a VCT Masters ${m2City}!`,
          `${p.username} mete al equipo en el Top 3 regional rumbo a ${m2Banner} y asegura pase directo a Cup 2 LAN.`
        );
      } else {
        C.phaseLog.CUP_1 = { phase: "CUP_1", status: "CHAMPION", note: `Campeón Cup 1 (${seriesScore})` };
        C.phase = "MASTERS_2";
        C.phaseMatchIndex = 0;
        C.phaseWins = 0;
        C.phaseLosses = 0;
        C.phaseLog.MASTERS_2 = { phase: "MASTERS_2", status: "ACTIVE", note: `Compitiendo en Masters ${m2City}` };
        moneyBonus += 22000;
        C.trophies.unshift({
          id: `TR-C1-${C.season}-${Date.now().toString(36)}`,
          season: C.season,
          title: `VCT ${C.club.territory} Cup 1`,
          club: C.club.name,
          tier: "REGIONAL",
          score: seriesScore,
          opponent: fixture.opponentName,
          wasMvp: userWasMvp
        });
        pushNews(
          C,
          "TROFEO",
          `¡${C.club.name} LEVANTA LA VCT CUP 1!`,
          `${p.username} conquista la LAN regional (${seriesScore} vs ${fixture.opponentName}) antes de viajar a ${m2City}.`
        );
      }
    } else {
      if (idx === 2) {
        C.phaseLog.CUP_1 = { phase: "CUP_1", status: "QUALIFIED", note: `Subcampeón · Clasificado a Masters ${m2City}` };
        C.phase = "MASTERS_2";
        C.phaseMatchIndex = 0;
        C.phaseWins = 0;
        C.phaseLosses = 0;
        C.phaseLog.MASTERS_2 = { phase: "MASTERS_2", status: "ACTIVE", note: `Compitiendo en Masters ${m2City}` };
        moneyBonus += 10000;
      } else {
        C.qualifiedToMasters2 = false;
        const isPartner = C.club.tier === "PARTNER";
        C.partnerDroppedToPlayIns = isPartner;
        C.phaseLog.CUP_1 = {
          phase: "CUP_1",
          status: isPartner ? "RELEGATED_PLAYIN" : "ELIMINATED",
          note: isPartner ? "Partner sin Masters 2 · Cae a Play-Ins Cup 2" : "Eliminado · Va a Play-Ins Cup 2"
        };
        C.phaseLog.MASTERS_2 = { phase: "MASTERS_2", status: "SKIPPED", note: `No clasificado a ${m2City}` };
        C.phase = "PLAYINS_C2";
        C.phaseMatchIndex = 0;
        C.phaseWins = 0;
        C.phaseLosses = 0;
        C.phaseLog.PLAYINS_C2 = {
          phase: "PLAYINS_C2",
          status: "ACTIVE",
          note: isPartner
            ? "ALERTA PARTNER: Último Play-In del año por entrar a Cup 2"
            : "Pelea por Cup 2 LAN y puntos hacia Champions"
        };
        p.morale = clamp(p.morale - Math.max(3, 8 - psychLvl * 2), 15, 100);
        pushNews(
          C,
          "PLAY-INS",
          isPartner
            ? `${C.club.name} vuelve a caer a los Play-Ins de Cup 2`
            : `${C.club.name} buscará revancha en Play-Ins de Cup 2`,
          `Sin boleto a Masters ${m2City}, el equipo deberá sobrevivir a los Play-Ins para disputar Cup 2 LAN.`
        );
      }
    }
  }
  // --- MASTERS 2 ---
  else if (phase === "MASTERS_2") {
    if (won) {
      cpBonus = idx === 2 ? 6 : 3;
      if (idx < 2) {
        C.phaseMatchIndex++;
        moneyBonus += 12000;
      } else {
        C.phaseLog.MASTERS_2 = { phase: "MASTERS_2", status: "CHAMPION", note: `CAMPEÓN MASTERS ${m2City.toUpperCase()} (${seriesScore})` };
        C.phaseLog.PLAYINS_C2 = { phase: "PLAYINS_C2", status: "SKIPPED", note: "Pase directo a Cup 2 por Masters" };
        C.phase = "CUP_2";
        C.phaseMatchIndex = 0;
        C.phaseWins = 0;
        C.phaseLosses = 0;
        C.phaseLog.CUP_2 = { phase: "CUP_2", status: "ACTIVE", note: "Clasificado directo a Cup 2 LAN" };
        moneyBonus += 50000;
        p.pot = clamp(p.pot + 1, 89, 98);
        C.trophies.unshift({
          id: `TR-M2-${C.season}-${Date.now().toString(36)}`,
          season: C.season,
          title: `VCT Masters ${m2City}`,
          club: C.club.name,
          tier: "MASTERS",
          score: seriesScore,
          opponent: fixture.opponentName,
          wasMvp: userWasMvp
        });
        pushNews(
          C,
          "TROFEO",
          `¡${p.username} BRILLA EN ${m2City.toUpperCase()}: CAMPEÓN DE MASTERS ${m2City.toUpperCase()}!`,
          `Triunfo consagratorio en ${m2Banner} (${seriesScore} vs ${fixture.opponentName}) que dispara tus Championship Points rumbo a Champions ${chCity}.`
        );
      }
    } else {
      C.phaseLog.MASTERS_2 = { phase: "MASTERS_2", status: "ELIMINATED", note: `Eliminado en Masters ${m2City} (${seriesScore})` };
      C.phaseLog.PLAYINS_C2 = { phase: "PLAYINS_C2", status: "SKIPPED", note: "Pase directo a Cup 2 por Masters" };
      C.phase = "CUP_2";
      C.phaseMatchIndex = 0;
      C.phaseWins = 0;
      C.phaseLosses = 0;
      C.phaseLog.CUP_2 = { phase: "CUP_2", status: "ACTIVE", note: "Clasificado directo a Cup 2 LAN" };
      moneyBonus += 10000;
    }
  }
  // --- PLAYINS_C2 ---
  else if (phase === "PLAYINS_C2") {
    if (won) {
      if (idx === 0) {
        C.phaseMatchIndex = 1;
      } else {
        C.partnerDroppedToPlayIns = false;
        C.phaseLog.PLAYINS_C2 = { phase: "PLAYINS_C2", status: "QUALIFIED", note: "Sobrevivió Play-Ins · Entra a Cup 2 LAN" };
        C.phase = "CUP_2";
        C.phaseMatchIndex = 0;
        C.phaseWins = 0;
        C.phaseLosses = 0;
        C.phaseLog.CUP_2 = { phase: "CUP_2", status: "ACTIVE", note: "Compitiendo en Cup 2 LAN" };
        cpBonus = 2;
        if (isOpenFamily) {
          moneyBonus += Math.round(REGION_OPEN_PAYOUTS.KICKOFF_OR_CUP / 5);
          C.openPayoutsEarned.kickoffOrCup = true;
        } else {
          moneyBonus += 9000;
        }
        pushNews(
          C,
          "PLAY-INS",
          `${C.club.name} resiste en Play-Ins y llega a Cup 2 LAN`,
          `${p.username} mantiene vivo el sueño de VALORANT Champions ${chCity}.`
        );
      }
    } else {
      C.phaseLog.PLAYINS_C2 = { phase: "PLAYINS_C2", status: "ELIMINATED", note: `Eliminado en Play-Ins Cup 2 (${seriesScore})` };
      C.phaseLog.CUP_2 = { phase: "CUP_2", status: "SKIPPED", note: "Fuera de Cup 2 LAN" };
      C.eliminatedCurrentSplit = true;
      C.recessWeeksRemaining = 2;
      p.morale = clamp(p.morale - Math.max(5, 14 - psychLvl * 3), 15, 100);
      p.hype = clamp(p.hype - 8, 5, 100);
      pushNews(
        C,
        "DRAMA",
        `${C.club.name} queda eliminado de Cup 2 LAN en Play-Ins`,
        `Se activan 2 semanas de Modo Receso Competitivo (streaming y entrenamiento disponibles) antes del cierre de temporada y Roster Mania.`
      );
    }
  }
  // --- CUP_2 ---
  else if (phase === "CUP_2") {
    if (won) {
      cpBonus = idx === 2 ? 5 : 3;
      if (idx === 0) {
        C.phaseMatchIndex = 1;
      } else if (idx === 1) {
        C.phaseMatchIndex = 2;
        if (isOpenFamily && !C.openPayoutsEarned.champions) {
          moneyBonus += Math.round(REGION_OPEN_PAYOUTS.CHAMPIONS / 5);
          C.openPayoutsEarned.champions = true;
        } else {
          moneyBonus += 20000;
        }
        pushNews(
          C,
          "OFICIAL",
          `¡${C.club.name} CLASIFICA A VALORANT CHAMPIONS ${chCity.toUpperCase()}!`,
          `${p.username} estará en el Mundial de VALORANT (${chBanner})${isOpenFamily ? " y el equipo Open cobra el bono histórico de $400,000 USD ($80,000 para ti)" : ""}.`
        );
      } else {
        C.phaseLog.CUP_2 = { phase: "CUP_2", status: "CHAMPION", note: `Campeón Cup 2 (${seriesScore})` };
        C.phase = "CHAMPIONS";
        C.phaseMatchIndex = 0;
        C.phaseWins = 0;
        C.phaseLosses = 0;
        C.phaseLog.CHAMPIONS = { phase: "CHAMPIONS", status: "ACTIVE", note: `Compitiendo en Champions ${chCity}` };
        useAudioStore.getState().playChampionsAnthem(C.season);
        moneyBonus += 26000;
        C.trophies.unshift({
          id: `TR-C2-${C.season}-${Date.now().toString(36)}`,
          season: C.season,
          title: `VCT ${C.club.territory} Cup 2`,
          club: C.club.name,
          tier: "REGIONAL",
          score: seriesScore,
          opponent: fixture.opponentName,
          wasMvp: userWasMvp
        });
      }
    } else {
      if (idx === 2) {
        C.phaseLog.CUP_2 = { phase: "CUP_2", status: "QUALIFIED", note: `Subcampeón · Clasificado a Champions ${chCity}` };
        C.phase = "CHAMPIONS";
        C.phaseMatchIndex = 0;
        C.phaseWins = 0;
        C.phaseLosses = 0;
        C.phaseLog.CHAMPIONS = { phase: "CHAMPIONS", status: "ACTIVE", note: `Compitiendo en Champions ${chCity}` };
        useAudioStore.getState().playChampionsAnthem(C.season);
        moneyBonus += 12000;
      } else {
        const userRank = C.cpTable.findIndex((r) => r.isUser) + 1;
        if (userRank > 0 && userRank <= 3 && C.club.championshipPoints >= 8) {
          C.phaseLog.CUP_2 = { phase: "CUP_2", status: "QUALIFIED", note: `Clasificado a Champions vía Championship Points (#${userRank})` };
          C.phase = "CHAMPIONS";
          C.phaseMatchIndex = 0;
          C.phaseWins = 0;
          C.phaseLosses = 0;
          C.phaseLog.CHAMPIONS = { phase: "CHAMPIONS", status: "ACTIVE", note: `Clasificado por Championship Points (${chCity})` };
          useAudioStore.getState().playChampionsAnthem(C.season);
          if (isOpenFamily && !C.openPayoutsEarned.champions) {
            moneyBonus += Math.round(REGION_OPEN_PAYOUTS.CHAMPIONS / 5);
            C.openPayoutsEarned.champions = true;
          }
          pushNews(
            C,
            "OFICIAL",
            `¡SALVADOS POR CHAMPIONSHIP POINTS! ${C.club.name} entra a Champions ${chCity}`,
            `La regularidad del año (#${userRank} en puntos con continuidad 3/5) le da a ${p.username} el boleto al Mundial en ${chBanner}.`
          );
        } else {
          C.phaseLog.CUP_2 = { phase: "CUP_2", status: "ELIMINATED", note: "Eliminado · Sin boleto a Champions" };
          C.phaseLog.CHAMPIONS = { phase: "CHAMPIONS", status: "SKIPPED", note: `No clasificado a ${chCity}` };
          enterOffseason(C);
        }
      }
    }
  }
  // --- CHAMPIONS ---
  else if (phase === "CHAMPIONS") {
    if (won) {
      cpBonus = 5;
      if (idx < 2) {
        C.phaseMatchIndex++;
        moneyBonus += 25000;
      } else {
        C.phaseLog.CHAMPIONS = { phase: "CHAMPIONS", status: "CHAMPION", note: `CAMPEÓN DEL MUNDO EN ${chCity.toUpperCase()} (${seriesScore})` };
        moneyBonus += 120000;
        p.pot = clamp(p.pot + 2, 90, 99);
        p.hype = 100;
        p.reputation = 100;
        C.trophies.unshift({
          id: `TR-CH-${C.season}-${Date.now().toString(36)}`,
          season: C.season,
          title: `VALORANT Champions ${chCity} ${C.season}`,
          club: C.club.name,
          tier: "CHAMPIONS",
          score: seriesScore,
          opponent: fixture.opponentName,
          wasMvp: userWasMvp
        });
        pushNews(
          C,
          "TROFEO",
          `¡INMORTAL! ${p.username} CONQUISTA VALORANT CHAMPIONS ${chCity.toUpperCase()} ${C.season}`,
          `${C.club.name} derrota a ${fixture.opponentName} (${seriesScore}) en ${chBanner}. Tu nombre queda grabado para siempre en la historia del VCT.`
        );
        enterOffseason(C);
      }
    } else {
      C.phaseLog.CHAMPIONS = { phase: "CHAMPIONS", status: "ELIMINATED", note: `Top ${idx === 0 ? 8 : idx === 1 ? 4 : 2} en Champions ${chCity}` };
      moneyBonus += idx === 2 ? 45000 : idx === 1 ? 25000 : 12000;
      pushNews(
        C,
        "OFICIAL",
        `${C.club.name} cierra Champions ${chCity} en Top ${idx === 0 ? 8 : idx === 1 ? 4 : 2}`,
        `Gran campaña internacional para ${p.username} en ${chBanner} antes del mercado de Off-Season.`
      );
      enterOffseason(C);
    }
  }

  return { moneyBonus, cpBonus };
}

function enterOffseason(C: LegendCareerState): void {
  const p = C.player;
  const venues = getSeasonVenues(C.season);
  C.phase = "OFFSEASON";
  C.phaseMatchIndex = 0;
  C.eliminatedCurrentSplit = false;
  C.recessWeeksRemaining = 0;
  C.phaseLog.OFFSEASON = { phase: "OFFSEASON", status: "ACTIVE", note: "Mercado de fichajes y balance anual" };

  // Capsule revenue bonus for Partner players at end of season
  if (p.contractType === "PARTNER_PROTECTED") {
    const capsuleShare = Math.round((8000 + p.hype * 140) / 500) * 500;
    pushFinance(C, `Porcentaje cápsula digital VCT (${C.club.name})`, capsuleShare);
  }

  // Record season ledger with rotating season venues
  const bestPhase =
    C.phaseLog.CHAMPIONS.status === "CHAMPION"
      ? `Campeón Champions ${venues.champions.city}`
      : C.phaseLog.CHAMPIONS.status !== "PENDING" && C.phaseLog.CHAMPIONS.status !== "SKIPPED"
        ? `Champions ${venues.champions.city}`
        : C.phaseLog.MASTERS_2.status === "CHAMPION" || C.phaseLog.MASTERS_1.status === "CHAMPION"
          ? "Campeón Masters"
          : C.phaseLog.MASTERS_2.status !== "PENDING" && C.phaseLog.MASTERS_2.status !== "SKIPPED"
            ? `Masters ${venues.masters2.city}`
            : C.phaseLog.MASTERS_1.status !== "PENDING" && C.phaseLog.MASTERS_1.status !== "SKIPPED"
              ? `Masters ${venues.masters1.city}`
              : C.phaseLog.CUP_2.status !== "PENDING" && C.phaseLog.CUP_2.status !== "SKIPPED"
                ? "VCT Cup 2 LAN"
                : C.phaseLog.CUP_1.status !== "PENDING" && C.phaseLog.CUP_1.status !== "SKIPPED"
                  ? "VCT Cup 1 LAN"
                  : C.phaseLog.KICKOFF.status !== "PENDING" && C.phaseLog.KICKOFF.status !== "SKIPPED"
                    ? "VCT Kickoff LAN"
                    : "Circuito Abierto";

  const maps = Math.max(1, p.seasonMaps);
  const seasonRec = {
    season: C.season,
    clubName: C.club.name,
    clubTier: C.club.tier,
    territory: C.club.territory,
    ovrEnd: calcLegendOvr(p),
    maps: p.seasonMaps,
    avgRating: Number((p.seasonRatingSum / maps).toFixed(2)),
    avgAcs: Math.round(p.seasonAcsSum / maps),
    kd: Number((p.seasonKills / Math.max(1, p.seasonDeaths)).toFixed(2)),
    mvps: p.seasonMvps,
    bestPhase,
    championshipPoints: C.club.championshipPoints,
    earnings: p.careerEarnings
  };

  if (!C.seasonHistory.some((s) => s.season === C.season)) {
    C.seasonHistory.unshift(seasonRec);
  }

  // Generate fresh Off-Season Roster Mania offers & End-of-Season VCT Gala Awards!
  const db = useDbStore.getState();
  C.offers = generateLegendOffers(C, db.teams, db.coaches, db.teamMeta, false);

  // Evaluate Expiring Contract & Season Performance Rating (RT 0..100)
  const rtEval = calcSeasonContractRT(C);
  C.contractRatingScore = rtEval.rt;
  C.contractStatusLabel = rtEval.statusLabel;
  C.contractNote = rtEval.note;
  C.offseasonTryoutsLeft = 3;
  C.pendingRenewalOffer = null;

  p.contractSeasonsLeft = Math.max(0, (p.contractSeasonsLeft ?? 1) - 1);
  if (p.contractSeasonsLeft === 0) {
    const expiry = resolveContractOutcome(C, rtEval.rt);
    if (expiry.outcome === "RENEWAL_RAISE" || expiry.outcome === "RENEWAL_FLAT") {
      C.pendingRenewalOffer = expiry.offer;
      C.isFreeAgent = false;
      pushNews(
        C,
        "FICHAJE",
        `${C.club.name} presenta oferta de renovación a ${p.username} (RT ${rtEval.rt}/100)`,
        expiry.offer.note,
        {
          cat: "OFICIAL",
          source: "MERCADO VCT",
          teams: [C.club.name],
          hot: expiry.outcome === "RENEWAL_RAISE"
        }
      );
    } else {
      C.isFreeAgent = true;
      C.freeAgentReason = expiry.reason;
      C.playoffTalkBonus = null;
      const faSync = syncSocialGraphRoster(
        C.socialGraph,
        C.socialEvents,
        C.club.name,
        [],
        getInstaValWeekKey(C),
        true
      );
      C.socialGraph = faSync.graph;
      C.socialEvents = faSync.events;
      p.reputation = clamp(p.reputation - 4, 0, 100);
      p.morale = clamp(p.morale - 3, 15, 100);
      C.offers = C.offers.map((o, idx) => ({
        ...o,
        annualSalary: applyFreeAgentMarketDiscount(o.annualSalary, C.season + idx * 7)
      }));
      C.offers = ensureFallbackOffer(C);
      pushNews(
        C,
        "DRAMA",
        `OFICIAL: ${C.club.name} no renueva a ${p.username}, que pasa a Agencia Libre`,
        `${expiry.reason} Dispones de 3 pruebas privadas (Tryouts) en el Off-Season y ofertas de respaldo en Circuito Abierto.`,
        {
          cat: "DRAMA",
          source: "MERCADO VCT",
          teams: [C.club.name],
          hot: true
        }
      );
      if (C.instaVal) {
        C.instaVal = pushInstaValPost(C.instaVal, {
          kind: "contract",
          authorRef: buildUserAuthorRef(C),
          preferredTemplates: ["contract_free_agent"],
          ctx: {
            season: C.season,
            phaseLabel: "Off-Season",
            weekKey: getInstaValWeekKey(C),
            clubName: C.club.name,
            clubColor: C.club.color,
            hype: p.hype
          },
          bypassWeeklyCap: true,
          saveId: C.saveId
        });
      }
    }
  } else {
    C.isFreeAgent = false;
    p.contractEndSeason = getContractEndSeason(C.season + 1, p.contractSeasonsLeft);
  }

  const existingRecap = (C.seasonRecaps || []).find((r) => r.season === C.season);
  const recap =
    existingRecap || buildLegendSeasonRecap(C, db.teams, db.coaches, db.teamMeta, bestPhase);
  if (!existingRecap) {
    C.seasonRecaps = [recap, ...(C.seasonRecaps || [])];
    if (recap.userWonAwards.length > 0) {
      p.reputation = clamp(p.reputation + 8, 0, 100);
      p.hype = clamp(p.hype + 10, 0, 100);
      p.morale = clamp(p.morale + 8, 15, 100);
      pushNews(
        C,
        "TROFEO",
        `¡Gala VCT ${C.season}! ${p.username} arrasa en los Premios Anuales (${recap.userWonAwards[0]})`,
        `${p.username} (${C.club.name}) fue reconocido en la ceremonia de cierre de temporada con: ${recap.userWonAwards.join(", ")}.`,
        {
          cat: "OFICIAL",
          source: "GALA ANUAL VCT",
          quote: `"Una temporada para los libros de historia del circuito internacional." — Panel VCT ${C.season}`,
          teams: [C.club.name],
          hot: true
        }
      );
    }
  }
  C.pendingSeasonRecap = recap;
  updateRosterLock(C);
}

interface LegendStoreState {
  career: LegendCareerState | null;
  activeTab: LegendTabId;

  // Live Broadcast Viewer state
  viewerOpen: boolean;
  viewerPayload: LegendViewerPayload | null;
  viewerLiveFinished: boolean;
  viewerLiveMapIdx: number;
  viewerLiveShown: number;
  viewerRevealedMaps: number;
  viewerActiveTab: number | "SERIES";
  viewerAutoPlaying: boolean;
  viewerDecisionPrompt: LegendDecisionPrompt | null;
  viewerDecisionOutcomes: LegendDecisionOutcome[];
  viewerLastDecisionRound: number;
  viewerMatchCommitted: boolean;

  setActiveTab: (tab: LegendTabId) => void;

  startCareer: (params: {
    username: string;
    countryCode: string;
    age: number;
    role: RoleName;
    scoutingOrigin: ScoutingOriginId;
    startingClubName: string;
  }) => void;
  startRealPlayerCareer: (playerId: string) => void;

  setWeeklyTraining: (id: LegendTrainingId) => void;
  setPreMatchFocus: (id: LegendMatchFocusId) => void;
  setPreMatchAgent: (agent: string | null) => void;

  playNextMatch: (watchLive: boolean) => void;
  executeRecessActivity: (activityId: LegendRecessActivityId) => void;
  advanceInjuryRecoveryWeek: () => void;
  startNextSeason: () => void;

  // Streamer Mode & Parallel Creator Brand
  runStreamActivity: (activityId: LegendStreamActivityId) => void;
  acceptCreatorOffer: (offerId: string) => void;
  rejectCreatorOffer: (offerId: string) => void;
  endCreatorContract: () => void;

  spendSkillPoint: (stat: LegendStatKey) => void;
  startLearning: (type: "agent" | "role", target: string) => void;
  cancelLearning: () => void;
  buyInvestment: (key: LegendInvestmentKey) => void;

  resolveDilemma: (optionId: string) => void;
  answerMvpInterview: (optionId: string) => void;
  dismissMvpInterview: () => void;
  dismissSeasonRecap: () => void;
  openSeasonRecap: (season: number) => void;
  acceptOffer: (offerId: string) => void;
  acceptRenewalOffer: () => void;
  declineRenewalOffer: () => void;
  acceptOpenCircuitOffer: () => void;
  requestPartnerTryout: (clubName: string) => void;

  // InstaVal social feed & Legend Social Systems (Plan v2)
  toggleInstaValLike: (postId: string) => void;
  replyToInstaValPost: (postId: string, tone: InstaValReplyTone, variantIndex?: number) => void;
  createManualInstaValPost: (params: {
    category: InstaValManualPostCategory;
    caption: string;
    tagged?: {
      playerId: string;
      displayName: string;
      clubName: string;
      isTeammate: boolean;
    } | null;
  }) => { ok: true } | { ok: false; error: string };
  executeDayOff: (planId: LegendDayOffPlanId) => void;
  deliverPlayoffTalk: (approach: LegendPlayoffTalkApproach) => void;

  // Live viewer controls
  closeViewer: () => void;
  stepViewerRound: () => void;
  toggleViewerAutoPlay: () => void;
  stopViewerLive: () => void;
  selectViewerTab: (tab: number | "SERIES") => void;
  chooseLiveDecision: (optionId: string) => void;

  // Save / Load / Retire / Reset
  getSaveJsonString: () => string | null;
  exportSave: () => void;
  importSave: (rawJson: unknown) => { ok: true; summary: string } | { ok: false; err: string };
  retireCareer: () => void;
  resetCareer: () => void;
}

export const useLegendStore = create<LegendStoreState>((set, get) => {
  const notify = (msg: string, tone: "info" | "success" | "warn" | "error" = "info") =>
    useUiStore.getState().notify(msg, tone);

  const commit = (career: LegendCareerState, extra: Partial<LegendStoreState> = {}) => {
    persistLegendCareer(career);
    set({ career, ...extra });
  };

  const finalizeMatchIntoCareer = (
    payload: LegendViewerPayload,
    outcomes: LegendDecisionOutcome[]
  ) => {
    const cur = get().career;
    if (!cur) return;
    const C = cloneLegendCareer(cur);
    const db = useDbStore.getState();

    // Apply weekly training & baseline economics
    applyWeeklyStepEconomicsAndTraining(C);

    const series = payload.series;
    const statsRecord = computeSeriesStats(series, series.maps.length, true);
    const allStatsRows = Object.values(statsRecord);
    const userSide = allStatsRows.filter((r) => r.ti === payload.userTeamIdx);
    const userRow =
      userSide.find((r) => r.u.p.n.toLowerCase() === C.player.username.toLowerCase()) ||
      userSide[0];

    const [scoreA, scoreB] = series.seriesScore;
    const winnerIdx: 0 | 1 = scoreA > scoreB ? 0 : 1;
    const won = winnerIdx === payload.userTeamIdx;
    const mapsPlayed = series.maps.length;
    const baseRating = userRow ? parseFloat(userRow.rating) : 1.0;
    const decisionRatingAdj = outcomes.reduce((s, o) => s + (o.success ? 0.05 : -0.02), 0);
    const finalRating = Number(clamp(baseRating + decisionRatingAdj, 0.45, 2.15).toFixed(2));
    const userAcs = userRow ? userRow.acs : 195;
    const userK = userRow ? userRow.k : 14;
    const userD = userRow ? userRow.d : 14;
    const userA = userRow ? userRow.a : 5;
    const userAgent = userRow?.agents?.[0] || C.player._agentPool[0] || "Jett";

    const allRows = [...allStatsRows].sort(
      (a, b) => parseFloat(b.rating) - parseFloat(a.rating)
    );
    const isMvp = Boolean(
      allRows[0] && allRows[0].u.p.n.toLowerCase() === C.player.username.toLowerCase()
    );

    const p = C.player;
    p.seasonMaps += mapsPlayed;
    p.seasonKills += userK;
    p.seasonDeaths += userD;
    p.seasonAssists += userA;
    p.seasonAcsSum += userAcs * mapsPlayed;
    p.seasonRatingSum += finalRating * mapsPlayed;
    if (isMvp) p.seasonMvps += 1;

    p.careerMaps += mapsPlayed;
    if (won) {
      p.careerWins += 1;
      C.seasonSeriesWins = (C.seasonSeriesWins || 0) + 1;
    } else {
      p.careerLosses += 1;
      C.seasonSeriesLosses = (C.seasonSeriesLosses || 0) + 1;
    }
    p.careerKills += userK;
    p.careerDeaths += userD;
    p.careerAssists += userA;
    p.careerAcsSum += userAcs * mapsPlayed;
    p.careerRatingSum += finalRating * mapsPlayed;
    if (isMvp) p.careerMvps += 1;

    // Match fatigue & focus impact (Physiotherapist + Psychologist reduce match exhaustion)
    const focusCfg =
      MATCH_FOCUS_MODES.find((f) => f.id === payload.preMatchFocus) || MATCH_FOCUS_MODES[0];
    const psychLvl = p.investments.psychologist || 0;
    const physioLvl = p.investments.physiotherapist || 0;
    const matchFatMult = Math.max(0.28, 1 - psychLvl * 0.15 - physioLvl * 0.18);
    const fatigueAdd = Math.round(focusCfg.fatigueDelta * matchFatMult);
    p.fatigue = clamp(p.fatigue + fatigueAdd, 0, 100);

    if (won) {
      p.morale = clamp(p.morale + 5 + (isMvp ? 3 : 0), 15, 100);
      p.hype = clamp(p.hype + (payload.preMatchFocus === "carry" ? 6 : 3) + (isMvp ? 4 : 0), 0, 100);
      p.reputation = clamp(p.reputation + (isMvp ? 4 : 2), 0, 100);
      p.coachTrust = clamp(
        p.coachTrust + (payload.preMatchFocus === "support" ? 5 : 2),
        0,
        100
      );
    } else {
      const lossMorale = Math.max(2, 6 - psychLvl * 2);
      p.morale = clamp(p.morale - lossMorale, 15, 100);
      if (finalRating >= 1.12) {
        p.hype = clamp(p.hype + 2, 0, 100);
        p.coachTrust = clamp(p.coachTrust + 1, 0, 100);
      } else {
        p.coachTrust = clamp(p.coachTrust - 2, 0, 100);
      }
    }

    // Apply decision outcomes trust/hype
    outcomes.forEach((o) => {
      if (o.success) {
        p.hype = clamp(p.hype + (o.hypeDelta ?? 3), 0, 100);
        p.coachTrust = clamp(p.coachTrust + (o.coachTrustDelta ?? 2), 0, 100);
      } else if (o.coachTrustDelta) {
        p.coachTrust = clamp(p.coachTrust + o.coachTrustDelta, 0, 100);
      }
    });

    // Calculate SP & XP earned from performance + Private Coach investment
    const coachLvl = p.investments.privateCoach || 0;
    const spFromRating = finalRating >= 1.25 ? 2 : finalRating >= 1.02 ? 1 : 0;
    const spFromWin = won ? 1 : 0;
    const spFromMvp = isMvp ? 1 : 0;
    const spFromCoach = coachLvl > 0 && (C.stepInSeason % Math.max(1, 3 - coachLvl) === 0) ? 1 : 0;
    const spEarned = Math.max(1, spFromRating + spFromWin + spFromMvp + spFromCoach);
    const xpEarned = Math.round(
      (20 + Math.max(0, (finalRating - 0.85) * 45) + (won ? 12 : 0)) * (1 + (p.investments.setup || 0) * 0.12)
    );

    p.skillPoints += spEarned;
    p.xp += xpEarned;

    // Uncapped performance-driven growth for Real Pro Legend careers
    let realProBreakoutStat: LegendStatKey | null = null;
    if (C.originMode === "real_pro") {
      if (finalRating >= 1.1) {
        p.xp += Math.round((finalRating - 1.05) * 40);
      }
      if (finalRating >= 1.25 || (isMvp && finalRating >= 1.15)) {
        const rolePriority: Record<RoleName, LegendStatKey[]> = {
          Duelista: ["aim", "entry", "fd", "conf", "clutch", "cons", "util", "igl"],
          Iniciador: ["util", "aim", "cons", "clutch", "entry", "fd", "conf", "igl"],
          Controlador: ["util", "cons", "clutch", "igl", "aim", "conf", "fd", "entry"],
          Centinela: ["clutch", "cons", "aim", "util", "conf", "fd", "igl", "entry"],
          Flex: ["aim", "util", "cons", "clutch", "entry", "fd", "conf", "igl"]
        };
        const order = rolePriority[p.role] || rolePriority.Flex;
        const pool = order.filter((k) => p[k] < 99);
        if (pool.length > 0) {
          const topPool = pool.slice(0, Math.min(4, pool.length));
          const chosen = topPool[Math.floor(Math.random() * topPool.length)];
          p[chosen] = Math.min(99, p[chosen] + 1);
          p.deltas[chosen] = (p.deltas[chosen] || 0) + 1;
          const postBreakoutOvr = calcLegendOvr(p);
          p.pot = Math.max(p.pot, postBreakoutOvr);
          realProBreakoutStat = chosen;
          VCTSound.ovrUp();
        }
      }
    }

    while (p.xp >= 100) {
      p.xp -= 100;
      p.skillPoints += 1;
    }

    if (realProBreakoutStat) {
      notify(
        `Rendimiento estelar: ${p.username} sube +1 ${realProBreakoutStat.toUpperCase()} (${p[realProBreakoutStat]}) sin límite de potencial.`,
        "success"
      );
    }

    // If Sixth Man performs well with high coach trust, earn promotion to STARTER!
    if (p.rosterRole === "SIXTH_MAN" && (p.coachTrust >= 72 || finalRating >= 1.15)) {
      p.rosterRole = "STARTER";
      pushNews(
        C,
        "OFICIAL",
        `${p.username} se gana la titularidad fija en ${C.club.name}`,
        `Sus grandes números convencen al cuerpo técnico: deja el rol de 6to hombre y pasa al quinteto titular.`
      );
    }

    const scoreStr =
      payload.userTeamIdx === 0 ? `${scoreA}-${scoreB}` : `${scoreB}-${scoreA}`;

    // Advance VCT 2027 tournament state machine
    const { moneyBonus, cpBonus } = transitionAfterMatch(
      C,
      payload.fixture,
      won,
      isMvp,
      scoreStr
    );

    const matchBonus = won ? (C.club.tier === "PARTNER" ? 2500 : 1000) : 0;
    const totalMoney = moneyBonus + matchBonus;
    if (totalMoney > 0) {
      pushFinance(
        C,
        `Premio / Bono ${payload.fixture.stageLabel} (${won ? "Victoria" : "Participación"})`,
        totalMoney
      );
    }

    C.club.championshipPoints += cpBonus;
    C.stepInSeason += 1;
    if (C.tryoutCooldownSteps > 0) C.tryoutCooldownSteps--;

    tickCpTableRivals(C, payload.fixture.phase);
    updateRosterLock(C);

    // Expire & maybe refresh offers when not roster-locked
    C.offers = C.offers
      .map((o) => ({ ...o, expiresInSteps: o.expiresInSteps - 1 }))
      .filter((o) => o.expiresInSteps > 0);
    if (!C.rosterLocked && C.offers.length < 2 && (isMvp || finalRating >= 1.12 || C.phase === "OFFSEASON")) {
      const fresh = generateLegendOffers(C, db.teams, db.coaches, db.teamMeta, false);
      const existingNames = new Set(C.offers.map((o) => o.clubName));
      fresh.forEach((f) => {
        if (!existingNames.has(f.clubName)) C.offers.push(f);
      });
    }

    // Occasional player dilemma
    if (!C.pendingDilemma && C.phase !== "OFFSEASON" && Math.random() < 0.38) {
      const d = LEGEND_DILEMMAS[Math.floor(Math.random() * LEGEND_DILEMMAS.length)];
      C.pendingDilemma = { ...d, id: `${d.id}-${Date.now().toString(36)}` };
    }

    C.lastMatch = {
      season: C.season,
      phase: payload.fixture.phase,
      stageLabel: payload.fixture.stageLabel,
      opponentName: payload.fixture.opponentName,
      won,
      scoreStr,
      userAgent,
      userRating: finalRating,
      userAcs,
      userKills: userK,
      userDeaths: userD,
      userAssists: userA,
      isMvp,
      spEarned,
      xpEarned,
      moneyEarned: totalMoney,
      cpEarned: cpBonus,
      decisionsSummary: outcomes.map((o) => o.narrative)
    };

    // Post-Match Stage Interview whenever the player wins MVP of the entire series!
    if (isMvp) {
      C.pendingMvpInterview = generateMvpInterview(C, payload.fixture, {
        won,
        scoreStr,
        userAgent,
        userRating: finalRating,
        userAcs,
        userKills: userK,
        userDeaths: userD,
        userAssists: userA
      });
    }

    // Build next fixture if not in OFFSEASON or eliminated recess
    C.nextMatch =
      C.phase === "OFFSEASON" || C.eliminatedCurrentSplit
        ? null
        : buildOpponentFixture(C, db.teams, db.coaches, db.teamMeta);

    // Rich editorial match coverage + Global VCT & Open Circuit world news pulse
    const userMatchArticle = buildUserMatchEditorialNews(C, payload.fixture, series, {
      won,
      scoreStr,
      userAgent,
      userRating: finalRating,
      userAcs,
      userKills: userK,
      userDeaths: userD,
      userAssists: userA,
      isMvp
    });
    const globalBatch = generateGlobalLegendNewsBatch(C, db.teams, db.coaches, db.teamMeta, 3);

    // Evaluate VCT Historical Records (3 tiers: World, Club/Region, Personal)
    const recBook = ensureLegendRecordBook(C);
    const activeMap = buildLegendActivePlayerMap(db.teams);
    const isOfficialVct = isLegendFixtureOfficialVct(payload.fixture);
    const matchId = `L_${C.season}_S${C.stepInSeason}_${payload.fixture.id}`;
    const seriesRecEval = evaluateSeriesForRecords(recBook, series, {
      matchId,
      tournament: payload.fixture.stageLabel,
      season: C.season,
      week: C.stepInSeason,
      regionA: C.club.territory,
      regionB: payload.fixture.opponentTerritory,
      userClub: C.club.name,
      userPlayerName: p.username,
      isOfficialVct,
      activePlayerClubMap: activeMap
    });
    const winClub = won ? C.club.name : payload.fixture.opponentName;
    const loseClub = won ? payload.fixture.opponentName : C.club.name;
    const streakRecEvs = evaluateClubSeriesOutcome(recBook, {
      matchId,
      winnerClub: winClub,
      loserClub: loseClub,
      tournament: payload.fixture.stageLabel,
      season: C.season,
      week: C.stepInSeason,
      isOfficialVct
    });
    const intlTitleEvs =
      won &&
      payload.fixture.isFinal &&
      (payload.fixture.phase === "MASTERS_1" ||
        payload.fixture.phase === "MASTERS_2" ||
        payload.fixture.phase === "CHAMPIONS")
        ? evaluateClubIntlTitlesRecord(recBook, {
            matchId: `${matchId}_title`,
            clubName: C.club.name,
            totalIntlTitles:
              (PRE_2027_INTL_TITLES[C.club.name] || 0) +
              (C.trophies || []).filter(
                (t) => t.club === C.club.name && (t.tier === "MASTERS" || t.tier === "CHAMPIONS")
              ).length,
            tournament: payload.fixture.stageLabel,
            season: C.season,
            week: C.stepInSeason
          })
        : [];

    const allRecEvs = [...seriesRecEval.events, ...streakRecEvs, ...intlTitleEvs];
    const recDrafts = [
      ...buildRecordNewsDrafts(allRecEvs, { activePlayerClubMap: activeMap }),
      ...checkRecordAnniversaries(recBook, C.season, C.stepInSeason)
    ];
    const phaseShort = getPhaseMeta(payload.fixture.phase, C.season, C.club.territory).short;
    const recNewsItems: LegendNewsItem[] = recDrafts.map((d) => ({
      id: `LREC-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      season: C.season,
      phaseLabel: phaseShort,
      cat: d.cat,
      source: d.source,
      headline: d.title,
      body: d.body,
      quote: d.quote,
      teams: d.teams,
      hot: d.hot,
      recordTier: d.tier,
      recordId: d.recordId,
      recordComparison: d.comparison,
      isNearMiss: d.isNearMiss,
      isBitterFeat: d.isBitterFeat
    }));

    const legBon = computeLegendRecordBonuses(allRecEvs, p.username, C.club.name);
    if (legBon.hypeDelta > 0) p.hype = clamp(p.hype + legBon.hypeDelta, 0, 100);
    if (legBon.moraleDelta > 0) p.morale = clamp(p.morale + legBon.moraleDelta, 0, 100);
    if (legBon.coachTrustDelta > 0) p.coachTrust = clamp(p.coachTrust + legBon.coachTrustDelta, 0, 100);
    if (legBon.marketBoostPct > 0) {
      p.reputation = clamp(p.reputation + Math.round(legBon.marketBoostPct / 3), 0, 100);
      const sponsorSpot = Math.round((legBon.marketBoostPct / 100) * Math.max(15000, p.annualSalary * 0.25));
      if (sponsorSpot > 0) {
        pushFinance(C, `Bono mediático por Récord Histórico VCT`, sponsorSpot);
      }
    }
    if (legBon.milestones.length > 0) {
      C.recordMilestones = [...legBon.milestones, ...(C.recordMilestones || [])].slice(0, 40);
    }

    prependLegendNews(
      C,
      [...recNewsItems, ...(userMatchArticle ? [userMatchArticle] : []), ...globalBatch]
    );

    // Update mid-season Contract RT transparency & refine hidden POT range
    const midRt = calcSeasonContractRT(C);
    C.contractRatingScore = midRt.rt;
    C.contractStatusLabel = midRt.statusLabel;
    C.contractNote = midRt.note;

    const potRefined = refineLegendPotRange({
      player: p,
      ovr: calcLegendOvr(p),
      seasonsPlayed: C.seasonHistory.length,
      privateCoachLevel: p.investments.privateCoach || 0
    });
    p.potEstMin = potRefined.potEstMin;
    p.potEstMax = potRefined.potEstMax;
    p.potRevealed = potRefined.potRevealed;
    p.potScoutTag = potRefined.potScoutTag;
    p.potOffsetSeed = potRefined.potOffsetSeed;

    // Consume Playoff/LAN locker room talk bonus so it never leaks to future fixtures
    C.playoffTalkBonus = null;

    // Social Graph: update real H2H rivalry counts + apply gentle idle decay
    const postMatchWeekKey = getInstaValWeekKey(C);
    const isHighStakesMatch = Boolean(
      payload.fixture.isFinal ||
        payload.fixture.isElimination ||
        payload.fixture.isQualificationMatch ||
        payload.fixture.phase === "MASTERS_1" ||
        payload.fixture.phase === "MASTERS_2" ||
        payload.fixture.phase === "CHAMPIONS"
    );
    const h2hRes = recordMatchH2HInSocialGraph({
      graph: C.socialGraph || createEmptySocialGraph(),
      events: C.socialEvents || [],
      opponentClub: payload.fixture.opponentName,
      opponentPlayers: payload.fixture.opponentPlayers,
      won,
      scoreStr,
      phaseLabel: payload.fixture.stageLabel,
      weekKey: postMatchWeekKey,
      isHighStakes: isHighStakesMatch
    });
    C.socialGraph = applySocialDecay(h2hRes.graph, postMatchWeekKey);
    C.socialEvents = h2hRes.events;

    // InstaVal: publish post-match reaction card + 1 ambient pro post
    if (C.instaVal) {
      const ivWeekKey = postMatchWeekKey;
      const streamedRecently = Boolean(
        C.streaming &&
          (C.streaming.lastStreamWeekKey === `${C.season}-${C.phase}-${C.stepInSeason - 1}` ||
            (C.streaming.history[0] &&
              C.streaming.history[0].season === C.season &&
              C.streaming.history[0].phaseLabel === getPhaseMeta(payload.fixture.phase, C.season, C.club.territory).short))
      );
      const venues = getSeasonVenues(C.season);
      const venueInfo =
        payload.fixture.phase === "CHAMPIONS"
          ? venues.champions
          : payload.fixture.phase === "MASTERS_2"
            ? venues.masters2
            : payload.fixture.phase === "MASTERS_1"
              ? venues.masters1
              : null;

      C.instaVal = pushInstaValPost(C.instaVal, {
        kind: "match",
        authorRef: buildUserAuthorRef(C),
        preferredTemplates: won
          ? isMvp
            ? ["match_win_mvp", "match_win_clutch"]
            : ["match_win_clutch", "match_win_mvp"]
          : ["match_loss_respect"],
        ctx: {
          season: C.season,
          phaseLabel: payload.fixture.stageLabel,
          weekKey: ivWeekKey,
          clubName: C.club.name,
          clubColor: C.club.color,
          opponentName: payload.fixture.opponentName,
          agentName: userAgent,
          city: venueInfo?.city,
          arena: venueInfo?.arena,
          scoreStr,
          rating: finalRating,
          acs: userAcs,
          kdStr: `${userK}/${userD}/${userA}`,
          won,
          isMvp,
          streamedRecently,
          hype: p.hype
        },
        saveId: C.saveId
      });
      C.instaVal = generateAmbientProPost(C, C.instaVal);
    }

    // Consume temporary Ranked Form Buff after playing an official series
    if (C.streaming && C.streaming.rankedFormBuff > 0) {
      C.streaming.rankedFormBuff = 0;
    }

    // Check if fatigue hit 100% -> trigger injury!
    const triggeredInjury = maybeTriggerFatigueInjury(C, `Desgaste extremo en ${payload.fixture.stageLabel}`);

    const unlocked = evaluateLegendAchievements(C);
    if (unlocked.length) {
      const firstAch = LEGEND_ACHIEVEMENTS_CATALOG.find((a) => a.id === unlocked[0]);
      if (firstAch) {
        notify(`Logro Leyenda desbloqueado: ${firstAch.title}`, "success");
      }
    }

    commit(C, { viewerMatchCommitted: true });
    if (triggeredInjury) {
      notify(
        `¡LESIÓN POR FATIGA 100%! ${triggeredInjury.name} (${triggeredInjury.weeksRemaining} sem.) · Modo Streamer abierto durante tu recuperación.`,
        "warn"
      );
    }
  };

  const advanceViewerRound = (): boolean => {
    const st = get();
    const payload = st.viewerPayload;
    const career = st.career;
    if (!payload || !career) return false;
    if (st.viewerDecisionPrompt) return false;

    const series = payload.series;
    let mapIdx = st.viewerLiveMapIdx;
    let shown = st.viewerLiveShown;
    const curMap = series.maps[mapIdx];
    if (!curMap) {
      set({ viewerLiveFinished: true, viewerAutoPlaying: false });
      if (!st.viewerMatchCommitted) {
        finalizeMatchIntoCareer(payload, st.viewerDecisionOutcomes);
      }
      return false;
    }

    // Trigger Live Player Key Decision at ~R10 and ~R18 on close maps
    const alreadyOnThisMap = st.viewerDecisionOutcomes.filter((o) => o.mapIndex === mapIdx).length;
    const canPromptHere =
      shown >= 8 &&
      shown < curMap.rounds.length - 1 &&
      alreadyOnThisMap < 2 &&
      shown - st.viewerLastDecisionRound >= 7;

    if (canPromptHere) {
      const prevRound = curMap.rounds[shown - 1];
      const scoreUser = prevRound
        ? payload.userTeamIdx === 0
          ? prevRound.score[0]
          : prevRound.score[1]
        : 0;
      const scoreOpp = prevRound
        ? payload.userTeamIdx === 0
          ? prevRound.score[1]
          : prevRound.score[0]
        : 0;
      const isClose = Math.abs(scoreUser - scoreOpp) <= 4;
      const hitPivot =
        (alreadyOnThisMap === 0 && shown >= 9 && shown <= 12) ||
        (alreadyOnThisMap === 1 && (scoreUser >= 9 || scoreOpp >= 9) && isClose);

      if (hitPivot) {
        clearLegendLiveTimer();
        VCTSound.timeout();
        const prompt = generateLivePlayerDecision(
          curMap,
          mapIdx,
          shown + 1,
          career.player,
          payload.userTeamIdx,
          scoreUser,
          scoreOpp
        );
        set({
          viewerAutoPlaying: false,
          viewerActiveTab: mapIdx,
          viewerDecisionPrompt: prompt,
          viewerLastDecisionRound: shown
        });
        return false;
      }
    }

    if (shown < curMap.rounds.length) {
      const nextShown = shown + 1;
      const justPlayed = curMap.rounds[nextShown - 1];
      const mapDoneNow = nextShown >= curMap.rounds.length;
      const seriesDoneNow = mapDoneNow && mapIdx === series.maps.length - 1;

      if (justPlayed) {
        if (mapDoneNow) VCTSound.mapEnd();
        else if (justPlayed.hl.some((h) => h.t === "ace")) VCTSound.ace();
        else if (justPlayed.cl && justPlayed.cl.won && justPlayed.cl.x >= 2) VCTSound.clutch();
        else if (justPlayed.timeouts.length) VCTSound.timeout();
        else VCTSound.roundEnd();
      }

      if (seriesDoneNow) {
        clearLegendLiveTimer();
        set({
          viewerActiveTab: mapIdx,
          viewerLiveShown: nextShown,
          viewerLiveFinished: true,
          viewerRevealedMaps: series.maps.length,
          viewerAutoPlaying: false
        });
        if (!st.viewerMatchCommitted) {
          finalizeMatchIntoCareer(payload, st.viewerDecisionOutcomes);
        }
        return false;
      }

      set({ viewerActiveTab: mapIdx, viewerLiveShown: nextShown });
      return true;
    }

    if (mapIdx + 1 < series.maps.length) {
      const nextMapIdx = mapIdx + 1;
      const nextMap = series.maps[nextMapIdx];
      const firstRound = nextMap?.rounds[0];
      const doneImmediately = 1 >= (nextMap?.rounds.length || 0) && nextMapIdx === series.maps.length - 1;

      if (firstRound) {
        if (doneImmediately) VCTSound.mapEnd();
        else if (firstRound.hl.some((h) => h.t === "ace")) VCTSound.ace();
        else if (firstRound.cl && firstRound.cl.won && firstRound.cl.x >= 2) VCTSound.clutch();
        else if (firstRound.timeouts.length) VCTSound.timeout();
        else VCTSound.roundEnd();
      }

      if (doneImmediately) {
        clearLegendLiveTimer();
        set({
          viewerLiveMapIdx: nextMapIdx,
          viewerLiveShown: 1,
          viewerRevealedMaps: series.maps.length,
          viewerActiveTab: nextMapIdx,
          viewerLiveFinished: true,
          viewerAutoPlaying: false,
          viewerLastDecisionRound: -10
        });
        if (!st.viewerMatchCommitted) {
          finalizeMatchIntoCareer(payload, st.viewerDecisionOutcomes);
        }
        return false;
      }

      set({
        viewerLiveMapIdx: nextMapIdx,
        viewerLiveShown: 1,
        viewerRevealedMaps: Math.max(st.viewerRevealedMaps, nextMapIdx + 1),
        viewerActiveTab: nextMapIdx,
        viewerLastDecisionRound: -10
      });
      return true;
    }

    // Series finished!
    clearLegendLiveTimer();
    set({
      viewerLiveFinished: true,
      viewerRevealedMaps: series.maps.length,
      viewerAutoPlaying: false
    });
    if (!st.viewerMatchCommitted) {
      finalizeMatchIntoCareer(payload, st.viewerDecisionOutcomes);
    }
    return false;
  };

  const openLegendViewer = (payload: LegendViewerPayload, autoPlay: boolean) => {
    clearLegendLiveTimer();
    const db = useDbStore.getState();
    const curCareer = get().career;
    const mergedMeta: Record<string, TeamMeta> = { ...db.teamMeta };
    if (curCareer && !mergedMeta[curCareer.club.name]) {
      mergedMeta[curCareer.club.name] = {
        reg: curCareer.club.territory,
        color: curCareer.club.color,
        code: curCareer.club.code,
        logo: "",
        logoCls: ""
      };
    }
    if (!mergedMeta[payload.fixture.opponentName]) {
      mergedMeta[payload.fixture.opponentName] = {
        reg: payload.fixture.opponentTerritory,
        color: payload.fixture.opponentColor,
        code: payload.fixture.opponentCode,
        logo: "",
        logoCls: ""
      };
    }
    applyTeamColorsForPair(mergedMeta, payload.teamA, payload.teamB);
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
      viewerDecisionPrompt: null,
      viewerDecisionOutcomes: [],
      viewerLastDecisionRound: -10,
      viewerMatchCommitted: false
    });

    if (autoPlay) {
      if (advanceViewerRound()) {
        legendLiveTimer = window.setInterval(() => {
          if (!advanceViewerRound()) get().stopViewerLive();
        }, 340);
      }
    }
  };

  return {
    career: loadInitialLegendCareer(),
    activeTab: "week",

    viewerOpen: false,
    viewerPayload: null,
    viewerLiveFinished: true,
    viewerLiveMapIdx: 0,
    viewerLiveShown: 0,
    viewerRevealedMaps: 0,
    viewerActiveTab: 0,
    viewerAutoPlaying: false,
    viewerDecisionPrompt: null,
    viewerDecisionOutcomes: [],
    viewerLastDecisionRound: -10,
    viewerMatchCommitted: true,

    setActiveTab: (tab) => set({ activeTab: tab }),

    startCareer: ({ username, countryCode, age, role, scoutingOrigin, startingClubName }) => {
      const cleanName = username.trim().slice(0, 16) || "Leyenda";
      const country =
        LEGEND_COUNTRIES.find((c) => c.code === countryCode) || LEGEND_COUNTRIES[0];
      const subCfg = SUBREGIONS[country.subregionId];
      const clubSeed =
        OPEN_CIRCUIT_CLUBS.find((c) => c.name === startingClubName) || OPEN_CIRCUIT_CLUBS[0];
      const safeAge = clamp(Math.round(age), 17, 22);

      const { stats, pot, initialRankLabel, agentPool } = computeInitialLegendStats(
        role,
        country.subregionId,
        safeAge
      );

      // Apply scouting origin bonuses
      const bonusHype = scoutingOrigin === "viral_radiant" ? 12 : 0;
      const bonusCash = scoutingOrigin === "viral_radiant" ? 1500 : 0;
      const bonusCoach = scoutingOrigin === "t2_scrims" ? 14 : 0;
      const bonusMorale = scoutingOrigin === "t2_scrims" ? 6 : 0;
      const bonusSp = scoutingOrigin === "igl_vods" ? 2 : 0;

      const isVisitor = clubSeed.tier === "VISITOR_CN";
      const startPhase: LegendPhaseId = isVisitor ? "KICKOFF" : "OQ1";

      const teammates = generateOpenSquadTeammates(clubSeed, role, cleanName);
      const club: LegendClubState = {
        name: clubSeed.name,
        code: clubSeed.code,
        color: clubSeed.color,
        territory: clubSeed.territory,
        subregionId: clubSeed.subregionId,
        tier: clubSeed.tier,
        trainingQuality: clubSeed.trainingQuality,
        coach: {
          n: clubSeed.coachName,
          macro: clamp(Math.round(74 + clubSeed.trainingQuality * 1.1), 75, 88),
          micro: clamp(Math.round(74 + clubSeed.trainingQuality * 1.1), 75, 88),
          adapt: clamp(Math.round(73 + clubSeed.trainingQuality * 1.1), 74, 88),
          dev: clamp(Math.round(76 + clubSeed.trainingQuality * 1.2), 76, 90),
          disc: 81
        },
        teammates,
        championshipPoints: 0,
        continuityCount: 5
      };

      const db = useDbStore.getState();

      const C: LegendCareerState = {
        version: 1,
        saveVersion: CURRENT_LEGEND_SAVE_VERSION,
        season: 2027,
        stepInSeason: 1,
        phase: startPhase,
        phaseMatchIndex: 0,
        phaseWins: 0,
        phaseLosses: 0,
        qualifiedToMasters1: false,
        qualifiedToMasters2: false,
        partnerDroppedToPlayIns: false,
        eliminatedCurrentSplit: false,
        recessWeeksRemaining: 0,
        rosterLocked: false,
        rosterLockReason: "",
        openPayoutsEarned: { kickoffOrCup: false, masters: false, champions: false },
        activeMapPool: [...DEFAULT_ACTIVE_MAPS],
        player: {
          username: cleanName,
          countryCode: country.code,
          countryName: country.name,
          flag: country.flag,
          territory: country.territory,
          subregionId: country.subregionId,
          age: safeAge,
          role,
          secondaryRole: null,
          initialRankLabel,
          scoutingOrigin,
          ...stats,
          pot,
          deltas: { aim: 0, fd: 0, clutch: 0, entry: 0, util: 0, igl: 0, conf: 0, cons: 0 },
          skillPoints: 2 + bonusSp,
          xp: 0,
          fatigue: 8,
          morale: clamp(78 + bonusMorale, 15, 100),
          coachTrust: clamp(64 + bonusCoach, 0, 100),
          hype: clamp(22 + bonusHype, 0, 100),
          reputation: 28,
          balance: 4500 + bonusCash,
          careerEarnings: 4500 + bonusCash,
          annualSalary: isVisitor ? 28000 : 0,
          contractType: isVisitor ? "VISITOR" : "OPEN_SPLIT",
          contractSeasonsLeft: 1,
          contractEndSeason: getContractEndSeason(2027, 1),
          rosterRole: "STARTER",
          investments: {
            setup: 0,
            privateCoach: 0,
            psychologist: 0,
            physiotherapist: 0,
            mediaAdvisor: 0,
            brandAgent: 0,
            residence: 0,
            lifestyle: 0,
            ownAcademy: 0,
            openClubStake: 0,
            peripheralBrand: 0
          },
          _agentPool: [...agentPool],
          learnedAgents: [],
          _hushMastery: 0,
          hushProgress: 0,
          learning: null,
          seasonMaps: 0,
          seasonKills: 0,
          seasonDeaths: 0,
          seasonAssists: 0,
          seasonAcsSum: 0,
          seasonRatingSum: 0,
          seasonMvps: 0,
          careerMaps: 0,
          careerWins: 0,
          careerLosses: 0,
          careerKills: 0,
          careerDeaths: 0,
          careerAssists: 0,
          careerAcsSum: 0,
          careerRatingSum: 0,
          careerMvps: 0
        },
        club,
        weeklyTraining: "ranked_aim",
        preMatchFocus: "standard",
        preMatchAgent: agentPool[0] || null,
        nextMatch: null,
        lastMatch: null,
        pendingDilemma: null,
        pendingMvpInterview: null,
        pendingSeasonRecap: null,
        offers: [],
        tryoutCooldownSteps: 0,
        isFreeAgent: false,
        pendingRenewalOffer: null,
        offseasonTryoutsLeft: 3,
        seasonSeriesWins: 0,
        seasonSeriesLosses: 0,
        phaseLog: createInitialPhaseLog(club.tier, 2027),
        cpTable: buildInitialCpTable(club, db.teams, db.teamMeta),
        trophies: [],
        achievements: [],
        seasonHistory: [],
        seasonRecaps: [],
        mvpInterviewsCompleted: 0,
        news: [],
        financeLog: [
          {
            id: `LF-INIT-${Date.now()}`,
            season: 2027,
            phaseLabel: isVisitor ? "Kickoff" : "OQ #1",
            concept:
              scoutingOrigin === "viral_radiant"
                ? "Ahorros iniciales + Donaciones clip viral Radiante"
                : "Ahorros personales iniciales",
            amount: 4500 + bonusCash
          }
        ],
        injury: null,
        recordBook: createInitialVctRecordBook("2027-01-01", 2027),
        recordMilestones: [],
        retired: false,
        lastSavedAt: nowTimeStr()
      };
      const initPot = computeInitialPotRange({
        potTrue: C.player.pot,
        ovr: calcLegendOvr(C.player),
        age: C.player.age,
        seasonsPlayed: 0,
        privateCoachLevel: 0,
        seedKey: `${C.player.username}|${C.player.countryCode}|${C.player.pot}`
      });
      C.player.potEstMin = initPot.potEstMin;
      C.player.potEstMax = initPot.potEstMax;
      C.player.potRevealed = initPot.potRevealed;
      C.player.potScoutTag = initPot.potScoutTag;
      C.player.potOffsetSeed = initPot.potOffsetSeed;

      const initRt = calcSeasonContractRT(C);
      C.contractRatingScore = initRt.rt;
      C.contractStatusLabel = initRt.statusLabel;
      C.contractNote = initRt.note;

      C.saveId = `leg-${fnv1aHash(`${cleanName}|${country.code}|${Date.now()}`).toString(36)}`;
      const initWeekKey = getInstaValWeekKey(C);
      const initSocial = syncSocialGraphRoster(
        createEmptySocialGraph(),
        [],
        C.club.name,
        C.club.teammates,
        initWeekKey,
        false
      );
      C.socialGraph = initSocial.graph;
      C.socialEvents = initSocial.events;
      C.socialBudget = createEmptySocialBudget(initWeekKey);
      C.dayOffState = { lastUsedWeekKey: null, lastPlan: null };
      C.playoffTalkBonus = null;
      C.streaming = createInitialStreamingState(C.player);
      C.instaVal = seedInitialInstaValFeed(C);

      const originObj =
        SCOUTING_ORIGINS.find((o) => o.id === scoutingOrigin) || SCOUTING_ORIGINS[0];
      pushNews(
        C,
        "RANKED",
        `${country.flag} ${cleanName} (${safeAge} años) salta de ${initialRankLabel.split("·")[0].trim()} a ${club.name}`,
        `Identidad ${subCfg.label} (${country.name}) · Origen: ${originObj.title}. ${
          isVisitor
            ? `Inicia directamente en Kickoff CN como equipo Visitor.`
            : `Arranca en el Open Qualifier #1 buscando el boleto LAN y los $100,000 USD del circuito abierto.`
        }`,
        {
          cat: "OFICIAL",
          source: "COBERTURA OPEN QUALIFIER",
          quote: `"Otro talento surgido del servidor que busca hacerse un nombre en el VCT 2027." — VLR.GG Scouting`,
          teams: [club.name],
          hot: true
        }
      );
      const openingWorldNews = generateGlobalLegendNewsBatch(C, db.teams, db.coaches, db.teamMeta, 4);
      prependLegendNews(C, openingWorldNews);

      updateRosterLock(C);
      C.nextMatch = buildOpponentFixture(C, db.teams, db.coaches, db.teamMeta);
      commit(C, { activeTab: "week", viewerOpen: false, viewerPayload: null });
      notify(`Carrera iniciada: ${country.flag} ${cleanName} en ${club.name}`, "success");
    },

    startRealPlayerCareer: (playerId) => {
      const db = useDbStore.getState();
      const C = createRealProLegendCareer(playerId, db.teams, db.coaches, db.teamMeta);
      if (!C) {
        notify("No se pudo localizar el jugador seleccionado en la base de datos.", "error");
        return;
      }

      C.lastSavedAt = nowTimeStr();
      C.cpTable = buildInitialCpTable(C.club, db.teams, db.teamMeta);

      if (C.isFreeAgent) {
        pushNews(
          C,
          "FICHAJE",
          `${C.player.flag} ${C.player.username} entra al mercado VCT 2027 como Agente Libre de impacto inmediato`,
          `Con OVR ${calcLegendOvr(C.player)} y ${C.offers.length} ofertas sobre la mesa antes del Kickoff, la escena entera aguarda su decisión.`,
          {
            cat: "RUMOR",
            source: "MERCADO VCT",
            quote: `"${C.player.username} puede cambiar el techo competitivo de cualquier franquicia en 2027." — VLR.GG Insider`,
            teams: C.offers.slice(0, 2).map((o) => o.clubName),
            hot: true
          }
        );
      } else {
        pushNews(
          C,
          "OFICIAL",
          `${C.player.flag} ${C.player.username} lidera a ${C.club.name} hacia el debut en VCT ${C.club.territory} Kickoff LAN`,
          `${
            C.player.rosterRole === "SIXTH_MAN"
              ? `Inicia la temporada como 6º hombre en ${C.club.name} listo para ganarse la titularidad en LAN.`
              : `Arranca la temporada VCT 2027 directamente en Kickoff LAN defendiendo los colores de ${C.club.name}.`
          }`,
          {
            cat: "OFICIAL",
            source: "VCT OFICIAL",
            quote: `"La temporada 2027 arranca fuerte para ${C.club.name} con ${C.player.username} en el quinteto." — Mesa de Análisis`,
            teams: [C.club.name],
            hot: true
          }
        );
      }

      const openingWorldNews = generateGlobalLegendNewsBatch(C, db.teams, db.coaches, db.teamMeta, 4);
      prependLegendNews(C, openingWorldNews);
      updateRosterLock(C);

      commit(C, {
        activeTab: C.isFreeAgent ? "offers" : "week",
        viewerOpen: false,
        viewerPayload: null
      });
      notify(
        C.isFreeAgent
          ? `Carrera iniciada como Agente Libre: ${C.player.flag} ${C.player.username} (${C.offers.length} ofertas activas)`
          : `Carrera iniciada: ${C.player.flag} ${C.player.username} en ${C.club.name} (Kickoff LAN)`,
        "success"
      );
    },

    setWeeklyTraining: (id) => {
      const cur = get().career;
      if (!cur) return;
      const C = cloneLegendCareer(cur);
      C.weeklyTraining = id;
      commit(C);
    },

    setPreMatchFocus: (id) => {
      const cur = get().career;
      if (!cur) return;
      const C = cloneLegendCareer(cur);
      C.preMatchFocus = id;
      commit(C);
    },

    setPreMatchAgent: (agent) => {
      const cur = get().career;
      if (!cur) return;
      const C = cloneLegendCareer(cur);
      C.preMatchAgent = agent;
      commit(C);
    },

    playNextMatch: (watchLive) => {
      const cur = get().career;
      if (!cur || cur.retired || cur.phase === "OFFSEASON" || cur.eliminatedCurrentSplit) return;
      if (cur.injury && cur.injury.weeksRemaining > 0) {
        notify(
          `Baja médica activa (${cur.injury.name} · ${cur.injury.weeksRemaining} sem. restantes). Avanza tu recuperación o transmite en Modo Streamer.`,
          "warn"
        );
        return;
      }
      const db = useDbStore.getState();
      const fixture =
        cur.nextMatch || buildOpponentFixture(cur, db.teams, db.coaches, db.teamMeta);
      if (!fixture) return;

      if (fixture.phase === "CHAMPIONS") {
        useAudioStore.getState().playChampionsAnthem(cur.season);
      }

      const { series } = simulateSeriesForFixture(cur, fixture);
      const meta = buildLegendMatchMeta(fixture, cur.club.name, cur.season, cur.club.territory);
      const liveRecPreview = previewLegendLiveRecordAlerts(cur, fixture, series, db.teams);
      const payload: LegendViewerPayload = {
        teamA: cur.club.name,
        teamB: fixture.opponentName,
        series,
        label: `${meta.tournamentName} · ${fixture.stageLabel} · ${meta.formatLabel}`,
        meta,
        userTeamIdx: 0,
        fixture,
        preMatchFocus: cur.preMatchFocus,
        liveRecordAlerts: liveRecPreview.liveRecordAlerts,
        preMatchRecordThresholds: liveRecPreview.preMatchRecordThresholds
      };

      if (watchLive) {
        openLegendViewer(payload, true);
      } else {
        finalizeMatchIntoCareer(payload, []);
        const latest = get().career?.lastMatch;
        if (latest) {
          notify(
            `${latest.won ? "Victoria" : "Derrota"} ${latest.scoreStr} vs ${latest.opponentName} · Rating ${latest.userRating} (+${latest.spEarned} SP)`,
            latest.won ? "success" : "warn"
          );
        }
      }
    },

    executeRecessActivity: (activityId) => {
      const cur = get().career;
      if (!cur || !cur.eliminatedCurrentSplit || cur.recessWeeksRemaining <= 0) return;
      const C = cloneLegendCareer(cur);
      const db = useDbStore.getState();
      const p = C.player;

      // Apply baseline weekly salary/expenses first
      if (p.contractType === "PARTNER_PROTECTED") {
        pushFinance(C, `Salario Partner en Receso (${C.club.name})`, Math.round(p.annualSalary / 14));
      } else if (p.contractType === "VISITOR") {
        pushFinance(C, `Estipendio Visitor en Receso`, Math.round(p.annualSalary / 14));
      } else {
        pushFinance(C, "Gastos básicos en Receso", -550);
      }

      if (activityId === "bootcamp") {
        p.skillPoints += 2;
        p.fatigue = clamp(p.fatigue + Math.round(10 * (1 - (p.investments.psychologist || 0) * 0.2)), 0, 100);
        advanceLearningOneStep(C, 2);
        pushNews(
          C,
          "OFICIAL",
          `${p.username} completa semana de Bootcamp Acelerado`,
          `Aprovechó la pausa competitiva para sumar +2 SP y acelerar el doble su aprendizaje de agentes/rol.`
        );
        notify("Bootcamp completado: +2 SP y x2 avance en aprendizaje.", "success");
      } else if (activityId === "ranked_stream") {
        const streamRev = 3200 + (p.investments.brandAgent || 0) * 1200;
        p.hype = clamp(p.hype + 9, 0, 100);
        p.skillPoints += 1;
        p.fatigue = clamp(p.fatigue + 4, 0, 100);
        pushFinance(C, "Ingresos Stream & Grind Radiante en Receso", streamRev);
        advanceLearningOneStep(C, 1);
        pushNews(
          C,
          "RANKED",
          `${p.username} rompe el ladder Radiante en directo`,
          `Mientras observa la LAN desde casa, sus streams recuperan +9 Hype y generan ${fmtMoney(streamRev)}.`
        );
        notify(`Grind & Stream: +9 Hype, +1 SP y ${fmtMoney(streamRev)}.`, "success");
      } else if (activityId === "transfer_showcase") {
        p.reputation = clamp(p.reputation + 4, 0, 100);
        advanceLearningOneStep(C, 1);
        const emergencyOffers = generateLegendOffers(C, db.teams, db.coaches, db.teamMeta, true);
        const existing = new Set(C.offers.map((o) => o.clubName));
        let added = 0;
        emergencyOffers.forEach((off) => {
          if (!existing.has(off.clubName)) {
            C.offers.unshift(off);
            added++;
          }
        });
        pushNews(
          C,
          "SCOUTING",
          `${p.username} se muestra en scrims abiertos de emergencia`,
          added > 0
            ? `${added} club(es) han enviado ofertas urgentes en la pestaña Ofertas & Contratos.`
            : `Varios scouts tomaron nota de tu nivel (+4 Reputación).`
        );
        notify(
          added > 0
            ? `Escaparate exitoso: recibiste ${added} oferta(s) de emergencia en Ofertas & Contratos.`
            : "Escaparate completado (+4 Reputación).",
          "success"
        );
      } else if (activityId === "mental_reset") {
        p.fatigue = clamp(p.fatigue - 28, 0, 100);
        p.morale = clamp(p.morale + 14, 15, 100);
        p.coachTrust = clamp(p.coachTrust + 4, 0, 100);
        advanceLearningOneStep(C, 1);
        notify("Reset mental completado: -28 Fatiga y +14 Moral.", "success");
      }

      C.recessWeeksRemaining -= 1;
      C.stepInSeason += 1;
      tickCpTableRivals(C, C.phase);

      // When recess ends, transition to the next active phase!
      if (C.recessWeeksRemaining <= 0) {
        C.eliminatedCurrentSplit = false;
        if (C.phase === "OQ2" || C.phase === "QUAL_PLAYOFFS") {
          C.phase = "PLAYINS_C1";
          C.phaseMatchIndex = 0;
          C.phaseWins = 0;
          C.phaseLosses = 0;
          C.phaseLog.PLAYINS_C1 = {
            phase: "PLAYINS_C1",
            status: "ACTIVE",
            note: "Nueva oportunidad: Play-Ins de Cup 1"
          };
          C.nextMatch = buildOpponentFixture(C, db.teams, db.coaches, db.teamMeta);
        } else if (C.phase === "PLAYINS_C1") {
          C.phase = "PLAYINS_C2";
          C.phaseMatchIndex = 0;
          C.phaseWins = 0;
          C.phaseLosses = 0;
          C.phaseLog.PLAYINS_C2 = {
            phase: "PLAYINS_C2",
            status: "ACTIVE",
            note: "Última oportunidad: Play-Ins de Cup 2"
          };
          C.nextMatch = buildOpponentFixture(C, db.teams, db.coaches, db.teamMeta);
        } else {
          // Eliminated in PLAYINS_C2 -> move to OFFSEASON
          C.phaseLog.CHAMPIONS = { phase: "CHAMPIONS", status: "SKIPPED", note: "No clasificado al Mundial" };
          enterOffseason(C);
        }
        updateRosterLock(C);
      }

      const recessWorldNews = generateGlobalLegendNewsBatch(C, db.teams, db.coaches, db.teamMeta, 2);
      prependLegendNews(C, recessWorldNews);

      const recessInj = maybeTriggerFatigueInjury(C, "Sobrecarga durante semana de receso");
      evaluateLegendAchievements(C);
      commit(C);
      if (recessInj) {
        notify(
          `¡LESIÓN POR FATIGA 100%! ${recessInj.name} (${recessInj.weeksRemaining} sem.) · Modo Streamer habilitado durante tu recuperación.`,
          "warn"
        );
      }
    },

    advanceInjuryRecoveryWeek: () => {
      const cur = get().career;
      if (!cur || cur.retired || !cur.injury || cur.injury.weeksRemaining <= 0) return;
      const C = cloneLegendCareer(cur);
      const db = useDbStore.getState();
      const p = C.player;
      const physioLvl = p.investments.physiotherapist || 0;

      // Baseline weekly contract & passive legacy income during medical leave
      if (p.contractType === "PARTNER_PROTECTED") {
        pushFinance(C, `Salario Partner en Baja Médica (${C.club.name})`, Math.round(p.annualSalary / 14));
      } else if (p.contractType === "VISITOR") {
        pushFinance(C, `Estipendio Visitor en Baja Médica`, Math.round(p.annualSalary / 14));
      } else {
        pushFinance(C, "Gastos médicos y recuperación Open", -450);
      }
      if (C.streaming?.creatorBrand) {
        pushFinance(
          C,
          `Contrato Creador Tier 1 (${C.streaming.creatorBrand.orgName})`,
          Math.round(C.streaming.creatorBrand.monthlySalary / 2)
        );
      }
      if ((p.investments.ownAcademy || 0) > 0) {
        pushFinance(C, `Regalías Academia VCT Propia`, p.investments.ownAcademy * 14000);
      }
      if ((p.investments.openClubStake || 0) > 0) {
        pushFinance(C, `Dividendos Equipo Open Circuit`, p.investments.openClubStake * 22000);
      }
      if ((p.investments.peripheralBrand || 0) > 0) {
        pushFinance(C, `Regalías Marca de Periféricos Pro`, p.investments.peripheralBrand * 18000);
      }

      const fatigueHeal = 32 + physioLvl * 9;
      p.fatigue = clamp(p.fatigue - fatigueHeal, 0, 100);
      p.morale = clamp(p.morale + 7, 15, 100);
      advanceLearningOneStep(C, 1);

      C.stepInSeason += 1;
      C.injury!.weeksRemaining -= 1;

      const healed = C.injury!.weeksRemaining <= 0;
      const injuryName = C.injury!.name;
      if (healed) {
        C.injury = null;
        p.fatigue = clamp(p.fatigue, 0, 22);
        p.morale = clamp(p.morale + 8, 15, 100);
        pushNews(
          C,
          "OFICIAL",
          `ALTA MÉDICA: ${p.username} se recupera de ${injuryName} y vuelve al quinteto de ${C.club.name}`,
          `Tras completar su rehabilitación física y mantener el ritmo con su comunidad en directo, ${p.username} recibe luz verde para competir oficialmente.`,
          {
            cat: "OFICIAL",
            source: "PARTE MÉDICO VCT",
            quote: `"Vuelvo más fresco que nunca. Gracias a todos los que me acompañaron en los streams durante la baja." — ${p.username}`,
            teams: [C.club.name],
            hot: true
          }
        );
      }

      const recoveryNews = generateGlobalLegendNewsBatch(C, db.teams, db.coaches, db.teamMeta, 2);
      prependLegendNews(C, recoveryNews);
      commit(C);

      notify(
        healed
          ? `¡Alta médica confirmada! ${p.username} ya está listo para competir.`
          : `Semana de recuperación completada (-${fatigueHeal} Fatiga). Restan ${C.injury?.weeksRemaining} semana(s) · Nuevo directo disponible en Modo Streamer.`,
        healed ? "success" : "info"
      );
    },

    runStreamActivity: (activityId) => {
      const cur = get().career;
      if (!cur || cur.retired) return;
      const db = useDbStore.getState();
      const avail = getStreamAvailability(cur, Object.keys(db.teams));
      if (!avail.available) {
        notify(avail.reason, "warn");
        return;
      }
      if (activityId === "watchparty" && !avail.isWatchpartyAvailable) {
        notify("No hay torneo LAN o internacional activo para Watchparty en este momento.", "warn");
        return;
      }
      if (activityId === "ranked_grind" && avail.blocksRankedGrind) {
        notify(
          `El cuerpo médico prohíbe Grind de Ranked durante ${cur.injury?.name}. Elige Watchparty o Stream Chill / Q&A.`,
          "warn"
        );
        return;
      }

      const C = cloneLegendCareer(cur);
      const p = C.player;
      const res = executeStreamActivity(C, activityId, Object.keys(db.teams));
      C.streaming = res.nextStreaming;

      const physioLvl = p.investments.physiotherapist || 0;
      const fatAdjusted =
        res.fatigueDelta > 0
          ? Math.round(res.fatigueDelta * Math.max(0.4, 1 - physioLvl * 0.16))
          : res.fatigueDelta;

      p.fatigue = clamp(p.fatigue + fatAdjusted, 0, 100);
      p.morale = clamp(p.morale + res.moraleDelta, 15, 100);
      p.hype = clamp(p.hype + res.hypeDelta, 0, 100);
      p.reputation = clamp(p.reputation + res.reputationDelta, 0, 100);
      p.coachTrust = clamp(p.coachTrust + res.coachTrustDelta, 0, 100);
      if (res.spDelta > 0) p.skillPoints += res.spDelta;

      if (res.revenue > 0) {
        pushFinance(C, `Stream (${res.nextStreaming.history[0]?.title || activityId})`, res.revenue);
      }

      prependLegendNews(C, [res.newsItem]);
      if (C.instaVal) {
        const lastLog = res.nextStreaming.history[0];
        C.instaVal = pushInstaValPost(C.instaVal, {
          kind: "stream",
          authorRef: buildUserAuthorRef(C),
          preferredTemplates:
            activityId === "watchparty"
              ? ["stream_watchparty"]
              : activityId === "ranked_grind"
                ? ["stream_ranked_clip"]
                : ["stream_chill_qa"],
          ctx: {
            season: C.season,
            phaseLabel: getPhaseMeta(C.phase, C.season, C.club.territory).short,
            weekKey: getInstaValWeekKey(C),
            clubName: C.isFreeAgent ? undefined : C.club.name,
            clubColor: C.isFreeAgent ? undefined : C.club.color,
            agentName: C.preMatchAgent || C.player._agentPool[0] || "Jett",
            viewers: lastLog?.peakViewers,
            hype: p.hype
          }
        });
      }
      const streamInj =
        activityId === "ranked_grind"
          ? maybeTriggerFatigueInjury(C, "Maratón extrema de Ranked Radiante en directo")
          : null;

      evaluateLegendAchievements(C);
      commit(C);
      notify(res.summaryToast, res.newsItem.cat === "DRAMA" ? "warn" : "success");
      if (res.newCreatorOffer) {
        notify(
          `¡NUEVA OFERTA DE CREADOR TIER 1! ${res.newCreatorOffer.orgName} te ofrece $${res.newCreatorOffer.monthlySalary.toLocaleString("en-US")}/mes en paralelo.`,
          "success"
        );
      }
      if (streamInj) {
        notify(
          `¡LESIÓN POR FATIGA 100%! ${streamInj.name} (${streamInj.weeksRemaining} sem.) por exceso de horas en directo.`,
          "warn"
        );
      }
    },

    acceptCreatorOffer: (offerId) => {
      const cur = get().career;
      if (!cur || cur.retired) return;
      const C = cloneLegendCareer(cur);
      C.streaming = ensureStreamingState(C);
      const offer = C.streaming.creatorOffers.find((o) => o.id === offerId);
      if (!offer) return;

      C.streaming.creatorBrand = {
        orgName: offer.orgName,
        orgCode: offer.orgCode,
        orgColor: offer.orgColor,
        monthlySalary: offer.monthlySalary,
        signedSeason: C.season,
        seasonsLeft: offer.seasons,
        followerBoostPct: offer.followerBoostPct,
        hypeBonus: offer.hypeBonus
      };
      C.streaming.creatorOffers = C.streaming.creatorOffers.filter((o) => o.id !== offerId);
      C.streaming.streamHype = clamp(C.streaming.streamHype + 15, 0, 100);
      C.player.hype = clamp(C.player.hype + 10, 0, 100);
      C.player.reputation = clamp(C.player.reputation + 8, 0, 100);
      pushFinance(C, `Prima firma Creador Tier 1 (${offer.orgName})`, offer.monthlySalary);

      pushNews(
        C,
        "FICHAJE",
        `OFICIAL: ${C.player.username} firma como Creador de Contenido paralelo con ${offer.orgName}`,
        `Sin dejar su carrera competitiva en ${C.club.name}, ${C.player.username} suma un acuerdo de marca con ${offer.orgName} ($${offer.monthlySalary.toLocaleString("en-US")}/mes + ${offer.followerBoostPct}% alcance en directos).`,
        {
          cat: "OFICIAL",
          source: "TWITCH / MERCADO CREATOR",
          teams: [C.club.name, offer.orgName],
          hot: true
        }
      );

      const unlocked = evaluateLegendAchievements(C);
      commit(C);
      VCTSound.sponsorSign();
      notify(`¡Acuerdo firmado con ${offer.orgName} como Creador Tier 1 paralelo!`, "success");
      if (unlocked.length) {
        const firstAch = LEGEND_ACHIEVEMENTS_CATALOG.find((a) => a.id === unlocked[0]);
        if (firstAch) notify(`Logro Leyenda desbloqueado: ${firstAch.title}`, "success");
      }
    },

    rejectCreatorOffer: (offerId) => {
      const cur = get().career;
      if (!cur) return;
      const C = cloneLegendCareer(cur);
      C.streaming = ensureStreamingState(C);
      C.streaming.creatorOffers = C.streaming.creatorOffers.filter((o) => o.id !== offerId);
      commit(C);
      notify("Oferta de creador rechazada.", "info");
    },

    endCreatorContract: () => {
      const cur = get().career;
      if (!cur?.streaming?.creatorBrand) return;
      const orgName = cur.streaming.creatorBrand.orgName;
      const C = cloneLegendCareer(cur);
      C.streaming = ensureStreamingState(C);
      C.streaming.creatorBrand = null;
      commit(C);
      notify(`Finalizaste tu contrato paralelo de creador con ${orgName}.`, "info");
    },

    startNextSeason: () => {
      const cur = get().career;
      if (!cur || cur.phase !== "OFFSEASON") return;
      if (cur.isFreeAgent) {
        notify(
          "Eres Agente Libre: firma una oferta o acepta el respaldo de Circuito Abierto en la pestaña Contratos antes de iniciar la nueva temporada.",
          "warn"
        );
        set({ activeTab: "offers" });
        return;
      }
      if (cur.pendingRenewalOffer) {
        notify(
          "Tienes una oferta de renovación pendiente en la pestaña Contratos. Acéptala o recházala antes de arrancar la temporada.",
          "warn"
        );
        set({ activeTab: "offers" });
        return;
      }
      const C = cloneLegendCareer(cur);
      const db = useDbStore.getState();
      const p = C.player;

      const wasPotRevealed = Boolean(p.potRevealed);
      C.season += 1;
      C.stepInSeason = 1;
      p.age += 1;
      p.fatigue = clamp(p.fatigue - 40, 0, 20);
      p.morale = clamp(p.morale + 10, 50, 100);
      p.seasonMaps = 0;
      p.seasonKills = 0;
      p.seasonDeaths = 0;
      p.seasonAssists = 0;
      p.seasonAcsSum = 0;
      p.seasonRatingSum = 0;
      p.seasonMvps = 0;
      C.seasonSeriesWins = 0;
      C.seasonSeriesLosses = 0;
      C.offseasonTryoutsLeft = 3;
      if (C.recordBook) resetRecordBookSeasonBests(C.recordBook);

      if (p.contractSeasonsLeft <= 0) p.contractSeasonsLeft = 1;
      p.contractEndSeason = getContractEndSeason(C.season, p.contractSeasonsLeft);

      // Refine / reveal hidden POT with new age & completed seasons
      const refinedPot = refineLegendPotRange({
        player: p,
        ovr: calcLegendOvr(p),
        seasonsPlayed: C.seasonHistory.length,
        privateCoachLevel: p.investments.privateCoach || 0
      });
      p.potEstMin = refinedPot.potEstMin;
      p.potEstMax = refinedPot.potEstMax;
      p.potRevealed = refinedPot.potRevealed;
      p.potScoutTag = refinedPot.potScoutTag;
      p.potOffsetSeed = refinedPot.potOffsetSeed;

      // Clear injury on offseason break & tick parallel creator contract
      C.injury = null;
      C.streaming = ensureStreamingState(C);
      if (C.streaming.creatorBrand) {
        C.streaming.creatorBrand.seasonsLeft -= 1;
        if (C.streaming.creatorBrand.seasonsLeft <= 0) {
          pushNews(
            C,
            "OFICIAL",
            `Finaliza el acuerdo de Creador de ${p.username} con ${C.streaming.creatorBrand.orgName}`,
            `Tu canal queda libre para negociar un nuevo contrato de Creador Tier 1 en la temporada ${C.season}.`
          );
          C.streaming.creatorBrand = null;
        }
      }

      // Rotate career-local Map Pool & annual seasonal Meta Patch (NEVER touches useDbStore!)
      const rot = rotateActiveMapPool(C.activeMapPool, 2);
      C.activeMapPool = rot.activePool;
      const nextMetaPatch = rollNextSeasonMetaPatch(C.season, C.activeMetaPatch?.id);
      C.activeMetaPatch = nextMetaPatch;

      // Reset season flags
      C.club.championshipPoints = 0;
      C.qualifiedToMasters1 = false;
      C.qualifiedToMasters2 = false;
      C.partnerDroppedToPlayIns = false;
      C.eliminatedCurrentSplit = false;
      C.recessWeeksRemaining = 0;
      C.pendingSeasonRecap = null;
      C.openPayoutsEarned = { kickoffOrCup: false, masters: false, champions: false };

      const isDirectKickoff = C.club.tier === "PARTNER" || C.club.tier === "VISITOR_CN";
      C.phase = isDirectKickoff ? "KICKOFF" : "OQ1";
      C.phaseMatchIndex = 0;
      C.phaseWins = 0;
      C.phaseLosses = 0;
      C.phaseLog = createInitialPhaseLog(C.club.tier, C.season);
      C.cpTable = buildInitialCpTable(C.club, db.teams, db.teamMeta);
      updateRosterLock(C);
      C.nextMatch = buildOpponentFixture(C, db.teams, db.coaches, db.teamMeta);

      const freshRt = calcSeasonContractRT(C);
      C.contractRatingScore = freshRt.rt;
      C.contractStatusLabel = freshRt.statusLabel;
      C.contractNote = freshRt.note;

      const newVenues = getSeasonVenues(C.season);
      if (C.instaVal) {
        C.instaVal = generateAmbientProPost(C, C.instaVal);
      }
      const metaPatchLine =
        nextMetaPatch.id !== "baseline_2027"
          ? ` ${nextMetaPatch.versionLabel}: ${nextMetaPatch.title}.`
          : "";
      pushNews(
        C,
        "OFICIAL",
        `Arranca la Temporada VCT ${C.season} · ${nextMetaPatch.id !== "baseline_2027" ? nextMetaPatch.shortLabel : `Sedes: ${newVenues.masters1.city}, ${newVenues.masters2.city} y ${newVenues.champions.city}`}`,
        `Rotación de Map Pool: salen ${rot.outMaps.join(" y ")}, entran ${rot.inMaps.join(" y ")}.${metaPatchLine} Gira internacional ${C.season}: Masters 1 en ${newVenues.masters1.city} (${newVenues.masters1.arena}), Masters 2 en ${newVenues.masters2.city} y Champions en ${newVenues.champions.city}. ${
          isDirectKickoff
            ? `${C.club.name} debuta directamente en el Kickoff LAN.`
            : `${C.club.name} inicia su camino en el Open Qualifier #1.`
        }`,
        {
          cat: "OFICIAL",
          source: "VCT OFICIAL",
          quote: `"${nextMetaPatch.headlineQuote}" — Mesa de Casters`,
          teams: [C.club.name],
          hot: true
        }
      );
      const newSeasonWorldNews = generateGlobalLegendNewsBatch(C, db.teams, db.coaches, db.teamMeta, 3);
      prependLegendNews(C, newSeasonWorldNews);

      commit(C, { activeTab: "week" });
      notify(
        !wasPotRevealed && p.potRevealed && C.originMode !== "real_pro"
          ? `Temporada ${C.season} iniciada · ¡Potencial real revelado: ${p.pot} (${p.potScoutTag})!`
          : `Temporada ${C.season} iniciada · ${nextMetaPatch.versionLabel}: ${nextMetaPatch.shortLabel}.`,
        "success"
      );
    },

    spendSkillPoint: (stat) => {
      const cur = get().career;
      if (!cur || cur.retired) return;
      const C = cloneLegendCareer(cur);
      const p = C.player;
      const curVal = p[stat];
      const isRealPro = C.originMode === "real_pro";
      const maxStat = getLegendStatCap(C.originMode, p.pot);
      if (curVal >= maxStat) {
        notify(
          isRealPro
            ? `${stat.toUpperCase()} ya alcanzó el máximo absoluto (99).`
            : p.potRevealed
              ? `${stat.toUpperCase()} ya alcanzó el tope de tu Potencial (${maxStat}).`
              : `${stat.toUpperCase()} alcanzó tu techo actual de desarrollo.`,
          "warn"
        );
        return;
      }
      const cost = calcStatUpgradeCost(curVal);
      if (p.skillPoints < cost) {
        notify(`Necesitas ${cost} SP para subir ${stat.toUpperCase()} (tienes ${p.skillPoints} SP).`, "error");
        return;
      }
      const prevOvr = calcLegendOvr(p);
      p.skillPoints -= cost;
      p[stat] = curVal + 1;
      p.deltas[stat] = (p.deltas[stat] || 0) + 1;
      const newOvr = calcLegendOvr(p);
      if (newOvr > p.pot) p.pot = newOvr;

      const wasRevealed = Boolean(p.potRevealed);
      if (isRealPro) {
        p.potRevealed = true;
        p.potEstMin = 99;
        p.potEstMax = 99;
        p.potScoutTag = "Dinámico · Sin límite (crece por rendimiento)";
      } else {
        const refined = refineLegendPotRange({
          player: p,
          ovr: newOvr,
          seasonsPlayed: C.seasonHistory.length,
          privateCoachLevel: p.investments.privateCoach || 0
        });
        p.potEstMin = refined.potEstMin;
        p.potEstMax = refined.potEstMax;
        p.potRevealed = refined.potRevealed;
        p.potScoutTag = refined.potScoutTag;
        p.potOffsetSeed = refined.potOffsetSeed;
      }

      evaluateLegendAchievements(C);
      commit(C);
      VCTSound.ovrUp();
      notify(
        newOvr > prevOvr
          ? `${stat.toUpperCase()} subió a ${p[stat]} (-${cost} SP) · ¡Nuevo OVR ${newOvr}!`
          : !isRealPro && !wasRevealed && p.potRevealed
            ? `${stat.toUpperCase()} subió a ${p[stat]} (-${cost} SP) · ¡Potencial confirmado: ${p.pot}!`
            : `${stat.toUpperCase()} subió a ${p[stat]} (-${cost} SP).`,
        "success"
      );
    },

    startLearning: (type, target) => {
      const cur = get().career;
      if (!cur || cur.retired) return;
      const C = cloneLegendCareer(cur);
      const p = C.player;

      if (type === "agent" && !AGENTS[target]) return;
      const coachDiscount = (p.investments.privateCoach || 0) >= 2 ? 1 : 0;
      const baseSteps = type === "role" ? 4 : target === "Hush" ? 4 : 3;
      const total = Math.max(2, baseSteps - coachDiscount);

      p.learning = { type, target, done: 0, total };
      commit(C);
      notify(`Aprendizaje iniciado: ${target} (${total} pasos de entrenamiento).`, "info");
    },

    cancelLearning: () => {
      const cur = get().career;
      if (!cur || !cur.player.learning) return;
      const C = cloneLegendCareer(cur);
      C.player.learning = null;
      commit(C);
    },

    buyInvestment: (key) => {
      const cur = get().career;
      if (!cur || cur.retired) return;
      const cfg = PERSONAL_INVESTMENTS.find((i) => i.key === key);
      if (!cfg) return;
      const C = cloneLegendCareer(cur);
      const p = C.player;
      const curLvl = p.investments[key] || 0;
      if (curLvl >= 3) return;
      const cost = cfg.costs[curLvl];
      if (p.balance < cost) {
        notify(`Necesitas ${fmtMoney(cost)} en tu patrimonio para mejorar ${cfg.title}.`, "error");
        return;
      }
      const nextLvl = curLvl + 1;
      const labelBought = cfg.levelLabels[curLvl];
      pushFinance(C, `Inversión personal: ${cfg.title} (${labelBought})`, -cost);
      p.investments[key] = nextLvl;
      p.morale = clamp(p.morale + 4, 15, 100);

      let extraNote = "";
      if (key === "residence") {
        p.conf = clamp(p.conf + 2, 50, 99);
        p.deltas.conf = (p.deltas.conf || 0) + 2;
        p.morale = clamp(p.morale + 4, 15, 100);
        p.reputation = clamp(p.reputation + 4, 0, 100);
        extraNote = " · +2 Confianza (CNF) permanente y +8 Moral";
        pushNews(
          C,
          "OFICIAL",
          `${p.username} invierte fuera del servidor y adquiere ${labelBought}`,
          `Tras consolidar sus ganancias competitivas en ${C.club.name}, ${p.username} asegura estabilidad patrimonial (${labelBought}) y eleva su confianza personal.`,
          {
            cat: "OFICIAL",
            source: "VCT ESTILO DE VIDA",
            teams: [C.club.name],
            hot: false
          }
        );
      } else if (key === "lifestyle") {
        p.hype = clamp(p.hype + 6, 0, 100);
        p.reputation = clamp(p.reputation + 5, 0, 100);
        p.morale = clamp(p.morale + 2, 15, 100);
        extraNote = " · +6 Hype y +5 Reputación";
      } else if (key === "psychologist" && nextLvl === 3) {
        p.conf = clamp(p.conf + 1, 50, 99);
        p.deltas.conf = (p.deltas.conf || 0) + 1;
        extraNote = " · +1 Confianza (CNF) permanente";
      } else if (key === "mediaAdvisor") {
        p.reputation = clamp(p.reputation + 3, 0, 100);
        extraNote =
          nextLvl >= 2
            ? " · Respuesta PR Élite desbloqueada en Entrevistas MVP"
            : " · Consejos activos en Entrevistas MVP";
      } else if (key === "physiotherapist") {
        p.fatigue = clamp(p.fatigue - 10, 0, 100);
        extraNote = " · -10 Fatiga inmediata y recuperaciones más rápidas";
      } else if (key === "ownAcademy") {
        p.reputation = clamp(p.reputation + 10, 0, 100);
        p.coachTrust = clamp(p.coachTrust + 6, 0, 100);
        if (nextLvl === 3) {
          p.igl = clamp(p.igl + 1, 50, 99);
          p.util = clamp(p.util + 1, 50, 99);
          p.deltas.igl = (p.deltas.igl || 0) + 1;
          p.deltas.util = (p.deltas.util || 0) + 1;
        }
        extraNote =
          nextLvl === 3
            ? " · +10 Rep +1 IGL y +1 UTI permanentes +$42k/fase"
            : ` · +10 Reputación y +$${(nextLvl * 14000).toLocaleString("en-US")}/fase`;
        pushNews(
          C,
          "OFICIAL",
          `${p.username} expande su legado: inaugura ${labelBought}`,
          `Con una inversión de ${fmtMoney(cost)}, ${p.username} impulsa el desarrollo de jóvenes talentos de ${C.player.territory} y consolida su imperio fuera del servidor.`,
          {
            cat: "OFICIAL",
            source: "ESPORTS BUSINESS",
            teams: [C.club.name],
            hot: true
          }
        );
      } else if (key === "openClubStake") {
        p.hype = clamp(p.hype + 12, 0, 100);
        p.reputation = clamp(p.reputation + 8, 0, 100);
        extraNote = ` · +12 Hype +8 Rep y +$${(nextLvl * 22000).toLocaleString("en-US")}/fase`;
        pushNews(
          C,
          "OFICIAL",
          `${p.username} se convierte en ${labelBought} del Circuito Abierto`,
          `Invirtiendo ${fmtMoney(cost)} de su fortuna competitiva, ${p.username} respalda a una escuadra independiente del Open Circuit para impulsar la siguiente ola de talentos.`,
          {
            cat: "OFICIAL",
            source: "ESPORTS BUSINESS",
            teams: [C.club.name],
            hot: true
          }
        );
      } else if (key === "peripheralBrand") {
        p.hype = clamp(p.hype + 10, 0, 100);
        p.reputation = clamp(p.reputation + 6, 0, 100);
        if (nextLvl === 3) {
          p.aim = clamp(p.aim + 1, 50, 99);
          p.conf = clamp(p.conf + 1, 50, 99);
          p.deltas.aim = (p.deltas.aim || 0) + 1;
          p.deltas.conf = (p.deltas.conf || 0) + 1;
        }
        extraNote =
          nextLvl === 3
            ? " · +1 AIM y +1 CNF permanentes · +66% ingresos de Stream"
            : ` · +${nextLvl * 22}% ingresos/seguidores en Modo Streamer`;
        pushNews(
          C,
          "OFICIAL",
          `${p.username} lanza ${labelBought}: hardware oficial en el mercado global`,
          `Su marca propia de periféricos esports agota stock en minutos (${fmtMoney(cost)} invertidos) y dispara el alcance comercial de sus directos.`,
          {
            cat: "OFICIAL",
            source: "HARDWARE & MEDIA",
            teams: [C.club.name],
            hot: true
          }
        );
      }

      if (key === "privateCoach") {
        const wasRevealed = Boolean(p.potRevealed);
        const refined = refineLegendPotRange({
          player: p,
          ovr: calcLegendOvr(p),
          seasonsPlayed: C.seasonHistory.length,
          privateCoachLevel: nextLvl
        });
        p.potEstMin = refined.potEstMin;
        p.potEstMax = refined.potEstMax;
        p.potRevealed = refined.potRevealed;
        p.potScoutTag = refined.potScoutTag;
        p.potOffsetSeed = refined.potOffsetSeed;
        extraNote =
          !wasRevealed && refined.potRevealed
            ? ` · ¡Potencial revelado: ${p.pot}!`
            : !refined.potRevealed
              ? ` · Evaluación afinada: ${refined.potEstMin}–${refined.potEstMax}?`
              : "";
      }

      if (
        C.instaVal &&
        (key === "residence" ||
          key === "lifestyle" ||
          key === "ownAcademy" ||
          key === "openClubStake" ||
          key === "peripheralBrand")
      ) {
        C.instaVal = pushInstaValPost(C.instaVal, {
          kind: "lifestyle",
          authorRef: buildUserAuthorRef(C),
          preferredTemplates: ["lifestyle_upgrade"],
          ctx: {
            season: C.season,
            phaseLabel: getPhaseMeta(C.phase, C.season, C.club.territory).short,
            weekKey: getInstaValWeekKey(C),
            clubName: C.isFreeAgent ? undefined : C.club.name,
            clubColor: C.isFreeAgent ? undefined : C.club.color,
            customTag: labelBought,
            hype: p.hype
          }
        });
      }

      evaluateLegendAchievements(C);
      commit(C);
      notify(`${cfg.title} → Nv.${nextLvl} (${labelBought})${extraNote}.`, "success");
    },

    resolveDilemma: (optionId) => {
      const cur = get().career;
      if (!cur?.pendingDilemma) return;
      const C = cloneLegendCareer(cur);
      const dilemmaTitle = C.pendingDilemma!.title;
      const opt = C.pendingDilemma!.options.find((o) => o.id === optionId);
      if (!opt) return;
      const p = C.player;

      if (opt.morale) p.morale = clamp(p.morale + opt.morale, 15, 100);
      if (opt.fatigue) p.fatigue = clamp(p.fatigue + opt.fatigue, 0, 100);
      if (opt.hype) p.hype = clamp(p.hype + opt.hype, 0, 100);
      if (opt.coachTrust) p.coachTrust = clamp(p.coachTrust + opt.coachTrust, 0, 100);
      if (opt.reputation) p.reputation = clamp(p.reputation + opt.reputation, 0, 100);
      if (opt.sp) p.skillPoints += opt.sp;
      if (opt.balance) pushFinance(C, `Evento: ${dilemmaTitle}`, opt.balance);

      C.pendingDilemma = null;
      const dilemmaInj = maybeTriggerFatigueInjury(C, `Sobrecarga tras evento: ${dilemmaTitle}`);
      commit(C);
      notify(`Decisión aplicada: ${opt.label}`, "info");
      if (dilemmaInj) {
        notify(
          `¡LESIÓN POR FATIGA 100%! ${dilemmaInj.name} (${dilemmaInj.weeksRemaining} sem.) · Modo Streamer habilitado durante tu recuperación.`,
          "warn"
        );
      }
    },

    answerMvpInterview: (optionId) => {
      const cur = get().career;
      if (!cur?.pendingMvpInterview) return;
      const C = cloneLegendCareer(cur);
      const p = C.player;
      const prompt = C.pendingMvpInterview!;
      const mediaLvl = p.investments.mediaAdvisor || 0;
      const res = resolveMvpInterviewChoice(prompt, optionId, p.username, C.club.name, mediaLvl);

      p.morale = clamp(p.morale + res.moraleDelta, 15, 100);
      p.hype = clamp(p.hype + res.hypeDelta, 0, 100);
      p.reputation = clamp(p.reputation + res.reputationDelta, 0, 100);
      p.coachTrust = clamp(p.coachTrust + res.coachTrustDelta, 0, 100);
      if (res.confDelta > 0) {
        const cap = getLegendStatCap(C.originMode, p.pot);
        if (p.conf < cap) {
          p.conf = clamp(p.conf + res.confDelta, 50, cap);
          p.deltas.conf = (p.deltas.conf || 0) + res.confDelta;
        }
      }
      if (res.fineAmount > 0) {
        pushFinance(C, "Multa disciplinaria Riot PR (Entrevista MVP)", -res.fineAmount);
      }

      C.mvpInterviewsCompleted = (C.mvpInterviewsCompleted || 0) + 1;
      C.pendingMvpInterview = null;

      pushNews(C, res.newsCat === "DRAMA" ? "DRAMA" : "OFICIAL", res.newsHeadline, res.newsBody, {
        cat: res.newsCat,
        source: prompt.outlet,
        quote: res.newsQuote,
        teams: [C.club.name, prompt.opponentName],
        hot: res.isBacklash || res.chosen.tone === "CONFIADO" || res.chosen.tone === "PR_ELITE"
      });

      const unlocked = evaluateLegendAchievements(C);
      commit(C);
      notify(res.summaryText, res.isBacklash ? "warn" : "success");
      if (unlocked.length) {
        const firstAch = LEGEND_ACHIEVEMENTS_CATALOG.find((a) => a.id === unlocked[0]);
        if (firstAch) notify(`Logro Leyenda desbloqueado: ${firstAch.title}`, "success");
      }
    },

    dismissMvpInterview: () => {
      const cur = get().career;
      if (!cur?.pendingMvpInterview) return;
      const C = cloneLegendCareer(cur);
      C.pendingMvpInterview = null;
      commit(C);
    },

    dismissSeasonRecap: () => {
      const cur = get().career;
      if (!cur?.pendingSeasonRecap) return;
      const C = cloneLegendCareer(cur);
      C.pendingSeasonRecap = null;
      commit(C);
    },

    openSeasonRecap: (season) => {
      const cur = get().career;
      if (!cur) return;
      const found = (cur.seasonRecaps || []).find((r) => r.season === season);
      if (!found) return;
      const C = cloneLegendCareer(cur);
      C.pendingSeasonRecap = found;
      commit(C);
    },

    acceptOffer: (offerId) => {
      const cur = get().career;
      if (!cur || cur.retired) return;
      if (cur.rosterLocked) {
        notify(cur.rosterLockReason || "Roster Lock activo: no puedes cambiar de equipo en medio de una LAN.", "error");
        return;
      }
      const offer = cur.offers.find((o) => o.id === offerId);
      if (!offer) return;
      if (!offer.residencyOk) {
        notify(`Bloqueado por regla 3/5: ${offer.residencyNote}`, "error");
        return;
      }

      const C = cloneLegendCareer(cur);
      const db = useDbStore.getState();
      const prevClub = C.club.name;
      const wasInitialPreKickoffFA =
        Boolean(cur.isFreeAgent) &&
        cur.stepInSeason <= 1 &&
        cur.player.seasonMaps === 0 &&
        cur.phase !== "OFFSEASON";

      // Build new isolated club state
      if (offer.tier === "PARTNER" && db.teams[offer.clubName]) {
        const meta = db.teamMeta[offer.clubName];
        const clonedMates = assignPartnerClubTeammatesForTransfer(
          db.teams[offer.clubName],
          meta?.reg || offer.territory,
          C.player.role,
          C.player.username,
          C.realPlayerId || C.player.id
        );
        const clonedCoach: Coach = db.coaches[offer.clubName]
          ? { ...db.coaches[offer.clubName] }
          : { n: "Head Coach", macro: 86, micro: 85, adapt: 85, dev: 85, disc: 86 };

        C.club = {
          name: offer.clubName,
          code: offer.clubCode,
          color: offer.clubColor,
          territory: offer.territory,
          tier: "PARTNER",
          trainingQuality: 9.2,
          coach: clonedCoach,
          teammates: clonedMates,
          championshipPoints: Math.max(0, Math.floor(C.club.championshipPoints * 0.5)),
          continuityCount: 4
        };
      } else {
        const seed =
          OPEN_CIRCUIT_CLUBS.find((c) => c.name === offer.clubName) || OPEN_CIRCUIT_CLUBS[0];
        C.club = {
          name: seed.name,
          code: seed.code,
          color: seed.color,
          territory: seed.territory,
          subregionId: seed.subregionId,
          tier: seed.tier,
          trainingQuality: seed.trainingQuality,
          coach: {
            n: seed.coachName,
            macro: 82,
            micro: 82,
            adapt: 81,
            dev: 83,
            disc: 82
          },
          teammates: generateOpenSquadTeammates(seed, C.player.role, C.player.username),
          championshipPoints: 0,
          continuityCount: 4
        };
      }

      C.player.contractType = offer.contractType;
      C.player.annualSalary = offer.annualSalary;
      C.player.contractSeasonsLeft = offer.contractYears;
      C.player.contractEndSeason = getContractEndSeason(
        C.phase === "OFFSEASON" ? C.season + 1 : C.season,
        offer.contractYears
      );
      C.player.rosterRole = offer.rosterRole;
      C.player.coachTrust = 70;
      C.player.morale = clamp(C.player.morale + 10, 20, 100);
      C.player.hype = clamp(C.player.hype + (offer.tier === "PARTNER" ? 12 : 4), 0, 100);
      C.isFreeAgent = false;
      C.freeAgentReason = undefined;
      C.pendingRenewalOffer = null;
      C.offers = C.offers.filter((o) => o.id !== offer.id);

      // Signing bonus on Partner contracts
      if (offer.tier === "PARTNER") {
        const signBonus = Math.round(offer.annualSalary * 0.15);
        pushFinance(C, `Prima de fichaje Partner (${offer.clubName})`, signBonus);
      }

      // Pre-Kickoff Free Agent debut: route cleanly to KICKOFF (Partner/Visitor) or OQ1 (Open/GC)
      if (wasInitialPreKickoffFA) {
        const directKickoff = offer.tier === "PARTNER" || offer.tier === "VISITOR_CN";
        C.phase = directKickoff ? "KICKOFF" : "OQ1";
        C.phaseMatchIndex = 0;
        C.phaseLog = createInitialPhaseLog(offer.tier, C.season);
        C.eliminatedCurrentSplit = false;
        C.recessWeeksRemaining = 0;
      }

      // If switching during eliminated recess to an active Partner club, end recess cleanly into next Play-In/Kickoff
      if (C.eliminatedCurrentSplit && offer.tier === "PARTNER") {
        C.eliminatedCurrentSplit = false;
        C.recessWeeksRemaining = 0;
        if (C.phase === "OQ2" || C.phase === "QUAL_PLAYOFFS") {
          C.phase = "KICKOFF";
          C.phaseLog.KICKOFF = { phase: "KICKOFF", status: "ACTIVE", note: "Fichado por Partner para Kickoff LAN" };
        } else if (C.phase === "PLAYINS_C1") {
          C.phase = "CUP_1";
          C.phaseLog.CUP_1 = { phase: "CUP_1", status: "ACTIVE", note: "Fichaje de emergencia para Cup 1 LAN" };
        } else if (C.phase === "PLAYINS_C2") {
          C.phase = "CUP_2";
          C.phaseLog.CUP_2 = { phase: "CUP_2", status: "ACTIVE", note: "Fichaje de emergencia para Cup 2 LAN" };
        }
        C.phaseMatchIndex = 0;
      }

      C.cpTable = buildInitialCpTable(C.club, db.teams, db.teamMeta);
      updateRosterLock(C);
      C.nextMatch =
        C.phase === "OFFSEASON" || C.eliminatedCurrentSplit
          ? null
          : buildOpponentFixture(C, db.teams, db.coaches, db.teamMeta);

      const newRt = calcSeasonContractRT(C);
      C.contractRatingScore = newRt.rt;
      C.contractStatusLabel = newRt.statusLabel;
      C.contractNote = newRt.note;

      C.playoffTalkBonus = null;
      const transferSync = syncSocialGraphRoster(
        C.socialGraph,
        C.socialEvents,
        C.club.name,
        C.club.teammates,
        getInstaValWeekKey(C),
        false
      );
      C.socialGraph = transferSync.graph;
      C.socialEvents = transferSync.events;

      if (C.instaVal) {
        C.instaVal = pushInstaValPost(C.instaVal, {
          kind: "contract",
          authorRef: buildUserAuthorRef(C),
          preferredTemplates: ["contract_signed"],
          ctx: {
            season: C.season,
            phaseLabel: getPhaseMeta(C.phase, C.season, C.club.territory).short,
            weekKey: getInstaValWeekKey(C),
            clubName: C.club.name,
            clubColor: C.club.color,
            contractSeasons: offer.contractYears,
            salary: offer.annualSalary,
            hype: C.player.hype
          },
          bypassWeeklyCap: true,
          saveId: C.saveId
        });
      }

      pushNews(
        C,
        "FICHAJE",
        prevClub === "Agencia Libre"
          ? `OFICIAL: ${C.player.flag} ${C.player.username} sale de la Agencia Libre y firma por ${C.club.name}`
          : `OFICIAL: ${C.player.flag} ${C.player.username} deja ${prevClub} y firma por ${C.club.name}`,
        offer.tier === "PARTNER"
          ? `Contrato Partner protegido de ${fmtMoney(offer.annualSalary)}/año (${offer.rosterRole}). ${offer.residencyNote}.`
          : `Nuevo proyecto en ${C.club.territory} (${offer.tier}).`,
        {
          cat: "OFICIAL",
          source: "MERCADO VCT",
          teams:
            prevClub && prevClub !== "Agencia Libre" && prevClub !== C.club.name
              ? [C.club.name, prevClub]
              : [C.club.name],
          hot: offer.tier === "PARTNER"
        }
      );

      evaluateLegendAchievements(C);
      commit(C, wasInitialPreKickoffFA ? { activeTab: "week" } : undefined);
      notify(`¡Fichado por ${C.club.name}!`, "success");
    },

    acceptRenewalOffer: () => {
      const cur = get().career;
      if (!cur || cur.retired || !cur.pendingRenewalOffer) return;
      const C = cloneLegendCareer(cur);
      const ren = C.pendingRenewalOffer!;
      C.player.annualSalary = ren.proposedSalary;
      C.player.contractSeasonsLeft = ren.proposedSeasons;
      C.player.contractEndSeason = getContractEndSeason(C.season + 1, ren.proposedSeasons);
      C.player.rosterRole = ren.rosterRole;
      C.player.morale = clamp(C.player.morale + 8, 20, 100);
      C.player.coachTrust = clamp(C.player.coachTrust + 6, 0, 100);
      C.pendingRenewalOffer = null;
      C.isFreeAgent = false;
      C.freeAgentReason = undefined;

      if (C.instaVal) {
        C.instaVal = pushInstaValPost(C.instaVal, {
          kind: "contract",
          authorRef: buildUserAuthorRef(C),
          preferredTemplates: ["contract_renewed"],
          ctx: {
            season: C.season,
            phaseLabel: "Off-Season",
            weekKey: getInstaValWeekKey(C),
            clubName: C.club.name,
            clubColor: C.club.color,
            contractSeasons: ren.proposedSeasons,
            salary: ren.proposedSalary,
            hype: C.player.hype
          },
          bypassWeeklyCap: true
        });
      }

      pushNews(
        C,
        "FICHAJE",
        `OFICIAL: ${C.player.username} renueva con ${C.club.name} hasta T${C.player.contractEndSeason}`,
        `Acuerdo cerrado por ${ren.proposedSeasons} temporada(s) con salario de ${fmtMoney(ren.proposedSalary)}/año.`,
        {
          cat: "OFICIAL",
          source: "MERCADO VCT",
          teams: [C.club.name],
          hot: ren.proposedSalary > ren.previousSalary
        }
      );

      commit(C);
      notify(
        `Renovación firmada con ${C.club.name} (${ren.proposedSeasons}T · ${fmtMoney(ren.proposedSalary)}/año).`,
        "success"
      );
    },

    declineRenewalOffer: () => {
      const cur = get().career;
      if (!cur || cur.retired || !cur.pendingRenewalOffer) return;
      const C = cloneLegendCareer(cur);
      const prevClub = C.club.name;
      C.pendingRenewalOffer = null;
      C.isFreeAgent = true;
      C.freeAgentReason = `Rechazaste la renovación con ${prevClub} para explorar la Agencia Libre.`;
      C.player.reputation = clamp(C.player.reputation - 4, 0, 100);
      C.player.morale = clamp(C.player.morale - 3, 15, 100);
      C.offers = C.offers.map((o, idx) => ({
        ...o,
        annualSalary: applyFreeAgentMarketDiscount(o.annualSalary, C.season + idx * 5)
      }));
      C.offers = ensureFallbackOffer(C);
      if (typeof C.offseasonTryoutsLeft !== "number") C.offseasonTryoutsLeft = 3;

      C.playoffTalkBonus = null;
      const faDeclineSync = syncSocialGraphRoster(
        C.socialGraph,
        C.socialEvents,
        prevClub,
        [],
        getInstaValWeekKey(C),
        true
      );
      C.socialGraph = faDeclineSync.graph;
      C.socialEvents = faDeclineSync.events;

      if (C.instaVal) {
        C.instaVal = pushInstaValPost(C.instaVal, {
          kind: "contract",
          authorRef: buildUserAuthorRef(C),
          preferredTemplates: ["contract_free_agent"],
          ctx: {
            season: C.season,
            phaseLabel: "Off-Season",
            weekKey: getInstaValWeekKey(C),
            clubName: prevClub,
            clubColor: C.club.color,
            hype: C.player.hype
          },
          bypassWeeklyCap: true,
          saveId: C.saveId
        });
      }

      pushNews(
        C,
        "FICHAJE",
        `${C.player.username} rechaza renovar con ${prevClub} y sale a Agencia Libre`,
        `La decisión es definitiva: entra al mercado con ${C.offseasonTryoutsLeft} Tryouts disponibles y respaldo de Circuito Abierto.`,
        {
          cat: "RUMOR",
          source: "MERCADO VCT",
          teams: [prevClub],
          hot: true
        }
      );

      commit(C);
      notify(`Saliste a Agencia Libre (-4 Rep, -3 Moral). Usa tus Tryouts o elige una oferta.`, "warn");
    },

    acceptOpenCircuitOffer: () => {
      const cur = get().career;
      if (!cur || cur.retired) return;
      const ensured = ensureFallbackOffer(cur);
      const openOffer = ensured.find(
        (o) => o.tier === "OPEN" || o.tier === "GAME_CHANGERS" || o.tier === "VISITOR_CN"
      );
      if (!openOffer) return;
      if (!cur.offers.some((o) => o.id === openOffer.id)) {
        const C = cloneLegendCareer(cur);
        C.offers = ensured;
        commit(C);
      }
      get().acceptOffer(openOffer.id);
    },

    requestPartnerTryout: (clubName) => {
      const cur = get().career;
      if (!cur || cur.retired) return;
      if (cur.rosterLocked) {
        notify("Roster Lock activo: espera a cerrar el torneo actual para solicitar pruebas.", "warn");
        return;
      }
      const isOffseasonFA = cur.phase === "OFFSEASON" && Boolean(cur.isFreeAgent);
      if (isOffseasonFA) {
        const left = cur.offseasonTryoutsLeft ?? 3;
        if (left <= 0) {
          notify(
            "Ya usaste tus 3 Tryouts del Off-Season. Acepta una de tus ofertas activas o el respaldo de Circuito Abierto.",
            "warn"
          );
          return;
        }
      } else if (cur.tryoutCooldownSteps > 0) {
        notify(`Debes esperar ${cur.tryoutCooldownSteps} semana(s) antes de solicitar otra prueba.`, "warn");
        return;
      }
      const db = useDbStore.getState();
      const roster = db.teams[clubName];
      const meta = db.teamMeta[clubName];
      if (!roster || !meta) return;

      const C = cloneLegendCareer(cur);
      const ovr = calcLegendOvr(C.player);
      const clubOvr = calcClubAvgOvr(roster, db.coaches[clubName]);
      const res = checkResidencyCompliance(C.player.territory, meta.reg, meta.reg === "CHINA" ? 1 : 0);

      if (isOffseasonFA) {
        C.offseasonTryoutsLeft = Math.max(0, (C.offseasonTryoutsLeft ?? 3) - 1);
      } else {
        C.tryoutCooldownSteps = 2;
      }
      if (!res.ok) {
        commit(C);
        notify(`${clubName} rechazó la prueba por regla 3/5 de residencia.`, "error");
        return;
      }

      const score = ovr + C.player.hype * 0.14 + C.player.reputation * 0.12 - clubOvr;
      if (score >= 12) {
        const brandMult = 1 + (C.player.investments.brandAgent || 0) * 0.12;
        const role = ovr >= clubOvr + 1 ? "STAR" : ovr >= clubOvr - 4 ? "STARTER" : "SIXTH_MAN";
        const baseSalary = Math.max(
          PARTNER_MIN_SALARY,
          Math.round(((PARTNER_MIN_SALARY + Math.max(0, ovr - 78) * 14000) * brandMult) / 1000) * 1000
        );
        const salary = isOffseasonFA
          ? Math.max(PARTNER_MIN_SALARY, applyFreeAgentMarketDiscount(baseSalary, C.season + clubName.length))
          : baseSalary;
        const newOffer: LegendContractOffer = {
          id: `OFF-TRY-${clubName}-${Date.now().toString(36)}`,
          clubName,
          clubCode: meta.code,
          clubColor: meta.color,
          territory: meta.reg,
          tier: "PARTNER",
          clubOvr,
          annualSalary: salary,
          contractType: "PARTNER_PROTECTED",
          contractYears: isOffseasonFA ? 1 : 2,
          rosterRole: role,
          isEmergency: false,
          residencyOk: true,
          residencyNote: res.note,
          reason: `Superaste con éxito las pruebas privadas (Tryouts) de ${clubName}.`,
          expiresInSteps: 4
        };
        C.offers = [newOffer, ...C.offers.filter((o) => o.clubName !== clubName)];
        pushNews(
          C,
          "SCOUTING",
          `${C.player.username} deslumbra en los tryouts de ${clubName}`,
          `La franquicia Partner ha puesto sobre la mesa una oferta de ${fmtMoney(salary)}/año.`
        );
        commit(C);
        notify(`¡Prueba superada! ${clubName} te envió una oferta oficial.`, "success");
      } else {
        pushNews(
          C,
          "SCOUTING",
          `${clubName} descarta por ahora el fichaje de ${C.player.username}`,
          `El cuerpo técnico pide más rodaje y OVR cercano a ${Math.round(clubOvr - 3)} para abrir espacio en la plantilla.`
        );
        commit(C);
        notify(
          `${clubName} agradeció tu prueba pero busca un perfil con mayor OVR/Hype (tu OVR: ${ovr}, club: ${clubOvr}).`,
          "warn"
        );
      }
    },

    toggleInstaValLike: (postId) => {
      const cur = get().career;
      if (!cur || !cur.instaVal || cur.retired) return;
      const C = cloneLegendCareer(cur);
      const weekKey = getInstaValWeekKey(C);
      const res = applyInstaValLike(C.instaVal!, postId, weekKey);
      C.instaVal = res.nextState;

      let budget = syncSocialBudget(C.socialBudget, weekKey);
      if (res.deltas.hype) {
        const budgeted = applyBudgetedMoraleHype(budget, 0, res.deltas.hype);
        budget = budgeted.nextBudget;
        if (budgeted.hype) C.player.hype = clamp(C.player.hype + budgeted.hype, 0, 100);
      }
      if (res.socialActor) {
        const actorRes = applyActorSocialDelta({
          graph: C.socialGraph || createEmptySocialGraph(),
          budget,
          events: C.socialEvents || [],
          playerId: res.socialActor.playerId,
          displayName: res.socialActor.displayName,
          clubName: res.socialActor.clubName,
          isTeammate: res.socialActor.isTeammate,
          relationHint: res.socialActor.relationHint,
          requestedDelta: res.socialActor.delta,
          weekKey,
          eventType: "instaval_like",
          reason: res.socialActor.reason
        });
        C.socialGraph = actorRes.graph;
        budget = actorRes.budget;
        C.socialEvents = actorRes.events;
      }
      C.socialBudget = budget;
      commit(C);
      if (res.rewarded) notify(res.summary, "success");
    },

    replyToInstaValPost: (postId, tone, variantIndex = 0) => {
      const cur = get().career;
      if (!cur || !cur.instaVal || cur.retired) return;
      const C = cloneLegendCareer(cur);
      const weekKey = getInstaValWeekKey(C);
      const res = applyInstaValReply({
        state: C.instaVal!,
        postId,
        tone,
        variantIndex,
        weekKey,
        career: C
      });
      C.instaVal = res.nextState;

      const p = C.player;
      let budget = syncSocialBudget(C.socialBudget, weekKey);
      const budgeted = applyBudgetedMoraleHype(budget, res.deltas.morale, res.deltas.hype);
      budget = budgeted.nextBudget;

      if (budgeted.hype) p.hype = clamp(p.hype + budgeted.hype, 0, 100);
      if (res.deltas.reputation) p.reputation = clamp(p.reputation + res.deltas.reputation, 0, 100);
      if (budgeted.morale) p.morale = clamp(p.morale + budgeted.morale, 15, 100);
      if (res.deltas.coachTrust) p.coachTrust = clamp(p.coachTrust + res.deltas.coachTrust, 0, 100);
      if (res.deltas.conf) {
        const cap = getLegendStatCap(C.originMode, p.pot);
        p.conf = clamp(p.conf + res.deltas.conf, 40, cap);
      }

      if (res.socialActor) {
        const actorRes = applyActorSocialDelta({
          graph: C.socialGraph || createEmptySocialGraph(),
          budget,
          events: C.socialEvents || [],
          playerId: res.socialActor.playerId,
          displayName: res.socialActor.displayName,
          clubName: res.socialActor.clubName,
          isTeammate: res.socialActor.isTeammate,
          relationHint: res.socialActor.relationHint,
          requestedDelta: res.socialActor.delta,
          weekKey,
          eventType: "instaval_reply",
          reason: res.socialActor.reason
        });
        C.socialGraph = actorRes.graph;
        budget = actorRes.budget;
        C.socialEvents = actorRes.events;
      }
      C.socialBudget = budget;
      commit(C);
      notify(res.summary, res.rewarded ? "success" : "info");
    },

    createManualInstaValPost: ({ category, caption, tagged }) => {
      const cur = get().career;
      if (!cur || !cur.instaVal || cur.retired) {
        return { ok: false, error: "Carrera no disponible." };
      }
      const C = cloneLegendCareer(cur);
      const weekKey = getInstaValWeekKey(C);
      const created = createManualInstaValPost({
        career: C,
        state: C.instaVal!,
        category,
        caption,
        tagged
      });
      if (!created.ok) {
        return created;
      }
      const res = created.result;
      C.instaVal = res.nextState;

      const p = C.player;
      let budget = syncSocialBudget(C.socialBudget, weekKey);
      const budgeted = applyBudgetedMoraleHype(budget, res.deltas.morale, res.deltas.hype);
      budget = budgeted.nextBudget;
      if (budgeted.hype) p.hype = clamp(p.hype + budgeted.hype, 0, 100);
      if (res.deltas.reputation) p.reputation = clamp(p.reputation + res.deltas.reputation, 0, 100);
      if (budgeted.morale) p.morale = clamp(p.morale + budgeted.morale, 15, 100);
      if (res.deltas.conf) {
        const cap = getLegendStatCap(C.originMode, p.pot);
        p.conf = clamp(p.conf + res.deltas.conf, 40, cap);
      }

      if (res.socialActor) {
        const actorRes = applyActorSocialDelta({
          graph: C.socialGraph || createEmptySocialGraph(),
          budget,
          events: C.socialEvents || [],
          playerId: res.socialActor.playerId,
          displayName: res.socialActor.displayName,
          clubName: res.socialActor.clubName,
          isTeammate: res.socialActor.isTeammate,
          relationHint: res.socialActor.relationHint,
          requestedDelta: res.socialActor.delta,
          weekKey,
          eventType: "instaval_post",
          reason: res.socialActor.reason
        });
        C.socialGraph = actorRes.graph;
        budget = actorRes.budget;
        C.socialEvents = actorRes.events;
      }
      C.socialBudget = budget;
      commit(C);
      notify(res.summary, res.rewarded ? "success" : "info");
      return { ok: true };
    },

    executeDayOff: (planId) => {
      const cur = get().career;
      if (!cur || cur.retired) return;
      if (cur.injury && cur.injury.weeksRemaining > 0) {
        notify(
          `Día libre en pausa por baja médica (${cur.injury.name}). Avanza tu recuperación médica primero.`,
          "warn"
        );
        return;
      }
      const weekKey = getInstaValWeekKey(cur);
      if (cur.dayOffState?.lastUsedWeekKey === weekKey) {
        notify("Ya aprovechaste tu actividad de Día Libre esta semana.", "info");
        return;
      }

      const C = cloneLegendCareer(cur);
      const p = C.player;
      let budget = syncSocialBudget(C.socialBudget, weekKey);
      let graph = C.socialGraph || createEmptySocialGraph();
      let events = C.socialEvents || [];
      let summary = "";

      const cfg = BALANCE_CONFIG.dayOff;

      if (planId === "team_dinner" && !C.isFreeAgent && C.club.teammates.length > 0) {
        const b = applyBudgetedMoraleHype(budget, cfg.teamDinnerMorale, 1);
        budget = b.nextBudget;
        p.morale = clamp(p.morale + b.morale, 15, 100);
        p.hype = clamp(p.hype + b.hype, 0, 100);
        p.fatigue = clamp(p.fatigue + cfg.teamDinnerFatigue, 0, 100);

        const seed = fnv1aHash(`${C.saveId || p.username}|dinner|${weekKey}`);
        const featured = C.club.teammates[seed % C.club.teammates.length];
        for (const tm of C.club.teammates) {
          const ar = applyActorSocialDelta({
            graph,
            budget,
            events,
            playerId: makeStablePlayerId(tm.n),
            displayName: tm.n,
            clubName: C.club.name,
            isTeammate: true,
            relationHint: "AMIGO",
            requestedDelta: cfg.teamDinnerAffinity,
            weekKey,
            eventType: "day_off",
            reason: `Cena / salida del roster de ${C.club.name} en el día libre.`,
            overrideWeeklyCap: cfg.teamDinnerAffinity
          });
          graph = ar.graph;
          budget = ar.budget;
          events = ar.events;
        }
        summary = `Cena con el roster de ${C.club.name}: +${cfg.teamDinnerAffinity} Afinidad grupal, ${b.morale >= 0 ? "+" : ""}${b.morale} Moral, ${cfg.teamDinnerFatigue} Fatiga.`;

        if (C.instaVal) {
          C.instaVal = pushInstaValPost(C.instaVal, {
            kind: "social",
            authorRef: buildUserAuthorRef(C),
            preferredTemplates: ["social_team_dinner", "social_cafe_squad"],
            ctx: {
              season: C.season,
              phaseLabel: getPhaseMeta(C.phase, C.season, C.club.territory).short,
              weekKey,
              clubName: C.club.name,
              clubColor: C.club.color,
              companionName: featured.n,
              companionId: makeStablePlayerId(featured.n),
              companionClub: C.club.name,
              activityTag: "Cena del Roster",
              hype: p.hype
            },
            bypassWeeklyCap: true,
            saveId: C.saveId
          });
        }
      } else if (planId === "rival_duo" || planId === "fa_pro_train") {
        const pro = pickProForDayOff(C);
        const b = applyBudgetedMoraleHype(budget, 2, cfg.rivalDuoHype);
        budget = b.nextBudget;
        p.morale = clamp(p.morale + b.morale, 15, 100);
        p.hype = clamp(p.hype + b.hype, 0, 100);
        p.fatigue = clamp(p.fatigue + cfg.rivalDuoFatigue, 0, 100);

        const ar = applyActorSocialDelta({
          graph,
          budget,
          events,
          playerId: pro.playerId,
          displayName: pro.displayName,
          clubName: pro.clubName,
          isTeammate: false,
          relationHint: "AMIGO",
          requestedDelta: cfg.rivalDuoIntensity,
          weekKey,
          eventType: "day_off",
          reason: `Duo nocturno / café fuera del servidor con ${pro.displayName} (${pro.clubName}).`
        });
        graph = ar.graph;
        budget = ar.budget;
        events = ar.events;
        summary = `Juntada y duo con ${pro.displayName} (${pro.clubName}): +${b.hype} Hype, +${ar.appliedDelta} Vínculo pro, ${cfg.rivalDuoFatigue} Fatiga.`;

        if (C.instaVal) {
          C.instaVal = pushInstaValPost(C.instaVal, {
            kind: "social",
            authorRef: buildUserAuthorRef(C),
            preferredTemplates: ["social_rival_hangout"],
            ctx: {
              season: C.season,
              phaseLabel: getPhaseMeta(C.phase, C.season, C.club.territory).short,
              weekKey,
              clubName: C.isFreeAgent ? undefined : C.club.name,
              clubColor: C.isFreeAgent ? undefined : C.club.color,
              companionName: pro.displayName,
              companionId: pro.playerId,
              companionClub: pro.clubName,
              activityTag: "Duo con Pro VCT",
              hype: p.hype
            },
            bypassWeeklyCap: true,
            saveId: C.saveId
          });
        }
      } else if (planId === "coach_coffee" && !C.isFreeAgent) {
        const b = applyBudgetedMoraleHype(budget, cfg.coachCoffeeMorale, 0);
        budget = b.nextBudget;
        p.morale = clamp(p.morale + b.morale, 15, 100);
        p.coachTrust = clamp(p.coachTrust + cfg.coachCoffeeTrust, 0, 100);
        p.fatigue = clamp(p.fatigue - 4, 0, 100);
        events = appendSocialEvent(events, {
          type: "day_off",
          actorIds: ["coach"],
          weekKey,
          delta: cfg.coachCoffeeTrust,
          reason: `Café táctico en día libre con ${C.club.coach.n}.`
        });
        summary = `Café táctico con ${C.club.coach.n}: +${cfg.coachCoffeeTrust} Confianza Coach, +${b.morale} Moral, -4 Fatiga.`;
      } else if (planId === "fa_agent_call") {
        const b = applyBudgetedMoraleHype(budget, 3, 0);
        budget = b.nextBudget;
        p.morale = clamp(p.morale + b.morale, 15, 100);
        p.reputation = clamp(p.reputation + 3, 0, 100);
        summary = "Reunión estratégica con tu representante: +3 Reputación, +3 Moral.";
      } else {
        // personal_rest
        const b = applyBudgetedMoraleHype(budget, cfg.personalRestMorale, 0);
        budget = b.nextBudget;
        p.morale = clamp(p.morale + b.morale, 15, 100);
        p.fatigue = clamp(p.fatigue + cfg.personalRestFatigue, 0, 100);
        summary = `Desconexión total: ${cfg.personalRestFatigue} Fatiga, +${b.morale} Moral.`;

        if (C.instaVal) {
          C.instaVal = pushInstaValPost(C.instaVal, {
            kind: "social",
            authorRef: buildUserAuthorRef(C),
            preferredTemplates: ["social_city_walk"],
            ctx: {
              season: C.season,
              phaseLabel: getPhaseMeta(C.phase, C.season, C.club.territory).short,
              weekKey,
              clubName: C.isFreeAgent ? undefined : C.club.name,
              clubColor: C.isFreeAgent ? undefined : C.club.color,
              activityTag: "Día Libre",
              hype: p.hype
            },
            bypassWeeklyCap: true,
            saveId: C.saveId
          });
        }
      }

      C.socialGraph = graph;
      C.socialBudget = budget;
      C.socialEvents = events;
      C.dayOffState = {
        lastUsedWeekKey: weekKey,
        lastPlan: planId,
        lastSummary: summary
      };
      commit(C);
      notify(summary, "success");
    },

    deliverPlayoffTalk: (approach) => {
      const cur = get().career;
      if (!cur || cur.retired || !isPlayoffTalkEligible(cur) || !cur.nextMatch) return;
      if (cur.playoffTalkBonus && cur.playoffTalkBonus.appliedMatchId === cur.nextMatch.id) {
        notify("Ya diste la charla de vestuario para esta serie.", "info");
        return;
      }

      const C = cloneLegendCareer(cur);
      const weekKey = getInstaValWeekKey(C);
      const res = evaluatePlayoffTalk(C, approach);
      C.playoffTalkBonus = res;

      let budget = syncSocialBudget(C.socialBudget, weekKey);
      const b = applyBudgetedMoraleHype(budget, res.moraleBoost, res.matchMod > 0 ? 1 : 0);
      budget = b.nextBudget;
      C.player.morale = clamp(C.player.morale + b.morale, 15, 100);
      C.player.hype = clamp(C.player.hype + b.hype, 0, 100);
      C.socialBudget = budget;
      C.socialEvents = appendSocialEvent(C.socialEvents || [], {
        type: "playoff_talk",
        actorIds: C.club.teammates.map((t) => makeStablePlayerId(t.n)),
        weekKey,
        delta: Math.round(res.matchMod * 1000),
        reason: `${res.label} antes de vs ${C.nextMatch!.opponentName}: ${res.outcomeText}`
      });

      commit(C);
      notify(`${res.label}: ${res.outcomeText}`, res.matchMod >= 0 ? "success" : "warn");
    },

    closeViewer: () => {
      clearLegendLiveTimer();
      const st = get();
      if (st.viewerPayload && !st.viewerMatchCommitted) {
        finalizeMatchIntoCareer(st.viewerPayload, st.viewerDecisionOutcomes);
      }
      set({
        viewerOpen: false,
        viewerAutoPlaying: false,
        viewerDecisionPrompt: null
      });
    },

    stepViewerRound: () => {
      clearLegendLiveTimer();
      set({ viewerAutoPlaying: false });
      advanceViewerRound();
    },

    toggleViewerAutoPlay: () => {
      const st = get();
      if (!st.viewerOpen || st.viewerLiveFinished || st.viewerDecisionPrompt) return;
      if (st.viewerAutoPlaying) {
        clearLegendLiveTimer();
        set({ viewerAutoPlaying: false });
      } else {
        set({ viewerAutoPlaying: true });
        if (advanceViewerRound()) {
          legendLiveTimer = window.setInterval(() => {
            if (!advanceViewerRound()) get().stopViewerLive();
          }, 340);
        }
      }
    },

    stopViewerLive: () => {
      clearLegendLiveTimer();
      set({ viewerAutoPlaying: false });
    },

    selectViewerTab: (tab) => set({ viewerActiveTab: tab }),

    chooseLiveDecision: (optionId) => {
      const st = get();
      const prompt = st.viewerDecisionPrompt;
      const payload = st.viewerPayload;
      const career = st.career;
      if (!prompt || !payload || !career) return;

      const resolved = resolveLivePlayerDecision(prompt, optionId, career.player);
      const series = payload.series;
      const curMapIdx = st.viewerLiveMapIdx;
      const curMap = series.maps[curMapIdx];
      const shown = st.viewerLiveShown;

      if (curMap && shown > 0 && shown < curMap.rounds.length) {
        const userTeamInput = buildUserTeamInputForEngine(career);
        const oppTeamInput: TeamInput = {
          name: payload.fixture.opponentName,
          players: payload.fixture.opponentPlayers.map((p) => ({ ...p })),
          coach: { ...payload.fixture.opponentCoach }
        };

        const resimMap = resimulateMapFromCheckpoint(
          curMap,
          shown,
          payload.userTeamIdx,
          resolved.directive
        );

        const nextMaps = [...series.maps];
        nextMaps[curMapIdx] = resimMap;

        // Recompute series tally & resimulate subsequent maps if series length changes
        const need = Math.ceil(series.format / 2);
        let wA = 0;
        let wB = 0;
        const trimmedMaps: MatchResult[] = [];
        for (let i = 0; i < nextMaps.length; i++) {
          if (wA >= need || wB >= need) break;
          trimmedMaps.push(nextMaps[i]);
          if (nextMaps[i].sc[0] > nextMaps[i].sc[1]) wA++;
          else wB++;
        }
        let cursor = trimmedMaps.length;
        while (wA < need && wB < need && cursor < series.vetoData.scheduledMaps.length) {
          const liveCareer = get().career;
          const liveMetaPatch = liveCareer
            ? resolveCareerMetaPatch(liveCareer.season, liveCareer.activeMetaPatch)
            : null;
          const extraMap = simMatch(userTeamInput, oppTeamInput, series.vetoData.scheduledMaps[cursor], {
            metaPatch: liveMetaPatch
          });
          trimmedMaps.push(extraMap);
          if (extraMap.sc[0] > extraMap.sc[1]) wA++;
          else wB++;
          cursor++;
        }

        const nextSeries: SeriesResult = {
          ...series,
          maps: trimmedMaps,
          seriesScore: [wA, wB],
          revealedMaps: trimmedMaps.length
        };

        const outcome: LegendDecisionOutcome = {
          roundNumber: prompt.roundNumber,
          mapIndex: prompt.mapIndex,
          optionLabel: resolved.optionLabel,
          success: resolved.success,
          narrative: resolved.narrative,
          coachTrustDelta: resolved.coachTrustDelta,
          hypeDelta: resolved.hypeDelta
        };

        const refreshedRecPreview = previewLegendLiveRecordAlerts(
          career,
          payload.fixture,
          nextSeries,
          useDbStore.getState().teams
        );
        set({
          viewerPayload: {
            ...payload,
            series: nextSeries,
            liveRecordAlerts: refreshedRecPreview.liveRecordAlerts,
            preMatchRecordThresholds: refreshedRecPreview.preMatchRecordThresholds
          },
          viewerDecisionPrompt: null,
          viewerDecisionOutcomes: [...st.viewerDecisionOutcomes, outcome],
          viewerAutoPlaying: true
        });
        notify(resolved.narrative, resolved.success ? "success" : "warn");

        if (advanceViewerRound()) {
          legendLiveTimer = window.setInterval(() => {
            if (!advanceViewerRound()) get().stopViewerLive();
          }, 340);
        }
      } else {
        set({ viewerDecisionPrompt: null });
      }
    },

    getSaveJsonString: () => {
      const C = get().career;
      if (!C) return null;
      const payload: LegendSavePayload = {
        format: "vct-sim-legend-save",
        version: 1,
        exportedAt: new Date().toISOString(),
        career: C
      };
      return JSON.stringify(payload, null, 2);
    },

    exportSave: () => {
      const C = get().career;
      const raw = get().getSaveJsonString();
      if (!C || !raw) return;
      const blob = new Blob([raw], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const slug = C.player.username.replace(/[^a-z0-9]/gi, "").toLowerCase() || "leyenda";
      const a = document.createElement("a");
      a.href = url;
      a.download = `vct-leyenda-${slug}-T${C.season}.json`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },

    importSave: (rawJson) => {
      if (!rawJson || typeof rawJson !== "object") {
        return { ok: false, err: "Archivo JSON vacío o inválido." };
      }
      const parsed = rawJson as Partial<LegendSavePayload> & Partial<LegendCareerState>;
      const data = (parsed.career ?? parsed) as Partial<LegendCareerState>;
      if (!data?.player?.username || !data?.club?.name) {
        return { ok: false, err: "El JSON no corresponde a una partida válida de Modo Leyenda." };
      }
      const hydrated = hydrateLegendCareer(data as LegendCareerState);
      commit(hydrated, {
        activeTab: "week",
        viewerOpen: false,
        viewerPayload: null,
        viewerDecisionPrompt: null
      });
      return {
        ok: true,
        summary: `Carrera cargada: ${hydrated.player.flag} ${hydrated.player.username} (${hydrated.club.name}, T${hydrated.season}).`
      };
    },

    retireCareer: () => {
      const cur = get().career;
      if (!cur) return;
      useUiStore.getState().openConfirm({
        title: `Retirar a ${cur.player.username}`,
        message: `¿Confirmas el retiro oficial de ${cur.player.username} tras ${cur.player.careerMaps} mapas disputados? Podrás ver tu resumen histórico de legado.`,
        confirmLabel: "Confirmar Retiro",
        onConfirm: () => {
          const latest = get().career;
          if (!latest) return;
          const C = cloneLegendCareer(latest);
          C.retired = true;
          commit(C);
        }
      });
    },

    resetCareer: () => {
      clearLegendLiveTimer();
      persistLegendCareer(null);
      set({
        career: null,
        activeTab: "week",
        viewerOpen: false,
        viewerPayload: null,
        viewerDecisionPrompt: null
      });
    }
  };
});

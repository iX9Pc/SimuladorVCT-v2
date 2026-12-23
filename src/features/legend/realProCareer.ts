import {
  DEFAULT_ACTIVE_MAPS,
  HUSH_MASTERY,
  buildRealProCatalog,
  createInitialVctRecordBook,
  getPlayerActiveWorldRecords
} from "../../core/index.ts";
import type { Coach, Player, TeamMeta } from "../../core/index.ts";
import { fnv1aHash } from "../../core/balanceConfig.ts";
import { LEGEND_COUNTRIES, PARTNER_MIN_SALARY } from "./constants.ts";
import { calcSeasonContractRT, getContractEndSeason } from "./legendContracts.ts";
import {
  buildOpponentFixture,
  calcClubAvgOvr,
  calcLegendOvr,
  clamp,
  cloneDbRosterIsolated,
  createInitialPhaseLog,
  evaluateLegendAchievements,
  generateInitialRealFreeAgentOffers
} from "./legendHelpers.ts";
import { getInstaValWeekKey, seedInitialInstaValFeed } from "./legendInstaVal.ts";
import { CURRENT_LEGEND_SAVE_VERSION } from "./legendMigrations.ts";
import { computeInitialPotRange } from "./legendPot.ts";
import {
  createEmptySocialBudget,
  createEmptySocialGraph,
  syncSocialGraphRoster
} from "./legendSocialGraph.ts";
import { createInitialStreamingState } from "./legendStreamer.ts";
import type {
  LegendCareerState,
  LegendClubState,
  LegendPhaseId,
  LegendRosterRole
} from "./types.ts";

/**
 * Pure builder for starting a Legend Mode career as any of the 183 real pros
 * (165 Partner players from data/teams.json + 18 real Free Agents).
 * Zero clones across teammates and opponents; Partner pros debut directly in KICKOFF;
 * Free Agents start pre-Kickoff with 3–5 immediate calibrated offers.
 */
export function createRealProLegendCareer(
  playerId: string,
  dbTeams: Record<string, Player[]>,
  dbCoaches: Record<string, Coach>,
  dbMeta: Record<string, TeamMeta>,
  nowTimestamp = Date.now()
): LegendCareerState | null {
  const catalog = buildRealProCatalog(dbTeams, dbMeta);
  const normId = playerId.trim().toLowerCase();
  const pro =
    catalog.find((e) => e.playerId === normId) ||
    catalog.find((e) => e.n.toLowerCase() === normId);
  if (!pro) return null;

  const country =
    LEGEND_COUNTRIES.find((c) => c.code === pro.countryCode) ||
    LEGEND_COUNTRIES.find((c) => c.territory === pro.territory) ||
    LEGEND_COUNTRIES[0];

  const isFreeAgent = pro.source === "free_agent" || !pro.clubName || !dbTeams[pro.clubName];
  const hushInit = HUSH_MASTERY[pro.n] ?? 0;

  let club: LegendClubState;
  let rosterRole: LegendRosterRole = "STARTER";
  let annualSalary = 0;
  let contractSeasonsLeft = 0;
  let startPhase: LegendPhaseId = "KICKOFF";

  if (!isFreeAgent && pro.clubName) {
    const meta = dbMeta[pro.clubName];
    const clubTerritory = meta?.reg || pro.territory;
    const rawRoster = dbTeams[pro.clubName] || [];
    const teammates = cloneDbRosterIsolated(rawRoster, clubTerritory, pro.n, pro.playerId);
    const coach: Coach = dbCoaches[pro.clubName]
      ? { ...dbCoaches[pro.clubName] }
      : { n: "Head Coach", macro: 86, micro: 85, adapt: 85, dev: 85, disc: 86 };

    const clubOvr = calcClubAvgOvr(rawRoster, coach);
    rosterRole = pro.isSixthMan
      ? "SIXTH_MAN"
      : pro.ovr >= clubOvr + 1
        ? "STAR"
        : "STARTER";

    const rawSal =
      PARTNER_MIN_SALARY +
      Math.max(0, pro.ovr - 78) * 14500 +
      (rosterRole === "STAR" ? 32000 : rosterRole === "STARTER" ? 12000 : 0);
    annualSalary = Math.max(PARTNER_MIN_SALARY, Math.round(rawSal / 1000) * 1000);
    contractSeasonsLeft = pro.age <= 24 ? 2 : 1;

    club = {
      name: pro.clubName,
      code: meta?.code || pro.clubCode || pro.clubName.slice(0, 3).toUpperCase(),
      color: meta?.color || pro.clubColor || "#38BDF8",
      territory: clubTerritory,
      tier: "PARTNER",
      trainingQuality: 9.2,
      coach,
      teammates,
      championshipPoints: 0,
      continuityCount: 5
    };
  } else {
    club = {
      name: "Agencia Libre",
      code: "FA",
      color: "#A1A1AA",
      territory: pro.territory,
      tier: "OPEN",
      trainingQuality: 7.5,
      coach: { n: "Sin Club", macro: 75, micro: 75, adapt: 75, dev: 75, disc: 75 },
      teammates: [],
      championshipPoints: 0,
      continuityCount: 0
    };
    rosterRole = "STAR";
    annualSalary = 0;
    contractSeasonsLeft = 0;
    startPhase = "KICKOFF";
  }

  const startBalance = clamp(
    Math.round((18000 + Math.max(0, pro.ovr - 76) * 5200 + Math.max(0, pro.age - 18) * 6500) / 500) * 500,
    15000,
    185000
  );
  const startHype = clamp(Math.round(32 + (pro.ovr - 76) * 3.1), 28, 92);
  const startRep = clamp(Math.round(38 + (pro.ovr - 76) * 2.8 + Math.max(0, pro.age - 20) * 2), 34, 94);

  const recordBook = createInitialVctRecordBook("2027-01-01", 2027);
  const existingWorldRecs = getPlayerActiveWorldRecords(recordBook, pro.n);

  const C: LegendCareerState = {
    version: 1,
    saveVersion: CURRENT_LEGEND_SAVE_VERSION,
    originMode: "real_pro",
    realPlayerId: pro.playerId,
    realPlayerOriginClub: pro.clubName,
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
      id: pro.playerId,
      username: pro.n,
      countryCode: country.code,
      countryName: country.name,
      flag: country.flag,
      territory: pro.territory,
      subregionId: country.subregionId,
      age: pro.age,
      role: pro.primaryRole,
      secondaryRole: pro.secondaryRole,
      initialRankLabel: isFreeAgent
        ? "Agente Libre VCT · Nivel Tier 1"
        : `Pro Partner VCT · ${club.name}`,
      scoutingOrigin: "t2_scrims",
      aim: pro.aim,
      fd: pro.fd,
      clutch: pro.clutch,
      entry: pro.entry,
      util: pro.util,
      igl: pro.igl,
      conf: pro.conf,
      cons: pro.cons,
      pot: pro.pot,
      deltas: { aim: 0, fd: 0, clutch: 0, entry: 0, util: 0, igl: 0, conf: 0, cons: 0 },
      skillPoints: pro.age <= 20 ? 3 : 2,
      xp: 0,
      fatigue: 6,
      morale: isFreeAgent ? 76 : 82,
      coachTrust: isFreeAgent ? 65 : rosterRole === "SIXTH_MAN" ? 64 : 76,
      hype: clamp(startHype + existingWorldRecs.length * 4, 28, 96),
      reputation: clamp(startRep + existingWorldRecs.length * 4, 34, 96),
      balance: startBalance,
      careerEarnings: startBalance,
      annualSalary,
      contractType: isFreeAgent ? "OPEN_SPLIT" : "PARTNER_PROTECTED",
      contractSeasonsLeft,
      contractEndSeason: isFreeAgent ? 2027 : getContractEndSeason(2027, contractSeasonsLeft),
      rosterRole,
      investments: {
        setup: 1,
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
      _agentPool: [...pro.agentPool],
      learnedAgents: [],
      _hushMastery: hushInit,
      hushProgress: Math.round(hushInit * 100),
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
    weeklyTraining: "team_scrims",
    preMatchFocus: "standard",
    preMatchAgent: pro.agentPool[0] || null,
    nextMatch: null,
    lastMatch: null,
    pendingDilemma: null,
    pendingMvpInterview: null,
    pendingSeasonRecap: null,
    offers: [],
    tryoutCooldownSteps: 0,
    isFreeAgent,
    freeAgentReason: isFreeAgent
      ? "Agente libre al inicio de la temporada VCT 2027 · Elige tu destino antes de debutar."
      : undefined,
    pendingRenewalOffer: null,
    offseasonTryoutsLeft: 3,
    seasonSeriesWins: 0,
    seasonSeriesLosses: 0,
    phaseLog: createInitialPhaseLog(isFreeAgent ? "PARTNER" : "PARTNER", 2027),
    cpTable: [],
    trophies: [],
    achievements: [],
    seasonHistory: [],
    seasonRecaps: [],
    mvpInterviewsCompleted: 0,
    news: [],
    financeLog: [
      {
        id: `LF-INIT-PRO-${nowTimestamp}`,
        season: 2027,
        phaseLabel: isFreeAgent ? "Agencia Libre" : "Kickoff",
        concept: isFreeAgent
          ? "Patrimonio profesional acumulado (Agente Libre VCT)"
          : `Patrimonio profesional inicial (${club.name})`,
        amount: startBalance
      }
    ],
    injury: null,
    recordBook,
    recordMilestones: [],
    retired: false,
    lastSavedAt: ""
  };

  // Reveal exact POT for established pros (age >= 21 or OVR >= 86); keep estimated band for young raw prospects
  const shouldRevealPot = pro.age >= 21 || pro.ovr >= 86;
  const initPot = computeInitialPotRange({
    potTrue: C.player.pot,
    ovr: calcLegendOvr(C.player),
    age: C.player.age,
    seasonsPlayed: shouldRevealPot ? 1 : 0,
    privateCoachLevel: 0,
    seedKey: `${pro.playerId}|${country.code}|${pro.pot}`,
    forceReveal: shouldRevealPot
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

  C.saveId = `leg-pro-${fnv1aHash(`${pro.playerId}|${nowTimestamp}`).toString(36)}`;
  const initWeekKey = getInstaValWeekKey(C);
  const initSocial = syncSocialGraphRoster(
    createEmptySocialGraph(),
    [],
    C.club.name,
    C.club.teammates,
    initWeekKey,
    isFreeAgent
  );
  C.socialGraph = initSocial.graph;
  C.socialEvents = initSocial.events;
  C.socialBudget = createEmptySocialBudget(initWeekKey);
  C.dayOffState = { lastUsedWeekKey: null, lastPlan: null };
  C.playoffTalkBonus = null;
  C.streaming = createInitialStreamingState(C.player);
  C.instaVal = seedInitialInstaValFeed(C);

  if (isFreeAgent) {
    C.offers = generateInitialRealFreeAgentOffers(C, dbTeams, dbCoaches, dbMeta);
    C.nextMatch = null;
  } else {
    C.nextMatch = buildOpponentFixture(C, dbTeams, dbCoaches, dbMeta);
  }

  evaluateLegendAchievements(C);
  return C;
}

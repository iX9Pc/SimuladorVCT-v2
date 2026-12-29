import type {
  Coach,
  CustomCompMap,
  LiveRecordBreakAlert,
  MapName,
  MapPrepMap,
  Player,
  RecordId,
  RecordImpactTier,
  Region,
  SeriesFormat,
  SeriesResult,
  VctRecordBook
} from "../../core/index.ts";

export type DifficultyId = "easy" | "normal" | "hard";
export type MarketPaceId = "calm" | "normal" | "active";
export type PromisedRole = "starter" | "rotation" | "prospect";
export type PlayerPlanId = "balanced" | "aim" | "iq" | "mental" | "hush";
export type TrainingModeId =
  | "balanced"
  | "role_drill"
  | "agent_lab"
  | "map_prep"
  | "aimlab"
  | "comms_team"
  | "vod_review"
  | "scrims_pro"
  | "bootcamp"
  | "rest_mental";

export type ManagerTabId =
  | "hub"
  | "squad"
  | "tactics"
  | "academy"
  | "market"
  | "calendar"
  | "clubs"
  | "news"
  | "finance"
  | "challenges";

export type NewsCategory = "RUMOR" | "UPSET" | "DRAMA" | "OFICIAL" | "RECORD";

export type DeltaStatKey = "aim" | "fd" | "clutch" | "entry" | "util" | "igl" | "conf" | "cons";

export type BoardTierId = "giant" | "contender" | "rebuild";
export type ObjectiveStatusId = "on_track" | "at_risk" | "completed" | "failed";

export interface SeasonObjectiveState {
  id: "title" | "champions" | "playoffs";
  tier: BoardTierId;
  tierLabel: string;
  shortLabel: string;
  label: string;
  rewardBudget: number;
  rewardRep: number;
  rewarded: boolean;
  meetingTriggered: boolean;
  meetingResolved: boolean;
  academyStarterPromoted: boolean;
  missedInternationalsNotified: number[];
}

export interface PendingBoardMeeting {
  season: number;
  week: number;
  phaseLabel: string;
  tier: BoardTierId;
  tierLabel: string;
  objectiveLabel: string;
  reason: string;
  giantNoTitle: boolean;
}

export interface PlayerLearningTask {
  type: "agent" | "role";
  target: string;
  done: number;
  total: number;
}

export interface SellOnClause {
  club: string;
  pct: number;
}

export type PotScoutTag = "PROYECCIÓN ÉLITE?" | "TALENTO BRUTO?" | "PERFIL SÓLIDO";

export interface ManagerProfile {
  name: string;
  countryCode: string;
  countryName: string;
  flag: string;
}

export interface ManagerPlayer extends Player {
  age: number;
  isAcademy: boolean;
  matchesPlayed: number;
  morale: number;
  fatigue: number;
  injuredWeeks: number;
  injuryType: string;
  plan: PlayerPlanId;
  learning: PlayerLearningTask | null;
  learnedAgents: string[];
  learnedRoles: string[];
  xp: number;
  _hushMastery: number;
  hushProgress: number;
  deltas: Record<DeltaStatKey, number>;
  seasonMaps: number;
  seasonRatingSum: number;
  contractYears: number;
  promisedRole: PromisedRole;
  winBonus: number;
  forSale: boolean;
  askingPrice: number;
  weeksOnMarket: number;
  unhappyWeeks: number;
  transferRequested: boolean;
  sellOn: SellOnClause | null;
  salary: number;
  releaseClause: number;
  hireCost?: number;
  trait?: string;
  titlesWon?: number;
  majorTitlesWon?: number;
  /** Potencial incierto para juveniles de Academia / Ojeo / Draft */
  potRevealed?: boolean;
  potEstMin?: number;
  potEstMax?: number;
  potScoutTag?: PotScoutTag;
  potIndivScouted?: boolean;
  potRevealMapsTarget?: number;
  potSignedSeason?: number;
  potSignedWeek?: number;
  /** Origen deportivo para descartes de academias rivales y libres */
  originClub?: string;
  originReason?: string;
  /** Adaptación individual al club (0..100, perfil oculto hasta scouting o rodaje) */
  adaptationPct?: number;
  adaptationSpeed?: "prodigy" | "normal" | "slow" | "project";
  adaptationRevealed?: boolean;
  adaptationOrigin?:
    | "academy"
    | "rookie_draft"
    | "scouted_t2"
    | "transfer_import"
    | "free_agent"
    | "transfer_same_reg";
  adaptationMapsInClub?: number;
  adaptationMatchesInClub?: number;
  adaptationWeeksInClub?: number;
  clubAdaptationHistory?: Record<string, number>;
}

export interface ManagerCoach extends Coach {
  pot: number;
  exp: number;
  tier: "established" | "prospect";
  fee?: number;
}

export type SponsorReqType = "rep" | "top4" | "board" | "winrate";

export interface ActiveSponsor {
  name: string;
  weekly: number;
  season: number;
  weeksRemaining?: number;
  totalWeeks?: number;
  reqType?: SponsorReqType;
  reqTarget?: number;
  reqLabel?: string;
  breachWeeks?: number;
}

export interface ClubFacilities {
  gamingHouse: number; // 1-5: reduces weekly fatigue & injury risk
  academyLab: number; // 1-5: boosts club academy quality (+0.9/lvl)
  analyticsDept: number; // 1-5: permanent map prep bonus (+1.0%/lvl)
}

export interface ManagerClub {
  name: string;
  reg: Region;
  color: string;
  code: string;
  players: ManagerPlayer[];
  coach: ManagerCoach;
  budget: number;
  sponsorWeekly: number;
  activeSponsors: ActiveSponsor[];
  facilities?: ClubFacilities;
  /** True for Tier-2 / Open Qualifier clubs participating in Challengers */
  isChallengersClub?: boolean;
  /** Optional custom logo override (data URL or asset file) */
  logoFile?: string;
}

export interface CoachCourse {
  id: string;
  name: string;
  cost: number;
  weeks: number;
  stats: Array<"macro" | "micro" | "adapt" | "dev" | "disc">;
  desc: string;
}

export interface ActiveCoachCourse extends CoachCourse {
  done: number;
}

export interface ManagerMatch {
  id: string;
  week: number;
  stage: string;
  roundKey?: "R16" | "QF" | "SF" | "GF";
  label: string;
  teamA: string | null;
  teamB: string | null;
  fmt: SeriesFormat;
  played: boolean;
  scoreA: number;
  scoreB: number;
  winner: string | null;
  mapsLine: string;
  nextId?: string | null;
  nextSlot?: 0 | 1 | null;
}

export interface StageSchedule {
  leagueName: string;
  leagueTeams: string[];
  matches: ManagerMatch[];
  playoffs: ManagerMatch[];
  masters: ManagerMatch[];
  poSeeded: boolean;
  mastersSeeded: boolean;
  regChamp: string | null;
  mastersChamp: string | null;
  /** Optional map of week -> club name having a BYE in odd-team leagues (e.g. 7-club Pacific) */
  byesByWeek?: Record<number, string>;
}

export type ClubDivision = "challengers" | "vct_ascension" | "vct_partner";

export interface ChallengersSplitSchedule {
  leagueName: string;
  leagueTeams: string[];
  matches: ManagerMatch[];
  playoffs: ManagerMatch[];
  poSeeded: boolean;
  splitChamp: string | null;
}

export interface ChallengersSchedule {
  region: Region;
  split1: ChallengersSplitSchedule;
  split2: ChallengersSplitSchedule;
  ascensionPoints: Record<string, number>;
  ascension: ManagerMatch[];
  ascensionSeeded: boolean;
  ascensionChamp: string | null;
}

export interface CustomClubState {
  isCustomClub: boolean;
  logoDataUrl?: string;
  division: ClubDivision;
  foundedSeason: number;
  ascendedSeason?: number | null;
  ascensionSeasonsInVct: number;
  challengersClubs: string[];
  relegatedVctClub?: string | null;
  pendingPromotion?: boolean;
}

export interface CustomClubCreateInput {
  name: string;
  code: string;
  color: string;
  reg: Region;
  logoDataUrl?: string;
  players: ManagerPlayer[];
  coach: ManagerCoach;
  signingSpend: number;
  profileOverride?: Partial<ManagerProfile>;
}

export interface SeasonSchedule {
  vctPoints: Record<string, number>;
  stage1: StageSchedule;
  stage2: StageSchedule;
  champions: ManagerMatch[];
  championsSeeded: boolean;
  championsChamp: string | null;
  objective: SeasonObjectiveState;
  seasonClosed: boolean;
  challengers?: ChallengersSchedule | null;
}

export interface InboxMessage {
  id: string;
  season: number;
  week: number;
  tag: string;
  title: string;
  text: string;
}

export interface ManagerNewsItem {
  id: string;
  s: number;
  w: number;
  cat: NewsCategory;
  headline: string;
  body: string;
  teams: string[];
  hot: boolean;
  source?: string;
  quote?: string;
  recordTier?: RecordImpactTier;
  recordId?: RecordId;
  recordComparison?: { before: string; after: string; dethroned: string };
  isNearMiss?: boolean;
  isBitterFeat?: boolean;
}

export interface TransferLogEntry {
  s: number;
  w: number;
  type: "FICHAJE" | "VENTA" | "ACADEMIA" | "DRAFT";
  player: string;
  from: string;
  to: string;
  fee: number;
}

export interface FinanceLogEntry {
  s: number;
  w: number;
  concept: string;
  amount: number;
}

export interface TrophyEntry {
  season: number;
  title: string;
  club: string;
  matchId?: string;
  tier?: "regional" | "masters" | "champions";
  opponent?: string;
  score?: string;
  mapsLine?: string;
  mvpName?: string;
  mvpRole?: string;
  mvpAgent?: string;
  mvpKda?: string;
  mvpRating?: string;
  mvpAcs?: number;
  prizeMoney?: number;
  vctPoints?: number;
  format?: SeriesFormat;
}

export interface SeasonHistoryEntry {
  season: number;
  club: string;
  m1: string;
  m2: string;
  champions: string;
  ovrEnd: number;
}

export interface BoardHistoryPoint {
  s: number;
  w: number;
  val: number;
}

export interface CareerPlayerStat {
  name: string;
  role: string;
  club: string;
  maps: number;
  ratingSum: number;
  acsSum: number;
  bestOvr: number;
}

export interface LastPlayedMatchSummary {
  label: string;
  teamA: string;
  teamB: string;
  scoreA: number;
  scoreB: number;
  mapsLine: string;
  fmt: SeriesFormat;
}

export interface PendingTransferOffer {
  buyer: string;
  player: string;
  amount: number;
  sellOnPct: number;
  isListedBid: boolean;
  swapPlayer?: string;
}

export interface PendingSponsorOffer {
  name: string;
  tier: "regional" | "masters" | "champions";
  upfront: number;
  weekly: number;
  reason: string;
}

export interface PendingJobOffer {
  club: string;
  reg: Region;
  ovr: number;
  budget: number;
  reason: string;
}

/* ── FASE 2: Dilemas de Vestuario & Rivalidades ── */
export interface DilemmaChoice {
  id: string;
  label: string;
  preview: string;
  budgetDelta?: number;
  moraleDelta?: number;
  fatigueDelta?: number;
  boardDelta?: number;
  chemistryDelta?: number;
  prepBonus?: number;
  newsHeadline?: string;
  newsCat?: NewsCategory;
  outcomeText: string;
}

export interface PendingDilemma {
  id: string;
  season: number;
  week: number;
  category: "VESTUARIO" | "SPONSOR" | "TÁCTICA" | "FINANZAS" | "PRENSA";
  title: string;
  body: string;
  subjectPlayer?: string;
  choices: DilemmaChoice[];
}

export interface ClubRivalryMatchEntry {
  season: number;
  stage: string;
  score: string;
  won: boolean;
}

export type RivalryPreMatchStance = "respect" | "hype";

export interface ClubRivalryRecord {
  opponent: string;
  heat: number; // 0-100 (>= 60 = CLÁSICO VCT)
  wins: number;
  losses: number;
  lastSeason: number;
  lastWeek: number;
  reason: string;
  /** Last 5 series vs this club */
  history?: ClubRivalryMatchEntry[];
  /** Positive = user win streak, negative = user loss streak */
  streak?: number;
  /** Active pre-match press stance, cleared after resolving the match */
  preMatchStance?: RivalryPreMatchStance | null;
}

export type ManagerTalkTopic = "contract" | "minutes" | "morale" | "fatigue" | "praise";

export type ManagerPromiseType = "minutes" | "renewal" | "rest";

export interface ManagerPlayerPromise {
  id: string;
  playerId: string;
  playerName: string;
  type: ManagerPromiseType;
  createdSeason: number;
  createdWeek: number;
  dueSeason: number;
  dueWeek: number;
  /** null = pending, true = fulfilled, false = breached */
  fulfilled: boolean | null;
  summary: string;
}

export interface ManagerTalkState {
  weekKey: string;
  weeklyUsed: number;
  /** Maps stable playerId -> absolute week when player was last talked to */
  cooldowns: Record<string, number>;
  promises: ManagerPlayerPromise[];
  recentNotes: string[];
}

/* ── FASE 3: Red de Ojeo con Niebla de Guerra & Rookie Draft ── */
export type ScoutRegionId = Region | "TIER2_GLOBAL";

export interface ScoutedProspect {
  id: string;
  region: ScoutRegionId;
  player: ManagerPlayer;
  potMin: number;
  potMax: number;
  scoutedLevel: 1 | 2; // 1 = rango estimado, 2 = POT exacto + rasgo revelado + 15% dto
  trait: string;
  discoveredWeek: number;
  discoveredSeason: number;
}

export interface ScoutMission {
  id: string;
  region: ScoutRegionId;
  cost: number;
  weeksLeft: number;
  totalWeeks: number;
}

export interface RookieDraftProspect {
  id: string;
  player: ManagerPlayer;
  combineRank: number;
  potMin: number;
  potMax: number;
  trait: string;
  draftedBy: string | null;
  pickNumber: number | null;
}

export interface RookieDraftState {
  season: number;
  userPickNumber: number; // 1..8
  completed: boolean;
  userDraftedPlayer: string | null;
  prospects: RookieDraftProspect[];
}

/* ── FASE 4: Premios de Temporada, Salón de la Fama & Logros ── */
export interface SeasonAwardRecord {
  season: number;
  mvp: { name: string; club: string; role: string; rating: string; acs: number };
  rookieOfYear: { name: string; club: string; role: string; age: number; rating: string };
  coachOfYear: { name: string; club: string; ovr: number; titles: number };
  clutchKing: { name: string; club: string; clutch: number; rating: string };
  allVctTeam: Array<{ slot: string; name: string; club: string; rating: string }>;
}

export interface HallOfFameEntry {
  id: string;
  kind: "player" | "coach" | "manager";
  name: string;
  role: string;
  club: string;
  inductedSeason: number;
  peakOvr: number;
  titlesWon: number;
  mapsPlayed: number;
  avgRating: string;
  blurb: string;
}

export interface RetiredPlayerSummary {
  name: string;
  club: string;
  role: string;
  age: number;
  finalOvr: number;
  season: number;
  titlesWon: number;
}

export interface SeasonRecapData {
  season: number;
  userTeam: string;
  masters1Champ: string;
  masters2Champ: string;
  championsChamp: string;
  awards: SeasonAwardRecord;
  retiredPlayers: RetiredPlayerSummary[];
  expiredUserPlayers: string[];
  totalExpiredLeague: number;
  nextMapsOut: MapName[];
  nextMapsIn: MapName[];
  nextActivePool: MapName[];
  nextMetaPatch?: import("../../core/index.ts").SeasonMetaPatch;
}

export interface AchievementRecord {
  id: string;
  unlockedAtSeason: number;
  unlockedAtWeek: number;
  club: string;
}

/* ── FASE 5: Modo Desafíos & Escenarios Históricos VCT ── */
export type ChallengeMedal = "bronze" | "silver" | "gold";

export interface ActiveChallengeState {
  id: string;
  title: string;
  kind: "match" | "season";
  startedSeason: number;
  startedWeek: number;
  goalSummary: string;
  completedMedal?: ChallengeMedal | null;
}

export interface ManagerCareerState {
  saveId?: string;
  userTeam: string;
  season: number;
  week: number;
  settings: {
    difficulty: DifficultyId;
    marketPace: MarketPaceId;
  };
  boardConfidence: number;
  graceWeeks: number;
  boardHistory: BoardHistoryPoint[];
  fired: boolean;
  ended: boolean;
  winStreak: number;
  lossStreak: number;
  bestStreak: number;
  startBudget: number;
  training: TrainingModeId;
  prepMapTarget?: MapName;
  nextMatchPrepBonus: number;
  mapPrep: MapPrepMap;
  customComps: CustomCompMap;
  activeMapPool: MapName[];
  news: ManagerNewsItem[];
  coachCourse: ActiveCoachCourse | null;
  careerPlayerStats: Record<string, CareerPlayerStat>;
  negCooldown: Record<string, number>;
  career: {
    wins: number;
    losses: number;
    clubStintWins?: number;
    clubStintLosses?: number;
    regionalTitles: number;
    mastersTitles: number;
    championsTitles: number;
    clubsManaged: string[];
    applyCooldown: Record<string, number>;
    objectiveRepBonus?: number;
  };
  clubs: Record<string, ManagerClub>;
  freeAgents: ManagerPlayer[];
  freeCoaches: ManagerCoach[];
  academy: ManagerPlayer[];
  inbox: InboxMessage[];
  transferLog: TransferLogEntry[];
  financeLog: FinanceLogEntry[];
  trophies: TrophyEntry[];
  seasonHistory: SeasonHistoryEntry[];
  schedule: SeasonSchedule;
  lastPlayedMatch: LastPlayedMatchSummary | null;
  pendingOffer: PendingTransferOffer | null;
  pendingSponsorOffer: PendingSponsorOffer | null;
  pendingJobOffers: PendingJobOffer[];
  pendingBoardMeeting?: PendingBoardMeeting | null;
  lastSavedAt?: string;

  /* ── v4 Expansion State (migrated cleanly from v3 saves) ── */
  rosterChemistry: number; // 45-100
  adaptationWeeks: number; // 0-4
  pendingDilemma: PendingDilemma | null;
  lastDilemmaWeek: number;
  rivalries: Record<string, ClubRivalryRecord>;
  scoutMissions: ScoutMission[];
  scoutedPool: ScoutedProspect[];
  rookieDraft: RookieDraftState | null;
  seasonAwards: SeasonAwardRecord[];
  hallOfFame: HallOfFameEntry[];
  achievements: AchievementRecord[];
  liveCoachingCalls: number;
  clasicoWins: number;
  activeChallenge: ActiveChallengeState | null;
  schemaVersion?: number;
  talks?: ManagerTalkState;
  budgetHistory?: BoardHistoryPoint[];
  managerProfile?: ManagerProfile;
  pendingSeasonRecap?: SeasonRecapData | null;
  retiredLegends?: RetiredPlayerSummary[];
  /** Estado de club propio fundado y progresión Challengers -> VCT */
  customClub?: CustomClubState;
  /** Libro de Récords Históricos VCT (3 niveles + idempotencia + revanchas) */
  recordBook?: VctRecordBook;
  /** Parche anual de evolución de agentes / meta de temporada (2027 base, 2028+ rotativo) */
  activeMetaPatch?: import("../../core/index.ts").SeasonMetaPatch;
}

export interface ActiveNegotiation {
  dir: "buy" | "sell";
  clubName: string;
  playerName: string;
  round: number;
  cash: number;
  swapPlayer: string;
  sellOnPct: number;
  years: number;
  salary: number;
  promisedRole: PromisedRole;
  releaseClause: number;
  winBonus: number;
  counter: {
    cash: number;
    swapPlayer: string;
    sellOnPct: number;
    salary?: number;
    promisedRole?: PromisedRole;
  } | null;
  status: "open" | "rejected";
  log: string[];
}

export interface ActiveRenewal {
  idx: number;
  playerName: string;
  years: number;
  salary: number;
  promisedRole: PromisedRole;
  releaseClause: number;
  winBonus: number;
  feedback: string;
}

export interface ManagerViewerPayload {
  teamA: string;
  teamB: string;
  series: SeriesResult;
  label: string;
  meta?: import("../broadcast/broadcastMeta.ts").BroadcastMatchMeta;
  matchId?: string;
  interactiveLive?: boolean;
  userTeamIdx?: 0 | 1;
  challengeId?: string;
  liveRecordAlerts?: LiveRecordBreakAlert[];
  preMatchRecordThresholds?: Record<RecordId, number>;
}

export interface ManagerSaveV3Payload {
  format: "vct-sim-manager-save";
  version: 3 | 4;
  exportedAt: string;
  academyAgentPools: Record<string, string[]>;
  career: ManagerCareerState;
}

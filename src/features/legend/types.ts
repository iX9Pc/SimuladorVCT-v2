import type {
  Coach,
  LiveRecordBreakAlert,
  MapName,
  Player,
  RecordId,
  RecordImpactTier,
  Region,
  RoleName,
  SeriesFormat,
  SeriesResult,
  VctRecordBook
} from "../../core/index.ts";
import type { BroadcastMatchMeta } from "../broadcast/broadcastMeta.ts";

export type SubregionId =
  | "na"
  | "br"
  | "latam"
  | "eu_west"
  | "tr"
  | "cis"
  | "mena"
  | "kr"
  | "jp"
  | "sea"
  | "oce"
  | "sa"
  | "cn";

export type LegendStatKey = "aim" | "fd" | "clutch" | "entry" | "util" | "igl" | "conf" | "cons";

export type LegendClubTier = "OPEN" | "GAME_CHANGERS" | "VISITOR_CN" | "PARTNER";

export type LegendContractType = "OPEN_SPLIT" | "VISITOR" | "PARTNER_PROTECTED";

export type LegendRosterRole = "STAR" | "STARTER" | "SIXTH_MAN";

export type LegendPhaseId =
  | "OQ1"
  | "OQ2"
  | "QUAL_PLAYOFFS"
  | "KICKOFF"
  | "MASTERS_1"
  | "PLAYINS_C1"
  | "CUP_1"
  | "MASTERS_2"
  | "PLAYINS_C2"
  | "CUP_2"
  | "CHAMPIONS"
  | "OFFSEASON";

export type LegendTabId =
  | "week"
  | "streaming"
  | "instaval"
  | "profile"
  | "circuit"
  | "offers"
  | "news"
  | "legacy";

export type LegendStreamActivityId = "watchparty" | "ranked_grind" | "chill_qa";

export type LegendMatchFocusId = "standard" | "carry" | "support" | "clutch";

export type LegendTrainingId =
  | "ranked_aim"
  | "vod_macro"
  | "team_scrims"
  | "clutch_lab"
  | "mental_rest";

export type LegendRecessActivityId =
  | "bootcamp"
  | "ranked_stream"
  | "transfer_showcase"
  | "mental_reset";

export type LegendInvestmentKey =
  | "setup"
  | "privateCoach"
  | "psychologist"
  | "physiotherapist"
  | "mediaAdvisor"
  | "brandAgent"
  | "residence"
  | "lifestyle"
  | "ownAcademy"
  | "openClubStake"
  | "peripheralBrand";

export type ScoutingOriginId = "viral_radiant" | "t2_scrims" | "igl_vods";

export interface SubregionConfig {
  id: SubregionId;
  label: string;
  territory: Region;
  tagline: string;
  modifiers: Partial<Record<LegendStatKey, number>>;
}

export interface LegendCountryOption {
  code: string;
  name: string;
  flag: string;
  territory: Region;
  subregionId: SubregionId;
}

export interface OpenClubSeed {
  name: string;
  code: string;
  color: string;
  logo?: string;
  logoFallback?: string;
  logoCls?: string;
  territory: Region;
  subregionId: SubregionId;
  tier: Exclude<LegendClubTier, "PARTNER">;
  trainingQuality: number; // 1-10
  baseOvr: number;
  baseImports: number; // imports among the 4 teammates (0 or 1 so 3/5 residency is clear)
  coachName: string;
  desc: string;
}

export interface LegendTeammate extends Player {
  age: number;
  isResident: boolean;
}

export interface LegendClubState {
  name: string;
  code: string;
  color: string;
  territory: Region;
  subregionId?: SubregionId;
  tier: LegendClubTier;
  trainingQuality: number;
  coach: Coach;
  teammates: LegendTeammate[]; // 4 teammates + user = 5 starters (or 5 if user is 6th man)
  championshipPoints: number;
  continuityCount: number; // tracks 3/5 continuity rule
}

export interface LegendLearningTask {
  type: "agent" | "role";
  target: string;
  done: number;
  total: number;
}

export interface LegendInvestments {
  setup: number; // 0..3
  privateCoach: number; // 0..3
  psychologist: number; // 0..3
  physiotherapist: number; // 0..3
  mediaAdvisor: number; // 0..3
  brandAgent: number; // 0..3
  residence: number; // 0..3
  lifestyle: number; // 0..3
  ownAcademy: number; // 0..3 (late-game legacy)
  openClubStake: number; // 0..3 (late-game legacy)
  peripheralBrand: number; // 0..3 (late-game legacy)
}

export interface LegendInjuryState {
  id: string;
  name: string;
  severity: "LEVE" | "MODERADA" | "GRAVE";
  weeksRemaining: number;
  totalWeeks: number;
  blocksRankedStream: boolean;
  cause: string;
  desc: string;
}

export interface LegendPlayerState {
  id?: string;
  username: string;
  countryCode: string;
  countryName: string;
  flag: string;
  territory: Region;
  subregionId: SubregionId;
  age: number;
  role: RoleName;
  secondaryRole: RoleName | "IGL" | null;
  initialRankLabel: string;
  scoutingOrigin: ScoutingOriginId;

  // 8 core attributes
  aim: number;
  fd: number;
  clutch: number;
  entry: number;
  util: number;
  igl: number;
  conf: number;
  cons: number;
  pot: number;
  potEstMin?: number;
  potEstMax?: number;
  potRevealed?: boolean;
  potScoutTag?: string;
  potOffsetSeed?: number;
  deltas: Record<LegendStatKey, number>;

  // Progression & status
  skillPoints: number;
  xp: number;
  fatigue: number; // 0..100
  morale: number; // 0..100
  coachTrust: number; // 0..100
  hype: number; // 0..100
  reputation: number; // 0..100

  // Economy & Contract
  balance: number;
  careerEarnings: number;
  annualSalary: number;
  contractType: LegendContractType;
  contractSeasonsLeft: number;
  contractEndSeason?: number;
  rosterRole: LegendRosterRole;
  investments: LegendInvestments;

  // Agents & learning
  _agentPool: string[];
  learnedAgents: string[];
  _hushMastery: number;
  hushProgress: number;
  learning: LegendLearningTask | null;

  // Season & career counters
  seasonMaps: number;
  seasonKills: number;
  seasonDeaths: number;
  seasonAssists: number;
  seasonAcsSum: number;
  seasonRatingSum: number;
  seasonMvps: number;
  careerMaps: number;
  careerWins: number;
  careerLosses: number;
  careerKills: number;
  careerDeaths: number;
  careerAssists: number;
  careerAcsSum: number;
  careerRatingSum: number;
  careerMvps: number;
}

export interface LegendMatchFixture {
  id: string;
  phase: LegendPhaseId;
  stageLabel: string;
  opponentName: string;
  opponentCode: string;
  opponentColor: string;
  opponentTier: LegendClubTier;
  opponentTerritory: Region;
  opponentPlayers: Player[];
  opponentCoach: Coach;
  format: SeriesFormat;
  stakesLabel: string;
  isElimination: boolean;
  isQualificationMatch: boolean;
  isFinal: boolean;
}

export interface LegendLastMatchSummary {
  season: number;
  phase: LegendPhaseId;
  stageLabel: string;
  opponentName: string;
  won: boolean;
  scoreStr: string;
  userAgent: string;
  userRating: number;
  userAcs: number;
  userKills: number;
  userDeaths: number;
  userAssists: number;
  isMvp: boolean;
  spEarned: number;
  xpEarned: number;
  moneyEarned: number;
  cpEarned: number;
  decisionsSummary: string[];
}

export interface LegendDecisionOption {
  id: string;
  label: string;
  description: string;
  statKey: LegendStatKey;
  statValue: number;
  successChance: number; // 0..100
  riskLabel: "SEGURO" | "EQUILIBRADO" | "ALTO RIESGO";
}

export interface LegendDecisionPrompt {
  id: string;
  mapIndex: number;
  mapName?: MapName;
  roundNumber: number;
  scoreUser: number;
  scoreOpp: number;
  title: string;
  situation: string;
  options: LegendDecisionOption[];
}

export interface LegendDecisionOutcome {
  roundNumber: number;
  mapIndex: number;
  optionLabel: string;
  success: boolean;
  narrative: string;
  coachTrustDelta?: number;
  hypeDelta?: number;
}

export type LegendMvpInterviewTone = "HUMILDE" | "CONFIADO" | "TÁCTICO" | "FANS" | "PR_ELITE" | "POLEMICO";

export interface LegendMvpInterviewOption {
  id: string;
  tone: LegendMvpInterviewTone;
  label: string;
  quote: string;
  advisorHint?: string;
  riskWarning?: string;
  isRecommended?: boolean;
  isPrElite?: boolean;
  isRiskyTrap?: boolean;
  fineAmount?: number;
  moraleDelta: number;
  hypeDelta: number;
  reputationDelta: number;
  coachTrustDelta: number;
  confDelta: number;
}

export interface LegendMvpInterviewPrompt {
  id: string;
  season: number;
  stageLabel: string;
  opponentName: string;
  scoreStr: string;
  userRating: number;
  userAcs: number;
  userKills: number;
  userDeaths: number;
  userAssists: number;
  userAgent: string;
  reporterName: string;
  outlet: string;
  contextBadge: string;
  question: string;
  mediaAdvisorLevel: number;
  advisorBriefing: string | null;
  options: LegendMvpInterviewOption[];
}

export interface LegendSeasonChampionEntry {
  id: string;
  title: string;
  venueLabel?: string;
  tier: "CHAMPIONS" | "MASTERS" | "REGIONAL";
  region?: Region;
  winnerClub: string;
  runnerUpClub?: string;
  isUserClub: boolean;
}

export interface LegendSeasonAwardEntry {
  id: string;
  title: string;
  subtitle: string;
  winnerName: string;
  clubName: string;
  roleStr: string;
  statLine: string;
  isUser: boolean;
}

export interface LegendAllProMember {
  role: RoleName;
  playerName: string;
  clubName: string;
  rating: string;
  isUser: boolean;
}

export interface LegendSeasonRecap {
  season: number;
  champions: LegendSeasonChampionEntry[];
  awards: LegendSeasonAwardEntry[];
  allPro: LegendAllProMember[];
  userWonAwards: string[];
  userSummary: {
    clubName: string;
    ovrEnd: number;
    avgRating: number;
    avgAcs: number;
    kd: number;
    mvps: number;
    maps: number;
    bestPhase: string;
    trophiesThisSeason: number;
  };
}

export interface LegendContractOffer {
  id: string;
  clubName: string;
  clubCode: string;
  clubColor: string;
  territory: Region;
  subregionId?: SubregionId;
  tier: LegendClubTier;
  clubOvr: number;
  annualSalary: number;
  contractType: LegendContractType;
  contractYears: number;
  rosterRole: LegendRosterRole;
  isEmergency: boolean;
  residencyOk: boolean;
  residencyNote: string;
  reason: string;
  expiresInSteps: number;
}

export interface LegendDilemmaOption {
  id: string;
  label: string;
  effectHint: string;
  morale?: number;
  fatigue?: number;
  hype?: number;
  coachTrust?: number;
  balance?: number;
  sp?: number;
  reputation?: number;
}

export interface LegendDilemma {
  id: string;
  tag: string;
  title: string;
  body: string;
  options: LegendDilemmaOption[];
}

export type LegendNewsCategory = "OFICIAL" | "RUMOR" | "UPSET" | "DRAMA" | "RECORD";

export interface LegendNewsItem {
  id: string;
  season: number;
  phaseLabel: string;
  cat: LegendNewsCategory;
  source: string;
  headline: string;
  body: string;
  quote?: string;
  teams: string[];
  hot?: boolean;
  /** Legacy tag kept optional for smooth migration of older JSON saves */
  tag?: "OFICIAL" | "SCOUTING" | "RANKED" | "PLAY-INS" | "TROFEO" | "DRAMA" | "FICHAJE";
  recordTier?: RecordImpactTier;
  recordId?: RecordId;
  recordComparison?: { before: string; after: string; dethroned: string };
  isNearMiss?: boolean;
  isBitterFeat?: boolean;
}

export interface LegendTrophy {
  id: string;
  season: number;
  title: string;
  club: string;
  tier: "OPEN" | "REGIONAL" | "MASTERS" | "CHAMPIONS";
  score: string;
  opponent: string;
  wasMvp: boolean;
}

export interface LegendSeasonRecord {
  season: number;
  clubName: string;
  clubTier: LegendClubTier;
  territory: Region;
  ovrEnd: number;
  maps: number;
  avgRating: number;
  avgAcs: number;
  kd: number;
  mvps: number;
  bestPhase: string;
  championshipPoints: number;
  earnings: number;
}

export interface LegendPhaseOutcome {
  phase: LegendPhaseId;
  status: "PENDING" | "ACTIVE" | "QUALIFIED" | "CHAMPION" | "ELIMINATED" | "SKIPPED" | "RELEGATED_PLAYIN";
  note: string;
}

export interface LegendFinanceEntry {
  id: string;
  season: number;
  phaseLabel: string;
  concept: string;
  amount: number;
}

export interface LegendCircuitLeaderboardRow {
  clubName: string;
  code: string;
  color: string;
  tier: LegendClubTier;
  points: number;
  isUser: boolean;
  inPlayIns?: boolean;
}

export interface LegendCreatorBrandContract {
  orgName: string;
  orgCode: string;
  orgColor: string;
  monthlySalary: number;
  signedSeason: number;
  seasonsLeft: number;
  followerBoostPct: number;
  hypeBonus: number;
}

export interface LegendCreatorOffer {
  id: string;
  orgName: string;
  orgCode: string;
  orgColor: string;
  monthlySalary: number;
  seasons: number;
  followerBoostPct: number;
  hypeBonus: number;
  reason: string;
  expiresInSteps: number;
}

export interface LegendStreamLogEntry {
  id: string;
  season: number;
  phaseLabel: string;
  activityId: LegendStreamActivityId;
  title: string;
  peakViewers: number;
  followersGained: number;
  revenue: number;
  summary: string;
  eventTag?: string;
}

export interface LegendStreamingState {
  followers: number;
  avgViewers: number;
  streamHype: number; // 0..100
  creatorBrand: LegendCreatorBrandContract | null;
  creatorOffers: LegendCreatorOffer[];
  lastStreamWeekKey: string | null;
  totalStreams: number;
  peakViewersRecord: number;
  rankedFormBuff: number; // +0..+2 temporary Aim/Conf buff for next series
  history: LegendStreamLogEntry[];
}

export type LegendContractStatusLabel = "Seguro" | "Estable" | "En riesgo";

export interface LegendRenewalOffer {
  clubName: string;
  clubCode: string;
  clubColor: string;
  tier: LegendClubTier;
  proposedSalary: number;
  previousSalary: number;
  proposedSeasons: number;
  contractType: LegendContractType;
  rosterRole: LegendRosterRole;
  rtScore: number;
  note: string;
}

export type InstaValPostKind = "match" | "stream" | "lifestyle" | "contract" | "travel" | "social";

export type InstaValAuthorRelation = "self" | "teammate" | "rival" | "pro" | "media";

export type InstaValReplyTone = "HUMILDE" | "GRACIOSO" | "PICANTE" | "DIRECTO";

export type InstaValManualPostCategory =
  | "team_outing"
  | "pro_hangout"
  | "prematch_banter"
  | "day_off"
  | "fan_thanks";

export interface InstaValAuthorRef {
  playerId?: string;
  handle: string;
  displayName: string;
  roleBadge: string;
  clubName?: string;
  clubColor?: string;
  isUser: boolean;
  isRealPro: boolean;
  /** Frozen relation at post creation time so future transfers never rewrite history */
  authorRelation?: InstaValAuthorRelation;
}

export interface InstaValPostContext {
  season: number;
  phaseLabel: string;
  weekKey: string;
  opponentName?: string;
  clubName?: string;
  clubColor?: string;
  agentName?: string;
  mapName?: string;
  city?: string;
  arena?: string;
  scoreStr?: string;
  rating?: number;
  acs?: number;
  kdStr?: string;
  won?: boolean;
  isMvp?: boolean;
  streamedRecently?: boolean;
  viewers?: number;
  hype?: number;
  salary?: number;
  contractSeasons?: number;
  customTag?: string;
  /** For social/hangout posts or manual posts */
  companionName?: string;
  companionId?: string;
  companionClub?: string;
  activityTag?: string;
  manualCategory?: InstaValManualPostCategory;
  customCaption?: string;
}

export interface InstaValPost {
  id: string;
  kind: InstaValPostKind;
  authorRef: InstaValAuthorRef;
  /** Frozen relation at creation time */
  authorRelation?: InstaValAuthorRelation;
  templateId: string;
  seed: number;
  ctx: InstaValPostContext;
  baseLikes: number;
}

export interface InstaValAuthorReplyData {
  authorId: string;
  authorHandle: string;
  authorName: string;
  authorRelation: InstaValAuthorRelation;
  templateId: string;
  variantIndex: number;
  slots: Record<string, string>;
}

export interface InstaValReplyThread {
  tone: InstaValReplyTone;
  templateId: string;
  variantIndex: number;
  slots: Record<string, string>;
  seed: number;
  authorReply?: InstaValAuthorReplyData | null;
}

export interface InstaValManualPostMeta {
  id: string;
  category: InstaValManualPostCategory;
  customCaption: string;
  taggedPlayerId?: string;
  weekKey: string;
}

export interface InstaValWeeklyActions {
  weekKey: string;
  likesRewarded: number;
  repliesRewarded: number;
  manualPostsRewarded?: number;
  postsGeneratedThisWeek: number;
  recentTones: InstaValReplyTone[];
}

export interface InstaValState {
  posts: InstaValPost[];
  likedIds: string[];
  repliedIds: Record<string, InstaValReplyTone>;
  /** Stores template IDs + slots (not rendered text) for compact saves & deterministic back-replies */
  replyThreads?: Record<string, InstaValReplyThread>;
  /** Anti-repeat buffer: last 6 reply template IDs used per authorId+tone */
  recentRepliesByAuthor?: Record<string, string[]>;
  manualPosts?: InstaValManualPostMeta[];
  weeklyActions: InstaValWeeklyActions;
}

export type SocialEventType =
  | "instaval_reply"
  | "instaval_post"
  | "instaval_like"
  | "day_off"
  | "match_h2h"
  | "playoff_talk"
  | "roster_transfer";

export interface SocialEvent {
  id: string;
  type: SocialEventType;
  actorIds: string[];
  weekKey: string;
  delta: number;
  reason: string;
}

export type TeammateBondLevel = "Frío" | "Cordial" | "Cómplice" | "Dupla Histórica";

export interface TeammateBond {
  playerId: string;
  displayName: string;
  clubName?: string;
  affinity: number; // 0..100
  level: TeammateBondLevel;
  lastWeekKey: string;
  archived?: boolean;
}

export interface ProRivalry {
  playerId: string;
  displayName: string;
  clubName: string;
  relation: "AMIGO" | "RIVAL";
  intensity: number; // 0..100
  h2hWins: number;
  h2hLosses: number;
  lastNote: string;
  lastWeekKey: string;
}

export interface LegendSocialGraph {
  teammateBonds: Record<string, TeammateBond>;
  proRivalries: Record<string, ProRivalry>;
}

export interface LegendSocialWeeklyBudget {
  weekKey: string;
  moraleDeltaUsed: number;
  hypeDeltaUsed: number;
  affinityByActor: Record<string, number>;
  rivalryByActor: Record<string, number>;
  interactionsByActor: Record<string, number>;
}

export type LegendDayOffPlanId =
  | "team_dinner"
  | "rival_duo"
  | "personal_rest"
  | "coach_coffee"
  | "fa_pro_train"
  | "fa_agent_call";

export interface LegendDayOffState {
  lastUsedWeekKey: string | null;
  lastPlan: LegendDayOffPlanId | null;
  lastSummary?: string;
}

export type LegendPlayoffTalkApproach = "leader" | "fire" | "tactical" | "humor";

export interface LegendPlayoffTalkBonus {
  approach: LegendPlayoffTalkApproach;
  moraleBoost: number;
  clutchBoost: number;
  entryBoost: number;
  matchMod: number; // bounded [-0.015, +0.035]
  label: string;
  outcomeText: string;
  appliedMatchId: string;
}

export interface LegendCareerState {
  version: number;
  saveVersion?: number;
  saveId?: string;
  originMode?: "custom" | "real_pro";
  realPlayerId?: string;
  realPlayerOriginClub?: string | null;
  season: number;
  stepInSeason: number;
  phase: LegendPhaseId;
  phaseMatchIndex: number; // 0, 1, 2 within current phase
  phaseWins: number;
  phaseLosses: number;

  // VCT 2027 qualification & Partner Play-In state
  qualifiedToMasters1: boolean;
  qualifiedToMasters2: boolean;
  partnerDroppedToPlayIns: boolean;
  eliminatedCurrentSplit: boolean;
  recessWeeksRemaining: number;
  rosterLocked: boolean;
  rosterLockReason: string;
  openPayoutsEarned: {
    kickoffOrCup: boolean;
    masters: boolean;
    champions: boolean;
  };

  activeMapPool: MapName[];
  activeMetaPatch?: import("../../core/index.ts").SeasonMetaPatch;
  player: LegendPlayerState;
  club: LegendClubState;

  // Pre-match & weekly configuration
  weeklyTraining: LegendTrainingId;
  preMatchFocus: LegendMatchFocusId;
  preMatchAgent: string | null;

  // Active fixtures & events
  nextMatch: LegendMatchFixture | null;
  lastMatch: LegendLastMatchSummary | null;
  pendingDilemma: LegendDilemma | null;
  pendingMvpInterview: LegendMvpInterviewPrompt | null;
  pendingSeasonRecap: LegendSeasonRecap | null;
  offers: LegendContractOffer[];
  tryoutCooldownSteps: number;

  // Expiring contracts & Free Agency
  isFreeAgent?: boolean;
  freeAgentReason?: string;
  pendingRenewalOffer?: LegendRenewalOffer | null;
  offseasonTryoutsLeft?: number;
  contractRatingScore?: number;
  contractStatusLabel?: LegendContractStatusLabel;
  contractNote?: string;
  seasonSeriesWins?: number;
  seasonSeriesLosses?: number;

  // Tracking & Legacy
  phaseLog: Record<LegendPhaseId, LegendPhaseOutcome>;
  cpTable: LegendCircuitLeaderboardRow[];
  trophies: LegendTrophy[];
  achievements: string[];
  seasonHistory: LegendSeasonRecord[];
  seasonRecaps: LegendSeasonRecap[];
  mvpInterviewsCompleted?: number;
  news: LegendNewsItem[];
  financeLog: LegendFinanceEntry[];
  streaming?: LegendStreamingState;
  instaVal?: InstaValState;
  socialEvents?: SocialEvent[];
  socialGraph?: LegendSocialGraph;
  socialBudget?: LegendSocialWeeklyBudget;
  dayOffState?: LegendDayOffState;
  playoffTalkBonus?: LegendPlayoffTalkBonus | null;
  injury?: LegendInjuryState | null;
  recordBook?: VctRecordBook;
  recordMilestones?: string[];
  retired: boolean;
  lastSavedAt: string;
}

export interface LegendViewerPayload {
  teamA: string;
  teamB: string;
  series: SeriesResult;
  label: string;
  meta: BroadcastMatchMeta;
  userTeamIdx: 0 | 1;
  fixture: LegendMatchFixture;
  preMatchFocus: LegendMatchFocusId;
  liveRecordAlerts?: LiveRecordBreakAlert[];
  preMatchRecordThresholds?: Record<RecordId, number>;
}

export interface LegendSavePayload {
  format: "vct-sim-legend-save";
  version: 1;
  exportedAt: string;
  career: LegendCareerState;
}

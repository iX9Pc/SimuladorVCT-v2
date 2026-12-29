export type Region = "AMERICAS" | "EMEA" | "PACIFIC" | "CHINA";

export type CoreRole = "Duelista" | "Iniciador" | "Controlador" | "Centinela";
export type RoleName = CoreRole | "Flex";
export type AxisName = "macro" | "util" | "entrada" | "defensa" | "flex";

export type MapName =
  | "Ascent"
  | "Bind"
  | "Breeze"
  | "Haven"
  | "Lotus"
  | "Split"
  | "Sunset"
  | "Abyss"
  | "Corrode"
  | "Fracture"
  | "Icebox"
  | "Pearl"
  | "Summit";

export type SeriesFormat = 1 | 3 | 5;
export type StartingSide = "ATK" | "DEF";
export type EconType = "Pistol" | "Eco" | "Force" | "Full";

export interface Player {
  /** Identificador estable (slug o ID único) para evitar colisiones por cambio de nick u homónimos */
  id?: string;
  /** ID numérico opcional en VLR.gg para trazabilidad con el scraper */
  vlrId?: string;
  n: string;
  r: string;
  aim: number;
  fd: number;
  clutch: number;
  entry: number;
  util: number;
  igl: number;
  conf: number;
  cons: number;
  pot: number;
  sub: number;
  /** Modificador inyectado por el Modo Manager (moral/fatiga/entrenamiento) */
  _mgrMod?: number;
  /** Maestría aprendida de Hush en Modo Manager (0 a 1) */
  _hushMastery?: number;
  /** Pool de agentes específico de este jugador en Modo Manager (aislado de PLAYER_AGENTS global) */
  _agentPool?: string[];
}

export interface CoachRubric {
  reviewedAt: string;
  rationale: string;
}

export interface Coach {
  n: string;
  macro: number;
  micro: number;
  adapt: number;
  dev: number;
  disc: number;
  rubric?: CoachRubric;
}

export interface TeamMeta {
  reg: Region;
  color: string;
  logo: string;
  code: string;
  logoCls: string;
}

export interface TeamEntryJson extends TeamMeta {
  players: Player[];
}

export interface TeamsJson {
  dataVersion?: string;
  updated: string;
  source: string;
  teams: Record<string, TeamEntryJson>;
}

export type CoachesJson = Record<string, Coach>;

export interface AcademyClubInfo {
  rank: number | null;
  quality: number | null;
  hasOwnAcademy: boolean;
}

export interface AcademiesJson {
  scale: { min: number; max: number };
  regionalTier2: Record<Region, number>;
  clubs: Record<string, AcademyClubInfo>;
}

/** Mapa de composiciones manuales por mapa (o "DEFAULT") -> { [playerName]: agentName } */
export type CustomCompMap = Partial<Record<MapName | "DEFAULT", Record<string, string>>>;

/** Bonos de preparación táctica por mapa (ej. +0.025 en Ascent desde Modo Manager) */
export type MapPrepMap = Partial<Record<MapName, number>>;

export interface TeamInput {
  name: string;
  players: Player[];
  coach: Coach;
  customComp?: CustomCompMap;
  mapPrep?: MapPrepMap;
}

export type AxisRecord = Record<AxisName, number>;

export interface CompConfig {
  rol_puntos: Record<RoleName, AxisRecord>;
  ideal: AxisRecord;
  decrecimiento: readonly [number, number, number];
  rol_secundario: number;
  factor_eje: number;
  tope_eje: number;
  bonus_equilibrio: number;
  mapa_mult: number;
}

export interface MapConfig {
  desc: string;
  aim: number;
  fd: number;
  util: number;
  entry: number;
  clu: number;
  igl: number;
  atkBias: number;
  defBias: number;
  longRange: boolean;
  preferWall: boolean;
  axisMult: AxisRecord;
}

export type EntryType = "dive" | "hybrid" | "contact";
export type InitType = "recon" | "flash" | "hybrid";
export type SmokeType = "pure" | "hybrid_dome" | "hybrid_wall";
export type SentinelType = "pure" | "hybrid";

export interface AgentConfig {
  role: CoreRole;
  secondaryRole: CoreRole | null;
  entryType?: EntryType;
  initType?: InitType;
  smokeType?: SmokeType;
  sentinelType?: SentinelType;
  cannotSoloRole: boolean;
  op: boolean;
  ecoBoost: number;
  hush?: boolean;
  wall?: boolean;
  maps: Record<MapName, number>;
}

export interface AgentAssignment {
  playerName: string;
  agent: string;
  role: CoreRole;
  mapFit: number;
  comfort: boolean;
  isOpBoost: boolean;
  hushMastery: number;
  ecoBoost: number;
  manual?: boolean;
}

export interface CompositionEval {
  roleCounts: Record<RoleName, number>;
  pts: AxisRecord;
  bonuses: AxisRecord;
  eqBonus: number;
  varianceBoost: number;
  isBalanced: boolean;
  archetype: string;
  warnings: string[];
  synergies: string[];
}

export interface TeamCompDraft {
  mapName: MapName;
  assignments: AgentAssignment[];
  compScore: number;
  bonuses: AxisRecord;
  eqBonus: number;
  varianceBoost: number;
  archetype: string;
  synergies: string[];
  warnings: string[];
  tags: string[];
}

export interface MapProfileEntry {
  mapName: MapName;
  score: number;
  comp: TeamCompDraft;
}

export interface TeamMapProfile {
  byMap: Partial<Record<MapName, MapProfileEntry>>;
  sorted: MapProfileEntry[];
  best: MapProfileEntry[];
  worst: MapProfileEntry;
}

export interface Duel1v1Result {
  repLeft: Player;
  reasonLeft: string;
  repRight: Player;
  reasonRight: string;
  score1v1: [number, number];
  winnerPlayer: Player;
  winnerTeamName: string;
  winnerCoachName: string;
  chosenRole: "Equipo A" | "Equipo B";
  teamA: TeamInput;
  teamB: TeamInput;
}

export interface VetoStep {
  step: number;
  type: "ban" | "pick" | "decider";
  actor: string;
  mapName: MapName;
  detail: string;
}

export interface ScheduledMap {
  mapName: MapName;
  pickedBy: string;
  sideChooser: string;
  sideChosen: StartingSide;
  atkTeamName: string;
  defTeamName: string;
}

export interface VetoResult {
  duel: Duel1v1Result;
  steps: VetoStep[];
  scheduledMaps: ScheduledMap[];
}

export interface MatchUnit {
  p: Player;
  agent: string;
  agentRole: CoreRole;
  agentFit: number;
  comfort: boolean;
  isOpBoost: boolean;
  hushMastery: number;
  ecoBoost: number;
  form: number;
}

export interface MatchTeamState {
  name: string;
  coach: Coach;
  comp: TeamCompDraft;
  units: MatchUnit[];
}

export interface KillEvent {
  k: string;
  v: string;
  fb: boolean;
  tr: boolean;
  as: string | null;
}

export interface ClutchInfo {
  id: string;
  x: number;
  won: boolean;
}

export type CoachTier = "basic" | "tactical" | "mastermind";
export type RadarTacticalHint = "default" | "fast_exec" | "slow_control" | "stack_retake";

export interface TacticalDirectiveModifiers {
  openingMult?: number;
  midRoundMult?: number;
  clutchBonus?: number;
  ecoBoost?: number;
  varianceDelta?: number;
  suppressEnemyMvp?: number;
}

export interface TacticalDirective {
  id: string;
  title: string;
  shortTag: string;
  statGate: "OVR" | "MAC" | "MIC" | "ADP" | "DISC";
  statValue: number;
  tierRequired: CoachTier;
  risk: "bajo" | "medio" | "alto";
  durationRounds: number;
  summary: string;
  radarHint: RadarTacticalHint;
  modifiers: TacticalDirectiveModifiers;
}

export interface LiveTimeoutPrompt {
  mapIdx: number;
  mapName?: string;
  roundNum: number;
  teamIdx: 0 | 1;
  coachName: string;
  coachOvr: number;
  coachTier: CoachTier;
  reason: string;
  diagnosis: string;
  score: [number, number];
  timeoutsRemaining: number;
  options: TacticalDirective[];
}

export interface TimeoutEvent {
  ti: 0 | 1;
  coach: string;
  team: string;
  scoreCtx: string;
  directiveTitle?: string;
  coachTier?: CoachTier;
  diagnosis?: string;
}

export interface ReviveEvent {
  type: "SAGE_RES" | "CLOVE_ULT";
  agent: "Sage" | "Clove";
  casterId: string;
  targetId: string;
  afterEventIdx: number;
  succeeded: boolean;
}

export interface HighlightEvent {
  r: number;
  t: "ace" | "cl" | "mk" | "up" | "to";
  x: string;
}

export interface RoundResult {
  n: number;
  before: [number, number];
  win: 0 | 1;
  econ: [EconType, EconType];
  ev: KillEvent[];
  revives?: ReviveEvent[];
  cl: ClutchInfo | null;
  hl: HighlightEvent[];
  timeouts: TimeoutEvent[];
  survivors: string[];
  score: [number, number];
  radarHint?: RadarTacticalHint;
  activeDirectiveLabel?: string;
}

export interface MatchResult {
  teams: [MatchTeamState, MatchTeamState];
  comps: [TeamCompDraft, TeamCompDraft];
  rounds: RoundResult[];
  sc: [number, number];
  mapName: MapName;
  leftStartsAtk: boolean;
  pickedBy: string;
  sideChooser: string;
  sideChosen: StartingSide;
}

export interface SeriesResult {
  format: SeriesFormat;
  vetoData: VetoResult;
  maps: MatchResult[];
  seriesScore: [number, number];
  revealedMaps: number;
  activeTab: number | "SERIES";
}

export interface SimOptions {
  /** Exponente de sensibilidad de fuerza (por defecto 1.5) */
  exp?: number;
  /** Inyección pura del bono de forma persistente (sin acoplar window) */
  getPersistentFormBonus?: (playerName: string) => number;
  /** Parche de meta anual activo (2027 base, 2028+ rotativo) */
  metaPatch?: import("./metaPatch.ts").SeasonMetaPatch | null;
}

export interface VetoOptions {
  forcedFirstMap?: MapName | "AUTO";
  activeMaps?: readonly MapName[];
  /** Parche de meta anual activo */
  metaPatch?: import("./metaPatch.ts").SeasonMetaPatch | null;
}

export interface SeriesOptions extends SimOptions, VetoOptions {
  startProgressive?: boolean;
}

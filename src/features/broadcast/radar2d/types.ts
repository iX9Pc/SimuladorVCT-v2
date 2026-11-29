import type { EconType, RoleName, RoundResult } from "../../../core/index.ts";

export const GRID = 96;
export const LOS_GRID = 256;
export const TICK_RATE = 20;
export const DT = 1 / TICK_RATE; // 0.05s fixed timestep
export const MAX_RUN_SPEED = 5.6; // grid units / sec (~6.4 m/s Valorant run speed)
export const WALK_SPEED = 3.2; // grid units / sec (shift-walk / tactical clear)
export const ENGAGE_SPEED = 0.75; // grid units / sec (counter-strafe while shooting)
export const FOV_DEG = 103; // Official Valorant horizontal FOV
export const FOV_RAD = (FOV_DEG * Math.PI) / 180;

export type Point2D = [number, number];

export type AgentState =
  | "IDLE"
  | "MOVING_TO_OBJECTIVE"
  | "HOLDING_ANGLE"
  | "ENGAGING"
  | "RELOADING"
  | "RETREATING"
  | "PLANTING"
  | "DEFUSING"
  | "DEAD";

export type RoundPhase =
  | "BUY_SPAWN"
  | "EXECUTE"
  | "PLANT"
  | "POST_PLANT"
  | "RETAKE"
  | "ROUND_END";

export interface WallSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export type DoorState = "CLOSED" | "OPENING" | "OPEN" | "CLOSING";

export interface NavDoor {
  id: string;
  label: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cx: number;
  cy: number;
  halfLen: number;
  baseAngle: number;
  nx: number;
  ny: number;
}

export interface DoorSnapshot {
  id: string;
  label: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cx: number;
  cy: number;
  openProgress: number; // 0 = closed, 1 = rotated 90° open
  state: DoorState;
}

export interface HoldSpot {
  pt: Point2D;
  lookAngle: number;
  label: string;
}

export interface NavSite {
  id: string;
  pt: Point2D;
  chokes: Point2D[];
  choke: Point2D;
  retakes: Point2D[];
  retake: Point2D;
  holdSpots: HoldSpot[];
  postPlantSpots: HoldSpot[];
}

export interface NavMesh {
  walk: Uint8Array;
  wallDist: Int16Array;
  losBlock: Uint8Array;
  wallSegments: WallSegment[];
  doors: NavDoor[];
  sites: NavSite[];
  atkPt: Point2D;
  defPt: Point2D;
  midPt: Point2D;
  midHold: HoldSpot;
  snap: (gx: number, gy: number, minDist?: number) => Point2D;
  nearestWalkable: (gx: number, gy: number, minDist?: number) => Point2D;
}

export interface MapAssetEntry {
  img: HTMLImageElement | null;
  rotSteps: number;
  nav: NavMesh | null;
  ready: boolean;
  failed: boolean;
  listeners: Array<(entry: MapAssetEntry) => void>;
}

export interface WeaponProfile {
  name: string;
  fireInterval: number; // seconds between shots
  magSize: number;
  reloadDuration: number;
  bodyDmg: number;
  headDmg: number;
  baseAccuracy: number; // 0..1 at ideal range while stationary
  headshotBase: number; // 0..1 base HS probability on hit
  idealRange: number;
  maxRange: number;
  movePenalty: number; // accuracy multiplier penalty when moving fast
}

export interface RadarActorMeta {
  id: string;
  ti: 0 | 1;
  isAtk: boolean;
  roleClass: RoleName;
  name: string;
  short: string;
  agent: string;
  aim: number;
  fd: number;
  clutch: number;
  entry: number;
  utilStat: number;
  isOpBoost: boolean;
  weapon: WeaponProfile;
  reactionTime: number; // 0.15s - 0.35s
}

export interface ActorSnapshot {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  hp: number;
  maxHp: number;
  ammo: number;
  maxAmmo: number;
  state: AgentState;
  targetId: string | null;
  hasSpike: boolean;
  path: Point2D[];
  visibleEnemies: string[];
  plantProgress: number;
  defuseProgress: number;
}

export interface BulletTrace {
  t: number;
  fromId: string;
  toId: string;
  fromPos: Point2D;
  toPos: Point2D;
  hit: boolean;
  headshot: boolean;
  killed: boolean;
  ti: 0 | 1;
}

export interface RadarUtility {
  type: "smoke" | "flash" | "recon" | "revive";
  ti: 0 | 1;
  isAtk: boolean;
  start: number;
  end: number;
  x: number;
  y: number;
  r: number;
  agent?: "Sage" | "Clove";
}

export interface RadarEvent {
  t: number;
  k: string;
  v: string;
  as: string | null;
  fb: boolean;
  tr: boolean;
  headshot: boolean;
  weapon: string;
  dist: number;
  tacTag: string;
  kPos: Point2D;
  vPos: Point2D;
}

export interface RadarReviveEvent {
  t: number;
  type: "SAGE_RES" | "CLOVE_ULT";
  agent: "Sage" | "Clove";
  casterId: string;
  targetId: string;
  pos: Point2D;
  succeeded: boolean;
  expiredAt?: number;
}

export type DebugLogKind =
  | "DETECT"
  | "SHOT"
  | "KILL"
  | "REVIVE"
  | "STUCK"
  | "GUARD"
  | "PHASE"
  | "ROTATE"
  | "DOOR";

export interface DebugLogEntry {
  t: number;
  kind: DebugLogKind;
  actorId?: string;
  message: string;
}

export interface LosPair {
  a: string;
  b: string;
  mutual: boolean;
}

export interface SimFrame {
  t: number;
  phase: RoundPhase;
  actors: Record<string, ActorSnapshot>;
  losPairs: LosPair[];
  doors?: DoorSnapshot[];
  spikePos: Point2D;
  spikePlanted: boolean;
  spikeDefused: boolean;
  spikeExploded: boolean;
  atkAlive: number;
  defAlive: number;
}

export interface RoundPlan {
  mapName: string;
  nav: NavMesh | null;
  round: RoundResult;
  atkTi: 0 | 1;
  defTi: 0 | 1;
  atkEcon: EconType;
  defEcon: EconType;
  strategy: string;
  targetSite: { id: string; pt: Point2D };
  actors: Record<string, RadarActorMeta>;
  frames: SimFrame[];
  events: RadarEvent[];
  revives: RadarReviveEvent[];
  traces: BulletTrace[];
  utilities: RadarUtility[];
  debugLogs: DebugLogEntry[];
  plantTime: number | null;
  defuseTime: number | null;
  simWinnerTi: 0 | 1;
  winReason: string;
  duration: number;
}

export interface RadarThemeColors {
  isLight: boolean;
  bg: string;
  fg: string;
  mut: string;
  atk: string;
  def: string;
  a: string;
  b: string;
  gold: string;
  ok: string;
  red: string;
  cyan: string;
  purple: string;
}

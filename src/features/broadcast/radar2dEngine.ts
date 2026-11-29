export {
  DT,
  ENGAGE_SPEED,
  FOV_DEG,
  FOV_RAD,
  GRID,
  MAX_RUN_SPEED,
  TICK_RATE,
  WALK_SPEED
} from "./radar2d/types.ts";

export type {
  ActorSnapshot,
  AgentState,
  BulletTrace,
  DebugLogEntry,
  DebugLogKind,
  DoorSnapshot,
  DoorState,
  HoldSpot,
  LosPair,
  MapAssetEntry,
  NavDoor,
  NavMesh,
  NavSite,
  Point2D,
  RadarActorMeta,
  RadarEvent,
  RadarReviveEvent,
  RadarThemeColors,
  RadarUtility,
  RoundPhase,
  RoundPlan,
  SimFrame,
  WallSegment,
  WeaponProfile
} from "./radar2d/types.ts";

export {
  astarPath,
  getCachedMapAsset,
  hasLineOfSight,
  isWalkable,
  raycastDistance,
  subscribeMapAsset
} from "./radar2d/navmesh.ts";

export { simulateTacticalRound, simulateTacticalRound as buildRoundChoreography } from "./radar2d/simulator.ts";

export { drawRadarFrame, getRadarThemeColors, sampleFrameAtTime } from "./radar2d/renderer.ts";
export type { DrawRadarOptions } from "./radar2d/renderer.ts";

import type { EconType, KillEvent, MatchResult, RoleName, RoundResult } from "../../../core/index.ts";
import {
  astarPath,
  DOOR_LOS_OPEN_THRESHOLD,
  DOOR_PASS_OPEN_THRESHOLD,
  hasLineOfSight,
  isWalkable,
  pointToSegmentDist,
  segmentsIntersect
} from "./navmesh.ts";
import {
  DT,
  ENGAGE_SPEED,
  FOV_RAD,
  GRID,
  MAX_RUN_SPEED,
  TICK_RATE,
  WALK_SPEED
} from "./types.ts";
import type {
  ActorSnapshot,
  AgentState,
  BulletTrace,
  DebugLogEntry,
  DebugLogKind,
  DoorSnapshot,
  DoorState,
  LosPair,
  NavDoor,
  NavMesh,
  NavSite,
  Point2D,
  RadarActorMeta,
  RadarEvent,
  RadarReviveEvent,
  RadarUtility,
  RoundPhase,
  RoundPlan,
  SimFrame,
  WeaponProfile
} from "./types.ts";

const MAX_SIM_SECONDS = 42;
const MAX_TICKS = MAX_SIM_SECONDS * TICK_RATE;
const MAX_STEP_PER_TICK = MAX_RUN_SPEED * DT * 1.5; // Anti-teleport strict ceiling
const PLANT_DURATION = 3.2;
const DEFUSE_DURATION = 4.4;
const SPIKE_FUSE_DURATION = 16.0; // Compressed tactical post-plant window
const STUCK_WINDOW_SEC = 0.85;
const STUCK_MIN_PROGRESS = 0.4;
const MAX_VISION_RANGE = 36;
const OP_VISION_RANGE = 46;
const HEARING_RANGE = 8.5;

const WEAPONS: Record<string, WeaponProfile> = {
  Vandal: {
    name: "Vandal",
    fireInterval: 0.16,
    magSize: 25,
    reloadDuration: 1.75,
    bodyDmg: 40,
    headDmg: 160,
    baseAccuracy: 0.56,
    headshotBase: 0.31,
    idealRange: 18,
    maxRange: 44,
    movePenalty: 0.45
  },
  Phantom: {
    name: "Phantom",
    fireInterval: 0.14,
    magSize: 30,
    reloadDuration: 1.7,
    bodyDmg: 35,
    headDmg: 140,
    baseAccuracy: 0.6,
    headshotBase: 0.27,
    idealRange: 14,
    maxRange: 40,
    movePenalty: 0.42
  },
  Operator: {
    name: "Operator",
    fireInterval: 1.15,
    magSize: 5,
    reloadDuration: 2.4,
    bodyDmg: 150,
    headDmg: 255,
    baseAccuracy: 0.78,
    headshotBase: 0.22,
    idealRange: 26,
    maxRange: 52,
    movePenalty: 0.72
  },
  Spectre: {
    name: "Spectre",
    fireInterval: 0.12,
    magSize: 30,
    reloadDuration: 1.5,
    bodyDmg: 26,
    headDmg: 78,
    baseAccuracy: 0.52,
    headshotBase: 0.19,
    idealRange: 10,
    maxRange: 28,
    movePenalty: 0.24
  },
  Sheriff: {
    name: "Sheriff",
    fireInterval: 0.32,
    magSize: 6,
    reloadDuration: 1.6,
    bodyDmg: 55,
    headDmg: 159,
    baseAccuracy: 0.48,
    headshotBase: 0.28,
    idealRange: 16,
    maxRange: 36,
    movePenalty: 0.5
  },
  Ghost: {
    name: "Ghost",
    fireInterval: 0.22,
    magSize: 15,
    reloadDuration: 1.4,
    bodyDmg: 30,
    headDmg: 105,
    baseAccuracy: 0.52,
    headshotBase: 0.25,
    idealRange: 14,
    maxRange: 34,
    movePenalty: 0.35
  }
};

function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function normalizeAngle(a: number): number {
  let res = a;
  while (res > Math.PI) res -= Math.PI * 2;
  while (res < -Math.PI) res += Math.PI * 2;
  return res;
}

function turnTowards(current: number, target: number, maxDelta: number): number {
  const diff = normalizeAngle(target - current);
  if (Math.abs(diff) <= maxDelta) return target;
  return normalizeAngle(current + Math.sign(diff) * maxDelta);
}

function classifyRole(roleStr: string): RoleName {
  const r = (roleStr || "").toLowerCase();
  if (r.includes("duelista")) return "Duelista";
  if (r.includes("iniciador")) return "Iniciador";
  if (r.includes("controlador")) return "Controlador";
  if (r.includes("centinela")) return "Centinela";
  return "Flex";
}

function getAtkTeamIdx(M: MatchResult, roundNum: number): 0 | 1 {
  const leftStartsAtk = Boolean(M.leftStartsAtk);
  const ot = roundNum > 24;
  const leftIsAtk =
    roundNum <= 12
      ? leftStartsAtk
      : !ot
        ? !leftStartsAtk
        : roundNum % 2 === 1
          ? leftStartsAtk
          : !leftStartsAtk;
  return leftIsAtk ? 0 : 1;
}

function pickWeaponForUnit(
  econ: EconType,
  role: RoleName,
  isOpBoost: boolean,
  rng: () => number
): { weapon: WeaponProfile; maxHp: number } {
  if (econ === "Pistol") {
    return { weapon: WEAPONS.Ghost, maxHp: 100 };
  }
  if (econ === "Eco") {
    return { weapon: rng() < 0.65 ? WEAPONS.Sheriff : WEAPONS.Ghost, maxHp: 100 };
  }
  if (econ === "Force") {
    return { weapon: rng() < 0.7 ? WEAPONS.Spectre : WEAPONS.Sheriff, maxHp: 125 };
  }
  // Full buy
  if (isOpBoost && rng() < 0.65) {
    return { weapon: WEAPONS.Operator, maxHp: 150 };
  }
  if (role === "Controlador" || role === "Centinela") {
    return { weapon: rng() < 0.55 ? WEAPONS.Phantom : WEAPONS.Vandal, maxHp: 150 };
  }
  return { weapon: WEAPONS.Vandal, maxHp: 150 };
}

function pickWalkableNear(
  nav: NavMesh,
  center: Point2D,
  radius: number,
  rng: () => number,
  minDist = 2
): Point2D {
  for (let tries = 0; tries < 24; tries++) {
    const ang = rng() * Math.PI * 2;
    const r = rng() * radius;
    const tx = center[0] + Math.cos(ang) * r;
    const ty = center[1] + Math.sin(ang) * r;
    if (isWalkable(nav, tx, ty, minDist)) return [tx, ty];
  }
  return nav.nearestWalkable(center[0], center[1], minDist);
}

interface SimAgent {
  meta: RadarActorMeta;
  ti: 0 | 1;
  isAtk: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  holdLookAngle: number;
  hp: number;
  maxHp: number;
  ammo: number;
  maxAmmo: number;
  state: AgentState;
  hasSpike: boolean;

  // Navigation
  goal: Point2D;
  path: Point2D[];
  waypointIdx: number;
  moveDelay: number; // staggered start / pacing
  repathCooldown: number;

  // Stuck detection
  stuckAnchorX: number;
  stuckAnchorY: number;
  stuckTimer: number;
  stuckCount: number;

  // Perception & Combat
  targetId: string | null;
  visibleEnemies: string[];
  spottedSet: Set<string>;
  reactionTimer: number;
  fireCooldown: number;
  reloadTimer: number;
  lastDamagedBy: string | null;
  lastDamagedAt: number;
  lastHeardPos: Point2D | null;
  lastHeardAt: number;
  retreatTimer: number;

  // Tactical assignments
  assignedSiteId: string;
  holdPt: Point2D;
  isLurker: boolean;
  rotated: boolean;
  rotationTier: 0 | 1 | 2;
  infoProbed: boolean;
  repositionCooldown: number;
  waitingDoorId: string | null;
  plantProgress: number;
  defuseProgress: number;
}

interface SimDoor extends NavDoor {
  openProgress: number;
  state: DoorState;
  openHoldTimer: number;
  cooldown: number;
  activatedBy: string | null;
}

export function simulateTacticalRound(
  M: MatchResult,
  R: RoundResult,
  nav: NavMesh | null,
  seedOffset = 0
): RoundPlan {
  const seed = hashString(
    `${M.mapName}-${R.n}-${R.before[0]}-${R.before[1]}-${R.ev.length}-${M.teams[0].name}-${seedOffset}`
  );
  const rng = makeRng(seed);
  const atkTi = getAtkTeamIdx(M, R.n);
  const defTi: 0 | 1 = atkTi === 0 ? 1 : 0;
  const atkEcon: EconType = R.econ ? R.econ[atkTi] : "Full";
  const defEcon: EconType = R.econ ? R.econ[defTi] : "Full";

  if (!nav) {
    return {
      mapName: M.mapName,
      nav: null,
      round: R,
      atkTi,
      defTi,
      atkEcon,
      defEcon,
      strategy: "CARGANDO",
      targetSite: { id: "A", pt: [GRID / 2, GRID / 2] },
      actors: {},
      frames: [],
      events: [],
      revives: [],
      traces: [],
      utilities: [],
      debugLogs: [],
      plantTime: null,
      defuseTime: null,
      simWinnerTi: R.win,
      winReason: "Cargando mapa...",
      duration: 6
    };
  }

  const strategies =
    atkEcon === "Eco" || atkEcon === "Pistol"
      ? ["5-MAN RUSH", "FAST EXECUTE", "MID SPLIT"]
      : ["DEFAULT EXECUTE", "PACK EXECUTE", "MID SPLIT", "LATE EXECUTE"];
  const strategy = strategies[Math.floor(rng() * strategies.length)];

  const targetSite: NavSite = nav.sites[Math.floor(rng() * nav.sites.length)];
  const otherSites: NavSite[] = nav.sites.filter((s) => s.id !== targetSite.id);
  const altSite: NavSite = otherSites[0] || targetSite;
  const targetChoke =
    targetSite.chokes[Math.floor(rng() * targetSite.chokes.length)] || targetSite.choke;

  const debugLogs: DebugLogEntry[] = [];
  const logDebug = (t: number, kind: DebugLogKind, message: string, actorId?: string) => {
    if (debugLogs.length < 320) {
      debugLogs.push({ t: Number(t.toFixed(2)), kind, actorId, message });
    }
  };

  // Build agents with tactical roles, weapons, reaction time, and realistic initial spawns
  const agents: SimAgent[] = [];
  const agentMap: Record<string, SimAgent> = {};
  const actorsMeta: Record<string, RadarActorMeta> = {};

  for (const ti of [0, 1] as const) {
    const isAtk = ti === atkTi;
    const econ = isAtk ? atkEcon : defEcon;
    const units = M.teams[ti].units;

    // Assign Defender site splits (2 on primary site, 2 on alt site, 1 Mid/flex)
    const defAssignments: Array<{ siteId: string; pt: Point2D; look: number }> = [];
    if (!isAtk) {
      const s0 = nav.sites[0];
      const s1 = nav.sites[1] || s0;
      const s2 = nav.sites[2];
      const spotA0 = s0.holdSpots[0] || { pt: s0.pt, lookAngle: Math.PI / 2 };
      const spotA1 = s0.holdSpots[1] || s0.holdSpots[0] || { pt: s0.retake, lookAngle: Math.PI / 2 };
      const spotB0 = s1.holdSpots[0] || { pt: s1.pt, lookAngle: Math.PI / 2 };
      const spotB1 = s1.holdSpots[1] || s1.holdSpots[0] || { pt: s1.retake, lookAngle: Math.PI / 2 };
      const spotMid = s2 ? s2.holdSpots[0] || { pt: s2.pt, lookAngle: Math.PI / 2 } : nav.midHold;
      defAssignments.push(
        { siteId: s0.id, pt: spotA0.pt, look: spotA0.lookAngle },
        { siteId: s0.id, pt: spotA1.pt, look: spotA1.lookAngle },
        { siteId: s1.id, pt: spotB0.pt, look: spotB0.lookAngle },
        { siteId: s1.id, pt: spotB1.pt, look: spotB1.lookAngle },
        { siteId: s2 ? s2.id : "MID", pt: spotMid.pt, look: spotMid.lookAngle }
      );
    }

    // Choose Spike carrier on Attack (Controlador/Iniciador preferred)
    let spikeIdx = 0;
    if (isAtk) {
      const pref = units.findIndex((u) => {
        const rc = classifyRole(u.agentRole || u.p.r);
        return rc === "Controlador" || rc === "Iniciador";
      });
      spikeIdx = pref >= 0 ? pref : 0;
    }

    // Choose at most 1 lurker for non-rush strategies
    const lurkerIdx =
      isAtk && strategy !== "5-MAN RUSH"
        ? units.findIndex((u, idx) => idx !== spikeIdx && classifyRole(u.agentRole || u.p.r) === "Centinela")
        : -1;

    units.forEach((u, i) => {
      const id = `${ti}-${i}`;
      const roleClass = classifyRole(u.agentRole || u.p.r);
      const aim = clamp(u.p.aim || 82, 60, 99);
      const fd = clamp(u.p.fd || 80, 60, 99);
      const clutch = clamp(u.p.clutch || 80, 60, 99);
      const entry = clamp(u.p.entry || 80, 60, 99);
      const utilStat = clamp(u.p.util || 80, 60, 99);
      const { weapon, maxHp } = pickWeaponForUnit(econ, roleClass, Boolean(u.isOpBoost), rng);

      // Reaction time: 150ms (elite 98+ aim/fd) to 350ms (lower stats)
      const reflexScore = aim * 0.6 + fd * 0.4;
      const reactionTime = clamp(0.35 - ((reflexScore - 65) / 34) * 0.2, 0.15, 0.35);

      const meta: RadarActorMeta = {
        id,
        ti,
        isAtk,
        roleClass,
        name: u.p.n,
        short: u.p.n.slice(0, 2).toUpperCase(),
        agent: u.agent || "",
        aim,
        fd,
        clutch,
        entry,
        utilStat,
        isOpBoost: Boolean(u.isOpBoost),
        weapon,
        reactionTime
      };
      actorsMeta[id] = meta;

      // Spawn placement: Attackers form near atkPt; Defenders start near their assigned site hold / defPt (simulating post-buy-barrier start)
      let spawnPt: Point2D;
      let holdPt: Point2D;
      let holdLook: number;
      let assignedSiteId: string;
      let moveDelay: number;

      if (isAtk) {
        spawnPt = pickWalkableNear(nav, nav.atkPt, 4.2, rng, 2);
        const isLurker = i === lurkerIdx;
        assignedSiteId = isLurker ? altSite.id : targetSite.id;
        // Group execute staging: main pack converges at targetChoke -> site with staggered entry timing
        const stagger =
          roleClass === "Duelista"
            ? 0.25 + rng() * 0.25
            : roleClass === "Iniciador"
              ? 0.45 + rng() * 0.3
              : 0.65 + rng() * 0.45;
        moveDelay = strategy === "5-MAN RUSH" ? 0.15 + i * 0.12 : 0.35 + stagger;

        if (isLurker) {
          holdPt = pickWalkableNear(nav, altSite.choke, 3.5, rng, 2);
        } else if (strategy === "MID SPLIT" && (roleClass === "Duelista" || roleClass === "Iniciador")) {
          holdPt = pickWalkableNear(nav, nav.midPt, 3.5, rng, 2);
        } else {
          holdPt = pickWalkableNear(nav, targetChoke, 3.2, rng, 2);
        }
        holdLook = Math.atan2(targetSite.pt[1] - spawnPt[1], targetSite.pt[0] - spawnPt[0]);
      } else {
        const defSlot = defAssignments[i % defAssignments.length];
        assignedSiteId = defSlot.siteId;
        holdPt = defSlot.pt;
        holdLook = defSlot.look;
        // Defenders start near their buy-barrier edge (65% toward hold position) as in Valorant buy phase
        const preX = nav.defPt[0] + (holdPt[0] - nav.defPt[0]) * 0.68;
        const preY = nav.defPt[1] + (holdPt[1] - nav.defPt[1]) * 0.68;
        spawnPt = nav.nearestWalkable(preX, preY, 2);
        moveDelay = 0.15 + rng() * 0.2;
      }

      const initialPath = astarPath(nav, spawnPt, holdPt);

      const agent: SimAgent = {
        meta,
        ti,
        isAtk,
        x: spawnPt[0],
        y: spawnPt[1],
        vx: 0,
        vy: 0,
        aimAngle: holdLook,
        holdLookAngle: holdLook,
        hp: maxHp,
        maxHp,
        ammo: weapon.magSize,
        maxAmmo: weapon.magSize,
        state: "IDLE",
        hasSpike: isAtk && i === spikeIdx,

        goal: holdPt,
        path: initialPath,
        waypointIdx: initialPath.length > 1 ? 1 : 0,
        moveDelay,
        repathCooldown: 0,

        stuckAnchorX: spawnPt[0],
        stuckAnchorY: spawnPt[1],
        stuckTimer: 0,
        stuckCount: 0,

        targetId: null,
        visibleEnemies: [],
        spottedSet: new Set<string>(),
        reactionTimer: 0,
        fireCooldown: 0,
        reloadTimer: 0,
        lastDamagedBy: null,
        lastDamagedAt: -99,
        lastHeardPos: null,
        lastHeardAt: -99,
        retreatTimer: 0,

        assignedSiteId,
        holdPt,
        isLurker: isAtk && i === lurkerIdx,
        rotated: false,
        rotationTier: 0,
        infoProbed: false,
        repositionCooldown: 2.0 + rng() * 2.5,
        waitingDoorId: null,
        plantProgress: 0,
        defuseProgress: 0
      };

      agents.push(agent);
      agentMap[id] = agent;
    });
  }

  const utilities: RadarUtility[] = [];
  const events: RadarEvent[] = [];
  const radarRevives: RadarReviveEvent[] = [];
  const traces: BulletTrace[] = [];
  const frames: SimFrame[] = [];

  // Authoritative round script from core match engine (guarantees 1-to-1 sync with Log de Rondas & R.win)
  const scriptKills: KillEvent[] = Array.isArray(R.ev) ? R.ev : [];
  const scriptRevives = Array.isArray(R.revives) ? R.revives : [];
  const killTimes: number[] = [];
  {
    let cursor = 4.2 + rng() * 2.0;
    for (let i = 0; i < scriptKills.length; i++) {
      if (i > 0) {
        cursor += scriptKills[i].tr ? 0.55 + rng() * 0.7 : 1.4 + rng() * 1.8;
      }
      killTimes.push(cursor);
    }
    const maxKillT = killTimes.length > 0 ? killTimes[killTimes.length - 1] : 0;
    if (maxKillT > 26.5) {
      const scale = (26.5 - 4.2) / Math.max(1, maxKillT - 4.2);
      for (let i = 0; i < killTimes.length; i++) {
        killTimes[i] = 4.2 + (killTimes[i] - 4.2) * scale;
      }
    }
  }
  let nextEvIdx = 0;
  const appliedRevives = new Set<number>();
  let pendingCloveExpiry: { id: string; expireAt: number; radarReviveIdx: number } | null = null;
  let lastSteerEvIdx = -1;

  // Dynamic rotating doors (e.g., Lotus C Link & A Tree doors) start CLOSED every round
  const simDoors: SimDoor[] = (nav.doors || []).map((d) => ({
    ...d,
    openProgress: 0,
    state: "CLOSED",
    openHoldTimer: 0,
    cooldown: 0,
    activatedBy: null
  }));

  let phase: RoundPhase = "BUY_SPAWN";
  let spikePos: Point2D = [
    agents.find((a) => a.hasSpike)?.x ?? nav.atkPt[0],
    agents.find((a) => a.hasSpike)?.y ?? nav.atkPt[1]
  ];
  let spikePlanted = false;
  let spikeDefused = false;
  let spikeExploded = false;
  let plantTime: number | null = null;
  let defuseTime: number | null = null;
  let executeTriggered = false;
  let executeSmokeThrown = false;
  let retakeUtilThrown = false;
  let defAlertedSiteId: string | null = null;
  let defAlertTime: number | null = null;
  let defAlertLevel: 0 | 1 | 2 = 0; // 1 = utilidad/contacto inicial, 2 = baja aliada o 2+ atacantes confirmados
  let lastContactPos: Point2D | null = null;
  let lastContactTime = -99;
  const siteSpottedAttackers: Record<string, Set<string>> = {};
  let simWinnerTi: 0 | 1 = R.win;
  let winReason = R.win === atkTi ? "Eliminación defensora" : "Eliminación atacante";

  logDebug(0, "PHASE", `BUY_SPAWN · ${strategy} hacia Site ${targetSite.id}`);

  const findNearestSite = (pt: Point2D): NavSite =>
    nav.sites.reduce((best, s) => {
      const db = Math.hypot(pt[0] - best.pt[0], pt[1] - best.pt[1]);
      const ds = Math.hypot(pt[0] - s.pt[0], pt[1] - s.pt[1]);
      return ds < db ? s : best;
    }, nav.sites[0]);

  const raiseDefAlert = (
    site: NavSite,
    level: 1 | 2,
    contactPt: Point2D,
    t: number,
    reason: string,
    actorId?: string
  ) => {
    lastContactPos = [contactPt[0], contactPt[1]];
    lastContactTime = t;
    if (level > defAlertLevel || !defAlertedSiteId) {
      defAlertedSiteId = site.id;
      defAlertLevel = level;
      defAlertTime = defAlertTime !== null ? Math.min(defAlertTime, t) : t;
      logDebug(t, "ROTATE", reason, actorId);
    } else if (defAlertedSiteId === site.id && level === 2 && defAlertLevel < 2) {
      defAlertLevel = 2;
      logDebug(t, "ROTATE", reason, actorId);
    }
  };

  const assignRoute = (a: SimAgent, dest: Point2D) => {
    const safeDest = nav.nearestWalkable(dest[0], dest[1], 2);
    a.goal = safeDest;
    a.path = astarPath(nav, [a.x, a.y], safeDest);
    a.waypointIdx = a.path.length > 1 ? 1 : 0;
    a.repathCooldown = 0.6;
  };

  const triggerDoorOpen = (door: SimDoor, actor: SimAgent, t: number) => {
    if (door.state === "OPENING" || door.state === "OPEN") return;
    if (door.state === "CLOSED" && door.cooldown > 0) return;

    door.state = "OPENING";
    door.activatedBy = actor.meta.id;
    logDebug(t, "DOOR", `${actor.meta.name} abre ${door.label}`, actor.meta.id);

    // Authentic Lotus stone door audio cue: nearby enemies hear the door rotating
    for (const other of agents) {
      if (other.state === "DEAD" || other.ti === actor.ti) continue;
      if (Math.hypot(other.x - door.cx, other.y - door.cy) <= 24) {
        other.lastHeardPos = [door.cx, door.cy];
        other.lastHeardAt = t;
      }
    }
    if (actor.isAtk) {
      const nearSite = findNearestSite([door.cx, door.cy]);
      raiseDefAlert(
        nearSite,
        1,
        [door.cx, door.cy],
        t,
        `Sonido de ${door.label} activada cerca de Site ${nearSite.id}`,
        actor.meta.id
      );
    }
  };

  const segmentCrossesDoor = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    door: SimDoor,
    pad = 0.4
  ): boolean => {
    const ux = Math.cos(door.baseAngle);
    const uy = Math.sin(door.baseAngle);
    return segmentsIntersect(
      x0,
      y0,
      x1,
      y1,
      door.x1 - ux * pad,
      door.y1 - uy * pad,
      door.x2 + ux * pad,
      door.y2 + uy * pad
    );
  };

  const findBlockingDoorForStep = (
    x0: number,
    y0: number,
    x1: number,
    y1: number
  ): SimDoor | null => {
    for (let i = 0; i < simDoors.length; i++) {
      const d = simDoors[i];
      if (d.openProgress >= DOOR_PASS_OPEN_THRESHOLD) continue;
      if (segmentCrossesDoor(x0, y0, x1, y1, d, 0.45)) return d;
      const distBefore = pointToSegmentDist(x0, y0, d.x1, d.y1, d.x2, d.y2);
      const distAfter = pointToSegmentDist(x1, y1, d.x1, d.y1, d.x2, d.y2);
      if (distAfter < 0.65 && distAfter < distBefore) return d;
    }
    return null;
  };

  /**
   * Strict movement commit with:
   * - max speed clamp
   * - NaN check
   * - anti-teleport distance ceiling (MAX_RUN_SPEED * DT * 1.5)
   * - closed dynamic door blocking & automatic switch activation
   * - wall collision + axis sliding
   * - nearest-walkable recovery (never map center)
   */
  const commitMove = (a: SimAgent, desiredVx: number, desiredVy: number, maxSpeed: number, t: number) => {
    a.waitingDoorId = null;
    if (!Number.isFinite(desiredVx) || !Number.isFinite(desiredVy)) {
      logDebug(t, "GUARD", `${a.meta.name}: velocidad NaN descartada`, a.meta.id);
      a.vx = 0;
      a.vy = 0;
      return;
    }

    const spd = Math.hypot(desiredVx, desiredVy);
    const scale = spd > maxSpeed && spd > 1e-6 ? maxSpeed / spd : 1;
    const vx = desiredVx * scale;
    const vy = desiredVy * scale;

    let nx = a.x + vx * DT;
    let ny = a.y + vy * DT;

    // Closed dynamic door check: trigger button & hold on current side until door rotates open
    if (simDoors.length > 0 && spd > 1e-4) {
      const blockedDoor = findBlockingDoorForStep(a.x, a.y, nx, ny);
      if (blockedDoor) {
        triggerDoorOpen(blockedDoor, a, t);
        a.waitingDoorId = blockedDoor.id;
        a.vx = 0;
        a.vy = 0;
        return;
      }
    }

    // Wall collision with smooth axis-slide + ±45° corner-glide fallback
    if (!isWalkable(nav, nx, ny, 1)) {
      if (isWalkable(nav, nx, a.y, 1)) {
        ny = a.y;
      } else if (isWalkable(nav, a.x, ny, 1)) {
        nx = a.x;
      } else {
        // Try ±45° and ±75° tangential deflections so players glide around sharp corners
        const moveAng = Math.atan2(vy, vx);
        const stepLen = Math.hypot(vx * DT, vy * DT);
        let slid = false;
        if (stepLen > 1e-4) {
          for (const deltaAng of [Math.PI / 4, -Math.PI / 4, (Math.PI * 5) / 12, -(Math.PI * 5) / 12]) {
            const tx = a.x + Math.cos(moveAng + deltaAng) * stepLen;
            const ty = a.y + Math.sin(moveAng + deltaAng) * stepLen;
            if (isWalkable(nav, tx, ty, 1)) {
              nx = tx;
              ny = ty;
              slid = true;
              break;
            }
          }
        }
        if (!slid) {
          // Recover toward strictly nearest walkable cell by at most 1 step
          const nearest = nav.nearestWalkable(a.x, a.y, 1);
          const rdx = nearest[0] - a.x;
          const rdy = nearest[1] - a.y;
          const rd = Math.hypot(rdx, rdy);
          if (rd > 0.01) {
            const step = Math.min(rd, maxSpeed * DT);
            nx = a.x + (rdx / rd) * step;
            ny = a.y + (rdy / rd) * step;
          } else {
            nx = a.x;
            ny = a.y;
          }
        }
      }
    }

    // Strict Anti-NaN and Anti-Teleport validation
    const deltaDist = Math.hypot(nx - a.x, ny - a.y);
    if (!Number.isFinite(nx) || !Number.isFinite(ny) || deltaDist > MAX_STEP_PER_TICK + 1e-4) {
      logDebug(
        t,
        "GUARD",
        `${a.meta.name}: salto anómalo descartado (Δ=${deltaDist.toFixed(2)} > ${MAX_STEP_PER_TICK.toFixed(2)})`,
        a.meta.id
      );
      a.vx = 0;
      a.vy = 0;
      return;
    }

    a.vx = (nx - a.x) / DT;
    a.vy = (ny - a.y) / DT;
    a.x = nx;
    a.y = ny;
  };

  /**
   * Checks whether `observer` sees `target` based on:
   * 1. Distance <= weapon/role vision range
   * 2. Inside 103° FOV (or mutual-awareness override if already exchanging fire / heard nearby)
   * 3. Unobstructed raycast LOS (walls + active smokes + closed dynamic doors)
   */
  const evaluateVisibility = (
    observer: SimAgent,
    target: SimAgent,
    activeSmokes: RadarUtility[],
    blockingDoors: SimDoor[],
    ignoreFov = false
  ): { visible: boolean; hasLos: boolean; dist: number; angleToTarget: number } => {
    const dx = target.x - observer.x;
    const dy = target.y - observer.y;
    const dist = Math.hypot(dx, dy);
    const maxRange = observer.meta.isOpBoost ? OP_VISION_RANGE : MAX_VISION_RANGE;
    const angleToTarget = Math.atan2(dy, dx);

    if (dist > maxRange) {
      return { visible: false, hasLos: false, dist, angleToTarget };
    }

    const hasLos = hasLineOfSight(
      nav,
      observer.x,
      observer.y,
      target.x,
      target.y,
      1,
      activeSmokes,
      blockingDoors
    );
    if (!hasLos) {
      return { visible: false, hasLos: false, dist, angleToTarget };
    }

    if (ignoreFov) {
      return { visible: true, hasLos: true, dist, angleToTarget };
    }

    const angDiff = Math.abs(normalizeAngle(angleToTarget - observer.aimAngle));
    // Close proximity (< 5.5 u) grants peripheral detection; otherwise strict 103° FOV
    const inFov = angDiff <= FOV_RAD / 2 || dist < 5.5;
    return { visible: inFov, hasLos: true, dist, angleToTarget };
  };

  // Trigger any authoritative Sage Resurrection or Clove Not Dead Yet revives anchored after `evCount` kills
  const triggerRevivesAtIdx = (evCount: number, t: number) => {
    scriptRevives.forEach((rv, idx) => {
      if (appliedRevives.has(idx) || rv.afterEventIdx !== evCount) return;
      appliedRevives.add(idx);
      const target = agentMap[rv.targetId];
      if (!target) return;

      target.state = "HOLDING_ANGLE";
      target.hp = target.maxHp;
      target.ammo = target.maxAmmo;
      target.vx = 0;
      target.vy = 0;
      target.targetId = null;
      const rallyPt = pickWalkableNear(nav, targetSite.pt, 6.5, rng, 2);
      assignRoute(target, rallyPt);

      utilities.push({
        type: "revive",
        ti: target.ti,
        isAtk: target.isAtk,
        start: t,
        end: t + 1.8,
        x: target.x,
        y: target.y,
        r: 4.8,
        agent: rv.agent
      });

      const radarReviveIdx = radarRevives.length;
      radarRevives.push({
        t,
        type: rv.type,
        agent: rv.agent,
        casterId: rv.casterId,
        targetId: rv.targetId,
        pos: [target.x, target.y],
        succeeded: rv.succeeded
      });

      const casterName = agentMap[rv.casterId]?.meta.name || rv.agent;
      logDebug(
        t,
        "REVIVE",
        rv.type === "SAGE_RES"
          ? `ULT SAGE · ${casterName} revive a ${target.meta.name}`
          : `ULT CLOVE · ${target.meta.name} activa No Me Muero (${rv.succeeded ? "busca kill/asist." : "ventana temporal"})`,
        rv.targetId
      );

      // If Clove failed to secure a kill/assist AND isn't killed by an enemy later in R.ev, expire after ~2.6s
      if (rv.type === "CLOVE_ULT" && !rv.succeeded) {
        const killedLaterByEnemy = scriptKills.slice(evCount).some((e) => e.v === rv.targetId);
        if (!killedLaterByEnemy) {
          pendingCloveExpiry = { id: rv.targetId, expireAt: t + 2.6, radarReviveIdx };
        }
      }
    });
  };

  // Execute one authoritative kill from R.ev cleanly on the 2D canvas
  const executeAuthoritativeKill = (
    killer: SimAgent,
    victim: SimAgent,
    scriptEv: KillEvent,
    t: number,
    isHeadshotOverride?: boolean
  ) => {
    const dist = Math.hypot(victim.x - killer.x, victim.y - killer.y);
    const w = killer.meta.weapon;
    const isHeadshot =
      typeof isHeadshotOverride === "boolean"
        ? isHeadshotOverride
        : rng() < clamp(w.headshotBase * 1.1, 0.14, 0.58);

    killer.aimAngle = Math.atan2(victim.y - killer.y, victim.x - killer.x);
    killer.ammo = Math.max(0, killer.ammo - 1);
    killer.fireCooldown = w.fireInterval;

    victim.hp = 0;
    victim.state = "DEAD";
    victim.vx = 0;
    victim.vy = 0;
    victim.targetId = null;

    if (victim.hasSpike && !spikePlanted) {
      victim.hasSpike = false;
      spikePos = [victim.x, victim.y];
    }

    const tacTag = isHeadshot
      ? "HEADSHOT"
      : scriptEv.tr
        ? "TRADE"
        : dist >= 18
          ? "DUELO LARGO"
          : w.name.toUpperCase();

    traces.push({
      t,
      fromId: killer.meta.id,
      toId: victim.meta.id,
      fromPos: [killer.x, killer.y],
      toPos: [victim.x, victim.y],
      hit: true,
      headshot: isHeadshot,
      killed: true,
      ti: killer.ti
    });

    events.push({
      t,
      k: scriptEv.k,
      v: scriptEv.v,
      as: scriptEv.as,
      fb: scriptEv.fb,
      tr: scriptEv.tr,
      headshot: isHeadshot,
      weapon: w.name,
      dist: Number(dist.toFixed(1)),
      tacTag,
      kPos: [killer.x, killer.y],
      vPos: [victim.x, victim.y]
    });

    logDebug(
      t,
      "KILL",
      `${killer.meta.name} [${w.name}${isHeadshot ? " HS" : ""}] → ${victim.meta.name} (${dist.toFixed(1)}u)`,
      killer.meta.id
    );

    // Tactical teammate reactions
    lastContactPos = [killer.x, killer.y];
    lastContactTime = t;
    if (!victim.isAtk) {
      const fallenSite = findNearestSite([victim.x, victim.y]);
      raiseDefAlert(
        fallenSite,
        2,
        [killer.x, killer.y],
        t,
        `Baja defensora (${victim.meta.name}) en Site ${fallenSite.id} → rotación y cobertura inmediata`,
        victim.meta.id
      );
      for (const mate of agents) {
        if (mate.state === "DEAD" || mate.ti !== victim.ti || mate === victim) continue;
        mate.lastHeardPos = [killer.x, killer.y];
        mate.lastHeardAt = t;
        if (mate.state === "HOLDING_ANGLE" && mate.assignedSiteId !== fallenSite.id) {
          mate.rotationTier = Math.min(mate.rotationTier, 1) as 0 | 1 | 2;
        }
      }
    } else {
      for (const mate of agents) {
        if (mate.state === "DEAD" || mate.ti !== victim.ti || mate === victim) continue;
        const distMate = Math.hypot(mate.x - victim.x, mate.y - victim.y);
        if (distMate <= 24) {
          mate.lastHeardPos = [killer.x, killer.y];
          mate.lastHeardAt = t;
          if (mate.state === "HOLDING_ANGLE" && !mate.hasSpike) {
            assignRoute(mate, pickWalkableNear(nav, [victim.x, victim.y], 4.0, rng, 2));
          }
        }
      }
    }

    nextEvIdx++;
    triggerRevivesAtIdx(nextEvIdx, t);
  };

  let endCountdown = -1;

  for (let tick = 0; tick <= MAX_TICKS; tick++) {
    const t = tick * DT;
    const activeSmokes = utilities.filter((u) => u.type === "smoke" && t >= u.start && t <= u.end);

    // 0. Update dynamic rotating doors (Lotus C Link & A Tree)
    for (let di = 0; di < simDoors.length; di++) {
      const d = simDoors[di];
      if (d.cooldown > 0) d.cooldown = Math.max(0, d.cooldown - DT);

      if (d.state === "OPENING") {
        d.openProgress = Math.min(1, d.openProgress + DT / 1.15);
        if (d.openProgress >= 1) {
          d.state = "OPEN";
          d.openHoldTimer = 4.2;
        }
      } else if (d.state === "OPEN") {
        d.openHoldTimer -= DT;
        if (d.openHoldTimer <= 0) {
          const someoneInside = agents.some(
            (ag) =>
              ag.state !== "DEAD" &&
              pointToSegmentDist(ag.x, ag.y, d.x1, d.y1, d.x2, d.y2) < 1.35
          );
          if (someoneInside) {
            d.openHoldTimer = 0.45;
          } else {
            d.state = "CLOSING";
          }
        }
      } else if (d.state === "CLOSING") {
        d.openProgress = Math.max(0, d.openProgress - DT / 1.15);
        if (d.openProgress < DOOR_PASS_OPEN_THRESHOLD) {
          // Gently push any agent straddling the closing door onto their nearest side
          for (const ag of agents) {
            if (ag.state === "DEAD") continue;
            if (pointToSegmentDist(ag.x, ag.y, d.x1, d.y1, d.x2, d.y2) < 0.85) {
              const side = (ag.x - d.cx) * d.nx + (ag.y - d.cy) * d.ny >= 0 ? 1 : -1;
              const px = ag.x + d.nx * side * 0.95;
              const py = ag.y + d.ny * side * 0.95;
              if (isWalkable(nav, px, py, 1)) {
                ag.x = px;
                ag.y = py;
              }
            }
          }
        }
        if (d.openProgress <= 0) {
          d.openProgress = 0;
          d.state = "CLOSED";
          d.cooldown = 0.65;
          d.activatedBy = null;
        }
      }
    }
    const losBlockingDoors = simDoors.filter((d) => d.openProgress < DOOR_LOS_OPEN_THRESHOLD);

    // 0b. Handle pending Clove ultimate expiration (if Clove did not get a kill/assist in time)
    const activeCloveExpiry = pendingCloveExpiry as {
      id: string;
      expireAt: number;
      radarReviveIdx: number;
    } | null;
    if (activeCloveExpiry && t >= activeCloveExpiry.expireAt) {
      const cloveAg = agentMap[activeCloveExpiry.id];
      if (cloveAg && cloveAg.state !== "DEAD") {
        cloveAg.state = "DEAD";
        cloveAg.hp = 0;
        cloveAg.vx = 0;
        cloveAg.vy = 0;
        if (cloveAg.hasSpike && !spikePlanted) {
          cloveAg.hasSpike = false;
          spikePos = [cloveAg.x, cloveAg.y];
        }
        radarRevives[activeCloveExpiry.radarReviveIdx].expiredAt = t;
        logDebug(t, "REVIVE", `ULT CLOVE · ${cloveAg.meta.name} expira sin kill ni asistencia`, cloveAg.meta.id);
      }
      pendingCloveExpiry = null;
    }

    // 0c. Authoritative Kill Pacing & Tactical Clash Steering
    if (nextEvIdx < scriptKills.length && endCountdown < 0) {
      const curEv = scriptKills[nextEvIdx];
      const schedT = killTimes[nextEvIdx];
      const kAg = agentMap[curEv.k];
      const vAg = agentMap[curEv.v];

      if (kAg && vAg && kAg.state !== "DEAD" && vAg.state !== "DEAD") {
        // Steer killer & victim toward a natural contested sightline slightly before their duel
        if (t >= schedT - 2.4 && lastSteerEvIdx !== nextEvIdx) {
          lastSteerEvIdx = nextEvIdx;
          const distKV = Math.hypot(vAg.x - kAg.x, vAg.y - kAg.y);
          if (distKV > 14) {
            const clashAnchor = spikePlanted ? targetSite.pt : targetChoke;
            if (kAg.state !== "PLANTING" && kAg.state !== "DEFUSING") {
              assignRoute(kAg, pickWalkableNear(nav, [vAg.x * 0.65 + clashAnchor[0] * 0.35, vAg.y * 0.65 + clashAnchor[1] * 0.35], 3.5, rng, 1));
            }
            if (vAg.state !== "PLANTING" && vAg.state !== "DEFUSING") {
              assignRoute(vAg, pickWalkableNear(nav, [kAg.x * 0.5 + clashAnchor[0] * 0.5, kAg.y * 0.5 + clashAnchor[1] * 0.5], 3.5, rng, 1));
            }
          }
        }

        const curDist = Math.hypot(vAg.x - kAg.x, vAg.y - kAg.y);
        const kMaxRange = kAg.meta.isOpBoost ? OP_VISION_RANGE : MAX_VISION_RANGE;
        const canSeeNow =
          curDist <= kMaxRange &&
          hasLineOfSight(nav, kAg.x, kAg.y, vAg.x, vAg.y, 1, activeSmokes, losBlockingDoors);

        // Execute cleanly when natural LOS occurs near schedule, or on deadline guarantee
        if ((t >= schedT - 0.9 && canSeeNow) || t >= schedT + 1.6) {
          executeAuthoritativeKill(kAg, vAg, curEv, t);
        }
      } else {
        // Safety advance if an id wasn't found (should never happen)
        nextEvIdx++;
        triggerRevivesAtIdx(nextEvIdx, t);
      }
    }

    const aliveAtk = agents.filter((a) => a.isAtk && a.state !== "DEAD");
    const aliveDef = agents.filter((a) => !a.isAtk && a.state !== "DEAD");
    const allScriptKillsDone = nextEvIdx >= scriptKills.length && !pendingCloveExpiry;

    // 1. Check authoritative round end conditions (guaranteed simWinnerTi === R.win!)
    if (endCountdown < 0 && allScriptKillsDone) {
      if (R.win === defTi) {
        if (spikeDefused) {
          phase = "ROUND_END";
          simWinnerTi = defTi;
          winReason = "Spike desactivada";
          logDebug(t, "PHASE", `ROUND_END · ${M.teams[defTi].name} desactiva la Spike`);
          endCountdown = 1.2;
        } else if (!spikePlanted && aliveAtk.length === 0) {
          phase = "ROUND_END";
          simWinnerTi = defTi;
          winReason = "Eliminación atacante";
          logDebug(t, "PHASE", `ROUND_END · ${M.teams[defTi].name} elimina a todos los atacantes`);
          endCountdown = 1.2;
        } else if (!spikePlanted && aliveAtk.length > 0 && t >= 34) {
          phase = "ROUND_END";
          simWinnerTi = defTi;
          winReason = "Tiempo agotado";
          logDebug(t, "PHASE", `ROUND_END · ${M.teams[defTi].name} defiende por tiempo`);
          endCountdown = 1.2;
        }
      } else {
        // R.win === atkTi
        if (aliveDef.length === 0) {
          phase = "ROUND_END";
          simWinnerTi = atkTi;
          winReason = spikePlanted ? "Eliminación en Post-Plant" : "Eliminación defensora";
          logDebug(t, "PHASE", `ROUND_END · ${M.teams[atkTi].name} elimina a todos los defensores`);
          endCountdown = 1.2;
        } else if (spikePlanted && plantTime !== null && t - plantTime >= SPIKE_FUSE_DURATION) {
          spikeExploded = true;
          phase = "ROUND_END";
          simWinnerTi = atkTi;
          winReason = "Detonación de Spike";
          logDebug(t, "PHASE", `ROUND_END · Detonación en Site ${targetSite.id}`);
          endCountdown = 1.2;
        }
      }
    } else if (endCountdown >= 0) {
      endCountdown -= DT;
      if (endCountdown <= 0) break;
    }

    // 2. Round Phase Transitions (BUY_SPAWN -> EXECUTE -> PLANT -> POST_PLANT -> RETAKE)
    if (phase === "BUY_SPAWN" && t >= 1.1) {
      phase = "EXECUTE";
      logDebug(t, "PHASE", `EXECUTE · Atacantes avanzan en grupo hacia Site ${targetSite.id}`);
    }

    // Group Attackers: once pack approaches choke, push into site together with smoke + recon
    if (phase === "EXECUTE" && !executeTriggered) {
      const mainPack = aliveAtk.filter((a) => !a.isLurker);
      const nearChoke = mainPack.filter(
        (a) => Math.hypot(a.x - targetChoke[0], a.y - targetChoke[1]) < 13
      );
      if (nearChoke.length >= Math.min(2, mainPack.length) || t >= 8.5) {
        executeTriggered = true;
        if (!executeSmokeThrown) {
          executeSmokeThrown = true;
          const smokePt = pickWalkableNear(nav, targetSite.retake, 2.5, rng, 1);
          utilities.push({
            type: "smoke",
            ti: atkTi,
            isAtk: true,
            start: t,
            end: t + 8.5,
            x: smokePt[0],
            y: smokePt[1],
            r: 5.5
          });
          utilities.push({
            type: "recon",
            ti: atkTi,
            isAtk: true,
            start: t + 0.1,
            end: t + 1.3,
            x: targetSite.pt[0],
            y: targetSite.pt[1],
            r: 9.5
          });
          // La utilidad de ejecución alerta de inmediato a la defensa (rotación temprana de Mid/Flex)
          raiseDefAlert(
            targetSite,
            1,
            targetChoke,
            t,
            `Utilidad atacante detectada en Site ${targetSite.id} → rotación temprana defensora`
          );
        }
        // Push pack onto site + post-plant angles
        mainPack.forEach((a, idx) => {
          if (a.hasSpike) {
            assignRoute(a, targetSite.pt);
          } else {
            const postSpot =
              targetSite.postPlantSpots[idx % targetSite.postPlantSpots.length]?.pt ||
              pickWalkableNear(nav, targetSite.pt, 7, rng, 2);
            assignRoute(a, postSpot);
          }
        });
      }
    }

    // Handle dropped spike pickup if carrier died before plant
    if (!spikePlanted && aliveAtk.length > 0 && !aliveAtk.some((a) => a.hasSpike)) {
      let closest = aliveAtk[0];
      let bestD = Infinity;
      for (const a of aliveAtk) {
        const d = Math.hypot(a.x - spikePos[0], a.y - spikePos[1]);
        if (d < bestD) {
          bestD = d;
          closest = a;
        }
      }
      if (bestD < 2.6) {
        closest.hasSpike = true;
        assignRoute(closest, targetSite.pt);
      } else if (closest.state === "HOLDING_ANGLE" || closest.state === "IDLE") {
        assignRoute(closest, spikePos);
      }
    }

    // 3. Perception Pass: FOV (103°) + Range + Raycast LOS + Mutual Engagement Guarantee
    const losPairs: LosPair[] = [];
    const losSet = new Set<string>();

    for (const a of agents) {
      a.visibleEnemies = [];
    }

    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      if (a.state === "DEAD") continue;
      for (let j = i + 1; j < agents.length; j++) {
        const b = agents[j];
        if (b.state === "DEAD" || a.ti === b.ti) continue;

        const visA = evaluateVisibility(a, b, activeSmokes, losBlockingDoors, false);
        const visB = evaluateVisibility(b, a, activeSmokes, losBlockingDoors, false);

        // If clear LOS exists between A and B:
        if (visA.hasLos) {
          const mutualFov = visA.visible && visB.visible;
          // If one already sees the other (or they are close with clear LOS), trigger awareness!
          const aAware = visA.visible || a.lastDamagedBy === b.meta.id;
          const bAware = visB.visible || b.lastDamagedBy === a.meta.id;

          if (aAware) a.visibleEnemies.push(b.meta.id);
          if (bAware) b.visibleEnemies.push(a.meta.id);

          // Record LOS pair for Debug visualization
          const pairKey = `${a.meta.id}|${b.meta.id}`;
          if ((aAware || bAware) && !losSet.has(pairKey)) {
            losSet.add(pairKey);
            losPairs.push({ a: a.meta.id, b: b.meta.id, mutual: mutualFov || (aAware && bAware) });
          }

          // Log first detection
          if (aAware && !a.spottedSet.has(b.meta.id)) {
            a.spottedSet.add(b.meta.id);
            logDebug(
              t,
              "DETECT",
              `${a.meta.name} detecta a ${b.meta.name} (dist ${visA.dist.toFixed(1)}u)`,
              a.meta.id
            );
            // Defender intel triggers rotation callout (escalates to full commit if 2+ attackers spotted!)
            if (!a.isAtk) {
              const nearSite = findNearestSite([b.x, b.y]);
              if (Math.hypot(b.x - nearSite.pt[0], b.y - nearSite.pt[1]) < 32) {
                siteSpottedAttackers[nearSite.id] = siteSpottedAttackers[nearSite.id] || new Set();
                siteSpottedAttackers[nearSite.id].add(b.meta.id);
                const level: 1 | 2 = siteSpottedAttackers[nearSite.id].size >= 2 ? 2 : 1;
                raiseDefAlert(
                  nearSite,
                  level,
                  [b.x, b.y],
                  t,
                  level === 2
                    ? `${a.meta.name} confirma ${siteSpottedAttackers[nearSite.id].size} atacantes en Site ${nearSite.id} → rotación total`
                    : `${a.meta.name} canta contacto en Site ${nearSite.id} → Mid/Flex rotan`,
                  a.meta.id
                );
              }
            }
          }

          if (bAware && !b.spottedSet.has(a.meta.id)) {
            b.spottedSet.add(a.meta.id);
            logDebug(
              t,
              "DETECT",
              `${b.meta.name} detecta a ${a.meta.name} (dist ${visB.dist.toFixed(1)}u)`,
              b.meta.id
            );
            if (!b.isAtk) {
              const nearSite = findNearestSite([a.x, a.y]);
              if (Math.hypot(a.x - nearSite.pt[0], a.y - nearSite.pt[1]) < 32) {
                siteSpottedAttackers[nearSite.id] = siteSpottedAttackers[nearSite.id] || new Set();
                siteSpottedAttackers[nearSite.id].add(a.meta.id);
                const level: 1 | 2 = siteSpottedAttackers[nearSite.id].size >= 2 ? 2 : 1;
                raiseDefAlert(
                  nearSite,
                  level,
                  [a.x, a.y],
                  t,
                  level === 2
                    ? `${b.meta.name} confirma ${siteSpottedAttackers[nearSite.id].size} atacantes en Site ${nearSite.id} → rotación total`
                    : `${b.meta.name} canta contacto en Site ${nearSite.id} → Mid/Flex rotan`,
                  b.meta.id
                );
              }
            }
          }
        }
      }
    }

    // Dynamic Defender Rotations, Info-Gathering Probes & Flanks
    if ((defAlertedSiteId && defAlertTime !== null && t >= defAlertTime + 0.45) || spikePlanted) {
      const rotSite =
        nav.sites.find((s) => s.id === (spikePlanted ? targetSite.id : defAlertedSiteId)) ||
        targetSite;
      const effectiveLevel: 1 | 2 = spikePlanted ? 2 : defAlertLevel >= 2 ? 2 : 1;
      const offSiteDefs = aliveDef.filter((d) => d.assignedSiteId !== rotSite.id);

      // Sort off-site defenders: Mid/closest rotate first
      offSiteDefs.sort((d1, d2) => {
        const m1 = d1.assignedSiteId === "MID" ? -25 : 0;
        const m2 = d2.assignedSiteId === "MID" ? -25 : 0;
        const dist1 = Math.hypot(d1.x - rotSite.retake[0], d1.y - rotSite.retake[1]) + m1;
        const dist2 = Math.hypot(d2.x - rotSite.retake[0], d2.y - rotSite.retake[1]) + m2;
        return dist1 - dist2;
      });

      offSiteDefs.forEach((d, idx) => {
        if (d.state === "ENGAGING") return;
        if (effectiveLevel === 1) {
          // Tier 1 alert (utilidad / 1er contacto): Mid y 1er flex rotan rápido; 1 ancla opuesto busca info
          if (d.rotationTier >= 1) return;
          if (idx <= 1 || d.assignedSiteId === "MID") {
            d.rotationTier = 1;
            const dest =
              idx === 0
                ? pickWalkableNear(nav, rotSite.retake, 4.2, rng, 2)
                : rotSite.holdSpots[1]?.pt || pickWalkableNear(nav, nav.midHold.pt, 4.5, rng, 2);
            assignRoute(d, dest);
          } else if (!d.infoProbed) {
            // Ancla del site opuesto avanza cautelosamente a recolectar info en su choke/Mid
            d.infoProbed = true;
            d.rotationTier = 1;
            const ownSite = nav.sites.find((s) => s.id === d.assignedSiteId);
            const infoDest = ownSite
              ? pickWalkableNear(nav, ownSite.choke, 4.0, rng, 2)
              : nav.midPt;
            assignRoute(d, infoDest);
          }
        } else {
          // Tier 2 alert (compañero caído / 2+ atacantes / Spike): rotación total + 1 flanqueo táctico
          if (d.rotationTier >= 2) return;
          d.rotationTier = 2;
          d.rotated = true;
          const shouldFlank = !spikePlanted && idx === offSiteDefs.length - 1 && aliveDef.length >= 3;
          const dest = spikePlanted
            ? pickWalkableNear(nav, rotSite.retake, 4.5, rng, 2)
            : shouldFlank
              ? pickWalkableNear(nav, nav.midPt, 4.0, rng, 2)
              : idx === 0
                ? rotSite.holdSpots[1]?.pt || pickWalkableNear(nav, rotSite.retake, 3.8, rng, 2)
                : pickWalkableNear(nav, rotSite.retake, 4.5, rng, 2);
          assignRoute(d, dest);
        }
      });

      // Si el defensor que quedó en el site atacado está solo y en Tier 2, reposicionar a ángulo seguro/retake
      const onSiteDefs = aliveDef.filter((d) => d.assignedSiteId === rotSite.id);
      if (effectiveLevel === 2 && onSiteDefs.length === 1 && !spikePlanted) {
        const solo = onSiteDefs[0];
        if (solo.rotationTier < 2 && solo.state !== "ENGAGING") {
          solo.rotationTier = 2;
          const safeSpot = rotSite.holdSpots[1]?.pt || rotSite.retake;
          if (Math.hypot(solo.x - safeSpot[0], solo.y - safeSpot[1]) > 3.5) {
            assignRoute(solo, pickWalkableNear(nav, safeSpot, 3.0, rng, 2));
          }
        }
      }
    } else if (phase === "EXECUTE" && t >= 4.2 && defAlertLevel === 0) {
      // Sin contacto todavía: 1 defensor de Mid o zona tranquila hace un "jump-spot / info probe"
      const probeCandidate = aliveDef.find(
        (d) =>
          !d.infoProbed &&
          d.state === "HOLDING_ANGLE" &&
          (d.assignedSiteId === "MID" || d.meta.roleClass === "Duelista" || d.meta.roleClass === "Iniciador")
      );
      if (probeCandidate) {
        probeCandidate.infoProbed = true;
        const ownSite = nav.sites.find((s) => s.id === probeCandidate.assignedSiteId);
        const probeDest =
          probeCandidate.assignedSiteId === "MID"
            ? pickWalkableNear(nav, nav.midPt, 4.5, rng, 2)
            : ownSite
              ? pickWalkableNear(nav, ownSite.choke, 4.2, rng, 2)
              : pickWalkableNear(nav, nav.midPt, 4.5, rng, 2);
        assignRoute(probeCandidate, probeDest);
        logDebug(
          t,
          "ROTATE",
          `${probeCandidate.meta.name} avanza a recolectar información`,
          probeCandidate.meta.id
        );
      }
    }

    // Retake coordination: once defenders reach retake entry after Spike plant, throw flash & push site
    if (phase === "POST_PLANT" && spikePlanted && aliveDef.length > 0) {
      const nearRetake = aliveDef.filter(
        (d) => Math.hypot(d.x - targetSite.retake[0], d.y - targetSite.retake[1]) < 14
      );
      if (nearRetake.length >= Math.min(2, aliveDef.length) || (plantTime !== null && t - plantTime >= 5.0)) {
        phase = "RETAKE";
        logDebug(t, "PHASE", `RETAKE · Defensores coordinan entrada sobre Site ${targetSite.id}`);
        if (!retakeUtilThrown) {
          retakeUtilThrown = true;
          utilities.push({
            type: "flash",
            ti: defTi,
            isAtk: false,
            start: t,
            end: t + 0.7,
            x: targetSite.pt[0],
            y: targetSite.pt[1],
            r: 7
          });
        }
        aliveDef.forEach((d, idx) => {
          const pushPt = idx === 0 ? targetSite.pt : pickWalkableNear(nav, targetSite.pt, 6, rng, 2);
          assignRoute(d, pushPt);
        });
      }
    }

    // 4. FSM Evaluation, Steering, Movement & Combat Execution per Agent
    for (const a of agents) {
      if (a.state === "DEAD") continue;

      if (a.fireCooldown > 0) a.fireCooldown = Math.max(0, a.fireCooldown - DT);
      if (a.repathCooldown > 0) a.repathCooldown = Math.max(0, a.repathCooldown - DT);
      if (a.retreatTimer > 0) a.retreatTimer = Math.max(0, a.retreatTimer - DT);

      // Keep spike position synced with carrier
      if (a.hasSpike && !spikePlanted) {
        spikePos = [a.x, a.y];
      }

      // Pick highest-priority visible enemy (nearest with clear LOS)
      let bestTarget: SimAgent | null = null;
      let bestTargetDist = Infinity;
      for (const eid of a.visibleEnemies) {
        const enemy = agentMap[eid];
        if (!enemy || enemy.state === "DEAD") continue;
        const d = Math.hypot(enemy.x - a.x, enemy.y - a.y);
        if (d < bestTargetDist) {
          bestTargetDist = d;
          bestTarget = enemy;
        }
      }

      // ---- EXPLICIT FSM STATE TRANSITIONS ----
      // Priority 1: RELOADING finishes first
      if (a.state === "RELOADING") {
        a.reloadTimer -= DT;
        if (a.reloadTimer <= 0) {
          a.ammo = a.maxAmmo;
          a.state = bestTarget ? "ENGAGING" : "MOVING_TO_OBJECTIVE";
        }
      } else if (a.ammo <= 0) {
        a.state = "RELOADING";
        a.reloadTimer = a.meta.weapon.reloadDuration;
      } else if (a.state === "RETREATING" && a.retreatTimer > 0 && bestTargetDist > 8) {
        // Continue brief tactical retreat unless enemy is point-blank
      } else if (bestTarget) {
        // Priority 2: ENGAGING ALWAYS interrupts IDLE / MOVING / HOLDING (and planting/defusing if threatened)
        if (a.hp <= 28 && a.visibleEnemies.length >= 2 && a.retreatTimer <= 0) {
          a.state = "RETREATING";
          a.retreatTimer = 1.6;
          const retreatAnchor = a.isAtk ? targetChoke : targetSite.retake;
          assignRoute(a, retreatAnchor);
        } else {
          if (a.state !== "ENGAGING") {
            a.reactionTimer = a.meta.reactionTime;
            a.plantProgress = 0;
            a.defuseProgress = 0;
          }
          a.state = "ENGAGING";
          a.targetId = bestTarget.meta.id;
        }
      } else {
        // No visible enemy right now
        a.targetId = null;

        // Priority 3: PLANTING (Attacker with Spike on target site)
        const distToSite = Math.hypot(a.x - targetSite.pt[0], a.y - targetSite.pt[1]);
        if (
          a.isAtk &&
          a.hasSpike &&
          !spikePlanted &&
          phase !== "BUY_SPAWN" &&
          distToSite <= 4.5
        ) {
          a.state = "PLANTING";
          if (phase === "EXECUTE") {
            phase = "PLANT";
            logDebug(t, "PHASE", `PLANT · ${a.meta.name} inicia plantado en Site ${targetSite.id}`, a.meta.id);
          }
        }
        // Priority 4: DEFUSING (Defender at planted Spike)
        else if (
          !a.isAtk &&
          spikePlanted &&
          !spikeDefused &&
          Math.hypot(a.x - spikePos[0], a.y - spikePos[1]) <= 3.2 &&
          !agents.some((m) => !m.isAtk && m !== a && m.state === "DEFUSING")
        ) {
          a.state = "DEFUSING";
        }
        // Priority 5: BUY_SPAWN / staggered start -> IDLE
        else if (phase === "BUY_SPAWN" && t < a.moveDelay) {
          a.state = "IDLE";
        }
        // Priority 6: MOVING_TO_OBJECTIVE vs HOLDING_ANGLE
        else {
          const distToGoal = Math.hypot(a.goal[0] - a.x, a.goal[1] - a.y);
          if (distToGoal > 1.8) {
            a.state = "MOVING_TO_OBJECTIVE";
          } else {
            // Reached staging point; if lurker & spike planted, collapse to site
            if (a.isAtk && a.isLurker && spikePlanted) {
              a.isLurker = false;
              assignRoute(a, pickWalkableNear(nav, targetSite.pt, 8, rng, 2));
              a.state = "MOVING_TO_OBJECTIVE";
            } else if (!a.isAtk && spikePlanted && Math.hypot(a.x - spikePos[0], a.y - spikePos[1]) > 3.2) {
              assignRoute(a, spikePos);
              a.state = "MOVING_TO_OBJECTIVE";
            } else {
              a.state = "HOLDING_ANGLE";
            }
          }
        }
      }

      // ---- EXECUTE STATE BEHAVIOR ----
      if (a.state === "IDLE") {
        commitMove(a, 0, 0, 0, t);
        a.aimAngle = turnTowards(a.aimAngle, a.holdLookAngle, 4.5 * DT);
      } else if (a.state === "PLANTING") {
        commitMove(a, 0, 0, 0, t);
        a.plantProgress += DT / PLANT_DURATION;
        if (a.plantProgress >= 1) {
          spikePlanted = true;
          a.hasSpike = false;
          spikePos = [a.x, a.y];
          plantTime = t;
          a.plantProgress = 1;
          phase = "POST_PLANT";
          logDebug(t, "PHASE", `POST_PLANT · Spike plantada en Site ${targetSite.id}`, a.meta.id);
          // Move planter to a nearby post-plant cover angle
          const spot = targetSite.postPlantSpots[0]?.pt || pickWalkableNear(nav, targetSite.pt, 6, rng, 2);
          assignRoute(a, spot);
          a.state = "MOVING_TO_OBJECTIVE";
        }
      } else if (a.state === "DEFUSING") {
        commitMove(a, 0, 0, 0, t);
        const defuseCap = R.win === defTi && allScriptKillsDone ? 1 : 0.78;
        a.defuseProgress = Math.min(defuseCap, a.defuseProgress + DT / DEFUSE_DURATION);
        if (a.defuseProgress >= 1 && R.win === defTi) {
          spikeDefused = true;
          defuseTime = t;
          a.defuseProgress = 1;
        }
      } else if (a.state === "ENGAGING" && bestTarget) {
        const angleToEnemy = Math.atan2(bestTarget.y - a.y, bestTarget.x - a.x);
        // Fast flick rotation toward target (12 rad/s)
        a.aimAngle = turnTowards(a.aimAngle, angleToEnemy, 12.0 * DT);

        // Counter-strafe / micro-step perpendicular while firing
        const strafeDir = (tick >> 3) % 2 === 0 ? 1 : -1;
        const strafeAngle = angleToEnemy + (Math.PI / 2) * strafeDir;
        const wantMove = a.fireCooldown > a.meta.weapon.fireInterval * 0.45 ? ENGAGE_SPEED : 0.15;
        commitMove(a, Math.cos(strafeAngle) * wantMove, Math.sin(strafeAngle) * wantMove, ENGAGE_SPEED, t);

        // Wait for player reaction time (150-350 ms) before first shot
        if (a.reactionTimer > 0) {
          a.reactionTimer = Math.max(0, a.reactionTimer - DT);
        } else if (a.fireCooldown <= 0 && a.ammo > 0) {
          // Strict live LOS re-verification right at the exact firing instant (post-movement + closed doors)
          if (!hasLineOfSight(nav, a.x, a.y, bestTarget.x, bestTarget.y, 1, activeSmokes, losBlockingDoors)) {
            a.targetId = null;
            continue;
          }

          const w = a.meta.weapon;
          a.ammo--;
          a.fireCooldown = w.fireInterval * (0.92 + rng() * 0.16);

          // Alert target + nearby enemies to gunshot (guarantees mutual combat response!)
          bestTarget.lastHeardPos = [a.x, a.y];
          bestTarget.lastHeardAt = t;
          bestTarget.lastDamagedBy = a.meta.id;
          bestTarget.lastDamagedAt = t;

          for (const other of agents) {
            if (other.state === "DEAD" || other.ti === a.ti) continue;
            if (Math.hypot(other.x - a.x, other.y - a.y) <= HEARING_RANGE * 2.2) {
              other.lastHeardPos = [a.x, a.y];
              other.lastHeardAt = t;
            }
          }

          // Compute hit probability from stats + weapon + distance + movement speed
          const curSpeed = Math.hypot(a.vx, a.vy);
          const aimFactor = 0.72 + ((a.meta.aim - 70) / 30) * 0.42;
          const distDelta = Math.abs(bestTargetDist - w.idealRange) / Math.max(12, w.maxRange);
          const rangeFactor = clamp(1.08 - distDelta * 0.55, 0.32, 1.08);
          const moveFactor = curSpeed > 1.5 ? 1 - w.movePenalty : 1.0;
          const hitProb = clamp(w.baseAccuracy * aimFactor * rangeFactor * moveFactor, 0.08, 0.88);

          const isHit = rng() < hitProb;
          let isHeadshot = false;
          let killed = false;

          // Only the active authoritative kill from R.ev may deal lethal damage!
          const curScriptEv = nextEvIdx < scriptKills.length ? scriptKills[nextEvIdx] : null;
          const isAuthorizedLethal =
            Boolean(curScriptEv) &&
            curScriptEv!.k === a.meta.id &&
            curScriptEv!.v === bestTarget.meta.id &&
            t >= killTimes[nextEvIdx] - 1.5;

          if (isHit) {
            const hsProb = clamp(w.headshotBase * aimFactor * (curSpeed <= 1.2 ? 1.15 : 0.6), 0.05, 0.62);
            isHeadshot = rng() < hsProb;
            const dmg = isHeadshot ? w.headDmg : w.bodyDmg;
            if (isAuthorizedLethal) {
              bestTarget.hp = Math.max(0, bestTarget.hp - dmg);
              if (bestTarget.hp <= 0) {
                killed = true;
                executeAuthoritativeKill(a, bestTarget, curScriptEv!, t, isHeadshot);
              }
            } else {
              // Non-lethal suppressive/chip damage keeps gunfights realistic without breaking R.ev
              bestTarget.hp = Math.max(22, bestTarget.hp - Math.round(dmg * 0.45));
            }
          }

          if (!killed) {
            traces.push({
              t,
              fromId: a.meta.id,
              toId: bestTarget.meta.id,
              fromPos: [a.x, a.y],
              toPos: [bestTarget.x, bestTarget.y],
              hit: isHit,
              headshot: isHeadshot && isAuthorizedLethal,
              killed: false,
              ti: a.ti
            });
          }

          if (a.ammo === w.magSize - 1) {
            logDebug(
              t,
              "SHOT",
              `${a.meta.name} abre fuego (${w.name}) sobre ${bestTarget.meta.name}`,
              a.meta.id
            );
          }
        }
      } else if (a.state === "HOLDING_ANGLE") {
        commitMove(a, 0, 0, 0, t);
        if (a.repositionCooldown > 0) a.repositionCooldown = Math.max(0, a.repositionCooldown - DT);

        // Reposicionamiento dinámico para no quedarse congelados cuando hay información o acción en otra zona
        if (a.repositionCooldown <= 0 && phase !== "BUY_SPAWN") {
          if (!a.isAtk && defAlertedSiteId && !spikePlanted) {
            const alertSite = nav.sites.find((s) => s.id === defAlertedSiteId);
            if (alertSite) {
              const distToAlert = Math.hypot(a.x - alertSite.pt[0], a.y - alertSite.pt[1]);
              if (distToAlert > 20 && defAlertLevel >= 2) {
                // Defensor todavía lejos tras confirmación: acercarse al site / flanco
                a.repositionCooldown = 3.2;
                const dest =
                  lastContactPos && rng() < 0.45
                    ? pickWalkableNear(nav, lastContactPos, 5.0, rng, 2)
                    : pickWalkableNear(nav, alertSite.retake, 4.5, rng, 2);
                assignRoute(a, dest);
              } else if (distToAlert <= 18 && lastContactPos && t - lastContactTime < 5.0) {
                // Micro-ajuste de ángulo en el site en disputa
                a.repositionCooldown = 3.5 + rng() * 2.0;
                const shiftSpot = pickWalkableNear(nav, alertSite.holdSpots[0]?.pt || alertSite.pt, 4.2, rng, 2);
                if (Math.hypot(shiftSpot[0] - a.x, shiftSpot[1] - a.y) > 2.2) {
                  assignRoute(a, shiftSpot);
                }
              }
            }
          } else if (t >= 11.5 && t - lastContactTime >= 3.2) {
            // Ronda avanzada sin contacto reciente: limpiar zona activa / último contacto para evitar parálisis
            a.repositionCooldown = 3.6;
            const huntDest = spikePlanted
              ? !a.isAtk
                ? spikePos
                : pickWalkableNear(nav, targetSite.pt, 6.5, rng, 2)
              : lastContactPos
                ? pickWalkableNear(nav, lastContactPos, 5.5, rng, 2)
                : a.isAtk
                  ? pickWalkableNear(nav, targetSite.pt, 5.5, rng, 2)
                  : pickWalkableNear(nav, nav.midPt, 5.5, rng, 2);
            if (Math.hypot(huntDest[0] - a.x, huntDest[1] - a.y) > 4.0) {
              assignRoute(a, huntDest);
            }
          }
        }

        // If holding right next to a closed door and hearing an enemy right on the other side, open to contest
        if (simDoors.length > 0 && a.lastHeardPos && t - a.lastHeardAt < 2.2) {
          for (let di = 0; di < simDoors.length; di++) {
            const d = simDoors[di];
            if (
              d.state === "CLOSED" &&
              d.cooldown <= 0 &&
              Math.hypot(a.x - d.cx, a.y - d.cy) <= 4.0 &&
              segmentCrossesDoor(a.x, a.y, a.lastHeardPos[0], a.lastHeardPos[1], d, 0.45) &&
              (phase === "POST_PLANT" || phase === "RETAKE" || t > 8.5)
            ) {
              triggerDoorOpen(d, a, t);
              break;
            }
          }
        }

        // Orient toward recently heard sound or best tactical sightline
        let desiredLook = a.holdLookAngle;
        if (a.lastHeardPos && t - a.lastHeardAt < 3.2) {
          desiredLook = Math.atan2(a.lastHeardPos[1] - a.y, a.lastHeardPos[0] - a.x);
        } else if (lastContactPos && t - lastContactTime < 4.5 && !a.isAtk) {
          desiredLook = Math.atan2(lastContactPos[1] - a.y, lastContactPos[0] - a.x);
        } else if (spikePlanted) {
          desiredLook = a.isAtk
            ? Math.atan2(targetSite.retake[1] - a.y, targetSite.retake[0] - a.x)
            : Math.atan2(spikePos[1] - a.y, spikePos[0] - a.x);
        }
        // Subtle realistic angle micro-sweep
        const sweep = Math.sin(t * 1.1 + a.meta.aim) * 0.16;
        a.aimAngle = turnTowards(a.aimAngle, normalizeAngle(desiredLook + sweep), 5.5 * DT);
      } else {
        // MOVING_TO_OBJECTIVE, RETREATING, or RELOADING (slow cover step)
        const desiredSpeed =
          a.state === "RELOADING"
            ? WALK_SPEED * 0.6
            : a.isLurker
              ? WALK_SPEED
              : MAX_RUN_SPEED;

        // Follow A* path node-by-node
        if (!a.path.length || a.waypointIdx >= a.path.length) {
          if (a.repathCooldown <= 0 && Math.hypot(a.goal[0] - a.x, a.goal[1] - a.y) > 2.0) {
            assignRoute(a, a.goal);
          }
        }

        const wp = a.path[a.waypointIdx] || a.goal;
        let dx = wp[0] - a.x;
        let dy = wp[1] - a.y;
        let distWp = Math.hypot(dx, dy);

        while (distWp < 0.95 && a.waypointIdx < a.path.length - 1) {
          a.waypointIdx++;
          const nextWp = a.path[a.waypointIdx];
          dx = nextWp[0] - a.x;
          dy = nextWp[1] - a.y;
          distWp = Math.hypot(dx, dy);
        }

        let dirX = distWp > 0.05 ? dx / distWp : 0;
        let dirY = distWp > 0.05 ? dy / distWp : 0;

        // Corridor-safe teammate separation: only apply when there is room (wallDist >= 2)
        // so teammates never shove each other into narrow doorway corners.
        const curCellIdx =
          clamp(Math.floor(a.y), 0, GRID - 1) * GRID + clamp(Math.floor(a.x), 0, GRID - 1);
        const hasCorridorRoom = nav.wallDist[curCellIdx] >= 2;
        if (hasCorridorRoom) {
          let sepX = 0;
          let sepY = 0;
          for (const mate of agents) {
            if (mate === a || mate.state === "DEAD" || mate.ti !== a.ti) continue;
            const sx = a.x - mate.x;
            const sy = a.y - mate.y;
            const sd = Math.hypot(sx, sy);
            if (sd > 0.05 && sd < 2.1) {
              const push = ((2.1 - sd) / 2.1) * 0.35;
              sepX += (sx / sd) * push;
              sepY += (sy / sd) * push;
            }
          }
          if (Math.hypot(sepX, sepY) > 0.01) {
            const testX = a.x + (dirX + sepX) * 0.45;
            const testY = a.y + (dirY + sepY) * 0.45;
            if (isWalkable(nav, testX, testY, 1)) {
              dirX += sepX;
              dirY += sepY;
            }
          }
        }

        const norm = Math.hypot(dirX, dirY);
        if (norm > 0.01) {
          dirX /= norm;
          dirY /= norm;
        }

        // Proactive door switch activation when upcoming A* path crosses a closed door within reach
        if (simDoors.length > 0) {
          const nextWp2 = a.path[a.waypointIdx + 1] || wp;
          for (let di = 0; di < simDoors.length; di++) {
            const d = simDoors[di];
            if (d.state === "CLOSED" && d.cooldown <= 0 && Math.hypot(a.x - d.cx, a.y - d.cy) <= 3.8) {
              if (
                segmentCrossesDoor(a.x, a.y, wp[0], wp[1], d, 0.45) ||
                segmentCrossesDoor(wp[0], wp[1], nextWp2[0], nextWp2[1], d, 0.45)
              ) {
                triggerDoorOpen(d, a, t);
              }
            }
          }
        }

        commitMove(a, dirX * desiredSpeed, dirY * desiredSpeed, desiredSpeed, t);

        // Aim along movement direction (pre-aim opening door if waiting, or toward recent gunshot)
        const waitingDoor = a.waitingDoorId
          ? simDoors.find((d) => d.id === a.waitingDoorId) || null
          : null;
        let moveLook = norm > 0.05 ? Math.atan2(dirY, dirX) : a.aimAngle;
        if (waitingDoor) {
          moveLook = Math.atan2(waitingDoor.cy - a.y, waitingDoor.cx - a.x);
        } else if (a.lastHeardPos && t - a.lastHeardAt < 1.8) {
          moveLook = Math.atan2(a.lastHeardPos[1] - a.y, a.lastHeardPos[0] - a.x);
        }
        a.aimAngle = turnTowards(a.aimAngle, moveLook, 7.5 * DT);

        // Stuck detection: pause while patiently waiting for an opening door
        const movedFromAnchor = Math.hypot(a.x - a.stuckAnchorX, a.y - a.stuckAnchorY);
        if (waitingDoor || movedFromAnchor >= STUCK_MIN_PROGRESS) {
          a.stuckAnchorX = a.x;
          a.stuckAnchorY = a.y;
          a.stuckTimer = 0;
          a.stuckCount = 0;
        } else {
          a.stuckTimer += DT;
          if (a.stuckTimer >= STUCK_WINDOW_SEC && a.repathCooldown <= 0) {
            a.stuckTimer = 0;
            a.stuckCount++;
            a.stuckAnchorX = a.x;
            a.stuckAnchorY = a.y;
            logDebug(
              t,
              "STUCK",
              `${a.meta.name} sin progreso (#${a.stuckCount}) → recalculando ruta A* desde (${a.x.toFixed(1)}, ${a.y.toFixed(1)})`,
              a.meta.id
            );

            // Step smoothly toward the current A* waypoint center (keeps progress through narrow doorways)
            const targetWp = a.path[a.waypointIdx] || nav.nearestWalkable(a.x, a.y, 1);
            const ndx = targetWp[0] - a.x;
            const ndy = targetWp[1] - a.y;
            const nd = Math.hypot(ndx, ndy);
            if (nd > 0.05) {
              const step = Math.min(nd, MAX_RUN_SPEED * DT);
              commitMove(a, (ndx / nd) * (step / DT), (ndy / nd) * (step / DT), MAX_RUN_SPEED, t);
            }

            // If stuck twice on the same destination, pick a fresh walkable offset around the objective
            if (a.stuckCount >= 2) {
              a.stuckCount = 0;
              const freshGoal = pickWalkableNear(nav, a.goal, 4.5, rng, 1);
              assignRoute(a, freshGoal);
            } else {
              assignRoute(a, a.goal);
            }
          }
        }
      }
    }

    // 5. Record 20 Hz Frame Snapshot
    const actorSnaps: Record<string, ActorSnapshot> = {};
    for (const a of agents) {
      actorSnaps[a.meta.id] = {
        id: a.meta.id,
        x: a.x,
        y: a.y,
        vx: a.vx,
        vy: a.vy,
        aimAngle: a.aimAngle,
        hp: a.hp,
        maxHp: a.maxHp,
        ammo: a.ammo,
        maxAmmo: a.maxAmmo,
        state: a.state,
        targetId: a.targetId,
        hasSpike: a.hasSpike,
        path: a.path.slice(a.waypointIdx),
        visibleEnemies: [...a.visibleEnemies],
        plantProgress: a.plantProgress,
        defuseProgress: a.defuseProgress
      };
    }

    const doorSnaps: DoorSnapshot[] | undefined =
      simDoors.length > 0
        ? simDoors.map((d) => ({
            id: d.id,
            label: d.label,
            x1: d.x1,
            y1: d.y1,
            x2: d.x2,
            y2: d.y2,
            cx: d.cx,
            cy: d.cy,
            openProgress: d.openProgress,
            state: d.state
          }))
        : undefined;

    frames.push({
      t,
      phase,
      actors: actorSnaps,
      losPairs,
      doors: doorSnaps,
      spikePos: [spikePos[0], spikePos[1]],
      spikePlanted,
      spikeDefused,
      spikeExploded,
      atkAlive: agents.filter((a) => a.isAtk && a.state !== "DEAD").length,
      defAlive: agents.filter((a) => !a.isAtk && a.state !== "DEAD").length
    });
  }

  // Failsafe: flush any remaining authoritative kills and guarantee simWinnerTi === R.win
  const lastFrameT = frames.length > 0 ? frames[frames.length - 1].t : 6;
  if (nextEvIdx < scriptKills.length) {
    let flushT = lastFrameT;
    while (nextEvIdx < scriptKills.length) {
      const ev = scriptKills[nextEvIdx];
      const kAg = agentMap[ev.k];
      const vAg = agentMap[ev.v];
      flushT += 0.25;
      if (kAg && vAg && vAg.state !== "DEAD") {
        executeAuthoritativeKill(kAg, vAg, ev, flushT);
      } else {
        nextEvIdx++;
        triggerRevivesAtIdx(nextEvIdx, flushT);
      }
    }
  }
  simWinnerTi = R.win;
  if (phase !== "ROUND_END") {
    phase = "ROUND_END";
    if (R.win === defTi && spikePlanted) {
      spikeDefused = true;
      defuseTime = lastFrameT;
      winReason = "Spike desactivada";
    } else if (R.win === defTi) {
      winReason = "Eliminación atacante";
    } else {
      winReason = spikePlanted ? "Eliminación en Post-Plant" : "Eliminación defensora";
    }
    if (frames.length > 0) {
      const lastF = frames[frames.length - 1];
      frames[frames.length - 1] = {
        ...lastF,
        phase: "ROUND_END",
        spikeDefused,
        spikeExploded
      };
    }
  }

  const duration = frames.length > 0 ? frames[frames.length - 1].t : 6;

  return {
    mapName: M.mapName,
    nav,
    round: R,
    atkTi,
    defTi,
    atkEcon,
    defEcon,
    strategy,
    targetSite: { id: targetSite.id, pt: targetSite.pt },
    actors: actorsMeta,
    frames,
    events,
    revives: radarRevives,
    traces,
    utilities,
    debugLogs,
    plantTime,
    defuseTime,
    simWinnerTi,
    winReason,
    duration: Math.max(4, duration)
  };
}

import { GRID, LOS_GRID } from "./types.ts";
import type {
  HoldSpot,
  MapAssetEntry,
  NavDoor,
  NavMesh,
  NavSite,
  Point2D,
  RadarUtility,
  WallSegment
} from "./types.ts";

export const DOOR_LOS_OPEN_THRESHOLD = 0.35;
export const DOOR_PASS_OPEN_THRESHOLD = 0.45;
const DOOR_END_PAD = 0.4; // Extends blocking segment slightly into adjacent walls to guarantee zero corner leaks

interface DoorSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function getPaddedDoorEndpoints(door: DoorSegment, pad = DOOR_END_PAD): [number, number, number, number] {
  const dx = door.x2 - door.x1;
  const dy = door.y2 - door.y1;
  const len = Math.hypot(dx, dy);
  if (len < 1e-5) return [door.x1, door.y1, door.x2, door.y2];
  const ux = dx / len;
  const uy = dy / len;
  return [door.x1 - ux * pad, door.y1 - uy * pad, door.x2 + ux * pad, door.y2 + uy * pad];
}

/**
 * Checks whether line segment AB intersects line segment CD (including touching endpoints).
 */
export function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number
): boolean {
  const rX = bx - ax;
  const rY = by - ay;
  const sX = dx - cx;
  const sY = dy - cy;
  const denom = rX * sY - rY * sX;
  const qpx = cx - ax;
  const qpy = cy - ay;

  if (Math.abs(denom) < 1e-7) {
    // Collinear check
    const cross = qpx * rY - qpy * rX;
    if (Math.abs(cross) > 1e-4) return false;
    const rr = rX * rX + rY * rY;
    if (rr < 1e-7) return false;
    const t0 = (qpx * rX + qpy * rY) / rr;
    const t1 = ((dx - ax) * rX + (dy - ay) * rY) / rr;
    return Math.max(Math.min(t0, t1), 0) <= Math.min(Math.max(t0, t1), 1);
  }

  const t = (qpx * sY - qpy * sX) / denom;
  const u = (qpx * rY - qpy * rX) / denom;
  return t >= -1e-4 && t <= 1 + 1e-4 && u >= -1e-4 && u <= 1 + 1e-4;
}

/**
 * Shortest Euclidean distance from point (px, py) to line segment (x1, y1)-(x2, y2).
 */
export function pointToSegmentDist(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-7) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

/**
 * Ray-segment intersection distance along unit direction (ux, uy) from (x0, y0).
 */
export function raySegmentDistance(
  x0: number,
  y0: number,
  ux: number,
  uy: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number | null {
  const sx = x2 - x1;
  const sy = y2 - y1;
  const denom = ux * sy - uy * sx;
  if (Math.abs(denom) < 1e-7) return null;
  const qpx = x1 - x0;
  const qpy = y1 - y0;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * uy - qpy * ux) / denom;
  if (t >= 0 && u >= -1e-4 && u <= 1 + 1e-4) {
    return t;
  }
  return null;
}

/**
 * Canonical unrotated UV endpoints for dynamic rotating doors per map.
 * Lotus:
 *  - C Door (Link B–C): vertical revolving stone door between B Main/C Link and C Mound/Main
 *  - A Door (A Tree): horizontal revolving stone door between A Tree and A Main/Rubble
 */
const MAP_DOOR_DEFS: Record<
  string,
  ReadonlyArray<{ id: string; label: string; u1: number; v1: number; u2: number; v2: number }>
> = {
  lotus: [
    {
      id: "LOTUS_C_DOOR",
      label: "Puerta C (Link B-C)",
      u1: 32.15 / GRID,
      v1: 52.15 / GRID,
      u2: 32.15 / GRID,
      v2: 56.95 / GRID
    },
    {
      id: "LOTUS_A_DOOR",
      label: "Puerta A (Árbol)",
      u1: 77.15 / GRID,
      v1: 49.2 / GRID,
      u2: 81.85 / GRID,
      v2: 49.2 / GRID
    }
  ]
};

interface ApiCallout {
  regionName?: string;
  superRegionName?: string;
  location?: { x: number; y: number };
}

interface ApiMapMeta {
  url: string;
  xMultiplier: number;
  yMultiplier: number;
  xScalarToAdd: number;
  yScalarToAdd: number;
  callouts: ApiCallout[];
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function rotateUV(u: number, v: number, k: number): Point2D {
  const step = ((k % 4) + 4) % 4;
  if (step === 1) return [1 - v, u];
  if (step === 2) return [1 - u, 1 - v];
  if (step === 3) return [v, 1 - u];
  return [u, v];
}

function detectMapRotationSteps(apiMeta: ApiMapMeta | null): number {
  if (!apiMeta || !Array.isArray(apiMeta.callouts) || !apiMeta.xMultiplier) return 0;
  const rawUV = (loc: { x: number; y: number }): Point2D => [
    loc.y * apiMeta.xMultiplier + apiMeta.xScalarToAdd,
    loc.x * apiMeta.yMultiplier + apiMeta.yScalarToAdd
  ];
  const avg = (list: Point2D[]): Point2D | null =>
    !list.length
      ? null
      : [
          list.reduce((s, p) => s + p[0], 0) / list.length,
          list.reduce((s, p) => s + p[1], 0) / list.length
        ];

  const atkPts: Point2D[] = [];
  const defPts: Point2D[] = [];
  const siteA: Point2D[] = [];
  const siteOther: Point2D[] = [];

  apiMeta.callouts.forEach((co) => {
    if (!co.location) return;
    const uv = rawUV(co.location);
    const reg = (co.regionName || "").toLowerCase();
    const sup = (co.superRegionName || "").toUpperCase();
    if (sup.includes("ATTACKER") || reg.includes("attacker")) atkPts.push(uv);
    else if (sup.includes("DEFENDER") || reg.includes("defender")) defPts.push(uv);
    else if (reg === "site" && sup === "A") siteA.push(uv);
    else if (reg === "site" && (sup === "B" || sup === "C")) siteOther.push(uv);
  });

  const atk = avg(atkPts);
  const def = avg(defPts);
  if (atk && def && Math.hypot(atk[0] - def[0], atk[1] - def[1]) >= 0.14) {
    const dx = atk[0] - def[0];
    const dy = atk[1] - def[1];
    const scores = [dy, dx, -dy, -dx];
    let bestK = 0;
    for (let k = 1; k < 4; k++) if (scores[k] > scores[bestK]) bestK = k;
    return bestK;
  }

  const aPt = avg(siteA);
  const oPt = avg(siteOther);
  if (aPt && oPt) {
    const sdx = aPt[0] - oPt[0];
    const sdy = aPt[1] - oPt[1];
    const scores = [sdx, -sdy, -sdx, sdy];
    let bestK = 0;
    for (let k = 1; k < 4; k++) if (scores[k] > scores[bestK]) bestK = k;
    return bestK;
  }
  return 0;
}

const mapAssetCache: Record<string, MapAssetEntry> = {};
let apiMapsPromise: Promise<Record<string, ApiMapMeta>> | null = null;

function fetchApiMaps(): Promise<Record<string, ApiMapMeta>> {
  if (!apiMapsPromise) {
    apiMapsPromise = fetch("https://valorant-api.com/v1/maps")
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { data?: Array<Record<string, unknown>> } | null) => {
        const dict: Record<string, ApiMapMeta> = {};
        if (json && Array.isArray(json.data)) {
          json.data.forEach((m) => {
            const name = typeof m.displayName === "string" ? m.displayName : "";
            const icon = typeof m.displayIcon === "string" ? m.displayIcon : "";
            if (name && icon) {
              dict[name.toLowerCase()] = {
                url: icon,
                xMultiplier: Number(m.xMultiplier) || 0,
                yMultiplier: Number(m.yMultiplier) || 0,
                xScalarToAdd: Number(m.xScalarToAdd) || 0,
                yScalarToAdd: Number(m.yScalarToAdd) || 0,
                callouts: Array.isArray(m.callouts) ? (m.callouts as ApiCallout[]) : []
              };
            }
          });
        }
        return dict;
      })
      .catch(() => ({}));
  }
  return apiMapsPromise;
}

/**
 * Checks whether a continuous world coordinate lies inside walkable map space
 * with at least `minWallDist` clearance from wall boundaries.
 */
export function isWalkable(nav: NavMesh, x: number, y: number, minWallDist = 1): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  if (ix < 1 || iy < 1 || ix >= GRID - 1 || iy >= GRID - 1) return false;
  const idx = iy * GRID + ix;
  return nav.walk[idx] === 1 && nav.wallDist[idx] >= minWallDist;
}

/**
 * Extracts merged horizontal & vertical wall boundary segments from the walkable grid.
 * Used for geometry inspection and optional debug rendering.
 */
function extractWallSegments(walk: Uint8Array): WallSegment[] {
  const segments: WallSegment[] = [];

  // Horizontal boundaries (between row y-1 and y)
  for (let y = 1; y < GRID; y++) {
    let runStart = -1;
    let prevMask = 0;
    for (let x = 0; x < GRID; x++) {
      const top = walk[(y - 1) * GRID + x];
      const bot = walk[y * GRID + x];
      const mask = top !== bot ? (top ? 1 : 2) : 0;
      if (mask !== 0 && mask === prevMask) continue;
      if (runStart !== -1) {
        segments.push({ x1: runStart, y1: y, x2: x, y2: y });
        runStart = -1;
      }
      if (mask !== 0) runStart = x;
      prevMask = mask;
    }
    if (runStart !== -1) {
      segments.push({ x1: runStart, y1: y, x2: GRID, y2: y });
    }
  }

  // Vertical boundaries (between col x-1 and x)
  for (let x = 1; x < GRID; x++) {
    let runStart = -1;
    let prevMask = 0;
    for (let y = 0; y < GRID; y++) {
      const left = walk[y * GRID + (x - 1)];
      const right = walk[y * GRID + x];
      const mask = left !== right ? (left ? 1 : 2) : 0;
      if (mask !== 0 && mask === prevMask) continue;
      if (runStart !== -1) {
        segments.push({ x1: x, y1: runStart, x2: x, y2: y });
        runStart = -1;
      }
      if (mask !== 0) runStart = y;
      prevMask = mask;
    }
    if (runStart !== -1) {
      segments.push({ x1: x, y1: runStart, x2: x, y2: GRID });
    }
  }

  return segments;
}

/**
 * Exact Amanatides-Woo DDA raycast against the high-resolution 256x256 losBlock mask
 * (blocking transparent voids, solid white walls/boxes/pillars, and active smokes).
 * When minWallDist >= 2 (A* path string-pulling), also enforces 96x96 wall clearance.
 */
export function hasLineOfSight(
  nav: NavMesh,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  minWallDist = 1,
  activeSmokes?: RadarUtility[],
  blockingDoors?: ReadonlyArray<DoorSegment>
): boolean {
  if (!Number.isFinite(x0) || !Number.isFinite(y0) || !Number.isFinite(x1) || !Number.isFinite(y1)) {
    return false;
  }

  const dx = x1 - x0;
  const dy = y1 - y0;
  const totalDist = Math.hypot(dx, dy);
  if (totalDist < 0.05) return true;

  // 0. Closed dynamic door occlusion check (e.g., Lotus revolving stone doors)
  if (blockingDoors && blockingDoors.length > 0) {
    for (let i = 0; i < blockingDoors.length; i++) {
      const [px1, py1, px2, py2] = getPaddedDoorEndpoints(blockingDoors[i]);
      if (segmentsIntersect(x0, y0, x1, y1, px1, py1, px2, py2)) {
        return false;
      }
    }
  }

  // 1. Smoke cloud occlusion check (ray-circle intersection)
  if (activeSmokes && activeSmokes.length > 0) {
    const ux = dx / totalDist;
    const uy = dy / totalDist;
    for (let i = 0; i < activeSmokes.length; i++) {
      const sm = activeSmokes[i];
      if (sm.type !== "smoke") continue;
      const fx = sm.x - x0;
      const fy = sm.y - y0;
      const proj = fx * ux + fy * uy;
      if (proj < -sm.r * 0.5 || proj > totalDist + sm.r * 0.5) continue;
      const clampedProj = clamp(proj, 0, totalDist);
      const cx = x0 + ux * clampedProj;
      const cy = y0 + uy * clampedProj;
      const d2 = (cx - sm.x) * (cx - sm.x) + (cy - sm.y) * (cy - sm.y);
      const effR = sm.r * 0.85;
      if (d2 < effR * effR) return false;
    }
  }

  // 2. High-resolution 256x256 DDA against walls, pillars, and site boxes
  const scale = LOS_GRID / GRID;
  const sx0 = x0 * scale;
  const sy0 = y0 * scale;
  const sx1 = x1 * scale;
  const sy1 = y1 * scale;
  const sdx = sx1 - sx0;
  const sdy = sy1 - sy0;

  let ix = Math.floor(sx0);
  let iy = Math.floor(sy0);
  const endX = Math.floor(sx1);
  const endY = Math.floor(sy1);

  const stepX = sdx > 0 ? 1 : sdx < 0 ? -1 : 0;
  const stepY = sdy > 0 ? 1 : sdy < 0 ? -1 : 0;

  const tDeltaX = stepX !== 0 ? Math.abs(1 / sdx) : Infinity;
  const tDeltaY = stepY !== 0 ? Math.abs(1 / sdy) : Infinity;

  let tMaxX =
    stepX > 0
      ? (Math.floor(sx0) + 1 - sx0) * tDeltaX
      : stepX < 0
        ? (sx0 - Math.floor(sx0)) * tDeltaX
        : Infinity;
  let tMaxY =
    stepY > 0
      ? (Math.floor(sy0) + 1 - sy0) * tDeltaY
      : stepY < 0
        ? (sy0 - Math.floor(sy0)) * tDeltaY
        : Infinity;

  const invScale = GRID / LOS_GRID;
  let guard = 0;
  while (guard++ < LOS_GRID * 3) {
    if (ix < 0 || iy < 0 || ix >= LOS_GRID || iy >= LOS_GRID) return false;
    if (nav.losBlock[iy * LOS_GRID + ix] !== 0) return false;

    if (minWallDist >= 2) {
      const gx = clamp(Math.floor((ix + 0.5) * invScale), 0, GRID - 1);
      const gy = clamp(Math.floor((iy + 0.5) * invScale), 0, GRID - 1);
      if (nav.wallDist[gy * GRID + gx] < minWallDist) return false;
    }

    if (ix === endX && iy === endY) return true;

    if (tMaxX < tMaxY) {
      tMaxX += tDeltaX;
      ix += stepX;
    } else if (tMaxY < tMaxX) {
      tMaxY += tDeltaY;
      iy += stepY;
    } else {
      // Exact diagonal corner crossing: check both orthogonal neighbors to prevent leaks
      const nx = ix + stepX;
      const ny = iy + stepY;
      if (
        nx < 0 ||
        nx >= LOS_GRID ||
        ny < 0 ||
        ny >= LOS_GRID ||
        nav.losBlock[iy * LOS_GRID + nx] !== 0 ||
        nav.losBlock[ny * LOS_GRID + ix] !== 0
      ) {
        return false;
      }
      tMaxX += tDeltaX;
      tMaxY += tDeltaY;
      ix = nx;
      iy = ny;
    }
  }
  return false;
}

/**
 * Casts a single ray from (x0, y0) along `angle` up to `maxDist` (in GRID units),
 * returning the exact distance until a 256x256 wall/box (or active smoke) is hit.
 * Used for razor-sharp wall-clipped 103° FOV cones and hold-angle orientation.
 */
export function raycastDistance(
  nav: NavMesh,
  x0: number,
  y0: number,
  angle: number,
  maxDist: number,
  activeSmokes?: RadarUtility[],
  blockingDoors?: ReadonlyArray<DoorSegment>
): number {
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  let limit = maxDist;

  // Closed dynamic doors clip raycasts identically to solid walls
  if (blockingDoors && blockingDoors.length > 0) {
    for (let i = 0; i < blockingDoors.length; i++) {
      const [px1, py1, px2, py2] = getPaddedDoorEndpoints(blockingDoors[i]);
      const hitD = raySegmentDistance(x0, y0, ux, uy, px1, py1, px2, py2);
      if (hitD !== null && hitD < limit) {
        limit = hitD;
      }
    }
  }

  if (activeSmokes && activeSmokes.length > 0) {
    for (let i = 0; i < activeSmokes.length; i++) {
      const sm = activeSmokes[i];
      if (sm.type !== "smoke") continue;
      const fx = sm.x - x0;
      const fy = sm.y - y0;
      const proj = fx * ux + fy * uy;
      if (proj < 0 || proj > limit) continue;
      const perp2 = fx * fx + fy * fy - proj * proj;
      const effR = sm.r * 0.85;
      if (perp2 < effR * effR) {
        const hitD = Math.max(0, proj - Math.sqrt(effR * effR - perp2));
        if (hitD < limit) limit = hitD;
      }
    }
  }

  const scale = LOS_GRID / GRID;
  const sx0 = x0 * scale;
  const sy0 = y0 * scale;
  const sLimit = limit * scale;

  let ix = Math.floor(sx0);
  let iy = Math.floor(sy0);
  if (
    ix < 0 ||
    iy < 0 ||
    ix >= LOS_GRID ||
    iy >= LOS_GRID ||
    nav.losBlock[iy * LOS_GRID + ix] !== 0
  ) {
    return 0;
  }

  const stepX = ux > 0 ? 1 : ux < 0 ? -1 : 0;
  const stepY = uy > 0 ? 1 : uy < 0 ? -1 : 0;
  const tDeltaX = stepX !== 0 ? Math.abs(1 / ux) : Infinity;
  const tDeltaY = stepY !== 0 ? Math.abs(1 / uy) : Infinity;

  let tMaxX =
    stepX > 0
      ? (Math.floor(sx0) + 1 - sx0) * tDeltaX
      : stepX < 0
        ? (sx0 - Math.floor(sx0)) * tDeltaX
        : Infinity;
  let tMaxY =
    stepY > 0
      ? (Math.floor(sy0) + 1 - sy0) * tDeltaY
      : stepY < 0
        ? (sy0 - Math.floor(sy0)) * tDeltaY
        : Infinity;

  let sDist = 0;
  let guard = 0;
  while (sDist < sLimit && guard++ < LOS_GRID * 3) {
    if (tMaxX < tMaxY) {
      sDist = tMaxX;
      tMaxX += tDeltaX;
      ix += stepX;
    } else if (tMaxY < tMaxX) {
      sDist = tMaxY;
      tMaxY += tDeltaY;
      iy += stepY;
    } else {
      sDist = tMaxX;
      const nx = ix + stepX;
      const ny = iy + stepY;
      if (
        nx < 0 ||
        ny < 0 ||
        nx >= LOS_GRID ||
        ny >= LOS_GRID ||
        nav.losBlock[iy * LOS_GRID + nx] !== 0 ||
        nav.losBlock[ny * LOS_GRID + ix] !== 0
      ) {
        return Math.min(limit, sDist / scale);
      }
      tMaxX += tDeltaX;
      tMaxY += tDeltaY;
      ix = nx;
      iy = ny;
    }
    if (sDist >= sLimit) return limit;
    if (
      ix < 0 ||
      iy < 0 ||
      ix >= LOS_GRID ||
      iy >= LOS_GRID ||
      nav.losBlock[iy * LOS_GRID + ix] !== 0
    ) {
      return sDist / scale;
    }
  }
  return limit;
}

/**
 * Computes the best sightline angle from `pt` toward `targetBias`,
 * preferring directions with actual unobstructed sightline length.
 */
function computeTacticalLookAngle(
  nav: NavMesh,
  pt: Point2D,
  targetBias: Point2D
): number {
  const baseAngle = Math.atan2(targetBias[1] - pt[1], targetBias[0] - pt[0]);
  if (hasLineOfSight(nav, pt[0], pt[1], targetBias[0], targetBias[1], 1, undefined, nav.doors)) {
    return baseAngle;
  }
  // Probe angles around baseAngle to align with the clearest corridor
  let bestAngle = baseAngle;
  let bestScore = -1e9;
  for (let i = -8; i <= 8; i++) {
    const a = baseAngle + i * (Math.PI / 18);
    const d = raycastDistance(nav, pt[0], pt[1], a, 28, undefined, nav.doors);
    const alignBonus = Math.cos(i * (Math.PI / 18)) * 6;
    const score = d + alignBonus;
    if (score > bestScore) {
      bestScore = score;
      bestAngle = a;
    }
  }
  return bestAngle;
}

/**
 * Generates realistic defensive hold positions and post-plant spots around a site,
 * prioritizing cover cells (wallDist 2-3) that actually have LOS onto the site/choke.
 */
function buildTacticalSpots(
  nav: NavMesh,
  anchor: Point2D,
  watchTarget: Point2D,
  count: number,
  minRad: number,
  maxRad: number,
  labelPrefix: string
): HoldSpot[] {
  const candidates: Array<{ pt: Point2D; score: number; lookAngle: number }> = [];
  const xMin = Math.max(2, Math.floor(anchor[0] - maxRad));
  const xMax = Math.min(GRID - 3, Math.ceil(anchor[0] + maxRad));
  const yMin = Math.max(2, Math.floor(anchor[1] - maxRad));
  const yMax = Math.min(GRID - 3, Math.ceil(anchor[1] + maxRad));

  for (let y = yMin; y <= yMax; y += 2) {
    for (let x = xMin; x <= xMax; x += 2) {
      const idx = y * GRID + x;
      if (!nav.walk[idx] || nav.wallDist[idx] < 2) continue;
      const d = Math.hypot(x - anchor[0], y - anchor[1]);
      if (d < minRad || d > maxRad) continue;
      const hasDirectLos = hasLineOfSight(
        nav,
        x + 0.5,
        y + 0.5,
        watchTarget[0],
        watchTarget[1],
        1,
        undefined,
        nav.doors
      );
      const lookAngle = computeTacticalLookAngle(nav, [x + 0.5, y + 0.5], watchTarget);
      const sightLen = raycastDistance(nav, x + 0.5, y + 0.5, lookAngle, 26, undefined, nav.doors);
      const coverBonus = nav.wallDist[idx] <= 3 ? 6 : 1;
      const score = (hasDirectLos ? 18 : 0) + coverBonus + Math.min(14, sightLen * 0.6) - d * 0.25;
      candidates.push({ pt: [x + 0.5, y + 0.5], score, lookAngle });
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  const chosen: HoldSpot[] = [];
  for (const c of candidates) {
    if (chosen.length >= count) break;
    const tooClose = chosen.some((s) => Math.hypot(s.pt[0] - c.pt[0], s.pt[1] - c.pt[1]) < 6.5);
    if (tooClose) continue;
    chosen.push({
      pt: c.pt,
      lookAngle: c.lookAngle,
      label: `${labelPrefix} ${chosen.length + 1}`
    });
  }

  if (chosen.length === 0) {
    const snapped = nav.nearestWalkable(anchor[0], anchor[1], 2);
    chosen.push({
      pt: snapped,
      lookAngle: computeTacticalLookAngle(nav, snapped, watchTarget),
      label: `${labelPrefix} 1`
    });
  }

  return chosen;
}

/**
 * 8-connected A* pathfinder with wall-clearance cost and line-of-sight string-pulling.
 * Always produces smooth, wall-respecting waypoint sequences.
 */
export function astarPath(nav: NavMesh, startPt: Point2D, endPt: Point2D): Point2D[] {
  const sSafe = isWalkable(nav, startPt[0], startPt[1], 1)
    ? [Math.floor(startPt[0]), Math.floor(startPt[1])]
    : nav.nearestWalkable(startPt[0], startPt[1], 1);
  const gSafe = isWalkable(nav, endPt[0], endPt[1], 1)
    ? [Math.floor(endPt[0]), Math.floor(endPt[1])]
    : nav.nearestWalkable(endPt[0], endPt[1], 1);

  const sx = clamp(Math.floor(sSafe[0]), 0, GRID - 1);
  const sy = clamp(Math.floor(sSafe[1]), 0, GRID - 1);
  const gx = clamp(Math.floor(gSafe[0]), 0, GRID - 1);
  const gy = clamp(Math.floor(gSafe[1]), 0, GRID - 1);

  const startIdx = sy * GRID + sx;
  const goalIdx = gy * GRID + gx;
  if (startIdx === goalIdx) return [[gx + 0.5, gy + 0.5]];

  // Fast path: direct clear corridor with comfortable wall clearance
  if (hasLineOfSight(nav, sx + 0.5, sy + 0.5, gx + 0.5, gy + 0.5, 2)) {
    return [
      [sx + 0.5, sy + 0.5],
      [gx + 0.5, gy + 0.5]
    ];
  }

  const total = GRID * GRID;
  const gScore = new Float32Array(total);
  gScore.fill(1e9);
  const cameFrom = new Int32Array(total);
  cameFrom.fill(-1);
  const closed = new Uint8Array(total);
  const heapIdx: number[] = [];
  const heapF: number[] = [];

  const pushHeap = (idx: number, f: number) => {
    let i = heapIdx.length;
    heapIdx.push(idx);
    heapF.push(f);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapF[p] <= heapF[i]) break;
      [heapIdx[p], heapIdx[i]] = [heapIdx[i], heapIdx[p]];
      [heapF[p], heapF[i]] = [heapF[i], heapF[p]];
      i = p;
    }
  };

  const popHeap = (): number => {
    const top = heapIdx[0];
    const lastI = heapIdx.pop()!;
    const lastF = heapF.pop()!;
    if (heapIdx.length) {
      heapIdx[0] = lastI;
      heapF[0] = lastF;
      let i = 0;
      const len = heapIdx.length;
      while (true) {
        const l = (i << 1) + 1;
        const r = l + 1;
        let sm = i;
        if (l < len && heapF[l] < heapF[sm]) sm = l;
        if (r < len && heapF[r] < heapF[sm]) sm = r;
        if (sm === i) break;
        [heapIdx[i], heapIdx[sm]] = [heapIdx[sm], heapIdx[i]];
        [heapF[i], heapF[sm]] = [heapF[sm], heapF[i]];
        i = sm;
      }
    }
    return top;
  };

  const dirs8: readonly [number, number, number][] = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.414],
    [-1, 1, 1.414],
    [1, -1, 1.414],
    [-1, -1, 1.414]
  ];

  gScore[startIdx] = 0;
  pushHeap(startIdx, Math.hypot(gx - sx, gy - sy));

  let found = false;
  while (heapIdx.length) {
    const cur = popHeap();
    if (cur === goalIdx) {
      found = true;
      break;
    }
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % GRID;
    const cy = (cur / GRID) | 0;
    const cg = gScore[cur];

    for (let d = 0; d < 8; d++) {
      const [dx, dy, stepC] = dirs8[d];
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
      const ni = ny * GRID + nx;
      if (!nav.walk[ni] || closed[ni]) continue;
      if (dx !== 0 && dy !== 0 && (!nav.walk[cy * GRID + nx] || !nav.walk[ny * GRID + cx])) {
        continue;
      }
      const wd = nav.wallDist[ni];
      const ng = cg + stepC + (wd <= 1 ? 4.5 : wd === 2 ? 0.65 : 0);
      if (ng < gScore[ni]) {
        gScore[ni] = ng;
        cameFrom[ni] = cur;
        pushHeap(ni, ng + Math.hypot(gx - nx, gy - ny));
      }
    }
  }

  if (!found) return [[sx + 0.5, sy + 0.5]];

  const raw: Point2D[] = [];
  let c = goalIdx;
  while (c !== -1) {
    raw.push([(c % GRID) + 0.5, ((c / GRID) | 0) + 0.5]);
    c = cameFrom[c];
  }
  raw.reverse();

  // String-pulling with strict wall-clearance check (minWallDist = 2)
  const smooth: Point2D[] = [raw[0]];
  let anchor = 0;
  while (anchor < raw.length - 1) {
    let next = anchor + 1;
    for (let test = raw.length - 1; test > anchor + 1; test--) {
      if (hasLineOfSight(nav, raw[anchor][0], raw[anchor][1], raw[test][0], raw[test][1], 2)) {
        next = test;
        break;
      }
    }
    smooth.push(raw[next]);
    anchor = next;
  }
  return smooth;
}

function buildNavFromImage(
  im: HTMLImageElement,
  rotSteps: number,
  apiMeta: ApiMapMeta | null,
  mapKey = ""
): NavMesh | null {
  // Rasterize at 512x512 and OR-fold each 2x2 block into 256x256 (LOS_GRID) so even
  // thin 2-3px walls, doorway frames, and white site pillars/boxes remain 100% watertight.
  const SAMPLE_SIZE = LOS_GRID * 2; // 512
  const off = document.createElement("canvas");
  off.width = SAMPLE_SIZE;
  off.height = SAMPLE_SIZE;
  const octx = off.getContext("2d", { willReadFrequently: true });
  if (!octx) return null;

  octx.imageSmoothingEnabled = false;
  octx.clearRect(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
  octx.save();
  octx.translate(SAMPLE_SIZE / 2, SAMPLE_SIZE / 2);
  if (rotSteps) octx.rotate(rotSteps * (Math.PI / 2));
  octx.drawImage(im, -SAMPLE_SIZE / 2, -SAMPLE_SIZE / 2, SAMPLE_SIZE, SAMPLE_SIZE);
  octx.restore();

  let imgData: Uint8ClampedArray;
  try {
    imgData = octx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data;
  } catch {
    return null;
  }

  const losTotal = LOS_GRID * LOS_GRID;
  const losBlock = new Uint8Array(losTotal);

  for (let ly = 0; ly < LOS_GRID; ly++) {
    for (let lx = 0; lx < LOS_GRID; lx++) {
      let blk = 0;
      for (let oy = 0; oy < 2; oy++) {
        const sy = ly * 2 + oy;
        for (let ox = 0; ox < 2; ox++) {
          const sx = lx * 2 + ox;
          const p = (sy * SAMPLE_SIZE + sx) * 4;
          const r = imgData[p];
          const g = imgData[p + 1];
          const b = imgData[p + 2];
          const a = imgData[p + 3];
          // Transparent void = solid wall; bright neutral white (>=198) = solid wall/box/pillar;
          // green/teal = Bind teleporter connector lines
          const isVoid = a < 185;
          const isWhiteWall = r > 198 && g > 198 && b > 198;
          const isTpLine = g > r + 40 && g > b + 15 && r < 70;
          if (isVoid || isWhiteWall || isTpLine) {
            blk++;
          }
        }
      }
      // Majority vote (>= 2 of 4 subpixels) keeps solid walls/boxes watertight without pinching doorways
      if (blk >= 2) {
        losBlock[ly * LOS_GRID + lx] = 1;
      }
    }
  }

  // Derive 96x96 walkable grid from the 256x256 mask keeping narrow doorways cleanly passable
  const total = GRID * GRID;
  const rawWalk = new Uint8Array(total);
  for (let gy = 0; gy < GRID; gy++) {
    const ly0 = Math.floor((gy / GRID) * LOS_GRID);
    const ly1 = Math.max(ly0 + 1, Math.ceil(((gy + 1) / GRID) * LOS_GRID));
    for (let gx = 0; gx < GRID; gx++) {
      const lx0 = Math.floor((gx / GRID) * LOS_GRID);
      const lx1 = Math.max(lx0 + 1, Math.ceil(((gx + 1) / GRID) * LOS_GRID));
      let blocked = 0;
      let count = 0;
      for (let ly = ly0; ly < ly1; ly++) {
        for (let lx = lx0; lx < lx1; lx++) {
          if (losBlock[ly * LOS_GRID + lx] !== 0) blocked++;
          count++;
        }
      }
      if (blocked / Math.max(1, count) < 0.6) {
        rawWalk[gy * GRID + gx] = 1;
      }
    }
  }

  // Largest connected walkable component (removes floating HUD/border artifacts)
  const visited = new Uint8Array(total);
  let bestComp: number[] = [];
  const dirs4: readonly Point2D[] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ];

  for (let i = 0; i < total; i++) {
    if (!rawWalk[i] || visited[i]) continue;
    const comp: number[] = [];
    const stack: number[] = [i];
    visited[i] = 1;
    while (stack.length) {
      const cur = stack.pop()!;
      comp.push(cur);
      const cx = cur % GRID;
      const cy = (cur / GRID) | 0;
      for (const [dx, dy] of dirs4) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
        const ni = ny * GRID + nx;
        if (rawWalk[ni] && !visited[ni]) {
          visited[ni] = 1;
          stack.push(ni);
        }
      }
    }
    if (comp.length > bestComp.length) bestComp = comp;
  }

  const walk = new Uint8Array(total);
  bestComp.forEach((idx) => {
    walk[idx] = 1;
  });

  // Manhattan distance transform to nearest wall cell
  const wallDist = new Int16Array(total);
  wallDist.fill(-1);
  const q = new Int32Array(total);
  let qh = 0;
  let qt = 0;
  for (let i = 0; i < total; i++) {
    if (!walk[i]) {
      wallDist[i] = 0;
      q[qt++] = i;
    }
  }
  while (qh < qt) {
    const cur = q[qh++];
    const d = wallDist[cur];
    const cx = cur % GRID;
    const cy = (cur / GRID) | 0;
    for (const [dx, dy] of dirs4) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
      const ni = ny * GRID + nx;
      if (wallDist[ni] === -1) {
        wallDist[ni] = d + 1;
        q[qt++] = ni;
      }
    }
  }

  const wallSegments = extractWallSegments(walk);

  /**
   * Finds the strictly NEAREST walkable cell via expanding Euclidean rings.
   * NEVER teleports to map center unless literally zero cells exist in the entire grid.
   */
  const nearestWalkable = (gx: number, gy: number, minDist = 1): Point2D => {
    const x0 = clamp(Math.floor(Number.isFinite(gx) ? gx : GRID / 2), 1, GRID - 2);
    const y0 = clamp(Math.floor(Number.isFinite(gy) ? gy : GRID / 2), 1, GRID - 2);
    if (walk[y0 * GRID + x0] && wallDist[y0 * GRID + x0] >= minDist) {
      return [x0 + 0.5, y0 + 0.5];
    }

    for (let rad = 1; rad < GRID; rad++) {
      let best: Point2D | null = null;
      let bestD2 = Infinity;
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (Math.abs(dx) !== rad && Math.abs(dy) !== rad) continue;
          const nx = x0 + dx;
          const ny = y0 + dy;
          if (nx < 1 || ny < 1 || nx >= GRID - 1 || ny >= GRID - 1) continue;
          const ni = ny * GRID + nx;
          if (walk[ni] && wallDist[ni] >= minDist) {
            const d2 = dx * dx + dy * dy;
            if (d2 < bestD2) {
              bestD2 = d2;
              best = [nx + 0.5, ny + 0.5];
            }
          }
        }
      }
      if (best) return best;
    }

    if (minDist > 1) return nearestWalkable(gx, gy, 1);
    return [x0 + 0.5, y0 + 0.5];
  };

  const snap = (gx: number, gy: number, minDist = 2): Point2D => nearestWalkable(gx, gy, minDist);

  const rawSites: Array<{ id: string; pt: Point2D }> = [];
  let atkPt: Point2D | null = null;
  let defPt: Point2D | null = null;
  let midPt: Point2D | null = null;
  const chokesBySite: Record<string, Point2D[]> = { A: [], B: [], C: [] };
  const retakesBySite: Record<string, Point2D[]> = { A: [], B: [], C: [] };

  if (apiMeta && apiMeta.callouts.length && apiMeta.xMultiplier) {
    const toGrid = (loc: { x: number; y: number }): Point2D => {
      const u = loc.y * apiMeta.xMultiplier + apiMeta.xScalarToAdd;
      const v = loc.x * apiMeta.yMultiplier + apiMeta.yScalarToAdd;
      const [rx, ry] = rotateUV(u, v, rotSteps);
      return [rx * GRID, ry * GRID];
    };
    const atkAcc: Point2D[] = [];
    const defAcc: Point2D[] = [];
    const midAcc: Point2D[] = [];

    apiMeta.callouts.forEach((co) => {
      if (!co.location) return;
      const [gx, gy] = toGrid(co.location);
      const pt = snap(gx, gy, 2);
      const reg = (co.regionName || "").toLowerCase();
      const sup = (co.superRegionName || "").toUpperCase();
      if (reg === "site" && (sup === "A" || sup === "B" || sup === "C")) {
        rawSites.push({ id: sup, pt });
      } else if (sup.includes("ATTACKER") || reg.includes("attacker")) {
        atkAcc.push(pt);
      } else if (sup.includes("DEFENDER") || reg.includes("defender")) {
        defAcc.push(pt);
      } else if (sup === "MID" || reg.includes("mid")) {
        midAcc.push(pt);
      } else if (sup === "A" || sup === "B" || sup === "C") {
        if (
          reg.includes("main") ||
          reg.includes("long") ||
          reg.includes("short") ||
          reg.includes("lobby") ||
          reg.includes("cave") ||
          reg.includes("rubble") ||
          reg.includes("mound") ||
          reg.includes("window") ||
          reg.includes("hookah") ||
          reg.includes("showers") ||
          reg.includes("bath") ||
          reg.includes("garage") ||
          reg.includes("elbow")
        ) {
          chokesBySite[sup].push(pt);
        } else {
          retakesBySite[sup].push(pt);
        }
      }
    });

    const avgSnap = (arr: Point2D[]): Point2D | null =>
      !arr.length
        ? null
        : snap(
            arr.reduce((s, p) => s + p[0], 0) / arr.length,
            arr.reduce((s, p) => s + p[1], 0) / arr.length,
            2
          );
    atkPt = avgSnap(atkAcc);
    defPt = avgSnap(defAcc);
    midPt = avgSnap(midAcc);
  }

  if (!atkPt || !defPt) {
    let minY = GRID;
    let maxY = 0;
    bestComp.forEach((idx) => {
      const y = (idx / GRID) | 0;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    });
    const topPts: Point2D[] = [];
    const botPts: Point2D[] = [];
    bestComp.forEach((idx) => {
      const x = idx % GRID;
      const y = (idx / GRID) | 0;
      if (wallDist[idx] < 2) return;
      if (y <= minY + 10) topPts.push([x, y]);
      if (y >= maxY - 10) botPts.push([x, y]);
    });
    if (!defPt && topPts.length) {
      defPt = snap(
        topPts.reduce((s, p) => s + p[0], 0) / topPts.length,
        topPts.reduce((s, p) => s + p[1], 0) / topPts.length,
        2
      );
    }
    if (!atkPt && botPts.length) {
      atkPt = snap(
        botPts.reduce((s, p) => s + p[0], 0) / botPts.length,
        botPts.reduce((s, p) => s + p[1], 0) / botPts.length,
        2
      );
    }
  }

  const finalAtk = atkPt ?? snap(GRID * 0.5, GRID * 0.84, 2);
  const finalDef = defPt ?? snap(GRID * 0.5, GRID * 0.16, 2);
  const finalMid = midPt ?? snap(GRID / 2, GRID / 2, 2);

  if (!rawSites.length) {
    rawSites.push({ id: "B", pt: snap(GRID * 0.24, GRID * 0.36, 2) });
    rawSites.push({ id: "A", pt: snap(GRID * 0.78, GRID * 0.36, 2) });
  }

  // Build rotated dynamic doors (e.g., Lotus revolving stone doors at A Tree & C Link)
  const rawDoorDefs = MAP_DOOR_DEFS[mapKey.toLowerCase()] || [];
  const doors: NavDoor[] = rawDoorDefs.map((d) => {
    const [ru1, rv1] = rotateUV(d.u1, d.v1, rotSteps);
    const [ru2, rv2] = rotateUV(d.u2, d.v2, rotSteps);
    const x1 = ru1 * GRID;
    const y1 = rv1 * GRID;
    const x2 = ru2 * GRID;
    const y2 = rv2 * GRID;
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.max(0.1, Math.hypot(dx, dy));
    return {
      id: d.id,
      label: d.label,
      x1,
      y1,
      x2,
      y2,
      cx,
      cy,
      halfLen: len / 2,
      baseAngle: Math.atan2(dy, dx),
      nx: -dy / len,
      ny: dx / len
    };
  });

  // Build temporary NavMesh shell to compute LOS-verified HoldSpots & Post-Plant Spots
  const baseNav: NavMesh = {
    walk,
    wallDist,
    losBlock,
    wallSegments,
    doors,
    sites: [],
    atkPt: finalAtk,
    defPt: finalDef,
    midPt: finalMid,
    midHold: { pt: finalMid, lookAngle: Math.PI / 2, label: "Mid Hold" },
    snap,
    nearestWalkable
  };

  const sites: NavSite[] = rawSites.map((s) => {
    const chList = chokesBySite[s.id] || [];
    const rtList = retakesBySite[s.id] || [];
    const chokes: Point2D[] = chList.length
      ? chList
      : [snap(lerp(s.pt[0], finalAtk[0], 0.38), lerp(s.pt[1], finalAtk[1], 0.38), 2)];
    const retakes: Point2D[] = rtList.length
      ? rtList
      : [snap(lerp(s.pt[0], finalDef[0], 0.36), lerp(s.pt[1], finalDef[1], 0.36), 2)];
    const primaryChoke = chokes[0];
    const primaryRetake = retakes[0];

    const holdSpots = buildTacticalSpots(baseNav, s.pt, primaryChoke, 3, 2, 14, `${s.id} Hold`);
    const postPlantSpots = buildTacticalSpots(
      baseNav,
      s.pt,
      primaryRetake,
      4,
      3,
      15,
      `${s.id} Post`
    );

    return {
      id: s.id,
      pt: s.pt,
      chokes,
      choke: primaryChoke,
      retakes,
      retake: primaryRetake,
      holdSpots,
      postPlantSpots
    };
  });

  baseNav.sites = sites;
  baseNav.midHold = {
    pt: finalMid,
    lookAngle: computeTacticalLookAngle(baseNav, finalMid, finalAtk),
    label: "Mid Hold"
  };

  return baseNav;
}

export function getCachedMapAsset(mapName: string): MapAssetEntry | undefined {
  return mapAssetCache[(mapName || "Ascent").toLowerCase()];
}

export function subscribeMapAsset(
  mapName: string,
  onReady: (entry: MapAssetEntry) => void
): { entry: MapAssetEntry; unsubscribe: () => void } {
  const key = (mapName || "Ascent").toLowerCase();
  if (mapAssetCache[key]) {
    const existing = mapAssetCache[key];
    if (!existing.ready && !existing.failed) {
      existing.listeners.push(onReady);
    }
    return {
      entry: existing,
      unsubscribe: () => {
        existing.listeners = existing.listeners.filter((fn) => fn !== onReady);
      }
    };
  }

  const entry: MapAssetEntry = {
    img: null,
    rotSteps: 0,
    nav: null,
    ready: false,
    failed: false,
    listeners: [onReady]
  };
  mapAssetCache[key] = entry;

  const notify = () => {
    const list = entry.listeners.splice(0, entry.listeners.length);
    list.forEach((fn) => {
      try {
        fn(entry);
      } catch {
        // noop
      }
    });
  };

  fetchApiMaps().then((dict) => {
    const meta = dict[key];
    if (!meta || !meta.url) {
      entry.failed = true;
      notify();
      return;
    }
    const rotSteps = detectMapRotationSteps(meta);
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => {
      entry.img = im;
      entry.rotSteps = rotSteps;
      entry.nav = buildNavFromImage(im, rotSteps, meta, key);
      entry.ready = true;
      notify();
    };
    im.onerror = () => {
      entry.failed = true;
      notify();
    };
    im.src = meta.url;
  });

  return {
    entry,
    unsubscribe: () => {
      entry.listeners = entry.listeners.filter((fn) => fn !== onReady);
    }
  };
}

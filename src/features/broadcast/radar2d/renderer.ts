import { DOOR_LOS_OPEN_THRESHOLD, getCachedMapAsset, raycastDistance } from "./navmesh.ts";
import { FOV_RAD, GRID } from "./types.ts";
import type {
  ActorSnapshot,
  AgentState,
  DoorSnapshot,
  NavMesh,
  Point2D,
  RadarThemeColors,
  RadarUtility,
  RoundPlan,
  SimFrame
} from "./types.ts";

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function parseHexRgb(color: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{6})$/i.exec((color || "").trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function colorDist(c1: string, c2: string): number {
  const a = parseHexRgb(c1);
  const b = parseHexRgb(c2);
  if (!a || !b) return 200;
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function getRadarThemeColors(): RadarThemeColors {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string) => cs.getPropertyValue(name).trim();
  const isLight = document.documentElement.getAttribute("data-theme") === "light";
  const colA = v("--a") || "#E5484D";
  let colB = v("--b") || "#38BDF8";
  if (colorDist(colA, colB) < 95) colB = isLight ? "#0284C7" : "#38BDF8";

  return {
    isLight,
    bg: v("--bg") || (isLight ? "#F4F5F7" : "#0B0D11"),
    fg: v("--fg") || "#ECEFF4",
    mut: v("--mut") || "#8A94A6",
    // Explicit tactical colors requested: Attackers = Orange, Defenders = Blue
    atk: isLight ? "#EA580C" : "#F97316",
    def: isLight ? "#0284C7" : "#38BDF8",
    a: colA,
    b: colB,
    gold: v("--gold") || "#EAB308",
    ok: v("--ok") || "#10B981",
    red: v("--vct-red") || "#EF4444",
    cyan: v("--vct-cyan") || "#38BDF8",
    purple: "#A855F7"
  };
}

/**
 * Samples and smoothly interpolates the 20 Hz recorded simulation frames at any arbitrary
 * playback timestamp `time` for silky 60fps animation and responsive timeline scrubbing.
 */
export function sampleFrameAtTime(plan: RoundPlan, time: number): SimFrame | null {
  const frames = plan.frames;
  if (!frames.length) return null;

  const clampedT = clamp(time, 0, frames[frames.length - 1].t);
  if (frames.length === 1 || clampedT <= frames[0].t) return frames[0];
  if (clampedT >= frames[frames.length - 1].t) return frames[frames.length - 1];

  // Binary search for frame index `lo` where frames[lo].t <= clampedT < frames[lo + 1].t
  let lo = 0;
  let hi = frames.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t <= clampedT) lo = mid;
    else hi = mid;
  }

  const f0 = frames[lo];
  const f1 = frames[lo + 1];
  const span = Math.max(1e-4, f1.t - f0.t);
  const alpha = clamp((clampedT - f0.t) / span, 0, 1);

  const actors: Record<string, ActorSnapshot> = {};
  for (const id of Object.keys(f0.actors)) {
    const a0 = f0.actors[id];
    const a1 = f1.actors[id];
    if (!a1 || a0.state === "DEAD" || a1.state === "DEAD") {
      actors[id] = a0;
    } else {
      actors[id] = {
        ...a0,
        x: lerp(a0.x, a1.x, alpha),
        y: lerp(a0.y, a1.y, alpha),
        aimAngle: lerpAngle(a0.aimAngle, a1.aimAngle, alpha),
        plantProgress: lerp(a0.plantProgress, a1.plantProgress, alpha),
        defuseProgress: lerp(a0.defuseProgress, a1.defuseProgress, alpha)
      };
    }
  }

  const spikePos: Point2D =
    f0.spikePlanted === f1.spikePlanted
      ? [lerp(f0.spikePos[0], f1.spikePos[0], alpha), lerp(f0.spikePos[1], f1.spikePos[1], alpha)]
      : f0.spikePos;

  const doors: DoorSnapshot[] | undefined = f0.doors
    ? f0.doors.map((d0, idx) => {
        const d1 = f1.doors?.[idx];
        if (!d1 || d1.id !== d0.id) return d0;
        return {
          ...d0,
          openProgress: lerp(d0.openProgress, d1.openProgress, alpha)
        };
      })
    : undefined;

  return {
    ...f0,
    t: clampedT,
    actors,
    doors,
    spikePos
  };
}

const STATE_SHORT: Record<AgentState, string> = {
  IDLE: "IDLE",
  MOVING_TO_OBJECTIVE: "MOVE",
  HOLDING_ANGLE: "HOLD",
  ENGAGING: "FIRE",
  RELOADING: "RELOAD",
  RETREATING: "RETREAT",
  PLANTING: "PLANT",
  DEFUSING: "DEFUSE",
  DEAD: "DEAD"
};

function stateBadgeColor(state: AgentState, C: RadarThemeColors): string {
  switch (state) {
    case "ENGAGING":
      return C.red;
    case "PLANTING":
    case "DEFUSING":
      return C.gold;
    case "RELOADING":
      return C.purple;
    case "RETREATING":
      return "#FB7185";
    case "HOLDING_ANGLE":
      return C.ok;
    case "MOVING_TO_OBJECTIVE":
      return C.cyan;
    default:
      return C.mut;
  }
}

function drawVisionCone(
  ctx: CanvasRenderingContext2D,
  nav: NavMesh,
  actor: ActorSnapshot,
  maxDist: number,
  color: string,
  activeSmokes: RadarUtility[],
  blockingDoors: DoorSnapshot[],
  sx: (gx: number) => number,
  sy: (gy: number) => number,
  debug: boolean
): void {
  const rays = debug ? 36 : 24;
  const halfFov = FOV_RAD / 2;
  const startA = actor.aimAngle - halfFov;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(sx(actor.x), sy(actor.y));
  for (let i = 0; i <= rays; i++) {
    const ang = startA + (FOV_RAD * i) / rays;
    const hitD = raycastDistance(nav, actor.x, actor.y, ang, maxDist, activeSmokes, blockingDoors);
    const ex = actor.x + Math.cos(ang) * hitD;
    const ey = actor.y + Math.sin(ang) * hitD;
    ctx.lineTo(sx(ex), sy(ey));
  }
  ctx.closePath();

  ctx.fillStyle = color;
  ctx.globalAlpha = debug ? 0.19 : 0.12;
  ctx.fill();

  if (debug) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
  ctx.restore();
}

export interface DrawRadarOptions {
  debug?: boolean;
}

export function drawRadarFrame(
  canvas: HTMLCanvasElement,
  plan: RoundPlan,
  time: number,
  options?: DrawRadarOptions
): RadarThemeColors {
  const ctx = canvas.getContext("2d");
  const C = getRadarThemeColors();
  if (!ctx) return C;

  const debug = Boolean(options?.debug);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const cssW = Math.max(280, Math.round(rect.width || 440));
  const cssH = cssW;
  if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.height = `${cssH}px`;
  }

  ctx.save();
  ctx.scale(dpr, dpr);

  const W = cssW;
  const H = cssH;
  const pad = W * 0.04;
  const size = W * 0.92;
  const sx = (gx: number) => pad + (gx / GRID) * size;
  const sy = (gy: number) => pad + (gy / GRID) * size;

  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);

  const mapAsset = getCachedMapAsset(plan.mapName);
  if (!mapAsset || !mapAsset.ready || !mapAsset.img) {
    ctx.fillStyle = C.mut;
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText(
      mapAsset && mapAsset.failed
        ? `MINIMAPA ${plan.mapName.toUpperCase()} NO DISPONIBLE`
        : `CARGANDO MINIMAPA ${plan.mapName.toUpperCase()}...`,
      W / 2,
      H / 2
    );
    ctx.restore();
    return C;
  }

  // 0. Rotated Official Minimap
  ctx.save();
  ctx.translate(W / 2, H / 2);
  if (mapAsset.rotSteps) ctx.rotate(mapAsset.rotSteps * (Math.PI / 2));
  ctx.filter = C.isLight
    ? "invert(0.88) hue-rotate(180deg) contrast(1.05) opacity(0.88)"
    : "brightness(0.86) contrast(1.14) saturate(0.82)";
  ctx.drawImage(mapAsset.img, -size / 2, -size / 2, size, size);
  ctx.restore();

  const nav = plan.nav;
  const frame = sampleFrameAtTime(plan, time);
  if (!nav || !frame) {
    ctx.restore();
    return C;
  }

  const activeSmokes = plan.utilities.filter(
    (u) => u.type === "smoke" && time >= u.start && time <= u.end
  );
  const losBlockingDoors = (frame.doors || []).filter(
    (d) => d.openProgress < DOOR_LOS_OPEN_THRESHOLD
  );

  // 1. Site Markers (A / B / C) + Debug Hold Spots
  nav.sites.forEach((s) => {
    const px = sx(s.pt[0]);
    const py = sy(s.pt[1]);
    const isTarget = s.id === plan.targetSite.id;

    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, isTarget ? 11 : 9, 0, Math.PI * 2);
    ctx.fillStyle = isTarget ? "rgba(249,115,22,0.14)" : "rgba(15,23,42,0.45)";
    ctx.fill();
    ctx.strokeStyle = isTarget ? C.atk : "rgba(255,255,255,0.22)";
    ctx.lineWidth = isTarget ? 1.2 : 0.8;
    ctx.stroke();

    ctx.fillStyle = isTarget ? C.atk : C.fg;
    ctx.globalAlpha = isTarget ? 0.95 : 0.72;
    ctx.font = '700 12px "Barlow Condensed", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(s.id, px, py + 0.5);
    ctx.restore();

    if (debug) {
      s.holdSpots.forEach((spot) => {
        ctx.save();
        ctx.fillStyle = C.def;
        ctx.globalAlpha = 0.45;
        ctx.beginPath();
        ctx.arc(sx(spot.pt[0]), sy(spot.pt[1]), 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    }
  });

  // 1.5 Dynamic Rotating Doors (e.g., Lotus C Link & A Tree revolving stone doors)
  if (frame.doors && frame.doors.length > 0) {
    frame.doors.forEach((d) => {
      const x1 = sx(d.x1);
      const y1 = sy(d.y1);
      const x2 = sx(d.x2);
      const y2 = sy(d.y2);
      const cx = sx(d.cx);
      const cy = sy(d.cy);
      const halfLenPx = Math.hypot(x2 - x1, y2 - y1) / 2;
      const baseAng = Math.atan2(y2 - y1, x2 - x1);
      const isBlocking = d.openProgress < DOOR_LOS_OPEN_THRESHOLD;
      const isMoving = d.state === "OPENING" || d.state === "CLOSING";
      const curAng = baseAng + d.openProgress * (Math.PI / 2);

      ctx.save();

      // Subtle circular revolving track footprint
      ctx.beginPath();
      ctx.arc(cx, cy, halfLenPx, 0, Math.PI * 2);
      ctx.strokeStyle = isBlocking ? "rgba(245,158,11,0.22)" : "rgba(16,185,129,0.25)";
      ctx.lineWidth = 0.85;
      ctx.setLineDash([2, 2]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Animated activation pulse while rotating
      if (isMoving) {
        const pulse = (time * 2.4) % 1;
        ctx.beginPath();
        ctx.arc(cx, cy, halfLenPx * (0.65 + pulse * 0.65), 0, Math.PI * 2);
        ctx.strokeStyle = C.gold;
        ctx.globalAlpha = (1 - pulse) * 0.65;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Rotating stone door slab
      const dx = Math.cos(curAng) * halfLenPx;
      const dy = Math.sin(curAng) * halfLenPx;

      // Outer glow / frame contrast
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(9,11,14,0.85)";
      ctx.lineWidth = isBlocking ? 5.2 : 3.6;
      ctx.beginPath();
      ctx.moveTo(cx - dx, cy - dy);
      ctx.lineTo(cx + dx, cy + dy);
      ctx.stroke();

      // Core door bar (Amber when sealed/blocking LOS, Emerald when rotated open)
      ctx.strokeStyle = isBlocking ? "#F59E0B" : C.ok;
      ctx.lineWidth = isBlocking ? 2.8 : 1.9;
      ctx.globalAlpha = isBlocking ? 0.95 : 0.78;
      ctx.beginPath();
      ctx.moveTo(cx - dx, cy - dy);
      ctx.lineTo(cx + dx, cy + dy);
      ctx.stroke();

      // Center pivot hub
      ctx.globalAlpha = 1;
      ctx.fillStyle = isBlocking ? "#F59E0B" : C.ok;
      ctx.beginPath();
      ctx.arc(cx, cy, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#090B0E";
      ctx.lineWidth = 0.8;
      ctx.stroke();

      if (debug) {
        ctx.fillStyle = isBlocking ? C.gold : C.ok;
        ctx.font = '700 7.5px "JetBrains Mono", monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.fillText(isBlocking ? "CLOSED" : "OPEN", cx, cy - halfLenPx - 2);
      }

      ctx.restore();
    });
  }

  // 2. Active Utilities (Smokes, Flashes, Recon)
  plan.utilities.forEach((u) => {
    if (time < u.start || time > u.end) return;
    const ux = sx(u.x);
    const uy = sy(u.y);
    const ur = (u.r / GRID) * size;
    const prog = clamp((time - u.start) / Math.max(0.1, u.end - u.start), 0, 1);
    const uCol = u.isAtk ? C.atk : C.def;

    ctx.save();
    if (u.type === "smoke") {
      ctx.fillStyle = u.isAtk ? "rgba(249,115,22,0.20)" : "rgba(56,189,248,0.20)";
      ctx.strokeStyle = uCol;
      ctx.globalAlpha = prog > 0.85 ? (1 - prog) / 0.15 : 0.82;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(ux, uy, ur, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (u.type === "flash") {
      ctx.strokeStyle = C.gold;
      ctx.fillStyle = "rgba(234,179,8,0.26)";
      ctx.globalAlpha = 1 - prog;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ux, uy, ur * (0.35 + prog * 0.85), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (u.type === "recon") {
      ctx.strokeStyle = C.cyan;
      ctx.globalAlpha = 1 - prog;
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(ux, uy, ur * prog, 0, Math.PI * 2);
      ctx.stroke();
    } else if (u.type === "revive") {
      const revCol = u.agent === "Clove" ? C.purple : C.ok;
      ctx.fillStyle = revCol;
      ctx.globalAlpha = (1 - prog) * 0.28;
      ctx.beginPath();
      ctx.arc(ux, uy, ur * (0.45 + prog * 0.7), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = revCol;
      ctx.globalAlpha = 1 - prog;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(ux, uy, ur * (0.4 + prog * 0.9), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  });

  // 3. Spike Rendering (Dropped / Planted / Defused / Exploded)
  const spx = sx(frame.spikePos[0]);
  const spy = sy(frame.spikePos[1]);
  const anyoneCarrying = Object.values(frame.actors).some(
    (a) => a.state !== "DEAD" && a.hasSpike
  );

  if (frame.spikePlanted) {
    const pulse = ((time - (plan.plantTime ?? 0)) * 1.6) % 1;
    if (!frame.spikeDefused && !frame.spikeExploded) {
      ctx.save();
      ctx.strokeStyle = C.red;
      ctx.globalAlpha = 1 - pulse;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(spx, spy, 5 + pulse * 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (frame.spikeExploded) {
      ctx.save();
      ctx.fillStyle = "rgba(239,68,68,0.28)";
      ctx.strokeStyle = C.red;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(spx, spy, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(spx, spy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = frame.spikeDefused ? C.ok : C.red;
    ctx.fillRect(-4.5, -4.5, 9, 9);
    ctx.strokeStyle = C.bg;
    ctx.lineWidth = 1.1;
    ctx.strokeRect(-4.5, -4.5, 9, 9);
    ctx.restore();
  } else if (!anyoneCarrying) {
    // Dropped Spike on ground
    ctx.save();
    ctx.translate(spx, spy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = C.gold;
    ctx.fillRect(-3.5, -3.5, 7, 7);
    ctx.strokeStyle = C.bg;
    ctx.lineWidth = 1;
    ctx.strokeRect(-3.5, -3.5, 7, 7);
    ctx.restore();
  }

  // 4. Debug A* Navigation Paths (drawn underneath players)
  if (debug) {
    Object.values(frame.actors).forEach((snap) => {
      if (snap.state === "DEAD" || !snap.path || snap.path.length === 0) return;
      const meta = plan.actors[snap.id];
      if (!meta) return;
      const col = meta.isAtk ? C.atk : C.def;

      ctx.save();
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.52;
      ctx.lineWidth = 1.1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(sx(snap.x), sy(snap.y));
      for (const wp of snap.path) {
        ctx.lineTo(sx(wp[0]), sy(wp[1]));
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Waypoint dots
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.7;
      for (const wp of snap.path) {
        ctx.beginPath();
        ctx.arc(sx(wp[0]), sy(wp[1]), 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
  }

  // 5. Debug Live Line-of-Sight Connections
  if (debug && frame.losPairs.length > 0) {
    frame.losPairs.forEach((pair) => {
      const a = frame.actors[pair.a];
      const b = frame.actors[pair.b];
      if (!a || !b || a.state === "DEAD" || b.state === "DEAD") return;
      ctx.save();
      ctx.strokeStyle = pair.mutual ? "#22C55E" : C.gold;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = pair.mutual ? 1.5 : 1.1;
      ctx.setLineDash(pair.mutual ? [] : [4, 3]);
      ctx.beginPath();
      ctx.moveTo(sx(a.x), sy(a.y));
      ctx.lineTo(sx(b.x), sy(b.y));
      ctx.stroke();
      ctx.restore();
    });
  }

  // 6. Bullet Tracers (from live gunfights)
  plan.traces.forEach((tr) => {
    const dt = time - tr.t;
    if (dt < 0 || dt > 0.22) return;
    const alpha = 1 - dt / 0.22;
    const shooter = plan.actors[tr.fromId];
    const col = tr.headshot ? C.gold : shooter?.isAtk ? C.atk : C.def;

    ctx.save();
    ctx.globalAlpha = alpha * (tr.hit ? 0.95 : 0.45);
    ctx.strokeStyle = col;
    ctx.lineWidth = tr.killed ? 2.2 : tr.hit ? 1.5 : 0.9;
    ctx.beginPath();
    ctx.moveTo(sx(tr.fromPos[0]), sy(tr.fromPos[1]));
    ctx.lineTo(sx(tr.toPos[0]), sy(tr.toPos[1]));
    ctx.stroke();
    ctx.restore();
  });

  // 7. Kill Impact Rings
  plan.events.forEach((ev) => {
    const dt = time - ev.t;
    if (dt < 0 || dt > 0.5) return;
    const alpha = 1 - dt / 0.5;
    const killer = plan.actors[ev.k];
    const col = ev.headshot || ev.fb ? C.gold : killer?.isAtk ? C.atk : C.def;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(sx(ev.vPos[0]), sy(ev.vPos[1]), 4 + dt * 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });

  // 8. Dead Player Markers (X)
  Object.values(frame.actors).forEach((snap) => {
    if (snap.state !== "DEAD") return;
    const meta = plan.actors[snap.id];
    if (!meta) return;
    const x = sx(snap.x);
    const y = sy(snap.y);
    const col = meta.isAtk ? C.atk : C.def;

    ctx.save();
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x - 3.6, y - 3.6);
    ctx.lineTo(x + 3.6, y + 3.6);
    ctx.moveTo(x + 3.6, y - 3.6);
    ctx.lineTo(x - 3.6, y + 3.6);
    ctx.stroke();
    ctx.restore();
  });

  // 9. Alive Players: 103° Wall-Clipped Vision Cones (first pass so cones stay below circles)
  const aliveActors = Object.values(frame.actors).filter((s) => s.state !== "DEAD");
  aliveActors.forEach((snap) => {
    const meta = plan.actors[snap.id];
    if (!meta) return;
    const col = meta.isAtk ? C.atk : C.def;
    const coneRange = debug ? (meta.isOpBoost ? 28 : 22) : 13;
    drawVisionCone(ctx, nav, snap, coneRange, col, activeSmokes, losBlockingDoors, sx, sy, debug);
  });

  // 10. Alive Players: Circles, Initials, Aim Tick, HP Bar, Spike/Plant/Defuse, Debug FSM Tag
  const radius = Math.max(7.2, Math.min(9.5, W * 0.02));
  aliveActors.forEach((snap) => {
    const meta = plan.actors[snap.id];
    if (!meta) return;
    const px = sx(snap.x);
    const py = sy(snap.y);
    const col = meta.isAtk ? C.atk : C.def;

    ctx.save();

    // Engaging highlight ring
    if (snap.state === "ENGAGING") {
      ctx.strokeStyle = C.gold;
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(px, py, radius + 3.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Plant / Defuse circular progress arc
    if (snap.state === "PLANTING" || snap.state === "DEFUSING") {
      const prog = snap.state === "PLANTING" ? snap.plantProgress : snap.defuseProgress;
      ctx.strokeStyle = snap.state === "PLANTING" ? C.red : C.ok;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(px, py, radius + 3.6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(prog, 0, 1));
      ctx.stroke();
    }

    // Aim direction indicator notch
    const tipX = px + Math.cos(snap.aimAngle) * (radius + 3.5);
    const tipY = py + Math.sin(snap.aimAngle) * (radius + 3.5);
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(px + Math.cos(snap.aimAngle) * (radius - 1), py + Math.sin(snap.aimAngle) * (radius - 1));
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    // Main player circle (Orange = ATK, Blue = DEF)
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = snap.hasSpike ? C.gold : C.bg;
    ctx.lineWidth = snap.hasSpike ? 2.0 : 1.4;
    ctx.stroke();

    // Player initials
    ctx.fillStyle = "#090B0E";
    ctx.font = `800 ${Math.round(radius * 0.92)}px "JetBrains Mono", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(meta.short, px, py + 0.5);

    // Compact HP Bar below player
    const barW = radius * 2.1;
    const barH = 2.4;
    const bx = px - barW / 2;
    const by = py + radius + 3;
    const hpFrac = clamp(snap.hp / Math.max(1, snap.maxHp), 0, 1);

    ctx.fillStyle = "rgba(0,0,0,0.65)";
    ctx.fillRect(bx, by, barW, barH);
    ctx.fillStyle = hpFrac > 0.5 ? C.ok : hpFrac > 0.25 ? C.gold : C.red;
    ctx.fillRect(bx, by, barW * hpFrac, barH);

    // Debug FSM State + HP/Ammo Label above player
    if (debug) {
      const label = `${STATE_SHORT[snap.state]} ${Math.ceil(snap.hp)}`;
      ctx.font = '700 8.5px "JetBrains Mono", monospace';
      const tw = ctx.measureText(label).width;
      const pillW = tw + 6;
      const pillH = 11.5;
      const lx = px - pillW / 2;
      const ly = py - radius - pillH - 4;

      ctx.fillStyle = "rgba(11,13,17,0.88)";
      ctx.fillRect(lx, ly, pillW, pillH);
      ctx.strokeStyle = stateBadgeColor(snap.state, C);
      ctx.lineWidth = 0.9;
      ctx.strokeRect(lx, ly, pillW, pillH);

      ctx.fillStyle = stateBadgeColor(snap.state, C);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, px, ly + pillH / 2 + 0.3);
    }

    ctx.restore();
  });

  ctx.restore();
  return C;
}

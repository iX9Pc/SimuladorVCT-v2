import { Bug, ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { MatchResult, RoundResult } from "../../core/index.ts";
import { useUiStore } from "../../stores/useUiStore.ts";
import {
  drawRadarFrame,
  getCachedMapAsset,
  sampleFrameAtTime,
  simulateTacticalRound,
  subscribeMapAsset
} from "./radar2dEngine.ts";
import type { DebugLogKind, MapAssetEntry, RoundPhase } from "./radar2dEngine.ts";

interface Radar2DCanvasProps {
  match: MatchResult;
  shownRounds: number;
  selectedRound: number;
  onSelectRound: (roundNum: number) => void;
}

const PHASE_META: Record<RoundPhase, { label: string; cls: string }> = {
  BUY_SPAWN: { label: "BUY / SPAWN", cls: "border-line text-ink-muted bg-elevated" },
  EXECUTE: { label: "EXECUTE", cls: "border-orange-500/40 text-orange-400 bg-orange-500/10" },
  PLANT: { label: "PLANTANDO", cls: "border-amber-500/40 text-amber-400 bg-amber-500/10" },
  POST_PLANT: { label: "POST-PLANT", cls: "border-red-500/40 text-red-400 bg-red-500/10" },
  RETAKE: { label: "RETAKE", cls: "border-sky-500/40 text-sky-400 bg-sky-500/10" },
  ROUND_END: { label: "FINAL", cls: "border-emerald-500/40 text-emerald-400 bg-emerald-500/10" }
};

const DEBUG_TAG_CLS: Record<DebugLogKind, string> = {
  DETECT: "text-amber-400",
  SHOT: "text-orange-400",
  KILL: "text-red-400",
  REVIVE: "text-emerald-300",
  STUCK: "text-purple-400",
  GUARD: "text-rose-500",
  ROTATE: "text-sky-400",
  PHASE: "text-emerald-400",
  DOOR: "text-amber-300"
};

export function Radar2DCanvas({
  match,
  shownRounds,
  selectedRound,
  onSelectRound
}: Radar2DCanvasProps) {
  const theme = useUiStore((s) => s.theme);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [asset, setAsset] = useState<MapAssetEntry | undefined>(() =>
    getCachedMapAsset(match.mapName)
  );
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1);
  const [time, setTime] = useState(0);
  const [debugMode, setDebugMode] = useState(false);
  const [simSeed, setSimSeed] = useState(0);

  const clampedRoundNum = Math.max(1, Math.min(selectedRound, Math.max(1, shownRounds)));
  const round: RoundResult | undefined = match.rounds[clampedRoundNum - 1];

  useEffect(() => {
    const cached = getCachedMapAsset(match.mapName);
    setAsset(cached);
    const sub = subscribeMapAsset(match.mapName, (readyEntry) => {
      setAsset({ ...readyEntry });
    });
    return () => sub.unsubscribe();
  }, [match.mapName]);

  const plan = useMemo(() => {
    if (!round) return null;
    return simulateTacticalRound(match, round, asset?.nav || null, simSeed);
  }, [match, round, asset, simSeed]);

  useEffect(() => {
    setTime(0);
    setPlaying(true);
  }, [match.mapName, clampedRoundNum, match, simSeed]);

  useEffect(() => {
    if (!plan || !playing) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000) * speed;
      lastTs = now;
      setTime((prev) => {
        const next = prev + dt;
        if (next >= plan.duration) {
          setPlaying(false);
          return plan.duration;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [plan, playing, speed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !plan) return;
    drawRadarFrame(canvas, plan, time, { debug: debugMode });
  }, [plan, time, theme, asset, debugMode]);

  if (!round || !plan) {
    return (
      <div className="rounded-xl border border-line bg-surface p-5 text-center font-mono text-xs text-ink-muted">
        Sin rondas reveladas aún. Pulsa +1 Ronda o Auto-Play.
      </div>
    );
  }

  const currentFrame = sampleFrameAtTime(plan, time);
  const currentPhase: RoundPhase = currentFrame?.phase ?? "BUY_SPAWN";
  const phaseInfo = PHASE_META[currentPhase];
  const atkTeam = match.teams[plan.atkTi];
  const defTeam = match.teams[plan.defTi];
  const winnerTeam = match.teams[plan.simWinnerTi];
  const recentFeed = [
    ...plan.events
      .filter((e) => e.t <= time)
      .map((ev) => ({ kind: "kill" as const, t: ev.t, ev })),
    ...(plan.revives || [])
      .filter((rv) => rv.t <= time)
      .map((rv) => ({ kind: "revive" as const, t: rv.t, rv }))
  ]
    .sort((a, b) => a.t - b.t)
    .slice(-4)
    .reverse();
  const visibleDebugLogs = debugMode
    ? plan.debugLogs.filter((l) => l.t <= time).slice(-14).reverse()
    : [];

  const cycleSpeed = () => {
    setSpeed((s) => (s === 0.5 ? 1 : s === 1 ? 2 : 0.5));
  };

  return (
    <div className="rounded-xl border border-line bg-surface overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-line px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
            <span>Visor 2D · {match.mapName}</span>
            <span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${phaseInfo.cls}`}>
              {phaseInfo.label}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] truncate">
            <span className="font-bold text-ink">R{round.n}</span>
            <span className="text-ink-muted">·</span>
            <span className="font-semibold text-orange-400 truncate" title={`Atacante: ${atkTeam.name}`}>
              ATK {atkTeam.name.slice(0, 10)} ({currentFrame?.atkAlive ?? 5})
            </span>
            <span className="text-ink-muted">vs</span>
            <span className="font-semibold text-sky-400 truncate" title={`Defensor: ${defTeam.name}`}>
              DEF {defTeam.name.slice(0, 10)} ({currentFrame?.defAlive ?? 5})
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setDebugMode((d) => !d)}
            title="Activar/Desactivar modo Debug (rutas A*, cono 103°, LOS, estados FSM y log)"
            className={`flex items-center gap-1 rounded border px-2 py-1 font-mono text-[10px] font-semibold transition-colors cursor-pointer ${
              debugMode
                ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-400"
                : "border-line bg-elevated text-ink-secondary hover:text-ink"
            }`}
          >
            <Bug className="h-3 w-3" />
            <span>DBG</span>
          </button>

          <button
            type="button"
            onClick={() => setSimSeed((s) => s + 1)}
            title="Re-simular esta ronda con nueva semilla táctica"
            className="rounded border border-line bg-elevated p-1 text-ink-secondary hover:text-ink transition-colors cursor-pointer"
            aria-label="Re-simular ronda"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={clampedRoundNum <= 1}
            onClick={() => onSelectRound(clampedRoundNum - 1)}
            className="rounded border border-line bg-elevated p-1 text-ink-secondary hover:text-ink disabled:opacity-35 transition-colors cursor-pointer"
            aria-label="Ronda anterior"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="px-1 font-mono text-[11px] text-ink-secondary">
            {clampedRoundNum}/{shownRounds}
          </span>
          <button
            type="button"
            disabled={clampedRoundNum >= shownRounds}
            onClick={() => onSelectRound(clampedRoundNum + 1)}
            className="rounded border border-line bg-elevated p-1 text-ink-secondary hover:text-ink disabled:opacity-35 transition-colors cursor-pointer"
            aria-label="Siguiente ronda"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Tactical Meta Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-line/60 bg-elevated/40 px-3.5 py-1.5 font-mono text-[10px] text-ink-muted">
        <span className="truncate">
          {plan.strategy} → Site <strong className="text-orange-400">{plan.targetSite.id}</strong>
        </span>
        <span className="shrink-0">
          <span className="text-orange-400">{plan.atkEcon}</span>
          {" vs "}
          <span className="text-sky-400">{plan.defEcon}</span>
        </span>
      </div>

      {/* Canvas Container */}
      <div className="relative bg-canvas p-2.5">
        <canvas ref={canvasRef} className="w-full block rounded-lg" />
      </div>

      {/* Scrubber & Playback Controls */}
      <div className="border-t border-line px-3.5 py-2.5 space-y-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (time >= plan.duration - 0.05) setTime(0);
              setPlaying((p) => !p);
            }}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-elevated border border-line-strong text-ink hover:bg-canvas transition-colors cursor-pointer"
            aria-label={playing ? "Pausar replay" : "Reproducir replay"}
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
          </button>

          <input
            type="range"
            min={0}
            max={plan.duration}
            step={0.05}
            value={Math.min(time, plan.duration)}
            onChange={(e) => {
              setPlaying(false);
              setTime(parseFloat(e.target.value));
            }}
            className="flex-1 accent-[var(--accent-vct)] cursor-pointer"
            aria-label="Línea de tiempo de ronda"
          />

          <span className="font-mono text-[10px] text-ink-muted w-16 text-right shrink-0">
            {time.toFixed(1)}s/{plan.duration.toFixed(0)}s
          </span>

          <button
            type="button"
            onClick={cycleSpeed}
            className="rounded border border-line bg-elevated px-2 py-0.5 font-mono text-[10px] font-semibold text-ink-secondary hover:text-ink transition-colors cursor-pointer shrink-0"
          >
            {speed}X
          </button>
        </div>

        {/* Authoritative Round Result Banner once round ends */}
        {currentPhase === "ROUND_END" && (
          <div className="flex items-center justify-between gap-2 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 font-mono text-[10.5px]">
            <span className="font-bold text-emerald-300 truncate">
              R{round.n} · GANADOR: {winnerTeam.name} ({round.score[0]}-{round.score[1]})
            </span>
            <span className="text-[9.5px] text-ink-secondary shrink-0">{plan.winReason}</span>
          </div>
        )}

        {/* Live Killfeed & Ult Revives synced 1-to-1 with Log de Rondas */}
        <div className="space-y-1 min-h-[56px]">
          {recentFeed.length > 0 ? (
            recentFeed.map((item, idx) => {
              if (item.kind === "revive") {
                const rv = item.rv;
                const caster = plan.actors[rv.casterId];
                const target = plan.actors[rv.targetId];
                if (!target) return null;
                const isClove = rv.type === "CLOVE_ULT";
                return (
                  <div
                    key={`rv-${rv.targetId}-${idx}`}
                    className={`flex items-center justify-between gap-2 rounded border px-2 py-1 font-mono text-[10.5px] ${
                      isClove
                        ? "border-purple-500/40 bg-purple-500/10 text-purple-300"
                        : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                    }`}
                  >
                    <div className="truncate flex items-center gap-1">
                      <span className="font-bold">
                        {isClove ? "ULT CLOVE" : "ULT SAGE"}
                      </span>
                      <span className="text-ink-muted">·</span>
                      <span className="truncate">
                        {isClove
                          ? `${target.name} se autorevive (${rv.succeeded ? "kill/asist. lograda" : "expira sin kill/asist."})`
                          : `${caster?.name || "Sage"} revive a ${target.name}`}
                      </span>
                    </div>
                    <span className="text-[9.5px] text-ink-muted shrink-0">{rv.t.toFixed(1)}s</span>
                  </div>
                );
              }

              const ev = item.ev;
              const killer = plan.actors[ev.k];
              const victim = plan.actors[ev.v];
              const assist = ev.as ? plan.actors[ev.as] : null;
              if (!killer || !victim) return null;
              return (
                <div
                  key={`${ev.k}-${ev.v}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded bg-canvas px-2 py-1 font-mono text-[10.5px]"
                >
                  <div className="truncate flex items-center gap-1">
                    <span className={`font-semibold ${killer.isAtk ? "text-orange-400" : "text-sky-400"}`}>
                      {killer.name}
                    </span>
                    {assist && (
                      <span className="text-[9px] text-ink-muted">(+{assist.name})</span>
                    )}
                    <span className="text-[9px] text-ink-muted">[{ev.weapon}]</span>
                    <span className="text-ink-muted">→</span>
                    <span className={`opacity-85 ${victim.isAtk ? "text-orange-400" : "text-sky-400"}`}>
                      {victim.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 text-[9.5px] text-ink-muted">
                    {ev.headshot && <span className="text-amber-400 font-bold">HS</span>}
                    {ev.fb && <span className="text-warn font-semibold">FB</span>}
                    {ev.tr && <span className="text-cyan-tac font-semibold">TR</span>}
                    <span>{ev.dist.toFixed(0)}u</span>
                    <span>{ev.t.toFixed(1)}s</span>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="font-mono text-[10.5px] text-ink-muted py-2 text-center">
              R{round.n} · {plan.winReason} · {winnerTeam.name} ({round.score[0]}-{round.score[1]})
            </div>
          )}
        </div>

        {/* Debug Event Log Panel */}
        {debugMode && (
          <div className="rounded-lg border border-emerald-500/30 bg-canvas/90 p-2 space-y-1">
            <div className="flex items-center justify-between font-mono text-[9.5px] uppercase tracking-wider text-emerald-400 border-b border-line/60 pb-1">
              <span>Debug Telemetry Log (20 Hz · 103° FOV · A*)</span>
              <span className="text-ink-muted">{visibleDebugLogs.length} eventos</span>
            </div>
            <div className="max-h-36 overflow-y-auto space-y-0.5 font-mono text-[10px]">
              {visibleDebugLogs.length > 0 ? (
                visibleDebugLogs.map((entry, idx) => (
                  <div key={`${entry.t}-${entry.kind}-${idx}`} className="flex items-start gap-1.5 leading-tight">
                    <span className="text-ink-muted shrink-0 w-9">{entry.t.toFixed(1)}s</span>
                    <span className={`font-bold shrink-0 w-12 ${DEBUG_TAG_CLS[entry.kind]}`}>
                      [{entry.kind}]
                    </span>
                    <span className="text-ink-secondary break-words">{entry.message}</span>
                  </div>
                ))
              ) : (
                <div className="text-ink-muted py-1">Esperando eventos de simulación...</div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

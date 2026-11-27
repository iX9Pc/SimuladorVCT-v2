import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { MatchResult, RoundResult } from "../../core/index.ts";
import { useUiStore } from "../../stores/useUiStore.ts";
import {
  buildRoundChoreography,
  drawRadarFrame,
  getCachedMapAsset,
  subscribeMapAsset
} from "./radar2dEngine.ts";
import type { MapAssetEntry } from "./radar2dEngine.ts";

interface Radar2DCanvasProps {
  match: MatchResult;
  shownRounds: number;
  selectedRound: number;
  onSelectRound: (roundNum: number) => void;
}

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
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [time, setTime] = useState(0);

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
    return buildRoundChoreography(match, round, asset?.nav || null);
  }, [match, round, asset]);

  useEffect(() => {
    setTime(0);
    setPlaying(true);
  }, [match.mapName, clampedRoundNum, match]);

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
    drawRadarFrame(canvas, plan, time);
  }, [plan, time, theme, asset]);

  if (!round || !plan) {
    return (
      <div className="rounded-xl border border-line bg-surface p-5 text-center font-mono text-xs text-ink-muted">
        Sin rondas reveladas aún. Pulsa +1 Ronda o Auto-Play.
      </div>
    );
  }

  const recentEvents = plan.events.filter((e) => e.t <= time).slice(-4).reverse();
  const winnerName = match.teams[round.win].name;
  const winnerCol = round.win === 0 ? "var(--team-a)" : "var(--team-b)";

  return (
    <div className="rounded-xl border border-line bg-surface overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-line px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
            Visor 2D · {match.mapName}
          </div>
          <div className="mt-0.5 flex items-center gap-2 font-mono text-xs">
            <span className="font-bold text-ink">R{round.n}</span>
            <span className="text-ink-muted">·</span>
            <span className="truncate font-semibold" style={{ color: winnerCol }}>
              {winnerName}
            </span>
            <span className="text-ink-muted text-[11px] truncate">{plan.strategy}</span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={clampedRoundNum <= 1}
            onClick={() => onSelectRound(clampedRoundNum - 1)}
            className="rounded border border-line bg-elevated p-1 text-ink-secondary hover:text-ink disabled:opacity-35 transition-colors cursor-pointer"
            aria-label="Ronda anterior"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="px-1.5 font-mono text-[11px] text-ink-secondary">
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

      {/* Canvas Container */}
      <div className="relative bg-canvas p-2.5">
        <canvas ref={canvasRef} className="w-full block rounded-lg" />
      </div>

      {/* Scrubber & Playback Controls */}
      <div className="border-t border-line px-3.5 py-2.5 space-y-2.5">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (time >= plan.duration) setTime(0);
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

          <span className="font-mono text-[10px] text-ink-muted w-11 text-right">
            {time.toFixed(1)}s
          </span>

          <button
            type="button"
            onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))}
            className="rounded border border-line bg-elevated px-2 py-0.5 font-mono text-[10px] font-semibold text-ink-secondary hover:text-ink transition-colors cursor-pointer"
          >
            {speed}X
          </button>
        </div>

        {/* Live Killfeed synced to scrubber */}
        <div className="space-y-1 min-h-[56px]">
          {recentEvents.length > 0 ? (
            recentEvents.map((ev, idx) => {
              const killer = plan.actors[ev.k];
              const victim = plan.actors[ev.v];
              if (!killer || !victim) return null;
              return (
                <div
                  key={`${ev.k}-${ev.v}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded bg-canvas px-2 py-1 font-mono text-[10.5px]"
                >
                  <div className="truncate">
                    <span
                      className="font-semibold"
                      style={{ color: killer.ti === 0 ? "var(--team-a)" : "var(--team-b)" }}
                    >
                      {killer.name}
                    </span>
                    <span className="mx-1.5 text-ink-muted">→</span>
                    <span
                      className="opacity-80"
                      style={{ color: victim.ti === 0 ? "var(--team-a)" : "var(--team-b)" }}
                    >
                      {victim.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 text-[9.5px] text-ink-muted">
                    {ev.fb && <span className="text-warn font-semibold">FB</span>}
                    {ev.tr && <span className="text-cyan-tac font-semibold">TR</span>}
                    <span>{ev.t.toFixed(1)}s</span>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="font-mono text-[10.5px] text-ink-muted py-2 text-center">
              R{round.n} · {round.econ[0]} vs {round.econ[1]} ({round.score[0]}-{round.score[1]})
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

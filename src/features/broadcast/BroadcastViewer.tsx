import { ArrowLeft, Pause, Play, SkipForward } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { MatchResult, SeriesResult } from "../../core/index.ts";
import { RoleIcon } from "../../components/RoleIcon.tsx";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import { ShareBar } from "../social/ShareBar.tsx";
import { useDbStore } from "../../stores/useDbStore.ts";
import { useMatchStore } from "../../stores/useMatchStore.ts";
import { useUiStore } from "../../stores/useUiStore.ts";
import { Radar2DCanvas } from "./Radar2DCanvas.tsx";
import { StorySummary } from "./StorySummary.tsx";
import {
  computeSeriesStats,
  computeStatsForMatch,
  getHalfSplits,
  getLiveSeriesWins
} from "./stats.ts";
import type { PlayerMatchStats } from "./stats.ts";

export interface BroadcastViewerProps {
  externalSeries?: SeriesResult | null;
  externalActiveTab?: number | "SERIES";
  externalLiveFinished?: boolean;
  externalLiveMapIdx?: number;
  externalLiveShown?: number;
  externalRevealedMaps?: number;
  externalIsAutoPlaying?: boolean;
  externalContextLabel?: string | null;
  onExternalSelectTab?: (tab: number | "SERIES") => void;
  onExternalStepRound?: () => void;
  onExternalToggleAutoPlay?: () => void;
  onExternalClose?: () => void;
  showShareBar?: boolean;
}

function PlayerBoxscoreTable({
  teamName,
  teamColorVar,
  rows,
  isSeriesView
}: {
  teamName: string;
  teamColorVar: string;
  rows: PlayerMatchStats[];
  isSeriesView: boolean;
}) {
  return (
    <div className="vct-table-wrap">
      <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
        <div className="flex items-center gap-2.5">
          <TeamLogo teamName={teamName} className="h-6 w-6" />
          <span
            className="font-display-vct text-base font-bold tracking-wider uppercase"
            style={{ color: teamColorVar }}
          >
            {teamName}
          </span>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
          {isSeriesView ? "Estadísticas Serie" : "Boxscore Mapa"}
        </span>
      </div>

      <table className="vct-table">
        <thead>
          <tr>
            <th style={{ textAlign: "left" }}>Jugador</th>
            <th style={{ textAlign: "left" }}>Agente</th>
            <th>R2.0</th>
            <th>ACS</th>
            <th>K</th>
            <th>D</th>
            <th>A</th>
            <th>+/-</th>
            <th>KAST</th>
            <th>FB/FD</th>
            <th>CL</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const diff = s.k - s.d;
            const rNum = parseFloat(s.rating);
            const rCls =
              rNum >= 1.18 ? "text-warn font-bold" : rNum >= 1.02 ? "text-win font-semibold" : "text-ink";
            const agentsTxt = isSeriesView ? s.agents.slice(0, 3).join(", ") : s.u.agent;

            return (
              <tr key={s.u.p.n}>
                <td style={{ textAlign: "left" }}>
                  <div className="flex items-center gap-1.5">
                    <RoleIcon roleStr={s.u.p.r} className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                    <span className="font-semibold text-ink">{s.u.p.n}</span>
                    {s.u.p.r.toLowerCase().includes("igl") && (
                      <span className="font-mono text-[9px] font-semibold text-ink-muted">IGL</span>
                    )}
                  </div>
                </td>
                <td style={{ textAlign: "left" }} className="text-ink-secondary font-mono text-[11px]">
                  {agentsTxt}
                </td>
                <td className={`mono ${rCls}`}>{s.rating}</td>
                <td className="mono font-medium">{s.acs}</td>
                <td className="mono">{s.k}</td>
                <td className="mono text-ink-secondary">{s.d}</td>
                <td className="mono text-ink-secondary">{s.a}</td>
                <td className={`mono font-semibold ${diff > 0 ? "kd-pos" : diff < 0 ? "kd-neg" : "text-ink-muted"}`}>
                  {diff > 0 ? `+${diff}` : diff}
                </td>
                <td className="mono text-ink-secondary">{s.kast}%</td>
                <td className="mono text-ink-secondary">
                  {s.fb}/{s.fd}
                </td>
                <td className={`mono ${s.cl > 0 ? "text-warn font-semibold" : "text-ink-muted"}`}>
                  {s.cl}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function BroadcastViewer(props: BroadcastViewerProps = {}) {
  const storeSeries = useMatchStore((s) => s.series);
  const storeActiveTab = useMatchStore((s) => s.activeTab);
  const storeLiveFinished = useMatchStore((s) => s.liveFinished);
  const storeLiveMapIdx = useMatchStore((s) => s.liveMapIdx);
  const storeLiveShown = useMatchStore((s) => s.liveShown);
  const storeRevealedMaps = useMatchStore((s) => s.revealedMaps);
  const storeIsAutoPlaying = useMatchStore((s) => s.isAutoPlaying);
  const storeContextLabel = useMatchStore((s) => s.contextLabel);
  const storeIsExternal = useMatchStore((s) => s.isExternalSeries);
  const storeSelectTab = useMatchStore((s) => s.selectTab);

  const setActiveSection = useUiStore((s) => s.setActiveSection);
  const teamMeta = useDbStore((s) => s.teamMeta);

  const isCustomMode = props.externalSeries !== undefined;
  const series = isCustomMode ? props.externalSeries : storeSeries;
  const activeTab = isCustomMode ? (props.externalActiveTab ?? 0) : storeActiveTab;
  const liveFinished = isCustomMode ? (props.externalLiveFinished ?? true) : storeLiveFinished;
  const liveMapIdx = isCustomMode ? (props.externalLiveMapIdx ?? 0) : storeLiveMapIdx;
  const liveShown = isCustomMode ? (props.externalLiveShown ?? 0) : storeLiveShown;
  const revealedMaps = isCustomMode ? (props.externalRevealedMaps ?? 0) : storeRevealedMaps;
  const isAutoPlaying = isCustomMode ? (props.externalIsAutoPlaying ?? false) : storeIsAutoPlaying;
  const contextLabel = isCustomMode ? props.externalContextLabel : storeContextLabel;
  const selectTab = isCustomMode ? (props.onExternalSelectTab ?? (() => {})) : storeSelectTab;

  const [selectedRound, setSelectedRound] = useState(1);

  const isSeriesView = activeTab === "SERIES";
  const activeMapIdx = isSeriesView ? 0 : typeof activeTab === "number" ? activeTab : 0;
  const activeMap: MatchResult | undefined = series?.maps[activeMapIdx];

  const shownRounds = useMemo(() => {
    if (!activeMap) return 0;
    if (liveFinished) return activeMap.rounds.length;
    if (activeMapIdx < liveMapIdx) return activeMap.rounds.length;
    if (activeMapIdx === liveMapIdx) return liveShown;
    return 0;
  }, [activeMap, activeMapIdx, liveFinished, liveMapIdx, liveShown]);

  useEffect(() => {
    if (shownRounds > 0) {
      setSelectedRound(shownRounds);
    } else {
      setSelectedRound(1);
    }
  }, [shownRounds, activeMapIdx, series]);

  if (!series || !activeMap) return null;

  const teamAName = activeMap.teams[0].name;
  const teamBName = activeMap.teams[1].name;
  const metaA = teamMeta[teamAName];
  const metaB = teamMeta[teamBName];

  const liveSeriesWins = getLiveSeriesWins(series, liveMapIdx, liveShown, liveFinished);

  const mapScore: [number, number] = useMemo(() => {
    if (isSeriesView) return liveSeriesWins;
    if (liveFinished || activeMapIdx < liveMapIdx) return activeMap.sc;
    let s0 = 0;
    let s1 = 0;
    for (let i = 0; i < shownRounds; i++) {
      if (activeMap.rounds[i]?.win === 0) s0++;
      else s1++;
    }
    return [s0, s1];
  }, [isSeriesView, liveSeriesWins, liveFinished, activeMapIdx, liveMapIdx, activeMap, shownRounds]);

  const statsMap = useMemo(() => {
    if (isSeriesView) return computeSeriesStats(series, revealedMaps, liveFinished);
    return computeStatsForMatch(activeMap, shownRounds);
  }, [isSeriesView, series, revealedMaps, liveFinished, activeMap, shownRounds]);

  const rowsA = useMemo(
    () =>
      Object.values(statsMap)
        .filter((s) => s.ti === 0)
        .sort((a, b) => parseFloat(b.rating) - parseFloat(a.rating)),
    [statsMap]
  );

  const rowsB = useMemo(
    () =>
      Object.values(statsMap)
        .filter((s) => s.ti === 1)
        .sort((a, b) => parseFloat(b.rating) - parseFloat(a.rating)),
    [statsMap]
  );

  const visibleRounds = activeMap.rounds.slice(0, shownRounds);

  const highlights = useMemo(() => {
    const out: Array<{ r: number; label: string; teamIdx: 0 | 1 }> = [];
    visibleRounds.forEach((r) => {
      let hasClutchHl = false;
      r.hl.forEach((h) => {
        if (h.t === "cl") hasClutchHl = true;
        out.push({ r: r.n, label: h.x, teamIdx: r.win });
      });
      if (r.cl && r.cl.won && !hasClutchHl) {
        out.push({ r: r.n, label: `CLUTCH 1v${r.cl.x} · ${r.cl.id}`, teamIdx: r.win });
      }
    });
    return out.slice(-10).reverse();
  }, [visibleRounds]);

  const veto = series.vetoData;

  return (
    <div className="space-y-5">
      {/* External Context Banner (Tournaments or Manager live viewer) */}
      {(contextLabel || props.onExternalClose) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line-strong bg-surface px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-semibold text-ink">
              {contextLabel || "Transmisión Oficial"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {props.onExternalStepRound && (
              <button
                type="button"
                onClick={props.onExternalStepRound}
                className="inline-flex items-center gap-1 rounded-md border border-line-strong bg-elevated px-2.5 py-1 font-mono text-[11px] text-ink hover:bg-canvas transition-colors cursor-pointer"
              >
                <SkipForward className="h-3.5 w-3.5" />
                <span>+1 Ronda</span>
              </button>
            )}
            {props.onExternalToggleAutoPlay && (
              <button
                type="button"
                onClick={props.onExternalToggleAutoPlay}
                className="inline-flex items-center gap-1 rounded-md bg-vct px-2.5 py-1 font-mono text-[11px] font-semibold text-white hover:bg-vct-hover transition-colors cursor-pointer"
              >
                {isAutoPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{isAutoPlaying ? "Pausar" : "Auto-Play"}</span>
              </button>
            )}
            {props.onExternalClose ? (
              <button
                type="button"
                onClick={props.onExternalClose}
                className="inline-flex items-center gap-1 rounded-md border border-line bg-elevated px-2.5 py-1 font-mono text-[11px] text-ink-secondary hover:text-ink transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Volver al Manager</span>
              </button>
            ) : storeIsExternal ? (
              <button
                type="button"
                onClick={() => setActiveSection("torneo")}
                className="inline-flex items-center gap-1 rounded-md border border-line bg-elevated px-2.5 py-1 font-mono text-[11px] text-ink-secondary hover:text-ink transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Volver al Torneo</span>
              </button>
            ) : null}
          </div>
        </div>
      )}

      {/* Broadcast Scoreboard HUD */}
      <section className="rounded-xl border border-line bg-surface overflow-hidden">
        {/* Top dual-team 2px architectural rail */}
        <div className="grid grid-cols-2 h-[2px]">
          <div style={{ backgroundColor: "var(--team-a)" }} />
          <div style={{ backgroundColor: "var(--team-b)" }} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-4 px-5 py-5">
          {/* Team A */}
          <div className="flex items-center gap-3.5 min-w-0">
            <TeamLogo teamName={teamAName} className="h-12 w-12" />
            <div className="min-w-0">
              <div
                className="font-display-vct text-2xl sm:text-3xl font-bold tracking-wide uppercase truncate leading-none"
                style={{ color: "var(--team-a)" }}
              >
                {teamAName}
              </div>
              <div className="mt-1 font-mono text-[11px] text-ink-muted truncate">
                {metaA?.reg || "VCT"} · DT {activeMap.teams[0].coach.n}
              </div>
            </div>
          </div>

          {/* Center Score */}
          <div className="text-center px-4">
            <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
              {isSeriesView
                ? `Resultado Serie · BO${series.format}`
                : `${activeMap.mapName} · Mapa ${activeMapIdx + 1} de ${series.maps.length}`}
            </div>

            <div className="mt-1 flex items-center justify-center gap-3 font-display-vct text-5xl sm:text-6xl font-bold leading-none">
              <span style={{ color: "var(--team-a)" }}>{mapScore[0]}</span>
              <span className="text-ink-muted text-3xl">:</span>
              <span style={{ color: "var(--team-b)" }}>{mapScore[1]}</span>
            </div>

            <div className="mt-2 font-mono text-[11px] text-ink-secondary">
              {isSeriesView
                ? series.maps.map((m) => `${m.mapName} ${m.sc[0]}-${m.sc[1]}`).join(" · ")
                : getHalfSplits(activeMap, shownRounds)}
            </div>
          </div>

          {/* Team B */}
          <div className="flex items-center justify-end gap-3.5 min-w-0 text-right">
            <div className="min-w-0">
              <div
                className="font-display-vct text-2xl sm:text-3xl font-bold tracking-wide uppercase truncate leading-none"
                style={{ color: "var(--team-b)" }}
              >
                {teamBName}
              </div>
              <div className="mt-1 font-mono text-[11px] text-ink-muted truncate">
                DT {activeMap.teams[1].coach.n} · {metaB?.reg || "VCT"}
              </div>
            </div>
            <TeamLogo teamName={teamBName} className="h-12 w-12" />
          </div>
        </div>

        {/* Veto Strip + Map Tabs */}
        <div className="border-t border-line bg-canvas/50 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Segmented Map Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {series.format > 1 && (
              <button
                type="button"
                disabled={!liveFinished}
                onClick={() => selectTab("SERIES")}
                className={`rounded-md px-3 py-1.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-35 ${
                  activeTab === "SERIES"
                    ? "bg-elevated text-ink border border-line-strong"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                Serie ({liveSeriesWins[0]}-{liveSeriesWins[1]})
              </button>
            )}
            {series.maps.map((m, idx) => {
              const locked = !liveFinished && idx > liveMapIdx;
              const isAct = activeTab === idx;
              const scoreLabel =
                liveFinished || idx < liveMapIdx
                  ? `${m.sc[0]}-${m.sc[1]}`
                  : idx === liveMapIdx
                    ? "En curso"
                    : "—";
              return (
                <button
                  key={`${m.mapName}-${idx}`}
                  type="button"
                  disabled={locked}
                  onClick={() => selectTab(idx)}
                  className={`rounded-md px-3 py-1.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-30 ${
                    isAct
                      ? "bg-elevated text-ink border border-line-strong"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  M{idx + 1} {m.mapName} <span className="opacity-75 ml-1">{scoreLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Unboxed 7-step Veto Summary */}
          {veto?.steps?.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10.5px] text-ink-muted">
              {veto.steps.map((st, idx) => {
                const matchParen = st.actor.match(/\(([^)]+)\)/);
                const actorName = matchParen ? matchParen[1] : st.actor;
                const actorCode =
                  teamMeta[actorName]?.code || actorName.slice(0, 3).toUpperCase();
                return (
                  <span key={`${st.mapName}-${idx}`} className="inline-flex items-center gap-1">
                    <span
                      className={
                        st.type === "ban"
                          ? "text-loss/80"
                          : st.type === "decider"
                            ? "text-warn"
                            : "text-win"
                      }
                    >
                      {st.type === "decider" ? "DEC" : st.type.toUpperCase()}
                    </span>
                    <span className="text-ink-secondary">{st.mapName}</span>
                    {st.type !== "decider" && (
                      <span className="opacity-65">({actorCode})</span>
                    )}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Main Broadcast 2-Column Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_400px] gap-5 items-start">
        {/* Left Column: Compositions, Round Strip, Boxscores, Story */}
        <div className="space-y-5 min-w-0">
          {/* Compact Composition Evaluation Strip (Single Map View) */}
          {!isSeriesView && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeMap.teams.map((t, ti) => {
                const colVar = ti === 0 ? "var(--team-a)" : "var(--team-b)";
                return (
                  <div key={t.name} className="rounded-xl border border-line bg-surface p-3.5">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-line">
                      <span
                        className="font-mono text-xs font-semibold truncate"
                        style={{ color: colVar }}
                      >
                        {t.name} · {t.comp.archetype}
                      </span>
                      <span className="font-mono text-xs font-bold text-ink">
                        COMP {t.comp.compScore}
                      </span>
                    </div>
                    <div className="mt-2.5 grid grid-cols-5 gap-1.5 text-center">
                      {t.units.map((u) => (
                        <div key={u.p.n} className="min-w-0">
                          <div className="truncate text-[11px] font-semibold text-ink">
                            {u.agent}
                          </div>
                          <div className="truncate font-mono text-[10px] text-ink-muted">
                            {u.p.n}
                          </div>
                        </div>
                      ))}
                    </div>
                    {t.comp.warnings.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-line font-mono text-[10px] text-loss truncate">
                        {t.comp.warnings[0]}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Interactive Round-by-Round Strip (Single Map View) */}
          {!isSeriesView && visibleRounds.length > 0 && (
            <div className="rounded-xl border border-line bg-surface p-3.5">
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                  Secuencia de Rondas (clic para inspeccionar en Visor 2D)
                </span>
                <span className="font-mono text-[10px] text-ink-muted">
                  Ronda activa: R{selectedRound}
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {visibleRounds.map((r) => {
                  const isSel = selectedRound === r.n;
                  const winCol = r.win === 0 ? "var(--team-a)" : "var(--team-b)";
                  const hasSpecial = r.hl.some((h) => h.t === "ace") || Boolean(r.cl?.won);
                  return (
                    <button
                      key={r.n}
                      type="button"
                      onClick={() => setSelectedRound(r.n)}
                      title={`R${r.n} · Ganador: ${activeMap.teams[r.win].name} (${r.econ[0]} vs ${r.econ[1]})`}
                      className={`relative h-7 w-7 rounded font-mono text-[10.5px] font-semibold transition-all cursor-pointer ${
                        isSel ? "ring-2 ring-ink scale-105" : "hover:opacity-90"
                      }`}
                      style={{
                        backgroundColor: `color-mix(in srgb, ${winCol} 22%, transparent)`,
                        color: winCol
                      }}
                    >
                      {r.n}
                      {hasSpecial && (
                        <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-warn" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Boxscore Tables */}
          <PlayerBoxscoreTable
            teamName={teamAName}
            teamColorVar="var(--team-a)"
            rows={rowsA}
            isSeriesView={isSeriesView}
          />
          <PlayerBoxscoreTable
            teamName={teamBName}
            teamColorVar="var(--team-b)"
            rows={rowsB}
            isSeriesView={isSeriesView}
          />

          {/* Story Summary: MVP, Momentum SVG & Economy Matrix */}
          <StorySummary
            series={series}
            activeTab={activeTab}
            shownRounds={shownRounds}
            liveFinished={liveFinished}
            revealedMaps={revealedMaps}
            selectedRound={selectedRound}
            onSelectRound={(n) => setSelectedRound(n)}
          />
        </div>

        {/* Right Column: Interactive 2D Radar + Highlights + Round Log */}
        <aside className="space-y-4">
          <Radar2DCanvas
            match={activeMap}
            shownRounds={Math.max(0, shownRounds)}
            selectedRound={selectedRound}
            onSelectRound={setSelectedRound}
          />

          {/* Key Highlights */}
          {highlights.length > 0 && (
            <div className="rounded-xl border border-line bg-surface p-3.5">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted mb-2.5">
                Jugadas Clave ({activeMap.mapName})
              </div>
              <div className="space-y-1.5">
                {highlights.map((h, i) => (
                  <button
                    key={`${h.r}-${i}`}
                    type="button"
                    onClick={() => {
                      if (isSeriesView) selectTab(0);
                      setSelectedRound(h.r);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-md bg-canvas px-2.5 py-1.5 text-left hover:bg-elevated transition-colors cursor-pointer"
                  >
                    <span className="font-mono text-[11px] font-medium text-ink truncate">
                      {h.label}
                    </span>
                    <span
                      className="font-mono text-[10px] font-semibold shrink-0"
                      style={{ color: h.teamIdx === 0 ? "var(--team-a)" : "var(--team-b)" }}
                    >
                      R{h.r}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Round-by-Round Log */}
          {visibleRounds.length > 0 && (
            <div className="rounded-xl border border-line bg-surface overflow-hidden">
              <div className="border-b border-line px-3.5 py-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                Registro de Rondas ({visibleRounds.length})
              </div>
              <div className="max-h-[300px] overflow-y-auto divide-y divide-line">
                {visibleRounds
                  .slice()
                  .reverse()
                  .map((r) => {
                    const winCol = r.win === 0 ? "var(--team-a)" : "var(--team-b)";
                    const isSel = selectedRound === r.n;
                    return (
                      <button
                        key={r.n}
                        type="button"
                        onClick={() => {
                          if (isSeriesView) selectTab(0);
                          setSelectedRound(r.n);
                        }}
                        className={`flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left transition-colors cursor-pointer ${
                          isSel ? "bg-elevated" : "hover:bg-elevated/50"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 font-mono text-[11px]">
                            <span className="text-ink-muted">R{r.n}</span>
                            <span className="font-semibold truncate" style={{ color: winCol }}>
                              {activeMap.teams[r.win].name}
                            </span>
                            <span className="text-ink-muted text-[10px] truncate">
                              {r.econ[0]} vs {r.econ[1]}
                            </span>
                          </div>
                          {r.timeouts.length > 0 && (
                            <div className="mt-0.5 font-mono text-[10px] text-cyan-tac truncate">
                              Timeout táctico: {r.timeouts.map((to) => to.coach).join(", ")}
                            </div>
                          )}
                        </div>
                        <div className="font-mono text-[11px] font-semibold text-ink shrink-0">
                          {r.score[0]}-{r.score[1]}
                        </div>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Share & Export PNG Bar */}
      {liveFinished && props.showShareBar !== false && <ShareBar series={series} />}
    </div>
  );
}

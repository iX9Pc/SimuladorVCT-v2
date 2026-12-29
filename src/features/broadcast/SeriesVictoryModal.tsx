import { ArrowLeft, BarChart3, Trophy, X } from "lucide-react";
import { useEffect, useMemo } from "react";
import type { SeriesResult, TeamMeta } from "../../core/index.ts";
import { AgentIcon } from "../../components/AgentIcon.tsx";
import { ConfettiCanvas } from "../../components/ConfettiCanvas.tsx";
import { RoleIcon } from "../../components/RoleIcon.tsx";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import { TrophyGraphic } from "../../components/TrophyGraphic.tsx";
import { resolveTrophyGraphicTier } from "../../components/mediaAssets.ts";
import {
  buildVictoryConsequence,
  getSafeTeamGlowColor
} from "./broadcastMeta.ts";
import type { BroadcastMatchMeta } from "./broadcastMeta.ts";
import { computeSeriesStats } from "./stats.ts";
import { VCTSound } from "../../lib/sound.ts";

export interface SeriesVictoryModalProps {
  series: SeriesResult;
  meta: BroadcastMatchMeta;
  teamMeta: Record<string, TeamMeta>;
  onInspectStats: () => void;
  onReturnAction?: () => void;
  returnLabel?: string;
}

export function SeriesVictoryModal({
  series,
  meta,
  teamMeta,
  onInspectStats,
  onReturnAction,
  returnLabel = "Volver a mi Club"
}: SeriesVictoryModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onInspectStats();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onInspectStats]);

  useEffect(() => {
    if (meta.isChampionshipMatch) {
      VCTSound.finalsImpact();
    }
  }, [meta.isChampionshipMatch, series]);

  const firstMap = series.maps[0];
  const teamAName = firstMap?.teams[0]?.name || "Equipo A";
  const teamBName = firstMap?.teams[1]?.name || "Equipo B";
  const scoreA = series.seriesScore[0];
  const scoreB = series.seriesScore[1];
  const winnerIdx: 0 | 1 = scoreA >= scoreB ? 0 : 1;
  const winnerName = winnerIdx === 0 ? teamAName : teamBName;
  const loserName = winnerIdx === 0 ? teamBName : teamAName;
  const winnerScore = winnerIdx === 0 ? scoreA : scoreB;
  const loserScore = winnerIdx === 0 ? scoreB : scoreA;
  const winnerGlow = getSafeTeamGlowColor(teamMeta, winnerName);
  const winnerCode = teamMeta[winnerName]?.code || winnerName.slice(0, 3).toUpperCase();
  const loserCode = teamMeta[loserName]?.code || loserName.slice(0, 3).toUpperCase();

  const consequence = useMemo(
    () => buildVictoryConsequence(winnerName, loserName, series, meta),
    [winnerName, loserName, series, meta]
  );

  // Full Bo3/Bo5 Series MVP (aggregated across every map played in the series)
  const seriesMvp = useMemo(() => {
    const allStats = Object.values(computeSeriesStats(series, series.maps.length, true));
    if (!allStats.length) return null;

    // Sort by Rating 2.0 (tiebreak by ACS, then winning-team slight preference on exact tie)
    allStats.sort((a, b) => {
      const rDiff = parseFloat(b.rating) - parseFloat(a.rating);
      if (Math.abs(rDiff) > 0.001) return rDiff;
      if (b.acs !== a.acs) return b.acs - a.acs;
      return (b.ti === winnerIdx ? 1 : 0) - (a.ti === winnerIdx ? 1 : 0);
    });

    const top = allStats[0];
    const teamName = firstMap.teams[top.ti].name;

    // Count most played agent across the full series for this player
    const agentCounts: Record<string, number> = {};
    for (const m of series.maps) {
      const unit = m.teams[top.ti]?.units.find((u) => u.p.n === top.u.p.n);
      if (unit?.agent) {
        agentCounts[unit.agent] = (agentCounts[unit.agent] || 0) + 1;
      }
    }
    const sortedAgents = Object.entries(agentCounts).sort((a, b) => b[1] - a[1]);
    const mainAgent = sortedAgents[0]?.[0] || top.agents[0] || top.u.agent;
    const extraAgentsCount = Math.max(0, sortedAgents.length - 1);

    return {
      playerName: top.u.p.n,
      playerRole: top.u.p.r,
      teamName,
      teamCode: teamMeta[teamName]?.code || teamName.slice(0, 3).toUpperCase(),
      mainAgent,
      extraAgentsCount,
      k: top.k,
      d: top.d,
      a: top.a,
      acs: top.acs,
      rating: top.rating
    };
  }, [series, firstMap, teamMeta, winnerIdx]);

  const isPrestige = meta.isMajorStage || meta.isChampionshipMatch;
  const frameAccent = meta.isChampionshipMatch ? "#F5B731" : meta.accentColor;
  const trophyTier = resolveTrophyGraphicTier({
    tier: meta.tier,
    title: `${meta.tournamentName} ${meta.phaseName}`,
    stage: meta.stage
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Victoria de ${winnerName}`}
      className="vct-victory-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/78 backdrop-blur-md"
      onClick={onInspectStats}
    >
      {consequence.isTitleWin && (
        <ConfettiCanvas
          active={true}
          accentColor={winnerGlow}
          secondaryColor={frameAccent}
          className="fixed inset-0 z-60"
        />
      )}
      <div
        className="vct-victory-card relative w-full max-w-[600px] overflow-hidden rounded-2xl bg-surface text-ink shadow-2xl"
        style={{
          border: isPrestige
            ? `1.5px solid color-mix(in srgb, ${frameAccent} 60%, var(--line-strong))`
            : "1px solid var(--line-strong)",
          boxShadow: isPrestige
            ? `0 28px 80px -16px rgba(0,0,0,0.75), 0 0 42px -12px color-mix(in srgb, ${frameAccent} 38%, transparent)`
            : "0 24px 70px -16px rgba(0,0,0,0.72)"
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Competition Accent Beam */}
        <div
          className="h-1 w-full"
          style={{
            background: meta.accentSecondary
              ? `linear-gradient(90deg, ${frameAccent}, ${meta.accentSecondary})`
              : frameAccent
          }}
        />

        {/* Subtle radial glow behind winner logo */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-16 -translate-x-1/2 h-56 w-56 rounded-full blur-3xl opacity-25"
          style={{
            background: `radial-gradient(circle, ${winnerGlow} 0%, transparent 72%)`
          }}
        />

        {/* Dismiss button */}
        <button
          type="button"
          onClick={onInspectStats}
          aria-label="Cerrar pantalla de victoria"
          className="absolute right-3.5 top-4 z-10 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-canvas/70 text-ink-muted hover:text-ink hover:border-line-strong transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Main Content */}
        <div className="relative px-6 pt-6 pb-5 sm:px-8 sm:pt-7 sm:pb-6 flex flex-col items-center text-center">
          {/* Tournament & Phase Header */}
          <div className="flex flex-wrap items-center justify-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.14em]">
            {isPrestige && (
              <Trophy
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: frameAccent }}
              />
            )}
            <span style={{ color: frameAccent }}>{meta.tournamentName}</span>
            {meta.venueLabel && (
              <>
                <span className="text-ink-muted" aria-hidden="true">
                  •
                </span>
                <span className="text-ink-secondary">{meta.venueLabel}</span>
              </>
            )}
            {meta.phaseName && (
              <>
                <span className="text-ink-muted" aria-hidden="true">
                  ·
                </span>
                <span className="text-ink-secondary">{meta.phaseName}</span>
              </>
            )}
            <span className="text-ink-muted" aria-hidden="true">
              ·
            </span>
            <span className="text-ink-muted">{meta.formatLabel}</span>
          </div>

          {/* Centerpiece Winner Logo (+ Graphical Trophy on Title Wins) */}
          <div className="relative mt-5 mb-3 flex items-center justify-center gap-4">
            <div
              className="flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-2xl bg-canvas/85 p-3.5"
              style={{
                border: `1.5px solid color-mix(in srgb, ${winnerGlow} 45%, var(--line-strong))`,
                boxShadow: `0 0 36px -6px color-mix(in srgb, ${winnerGlow} 55%, transparent)`
              }}
            >
              <TeamLogo teamName={winnerName} className="h-full w-full" />
            </div>
            {consequence.isTitleWin && (
              <TrophyGraphic
                tier={trophyTier}
                size="hero"
                showPedestal
                alt={`Trofeo ${meta.tournamentName}`}
              />
            )}
          </div>

          {/* Kicker */}
          <div
            className="font-mono text-[10.5px] font-bold uppercase tracking-[0.2em]"
            style={{ color: consequence.isTitleWin ? "#F5B731" : winnerGlow }}
          >
            {consequence.isTitleWin ? "TÍTULO OFICIAL VCT" : "VICTORIA DE LA SERIE"}
          </div>

          {/* Global Series Score */}
          <div className="mt-1.5 flex items-baseline justify-center gap-3 sm:gap-4 font-display-vct uppercase leading-none tabular-nums">
            <span
              className="text-2xl sm:text-3xl font-bold tracking-wide"
              style={{ color: winnerGlow }}
            >
              {winnerCode}
            </span>
            <span className="text-4xl sm:text-5xl font-bold text-ink tracking-tight">
              {winnerScore}
              <span className="mx-2 text-ink-muted text-3xl">-</span>
              <span className="text-ink-secondary">{loserScore}</span>
            </span>
            <span className="text-2xl sm:text-3xl font-bold tracking-wide text-ink-secondary">
              {loserCode}
            </span>
          </div>

          {/* Map-by-Map Scoreline */}
          <div className="mt-2 font-mono text-[11px] text-ink-muted tabular-nums">
            {series.maps
              .map((m) => `${m.mapName.toUpperCase()} ${m.sc[0]}-${m.sc[1]}`)
              .join("  ·  ")}
          </div>

          {/* Victory Consequence & Rewards */}
          <div className="mt-4 w-full border-t border-b border-line py-3.5 space-y-1">
            <p className="m-0 font-display-vct text-lg sm:text-xl font-bold tracking-wide text-ink text-balance">
              {consequence.headline}
            </p>
            {consequence.rewards.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 font-mono text-[11.5px] font-semibold tabular-nums">
                {consequence.rewards.map((item, idx) => (
                  <span key={idx} className="inline-flex items-center gap-2">
                    {idx > 0 && (
                      <span className="text-ink-muted" aria-hidden="true">
                        ·
                      </span>
                    )}
                    <span
                      className={
                        item.startsWith("+")
                          ? "text-win"
                          : item.includes("eliminado")
                            ? "text-loss"
                            : "text-ink-secondary"
                      }
                    >
                      {item}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Compact Series MVP Block */}
          {seriesMvp && (
            <div className="mt-4 w-full rounded-xl border border-line bg-canvas/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-left">
              <div className="flex items-center gap-3 min-w-0">
                <TeamLogo teamName={seriesMvp.teamName} className="h-8 w-8 shrink-0" />
                <div className="min-w-0">
                  <div className="font-mono text-[9.5px] font-bold uppercase tracking-[0.14em] text-warn">
                    MVP DE LA SERIE
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="font-display-vct text-lg font-bold tracking-wide text-ink truncate leading-none">
                      {seriesMvp.playerName}
                    </span>
                    <span className="font-mono text-[10.5px] text-ink-muted">
                      ({seriesMvp.teamCode})
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 font-mono text-[10.5px] text-ink-secondary">
                    <AgentIcon agent={seriesMvp.mainAgent} className="h-5 w-5 shrink-0" />
                    <RoleIcon roleStr={seriesMvp.playerRole} className="h-3 w-3 shrink-0" />
                    <span>
                      {seriesMvp.mainAgent}
                      {seriesMvp.extraAgentsCount > 0 ? ` +${seriesMvp.extraAgentsCount}` : ""}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0 font-mono tabular-nums">
                <div className="text-right">
                  <div className="text-[9.5px] uppercase tracking-wider text-ink-muted">K / D / A</div>
                  <div className="text-[13px] font-bold text-ink">
                    {seriesMvp.k}
                    <span className="text-ink-muted">/</span>
                    {seriesMvp.d}
                    <span className="text-ink-muted">/</span>
                    {seriesMvp.a}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[9.5px] uppercase tracking-wider text-ink-muted">ACS</div>
                  <div className="text-[13px] font-semibold text-ink-secondary">
                    {seriesMvp.acs}
                  </div>
                </div>
                <div className="text-right pl-3 border-l border-line">
                  <div className="text-[9.5px] uppercase tracking-wider text-ink-muted">R2.0</div>
                  <div className="text-base font-bold text-warn leading-tight">
                    {seriesMvp.rating}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Clear Footer Actions */}
          <div className="mt-5 w-full flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onInspectStats}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg border border-line-strong bg-elevated px-4 py-2.5 font-mono text-xs font-semibold text-ink hover:bg-canvas transition-colors cursor-pointer whitespace-nowrap"
            >
              <BarChart3 className="h-3.5 w-3.5 shrink-0" />
              <span>Revisar Estadísticas y Visor 2D</span>
            </button>
            {onReturnAction && (
              <button
                type="button"
                onClick={onReturnAction}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 font-mono text-xs font-bold text-white transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: isPrestige && meta.isChampionshipMatch ? "#D97706" : "var(--vct, #EF231A)"
                }}
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                <span>{returnLabel}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

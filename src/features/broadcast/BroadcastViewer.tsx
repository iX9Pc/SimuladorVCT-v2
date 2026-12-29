import { ArrowLeft, Award, ChevronDown, ChevronRight, Flame, Pause, Play, SkipForward, Trophy } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  computeLiveRecordChase,
  formatRecordValue
} from "../../core/index.ts";
import type {
  AxisName,
  HighlightEvent,
  LiveRecordBreakAlert,
  LiveTimeoutPrompt,
  MatchResult,
  RecordId,
  SeriesResult,
  TacticalDirective
} from "../../core/index.ts";
import { AgentIcon } from "../../components/AgentIcon.tsx";
import { MapBackdrop } from "../../components/MapBackdrop.tsx";
import { RoleIcon } from "../../components/RoleIcon.tsx";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import { VCTSound } from "../../lib/sound.ts";
import { ShareBar } from "../social/ShareBar.tsx";
import { useAudioStore } from "../../stores/useAudioStore.ts";
import { useDbStore } from "../../stores/useDbStore.ts";
import { useMatchStore } from "../../stores/useMatchStore.ts";
import { useUiStore } from "../../stores/useUiStore.ts";
import { resolveBroadcastMeta } from "./broadcastMeta.ts";
import type { BroadcastMatchMeta } from "./broadcastMeta.ts";
import { CoachTimeoutPanel } from "./CoachTimeoutPanel.tsx";
import { Radar2DCanvas } from "./Radar2DCanvas.tsx";
import { SeriesVictoryModal } from "./SeriesVictoryModal.tsx";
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
  externalMatchMeta?: BroadcastMatchMeta | null;
  externalTimeoutPrompt?: LiveTimeoutPrompt | null;
  onExternalChooseDirective?: (directive: TacticalDirective) => void;
  onExternalAutoDirective?: () => void;
  onExternalSelectTab?: (tab: number | "SERIES") => void;
  onExternalStepRound?: () => void;
  onExternalToggleAutoPlay?: () => void;
  onExternalClose?: () => void;
  showShareBar?: boolean;
  highlightPlayerName?: string | null;
  externalRecordAlerts?: LiveRecordBreakAlert[];
  externalRecordThresholds?: Record<RecordId, number>;
}

const HL_META: Record<
  HighlightEvent["t"],
  { label: string; badgeCls: string; borderCls: string }
> = {
  ace: {
    label: "ACE / CLUTCH ÉLITE",
    badgeCls: "border-warn/50 bg-warn/15 text-warn",
    borderCls: "border-l-warn"
  },
  cl: {
    label: "CLUTCH 1vX",
    badgeCls: "border-cyan-tac/50 bg-cyan-tac/15 text-cyan-tac",
    borderCls: "border-l-cyan-tac"
  },
  mk: {
    label: "MULTIKILL",
    badgeCls: "border-vct/50 bg-vct/15 text-vct",
    borderCls: "border-l-vct"
  },
  up: {
    label: "THRIFTY / ECO",
    badgeCls: "border-win/50 bg-win/15 text-win",
    borderCls: "border-l-win"
  },
  to: {
    label: "TIMEOUT TÁCTICO",
    badgeCls: "border-purple-tac/50 bg-purple-tac/15 text-purple-tac",
    borderCls: "border-l-purple-tac"
  }
};

const AXIS_LABELS: Array<{ key: AxisName; label: string }> = [
  { key: "macro", label: "MAC" },
  { key: "util", label: "UTI" },
  { key: "entrada", label: "ENT" },
  { key: "defensa", label: "DEF" },
  { key: "flex", label: "FLX" }
];

function classifyCompTag(tag: string, warnings: string[]): "warn" | "ok" | "neutral" {
  if (warnings.includes(tag) || tag.startsWith("⚠") || /sin |falta|penal/i.test(tag)) {
    return "warn";
  }
  if (/EQ|Combo|Sinergia|Doble|Balance|\+/i.test(tag)) {
    return "ok";
  }
  return "neutral";
}

function PlayerBoxscoreTable({
  teamName,
  teamColorVar,
  rows,
  isSeriesView,
  showForm,
  mvpName,
  highlightPlayerName
}: {
  teamName: string;
  teamColorVar: string;
  rows: PlayerMatchStats[];
  isSeriesView: boolean;
  showForm: boolean;
  mvpName: string | null;
  highlightPlayerName?: string | null;
}) {
  const maxAcs = Math.max(280, ...rows.map((r) => r.acs));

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
            {showForm && <th>FORMA</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const diff = s.k - s.d;
            const rNum = parseFloat(s.rating);
            const rCls =
              rNum >= 1.18
                ? "text-warn font-bold"
                : rNum >= 1.02
                  ? "text-win font-semibold"
                  : "text-ink";
            const agentsTxt = isSeriesView ? s.agents.slice(0, 3).join(", ") : s.u.agent;
            const isMvp = mvpName === s.u.p.n;
            const isHighlighted = Boolean(
              highlightPlayerName && s.u.p.n.toLowerCase() === highlightPlayerName.toLowerCase()
            );
            const formPct = Math.round(s.u.form * 100);
            const acsWidth = Math.min(100, Math.round((s.acs / maxAcs) * 100));

            return (
              <tr
                key={s.u.p.n}
                className={isHighlighted ? "bg-vct/10" : undefined}
              >
                <td style={{ textAlign: "left" }}>
                  <div className="flex items-center gap-1.5">
                    <RoleIcon roleStr={s.u.p.r} className="h-3.5 w-3.5 shrink-0" />
                    <span className={`font-semibold ${isHighlighted ? "text-vct" : "text-ink"}`}>
                      {s.u.p.n}
                    </span>
                    {isHighlighted && (
                      <span className="rounded border border-vct/45 bg-vct/15 px-1 py-0.5 font-mono text-[9px] font-bold text-vct leading-none">
                        TÚ
                      </span>
                    )}
                    {s.u.p.r.toLowerCase().includes("igl") && (
                      <span className="rounded border border-cyan-tac/40 bg-cyan-tac/10 px-1 py-0.5 font-mono text-[9px] font-bold text-cyan-tac leading-none">
                        IGL
                      </span>
                    )}
                    {isMvp && (
                      <span className="rounded border border-warn/50 bg-warn/15 px-1 py-0.5 font-mono text-[9px] font-bold text-warn leading-none">
                        MVP
                      </span>
                    )}
                  </div>
                </td>
                <td style={{ textAlign: "left" }} className="text-ink-secondary font-mono text-[11px]">
                  <div className="inline-flex items-center gap-1.5">
                    {isSeriesView ? (
                      <span className="inline-flex items-center gap-1">
                        {s.agents.slice(0, 3).map((ag) => (
                          <AgentIcon key={ag} agent={ag} className="h-5 w-5" />
                        ))}
                      </span>
                    ) : (
                      <AgentIcon agent={s.u.agent} className="h-5 w-5" />
                    )}
                    <span>{agentsTxt}</span>
                    {!isSeriesView && s.u.isOpBoost && (
                      <span
                        title="Especialista Operator"
                        className="rounded border border-warn/40 bg-warn/10 px-1 font-mono text-[8.5px] font-bold text-warn"
                      >
                        OP
                      </span>
                    )}
                    {!isSeriesView && s.u.hushMastery >= 0.9 && (
                      <span
                        title="Maestría Hush"
                        className="rounded border border-purple-tac/45 bg-purple-tac/15 px-1 font-mono text-[8.5px] font-bold text-purple-tac"
                      >
                        M
                      </span>
                    )}
                  </div>
                </td>
                <td className={`mono ${rCls}`}>{s.rating}</td>
                <td className="mono">
                  <div className="inline-flex flex-col items-end gap-0.5 min-w-[44px]">
                    <span className="font-medium leading-none">{s.acs}</span>
                    <span className="h-[3px] w-11 rounded-full bg-elevated overflow-hidden block">
                      <span
                        className="block h-full rounded-full"
                        style={{
                          width: `${acsWidth}%`,
                          backgroundColor: teamColorVar
                        }}
                      />
                    </span>
                  </div>
                </td>
                <td className="mono">{s.k}</td>
                <td className="mono text-ink-secondary">{s.d}</td>
                <td className="mono text-ink-secondary">{s.a}</td>
                <td
                  className={`mono font-semibold ${
                    diff > 0 ? "kd-pos" : diff < 0 ? "kd-neg" : "text-ink-muted"
                  }`}
                >
                  {diff > 0 ? `+${diff}` : diff}
                </td>
                <td className="mono text-ink-secondary">{s.kast}%</td>
                <td className="mono text-ink-secondary">
                  {s.fb}/{s.fd}
                </td>
                <td className={`mono ${s.cl > 0 ? "text-warn font-semibold" : "text-ink-muted"}`}>
                  {s.cl}
                </td>
                {showForm && (
                  <td
                    className={`mono text-[11px] font-semibold ${
                      formPct >= 103
                        ? "kd-pos"
                        : formPct <= 96
                          ? "kd-neg"
                          : "text-ink-secondary"
                    }`}
                  >
                    {formPct}%
                  </td>
                )}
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
  const [expandedRound, setExpandedRound] = useState<number | null>(null);
  const [showVictoryModal, setShowVictoryModal] = useState(false);

  const prevSeriesRef = useRef<SeriesResult | null | undefined>(series);
  const prevLiveFinishedRef = useRef<boolean>(liveFinished);

  const isSeriesView = activeTab === "SERIES";
  const activeMapIdx = isSeriesView ? 0 : typeof activeTab === "number" ? activeTab : 0;
  const activeMap: MatchResult | undefined = series?.maps[activeMapIdx];

  const broadcastMeta = useMemo(() => {
    if (!series) return null;
    return resolveBroadcastMeta(contextLabel, series, props.externalMatchMeta);
  }, [contextLabel, series, props.externalMatchMeta]);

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
      setExpandedRound(shownRounds);
    } else {
      setSelectedRound(1);
      setExpandedRound(null);
    }
  }, [shownRounds, activeMapIdx, series]);

  // Auto-open Victory Modal right when the final round of a live series concludes
  useEffect(() => {
    const seriesChanged = prevSeriesRef.current !== series;
    if (seriesChanged) {
      prevSeriesRef.current = series;
      prevLiveFinishedRef.current = liveFinished;
      setShowVictoryModal(false);
      return;
    }
    if (!prevLiveFinishedRef.current && liveFinished && series) {
      setShowVictoryModal(true);
    }
    prevLiveFinishedRef.current = liveFinished;
  }, [series, liveFinished]);

  // Smoothly duck background music to 40% while live broadcast match viewer is active
  const isLiveDuckActive = Boolean(series) && (isCustomMode || !liveFinished || isAutoPlaying);
  useEffect(() => {
    if (!isLiveDuckActive) return;
    const { acquireLiveDuck, releaseLiveDuck } = useAudioStore.getState();
    acquireLiveDuck();
    return () => {
      releaseLiveDuck();
    };
  }, [isLiveDuckActive]);

  // Switch to a Champions anthem automatically when entering a VALORANT Champions broadcast
  const isChampionsMatch = broadcastMeta?.tier === "champions";
  const isFinalsStage = Boolean(broadcastMeta?.isChampionshipMatch);
  const metaSeason = broadcastMeta?.season;
  useEffect(() => {
    if (!isChampionsMatch) return;
    useAudioStore.getState().playChampionsAnthem(metaSeason);
  }, [isChampionsMatch, metaSeason]);

  // Deep stadium sub-bass hit when entering a Grand Final / Championship stage
  const finalsSfxPlayedForRef = useRef<SeriesResult | null>(null);
  useEffect(() => {
    if (!series || !isFinalsStage) return;
    if (finalsSfxPlayedForRef.current === series) return;
    finalsSfxPlayedForRef.current = series;
    VCTSound.finalsImpact();
  }, [series, isFinalsStage]);

  // Spoiler-free live VCT record alerts (only unlocked once broadcast reaches exact trigger round/map-end)
  const playedRecordAlertsRef = useRef<Set<string>>(new Set());
  const unlockedRecordAlerts = useMemo(() => {
    const alerts = props.externalRecordAlerts;
    if (!series || !alerts || alerts.length === 0) return [];
    return alerts.filter((alert) => {
      if (liveFinished) return true;
      if (alert.triggerMapIdx < liveMapIdx) return true;
      if (alert.triggerMapIdx === liveMapIdx) {
        const liveMapRounds = series.maps[liveMapIdx]?.rounds.length ?? 999;
        return alert.confirmAtMapEnd
          ? liveShown >= liveMapRounds
          : liveShown >= alert.triggerRound;
      }
      return false;
    });
  }, [props.externalRecordAlerts, series, liveFinished, liveMapIdx, liveShown]);

  useEffect(() => {
    if (!series) {
      playedRecordAlertsRef.current.clear();
      return;
    }
    if (liveFinished && unlockedRecordAlerts.length > 0 && playedRecordAlertsRef.current.size === 0) {
      unlockedRecordAlerts.forEach((a) => playedRecordAlertsRef.current.add(a.eventId));
      return;
    }
    let shouldPlay = false;
    for (const alert of unlockedRecordAlerts) {
      if (!playedRecordAlertsRef.current.has(alert.eventId)) {
        playedRecordAlertsRef.current.add(alert.eventId);
        shouldPlay = true;
      }
    }
    if (shouldPlay) {
      VCTSound.ace();
    }
  }, [series, liveFinished, unlockedRecordAlerts]);

  useEffect(() => {
    playedRecordAlertsRef.current.clear();
  }, [series]);

  if (!series || !activeMap || !broadcastMeta) return null;

  const teamAName = activeMap.teams[0].name;
  const teamBName = activeMap.teams[1].name;
  const metaA = teamMeta[teamAName];
  const metaB = teamMeta[teamBName];
  const coachA = activeMap.teams[0].coach;
  const coachB = activeMap.teams[1].coach;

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

  const activeMapStatsMap = useMemo(
    () => computeStatsForMatch(activeMap, Math.max(1, shownRounds)),
    [activeMap, shownRounds]
  );

  const allSortedStats = useMemo(
    () => Object.values(statsMap).sort((a, b) => parseFloat(b.rating) - parseFloat(a.rating)),
    [statsMap]
  );
  const mvpName = shownRounds > 0 || isSeriesView ? (allSortedStats[0]?.u.p.n ?? null) : null;

  const rowsA = useMemo(
    () => allSortedStats.filter((s) => s.ti === 0),
    [allSortedStats]
  );
  const rowsB = useMemo(
    () => allSortedStats.filter((s) => s.ti === 1),
    [allSortedStats]
  );

  const visibleRounds = activeMap.rounds.slice(0, shownRounds);

  // Full untruncated highlights from actual r.hl (no synthetic raw ID duplicates)
  const highlights = useMemo(() => {
    const out: Array<{ r: number; t: HighlightEvent["t"]; x: string; teamIdx: 0 | 1 }> = [];
    visibleRounds.forEach((r) => {
      r.hl.forEach((h) => {
        out.push({ r: r.n, t: h.t, x: h.x, teamIdx: r.win });
      });
    });
    return out.reverse();
  }, [visibleRounds]);

  const veto = series.vetoData;
  const duel = veto?.duel;

  const isMapDone = liveFinished || activeMapIdx < liveMapIdx || shownRounds >= activeMap.rounds.length;
  const showFormCol = isSeriesView ? liveFinished : isMapDone;

  const visibleRecordAlerts = useMemo(() => {
    if (unlockedRecordAlerts.length === 0) return [];
    if (isSeriesView || liveFinished) return unlockedRecordAlerts;
    return unlockedRecordAlerts.filter((a) => a.triggerMapIdx === activeMapIdx);
  }, [unlockedRecordAlerts, isSeriesView, liveFinished, activeMapIdx]);

  const liveRecordChase = useMemo(() => {
    if (
      liveFinished ||
      isSeriesView ||
      isMapDone ||
      shownRounds <= 0 ||
      !props.externalRecordThresholds ||
      visibleRecordAlerts.length > 0
    ) {
      return null;
    }
    return computeLiveRecordChase(
      series,
      activeMapIdx,
      shownRounds,
      props.externalRecordThresholds,
      isMapDone
    );
  }, [
    liveFinished,
    isSeriesView,
    isMapDone,
    shownRounds,
    props.externalRecordThresholds,
    visibleRecordAlerts.length,
    series,
    activeMapIdx
  ]);

  // Halftime-split round timeline groups
  const timelineGroups = useMemo(() => {
    const groups: Array<{ label: string; rounds: typeof visibleRounds }> = [];
    const h1 = visibleRounds.slice(0, 12);
    const h2 = visibleRounds.slice(12, 24);
    const ot = visibleRounds.slice(24);
    const side1 = activeMap.leftStartsAtk ? "ATK / DEF" : "DEF / ATK";
    const side2 = activeMap.leftStartsAtk ? "DEF / ATK" : "ATK / DEF";
    if (h1.length > 0) groups.push({ label: `1ª MITAD · ${side1}`, rounds: h1 });
    if (h2.length > 0) groups.push({ label: `2ª MITAD · ${side2}`, rounds: h2 });
    if (ot.length > 0) groups.push({ label: "OVERTIME", rounds: ot });
    return groups;
  }, [visibleRounds, activeMap.leftStartsAtk]);

  const jumpToRound = (roundNum: number) => {
    if (isSeriesView) selectTab(0);
    setSelectedRound(roundNum);
    setExpandedRound(roundNum);
  };

  return (
    <div className="space-y-4">
      {/* Competition Identity & Broadcast Controls Header */}
      {(contextLabel || props.onExternalClose || props.externalMatchMeta || liveFinished) && (
        <div
          className="overflow-hidden rounded-xl border bg-surface"
          style={{
            borderColor: broadcastMeta.isMajorStage
              ? `color-mix(in srgb, ${broadcastMeta.accentColor} 42%, var(--line-strong))`
              : "var(--line-strong)"
          }}
        >
          <div
            className="h-[2.5px] w-full"
            style={{
              background: broadcastMeta.accentSecondary
                ? `linear-gradient(90deg, ${broadcastMeta.accentColor}, ${broadcastMeta.accentSecondary})`
                : broadcastMeta.accentColor
            }}
          />
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              {broadcastMeta.isMajorStage && (
                <Trophy
                  className="h-4 w-4 shrink-0"
                  style={{ color: broadcastMeta.accentColor }}
                />
              )}
              <span
                className="font-display-vct text-base sm:text-lg font-bold uppercase tracking-[0.06em] leading-none whitespace-nowrap"
                style={{ color: broadcastMeta.accentColor }}
              >
                {broadcastMeta.tournamentName}
              </span>
              {broadcastMeta.venueLabel && (
                <>
                  <span className="text-ink-muted font-mono text-xs" aria-hidden="true">
                    •
                  </span>
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-secondary whitespace-nowrap">
                    {broadcastMeta.venueLabel}
                  </span>
                </>
              )}
              {broadcastMeta.phaseName && (
                <>
                  <span className="text-ink-muted font-mono text-xs" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono text-xs font-semibold uppercase tracking-[0.08em] text-ink truncate">
                    {broadcastMeta.phaseName}
                  </span>
                </>
              )}
              <span className="text-ink-muted font-mono text-xs" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-ink-secondary whitespace-nowrap">
                {broadcastMeta.formatLabel}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              {liveFinished && (
                <button
                  type="button"
                  onClick={() => setShowVictoryModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 hover:bg-canvas"
                  style={{
                    borderColor: `color-mix(in srgb, ${broadcastMeta.accentColor} 50%, var(--line-strong))`,
                    color: broadcastMeta.accentColor
                  }}
                >
                  <Trophy className="h-3.5 w-3.5" />
                  <span>Pantalla de Victoria</span>
                </button>
              )}
              {props.onExternalStepRound && !liveFinished && (
                <button
                  type="button"
                  disabled={Boolean(props.externalTimeoutPrompt)}
                  onClick={props.onExternalStepRound}
                  className="inline-flex items-center gap-1 rounded-md border border-line-strong bg-elevated px-2.5 py-1.5 font-mono text-[11px] font-semibold text-ink hover:bg-canvas transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                  <span>+1 Ronda</span>
                </button>
              )}
              {props.onExternalToggleAutoPlay && !liveFinished && (
                <button
                  type="button"
                  disabled={Boolean(props.externalTimeoutPrompt)}
                  onClick={props.onExternalToggleAutoPlay}
                  className="inline-flex items-center gap-1 rounded-md bg-vct px-2.5 py-1.5 font-mono text-[11px] font-semibold text-white hover:bg-vct-hover transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  {isAutoPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>{isAutoPlaying ? "Pausar" : "Auto-Play"}</span>
                </button>
              )}
              {props.onExternalClose ? (
                <button
                  type="button"
                  onClick={props.onExternalClose}
                  className="inline-flex items-center gap-1 rounded-md border border-line-strong bg-elevated px-2.5 py-1.5 font-mono text-[11px] font-semibold text-ink-secondary hover:text-ink transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Volver a mi Club</span>
                </button>
              ) : storeIsExternal ? (
                <button
                  type="button"
                  onClick={() => setActiveSection("torneo")}
                  className="inline-flex items-center gap-1 rounded-md border border-line-strong bg-elevated px-2.5 py-1.5 font-mono text-[11px] font-semibold text-ink-secondary hover:text-ink transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Volver al Torneo</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* 1V1 APERTURA + FULL 7-CARD VETO BOARD */}
      {veto && (
        <section className="rounded-xl border border-line bg-surface p-3.5 space-y-3">
          {duel && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-canvas/70 px-3 py-2 font-mono text-[11px]">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="rounded border border-warn/50 bg-warn/15 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-warn shrink-0">
                  1V1 APERTURA
                </span>
                <span className="text-ink-secondary">
                  DT <b className="text-ink">{coachA.n}</b> asigna a{" "}
                  <b style={{ color: "var(--team-a)" }}>{duel.repLeft.n}</b>{" "}
                  <span className="text-ink-muted">({duel.reasonLeft})</span> vs DT{" "}
                  <b className="text-ink">{coachB.n}</b> asigna a{" "}
                  <b style={{ color: "var(--team-b)" }}>{duel.repRight.n}</b>{" "}
                  <span className="text-ink-muted">({duel.reasonRight})</span>
                </span>
              </div>
              <div className="text-[11px] text-ink font-semibold">
                Victoria: {duel.winnerPlayer.n} ({duel.score1v1[0]}-{duel.score1v1[1]}) ·{" "}
                <span className="text-ink-secondary font-normal">
                  {duel.winnerTeamName} toma {duel.chosenRole} (A: {duel.teamA.name} / B:{" "}
                  {duel.teamB.name})
                </span>
              </div>
            </div>
          )}

          {veto.steps.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              {veto.steps.map((st, idx) => {
                const isBan = st.type === "ban";
                const isDec = st.type === "decider";
                const topRailCls = isBan
                  ? "border-t-line-strong"
                  : isDec
                    ? "border-t-warn"
                    : "border-t-win";
                const tagCls = isBan
                  ? "bg-loss/15 text-loss border-loss/35"
                  : isDec
                    ? "bg-warn/15 text-warn border-warn/40"
                    : "bg-win/15 text-win border-win/40";

                return (
                  <div
                    key={`${st.mapName}-${idx}`}
                    className={`rounded-lg border border-line border-t-2 ${topRailCls} bg-canvas/50 px-2.5 py-2 flex flex-col justify-between gap-1.5 min-w-0`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="font-mono text-[9.5px] uppercase text-ink-muted leading-tight truncate">
                        {st.step}. {st.actor.replace(/^\d+\.\s*/, "")}
                      </span>
                      <span
                        className={`rounded border px-1 py-0.5 font-mono text-[8.5px] font-bold uppercase shrink-0 leading-none ${tagCls}`}
                      >
                        {isDec ? "DEC" : st.type.toUpperCase()}
                      </span>
                    </div>

                    <div
                      className={`font-display-vct text-lg font-bold uppercase tracking-wide leading-none ${
                        isBan ? "line-through text-ink-muted" : "text-ink"
                      }`}
                    >
                      {st.mapName}
                    </div>

                    <div className="font-mono text-[9.5px] leading-snug text-ink-muted">
                      {st.detail}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SERIES / MAP NAVIGATION TABS */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2">
        {series.format > 1 && (
          <button
            type="button"
            disabled={!liveFinished}
            onClick={() => selectTab("SERIES")}
            className={`rounded-md px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wide transition-colors cursor-pointer disabled:opacity-35 ${
              activeTab === "SERIES"
                ? "bg-elevated text-ink border border-line-strong"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            GLOBAL SERIE BO{series.format} [{liveSeriesWins[0]}-{liveSeriesWins[1]}]
          </button>
        )}
        {series.maps.map((m, idx) => {
          const maxVisibleIdx = liveFinished
            ? series.maps.length - 1
            : Math.max(liveMapIdx, revealedMaps - 1);
          if (!liveFinished && idx > maxVisibleIdx) return null;
          const locked = !liveFinished && idx > liveMapIdx;
          const isAct = activeTab === idx;
          const mapConcluded =
            liveFinished || idx < liveMapIdx || (idx === liveMapIdx && liveShown >= m.rounds.length);
          const mapWinnerIdx: 0 | 1 | null = mapConcluded
            ? m.sc[0] >= m.sc[1]
              ? 0
              : 1
            : null;
          const winnerColor =
            mapWinnerIdx === 0 ? "var(--team-a)" : mapWinnerIdx === 1 ? "var(--team-b)" : null;
          const winnerName =
            mapWinnerIdx !== null ? m.teams[mapWinnerIdx]?.name : undefined;

          let statusLabel = "PENDIENTE";
          if (mapConcluded) {
            statusLabel = `${m.sc[0]}-${m.sc[1]}`;
          } else if (idx === liveMapIdx) {
            let s0 = 0;
            let s1 = 0;
            for (let i = 0; i < liveShown; i++) {
              if (m.rounds[i]?.win === 0) s0++;
              else s1++;
            }
            statusLabel = `${s0}-${s1} · R${liveShown}`;
          }

          const hasPendingTimeoutHere = Boolean(
            props.externalTimeoutPrompt && props.externalTimeoutPrompt.mapIdx === idx
          );
          const isLiveNowHere = !liveFinished && !mapConcluded && idx === liveMapIdx;

          return (
            <button
              key={`${m.mapName}-${idx}`}
              type="button"
              disabled={locked}
              onClick={() => selectTab(idx)}
              title={
                hasPendingTimeoutHere
                  ? `Pausa táctica activa en Mapa ${idx + 1} (${m.mapName})`
                  : winnerName
                    ? `Mapa finalizado · Ganado por ${winnerName}`
                    : undefined
              }
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-mono text-[11px] font-semibold uppercase transition-colors cursor-pointer disabled:opacity-35 ${
                isAct
                  ? hasPendingTimeoutHere
                    ? "bg-purple-tac/15 text-ink border border-purple-tac/60"
                    : "bg-elevated text-ink border border-line-strong"
                  : hasPendingTimeoutHere
                    ? "border border-purple-tac/45 bg-purple-tac/10 text-purple-tac hover:text-ink"
                    : "text-ink-muted hover:text-ink"
              }`}
            >
              {winnerColor && (
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-1.5 rounded-[2px] shrink-0"
                  style={{ backgroundColor: winnerColor }}
                />
              )}
              <span>
                M{idx + 1} · {m.mapName} <span className="opacity-75">({statusLabel})</span>
              </span>
              {hasPendingTimeoutHere ? (
                <span className="rounded bg-purple-tac/25 px-1 py-0.5 text-[9px] font-bold tracking-wider text-purple-tac leading-none">
                  PAUSA
                </span>
              ) : mapConcluded && !liveFinished ? (
                <span className="rounded bg-canvas/80 px-1 py-0.5 text-[9px] font-semibold tracking-wider text-ink-muted leading-none">
                  FIN
                </span>
              ) : isLiveNowHere ? (
                <span className="rounded bg-vct/20 px-1 py-0.5 text-[9px] font-bold tracking-wider text-vct leading-none">
                  VIVO
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* LIVE VCT RECORD BREAK / CHASE BROADCAST RIBBON (SPOILER-FREE) */}
      {visibleRecordAlerts.length > 0 && (
        <div className="space-y-1.5">
          {visibleRecordAlerts.map((alert) => (
            <div
              key={alert.eventId}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warn/55 bg-warn/10 px-4 py-2.5"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Award className="h-4 w-4 text-warn shrink-0" />
                <div className="min-w-0">
                  <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-warn">
                    {alert.kind === "tied"
                      ? "IGUALA EL RÉCORD HISTÓRICO VCT"
                      : "¡RÉCORD HISTÓRICO VCT ROTO!"}
                    {alert.mapName ? ` · ${alert.mapName}` : ""}
                  </div>
                  <div className="text-xs sm:text-sm font-semibold text-ink truncate">
                    {alert.holderName}
                    {alert.holderClub && alert.holderClub !== alert.holderName ? ` (${alert.holderClub})` : ""} ·{" "}
                    <span className="text-ink-secondary font-normal">{alert.recordLabel}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3 font-mono text-xs tabular-nums shrink-0">
                <span className="text-ink-muted">
                  Antes: <b className="text-ink-secondary">{formatRecordValue(alert.recordId, alert.oldValue)}</b>
                  {alert.dethronedLabel ? ` (${alert.dethronedLabel})` : ""}
                </span>
                <span className="text-warn font-bold text-sm">
                  {formatRecordValue(alert.recordId, alert.newValue)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {liveRecordChase && visibleRecordAlerts.length === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-vct/45 bg-vct/10 px-4 py-2 font-mono text-xs tabular-nums">
          <div className="flex items-center gap-2 min-w-0">
            <Flame className="h-3.5 w-3.5 text-vct shrink-0" />
            <span className="font-bold uppercase tracking-wider text-vct">A TIRO DE RÉCORD VCT</span>
            <span className="text-ink truncate">
              <b>{liveRecordChase.holderName}</b>
              {liveRecordChase.holderClub && liveRecordChase.holderClub !== liveRecordChase.holderName
                ? ` (${liveRecordChase.holderClub})`
                : ""}{" "}
              · {liveRecordChase.recordLabel}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-bold text-ink">
              {liveRecordChase.currentValue} / {liveRecordChase.targetValue} {liveRecordChase.unit}
            </span>
            <span className="text-vct font-semibold">
              (a {liveRecordChase.remainingToBreak} de romperlo)
            </span>
          </div>
        </div>
      )}

      {/* BROADCAST SCOREBOARD HUD */}
      <section
        className="relative rounded-xl border bg-surface overflow-hidden"
        style={{
          borderColor: broadcastMeta.isMajorStage
            ? `color-mix(in srgb, ${broadcastMeta.accentColor} 35%, var(--line))`
            : "var(--line)"
        }}
      >
        <MapBackdrop
          mapName={
            isSeriesView
              ? series.maps[series.maps.length - 1]?.mapName
              : activeMap.mapName
          }
          intensity="hud"
        />

        <div
          className="relative z-10 h-[3px] w-full"
          style={{
            background: broadcastMeta.accentSecondary
              ? `linear-gradient(90deg, ${broadcastMeta.accentColor}, ${broadcastMeta.accentSecondary})`
              : broadcastMeta.accentColor
          }}
        />

        <div className="relative z-10 grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-4 px-5 py-5">
          {/* Team A */}
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-14 w-14 items-center justify-center rounded-lg border border-line bg-elevated/70 p-2 shrink-0">
              <TeamLogo teamName={teamAName} className="h-10 w-10" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                {metaA?.reg || "VCT"}
              </div>
              <div
                className="font-display-vct text-2xl sm:text-3xl font-bold tracking-wide uppercase truncate leading-none mt-0.5"
                style={{ color: "var(--team-a)" }}
              >
                {teamAName}
              </div>
              <div className="mt-1.5 font-mono text-[11px] text-ink-secondary truncate">
                DT <b className="text-ink">{coachA.n}</b> · MAC {coachA.macro} · ADP {coachA.adapt}
              </div>
            </div>
          </div>

          {/* Center Score */}
          <div className="text-center px-4">
            {/* Compact Competition + Phase Readout (visible on scroll / screenshots) */}
            <div className="mb-1.5 flex flex-wrap items-center justify-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.12em]">
              {broadcastMeta.isMajorStage && (
                <Trophy
                  className="h-3 w-3 shrink-0"
                  style={{ color: broadcastMeta.accentColor }}
                />
              )}
              <span style={{ color: broadcastMeta.accentColor }}>
                {broadcastMeta.tournamentName}
              </span>
              {broadcastMeta.phaseName && (
                <>
                  <span className="text-ink-muted" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-ink-secondary">{broadcastMeta.phaseName}</span>
                </>
              )}
            </div>

            <div className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-ink-muted tabular-nums">
              {isSeriesView
                ? `SERIE ${broadcastMeta.formatLabel} · RESULTADO FINAL`
                : `${
                    liveFinished
                      ? `MAPA ${activeMapIdx + 1}/${series.maps.length}`
                      : `MAPA ${activeMapIdx + 1} · ${broadcastMeta.formatLabel}`
                  }: ${activeMap.mapName} (PICK: ${activeMap.pickedBy}) · SERIE [${liveSeriesWins[0]}-${liveSeriesWins[1]}] · ${
                    isMapDone ? "FINAL" : `VIVO R${shownRounds}`
                  }`}
            </div>

            <div className="mt-2 flex items-center justify-center gap-4 font-display-vct text-5xl sm:text-6xl font-bold leading-none tabular-nums">
              <span style={{ color: "var(--team-a)" }}>{mapScore[0]}</span>
              <span className="text-ink-muted text-3xl">:</span>
              <span style={{ color: "var(--team-b)" }}>{mapScore[1]}</span>
            </div>

            <div className="mt-2 font-mono text-[11px] text-ink-secondary">
              {isSeriesView
                ? series.maps.map((m) => `${m.mapName} ${m.sc[0]}-${m.sc[1]}`).join(" · ")
                : getHalfSplits(activeMap, shownRounds)}
            </div>

            {!isSeriesView &&
              visibleRounds[visibleRounds.length - 1]?.activeDirectiveLabel && (
                <div className="mt-1.5 inline-flex items-center gap-1.5 rounded border border-purple-tac/45 bg-purple-tac/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-purple-tac">
                  DIRECTIVA ACTIVA ·{" "}
                  {visibleRounds[visibleRounds.length - 1]?.activeDirectiveLabel}
                </div>
              )}
          </div>

          {/* Team B */}
          <div className="flex items-center justify-end gap-3.5 min-w-0 text-right">
            <div className="min-w-0">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                {metaB?.reg || "VCT"}
              </div>
              <div
                className="font-display-vct text-2xl sm:text-3xl font-bold tracking-wide uppercase truncate leading-none mt-0.5"
                style={{ color: "var(--team-b)" }}
              >
                {teamBName}
              </div>
              <div className="mt-1.5 font-mono text-[11px] text-ink-secondary truncate">
                MAC {coachB.macro} · ADP {coachB.adapt} · DT <b className="text-ink">{coachB.n}</b>
              </div>
            </div>
            <div className="flex h-14 w-14 items-center justify-center rounded-lg border border-line bg-elevated/70 p-2 shrink-0">
              <TeamLogo teamName={teamBName} className="h-10 w-10" />
            </div>
          </div>
        </div>
      </section>

      {/* LIVE HEAD COACH TACTICAL TIMEOUT BRIEFING (aislado estrictamente al mapa en pausa) */}
      {props.externalTimeoutPrompt &&
        props.onExternalChooseDirective &&
        props.onExternalAutoDirective &&
        (!isSeriesView && activeMapIdx === props.externalTimeoutPrompt.mapIdx ? (
          (() => {
            const timeoutMap = series.maps[props.externalTimeoutPrompt.mapIdx];
            const roundIdx = Math.max(0, props.externalTimeoutPrompt.roundNum - 1);
            const currentEcon = timeoutMap?.rounds[roundIdx]?.econ ?? null;
            const previousEcon =
              roundIdx > 0 ? (timeoutMap?.rounds[roundIdx - 1]?.econ ?? null) : null;
            return (
              <CoachTimeoutPanel
                prompt={props.externalTimeoutPrompt}
                onChooseDirective={props.onExternalChooseDirective}
                onAutoDecide={props.onExternalAutoDirective}
                mapName={timeoutMap?.mapName || activeMap.mapName}
                teamAName={teamAName}
                teamBName={teamBName}
                teamACode={metaA?.code}
                teamBCode={metaB?.code}
                currentEcon={currentEcon}
                previousEcon={previousEcon}
              />
            );
          })()
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-purple-tac/45 bg-purple-tac/10 px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-secondary">
              <span className="rounded border border-purple-tac/50 bg-purple-tac/20 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-purple-tac">
                PAUSA EN M{props.externalTimeoutPrompt.mapIdx + 1}
              </span>
              <span>
                DT <b className="text-ink">{props.externalTimeoutPrompt.coachName}</b> espera tu decisión en{" "}
                <b className="text-ink">
                  M{props.externalTimeoutPrompt.mapIdx + 1} ·{" "}
                  {props.externalTimeoutPrompt.mapName ||
                    series.maps[props.externalTimeoutPrompt.mapIdx]?.mapName ||
                    "Mapa en vivo"}
                </b>{" "}
                (R{props.externalTimeoutPrompt.roundNum}).{" "}
                {!isSeriesView && activeMapIdx < props.externalTimeoutPrompt.mapIdx
                  ? `Estás consultando el mapa finalizado M${activeMapIdx + 1} (${activeMap.mapName}).`
                  : ""}
              </span>
            </div>
            <button
              type="button"
              onClick={() => selectTab(props.externalTimeoutPrompt!.mapIdx)}
              className="inline-flex items-center gap-1.5 rounded-md border border-purple-tac/60 bg-purple-tac/20 px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wide text-purple-tac hover:bg-purple-tac/30 transition-colors cursor-pointer shrink-0"
            >
              <span>Volver a M{props.externalTimeoutPrompt.mapIdx + 1} en vivo →</span>
            </button>
          </div>
        ))}

      {/* FULL COMPOSITION SIDE CARDS (Single Map View) */}
      {!isSeriesView && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {activeMap.teams.map((t, ti) => {
            const colVar = ti === 0 ? "var(--team-a)" : "var(--team-b)";
            const comp = t.comp;
            return (
              <section
                key={t.name}
                className="rounded-xl border border-line bg-surface p-3.5 space-y-3"
              >
                {/* Header */}
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-line">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: colVar }}
                    />
                    <span
                      className="font-display-vct text-lg font-bold uppercase tracking-wide truncate"
                      style={{ color: colVar }}
                    >
                      {t.name}
                    </span>
                    <span className="font-mono text-[10px] text-ink-muted truncate">
                      · {comp.archetype}
                    </span>
                  </div>
                  <span className="rounded border border-line-strong bg-elevated px-2 py-0.5 font-mono text-[11px] font-bold text-ink shrink-0">
                    COMP <span className="text-warn">{comp.compScore}</span>
                  </span>
                </div>

                {/* Synergy & Balance Tags */}
                {comp.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {comp.tags.map((tag, i) => {
                      const kind = classifyCompTag(tag, comp.warnings);
                      const tagCls =
                        kind === "warn"
                          ? "border-loss/45 bg-loss/10 text-loss"
                          : kind === "ok"
                            ? "border-win/45 bg-win/10 text-win"
                            : "border-line-strong bg-elevated text-ink-secondary";
                      return (
                        <span
                          key={`${tag}-${i}`}
                          className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${tagCls}`}
                        >
                          {tag}
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* 5 Agent Chips with RoleIcon + OP / M badges */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {comp.assignments.map((a) => (
                    <div
                      key={a.playerName}
                      className="rounded-lg border border-line bg-canvas/60 px-2 py-2 min-w-0"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1 min-w-0">
                          <RoleIcon roleStr={a.role} className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate text-[11.5px] font-bold text-ink">
                            {a.agent}
                          </span>
                        </div>
                        {a.hushMastery >= 0.9 && (
                          <span
                            title="Maestría Hush"
                            className="rounded border border-purple-tac/50 bg-purple-tac/15 px-1 font-mono text-[8.5px] font-bold text-purple-tac shrink-0"
                          >
                            M
                          </span>
                        )}
                        {a.isOpBoost && (
                          <span
                            title="Especialista Operator"
                            className="rounded border border-warn/50 bg-warn/15 px-1 font-mono text-[8.5px] font-bold text-warn shrink-0"
                          >
                            OP
                          </span>
                        )}
                      </div>
                      <div className="mt-1 truncate font-mono text-[10px] text-ink-muted">
                        {a.playerName}
                      </div>
                    </div>
                  ))}
                </div>

                {/* 5 Tactical Axis Bonus Pills */}
                <div className="grid grid-cols-5 gap-1.5">
                  {AXIS_LABELS.map(({ key, label }) => {
                    const val = comp.bonuses[key] ?? 0;
                    const pct = (val * 100).toFixed(1);
                    const cls =
                      val > 0.0005
                        ? "border-win/40 bg-win/10 text-win"
                        : val < -0.0005
                          ? "border-loss/40 bg-loss/10 text-loss"
                          : "border-line bg-elevated/60 text-ink-muted";
                    return (
                      <div
                        key={key}
                        className={`rounded border px-1.5 py-1 text-center font-mono text-[10px] font-semibold ${cls}`}
                      >
                        {label} {val > 0 ? `+${pct}%` : `${pct}%`}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* MAIN 2-COLUMN BROADCAST BODY */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_410px] gap-5 items-start">
        {/* LEFT COLUMN: Halftime Round Timeline, Boxscores, StorySummary */}
        <div className="space-y-4 min-w-0">
          {/* Halftime-Split Round Timeline */}
          {!isSeriesView && visibleRounds.length > 0 && (
            <section className="rounded-xl border border-line bg-surface p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  Línea de Tiempo por Mitades (clic para inspeccionar en Visor 2D)
                </span>
                <div className="flex items-center gap-3 font-mono text-[10px] text-ink-muted">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-warn" /> Clutch/Ace
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-purple-tac" /> Timeout
                  </span>
                  <span className="text-ink font-semibold">Activa: R{selectedRound}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-start gap-4">
                {timelineGroups.map((g, gi) => (
                  <div
                    key={g.label}
                    className={`space-y-1.5 ${gi > 0 ? "pl-3 border-l border-line-strong" : ""}`}
                  >
                    <div className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-ink-muted">
                      {g.label}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {g.rounds.map((r) => {
                        const isSel = selectedRound === r.n;
                        const winCol = r.win === 0 ? "var(--team-a)" : "var(--team-b)";
                        const hasClutchOrAce =
                          r.hl.some((h) => h.t === "ace" || h.t === "cl") || Boolean(r.cl?.won);
                        const hasTimeout = r.timeouts.length > 0;
                        return (
                          <button
                            key={r.n}
                            type="button"
                            onClick={() => jumpToRound(r.n)}
                            title={`R${r.n} · ${activeMap.teams[r.win].name} (${r.econ[0]} vs ${r.econ[1]})`}
                            className={`relative h-7 w-7 rounded font-mono text-[10.5px] font-bold transition-all cursor-pointer border ${
                              isSel
                                ? "ring-2 ring-ink scale-105"
                                : hasClutchOrAce
                                  ? "border-warn"
                                  : "border-transparent hover:opacity-90"
                            }`}
                            style={{
                              backgroundColor: `color-mix(in srgb, ${winCol} 22%, transparent)`,
                              color: winCol
                            }}
                          >
                            {r.n}
                            {hasClutchOrAce && (
                              <span className="absolute -bottom-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-warn" />
                            )}
                            {hasTimeout && (
                              <span className="absolute -top-0.5 -left-0.5 h-1.5 w-1.5 rounded-full bg-purple-tac" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Boxscores */}
          <PlayerBoxscoreTable
            teamName={teamAName}
            teamColorVar="var(--team-a)"
            rows={rowsA}
            isSeriesView={isSeriesView}
            showForm={showFormCol}
            mvpName={mvpName}
            highlightPlayerName={props.highlightPlayerName}
          />
          <PlayerBoxscoreTable
            teamName={teamBName}
            teamColorVar="var(--team-b)"
            rows={rowsB}
            isSeriesView={isSeriesView}
            showForm={showFormCol}
            mvpName={mvpName}
            highlightPlayerName={props.highlightPlayerName}
          />

          {/* Story Summary */}
          <StorySummary
            series={series}
            activeTab={activeTab}
            shownRounds={shownRounds}
            liveFinished={liveFinished}
            revealedMaps={revealedMaps}
            selectedRound={selectedRound}
            onSelectRound={jumpToRound}
          />
        </div>

        {/* RIGHT COLUMN: 2D Radar + Key Highlights + Full Killfeed Round Log */}
        <aside className="space-y-4">
          <Radar2DCanvas
            match={activeMap}
            shownRounds={Math.max(0, shownRounds)}
            selectedRound={selectedRound}
            onSelectRound={jumpToRound}
          />

          {/* REGISTRO DE JUGADAS CLAVE */}
          <section className="rounded-xl border border-line bg-surface overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5 bg-elevated/40">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                Registro de Jugadas Clave
              </span>
              <span className="font-mono text-[10px] font-semibold text-ink-secondary">
                {highlights.length} EVENTOS
              </span>
            </div>

            {highlights.length === 0 ? (
              <div className="px-3.5 py-4 font-mono text-[11px] text-ink-muted text-center">
                Sin jugadas destacadas en las rondas reveladas.
              </div>
            ) : (
              <div className="max-h-[360px] overflow-y-auto p-2.5 space-y-2">
                {highlights.map((h, i) => {
                  const meta = HL_META[h.t] || HL_META.mk;
                  const isSel = selectedRound === h.r;
                  return (
                    <button
                      key={`${h.r}-${h.t}-${i}`}
                      type="button"
                      onClick={() => jumpToRound(h.r)}
                      className={`w-full rounded-lg border border-line border-l-2 ${meta.borderCls} bg-canvas/70 px-3 py-2.5 text-left transition-colors hover:bg-elevated/80 cursor-pointer ${
                        isSel ? "ring-1 ring-line-strong bg-elevated/70" : ""
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider leading-none ${meta.badgeCls}`}
                        >
                          {meta.label}
                        </span>
                        <span
                          className="font-mono text-[10px] font-bold shrink-0"
                          style={{
                            color: h.teamIdx === 0 ? "var(--team-a)" : "var(--team-b)"
                          }}
                        >
                          M{activeMapIdx + 1} · R{h.r}
                        </span>
                      </div>
                      <p className="m-0 text-[12px] leading-snug text-ink font-medium whitespace-normal break-words">
                        {h.x}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* LOG DE RONDAS CON KILLFEED DETALLADO */}
          {visibleRounds.length > 0 && (
            <section className="rounded-xl border border-line bg-surface overflow-hidden">
              <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5 bg-elevated/40">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  Log de Rondas ({activeMap.mapName})
                </span>
                <span className="font-mono text-[10px] font-semibold text-ink-secondary tabular-nums">
                  {isMapDone
                    ? `${visibleRounds.length} / ${activeMap.rounds.length} RND`
                    : `${visibleRounds.length} RND`}
                </span>
              </div>

              <div className="max-h-[420px] overflow-y-auto divide-y divide-line">
                {visibleRounds
                  .slice()
                  .reverse()
                  .map((r) => {
                    const winCol = r.win === 0 ? "var(--team-a)" : "var(--team-b)";
                    const isOpen = expandedRound === r.n;
                    const isSel = selectedRound === r.n;

                    return (
                      <div key={r.n} className={isSel ? "bg-elevated/40" : ""}>
                        <button
                          type="button"
                          onClick={() => {
                            if (isSeriesView) selectTab(0);
                            setSelectedRound(r.n);
                            setExpandedRound(isOpen ? null : r.n);
                          }}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-elevated/60 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0 font-mono text-[11px]">
                            {isOpen ? (
                              <ChevronDown className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                            )}
                            <span className="font-bold text-ink">R{r.n}</span>
                            <span className="text-ink-muted text-[10px]">
                              [{r.before[0]}-{r.before[1]}]
                            </span>
                            <span className="font-bold truncate" style={{ color: winCol }}>
                              {activeMap.teams[r.win].name}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 font-mono">
                            <span className="rounded border border-line bg-canvas px-1.5 py-0.5 text-[9.5px] text-ink-secondary">
                              {r.econ[0]} vs {r.econ[1]}
                            </span>
                            <span className="text-[11px] font-bold text-ink">
                              {r.score[0]}-{r.score[1]}
                            </span>
                          </div>
                        </button>

                        {isOpen && (
                          <div className="px-3.5 pb-3 pt-1 space-y-1.5 bg-canvas/55 border-t border-line/60 font-mono text-[11px]">
                            {r.timeouts.map((to, ti) => (
                              <div
                                key={ti}
                                className="rounded border border-purple-tac/40 bg-purple-tac/10 px-2 py-1 text-[10.5px] text-purple-tac"
                              >
                                Timeout táctico: DT {to.coach} ({to.team})
                                {to.directiveTitle ? ` · "${to.directiveTitle}"` : ""}
                              </div>
                            ))}

                            {r.ev.length === 0 ? (
                              <div className="text-[10.5px] text-ink-muted">
                                Ronda resuelta por objetivo / tiempo.
                              </div>
                            ) : (
                              <div className="space-y-1">
                                {r.ev.map((ev, ei) => {
                                  const killer = activeMapStatsMap[ev.k];
                                  const victim = activeMapStatsMap[ev.v];
                                  const assist = ev.as ? activeMapStatsMap[ev.as] : null;
                                  const kCol =
                                    killer?.ti === 0 ? "var(--team-a)" : "var(--team-b)";
                                  const vCol =
                                    victim?.ti === 0 ? "var(--team-a)" : "var(--team-b)";
                                  const revivesAfter = (r.revives || []).filter(
                                    (rv) => rv.afterEventIdx === ei + 1
                                  );

                                  return (
                                    <div key={ei} className="space-y-1">
                                      <div className="flex items-center justify-between gap-2 rounded bg-surface/80 px-2 py-1 text-[10.5px]">
                                        <div className="flex flex-wrap items-center gap-1 min-w-0">
                                          <span className="font-bold" style={{ color: kCol }}>
                                            {killer?.u.p.n || ev.k}
                                          </span>
                                          {assist && (
                                            <span className="text-ink-muted text-[9.5px]">
                                              (+{assist.u.p.n})
                                            </span>
                                          )}
                                          <span className="text-ink-muted">→</span>
                                          <span className="font-semibold" style={{ color: vCol }}>
                                            {victim?.u.p.n || ev.v}
                                          </span>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                          {ev.fb && (
                                            <span className="rounded border border-warn/45 bg-warn/15 px-1 text-[9px] font-bold text-warn">
                                              FB
                                            </span>
                                          )}
                                          {ev.tr && (
                                            <span className="rounded border border-cyan-tac/45 bg-cyan-tac/15 px-1 text-[9px] font-bold text-cyan-tac">
                                              TR
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      {revivesAfter.map((rv, rvi) => {
                                        const caster = activeMapStatsMap[rv.casterId];
                                        const target = activeMapStatsMap[rv.targetId];
                                        const isClove = rv.type === "CLOVE_ULT";
                                        return (
                                          <div
                                            key={`rv-${ei}-${rvi}`}
                                            className={`flex items-center justify-between gap-2 rounded border px-2 py-1 text-[10px] ${
                                              isClove
                                                ? "border-purple-500/40 bg-purple-500/10 text-purple-300"
                                                : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                                            }`}
                                          >
                                            <span className="truncate">
                                              {isClove
                                                ? `ULT CLOVE · ${target?.u.p.n || rv.targetId} se autorevive (${rv.succeeded ? "completó kill/asist." : "expiró sin kill/asist."})`
                                                : `ULT SAGE · ${caster?.u.p.n || "Sage"} revive a ${target?.u.p.n || rv.targetId}`}
                                            </span>
                                            <span className="rounded border border-current/35 px-1 text-[8.5px] font-bold shrink-0">
                                              {isClove ? "NO ME MUERO" : "RESURRECCIÓN"}
                                            </span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </section>
          )}
        </aside>
      </div>

      {/* Share & Export PNG Bar */}
      {liveFinished && props.showShareBar !== false && <ShareBar series={series} />}

      {/* Official VCT Series Victory Overlay Modal */}
      {showVictoryModal && liveFinished && (
        <SeriesVictoryModal
          series={series}
          meta={broadcastMeta}
          teamMeta={teamMeta}
          onInspectStats={() => setShowVictoryModal(false)}
          onReturnAction={
            props.onExternalClose
              ? () => {
                  setShowVictoryModal(false);
                  props.onExternalClose?.();
                }
              : storeIsExternal
                ? () => {
                    setShowVictoryModal(false);
                    setActiveSection("torneo");
                  }
                : undefined
          }
          returnLabel={props.onExternalClose ? "Volver a mi Club" : "Volver al Torneo"}
        />
      )}
    </div>
  );
}

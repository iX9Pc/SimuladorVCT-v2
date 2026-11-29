import { ChevronDown, ChevronUp } from "lucide-react";
import { useMemo, useState } from "react";
import {
  ALL_MAPS,
  getPlayerAgents,
  getPrimaryRoleFromStr,
  getTeamOvr,
  scoreTeamOnMap
} from "../../core/index.ts";
import type { MapName, Player, TeamInput } from "../../core/index.ts";
import { AgentIcon } from "../../components/AgentIcon.tsx";
import { RoleIcon } from "../../components/RoleIcon.tsx";
import { useDbStore } from "../../stores/useDbStore.ts";
import { useMatchStore } from "../../stores/useMatchStore.ts";

function PlayerRadarSvg({ player, color }: { player: Player; color: string }) {
  const axes = [
    { label: "AIM", val: player.aim },
    { label: "FD", val: player.fd },
    { label: "CLU", val: player.clutch },
    { label: "ENT", val: player.entry },
    { label: "UTI", val: player.util }
  ];
  const cx = 60;
  const cy = 58;
  const maxR = 38;

  const pt = (i: number, pct: number) => {
    const angle = -Math.PI / 2 + (i * Math.PI * 2) / axes.length;
    const r = maxR * pct;
    return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r] as const;
  };

  const polyPts = axes
    .map((a, i) => {
      const pct = Math.max(0.25, Math.min(1, (a.val - 55) / 44));
      const [x, y] = pt(i, pct);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const outerPts = axes
    .map((_, i) => {
      const [x, y] = pt(i, 1);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const midPts = axes
    .map((_, i) => {
      const [x, y] = pt(i, 0.55);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg viewBox="0 0 120 116" className="w-24 h-24 mx-auto">
      <polygon points={outerPts} fill="none" stroke="var(--border-strong)" strokeWidth="0.9" />
      <polygon points={midPts} fill="none" stroke="var(--border-subtle)" strokeWidth="0.8" />
      {axes.map((a, i) => {
        const [x, y] = pt(i, 1);
        const [lx, ly] = pt(i, 1.24);
        return (
          <g key={a.label}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke="var(--border-subtle)" strokeWidth="0.8" />
            <text
              x={lx}
              y={ly + 2.5}
              textAnchor="middle"
              fill="var(--text-muted)"
              fontSize="7.5"
              fontFamily="JetBrains Mono, monospace"
            >
              {a.label}
            </text>
          </g>
        );
      })}
      <polygon
        points={polyPts}
        fill={color}
        fillOpacity="0.22"
        stroke={color}
        strokeWidth="1.5"
      />
    </svg>
  );
}

export function MatchPreview() {
  const [open, setOpen] = useState(false);
  const teamA = useMatchStore((s) => s.teamA);
  const teamB = useMatchStore((s) => s.teamB);
  const getTeamInput = useDbStore((s) => s.getTeamInput);
  const activeMapPool = useDbStore((s) => s.activeMapPool);
  const dataVersion = useDbStore((s) => s.dataVersion);

  const previewData = useMemo(() => {
    void dataVersion;
    const pA = getTeamInput(teamA);
    const pB = getTeamInput(teamB);
    if (!pA || !pB || teamA === teamB) return null;

    const ovrA = getTeamOvr(pA.players, pA.coach);
    const ovrB = getTeamOvr(pB.players, pB.coach);
    const diff = parseFloat(ovrA) - parseFloat(ovrB);
    const probA = Math.max(0.12, Math.min(0.88, 1 / (1 + Math.exp(-diff * 0.24))));
    const pctA = Math.round(probA * 100);
    const pctB = 100 - pctA;

    const mapEdges = activeMapPool.map((m: MapName) => {
      const sA = scoreTeamOnMap(pA, m);
      const sB = scoreTeamOnMap(pB, m);
      return {
        map: m,
        desc: ALL_MAPS[m]?.desc || "",
        diff: Number((sA - sB).toFixed(1)),
        fav: sA >= sB ? teamA : teamB
      };
    });

    const getStarters = (t: TeamInput) => t.players.filter((p) => !p.sub).slice(0, 5);
    const sA = getStarters(pA);
    const sB = getStarters(pB);
    const starA = [...sA].sort((a, b) => b.aim + b.fd - (a.aim + a.fd))[0];
    const starB = [...sB].sort((a, b) => b.aim + b.fd - (a.aim + a.fd))[0];

    return {
      pA,
      pB,
      ovrA,
      ovrB,
      pctA,
      pctB,
      mapEdges,
      sA,
      sB,
      starA,
      starB
    };
  }, [teamA, teamB, getTeamInput, activeMapPool, dataVersion]);

  if (!previewData) return null;

  return (
    <section className="rounded-xl border border-line bg-surface overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left hover:bg-elevated/60 transition-colors cursor-pointer"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
            Previa y Scouting
          </span>
          <span className="text-ink-muted">·</span>
          <span className="text-xs font-medium text-ink">
            <span style={{ color: "var(--team-a)" }}>{teamA}</span> {previewData.pctA}% vs{" "}
            {previewData.pctB}% <span style={{ color: "var(--team-b)" }}>{teamB}</span>
          </span>
          <span className="hidden sm:inline font-mono text-[11px] text-ink-muted">
            · OVR {previewData.ovrA} vs {previewData.ovrB}
          </span>
        </div>

        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-secondary shrink-0">
          {open ? "Ocultar" : "Ver Scouting"}
          {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </span>
      </button>

      {open && (
        <div className="border-t border-line p-4 sm:p-5 space-y-6">
          {/* Win Probability + Key Duel */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between font-mono text-xs">
                <span className="font-semibold" style={{ color: "var(--team-a)" }}>
                  {teamA} ({previewData.pctA}%)
                </span>
                <span className="text-ink-muted text-[10px] uppercase">Probabilidad Modelo</span>
                <span className="font-semibold" style={{ color: "var(--team-b)" }}>
                  ({previewData.pctB}%) {teamB}
                </span>
              </div>
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-elevated">
                <div
                  className="h-full"
                  style={{ width: `${previewData.pctA}%`, backgroundColor: "var(--team-a)" }}
                />
                <div
                  className="h-full"
                  style={{ width: `${previewData.pctB}%`, backgroundColor: "var(--team-b)" }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-ink-secondary font-mono">
                <span>
                  DT {previewData.pA.coach.n} · MAC {previewData.pA.coach.macro} · ADP{" "}
                  {previewData.pA.coach.adapt}
                </span>
                <span>
                  DT {previewData.pB.coach.n} · MAC {previewData.pB.coach.macro} · ADP{" "}
                  {previewData.pB.coach.adapt}
                </span>
              </div>
            </div>

            {previewData.starA && previewData.starB && (
              <div className="flex items-center justify-between rounded-lg border border-line bg-canvas px-4 py-3">
                <div>
                  <div className="font-mono text-[10px] uppercase text-ink-muted">Duelo Clave</div>
                  <div className="text-sm font-bold text-ink mt-0.5">{previewData.starA.n}</div>
                  <div className="font-mono text-[11px] text-ink-secondary">
                    AIM {previewData.starA.aim} · FD {previewData.starA.fd}
                  </div>
                </div>
                <span className="font-mono text-xs font-bold text-ink-muted">VS</span>
                <div className="text-right">
                  <div className="font-mono text-[10px] uppercase text-ink-muted">Apertura</div>
                  <div className="text-sm font-bold text-ink mt-0.5">{previewData.starB.n}</div>
                  <div className="font-mono text-[11px] text-ink-secondary">
                    AIM {previewData.starB.aim} · FD {previewData.starB.fd}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Map Pool Edge */}
          <div>
            <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted mb-2.5">
              Ventaja Estimada por Mapa (Pool Activo)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              {previewData.mapEdges.map((me) => {
                const isA = me.diff >= 0;
                return (
                  <div
                    key={me.map}
                    className="rounded-lg border border-line bg-canvas px-3 py-2 text-center"
                  >
                    <div className="text-xs font-semibold text-ink">{me.map}</div>
                    <div
                      className="font-mono text-[11px] font-bold mt-0.5"
                      style={{ color: isA ? "var(--team-a)" : "var(--team-b)" }}
                    >
                      {isA ? "+" : ""}
                      {me.diff}
                    </div>
                    <div className="truncate font-mono text-[10px] text-ink-muted mt-0.5">
                      {me.fav}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 5-Axis Player Scouting Radars */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {[
              { name: teamA, players: previewData.sA, color: "var(--team-a)" },
              { name: teamB, players: previewData.sB, color: "var(--team-b)" }
            ].map((side) => (
              <div key={side.name} className="space-y-2.5">
                <div className="font-mono text-[11px] font-semibold" style={{ color: side.color }}>
                  {side.name} — Perfiles Titulares
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {side.players.map((p) => {
                    const topAgents = getPlayerAgents(p).slice(0, 3);
                    return (
                    <div
                      key={p.n}
                      className="rounded-lg border border-line bg-canvas px-2 py-2.5 text-center"
                    >
                      <div className="truncate text-xs font-semibold text-ink">{p.n}</div>
                      <div className="mt-0.5 flex items-center justify-center gap-1 text-[10px] text-ink-muted">
                        <RoleIcon roleStr={p.r} className="h-3 w-3" />
                        <span>{getPrimaryRoleFromStr(p.r).slice(0, 4)}</span>
                      </div>
                      <PlayerRadarSvg player={p} color={side.color} />
                      <div className="mt-1 flex items-center justify-center gap-1">
                        {topAgents.map((ag) => (
                          <AgentIcon key={ag} agent={ag} className="h-4 w-4" />
                        ))}
                      </div>
                    </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

import { ArrowLeftRight, BarChart3, Pause, Play, SkipForward } from "lucide-react";
import { useMemo } from "react";
import { getTeamOvr } from "../../core/index.ts";
import type { MapName, SeriesFormat } from "../../core/index.ts";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import { useDbStore } from "../../stores/useDbStore.ts";
import { useMatchStore } from "../../stores/useMatchStore.ts";

export function QuickMatchConsole() {
  const teams = useDbStore((s) => s.teams);
  const teamMeta = useDbStore((s) => s.teamMeta);
  const coaches = useDbStore((s) => s.coaches);
  const activeMapPool = useDbStore((s) => s.activeMapPool);

  const teamA = useMatchStore((s) => s.teamA);
  const teamB = useMatchStore((s) => s.teamB);
  const format = useMatchStore((s) => s.format);
  const mapChoice = useMatchStore((s) => s.mapChoice);
  const isAutoPlaying = useMatchStore((s) => s.isAutoPlaying);
  const errorMsg = useMatchStore((s) => s.errorMsg);
  const monteCarlo = useMatchStore((s) => s.monteCarlo);

  const setTeamA = useMatchStore((s) => s.setTeamA);
  const setTeamB = useMatchStore((s) => s.setTeamB);
  const swapTeams = useMatchStore((s) => s.swapTeams);
  const setFormat = useMatchStore((s) => s.setFormat);
  const setMapChoice = useMatchStore((s) => s.setMapChoice);
  const simulateFull = useMatchStore((s) => s.simulateFull);
  const stepRound = useMatchStore((s) => s.stepRound);
  const toggleAutoPlay = useMatchStore((s) => s.toggleAutoPlay);
  const runMonteCarlo = useMatchStore((s) => s.runMonteCarlo);

  const groupedTeams = useMemo(() => {
    const groups: Record<string, string[]> = { AMERICAS: [], EMEA: [], PACIFIC: [], CHINA: [] };
    for (const name of Object.keys(teams)) {
      const reg = teamMeta[name]?.reg || "AMERICAS";
      if (!groups[reg]) groups[reg] = [];
      groups[reg].push(name);
    }
    return groups;
  }, [teams, teamMeta]);

  const ovrA = useMemo(() => {
    const p = teams[teamA];
    const c = coaches[teamA];
    return p && c ? getTeamOvr(p, c) : "0.0";
  }, [teams, coaches, teamA]);

  const ovrB = useMemo(() => {
    const p = teams[teamB];
    const c = coaches[teamB];
    return p && c ? getTeamOvr(p, c) : "0.0";
  }, [teams, coaches, teamB]);

  const metaA = teamMeta[teamA];
  const metaB = teamMeta[teamB];
  const coachA = coaches[teamA];
  const coachB = coaches[teamB];

  return (
    <section className="rounded-xl border border-line bg-surface">
      {/* Matchup selector bar */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] items-center gap-4 p-4 sm:p-5 border-b border-line">
        {/* Side A */}
        <div className="flex items-center gap-3.5 min-w-0">
          <TeamLogo teamName={teamA} className="h-11 w-11" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                Equipo A · {metaA?.reg || "VCT"} {coachA ? `· DT ${coachA.n}` : ""}
              </span>
              <span className="font-mono text-xs font-bold text-ink">
                OVR <span style={{ color: "var(--team-a)" }}>{ovrA}</span>
              </span>
            </div>
            <select
              aria-label="Seleccionar Equipo A"
              value={teamA}
              onChange={(e) => setTeamA(e.target.value)}
              className="w-full rounded-lg border border-line bg-elevated px-3 py-2 text-sm font-semibold text-ink hover:border-line-strong transition-colors cursor-pointer"
            >
              {Object.entries(groupedTeams).map(([reg, list]) =>
                list.length ? (
                  <optgroup key={reg} label={`VCT ${reg}`}>
                    {list.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </optgroup>
                ) : null
              )}
            </select>
          </div>
        </div>

        {/* Swap button */}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={swapTeams}
            title="Intercambiar lados"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-elevated text-ink-secondary hover:border-line-strong hover:text-ink transition-colors cursor-pointer"
          >
            <ArrowLeftRight className="h-4 w-4" />
          </button>
        </div>

        {/* Side B */}
        <div className="flex items-center gap-3.5 min-w-0">
          <TeamLogo teamName={teamB} className="h-11 w-11" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                Equipo B · {metaB?.reg || "VCT"} {coachB ? `· DT ${coachB.n}` : ""}
              </span>
              <span className="font-mono text-xs font-bold text-ink">
                OVR <span style={{ color: "var(--team-b)" }}>{ovrB}</span>
              </span>
            </div>
            <select
              aria-label="Seleccionar Equipo B"
              value={teamB}
              onChange={(e) => setTeamB(e.target.value)}
              className="w-full rounded-lg border border-line bg-elevated px-3 py-2 text-sm font-semibold text-ink hover:border-line-strong transition-colors cursor-pointer"
            >
              {Object.entries(groupedTeams).map(([reg, list]) =>
                list.length ? (
                  <optgroup key={reg} label={`VCT ${reg}`}>
                    {list.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </optgroup>
                ) : null
              )}
            </select>
          </div>
        </div>
      </div>

      {/* Controls & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
        {/* Format & Map 1 */}
        <div className="flex flex-wrap items-center gap-3">
          <div
            className="inline-flex rounded-lg border border-line bg-canvas p-0.5"
            role="group"
            aria-label="Formato de serie"
          >
            {([1, 3, 5] as SeriesFormat[]).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormat(fmt)}
                className={`rounded-md px-3 py-1 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                  format === fmt
                    ? "bg-elevated text-ink"
                    : "text-ink-muted hover:text-ink-secondary"
                }`}
              >
                BO{fmt}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="map1-select" className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
              Mapa 1
            </label>
            <select
              id="map1-select"
              value={mapChoice}
              onChange={(e) => setMapChoice(e.target.value as MapName | "AUTO")}
              className="rounded-lg border border-line bg-elevated px-2.5 py-1.5 font-mono text-xs text-ink hover:border-line-strong transition-colors cursor-pointer"
            >
              <option value="AUTO">Veto Oficial (Coaches)</option>
              {activeMapPool.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Simulation Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => simulateFull(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-vct px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-vct-hover transition-colors cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Simular Serie</span>
          </button>

          <button
            type="button"
            onClick={stepRound}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-elevated px-3 py-1.5 text-xs font-medium text-ink hover:bg-canvas transition-colors cursor-pointer"
          >
            <SkipForward className="h-3.5 w-3.5" />
            <span>+1 Ronda</span>
          </button>

          <button
            type="button"
            onClick={toggleAutoPlay}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              isAutoPlaying
                ? "border-vct/50 bg-vct/10 text-vct"
                : "border-line-strong bg-elevated text-ink hover:bg-canvas"
            }`}
          >
            {isAutoPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span>Pausar</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                <span>Auto-Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => runMonteCarlo(500)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink-secondary hover:border-line-strong hover:text-ink transition-colors cursor-pointer"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Monte Carlo 500</span>
          </button>
        </div>
      </div>

      {/* Error message */}
      {errorMsg && (
        <div className="border-t border-line bg-loss/10 px-5 py-2.5 text-xs text-loss font-mono">
          {errorMsg}
        </div>
      )}

      {/* Monte Carlo 500 Summary Strip */}
      {monteCarlo && (
        <div className="border-t border-line bg-canvas/50 px-5 py-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-mono">
              <span className="font-semibold text-ink">
                MONTE CARLO ({monteCarlo.n} SERIES BO{monteCarlo.format})
              </span>
            </div>
            <div className="font-mono text-[11px] text-ink-secondary">
              Prom. {monteCarlo.avgMaps} mapas · {monteCarlo.avgRounds} rondas/serie · OT{" "}
              <span className="text-ink font-semibold">{monteCarlo.otRate}%</span>
            </div>
          </div>

          <div className="flex items-center justify-between font-mono text-xs font-bold">
            <span style={{ color: "var(--team-a)" }}>
              {monteCarlo.teamA} · {monteCarlo.pctA}%
            </span>
            <span style={{ color: "var(--team-b)" }}>
              {monteCarlo.pctB}% · {monteCarlo.teamB}
            </span>
          </div>

          <div className="flex h-2 w-full overflow-hidden rounded-full bg-elevated">
            <div
              className="h-full transition-all duration-300"
              style={{ width: `${monteCarlo.pctA}%`, backgroundColor: "var(--team-a)" }}
            />
            <div
              className="h-full transition-all duration-300"
              style={{ width: `${monteCarlo.pctB}%`, backgroundColor: "var(--team-b)" }}
            />
          </div>
        </div>
      )}
    </section>
  );
}

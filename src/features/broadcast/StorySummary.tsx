import type { MatchResult, SeriesResult } from "../../core/index.ts";
import { computeSeriesStats, computeStatsForMatch } from "./stats.ts";

interface StorySummaryProps {
  series: SeriesResult;
  activeTab: number | "SERIES";
  shownRounds: number;
  liveFinished: boolean;
  revealedMaps: number;
  selectedRound?: number;
  onSelectRound?: (roundNum: number) => void;
}

const BUY_SHORT: Record<string, string> = {
  Pistol: "P",
  Full: "F",
  Force: "Fc",
  Eco: "E"
};

function MomentumChart({ mapObj, maxRounds }: { mapObj: MatchResult; maxRounds: number }) {
  const diffs: number[] = [0];
  let acc = 0;
  for (let i = 0; i < maxRounds; i++) {
    const r = mapObj.rounds[i];
    if (!r) break;
    acc += r.win === 0 ? 1 : -1;
    diffs.push(acc);
  }

  const maxAbs = Math.max(4, ...diffs.map((d) => Math.abs(d)));
  const W = 540;
  const H = 128;
  const padX = 16;
  const padY = 14;
  const midY = H / 2;
  const stepX = (W - padX * 2) / Math.max(1, diffs.length - 1);

  const pts = diffs.map((d, i) => {
    const x = padX + i * stepX;
    const y = midY - (d / maxAbs) * (midY - padY);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const lastDiff = diffs[diffs.length - 1];
  const lastX = padX + (diffs.length - 1) * stepX;
  const lastY = midY - (lastDiff / maxAbs) * (midY - padY);
  const strokeCol =
    lastDiff > 0 ? "var(--team-a)" : lastDiff < 0 ? "var(--team-b)" : "var(--text-secondary)";

  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <div className="flex items-center justify-between mb-2">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
          Momentum del Mapa ({mapObj.mapName})
        </span>
        <span className="font-mono text-[11px] text-ink-secondary">
          <span style={{ color: "var(--team-a)" }}>{mapObj.teams[0].name}</span> vs{" "}
          <span style={{ color: "var(--team-b)" }}>{mapObj.teams[1].name}</span>
        </span>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[128px] block">
        <line
          x1={padX}
          y1={midY}
          x2={W - padX}
          y2={midY}
          stroke="var(--border-strong)"
          strokeDasharray="3 4"
          strokeWidth="1"
        />
        {maxRounds >= 12 && (
          <line
            x1={padX + 12 * stepX}
            y1={padY}
            x2={padX + 12 * stepX}
            y2={H - padY}
            stroke="var(--border-subtle)"
            strokeDasharray="2 3"
            strokeWidth="1"
          />
        )}
        <polyline
          fill="none"
          stroke={strokeCol}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={pts.join(" ")}
        />
        <circle cx={lastX} cy={lastY} r="3.5" fill={strokeCol} />
      </svg>
    </div>
  );
}

export function StorySummary({
  series,
  activeTab,
  shownRounds,
  liveFinished,
  revealedMaps,
  selectedRound,
  onSelectRound
}: StorySummaryProps) {
  const isSeriesView = activeTab === "SERIES";
  const mapObj = isSeriesView ? series.maps[0] : series.maps[activeTab] || series.maps[0];
  if (!mapObj) return null;

  const stats = isSeriesView
    ? computeSeriesStats(series, revealedMaps, liveFinished)
    : computeStatsForMatch(mapObj, shownRounds);

  const allStats = Object.values(stats).sort(
    (a, b) => parseFloat(b.rating) - parseFloat(a.rating)
  );
  const mvp = allStats[0];
  const teamAName = mapObj.teams[0].name;
  const teamBName = mapObj.teams[1].name;

  const visibleRounds = !isSeriesView ? mapObj.rounds.slice(0, shownRounds) : [];

  return (
    <div className="space-y-4">
      {/* Editorial MVP Banner */}
      {mvp && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-surface px-4 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-warn">
              {isSeriesView ? "MVP de la Serie" : `MVP · ${mapObj.mapName}`}
            </span>
            <span className="text-ink-muted">·</span>
            <span className="text-sm font-bold text-ink truncate">{mvp.u.p.n}</span>
            <span className="text-xs text-ink-secondary truncate">
              {mvp.ti === 0 ? teamAName : teamBName} · {mvp.agents.join(" / ")}
            </span>
          </div>

          <div className="flex items-center gap-5 font-mono text-xs">
            <div>
              <span className="text-ink-muted mr-1.5">R2.0</span>
              <span className="font-bold text-warn">{mvp.rating}</span>
            </div>
            <div>
              <span className="text-ink-muted mr-1.5">ACS</span>
              <span className="font-semibold text-ink">{mvp.acs}</span>
            </div>
            <div>
              <span className="text-ink-muted mr-1.5">K/D/A</span>
              <span className="font-semibold text-ink">
                {mvp.k}/{mvp.d}/{mvp.a}
              </span>
            </div>
            <div>
              <span className="text-ink-muted mr-1.5">KAST</span>
              <span className="font-semibold text-ink">{mvp.kast}%</span>
            </div>
          </div>
        </div>
      )}

      {/* Momentum + Interactive Economy Matrix on single-map tabs */}
      {!isSeriesView && visibleRounds.length > 0 && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <MomentumChart mapObj={mapObj} maxRounds={shownRounds} />

          <div className="rounded-xl border border-line bg-surface p-4">
            <div className="flex items-center justify-between mb-2.5">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                Matriz de Economía por Ronda
              </span>
              <span className="font-mono text-[10px] text-ink-muted">
                P: Pistol · F: Full · Fc: Force · E: Eco
              </span>
            </div>

            <div className="overflow-x-auto pb-1">
              <div className="inline-flex flex-col gap-1.5 min-w-full">
                {/* Round numbers */}
                <div className="flex gap-1">
                  <div className="w-16 shrink-0 font-mono text-[10px] text-ink-muted">RONDA</div>
                  {visibleRounds.map((r) => (
                    <button
                      key={`rh-${r.n}`}
                      type="button"
                      onClick={() => onSelectRound?.(r.n)}
                      className={`w-7 shrink-0 rounded py-0.5 text-center font-mono text-[10px] transition-colors cursor-pointer ${
                        selectedRound === r.n
                          ? "bg-vct text-white font-bold"
                          : "text-ink-muted hover:text-ink"
                      }`}
                    >
                      {r.n}
                    </button>
                  ))}
                </div>

                {/* Team A buys */}
                <div className="flex items-center gap-1">
                  <div
                    className="w-16 shrink-0 truncate font-mono text-[10px] font-semibold"
                    style={{ color: "var(--team-a)" }}
                  >
                    {teamAName.slice(0, 7)}
                  </div>
                  {visibleRounds.map((r) => {
                    const won = r.win === 0;
                    const buy = BUY_SHORT[r.econ[0]] || r.econ[0].slice(0, 2);
                    return (
                      <button
                        key={`ea-${r.n}`}
                        type="button"
                        onClick={() => onSelectRound?.(r.n)}
                        title={`R${r.n} · ${teamAName}: ${r.econ[0]} (${r.score[0]}-${r.score[1]})`}
                        className={`w-7 h-6 shrink-0 rounded font-mono text-[10px] font-semibold transition-colors cursor-pointer ${
                          selectedRound === r.n ? "ring-1 ring-ink" : ""
                        }`}
                        style={{
                          backgroundColor: won ? "color-mix(in srgb, var(--team-a) 22%, transparent)" : "var(--bg-elevated)",
                          color: won ? "var(--team-a)" : "var(--text-muted)"
                        }}
                      >
                        {buy}
                      </button>
                    );
                  })}
                </div>

                {/* Team B buys */}
                <div className="flex items-center gap-1">
                  <div
                    className="w-16 shrink-0 truncate font-mono text-[10px] font-semibold"
                    style={{ color: "var(--team-b)" }}
                  >
                    {teamBName.slice(0, 7)}
                  </div>
                  {visibleRounds.map((r) => {
                    const won = r.win === 1;
                    const buy = BUY_SHORT[r.econ[1]] || r.econ[1].slice(0, 2);
                    return (
                      <button
                        key={`eb-${r.n}`}
                        type="button"
                        onClick={() => onSelectRound?.(r.n)}
                        title={`R${r.n} · ${teamBName}: ${r.econ[1]} (${r.score[0]}-${r.score[1]})`}
                        className={`w-7 h-6 shrink-0 rounded font-mono text-[10px] font-semibold transition-colors cursor-pointer ${
                          selectedRound === r.n ? "ring-1 ring-ink" : ""
                        }`}
                        style={{
                          backgroundColor: won ? "color-mix(in srgb, var(--team-b) 22%, transparent)" : "var(--bg-elevated)",
                          color: won ? "var(--team-b)" : "var(--text-muted)"
                        }}
                      >
                        {buy}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

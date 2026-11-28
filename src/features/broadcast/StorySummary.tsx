import { useId, useMemo } from "react";
import type { EconType, MatchResult, SeriesResult } from "../../core/index.ts";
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

const BUY_ICON: Record<EconType, string> = {
  Pistol: "P",
  Eco: "E",
  Force: "F",
  Full: "$"
};

function computeWhyWon(mapObj: MatchResult, maxRounds: number): string[] {
  const rounds = mapObj.rounds.slice(0, maxRounds);
  if (rounds.length === 0) return [];

  let s0 = 0;
  let s1 = 0;
  rounds.forEach((r) => {
    if (r.win === 0) s0++;
    else s1++;
  });

  const leader: 0 | 1 = s0 >= s1 ? 0 : 1;
  const loser: 0 | 1 = leader === 0 ? 1 : 0;
  const leaderName = mapObj.teams[leader].name;
  const bullets: string[] = [];

  // 1. Comeback detection
  let acc0 = 0;
  let acc1 = 0;
  let maxDeficit = 0;
  let curStreak = 0;
  let maxStreak = 0;
  let fbWin = 0;
  let fbLoss = 0;
  let ecoWins = 0;
  let clutchWins = 0;

  for (const r of rounds) {
    const deficit = leader === 0 ? acc1 - acc0 : acc0 - acc1;
    if (deficit > maxDeficit) maxDeficit = deficit;

    if (r.win === leader) {
      curStreak++;
      if (curStreak > maxStreak) maxStreak = curStreak;
      if (r.econ[leader] === "Eco" && r.econ[loser] === "Full") ecoWins++;
      if (r.cl && r.cl.won) clutchWins++;
    } else {
      curStreak = 0;
    }

    const fbEv = r.ev.find((e) => e.fb);
    if (fbEv) {
      const killerTeam = Number(fbEv.k.split("-")[0]);
      if (killerTeam === leader) fbWin++;
      else fbLoss++;
    }

    if (r.win === 0) acc0++;
    else acc1++;
  }

  if (maxDeficit >= 4) {
    bullets.push(
      `Remontada de carácter: ${leaderName} levantó una desventaja de ${maxDeficit} rondas en el marcador.`
    );
  }

  const fbDiff = fbWin - fbLoss;
  if (fbDiff >= 4) {
    bullets.push(
      `Control absoluto de aperturas: ${fbWin}-${fbLoss} en First Bloods a favor de ${leaderName}.`
    );
  } else if (fbDiff <= -3) {
    bullets.push(
      `Eficiencia en mid-round: ganó el mapa pese a ceder duelos iniciales (${fbWin}-${fbLoss} en FB).`
    );
  }

  if (maxStreak >= 4) {
    bullets.push(
      `Racha determinante de ${maxStreak} rondas consecutivas para quebrar la economía rival.`
    );
  }

  if (ecoWins > 0) {
    bullets.push(
      `${ecoWins} ronda${ecoWins > 1 ? "s" : ""} Thrifty ganada${ecoWins > 1 ? "s" : ""} en Eco contra Full Buy completo.`
    );
  }

  if (clutchWins >= 2) {
    bullets.push(
      `Temple en situaciones límite: ${clutchWins} clutches 1vX resueltos a favor en momentos clave.`
    );
  }

  if (bullets.length === 0) {
    bullets.push(
      `${leaderName} impuso mayor consistencia en intercambios de baja y gestión económica (${s0}-${s1}).`
    );
  }

  return bullets.slice(0, 4);
}

function DualMomentumChart({
  mapObj,
  maxRounds,
  selectedRound,
  onSelectRound
}: {
  mapObj: MatchResult;
  maxRounds: number;
  selectedRound?: number;
  onSelectRound?: (n: number) => void;
}) {
  const uid = useId().replace(/:/g, "");
  const clipUp = `mom-up-${uid}`;
  const clipDn = `mom-dn-${uid}`;

  const diffs: number[] = [0];
  let acc = 0;
  for (let i = 0; i < maxRounds; i++) {
    const r = mapObj.rounds[i];
    if (!r) break;
    acc += r.win === 0 ? 1 : -1;
    diffs.push(acc);
  }

  const maxAbs = Math.max(4, ...diffs.map((d) => Math.abs(d)));
  const W = 680;
  const H = 148;
  const padX = 16;
  const padY = 20;
  const midY = H / 2;
  const usableW = W - padX * 2;
  const stepX = usableW / Math.max(1, diffs.length - 1);

  const coords = diffs.map((d, i) => ({
    r: i,
    x: padX + i * stepX,
    y: midY - (d / maxAbs) * (midY - padY)
  }));

  const linePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const areaPoints = `${padX},${midY} ${linePoints} ${coords[coords.length - 1].x.toFixed(1)},${midY}`;
  const last = coords[coords.length - 1];
  const lastDiff = diffs[diffs.length - 1];
  const lastColor =
    lastDiff > 0 ? "var(--team-a)" : lastDiff < 0 ? "var(--team-b)" : "var(--text-secondary)";

  const halfX = maxRounds >= 12 ? padX + 12 * stepX : null;
  const selCoord =
    selectedRound && selectedRound >= 1 && selectedRound < coords.length
      ? coords[selectedRound]
      : null;

  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
          Ventaja de Rondas ({mapObj.mapName})
        </span>
        <div className="flex items-center gap-3 font-mono text-[10.5px]">
          <span className="inline-flex items-center gap-1.5" style={{ color: "var(--team-a)" }}>
            <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: "var(--team-a)" }} />
            {mapObj.teams[0].name} por delante
          </span>
          <span className="inline-flex items-center gap-1.5" style={{ color: "var(--team-b)" }}>
            <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: "var(--team-b)" }} />
            {mapObj.teams[1].name} por delante
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[148px] block select-none">
        <defs>
          <clipPath id={clipUp}>
            <rect x="0" y="0" width={W} height={midY} />
          </clipPath>
          <clipPath id={clipDn}>
            <rect x="0" y={midY} width={W} height={H - midY} />
          </clipPath>
        </defs>

        {/* Zero centerline */}
        <line
          x1={padX}
          y1={midY}
          x2={W - padX}
          y2={midY}
          stroke="var(--border-strong)"
          strokeDasharray="3 4"
          strokeWidth="1"
        />

        {/* Halftime marker */}
        {halfX !== null && (
          <g>
            <line
              x1={halfX}
              y1={padY - 4}
              x2={halfX}
              y2={H - padY + 4}
              stroke="var(--border-strong)"
              strokeDasharray="2 3"
              strokeWidth="1"
            />
            <text
              x={halfX}
              y={12}
              textAnchor="middle"
              fill="var(--text-muted)"
              fontSize="9"
              fontFamily="JetBrains Mono, monospace"
            >
              CAMBIO DE LADO
            </text>
          </g>
        )}

        {/* Team A shaded upper area & line */}
        <polygon
          points={areaPoints}
          clipPath={`url(#${clipUp})`}
          fill="var(--team-a)"
          fillOpacity="0.22"
        />
        <polyline
          fill="none"
          stroke="var(--team-a)"
          strokeWidth="2.2"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={linePoints}
          clipPath={`url(#${clipUp})`}
        />

        {/* Team B shaded lower area & line */}
        <polygon
          points={areaPoints}
          clipPath={`url(#${clipDn})`}
          fill="var(--team-b)"
          fillOpacity="0.22"
        />
        <polyline
          fill="none"
          stroke="var(--team-b)"
          strokeWidth="2.2"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={linePoints}
          clipPath={`url(#${clipDn})`}
        />

        {/* Selected round crosshair */}
        {selCoord && (
          <g>
            <line
              x1={selCoord.x}
              y1={padY}
              x2={selCoord.x}
              y2={H - padY}
              stroke="var(--text-primary)"
              strokeOpacity="0.35"
              strokeDasharray="2 2"
              strokeWidth="1"
            />
            <circle
              cx={selCoord.x}
              cy={selCoord.y}
              r="4"
              fill="var(--bg-surface)"
              stroke="var(--text-primary)"
              strokeWidth="1.8"
            />
          </g>
        )}

        {/* Clickable round hit points */}
        {onSelectRound &&
          coords.slice(1).map((c) => (
            <circle
              key={`pt-${c.r}`}
              cx={c.x}
              cy={c.y}
              r="7"
              fill="transparent"
              className="cursor-pointer"
              onClick={() => onSelectRound(c.r)}
            >
              <title>R{c.r} (clic para inspeccionar en Visor 2D)</title>
            </circle>
          ))}

        {/* Final state dot */}
        <circle cx={last.x} cy={last.y} r="3.5" fill={lastColor} />
      </svg>
    </div>
  );
}

interface BuyConv {
  Full: [number, number];
  Force: [number, number];
  Eco: [number, number];
  Pistol: [number, number];
}

function calcConversion(rounds: MatchResult["rounds"], teamIdx: 0 | 1): BuyConv {
  const conv: BuyConv = {
    Full: [0, 0],
    Force: [0, 0],
    Eco: [0, 0],
    Pistol: [0, 0]
  };
  for (const r of rounds) {
    const t = r.econ[teamIdx];
    if (conv[t]) {
      conv[t][1]++;
      if (r.win === teamIdx) conv[t][0]++;
    }
  }
  return conv;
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

  const stats = useMemo(
    () =>
      isSeriesView
        ? computeSeriesStats(series, revealedMaps, liveFinished)
        : computeStatsForMatch(mapObj, shownRounds),
    [isSeriesView, series, revealedMaps, liveFinished, mapObj, shownRounds]
  );

  const allStats = useMemo(
    () => Object.values(stats).sort((a, b) => parseFloat(b.rating) - parseFloat(a.rating)),
    [stats]
  );
  const mvp = allStats[0];
  const teamAName = mapObj.teams[0].name;
  const teamBName = mapObj.teams[1].name;

  const visibleRounds = !isSeriesView ? mapObj.rounds.slice(0, shownRounds) : [];
  const whyBullets = useMemo(
    () => (!isSeriesView ? computeWhyWon(mapObj, shownRounds) : []),
    [isSeriesView, mapObj, shownRounds]
  );

  const convA = useMemo(() => calcConversion(visibleRounds, 0), [visibleRounds]);
  const convB = useMemo(() => calcConversion(visibleRounds, 1), [visibleRounds]);

  // Split rounds into halves for the economy matrix
  const half1 = visibleRounds.slice(0, 12);
  const half2 = visibleRounds.slice(12, 24);
  const otRounds = visibleRounds.slice(24);
  const segments = [
    { key: "h1", rounds: half1 },
    ...(half2.length > 0 ? [{ key: "h2", rounds: half2 }] : []),
    ...(otRounds.length > 0 ? [{ key: "ot", rounds: otRounds }] : [])
  ];

  const mvpColVar = mvp?.ti === 0 ? "var(--team-a)" : "var(--team-b)";

  return (
    <div className="space-y-4">
      {/* RESUMEN DEL PARTIDO / MAPA (MVP + Por qué ganó) */}
      {mvp && (
        <section className="rounded-xl border border-line bg-surface overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5 bg-elevated/40">
            <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
              {isSeriesView ? "Resumen de la Serie" : `Resumen del Mapa · ${mapObj.mapName}`}
            </span>
            <span className="font-mono text-[10.5px] text-ink-secondary">
              {isSeriesView
                ? `BO${series.format} · Marcador ${series.seriesScore[0]}-${series.seriesScore[1]}`
                : liveFinished || shownRounds >= mapObj.rounds.length
                  ? `${mapObj.sc[0] >= mapObj.sc[1] ? teamAName : teamBName} gana ${mapObj.sc[0]}-${mapObj.sc[1]}`
                  : `En vivo · R${shownRounds}`}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[270px_1fr] divide-y md:divide-y-0 md:divide-x divide-line">
            {/* MVP Card */}
            <div className="relative p-4 flex flex-col justify-between gap-3">
              <div
                className="absolute top-0 left-0 right-0 h-[2px]"
                style={{ backgroundColor: mvpColVar }}
              />
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-warn">
                  {isSeriesView ? "MVP DE LA SERIE" : "MVP DEL MAPA"}
                </div>
                <div className="mt-1 font-display-vct text-2xl font-bold tracking-wide uppercase text-ink leading-tight">
                  {mvp.u.p.n}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-ink-secondary truncate">
                  <span style={{ color: mvpColVar }} className="font-semibold">
                    {mvp.ti === 0 ? teamAName : teamBName}
                  </span>{" "}
                  · {mvp.agents.slice(0, 3).join(" / ")}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-line font-mono">
                <div className="rounded-md bg-elevated/80 px-2 py-1.5">
                  <div className="text-[9px] uppercase text-ink-muted">K/D/A</div>
                  <div className="text-xs font-bold text-ink">
                    {mvp.k}/{mvp.d}/{mvp.a}
                  </div>
                </div>
                <div className="rounded-md bg-elevated/80 px-2 py-1.5">
                  <div className="text-[9px] uppercase text-ink-muted">ACS</div>
                  <div className="text-xs font-bold text-ink">{mvp.acs}</div>
                </div>
                <div className="rounded-md bg-elevated/80 px-2 py-1.5">
                  <div className="text-[9px] uppercase text-ink-muted">RATING</div>
                  <div className="text-xs font-bold text-warn">{mvp.rating}</div>
                </div>
              </div>
            </div>

            {/* Por qué ganó / Desglose de Mapas */}
            <div className="p-4 flex flex-col justify-center">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted mb-2.5">
                {isSeriesView ? "Desglose de Mapas de la Serie" : "Claves Tácticas · Por qué ganó"}
              </div>

              {isSeriesView ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {series.maps.map((m, idx) => {
                    const winA = m.sc[0] >= m.sc[1];
                    return (
                      <div
                        key={`${m.mapName}-${idx}`}
                        className="rounded-lg border border-line bg-elevated/60 px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-[10px] text-ink-muted uppercase">
                            M{idx + 1} · Pick {m.pickedBy}
                          </div>
                          <div className="font-display-vct text-base font-bold uppercase text-ink">
                            {m.mapName}
                          </div>
                        </div>
                        <div className="font-mono text-sm font-bold shrink-0">
                          <span style={{ color: winA ? "var(--team-a)" : "var(--text-secondary)" }}>
                            {m.sc[0]}
                          </span>
                          <span className="text-ink-muted mx-1">-</span>
                          <span style={{ color: !winA ? "var(--team-b)" : "var(--text-secondary)" }}>
                            {m.sc[1]}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <ul className="space-y-2 m-0 p-0 list-none">
                  {whyBullets.map((b, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-xs text-ink-secondary leading-relaxed">
                      <span
                        className="mt-1.5 h-1.5 w-1.5 rounded-full shrink-0"
                        style={{
                          backgroundColor:
                            mapObj.sc[0] >= mapObj.sc[1] ? "var(--team-a)" : "var(--team-b)"
                        }}
                      />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Dual-Shaded Momentum Chart */}
      {!isSeriesView && visibleRounds.length > 0 && (
        <DualMomentumChart
          mapObj={mapObj}
          maxRounds={shownRounds}
          selectedRound={selectedRound}
          onSelectRound={onSelectRound}
        />
      )}

      {/* Full Halftime-Split Economy Matrix + Conversion Summary */}
      {!isSeriesView && visibleRounds.length > 0 && (
        <section className="rounded-xl border border-line bg-surface p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
              Economía por Ronda · {mapObj.mapName}
            </span>
            <span className="font-mono text-[10px] text-ink-muted">
              Clic en cualquier ronda para inspeccionar en Visor 2D
            </span>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-[1fr_250px] gap-4 items-center">
            {/* Halftime-Split Round Buy Grid */}
            <div className="overflow-x-auto pb-1">
              <div className="inline-flex flex-col gap-1.5 min-w-max">
                {/* Round Number Header */}
                <div className="flex items-center gap-1">
                  <div className="w-24 shrink-0 font-mono text-[10px] uppercase text-ink-muted">
                    EQUIPO
                  </div>
                  {segments.map((seg, sIdx) => (
                    <div key={seg.key} className="flex items-center gap-1">
                      {sIdx > 0 && <div className="w-px h-4 bg-line-strong mx-1" />}
                      {seg.rounds.map((r) => (
                        <button
                          key={`rn-${r.n}`}
                          type="button"
                          onClick={() => onSelectRound?.(r.n)}
                          className={`w-6 h-5 rounded font-mono text-[9.5px] transition-colors cursor-pointer ${
                            selectedRound === r.n
                              ? "bg-vct text-white font-bold"
                              : "text-ink-muted hover:text-ink"
                          }`}
                        >
                          {r.n}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>

                {/* Team A Row */}
                <div className="flex items-center gap-1">
                  <div
                    className="w-24 shrink-0 truncate font-mono text-[10.5px] font-bold uppercase pr-1"
                    style={{ color: "var(--team-a)" }}
                  >
                    {teamAName}
                  </div>
                  {segments.map((seg, sIdx) => (
                    <div key={`a-${seg.key}`} className="flex items-center gap-1">
                      {sIdx > 0 && <div className="w-px h-6 bg-line-strong mx-1" />}
                      {seg.rounds.map((r) => {
                        const won = r.win === 0;
                        const isThrifty = won && r.econ[0] === "Eco" && r.econ[1] === "Full";
                        const isSel = selectedRound === r.n;
                        return (
                          <button
                            key={`ea-${r.n}`}
                            type="button"
                            onClick={() => onSelectRound?.(r.n)}
                            title={`R${r.n} · ${teamAName}: ${r.econ[0]} vs ${r.econ[1]}${isThrifty ? " (THRIFTY)" : ""}`}
                            className={`w-6 h-6 rounded font-mono text-[10px] font-bold border transition-all cursor-pointer ${
                              isSel ? "ring-1 ring-ink scale-105" : ""
                            } ${
                              isThrifty
                                ? "border-warn bg-warn/20 text-warn"
                                : won
                                  ? "border-team-a/60"
                                  : "border-line bg-elevated/60 text-ink-muted"
                            }`}
                            style={
                              !isThrifty && won
                                ? {
                                    backgroundColor: "color-mix(in srgb, var(--team-a) 22%, transparent)",
                                    color: "var(--team-a)"
                                  }
                                : undefined
                            }
                          >
                            {BUY_ICON[r.econ[0]]}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>

                {/* Team B Row */}
                <div className="flex items-center gap-1">
                  <div
                    className="w-24 shrink-0 truncate font-mono text-[10.5px] font-bold uppercase pr-1"
                    style={{ color: "var(--team-b)" }}
                  >
                    {teamBName}
                  </div>
                  {segments.map((seg, sIdx) => (
                    <div key={`b-${seg.key}`} className="flex items-center gap-1">
                      {sIdx > 0 && <div className="w-px h-6 bg-line-strong mx-1" />}
                      {seg.rounds.map((r) => {
                        const won = r.win === 1;
                        const isThrifty = won && r.econ[1] === "Eco" && r.econ[0] === "Full";
                        const isSel = selectedRound === r.n;
                        return (
                          <button
                            key={`eb-${r.n}`}
                            type="button"
                            onClick={() => onSelectRound?.(r.n)}
                            title={`R${r.n} · ${teamBName}: ${r.econ[1]} vs ${r.econ[0]}${isThrifty ? " (THRIFTY)" : ""}`}
                            className={`w-6 h-6 rounded font-mono text-[10px] font-bold border transition-all cursor-pointer ${
                              isSel ? "ring-1 ring-ink scale-105" : ""
                            } ${
                              isThrifty
                                ? "border-warn bg-warn/20 text-warn"
                                : won
                                  ? "border-team-b/60"
                                  : "border-line bg-elevated/60 text-ink-muted"
                            }`}
                            style={
                              !isThrifty && won
                                ? {
                                    backgroundColor: "color-mix(in srgb, var(--team-b) 22%, transparent)",
                                    color: "var(--team-b)"
                                  }
                                : undefined
                            }
                          >
                            {BUY_ICON[r.econ[1]]}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right-Side Conversion Summary (G/J) */}
            <div className="rounded-lg border border-line bg-elevated/50 p-3 space-y-2 font-mono text-[10.5px]">
              <div className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                Conversión (G/J)
              </div>
              <div className="space-y-1.5">
                <div>
                  <div className="font-bold truncate mb-0.5" style={{ color: "var(--team-a)" }}>
                    {teamAName}
                  </div>
                  <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-[10px] text-ink-secondary">
                    <span>FULL <b className="text-ink">{convA.Full[0]}/{convA.Full[1]}</b></span>
                    <span>FRC <b className="text-ink">{convA.Force[0]}/{convA.Force[1]}</b></span>
                    <span>ECO <b className="text-ink">{convA.Eco[0]}/{convA.Eco[1]}</b></span>
                    <span>PST <b className="text-ink">{convA.Pistol[0]}/{convA.Pistol[1]}</b></span>
                  </div>
                </div>
                <div className="pt-1.5 border-t border-line">
                  <div className="font-bold truncate mb-0.5" style={{ color: "var(--team-b)" }}>
                    {teamBName}
                  </div>
                  <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-[10px] text-ink-secondary">
                    <span>FULL <b className="text-ink">{convB.Full[0]}/{convB.Full[1]}</b></span>
                    <span>FRC <b className="text-ink">{convB.Force[0]}/{convB.Force[1]}</b></span>
                    <span>ECO <b className="text-ink">{convB.Eco[0]}/{convB.Eco[1]}</b></span>
                    <span>PST <b className="text-ink">{convB.Pistol[0]}/{convB.Pistol[1]}</b></span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Legend */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 border-t border-line font-mono text-[10px] text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded border border-line bg-elevated text-[9px] font-bold text-ink">
                P
              </span>
              Pistol
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded border border-line bg-elevated text-[9px] font-bold text-ink">
                E
              </span>
              Eco
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded border border-line bg-elevated text-[9px] font-bold text-ink">
                F
              </span>
              Force Buy
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded border border-line bg-elevated text-[9px] font-bold text-ink">
                $
              </span>
              Full Buy
            </span>
            <span className="inline-flex items-center gap-1.5 text-warn">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded border border-warn bg-warn/20 text-[9px] font-bold">
                E
              </span>
              Thrifty (Eco vs Full)
            </span>
          </div>
        </section>
      )}
    </div>
  );
}

import { FastForward, Play, Radio, RotateCcw, SkipForward, Trophy } from "lucide-react";
import { useMemo, useState } from "react";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import { useDbStore } from "../../stores/useDbStore.ts";
import { useMatchStore } from "../../stores/useMatchStore.ts";
import { useSocialStore } from "../../stores/useSocialStore.ts";
import { useUiStore } from "../../stores/useUiStore.ts";
import {
  TOURNAMENT_PRESETS,
  computeGroupStandings,
  computeTournamentPlayers,
  createTournament,
  defaultSelectionForPreset,
  simulateCurrentRound,
  simulateEntireTournament,
  simulateNextMatch,
  simulateTournamentMatchById
} from "./tournamentEngine.ts";
import type {
  TournamentDataCtx,
  TournamentMatch,
  TournamentPresetId,
  TournamentState
} from "./tournamentEngine.ts";

export function TournamentSection() {
  const teams = useDbStore((s) => s.teams);
  const coaches = useDbStore((s) => s.coaches);
  const teamMeta = useDbStore((s) => s.teamMeta);
  const activeMapPool = useDbStore((s) => s.activeMapPool);
  const getPersistentFormBonus = useSocialStore((s) => s.getPersistentFormBonus);
  const loadExternalSeries = useMatchStore((s) => s.loadExternalSeries);
  const setActiveSection = useUiStore((s) => s.setActiveSection);

  const ctx = useMemo<TournamentDataCtx>(
    () => ({ teams, coaches, teamMeta, activeMapPool, getPersistentFormBonus }),
    [teams, coaches, teamMeta, activeMapPool, getPersistentFormBonus]
  );

  const [presetId, setPresetId] = useState<TournamentPresetId>("masters8");
  const [tournament, setTournament] = useState<TournamentState>(() => {
    const sel = defaultSelectionForPreset("masters8", ctx);
    return createTournament("masters8", ctx, sel);
  });
  const [subTab, setSubTab] = useState<"groups" | "bracket" | "stats" | "news">("groups");

  const startPreset = (nextPreset: TournamentPresetId) => {
    setPresetId(nextPreset);
    const sel = defaultSelectionForPreset(nextPreset, ctx);
    setTournament(createTournament(nextPreset, ctx, sel));
    setSubTab("groups");
  };

  const openMatchInBroadcast = (m: TournamentMatch, autoPlay: boolean) => {
    if (!m.teamA || !m.teamB) return;
    let targetMatch = m;
    if (!m.played || !m.series) {
      const res = simulateTournamentMatchById(tournament, m.id, ctx);
      setTournament(res.next);
      if (res.match) targetMatch = res.match;
    }
    if (!targetMatch.series) return;
    loadExternalSeries(
      targetMatch.teamA!,
      targetMatch.teamB!,
      targetMatch.series,
      autoPlay,
      `${tournament.cfg.name} · ${targetMatch.label}`
    );
    setActiveSection("sim");
  };

  const handleSimSingle = (matchId: string) => {
    const res = simulateTournamentMatchById(tournament, matchId, ctx);
    setTournament(res.next);
  };

  const handleNextMatch = () => {
    const res = simulateNextMatch(tournament, ctx);
    setTournament(res.next);
    if (res.enteredPlayoffs) setSubTab("bracket");
  };

  const handleNextRound = () => {
    const res = simulateCurrentRound(tournament, ctx);
    setTournament(res.next);
    if (res.switchToBracket) setSubTab("bracket");
  };

  const handleSimAll = () => {
    setTournament(simulateEntireTournament(tournament, ctx));
    setSubTab("bracket");
  };

  const playersBoard = useMemo(
    () => (subTab === "stats" ? computeTournamentPlayers(tournament) : []),
    [subTab, tournament]
  );

  const renderMatchCard = (m: TournamentMatch) => {
    const canPlay = Boolean(m.teamA && m.teamB);
    return (
      <div
        key={m.id}
        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-canvas px-3.5 py-2.5"
      >
        <div className="min-w-0 flex-1">
          <div className="font-mono text-[10px] text-ink-muted">
            {m.label} · BO{m.fmt}
          </div>
          <div className="mt-1 flex items-center gap-2.5 text-xs">
            <span
              className={`font-semibold truncate ${
                m.winner && m.winner === m.teamA ? "text-ink" : "text-ink-secondary"
              }`}
            >
              {m.teamA || "Por definir"}
            </span>
            <span className="font-mono font-bold text-ink">
              {m.played ? `${m.scoreA} - ${m.scoreB}` : "vs"}
            </span>
            <span
              className={`font-semibold truncate ${
                m.winner && m.winner === m.teamB ? "text-ink" : "text-ink-secondary"
              }`}
            >
              {m.teamB || "Por definir"}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!m.played && canPlay && (
            <>
              <button
                type="button"
                onClick={() => handleSimSingle(m.id)}
                className="rounded border border-line-strong bg-elevated px-2.5 py-1 font-mono text-[10.5px] text-ink hover:bg-surface transition-colors cursor-pointer"
              >
                Simular
              </button>
              <button
                type="button"
                onClick={() => openMatchInBroadcast(m, true)}
                className="inline-flex items-center gap-1 rounded border border-win/40 bg-win/10 px-2.5 py-1 font-mono text-[10.5px] text-win hover:bg-win/20 transition-colors cursor-pointer"
              >
                <Radio className="h-3 w-3" />
                <span>En Vivo</span>
              </button>
            </>
          )}
          {m.played && m.series && (
            <>
              <button
                type="button"
                onClick={() => openMatchInBroadcast(m, false)}
                className="rounded border border-line-strong bg-elevated px-2.5 py-1 font-mono text-[10.5px] text-ink hover:bg-surface transition-colors cursor-pointer"
              >
                Boxscore
              </button>
              <button
                type="button"
                onClick={() => openMatchInBroadcast(m, true)}
                className="rounded border border-line bg-surface px-2.5 py-1 font-mono text-[10.5px] text-ink-secondary hover:text-ink transition-colors cursor-pointer"
              >
                Replay
              </button>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Preset & Simulation Control Bar */}
      <section className="rounded-xl border border-line bg-surface p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Formato de torneo"
              value={presetId}
              onChange={(e) => startPreset(e.target.value as TournamentPresetId)}
              className="rounded-lg border border-line-strong bg-elevated px-3 py-1.5 text-xs font-semibold text-ink cursor-pointer"
            >
              {Object.values(TOURNAMENT_PRESETS).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => startPreset(presetId)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-canvas px-3 py-1.5 font-mono text-[11px] text-ink-secondary hover:text-ink transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Nuevo Sorteo</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={Boolean(tournament.champion)}
              onClick={handleNextMatch}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-elevated px-3 py-1.5 font-mono text-[11px] font-medium text-ink hover:bg-canvas disabled:opacity-40 transition-colors cursor-pointer"
            >
              <SkipForward className="h-3.5 w-3.5" />
              <span>+1 Partido</span>
            </button>
            <button
              type="button"
              disabled={Boolean(tournament.champion)}
              onClick={handleNextRound}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-elevated px-3 py-1.5 font-mono text-[11px] font-medium text-ink hover:bg-canvas disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Simular Jornada</span>
            </button>
            <button
              type="button"
              disabled={Boolean(tournament.champion)}
              onClick={handleSimAll}
              className="inline-flex items-center gap-1.5 rounded-lg bg-vct px-3.5 py-1.5 font-mono text-[11px] font-semibold text-white hover:bg-vct-hover disabled:opacity-40 transition-colors cursor-pointer"
            >
              <FastForward className="h-3.5 w-3.5" />
              <span>Simular Todo</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          <p className="text-xs text-ink-secondary">{tournament.cfg.desc}</p>

          <div className="inline-flex rounded-lg border border-line bg-canvas p-0.5">
            {(
              [
                ["groups", "Grupos"],
                ["bracket", "Playoffs"],
                ["stats", "Líderes"],
                ["news", `Noticias (${tournament.news.length})`]
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`rounded-md px-3 py-1 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                  subTab === id ? "bg-elevated text-ink" : "text-ink-muted hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Champion Banner */}
      {tournament.champion && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-warn/40 bg-surface px-5 py-4">
          <div className="flex items-center gap-3.5">
            <Trophy className="h-6 w-6 text-warn shrink-0" />
            <TeamLogo teamName={tournament.champion} className="h-10 w-10" />
            <div>
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-warn">
                Campeón · {tournament.cfg.name}
              </div>
              <div className="font-display-vct text-2xl font-bold uppercase tracking-wide text-ink">
                {tournament.champion}
              </div>
            </div>
          </div>
          {tournament.runnerUp && (
            <div className="font-mono text-xs text-ink-secondary">
              Subcampeón: <strong className="text-ink">{tournament.runnerUp}</strong>
            </div>
          )}
        </div>
      )}

      {/* Groups View */}
      {subTab === "groups" && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {tournament.groups.map((grp) => {
            const standings = computeGroupStandings(tournament, grp.key, ctx);
            const grpMatches = tournament.groupMatches.filter((m) => m.groupKey === grp.key);
            return (
              <div key={grp.key} className="rounded-xl border border-line bg-surface p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                    Grupo {grp.key}
                  </span>
                  <span className="font-mono text-[10.5px] text-ink-muted">
                    Top {tournament.cfg.qualifyPerGroup} clasifica a Playoffs
                  </span>
                </div>

                <div className="vct-table-wrap">
                  <table className="vct-table">
                    <thead>
                      <tr>
                        <th style={{ textAlign: "left" }}>#</th>
                        <th style={{ textAlign: "left" }}>Equipo</th>
                        <th>PJ</th>
                        <th>G-P</th>
                        <th>Mapas</th>
                        <th>Rondas</th>
                        <th>PTS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {standings.map((row, idx) => {
                        const qual = idx < tournament.cfg.qualifyPerGroup;
                        return (
                          <tr key={row.team}>
                            <td style={{ textAlign: "left" }} className={`mono font-bold ${qual ? "kd-pos" : "text-ink-muted"}`}>
                              {idx + 1}
                            </td>
                            <td style={{ textAlign: "left" }}>
                              <div className="flex items-center gap-2">
                                <TeamLogo teamName={row.team} className="h-5 w-5" />
                                <span className="font-semibold text-ink">{row.team}</span>
                              </div>
                            </td>
                            <td className="mono text-ink-secondary">{row.pj}</td>
                            <td className="mono">
                              {row.g}-{row.p}
                            </td>
                            <td className="mono text-ink-secondary">
                              {row.mw}-{row.ml}
                            </td>
                            <td className="mono text-ink-secondary">
                              {row.rw - row.rl > 0 ? `+${row.rw - row.rl}` : row.rw - row.rl}
                            </td>
                            <td className="mono font-bold text-ink">{row.pts}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-2">{grpMatches.map(renderMatchCard)}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* Playoffs Bracket View */}
      {subTab === "bracket" && (
        <div className="space-y-4">
          {!tournament.playoffsSeeded ? (
            <div className="rounded-xl border border-line bg-surface p-8 text-center">
              <p className="text-sm font-medium text-ink">Playoffs aún por definir</p>
              <p className="mt-1 text-xs text-ink-muted">
                Completa la fase de grupos para sembrar automáticamente el cuadro eliminatorio.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(["QF", "SF", "GF"] as const).map((rk) => {
                const list = tournament.playoffs.filter((m) => m.roundKey === rk);
                if (!list.length) return null;
                const title =
                  rk === "QF" ? "Cuartos de Final" : rk === "SF" ? "Semifinales" : "Gran Final";
                return (
                  <div key={rk} className="rounded-xl border border-line bg-surface p-4 space-y-3">
                    <div className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                      {title}
                    </div>
                    <div className="space-y-2.5">{list.map(renderMatchCard)}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Player Leaders View */}
      {subTab === "stats" && (
        <div className="vct-table-wrap">
          {playersBoard.length === 0 ? (
            <div className="p-8 text-center text-xs text-ink-muted">
              Simula al menos un partido del torneo para ver el ranking de jugadores.
            </div>
          ) : (
            <table className="vct-table">
              <thead>
                <tr>
                  <th style={{ textAlign: "left" }}>#</th>
                  <th style={{ textAlign: "left" }}>Jugador</th>
                  <th style={{ textAlign: "left" }}>Equipo</th>
                  <th style={{ textAlign: "left" }}>Agentes</th>
                  <th>Mapas</th>
                  <th>R2.0</th>
                  <th>ACS</th>
                  <th>K/D</th>
                  <th>KAST</th>
                  <th>CL</th>
                </tr>
              </thead>
              <tbody>
                {playersBoard.slice(0, 30).map((p, idx) => (
                  <tr key={`${p.team}-${p.player}`}>
                    <td style={{ textAlign: "left" }} className="mono text-ink-muted">
                      {idx + 1}
                    </td>
                    <td style={{ textAlign: "left" }} className="font-semibold text-ink">
                      {p.player}
                    </td>
                    <td style={{ textAlign: "left" }} className="text-ink-secondary">
                      {p.team}
                    </td>
                    <td style={{ textAlign: "left" }} className="mono text-ink-muted text-[11px]">
                      {p.topAgents}
                    </td>
                    <td className="mono text-ink-secondary">{p.maps}</td>
                    <td className={`mono font-bold ${p.rating >= 1.18 ? "text-warn" : p.rating >= 1.02 ? "kd-pos" : ""}`}>
                      {p.rating.toFixed(2)}
                    </td>
                    <td className="mono">{p.acs}</td>
                    <td className="mono text-ink-secondary">{p.kd}</td>
                    <td className="mono text-ink-secondary">{p.kast}%</td>
                    <td className="mono text-warn">{p.cl}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Tournament News Feed */}
      {subTab === "news" && (
        <div className="space-y-2.5">
          {tournament.news.length === 0 ? (
            <div className="rounded-xl border border-line bg-surface p-8 text-center text-xs text-ink-muted">
              Sin titulares aún. Simula jornadas para generar crónicas del torneo.
            </div>
          ) : (
            tournament.news.map((n, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-line bg-surface px-4 py-3.5 space-y-1"
              >
                <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-wider">
                  <span className={n.cat === "UPSET" ? "text-warn" : n.cat === "DRAMA" ? "text-vct" : "text-cyan-tac"}>
                    {n.cat}
                  </span>
                  <span className="text-ink-muted">·</span>
                  <span className="text-ink-muted">{n.tag}</span>
                </div>
                <div className="text-sm font-semibold text-ink">{n.headline}</div>
                <p className="text-xs text-ink-secondary leading-relaxed">{n.body}</p>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

import React from "react";
import { AgentIcon } from "../../components/AgentIcon.tsx";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import { useDbStore } from "../../stores/useDbStore.ts";
import { useLegendStore } from "../../stores/useLegendStore.ts";
import {
  CREATOR_UNLOCK_FOLLOWERS,
  CREATOR_UNLOCK_REP,
  ensureStreamingState,
  formatFollowers,
  formatViewers,
  getStreamAvailability
} from "./legendStreamer.ts";
import type { LegendCareerState } from "./types.ts";

export const LegendStreamerTab: React.FC<{ career: LegendCareerState }> = ({ career }) => {
  const dbTeams = useDbStore((s) => s.teams);
  const runStreamActivity = useLegendStore((s) => s.runStreamActivity);
  const acceptCreatorOffer = useLegendStore((s) => s.acceptCreatorOffer);
  const rejectCreatorOffer = useLegendStore((s) => s.rejectCreatorOffer);
  const endCreatorContract = useLegendStore((s) => s.endCreatorContract);
  const advanceInjuryRecoveryWeek = useLegendStore((s) => s.advanceInjuryRecoveryWeek);

  const streaming = ensureStreamingState(career);
  const avail = getStreamAvailability(career, Object.keys(dbTeams));
  const p = career.player;
  const periphLvl = p.investments.peripheralBrand || 0;
  const creatorProgressPct = Math.min(
    100,
    Math.round((streaming.followers / CREATOR_UNLOCK_FOLLOWERS) * 100)
  );
  const isInjured = Boolean(career.injury && career.injury.weeksRemaining > 0);

  return (
    <div className="space-y-4">
      {/* Status & Live Availability Banner */}
      <div
        className={`rounded-xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
          avail.available
            ? "border-emerald-500/35 bg-emerald-500/[0.06]"
            : avail.alreadyStreamedThisWeek
              ? "border-sky-500/30 bg-sky-500/[0.05]"
              : "border-line bg-surface"
        }`}
      >
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
                avail.available
                  ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                  : avail.alreadyStreamedThisWeek
                    ? "bg-sky-500/15 border-sky-500/40 text-sky-300"
                    : "bg-elevated border-line text-ink-muted"
              }`}
            >
              {avail.available && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              )}
              {avail.badgeText}
            </span>
            <span className="text-[11px] font-mono text-ink-muted">
              Canal de {p.username} · {streaming.totalStreams} directos emitidos
            </span>
            {periphLvl > 0 && (
              <span className="text-[10px] font-mono font-bold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded">
                +{periphLvl * 22}% Marca de Periféricos Nv.{periphLvl}
              </span>
            )}
          </div>
          <p className="text-[12px] text-ink-secondary leading-relaxed">{avail.reason}</p>
        </div>

        {isInjured && (
          <button
            type="button"
            onClick={advanceInjuryRecoveryWeek}
            className="shrink-0 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-[11px] font-mono uppercase tracking-wider px-3.5 py-2 rounded-lg transition-colors cursor-pointer"
          >
            Avanzar Semana de Recuperación ({career.injury?.weeksRemaining} sem.)
          </button>
        )}
      </div>

      {/* Streamer Telemetry KPI Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-surface border border-line rounded-xl p-3.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-ink-muted">
            Seguidores
          </div>
          <div className="font-display-vct text-2xl font-bold text-ink tabular-nums mt-0.5">
            {formatFollowers(streaming.followers)}
          </div>
          <div className="text-[10px] font-mono text-ink-muted mt-1 tabular-nums">
            Meta Tier 1: {formatFollowers(CREATOR_UNLOCK_FOLLOWERS)}
          </div>
        </div>

        <div className="bg-surface border border-line rounded-xl p-3.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-ink-muted">
            Media Espectadores
          </div>
          <div className="font-display-vct text-2xl font-bold text-sky-400 tabular-nums mt-0.5">
            {formatViewers(streaming.avgViewers)}
          </div>
          <div className="text-[10px] font-mono text-ink-muted mt-1 tabular-nums">
            Pico récord: {formatViewers(streaming.peakViewersRecord)}
          </div>
        </div>

        <div className="bg-surface border border-line rounded-xl p-3.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-ink-muted">
            Hype de Stream
          </div>
          <div className="font-display-vct text-2xl font-bold text-amber-400 tabular-nums mt-0.5">
            {streaming.streamHype}
            <span className="text-xs font-mono text-ink-muted">/100</span>
          </div>
          <div className="w-full h-1.5 bg-elevated rounded-full overflow-hidden mt-1.5">
            <div
              className="h-full bg-amber-400 transition-all"
              style={{ width: `${streaming.streamHype}%` }}
            />
          </div>
        </div>

        <div className="bg-surface border border-line rounded-xl p-3.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-ink-muted">
            Forma Ranked (Buff)
          </div>
          <div
            className={`font-display-vct text-2xl font-bold tabular-nums mt-0.5 ${
              streaming.rankedFormBuff > 0 ? "text-emerald-400" : "text-ink-muted"
            }`}
          >
            {streaming.rankedFormBuff > 0 ? `+${streaming.rankedFormBuff} AIM/CNF` : "Inactivo"}
          </div>
          <div className="text-[10px] font-mono text-ink-muted mt-1">
            {streaming.rankedFormBuff > 0
              ? "Activo para tu próxima serie oficial"
              : "Grindea Ranked en vivo para activarlo"}
          </div>
        </div>

        <div className="bg-surface border border-line rounded-xl p-3.5 col-span-2 lg:col-span-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-ink-muted">
            Creador Tier 1
          </div>
          {streaming.creatorBrand ? (
            <div className="flex items-center gap-2 mt-1">
              <TeamLogo
                teamName={streaming.creatorBrand.orgName}
                size={24}
                className="shrink-0"
              />
              <div className="min-w-0">
                <div className="text-[12px] font-bold text-ink truncate">
                  {streaming.creatorBrand.orgName}
                </div>
                <div className="text-[10px] font-mono text-emerald-400 tabular-nums">
                  +${streaming.creatorBrand.monthlySalary.toLocaleString("en-US")}/mes ·{" "}
                  {streaming.creatorBrand.seasonsLeft}T
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="text-[12px] font-bold text-ink-secondary mt-1 tabular-nums">
                {creatorProgressPct}% desbloqueo
              </div>
              <div className="w-full h-1.5 bg-elevated rounded-full overflow-hidden mt-1.5">
                <div
                  className="h-full bg-vct transition-all"
                  style={{ width: `${creatorProgressPct}%` }}
                />
              </div>
              <div className="text-[10px] font-mono text-ink-muted mt-1">
                Req: 250k seg. + {CREATOR_UNLOCK_REP} Rep
              </div>
            </>
          )}
        </div>
      </div>

      {/* 3 Weekly Streaming Actions */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-ink-muted">
            Actividades de Emisión Semanal
          </h3>
          <span className="text-[11px] font-mono text-ink-muted">
            1 directo por ventana libre o semana de recuperación
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {/* 1. Watchparty Oficial */}
          <div className="bg-surface border border-line rounded-xl p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-vct">
                  CO-STREAM OFICIAL
                </span>
                <span className="text-[10px] font-mono text-ink-muted">
                  +4 Fatiga · +5 Moral · +8 Hype
                </span>
              </div>

              <h4 className="font-display-vct text-lg font-bold text-ink leading-tight">
                Watchparty Oficial de Torneo
              </h4>

              {avail.watchpartyContext ? (
                <div className="rounded-lg border border-line bg-elevated/70 p-2.5 space-y-1.5">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-amber-400 font-bold truncate">
                    {avail.watchpartyContext.venueBanner}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[12px] font-bold text-ink">
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <TeamLogo teamName={avail.watchpartyContext.matchupA} size={18} />
                      <span className="truncate">{avail.watchpartyContext.matchupA}</span>
                    </span>
                    <span className="text-[10px] font-mono text-ink-muted shrink-0">VS</span>
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <span className="truncate">{avail.watchpartyContext.matchupB}</span>
                      <TeamLogo teamName={avail.watchpartyContext.matchupB} size={18} />
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-ink-muted">
                    {avail.watchpartyContext.stageText}
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-ink-muted leading-relaxed">
                  Disponible durante semanas de lesión, receso competitivo o cuando no estés jugando un Masters / Champions.
                </p>
              )}

              <p className="text-[11px] text-ink-secondary leading-relaxed">
                Máximo pico de audiencia y sponsors analizando en directo a los mejores equipos del mundo.
              </p>
            </div>

            <button
              type="button"
              disabled={!avail.available || !avail.isWatchpartyAvailable}
              onClick={() => runStreamActivity("watchparty")}
              className="w-full py-2.5 px-3 rounded-lg text-xs font-mono font-bold uppercase tracking-wider transition-colors bg-vct hover:bg-red-500 text-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            >
              {avail.available && avail.isWatchpartyAvailable
                ? "Abrir Watchparty en Vivo"
                : avail.alreadyStreamedThisWeek
                  ? "Directo Semanal Completado"
                  : "Watchparty No Disponible"}
            </button>
          </div>

          {/* 2. Grind Ranked Radiante */}
          <div className="bg-surface border border-line rounded-xl p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-400">
                  MECÁNICA & CLIPS VIRALES
                </span>
                <span className="text-[10px] font-mono text-ink-muted">
                  +11 Fatiga · +1 SP · +AIM/CNF
                </span>
              </div>

              <h4 className="font-display-vct text-lg font-bold text-ink leading-tight">
                Grind de Ranked Radiante
              </h4>

              <div className="flex items-center gap-1.5 flex-wrap">
                {p._agentPool.slice(0, 3).map((ag) => (
                  <span
                    key={ag}
                    className="inline-flex items-center gap-1.5 text-[11px] font-mono text-ink-secondary bg-elevated border border-line px-2 py-1 rounded"
                  >
                    <AgentIcon agent={ag} size={16} />
                    {ag}
                  </span>
                ))}
              </div>

              {avail.blocksRankedGrind ? (
                <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-2 text-[11px] text-amber-300 leading-snug">
                  Bloqueado por parte médico ({career.injury?.name}): evita esfuerzo mecánico intenso mientras te recuperas.
                </div>
              ) : (
                <p className="text-[11px] text-ink-secondary leading-relaxed">
                  Otorga +1/+2 AIM y CNF temporal para tu próxima serie oficial. Puede detonar un{" "}
                  <span className="text-emerald-400 font-semibold">Clip Viral (Ace 1v4)</span> o{" "}
                  <span className="text-amber-400 font-semibold">Polémica en Lobby Pro</span>.
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={!avail.available || avail.blocksRankedGrind}
              onClick={() => runStreamActivity("ranked_grind")}
              className="w-full py-2.5 px-3 rounded-lg text-xs font-mono font-bold uppercase tracking-wider transition-colors bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            >
              {avail.blocksRankedGrind
                ? "Bloqueado por Lesión"
                : avail.available
                  ? "Prender Maratón Ranked"
                  : "No Disponible Ahora"}
            </button>
          </div>

          {/* 3. Stream Chill / Q&A */}
          <div className="bg-surface border border-line rounded-xl p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400">
                  COMUNIDAD & RECUPERACIÓN
                </span>
                <span className="text-[10px] font-mono text-emerald-400">
                  -16 Fatiga · +11 Moral
                </span>
              </div>

              <h4 className="font-display-vct text-lg font-bold text-ink leading-tight">
                Stream Chill / Q&A con Subs
              </h4>

              <div className="rounded-lg border border-line bg-elevated/60 p-2.5 text-[11px] font-mono text-ink-secondary space-y-1">
                <div>• Limpia fatiga acumulada sin desconectarte del público</div>
                <div>• +5 Reputación · +2 Confianza Coach · Ingresos estables</div>
              </div>

              <p className="text-[11px] text-ink-secondary leading-relaxed">
                Ideal durante bajas médicas o tras torneos duros para mantener tu audiencia creciendo mientras recuperas energía.
              </p>
            </div>

            <button
              type="button"
              disabled={!avail.available}
              onClick={() => runStreamActivity("chill_qa")}
              className="w-full py-2.5 px-3 rounded-lg text-xs font-mono font-bold uppercase tracking-wider transition-colors bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            >
              {avail.available ? "Emitir Stream Chill & Q&A" : "No Disponible Ahora"}
            </button>
          </div>
        </div>
      </div>

      {/* Tier 1 Content Creator Parallel Contract Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-surface border border-line rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-ink-muted">
              Acuerdos de Creador Tier 1 (Paralelo)
            </h3>
            <span className="text-[10px] font-mono text-ink-muted">
              Compatible con tu carrera pro
            </span>
          </div>

          {streaming.creatorBrand ? (
            <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/[0.06] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <TeamLogo teamName={streaming.creatorBrand.orgName} size={32} />
                  <div>
                    <div className="font-display-vct text-base font-bold text-ink">
                      {streaming.creatorBrand.orgName} · Content Creator
                    </div>
                    <div className="text-[11px] font-mono text-emerald-400 tabular-nums">
                      ${streaming.creatorBrand.monthlySalary.toLocaleString("en-US")}/mes · +
                      {streaming.creatorBrand.followerBoostPct}% alcance ·{" "}
                      {streaming.creatorBrand.seasonsLeft} temporada(s) restantes
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={endCreatorContract}
                  className="text-[10px] font-mono uppercase tracking-wider text-ink-muted hover:text-red-400 border border-line hover:border-red-500/40 px-2.5 py-1 rounded transition-colors cursor-pointer"
                >
                  Finalizar
                </button>
              </div>
              <p className="text-[11px] text-ink-secondary">
                Cobras tu bono de creador en paralelo a tu salario competitivo y recibes raids constantes en cada Watchparty o directo.
              </p>
            </div>
          ) : streaming.creatorOffers.length > 0 ? (
            <div className="space-y-2.5">
              {streaming.creatorOffers.map((off) => (
                <div
                  key={off.id}
                  className="rounded-lg border border-line bg-elevated/60 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <TeamLogo teamName={off.orgName} size={24} />
                      <div>
                        <div className="text-[13px] font-bold text-ink">{off.orgName}</div>
                        <div className="text-[10px] font-mono text-emerald-400 tabular-nums">
                          ${off.monthlySalary.toLocaleString("en-US")}/mes · +{off.followerBoostPct}%
                          seguidores · {off.seasons} temporadas
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => acceptCreatorOffer(off.id)}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-1.5 rounded cursor-pointer"
                      >
                        Firmar
                      </button>
                      <button
                        type="button"
                        onClick={() => rejectCreatorOffer(off.id)}
                        className="bg-surface hover:bg-elevated text-ink-muted border border-line text-[10px] font-mono uppercase tracking-wider px-2 py-1.5 rounded cursor-pointer"
                      >
                        Rechazar
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-ink-secondary leading-snug">{off.reason}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-line p-3.5 text-[12px] text-ink-muted leading-relaxed">
              Supera <span className="text-ink font-semibold">250k seguidores</span> y{" "}
              <span className="text-ink font-semibold">{CREATOR_UNLOCK_REP} de Reputación</span>{" "}
              para recibir ofertas de organizaciones Tier 1 (Sentinels, G2, KRÜ, T1, Fnatic, LOUD...) como creador paralelo mientras sigues compitiendo.
            </div>
          )}
        </div>

        {/* Recent Stream History */}
        <div className="bg-surface border border-line rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-ink-muted">
              Historial de Transmisiones
            </h3>
            <span className="text-[10px] font-mono text-ink-muted tabular-nums">
              {streaming.history.length} recientes
            </span>
          </div>

          {streaming.history.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line p-3.5 text-[12px] text-ink-muted">
              Aún no has emitido tu primer directo. Aprovecha tu próxima semana libre, Off-Season o baja médica para abrir stream.
            </div>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {streaming.history.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-line bg-elevated/50 p-2.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-bold text-ink truncate">{item.title}</span>
                    {item.eventTag && (
                      <span className="text-[9px] font-mono uppercase tracking-wider text-amber-300 bg-amber-500/10 border border-amber-500/25 px-1.5 py-0.5 rounded shrink-0">
                        {item.eventTag}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-[10px] font-mono text-ink-muted tabular-nums flex-wrap">
                    <span>T{item.season} · {item.phaseLabel}</span>
                    <span className="text-sky-400">Pico {formatViewers(item.peakViewers)}</span>
                    <span className="text-emerald-400">+{formatFollowers(item.followersGained)} seg.</span>
                    <span className="text-amber-300">+${item.revenue.toLocaleString("en-US")}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

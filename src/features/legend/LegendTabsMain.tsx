import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Building2,
  Crown,
  FastForward,
  Home,
  Play,
  Plus,
  Radio,
  ShoppingBag,
  Sparkles,
  Tv,
  X
} from "lucide-react";
import { useState } from "react";
import { AgentIcon } from "../../components/AgentIcon.tsx";
import { RoleIcon } from "../../components/RoleIcon.tsx";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import { AGENTS } from "../../core/index.ts";
import type { RoleName } from "../../core/index.ts";
import { useLegendStore } from "../../stores/useLegendStore.ts";
import {
  LEGEND_STAT_META,
  LEGEND_TRAININGS,
  MATCH_FOCUS_MODES,
  PERSONAL_INVESTMENTS,
  RECESS_ACTIVITIES,
  TERRITORY_LABELS
} from "./constants.ts";
import {
  buildPlayerRoleString,
  calcClubAvgOvr,
  calcLegendOvr,
  calcStatUpgradeCost,
  fmtMoney,
  getPhaseMeta
} from "./legendHelpers.ts";
import type { LegendClubTier } from "./types.ts";

function ClubEmblem({
  name,
  className = "h-10 w-10"
}: {
  name: string;
  code: string;
  color: string;
  tier: LegendClubTier;
  className?: string;
}) {
  return <TeamLogo teamName={name} className={className} />;
}

function tierTagText(tier: LegendClubTier): string {
  if (tier === "PARTNER") return "Partner VCT";
  if (tier === "VISITOR_CN") return "Visitor CN";
  if (tier === "GAME_CHANGERS") return "Game Changers";
  return "Circuito Abierto";
}

export function WeekTab() {
  const career = useLegendStore((s) => s.career);
  const setPreMatchAgent = useLegendStore((s) => s.setPreMatchAgent);
  const setPreMatchFocus = useLegendStore((s) => s.setPreMatchFocus);
  const playNextMatch = useLegendStore((s) => s.playNextMatch);
  const executeRecessActivity = useLegendStore((s) => s.executeRecessActivity);
  const advanceInjuryRecoveryWeek = useLegendStore((s) => s.advanceInjuryRecoveryWeek);
  const resolveDilemma = useLegendStore((s) => s.resolveDilemma);
  const startNextSeason = useLegendStore((s) => s.startNextSeason);
  const openSeasonRecap = useLegendStore((s) => s.openSeasonRecap);
  const setActiveTab = useLegendStore((s) => s.setActiveTab);

  if (!career) return null;
  const { player, club, nextMatch, lastMatch, pendingDilemma } = career;
  const phaseMeta = getPhaseMeta(career.phase, career.season, club.territory);
  const activeInjury = career.injury && career.injury.weeksRemaining > 0 ? career.injury : null;
  const userOvr = calcLegendOvr(player);

  const userSquadOvr = calcClubAvgOvr(
    [
      {
        n: player.username,
        r: buildPlayerRoleString(player.role, player.secondaryRole),
        aim: player.aim,
        fd: player.fd,
        clutch: player.clutch,
        entry: player.entry,
        util: player.util,
        igl: player.igl,
        conf: player.conf,
        cons: player.cons,
        pot: player.pot,
        sub: 0
      },
      ...club.teammates.slice(0, 4)
    ],
    club.coach
  );

  const oppOvr = nextMatch
    ? calcClubAvgOvr(nextMatch.opponentPlayers, nextMatch.opponentCoach)
    : 0;

  const isPartnerInPlayIns =
    club.tier === "PARTNER" &&
    (career.partnerDroppedToPlayIns ||
      career.phase === "PLAYINS_C1" ||
      career.phase === "PLAYINS_C2");

  const financialHealth =
    player.balance < 0
      ? { label: "Presión financiera (-4 Moral/paso)", cls: "text-loss" }
      : player.contractType === "PARTNER_PROTECTED"
        ? { label: `Protegido Partner (${fmtMoney(player.annualSalary)}/año)`, cls: "text-win" }
        : player.balance >= 25000
          ? { label: "Colchón estable (+2 Moral/paso)", cls: "text-win" }
          : { label: "Circuito Open (depende de bonos LAN)", cls: "text-warn" };

  return (
    <div className="space-y-5">
      {/* Partner Play-In Danger Banner */}
      {isPartnerInPlayIns && !career.eliminatedCurrentSplit && (
        <div className="flex flex-col gap-2 rounded-lg border border-warn/50 bg-warn/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-warn shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed text-ink">
              <span className="font-semibold text-warn">Alerta VCT 2027 · Partner en Play-Ins:</span>{" "}
              Al no entrar al Top 3 rumbo a Masters, {club.name} perdió su protección de franquicia y
              debe derrotar a equipos del circuito abierto para no quedar fuera de la LAN Cup.
            </div>
          </div>
          <span className="font-mono text-[11px] font-semibold text-warn whitespace-nowrap">
            Riesgo de eliminación LAN
          </span>
        </div>
      )}

      {/* Active Dilemma Panel */}
      {pendingDilemma && (
        <div className="rounded-lg border border-cyan-tac/40 bg-surface p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-mono text-[11px] font-semibold text-cyan-tac">
                Dilema de Carrera · {pendingDilemma.tag}
              </div>
              <h3 className="font-display-vct text-xl font-bold text-ink mt-0.5">
                {pendingDilemma.title}
              </h3>
            </div>
            <span className="font-mono text-[11px] text-ink-muted">Decisión pendiente</span>
          </div>
          <p className="text-sm text-ink-secondary">{pendingDilemma.body}</p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {pendingDilemma.options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => resolveDilemma(opt.id)}
                className="flex flex-col gap-1 rounded-lg border border-line-strong bg-canvas px-4 py-3 text-left hover:border-cyan-tac hover:bg-elevated transition-colors cursor-pointer"
              >
                <span className="text-xs font-semibold text-ink">{opt.label}</span>
                <span className="font-mono text-[11px] text-ink-muted">{opt.effectHint}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Focal Card: INJURY RECOVERY | OFFSEASON | RECESS MODE | NEXT OFFICIAL MATCH */}
      {activeInjury ? (
        <div className="rounded-lg border border-loss/50 bg-surface p-6 space-y-5">
          <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-loss">
                <Activity className="h-4 w-4" />
                <span>BAJA MÉDICA POR SOBRECARGA · SEVERIDAD {activeInjury.severity}</span>
              </div>
              <h2 className="font-display-vct text-3xl font-bold text-ink">
                {activeInjury.name}
              </h2>
              <p className="text-sm text-ink-secondary max-w-2xl leading-relaxed">
                {activeInjury.desc}
              </p>
            </div>
            <div className="rounded-lg border border-loss/40 bg-loss/10 px-4 py-2.5 text-right font-mono tabular-nums shrink-0">
              <div className="text-[10px] text-ink-muted uppercase">Tiempo de baja</div>
              <div className="text-xl font-bold text-loss">
                {activeInjury.weeksRemaining} / {activeInjury.totalWeeks} sem.
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-lg bg-canvas p-3.5 font-mono text-xs tabular-nums">
            <div>
              <div className="text-[10px] text-ink-muted">CAUSA CLÍNICA</div>
              <div className="font-semibold text-ink mt-0.5">{activeInjury.cause}</div>
            </div>
            <div>
              <div className="text-[10px] text-ink-muted">FATIGA ACTUAL</div>
              <div className="font-semibold text-warn mt-0.5">{player.fatigue}/100</div>
            </div>
            <div>
              <div className="text-[10px] text-ink-muted">ACTIVIDAD PERMITIDA</div>
              <div className="font-semibold text-win mt-0.5">
                {activeInjury.blocksRankedStream
                  ? "Watchparty & Chill Q&A en directo"
                  : "Todos los streams habilitados"}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-ink-secondary max-w-xl">
              Mientras cumples tu rehabilitación médica, {club.name} usará un suplente en sus series y
              puedes mantener tu audiencia activa desde la pestaña de Streaming antes de avanzar la semana.
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setActiveTab("streaming")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-win/50 bg-win/10 px-4 py-2.5 text-xs font-semibold text-win hover:bg-win/20 transition-colors cursor-pointer"
              >
                <Radio className="h-3.5 w-3.5" />
                <span>Abrir Modo Streamer (EN VIVO)</span>
              </button>
              <button
                type="button"
                onClick={advanceInjuryRecoveryWeek}
                className="inline-flex items-center gap-2 rounded-lg bg-vct px-5 py-2.5 text-xs font-semibold text-white hover:bg-vct-hover transition-colors cursor-pointer"
              >
                <span>Avanzar Semana de Recuperación</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      ) : career.phase === "OFFSEASON" ? (
        <div className="rounded-lg border border-line bg-surface p-6 space-y-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-line pb-4">
            <div className="space-y-1">
              <div className="font-mono text-xs text-cyan-tac font-semibold">
                Cierre de Temporada {career.season} · Roster Mania Abierto
              </div>
              <h2 className="font-display-vct text-3xl font-bold text-ink">
                Off-Season & Mercado Global
              </h2>
              <p className="text-sm text-ink-secondary max-w-2xl">
                Revisa tus ofertas de equipos Partner o solicita Tryouts en la pestaña de contratos
                antes de iniciar la temporada {career.season + 1}. El Map Pool rotará 2 mapas
                automáticamente al comenzar el nuevo año.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {(career.seasonRecaps || []).some((r) => r.season === career.season) && (
                <button
                  type="button"
                  onClick={() => openSeasonRecap(career.season)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-warn/50 bg-warn/10 px-4 py-2.5 text-xs font-semibold text-warn hover:bg-warn/20 transition-colors cursor-pointer"
                >
                  <Crown className="h-3.5 w-3.5" />
                  <span>Gala & Premios T{career.season}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab("offers")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-canvas px-4 py-2.5 text-xs font-semibold text-ink hover:bg-elevated transition-colors cursor-pointer"
              >
                <span>Ver Ofertas ({career.offers.length})</span>
              </button>
              <button
                type="button"
                onClick={startNextSeason}
                className="inline-flex items-center gap-2 rounded-lg bg-vct px-5 py-2.5 text-xs font-semibold text-white hover:bg-vct-hover transition-colors cursor-pointer"
              >
                <span>Iniciar Temporada {career.season + 1}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono tabular-nums text-xs">
            <div className="rounded-md bg-canvas p-3">
              <div className="text-ink-muted">Mapas T{career.season}</div>
              <div className="text-lg font-bold text-ink mt-0.5">{player.seasonMaps}</div>
            </div>
            <div className="rounded-md bg-canvas p-3">
              <div className="text-ink-muted">Rating Medio</div>
              <div className="text-lg font-bold text-win mt-0.5">
                {player.seasonMaps > 0
                  ? (player.seasonRatingSum / player.seasonMaps).toFixed(2)
                  : "—"}
              </div>
            </div>
            <div className="rounded-md bg-canvas p-3">
              <div className="text-ink-muted">MVPs del Año</div>
              <div className="text-lg font-bold text-warn mt-0.5">{player.seasonMvps}</div>
            </div>
            <div className="rounded-md bg-canvas p-3">
              <div className="text-ink-muted">SP Disponibles</div>
              <div className="text-lg font-bold text-cyan-tac mt-0.5">{player.skillPoints} SP</div>
            </div>
          </div>
        </div>
      ) : career.eliminatedCurrentSplit && career.recessWeeksRemaining > 0 ? (
        /* ACTIVE RECESS WEEKS (NO EMPTY CLICKS WHEN ELIMINATED!) */
        <div className="rounded-lg border border-line bg-surface p-6 space-y-5">
          <div className="flex flex-col gap-2 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="font-mono text-xs text-warn font-semibold">
                Modo Receso Competitivo · {career.recessWeeksRemaining} semana(s) hasta la próxima fase
              </div>
              <h2 className="font-display-vct text-3xl font-bold text-ink">
                Aprovecha tu Pausa Sin Torneo Oficial
              </h2>
              <p className="text-sm text-ink-secondary max-w-2xl">
                {club.name} quedó fuera de la LAN actual. En lugar de esperar sin hacer nada,
                elige cómo invertir esta semana para mejorar más rápido, generar ingresos o buscar
                una oferta de emergencia.
              </p>
            </div>
            {player.learning && (
              <div className="font-mono text-xs text-cyan-tac shrink-0">
                Aprendiendo {player.learning.target} ({player.learning.done}/{player.learning.total})
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {RECESS_ACTIVITIES.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => executeRecessActivity(act.id)}
                className="flex flex-col justify-between gap-3 rounded-lg border border-line-strong bg-canvas p-4 text-left hover:border-vct hover:bg-elevated transition-colors cursor-pointer"
              >
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-ink">{act.title}</div>
                  <p className="text-xs text-ink-secondary leading-relaxed">{act.subtitle}</p>
                </div>
                <div className="flex items-center justify-between border-t border-line pt-2.5">
                  <span className="font-mono text-[11px] font-medium text-cyan-tac">
                    {act.effectsText}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : (
        nextMatch && (
          /* NEXT OFFICIAL MATCH FOCAL PANEL */
          <div className="rounded-lg border border-line bg-surface p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3.5">
              <div className="space-y-0.5">
                <div className="font-mono text-xs text-vct font-semibold">
                  {phaseMeta.label} {career.season}
                  {phaseMeta.venueLabel ? ` · ${phaseMeta.venueLabel}` : ""} · {nextMatch.stageLabel} · BO{nextMatch.format}
                </div>
                <div className="text-xs text-ink-secondary">{nextMatch.stakesLabel}</div>
              </div>
              <div className="font-mono text-xs text-ink-muted">
                {nextMatch.isFinal
                  ? "Gran Final"
                  : nextMatch.isElimination
                    ? "Eliminación Directa"
                    : nextMatch.isQualificationMatch
                      ? "Partido de Clasificación"
                      : "Serie Oficial"}
              </div>
            </div>

            {/* Matchup Banner */}
            <div className="grid grid-cols-1 items-center gap-4 rounded-lg bg-canvas px-4 py-4 md:grid-cols-11">
              <div className="md:col-span-5 flex items-center gap-3.5">
                <ClubEmblem
                  name={club.name}
                  code={club.code}
                  color={club.color}
                  tier={club.tier}
                  className="h-12 w-12"
                />
                <div className="min-w-0">
                  <div className="font-display-vct text-2xl font-bold text-ink truncate">
                    {club.name}
                  </div>
                  <div className="font-mono text-xs text-ink-muted tabular-nums">
                    {tierTagText(club.tier)} · OVR {userSquadOvr} · DT {club.coach.n}
                  </div>
                </div>
              </div>

              <div className="md:col-span-1 text-center font-display-vct text-xl font-bold text-ink-muted">
                VS
              </div>

              <div className="md:col-span-5 flex items-center justify-start md:justify-end gap-3.5">
                <div className="min-w-0 md:text-right order-2 md:order-1">
                  <div className="font-display-vct text-2xl font-bold text-ink truncate">
                    {nextMatch.opponentName}
                  </div>
                  <div className="font-mono text-xs text-ink-muted tabular-nums">
                    {tierTagText(nextMatch.opponentTier)} · OVR {oppOvr} ·{" "}
                    {TERRITORY_LABELS[nextMatch.opponentTerritory]}
                  </div>
                </div>
                <div className="order-1 md:order-2">
                  <ClubEmblem
                    name={nextMatch.opponentName}
                    code={nextMatch.opponentCode}
                    color={nextMatch.opponentColor}
                    tier={nextMatch.opponentTier}
                    className="h-12 w-12"
                  />
                </div>
              </div>
            </div>

            {/* Pre-Match Preparation: Preferred Agent + Focus Posture */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="lg:col-span-5 space-y-2">
                <div className="text-xs font-medium text-ink-secondary">
                  Agente preferido para esta serie
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPreMatchAgent(null)}
                    className={`rounded-md border px-2.5 py-1.5 font-mono text-xs transition-colors cursor-pointer ${
                      career.preMatchAgent === null
                        ? "border-vct bg-vct/10 text-ink font-semibold"
                        : "border-line bg-canvas text-ink-muted hover:text-ink"
                    }`}
                  >
                    Auto Coach
                  </button>
                  {player._agentPool.map((ag) => (
                    <button
                      key={ag}
                      type="button"
                      onClick={() => setPreMatchAgent(ag)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-mono text-xs transition-colors cursor-pointer ${
                        career.preMatchAgent === ag
                          ? "border-vct bg-vct/10 text-ink font-semibold"
                          : "border-line bg-canvas text-ink-secondary hover:text-ink"
                      }`}
                    >
                      <AgentIcon agent={ag} size={16} />
                      <span>{ag}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-7 space-y-2">
                <div className="text-xs font-medium text-ink-secondary">
                  Enfoque táctico individual
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {MATCH_FOCUS_MODES.map((m) => {
                    const active = career.preMatchFocus === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPreMatchFocus(m.id)}
                        title={m.desc}
                        className={`rounded-md border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                          active
                            ? "border-vct bg-vct/10 text-ink"
                            : "border-line bg-canvas text-ink-secondary hover:border-line-strong hover:text-ink"
                        }`}
                      >
                        <div className="text-xs font-semibold whitespace-nowrap">{m.short}</div>
                        <div className="text-[10px] text-ink-muted line-clamp-1 mt-0.5">
                          {m.statNote.split("·")[0]}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="font-mono text-[11px] text-ink-muted">
                  {MATCH_FOCUS_MODES.find((m) => m.id === career.preMatchFocus)?.statNote}
                </p>
              </div>
            </div>

            {/* Primary & Secondary CTAs */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <div className="font-mono text-xs text-ink-muted">
                En vivo incluye Radar 2D + 1–2 Decisiones Clave del Jugador en rondas bisagra.
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => playNextMatch(false)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-canvas px-4 py-2.5 text-xs font-semibold text-ink hover:bg-elevated transition-colors whitespace-nowrap cursor-pointer"
                >
                  <FastForward className="h-3.5 w-3.5 text-ink-secondary" />
                  <span>Simular Rápido</span>
                </button>
                <button
                  type="button"
                  onClick={() => playNextMatch(true)}
                  className="inline-flex items-center gap-2 rounded-lg bg-vct px-5 py-2.5 text-xs font-semibold text-white hover:bg-vct-hover transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Tv className="h-3.5 w-3.5" />
                  <span>Jugar Partido en Vivo (2D)</span>
                </button>
              </div>
            </div>
          </div>
        )
      )}

      {/* Lower Split: Player Status + Last Match Summary + Squad Table */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* Left: Status & Last Match */}
        <div className="lg:col-span-5 space-y-5">
          {/* Player Condition */}
          <div className="rounded-lg border border-line bg-surface p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display-vct text-lg font-bold text-ink">
                Estado del Jugador
              </h3>
              <span className="font-mono text-xs text-ink-muted">
                Rol: {player.rosterRole === "STAR" ? "Estrella" : player.rosterRole === "STARTER" ? "Titular" : "6to Hombre"}
              </span>
            </div>

            <div className="space-y-2.5 font-mono text-xs tabular-nums">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-ink-secondary">Moral</span>
                  <span className={player.morale >= 70 ? "text-win" : player.morale <= 45 ? "text-loss" : "text-ink"}>
                    {player.morale}/100
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-canvas overflow-hidden">
                  <div className="h-full bg-win rounded-full" style={{ width: `${player.morale}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-ink-secondary">Fatiga</span>
                  <span className={player.fatigue >= 65 ? "text-loss" : player.fatigue >= 45 ? "text-warn" : "text-ink"}>
                    {player.fatigue}/100
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-canvas overflow-hidden">
                  <div
                    className={`h-full rounded-full ${player.fatigue >= 65 ? "bg-loss" : player.fatigue >= 45 ? "bg-warn" : "bg-cyan-tac"}`}
                    style={{ width: `${player.fatigue}%` }}
                  />
                </div>
                {player.fatigue >= 82 && !activeInjury && (
                  <div className="mt-1 text-[10.5px] text-loss">
                    Alerta física: al llegar a 100 de fatiga sufrirás una lesión por sobrecarga.
                  </div>
                )}
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-ink-secondary">Confianza del Coach</span>
                  <span className="text-ink">{player.coachTrust}/100</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-canvas overflow-hidden">
                  <div
                    className="h-full bg-cyan-tac rounded-full"
                    style={{ width: `${player.coachTrust}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="border-t border-line pt-3 text-xs flex items-center justify-between gap-2">
              <span className="text-ink-muted">Estabilidad</span>
              <span className={`font-mono font-medium ${financialHealth.cls}`}>
                {financialHealth.label}
              </span>
            </div>
          </div>

          {/* Last Match Summary */}
          {lastMatch && (
            <div className="rounded-lg border border-line bg-surface p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display-vct text-lg font-bold text-ink">Última Serie</h3>
                <span
                  className={`font-mono text-xs font-bold ${
                    lastMatch.won ? "text-win" : "text-loss"
                  }`}
                >
                  {lastMatch.won ? "VICTORIA" : "DERROTA"} {lastMatch.scoreStr}
                </span>
              </div>
              <div className="text-xs text-ink-secondary">
                {lastMatch.stageLabel} vs <span className="font-semibold text-ink">{lastMatch.opponentName}</span>
              </div>
              <div className="grid grid-cols-4 gap-2 rounded-md bg-canvas p-3 font-mono text-xs tabular-nums">
                <div>
                  <div className="text-[10px] text-ink-muted">Agente</div>
                  <div className="inline-flex items-center gap-1.5 font-semibold text-ink mt-0.5">
                    <AgentIcon agent={lastMatch.userAgent} size={16} />
                    <span>{lastMatch.userAgent}</span>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-ink-muted">Rating 2.0</div>
                  <div className={`font-bold ${lastMatch.userRating >= 1.1 ? "text-win" : "text-ink"}`}>
                    {lastMatch.userRating.toFixed(2)} {lastMatch.isMvp ? "★" : ""}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-ink-muted">ACS</div>
                  <div className="font-semibold text-ink">{lastMatch.userAcs}</div>
                </div>
                <div>
                  <div className="text-[10px] text-ink-muted">K / D / A</div>
                  <div className="font-semibold text-ink">
                    {lastMatch.userKills}/{lastMatch.userDeaths}/{lastMatch.userAssists}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-ink-muted tabular-nums">
                <span className="text-cyan-tac">+{lastMatch.spEarned} SP</span>
                <span>+{lastMatch.xpEarned} XP</span>
                {lastMatch.moneyEarned > 0 && (
                  <span className="text-win">+{fmtMoney(lastMatch.moneyEarned)}</span>
                )}
                {lastMatch.cpEarned > 0 && (
                  <span className="text-warn">+{lastMatch.cpEarned} CP</span>
                )}
              </div>
              {lastMatch.decisionsSummary.length > 0 && (
                <div className="border-t border-line pt-2.5 space-y-1">
                  {lastMatch.decisionsSummary.map((line, i) => (
                    <p key={i} className="text-[11px] text-ink-secondary">
                      · {line}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Current Roster Table */}
        <div className="lg:col-span-7 rounded-lg border border-line bg-surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div>
              <h3 className="font-display-vct text-lg font-bold text-ink">
                Quinteto Actual · {club.name}
              </h3>
              <p className="font-mono text-[11px] text-ink-muted">
                DT {club.coach.n} · Entrenamiento {club.trainingQuality.toFixed(1)}/10 · Continuidad {club.continuityCount}/5
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-ink tabular-nums">
              OVR {userSquadOvr}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-line bg-canvas/60 font-mono text-[10.5px] text-ink-muted">
                  <th className="px-4 py-2.5 text-left font-medium">Jugador</th>
                  <th className="px-3 py-2.5 text-left font-medium">Rol</th>
                  <th className="px-2 py-2.5 text-right font-medium">OVR</th>
                  <th className="px-2 py-2.5 text-right font-medium">AIM</th>
                  <th className="px-2 py-2.5 text-right font-medium">CLU</th>
                  <th className="px-2 py-2.5 text-right font-medium">UTI</th>
                  <th className="px-3 py-2.5 text-right font-medium">Edad</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line font-mono tabular-nums">
                <tr className="bg-vct/10">
                  <td className="px-4 py-2.5 font-sans font-semibold text-vct">
                    {player.flag} {player.username} (Tú)
                  </td>
                  <td className="px-3 py-2.5 font-sans text-ink">
                    <span className="inline-flex items-center gap-1.5">
                      <RoleIcon roleStr={player.role} className="h-3.5 w-3.5" />
                      {buildPlayerRoleString(player.role, player.secondaryRole)}
                    </span>
                  </td>
                  <td className="px-2 py-2.5 text-right font-bold text-ink">{userOvr}</td>
                  <td className="px-2 py-2.5 text-right text-ink">{player.aim}</td>
                  <td className="px-2 py-2.5 text-right text-ink">{player.clutch}</td>
                  <td className="px-2 py-2.5 text-right text-ink">{player.util}</td>
                  <td className="px-3 py-2.5 text-right text-ink-secondary">{player.age}</td>
                </tr>
                {club.teammates.slice(0, 4).map((m) => (
                  <tr key={m.n} className="hover:bg-elevated/40">
                    <td className="px-4 py-2.5 font-sans font-medium text-ink">{m.n}</td>
                    <td className="px-3 py-2.5 font-sans text-ink-secondary">
                      <span className="inline-flex items-center gap-1.5">
                        <RoleIcon roleStr={m.r} className="h-3.5 w-3.5" />
                        {m.r}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-right font-semibold text-ink">
                      {calcLegendOvr(m)}
                    </td>
                    <td className="px-2 py-2.5 text-right text-ink-secondary">{m.aim}</td>
                    <td className="px-2 py-2.5 text-right text-ink-secondary">{m.clutch}</td>
                    <td className="px-2 py-2.5 text-right text-ink-secondary">{m.util}</td>
                    <td className="px-3 py-2.5 text-right text-ink-muted">{m.age}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProfileTab() {
  const career = useLegendStore((s) => s.career);
  const spendSkillPoint = useLegendStore((s) => s.spendSkillPoint);
  const setWeeklyTraining = useLegendStore((s) => s.setWeeklyTraining);
  const startLearning = useLegendStore((s) => s.startLearning);
  const cancelLearning = useLegendStore((s) => s.cancelLearning);
  const buyInvestment = useLegendStore((s) => s.buyInvestment);

  const [agentToLearn, setAgentToLearn] = useState<string>("Hush");
  const [roleToLearn, setRoleToLearn] = useState<RoleName | "IGL">("IGL");

  if (!career) return null;
  const { player } = career;
  const ovr = calcLegendOvr(player);
  const maxStatCap = Math.min(99, player.pot + 2);

  const availableAgentsToLearn = Object.keys(AGENTS).filter(
    (ag) => !player._agentPool.includes(ag)
  );
  const effectiveAgentChoice = availableAgentsToLearn.includes(agentToLearn)
    ? agentToLearn
    : availableAgentsToLearn[0] || "";

  const secondaryRoleOptions: Array<RoleName | "IGL"> = (
    ["IGL", "Duelista", "Iniciador", "Controlador", "Centinela", "Flex"] as const
  ).filter((r) => r !== player.role && r !== player.secondaryRole);

  const effectiveRoleChoice = secondaryRoleOptions.includes(roleToLearn)
    ? roleToLearn
    : secondaryRoleOptions[0] || "IGL";

  return (
    <div className="space-y-6">
      {/* Top Grid: Manual SP Allocation + Weekly Training */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* 8 Attributes & SP Upgrades */}
        <div className="lg:col-span-7 rounded-lg border border-line bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div>
              <h2 className="font-display-vct text-2xl font-bold text-ink">
                Desarrollo de Atributos
              </h2>
              <p className="font-mono text-xs text-ink-muted tabular-nums">
                OVR {ovr} · POT {player.pot} · Tope actual {maxStatCap} · Progreso XP {player.xp}/100
              </p>
            </div>
            <div className="text-right font-mono tabular-nums">
              <div className="text-[11px] text-ink-muted">Puntos disponibles</div>
              <div className="text-xl font-bold text-cyan-tac">{player.skillPoints} SP</div>
            </div>
          </div>

          <div className="divide-y divide-line">
            {LEGEND_STAT_META.map((st) => {
              const val = player[st.key];
              const delta = player.deltas[st.key] || 0;
              const cost = calcStatUpgradeCost(val);
              const atCap = val >= maxStatCap;
              const canAfford = !atCap && player.skillPoints >= cost;
              const pct = Math.min(100, Math.max(15, Math.round(((val - 45) / 55) * 100)));

              return (
                <div
                  key={st.key}
                  className="grid grid-cols-12 items-center gap-3 py-2.5 text-xs"
                >
                  <div className="col-span-5 sm:col-span-4 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-ink w-8">{st.short}</span>
                      <span className="font-medium text-ink truncate">{st.label}</span>
                    </div>
                    <div className="text-[11px] text-ink-muted truncate">{st.desc}</div>
                  </div>

                  <div className="col-span-3 sm:col-span-4">
                    <div className="h-1.5 w-full rounded-full bg-canvas overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          val >= 88 ? "bg-warn" : val >= 80 ? "bg-win" : "bg-cyan-tac"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="col-span-4 flex items-center justify-end gap-2.5 font-mono tabular-nums">
                    {delta > 0 && <span className="text-[11px] text-win">+{delta}</span>}
                    <span className="text-sm font-bold text-ink w-6 text-right">{val}</span>
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => spendSkillPoint(st.key)}
                      className="inline-flex items-center gap-1 rounded-md border border-line-strong bg-canvas px-2.5 py-1 text-[11px] font-semibold text-ink hover:border-vct hover:bg-elevated disabled:opacity-35 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      <span>{atCap ? "MAX" : `${cost} SP`}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Weekly Training & Agent/Role Lab */}
        <div className="lg:col-span-5 space-y-5">
          {/* Weekly Training Selector */}
          <div className="rounded-lg border border-line bg-surface p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display-vct text-xl font-bold text-ink">
                Rutina de Entrenamiento Semanal
              </h3>
              <span className="font-mono text-[11px] text-ink-muted">Se aplica tras cada serie</span>
            </div>
            <div className="space-y-2">
              {LEGEND_TRAININGS.map((tr) => {
                const active = career.weeklyTraining === tr.id;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => setWeeklyTraining(tr.id)}
                    className={`flex w-full items-start justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                      active
                        ? "border-vct bg-vct/10 text-ink"
                        : "border-line bg-canvas text-ink-secondary hover:border-line-strong"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-ink">{tr.label}</div>
                      <div className="text-[11px] text-ink-muted">{tr.desc}</div>
                    </div>
                    <div className="text-right font-mono text-[10.5px] tabular-nums shrink-0">
                      <div className="text-cyan-tac">+{tr.xpBonus} XP</div>
                      <div className={tr.fatigueDelta < 0 ? "text-win" : "text-ink-muted"}>
                        {tr.fatigueDelta > 0 ? `+${tr.fatigueDelta}` : tr.fatigueDelta} Fat
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Agent & Secondary Role Lab */}
          <div className="rounded-lg border border-line bg-surface p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-cyan-tac" />
                <h3 className="font-display-vct text-xl font-bold text-ink">
                  Laboratorio de Agentes y Rol
                </h3>
              </div>
              <span className="font-mono text-[11px] text-ink-muted">
                Hush: {player.hushProgress}%
              </span>
            </div>

            <div className="text-xs space-y-1.5">
              <div className="text-ink-muted">Pool de confort ({player._agentPool.length}):</div>
              <div className="flex flex-wrap gap-1.5">
                {player._agentPool.map((ag) => (
                  <span
                    key={ag}
                    className="inline-flex items-center gap-1.5 rounded-md border border-line bg-canvas px-2 py-1 font-mono text-[11px] text-ink"
                  >
                    <AgentIcon agent={ag} size={16} />
                    <span>{ag}</span>
                  </span>
                ))}
              </div>
            </div>

            {player.learning ? (
              <div className="rounded-md bg-canvas p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                    <span>
                      Estudiando {player.learning.type === "agent" ? "Agente" : "Rol"}:
                    </span>
                    {player.learning.type === "agent" && (
                      <AgentIcon agent={player.learning.target} size={16} />
                    )}
                    <span className="text-cyan-tac">{player.learning.target}</span>
                  </span>
                  <button
                    type="button"
                    onClick={cancelLearning}
                    className="inline-flex items-center gap-1 text-[11px] text-ink-muted hover:text-loss cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                    <span>Cancelar</span>
                  </button>
                </div>
                <div className="h-1.5 w-full rounded-full bg-surface overflow-hidden">
                  <div
                    className="h-full bg-cyan-tac rounded-full"
                    style={{
                      width: `${Math.round((player.learning.done / player.learning.total) * 100)}%`
                    }}
                  />
                </div>
                <div className="font-mono text-[11px] text-ink-muted tabular-nums">
                  Avance: {player.learning.done} / {player.learning.total} pasos (el Bootcamp en Receso
                  avanza x2)
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {availableAgentsToLearn.length > 0 && (
                  <div className="flex items-center gap-2">
                    <select
                      value={effectiveAgentChoice}
                      onChange={(e) => setAgentToLearn(e.target.value)}
                      className="flex-1 rounded-md border border-line-strong bg-canvas px-3 py-2 font-mono text-xs text-ink focus:border-vct focus:outline-none"
                    >
                      {availableAgentsToLearn.map((ag) => (
                        <option key={ag} value={ag}>
                          {ag} ({AGENTS[ag].role})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => startLearning("agent", effectiveAgentChoice)}
                      className="rounded-md bg-elevated border border-line-strong px-3 py-2 text-xs font-semibold text-ink hover:border-vct whitespace-nowrap cursor-pointer"
                    >
                      Aprender Agente
                    </button>
                  </div>
                )}

                {secondaryRoleOptions.length > 0 && (
                  <div className="flex items-center gap-2">
                    <select
                      value={effectiveRoleChoice}
                      onChange={(e) => setRoleToLearn(e.target.value as RoleName | "IGL")}
                      className="flex-1 rounded-md border border-line-strong bg-canvas px-3 py-2 font-mono text-xs text-ink focus:border-vct focus:outline-none"
                    >
                      {secondaryRoleOptions.map((r) => (
                        <option key={r} value={r}>
                          Rol secundario: {r}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => startLearning("role", effectiveRoleChoice)}
                      className="rounded-md bg-elevated border border-line-strong px-3 py-2 text-xs font-semibold text-ink hover:border-vct whitespace-nowrap cursor-pointer"
                    >
                      Entrenar Rol
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Personal Career & Lifestyle Investments (Real Economy Impact) */}
      <div className="rounded-lg border border-line bg-surface p-5 space-y-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between border-b border-line pb-3">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-4 w-4 text-warn" />
            <div>
              <h2 className="font-display-vct text-2xl font-bold text-ink">
                Inversiones de Carrera & Patrimonio Personal
              </h2>
              <p className="text-xs text-ink-secondary">
                Contrata staff competitivo (fisioterapeuta, asesor de media, coach) y compra bienes
                personales que elevan tu Confianza, Moral e imagen VCT.
              </p>
            </div>
          </div>
          <div className="font-mono text-sm tabular-nums">
            <span className="text-ink-muted mr-2">Patrimonio líquido:</span>
            <span className={player.balance >= 0 ? "font-bold text-win" : "font-bold text-loss"}>
              {fmtMoney(player.balance)}
            </span>
          </div>
        </div>

        {/* Category 1: Competitive Staff & Performance */}
        <div className="space-y-3">
          <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-cyan-tac">
            Staff & Rendimiento Competitivo
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {PERSONAL_INVESTMENTS.filter((i) => i.category === "competitive").map((inv) => {
              const curLvl = player.investments[inv.key] || 0;
              const isMax = curLvl >= 3;
              const nextCost = isMax ? 0 : inv.costs[curLvl];
              const canBuy = !isMax && player.balance >= nextCost;

              return (
                <div
                  key={inv.key}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-line bg-canvas p-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span className="text-ink-muted">Nivel {curLvl}/3</span>
                      <span className="text-cyan-tac font-semibold">
                        {curLvl > 0 ? inv.levelLabels[curLvl - 1] : "Sin contratar"}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-ink">{inv.title}</div>
                    <p className="text-xs text-ink-secondary leading-relaxed">{inv.subtitle}</p>
                    <div className="grid grid-cols-3 gap-1 pt-1">
                      {[1, 2, 3].map((step) => (
                        <div
                          key={step}
                          className={`h-1.5 rounded-full ${
                            curLvl >= step ? "bg-cyan-tac" : "bg-surface"
                          }`}
                        />
                      ))}
                    </div>
                    <p className="font-mono text-[11px] text-ink-muted leading-snug">
                      {inv.effectPerLevel}
                    </p>
                    {inv.immediateBonusText && (
                      <p className="font-mono text-[10.5px] text-win">{inv.immediateBonusText}</p>
                    )}
                  </div>

                  {isMax ? (
                    <div className="flex items-center justify-center gap-1.5 rounded-md bg-win/10 py-2 font-mono text-xs font-semibold text-win">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Nivel Máximo</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!canBuy}
                      onClick={() => buyInvestment(inv.key)}
                      className="flex w-full items-center justify-between rounded-md border border-line-strong bg-surface px-3 py-2 font-mono text-xs font-semibold text-ink hover:border-vct hover:bg-elevated disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <span className="truncate mr-2">
                        Nv.{curLvl + 1} · {inv.levelLabels[curLvl]}
                      </span>
                      <span className={canBuy ? "text-win shrink-0" : "text-ink-muted shrink-0"}>
                        {fmtMoney(nextCost)}
                      </span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Category 2: Personal Assets & Lifestyle */}
        <div className="space-y-3 border-t border-line pt-4">
          <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-warn">
            <Home className="h-3.5 w-3.5" />
            <span>Patrimonio Personal & Estilo de Vida</span>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {PERSONAL_INVESTMENTS.filter((i) => i.category === "lifestyle").map((inv) => {
              const curLvl = player.investments[inv.key] || 0;
              const isMax = curLvl >= 3;
              const nextCost = isMax ? 0 : inv.costs[curLvl];
              const canBuy = !isMax && player.balance >= nextCost;

              return (
                <div
                  key={inv.key}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-warn/35 bg-canvas p-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span className="text-ink-muted">Nivel {curLvl}/3</span>
                      <span className="text-warn font-semibold">
                        {curLvl > 0 ? inv.levelLabels[curLvl - 1] : "Sin propiedad"}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-ink">{inv.title}</div>
                    <p className="text-xs text-ink-secondary leading-relaxed">{inv.subtitle}</p>
                    <div className="grid grid-cols-3 gap-1 pt-1">
                      {[1, 2, 3].map((step) => (
                        <div
                          key={step}
                          className={`h-1.5 rounded-full ${
                            curLvl >= step ? "bg-warn" : "bg-surface"
                          }`}
                        />
                      ))}
                    </div>
                    <p className="font-mono text-[11px] text-ink-muted leading-snug">
                      {inv.effectPerLevel}
                    </p>
                    {inv.immediateBonusText && (
                      <p className="font-mono text-[10.5px] font-semibold text-win">
                        {inv.immediateBonusText}
                      </p>
                    )}
                  </div>

                  {isMax ? (
                    <div className="flex items-center justify-center gap-1.5 rounded-md bg-win/10 py-2 font-mono text-xs font-semibold text-win">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Patrimonio Máximo</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!canBuy}
                      onClick={() => buyInvestment(inv.key)}
                      className="flex w-full items-center justify-between rounded-md border border-line-strong bg-surface px-3 py-2 font-mono text-xs font-semibold text-ink hover:border-warn hover:bg-elevated disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <span className="truncate mr-2">
                        Comprar: {inv.levelLabels[curLvl]}
                      </span>
                      <span className={canBuy ? "text-win shrink-0" : "text-ink-muted shrink-0"}>
                        {fmtMoney(nextCost)}
                      </span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Category 3: Late-Game Legacy & Empire Investments */}
        <div className="space-y-3 border-t border-line pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-vct">
              <Building2 className="h-3.5 w-3.5" />
              <span>Inversiones de Legado & Imperio (Late-Game)</span>
            </div>
            <span className="font-mono text-[11px] text-ink-muted">
              Proyectos de alto patrimonio: generan dividendos cada serie y potencian tu marca global
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {PERSONAL_INVESTMENTS.filter((i) => i.category === "legacy").map((inv) => {
              const curLvl = player.investments[inv.key] || 0;
              const isMax = curLvl >= 3;
              const nextCost = isMax ? 0 : inv.costs[curLvl];
              const canBuy = !isMax && player.balance >= nextCost;

              return (
                <div
                  key={inv.key}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-vct/40 bg-canvas p-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span className="text-ink-muted">Nivel {curLvl}/3</span>
                      <span className="text-vct font-semibold">
                        {curLvl > 0 ? inv.levelLabels[curLvl - 1] : "Sin fundar"}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-ink">{inv.title}</div>
                    <p className="text-xs text-ink-secondary leading-relaxed">{inv.subtitle}</p>
                    <div className="grid grid-cols-3 gap-1 pt-1">
                      {[1, 2, 3].map((step) => (
                        <div
                          key={step}
                          className={`h-1.5 rounded-full ${
                            curLvl >= step ? "bg-vct" : "bg-surface"
                          }`}
                        />
                      ))}
                    </div>
                    <p className="font-mono text-[11px] text-ink-muted leading-snug">
                      {inv.effectPerLevel}
                    </p>
                    {inv.immediateBonusText && (
                      <p className="font-mono text-[10.5px] font-semibold text-win">
                        {inv.immediateBonusText}
                      </p>
                    )}
                  </div>

                  {isMax ? (
                    <div className="flex items-center justify-center gap-1.5 rounded-md bg-win/10 py-2 font-mono text-xs font-semibold text-win">
                      <Crown className="h-3.5 w-3.5" />
                      <span>Imperio Consolidado</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!canBuy}
                      onClick={() => buyInvestment(inv.key)}
                      className="flex w-full items-center justify-between rounded-md border border-line-strong bg-surface px-3 py-2 font-mono text-xs font-semibold text-ink hover:border-vct hover:bg-elevated disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <span className="truncate mr-2">
                        Fundar Nv.{curLvl + 1}: {inv.levelLabels[curLvl]}
                      </span>
                      <span className={canBuy ? "text-win shrink-0" : "text-ink-muted shrink-0"}>
                        {fmtMoney(nextCost)}
                      </span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Quick shortcut back to match */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => useLegendStore.getState().setActiveTab("week")}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
        >
          <Play className="h-3.5 w-3.5 text-vct" />
          <span>Volver a Mi Semana y Partido</span>
        </button>
      </div>
    </div>
  );
}

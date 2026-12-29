import { Award, Flame, MessageSquare, X } from "lucide-react";
import { useState } from "react";
import {
  AGENTS,
  ALL_MAPS,
  ALL_MAP_NAMES,
  HUSH_MASTERY,
  calcCoachOvr,
  draftTeamComp,
  findPendingRecordRematch,
  formatRecordValue,
  getCoachTier,
  getPlayerActiveWorldRecords,
  getSeasonVenues,
  resolveCareerMetaPatch,
  resolveClubAccent,
  resolveHeroOpponentAccent
} from "../../core/index.ts";
import type { CoreRole, MapName, RoleName } from "../../core/index.ts";
import { BALANCE_CONFIG } from "../../core/balanceConfig.ts";
import { AgentIcon } from "../../components/AgentIcon.tsx";
import { Meter } from "../../components/Meter.tsx";
import { NewsCarousel, type CarouselNewsItem } from "../../components/NewsCarousel.tsx";
import { RoleIcon } from "../../components/RoleIcon.tsx";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import { useManagerStore } from "../../stores/useManagerStore.ts";
import { useUiStore } from "../../stores/useUiStore.ts";
import {
  COACH_COURSES,
  LEARNABLE_ROLES,
  PLAYER_PLANS,
  TRAINING_MODES
} from "./constants.ts";
import {
  calcClubSalaryCap,
  calcWeeklyLuxuryTax,
  getRosterChemistrySummary
} from "./economyRules.ts";
import {
  getRivalryRecord,
  getRivalryTierLabel,
  isClasicoHeat
} from "./dilemmasAndRivalries.ts";
import {
  calcLearningWeeks,
  calcManagerReputation,
  calcPlayerOvr,
  calcRosterOvr,
  evaluateSeasonObjective,
  fmtMoney,
  getAgentSpecLabel,
  getDiffCfg,
  getKnownAgentsForPlayer,
  getMatchesForWeek,
  getPlayerRoleDistance,
  getUserByeInfoForWeek,
  getWeekPhaseName,
  isTravelWeek
} from "./managerHelpers.ts";
import { formatPlayerPotDisplay, isPlayerPotHidden } from "./managerProfile.ts";
import {
  canTalkToPlayer,
  detectPlayerTalkTopic,
  getActivePromiseForPlayer,
  getTalkConcernMeta,
  getTalkOptionsForTopic,
  syncManagerTalkWindow
} from "./managerTalks.ts";
import { computeChallengersStandings } from "./customClubEngine.ts";
import {
  ADAPTATION_CONFIG,
  evaluateLineupAdaptation,
  formatAdaptationSpeedDisplay,
  getPlayerAdaptationPct
} from "./adaptationEngine.ts";
import type { PlayerPlanId } from "./types.ts";

export function HubTab() {
  const M = useManagerStore((s) => s.career);
  const lastSeriesRef = useManagerStore((s) => s.lastSeriesRef);
  const advanceWeek = useManagerStore((s) => s.advanceWeek);
  const skipToNextMatch = useManagerStore((s) => s.skipToNextMatch);
  const setTraining = useManagerStore((s) => s.setTraining);
  const setPrepMap = useManagerStore((s) => s.setPrepMap);
  const setActiveTab = useManagerStore((s) => s.setActiveTab);
  const respondSponsor = useManagerStore((s) => s.respondSponsor);
  const acceptJobOffer = useManagerStore((s) => s.acceptJobOffer);
  const dismissJobOffers = useManagerStore((s) => s.dismissJobOffers);
  const respondOffer = useManagerStore((s) => s.respondOffer);
  const openSellNeg = useManagerStore((s) => s.openSellNeg);
  const openLastBoxscore = useManagerStore((s) => s.openLastBoxscore);
  const resolveDilemma = useManagerStore((s) => s.resolveDilemma);
  const setRivalryPreMatchStance = useManagerStore((s) => s.setRivalryPreMatchStance);
  const theme = useUiStore((s) => s.theme);

  if (!M) return null;

  const club = M.clubs[M.userTeam];
  const weekMatches = getMatchesForWeek(M.schedule, M.week);
  const nextMatch = weekMatches.find(
    (m) => !m.played && (m.teamA === M.userTeam || m.teamB === M.userTeam)
  );
  const injured = club.players.filter((p) => p.injuredWeeks > 0);
  const healthyStarters = club.players.filter((p) => !p.sub && !(p.injuredWeeks > 0));
  const starters = club.players.filter((p) => !p.sub);
  const activePool = starters.length > 0 ? starters : club.players;
  const avgMorale = activePool.length
    ? Math.round(activePool.reduce((s, p) => s + (p.morale ?? 75), 0) / activePool.length)
    : 75;
  const avgFatigue = activePool.length
    ? Math.round(activePool.reduce((s, p) => s + (p.fatigue ?? 20), 0) / activePool.length)
    : 20;
  const avgEnergy = Math.max(0, Math.min(100, 100 - avgFatigue));
  const formScore = Math.max(
    0,
    Math.min(100, Math.round(52 + M.winStreak * 9 + (avgMorale - 65) * 0.45 - (avgFatigue - 30) * 0.35))
  );
  const payroll = club.players.reduce((s, p) => s + (p.salary || 2500), 0);
  const salaryCap = calcClubSalaryCap(club, M.settings.difficulty);
  const luxuryTax = calcWeeklyLuxuryTax(payroll, salaryCap);
  const chemSummary = getRosterChemistrySummary(M.rosterChemistry ?? 84, M.adaptationWeeks ?? 0);
  const lineupAdapt = evaluateLineupAdaptation(healthyStarters.slice(0, 5));
  const travel = !(M.customClub?.isCustomClub && M.customClub.division === "challengers") && isTravelWeek(M.week);
  const rep = calcManagerReputation(M);
  const oppName = nextMatch
    ? nextMatch.teamA === M.userTeam
      ? nextMatch.teamB!
      : nextMatch.teamA!
    : null;
  const oppClub = oppName ? M.clubs[oppName] : null;
  const oppRivalry = oppName ? getRivalryRecord(M, oppName) : null;
  const oppRecordRematch = oppName ? findPendingRecordRematch(M.recordBook, M.userTeam, oppName) : null;
  const isNextMatchClasico = Boolean(oppRivalry && isClasicoHeat(oppRivalry.heat));
  const objEval = evaluateSeasonObjective(M);
  const diffCfg = getDiffCfg(M);
  const estRewardBudget =
    Math.round((M.schedule.objective.rewardBudget * diffCfg.prizeMult) / 1000) * 1000;
  const latestAward = M.seasonAwards?.[0] || null;
  const homeAccent = resolveClubAccent(club.color, false, theme);
  const oppAccent = oppClub
    ? resolveHeroOpponentAccent(homeAccent.accent, oppClub.color, theme)
    : null;
  const boardStatusLabel =
    M.boardConfidence >= 55
      ? "Respaldo"
      : M.boardConfidence >= 15
        ? "Estable"
        : M.boardConfidence > diffCfg.fireThreshold + 12
          ? "Tensa"
          : "Peligro";
  const boardTone: "ok" | "warn" | "danger" =
    M.boardConfidence >= 35
      ? "ok"
      : M.boardConfidence > diffCfg.fireThreshold + 12
        ? "warn"
        : "danger";
  const moraleStatusLabel = avgMorale >= 75 ? "Alta" : avgMorale >= 50 ? "Estable" : "Baja";
  const energyStatusLabel = avgEnergy >= 65 ? "Fresco" : avgEnergy >= 38 ? "Cargado" : "Exhausto";
  const formStatusLabel =
    M.winStreak >= 3 ? `Racha ${M.winStreak}W` : formScore >= 65 ? "En alza" : formScore >= 45 ? "Regular" : "Irregular";

  const isChallengersCustom = Boolean(
    M.customClub?.isCustomClub && M.customClub.division === "challengers" && M.schedule.challengers
  );
  const byeInfo = !isChallengersCustom
    ? getUserByeInfoForWeek(M.schedule, M.userTeam, M.week)
    : null;
  const chal = M.schedule.challengers;
  const chalSplitNow = chal ? (M.week >= 15 ? chal.split2 : chal.split1) : null;
  const chalStandingsNow = chalSplitNow ? computeChallengersStandings(chalSplitNow, M.clubs) : [];
  const chalPosNow = chalStandingsNow.findIndex((r) => r.team === M.userTeam) + 1;
  const chalAscPts = chal ? chal.ascensionPoints[M.userTeam] || 0 : 0;

  return (
    <>
      <div className="mb-3">
        <NewsCarousel
          variant="hub"
          sectionTitle="Prensa VLR & Titulares VCT"
          items={M.news.map(
            (n): CarouselNewsItem => ({
              id: n.id,
              cat: n.cat,
              headline: n.headline,
              body: n.body,
              quote: n.quote,
              source: n.source,
              dateLabel: `T${n.s} · S${n.w}`,
              teams: n.teams.filter((t) => Boolean(M.clubs[t])),
              hot: n.hot,
              recordComparison: n.recordComparison
            })
          )}
          onViewAll={() => setActiveTab("news")}
          viewAllLabel={`Ver todas en Noticias (${M.news.length})`}
          emptyTitle="Sin titulares de prensa todavía"
          emptyBody="Avanza una semana competitiva para generar rumores de mercado, resultados destacados y récords del circuito VCT."
        />
      </div>

      {isChallengersCustom && chal && (
        <div className="mb-3 rounded-lg border border-cyan-tac/40 bg-surface px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-cyan-tac">
              RUTA AL ASCENSO · CHALLENGERS {chal.region} → VCT TIER-1
            </div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
              <span className={M.week <= 10 ? "text-ink font-bold" : "text-win"}>
                1. Split 1 {chal.split1.splitChamp === M.userTeam ? "(Campeón)" : ""}
              </span>
              <span className="text-ink-muted">→</span>
              <span
                className={
                  M.week >= 15 && M.week <= 23
                    ? "text-ink font-bold"
                    : chal.split2.splitChamp
                      ? "text-win"
                      : "text-ink-muted"
                }
              >
                2. Split 2 {chal.split2.splitChamp === M.userTeam ? "(Campeón)" : ""}
              </span>
              <span className="text-ink-muted">→</span>
              <span
                className={
                  chal.ascensionChamp === M.userTeam
                    ? "text-win font-bold"
                    : M.week >= 28
                      ? "text-warn font-bold"
                      : "text-ink-muted"
                }
              >
                3. VCT Ascension (S28–30)
              </span>
              <span className="text-ink-muted">·</span>
              <span className="text-ink">
                Posición actual: <b>{chalPosNow > 0 ? `#${chalPosNow}/8` : "—"}</b>
              </span>
              <span className="text-ink-muted">·</span>
              <span className="text-cyan-tac">
                Pts Ascension: <b>{chalAscPts}</b>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                useManagerStore.getState().setMarketFilter("view", "players");
                useManagerStore.getState().setMarketFilter("source", "OPPORTUNITIES");
                setActiveTab("market");
              }}
              className="rounded border border-cyan-tac/50 bg-cyan-tac/10 px-2.5 py-1.5 font-mono text-[10.5px] font-semibold text-cyan-tac hover:bg-cyan-tac/20 cursor-pointer"
            >
              Ojeo: Sin Minutos / Academias
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("calendar")}
              className="rounded border border-line-strong bg-elevated px-2.5 py-1.5 font-mono text-[10.5px] font-semibold text-ink hover:border-vct/50 cursor-pointer"
            >
              Tabla & Bracket Ascension
            </button>
          </div>
        </div>
      )}

      {M.customClub?.isCustomClub && M.customClub.division === "vct_ascension" && (
        <div className="mb-3 rounded-lg border border-win/40 bg-surface px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
          <span>
            <b className="text-win">CLUB ASCENDIDO VCT {club.reg}:</b> Temporada{" "}
            <b>{(M.customClub.ascensionSeasonsInVct || 0) + 1}/2</b> como invitado VCT Ascension — completa 2 campañas competitivas para asegurar estatus permanente de <b>VCT Partner</b>.
          </span>
        </div>
      )}

      {M.activeChallenge && (
        <div className="mgr-alert-bar" style={{ borderColor: "var(--gold)" }}>
          <span className="mono">
            <b style={{ color: "var(--gold)" }}>DESAFÍO ACTIVO · {M.activeChallenge.title}:</b>{" "}
            Meta Oro: {M.activeChallenge.goalSummary}
          </span>
          <button
            type="button"
            className="t-btn-sm mono"
            onClick={() => setActiveTab("challenges")}
          >
            Ver Desafíos
          </button>
        </div>
      )}

      {M.pendingDilemma && (
        <div
          className="rounded-lg border border-vct/55 bg-surface p-4 mb-3 space-y-3"
          role="region"
          aria-label="Evento de vestuario pendiente"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-line">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-vct/15 text-vct border border-vct/40">
                DILEMA · {M.pendingDilemma.category}
              </span>
              <b className="font-display-vct text-base uppercase tracking-wide text-ink">
                {M.pendingDilemma.title}
              </b>
            </div>
            <span className="font-mono text-[10.5px] text-ink-muted">
              T{M.pendingDilemma.season} · S{M.pendingDilemma.week}
            </span>
          </div>
          <p className="text-xs text-ink-muted leading-relaxed">{M.pendingDilemma.body}</p>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {M.pendingDilemma.choices.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => resolveDilemma(ch.id)}
                className="text-left rounded-md border border-line bg-elevated/70 p-3 hover:border-vct/60 hover:bg-elevated transition-colors cursor-pointer"
              >
                <div className="text-xs font-semibold text-ink">{ch.label}</div>
                <div className="mt-1 font-mono text-[10.5px] text-accent-cyan">{ch.preview}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {M.pendingSponsorOffer && (
        <div className="mgr-alert-bar" style={{ borderColor: "var(--ok)" }}>
          <span className="mono">
            <b>OFERTA PATROCINADOR ({M.pendingSponsorOffer.reason}):</b>{" "}
            {M.pendingSponsorOffer.name} ofrece{" "}
            <b className="kd-pos">{fmtMoney(M.pendingSponsorOffer.upfront)}</b> +{" "}
            <b className="kd-pos">{fmtMoney(M.pendingSponsorOffer.weekly)}/sem</b>
          </span>
          <div className="btn-group">
            <button
              type="button"
              className="t-btn-sm mono t-btn-live"
              onClick={() => respondSponsor(true)}
            >
              Firmar Sponsor
            </button>
            <button
              type="button"
              className="t-btn-sm mono"
              onClick={() => respondSponsor(false)}
            >
              Rechazar
            </button>
          </div>
        </div>
      )}

      {M.pendingJobOffers.length > 0 && (
        <div className="mgr-alert-bar" style={{ borderColor: "var(--purple)" }}>
          <span className="mono">
            <b>OFERTAS DE OTROS CLUBES:</b>{" "}
            {M.pendingJobOffers.map((o, i) => (
              <span key={o.club} style={{ marginRight: "8px" }}>
                {o.club} (OVR {o.ovr}, {fmtMoney(o.budget)}){" "}
                <button
                  type="button"
                  className="t-btn-sm mono"
                  onClick={() => acceptJobOffer(i)}
                >
                  Dirigir {o.club}
                </button>
              </span>
            ))}
          </span>
          <button type="button" className="t-btn-sm mono" onClick={dismissJobOffers}>
            Quedarme
          </button>
        </div>
      )}

      {M.pendingOffer && (
        <div className="mgr-alert-bar" style={{ borderColor: "var(--gold)" }}>
          <span className="mono">
            <b>{M.pendingOffer.isListedBid ? "OFERTA EN MERCADO" : "OFERTA DE TRASPASO"}:</b>{" "}
            {M.pendingOffer.buyer} ofrece{" "}
            <b className="kd-pos">{fmtMoney(M.pendingOffer.amount)}</b>
            {M.pendingOffer.sellOnPct ? ` + ${M.pendingOffer.sellOnPct}% fut. venta` : ""} por{" "}
            <b>{M.pendingOffer.player}</b>
          </span>
          <div className="btn-group">
            <button
              type="button"
              className="t-btn-sm mono t-btn-live"
              onClick={() => respondOffer(true)}
            >
              Aceptar
            </button>
            <button
              type="button"
              className="t-btn-sm mono"
              style={{ borderColor: "var(--gold)", color: "var(--gold)" }}
              onClick={openSellNeg}
            >
              Contraofertar
            </button>
            <button
              type="button"
              className="t-btn-sm mono"
              onClick={() => respondOffer(false)}
            >
              Rechazar
            </button>
          </div>
        </div>
      )}

      {M.lastPlayedMatch && (
        <div className="mgr-last-bar mono">
          <span>
            ÚLTIMO PARTIDO:{" "}
            <b>
              {M.lastPlayedMatch.teamA} {M.lastPlayedMatch.scoreA}-{M.lastPlayedMatch.scoreB}{" "}
              {M.lastPlayedMatch.teamB}
            </b>{" "}
            ({M.lastPlayedMatch.mapsLine})
          </span>
          {lastSeriesRef && (
            <div className="btn-group">
              <button
                type="button"
                className="t-btn-sm mono"
                onClick={() => openLastBoxscore(false)}
              >
                Ver Boxscore
              </button>
              <button
                type="button"
                className="t-btn-sm mono"
                onClick={() => openLastBoxscore(true)}
              >
                Replay Vivo
              </button>
            </div>
          )}
        </div>
      )}

      <div className="mgr-hub-grid">
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {M.week === 33 ? (
            <div className="mgr-panel">
              <div className="t-group-head">
                <b className="mono">GALA DE CIERRE · TEMPORADA {M.season}</b>
                <span className="duel-badge">FIN DE AÑO</span>
              </div>
              {(() => {
                const sv = getSeasonVenues(M.season);
                return (
                  <p style={{ margin: "6px 0 10px", fontSize: "13px" }}>
                    Masters {sv.masters1.city}: <b>{M.schedule.stage1.mastersChamp || "-"}</b> · Masters{" "}
                    {sv.masters2.city}: <b>{M.schedule.stage2.mastersChamp || "-"}</b> · Champions{" "}
                    {sv.champions.city}:{" "}
                    <b style={{ color: "var(--gold)" }}>{M.schedule.championsChamp || "-"}</b>.
                  </p>
                );
              })()}
              {latestAward && latestAward.season === M.season && (
                <p className="mono" style={{ margin: "0 0 8px", fontSize: "11.5px", color: "var(--mut)" }}>
                  MVP: <b style={{ color: "var(--gold)" }}>{latestAward.mvp.name}</b> ({latestAward.mvp.club}) ·
                  Novato: <b style={{ color: "var(--fg)" }}>{latestAward.rookieOfYear.name}</b> ·
                  Coach: <b style={{ color: "var(--ok)" }}>{latestAward.coachOfYear.name}</b>
                </p>
              )}
              {(M.retiredLegends || []).filter((r) => r.season === M.season).length > 0 && (
                <p className="mono" style={{ margin: "0 0 10px", fontSize: "11px", color: "var(--mut)" }}>
                  Retiros {M.season}:{" "}
                  <b style={{ color: "var(--fg)" }}>
                    {(M.retiredLegends || [])
                      .filter((r) => r.season === M.season)
                      .map((r) => `${r.name} (${r.age}a)`)
                      .join(", ")}
                  </b>
                </p>
              )}
              <div className="btn-group">
                <button type="button" className="p mono" onClick={() => advanceWeek(false)}>
                  Iniciar Temporada {M.season + 1}
                </button>
                <button type="button" className="t-btn-sm mono" onClick={() => setActiveTab("academy")}>
                  Ir al Rookie Draft
                </button>
                <button type="button" className="t-btn-sm mono" onClick={() => setActiveTab("finance")}>
                  Ver Gala &amp; Premios
                </button>
              </div>
            </div>
          ) : nextMatch && oppName && oppClub ? (
            <div
              className="hero-matchday-card p-5 sm:p-6"
              style={{
                backgroundImage:
                  theme === "dark" && oppAccent
                    ? `radial-gradient(circle at 14% 25%, ${homeAccent.glowSoft}, transparent 52%), radial-gradient(circle at 86% 25%, ${oppAccent.glowSoft}, transparent 52%)`
                    : undefined,
                borderColor: isNextMatchClasico ? "var(--vct-red)" : homeAccent.borderTint
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ background: homeAccent.accent }}
                    aria-hidden="true"
                  />
                  <b className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink">
                    PRÓXIMO PARTIDO · SEMANA {M.week}/33
                  </b>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-ink-secondary truncate max-w-[220px]">
                    {nextMatch.label}
                  </span>
                  <span className="t-fmt-tag mono">BO{nextMatch.fmt}</span>
                </div>
              </div>

              {oppRecordRematch && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warn/45 bg-warn/10 px-3.5 py-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Award className="h-3.5 w-3.5 text-warn shrink-0" />
                    <span className="text-ink truncate">
                      <b className="text-warn">REVANCHA DE RÉCORD VCT:</b>{" "}
                      <b>{oppRecordRematch.newHolderName}</b> ({oppRecordRematch.newHolderClub}) destronó a{" "}
                      <b>{oppRecordRematch.dethronedName}</b> en {oppRecordRematch.recordLabel.toLowerCase()}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-warn tabular-nums shrink-0">
                    {formatRecordValue(oppRecordRematch.recordId, oppRecordRematch.newValue)} vs{" "}
                    {formatRecordValue(oppRecordRematch.recordId, oppRecordRematch.oldValue)}
                  </span>
                </div>
              )}

              {/* H2H & Rivalry Pulse + Pre-Match Press Stance */}
              <div
                className={`mt-3 rounded-lg border px-3.5 py-2.5 space-y-2 ${
                  isNextMatchClasico
                    ? "border-vct/60 bg-vct/10"
                    : "border-line bg-canvas/70"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Flame
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isNextMatchClasico ? "text-vct" : "text-warn"
                      }`}
                    />
                    {oppRivalry && (oppRivalry.wins > 0 || oppRivalry.losses > 0) ? (
                      <span className="text-ink truncate">
                        <b className={isNextMatchClasico ? "text-vct" : "text-warn"}>
                          {getRivalryTierLabel(oppRivalry.heat)} ({oppRivalry.heat}/100)
                        </b>{" "}
                        · H2H <b>{oppRivalry.wins}G-{oppRivalry.losses}P</b>
                        {oppRivalry.streak ? (
                          <span
                            className={
                              oppRivalry.streak > 0 ? "text-win ml-1.5" : "text-loss ml-1.5"
                            }
                          >
                            {oppRivalry.streak > 0
                              ? `+${oppRivalry.streak}W`
                              : `${oppRivalry.streak}L`}
                          </span>
                        ) : null}
                      </span>
                    ) : (
                      <span className="text-ink-secondary">
                        <b className="text-ink">Primer cruce oficial</b> contra {oppName}
                      </span>
                    )}
                  </div>
                  {oppRivalry?.history?.[0] && (
                    <span className="text-[10.5px] text-ink-secondary whitespace-nowrap">
                      Último: {oppRivalry.history[0].won ? "W" : "L"}{" "}
                      {oppRivalry.history[0].score} ({oppRivalry.history[0].stage} T
                      {oppRivalry.history[0].season})
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-line/70">
                  <span className="font-mono text-[10.5px] text-ink-secondary">
                    Postura previa de prensa:
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setRivalryPreMatchStance(oppName, "respect")}
                      className={`rounded border px-2.5 py-1 font-mono text-[10.5px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                        oppRivalry?.preMatchStance === "respect"
                          ? "border-cyan-tac bg-cyan-tac/15 text-ink"
                          : "border-line-strong bg-surface text-ink-secondary hover:text-ink"
                      }`}
                      title="Bajo riesgo mediático: +2 Moral/+2 Química si ganas, -2 Moral si pierdes."
                    >
                      Respeto táctico
                    </button>
                    <button
                      type="button"
                      onClick={() => setRivalryPreMatchStance(oppName, "hype")}
                      className={`rounded border px-2.5 py-1 font-mono text-[10.5px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                        oppRivalry?.preMatchStance === "hype"
                          ? "border-warn bg-warn/20 text-warn"
                          : "border-line-strong bg-surface text-ink-secondary hover:text-warn"
                      }`}
                      title="Apuesta alta (+1.2% empuje): +8 Moral/+5 Directiva si ganas, -9 Moral/-6 Directiva si pierdes."
                    >
                      Calentar el Clásico (+Riesgo)
                    </button>
                  </div>
                </div>
              </div>

              <div className="my-5 grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-5">
                <div className="flex flex-col sm:flex-row items-center gap-3 min-w-0">
                  <span
                    className="flex h-16 w-16 sm:h-20 sm:w-20 shrink-0 items-center justify-center rounded-xl border bg-elevated/90 p-2"
                    style={{ borderColor: homeAccent.borderTint }}
                  >
                    <TeamLogo teamName={M.userTeam} className="h-14 w-14 sm:h-16 sm:w-16 object-contain" />
                  </span>
                  <div className="text-center sm:text-left min-w-0">
                    <div
                      className="font-display-vct text-xl sm:text-2xl font-bold uppercase tracking-wide truncate"
                      style={{ color: homeAccent.accent }}
                    >
                      {M.userTeam}
                    </div>
                    <div className="font-mono text-xs text-ink-secondary tabular-nums">
                      OVR <b className="text-ink">{calcRosterOvr(club.players, club.coach)}</b> · {club.reg}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col items-center justify-center px-1 sm:px-2">
                  <span className="font-display-vct text-lg sm:text-2xl font-bold tracking-[0.14em] text-ink-muted">
                    VS
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-ink-secondary mt-0.5">
                    TITULARES{" "}
                    <b className={healthyStarters.length === 5 ? "kd-pos" : "kd-neg"}>
                      {healthyStarters.length}/5
                    </b>
                  </span>
                </div>

                <div className="flex flex-col-reverse sm:flex-row-reverse items-center gap-3 min-w-0">
                  <span
                    className="flex h-16 w-16 sm:h-20 sm:w-20 shrink-0 items-center justify-center rounded-xl border bg-elevated/90 p-2"
                    style={{ borderColor: oppAccent?.borderTint || "var(--bd-hi)" }}
                  >
                    <TeamLogo teamName={oppName} className="h-14 w-14 sm:h-16 sm:w-16 object-contain" />
                  </span>
                  <div className="text-center sm:text-right min-w-0">
                    <div className="font-display-vct text-xl sm:text-2xl font-bold uppercase tracking-wide text-ink truncate">
                      {oppName}
                    </div>
                    <div className="font-mono text-xs text-ink-secondary tabular-nums">
                      OVR <b className="text-ink">{calcRosterOvr(oppClub.players, oppClub.coach)}</b> · {oppClub.reg}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-line">
                <button
                  type="button"
                  className="club-cta-btn rounded-md px-5 py-2.5 font-mono text-xs uppercase tracking-[0.08em] cursor-pointer"
                  onClick={() => advanceWeek(true)}
                >
                  Jugar Partido En Vivo
                </button>
                <button
                  type="button"
                  className="rounded-md border border-line-strong bg-elevated px-4 py-2.5 font-mono text-xs font-semibold text-ink hover:border-ink-muted transition-colors cursor-pointer"
                  onClick={() => advanceWeek(false)}
                >
                  Simular Semana
                </button>
              </div>
            </div>
          ) : byeInfo ? (
            <div className="mgr-panel" style={{ borderColor: "var(--vct-cyan)" }}>
              <div className="t-group-head" style={{ flexWrap: "wrap", gap: "6px" }}>
                <b className="mono" style={{ color: "var(--vct-cyan)" }}>
                  JORNADA DE DESCANSO (BYE) · {byeInfo.leagueName.toUpperCase()} · J{byeInfo.roundNum}/5
                </b>
                <span className="t-fmt-tag mono">DESCANSO ACTIVO · -12 FAT</span>
              </div>
              <p style={{ margin: "6px 0 10px", fontSize: "12.5px", color: "var(--mut)" }}>
                En esta jornada de liga impar tu club tiene fecha libre mientras se juegan los otros{" "}
                {byeInfo.weekMatchesCount} partidos regionales. El plantel recupera -12% de fatiga
                extra y +2 Moral mientras aplica tu plan semanal.
              </p>
              <div className="btn-group">
                <button type="button" className="p mono" onClick={() => advanceWeek(false)}>
                  Avanzar Semana BYE ({M.week} → {M.week + 1})
                </button>
                <button type="button" className="mono" onClick={skipToNextMatch}>
                  Saltar al Próximo Partido
                </button>
              </div>
            </div>
          ) : travel ? (
            <div className="mgr-panel" style={{ borderColor: "var(--vct-cyan)" }}>
              <div className="t-group-head">
                <b className="mono" style={{ color: "var(--vct-cyan)" }}>
                  {getWeekPhaseName(M.week, M.season, club.reg, isChallengersCustom)}
                </b>
                <span className="t-fmt-tag mono">RECUPERACIÓN -15 FAT</span>
              </div>
              <p style={{ margin: "6px 0 10px", fontSize: "12.5px", color: "var(--mut)" }}>
                El plantel viaja a la sede internacional y descansa antes del gran torneo (-15%
                Fatiga automática extra y +2 Moral). Revisa el bracket en Calendario o ajusta tu
                plan semanal.
              </p>
              <div className="btn-group">
                <button type="button" className="p mono" onClick={() => advanceWeek(false)}>
                  Avanzar Semana de Viaje ({M.week} → {M.week + 1})
                </button>
                <button type="button" className="mono" onClick={skipToNextMatch}>
                  Saltar al Torneo
                </button>
              </div>
            </div>
          ) : (
            <div className="mgr-panel">
              <div className="t-group-head">
                <b className="mono">SEMANA {M.week}/33 · SIN PARTIDO OFICIAL</b>
                <span className="mono" style={{ color: "var(--mut)" }}>
                  {getWeekPhaseName(M.week, M.season, club.reg, isChallengersCustom)}
                </span>
              </div>
              <p style={{ margin: "6px 0 10px", fontSize: "12.5px", color: "var(--mut)" }}>
                Semana libre o fase donde compiten otros clubes. Puedes entrenar, explorar la
                Academia, postularte a otro club o saltar al próximo partido.
              </p>
              <div className="btn-group">
                <button type="button" className="p mono" onClick={() => advanceWeek(false)}>
                  Avanzar 1 Semana ({M.week} → {M.week + 1})
                </button>
                <button type="button" className="mono" onClick={skipToNextMatch}>
                  Saltar al Próximo Partido
                </button>
              </div>
            </div>
          )}

          <div className="mgr-panel">
            <div className="t-group-head" style={{ flexWrap: "wrap", gap: "6px" }}>
              <b className="mono">PLAN DE ENTRENAMIENTO SEMANAL</b>
              <span className="mono" style={{ color: "var(--mut)" }}>
                DT {club.coach.n} · DEV {club.coach.dev}
              </span>
            </div>

            {M.training === "map_prep" && (
              <div
                className="mono"
                style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px", fontSize: "11px" }}
              >
                <span style={{ color: "var(--mut)" }}>MAPA OBJETIVO:</span>
                <select
                  className="cb-mini-sel mono"
                  value={M.prepMapTarget || M.activeMapPool[0]}
                  onChange={(e) => setPrepMap(e.target.value as MapName)}
                >
                  {M.activeMapPool.map((mp) => (
                    <option key={mp} value={mp}>
                      {mp} (+{((M.mapPrep[mp] || 0) * 100).toFixed(1)}%)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="mgr-train-list mgr-train-compact">
              {Object.values(TRAINING_MODES).map((tm) => (
                <button
                  key={tm.id}
                  type="button"
                  className={`mgr-train-btn ${M.training === tm.id ? "active" : ""}`}
                  onClick={() => setTraining(tm.id)}
                >
                  <div
                    className="mono"
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: "10px",
                      width: "100%",
                      fontSize: "10.5px"
                    }}
                  >
                    <b style={{ lineHeight: 1.25 }}>{tm.name}</b>
                    <span style={{ color: "var(--mut)", flexShrink: 0, whiteSpace: "nowrap" }}>
                      {tm.cost ? fmtMoney(tm.cost) : "FREE"}
                    </span>
                  </div>
                  <small>{tm.desc}</small>
                  <small
                    className="mono"
                    style={{
                      fontSize: "9.5px",
                      color:
                        tm.riskLabel === "ALTO"
                          ? "var(--vct-red)"
                          : tm.riskLabel === "NULO"
                            ? "var(--ok)"
                            : "var(--mut)"
                    }}
                  >
                    RIESGO FATIGA: {tm.riskLabel}
                  </small>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <div className={`mgr-panel mgr-obj-panel status-${objEval.status}`}>
            <div className="t-group-head" style={{ flexWrap: "wrap", gap: "6px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <b className="mono">OBJETIVO DE TEMPORADA</b>
                <span className={`mgr-tier-pill tier-${objEval.tier}`}>{objEval.tierLabel}</span>
              </div>
              <span className={`obj-status-badge mono is-${objEval.status}`}>
                {objEval.statusLabel}
              </span>
            </div>

            <div className="mgr-obj-title">{objEval.label}</div>

            <div className="obj-criteria-list">
              {objEval.criteria.map((c, idx) => (
                <div key={idx} className="obj-crit-row mono">
                  <span
                    className={`obj-crit-mark ${
                      c.done ? "is-ok" : c.failed ? "is-fail" : "is-pend"
                    }`}
                  >
                    {c.done ? "OK" : c.failed ? "FALLO" : "PEND"}
                  </span>
                  <span className="obj-crit-label">{c.label}</span>
                  <span className="obj-crit-detail">{c.detail}</span>
                </div>
              ))}
            </div>

            <div className="mgr-obj-foot mono">
              <span>{objEval.summary}</span>
              <span className={M.schedule.objective.rewarded ? "kd-pos" : ""}>
                {M.schedule.objective.rewarded
                  ? "BONO COBRADO"
                  : `BONO: +${fmtMoney(estRewardBudget)} · +${M.schedule.objective.rewardRep} REP`}
              </span>
            </div>
          </div>

          <div className="mgr-panel">
            <div className="t-group-head">
              <b className="mono">ESTADO DEL CLUB &amp; MANAGER</b>
              <span
                className={`mono ${M.graceWeeks > 0 ? "kd-pos" : ""}`}
                style={M.graceWeeks <= 0 ? { color: "var(--mut)" } : undefined}
              >
                {M.graceWeeks > 0
                  ? `GRACIA: ${M.graceWeeks} SEM`
                  : `DESPIDO ≤ ${diffCfg.fireThreshold}`}
              </span>
            </div>

            {/* Max 3 SVG Rings: Directiva, Química, Moral */}
            <div className="mt-2 grid grid-cols-3 gap-2">
              <Meter
                variant="ring"
                label="Directiva"
                value={M.boardConfidence}
                min={-100}
                max={100}
                displayValue={`${M.boardConfidence > 0 ? "+" : ""}${M.boardConfidence}`}
                statusLabel={boardStatusLabel}
                tone={boardTone}
              />
              <Meter
                variant="ring"
                label="Química"
                value={chemSummary.chemistry}
                displayValue={`${chemSummary.chemistry}%`}
                statusLabel={chemSummary.label}
                tone={chemSummary.tone === "bad" ? "danger" : chemSummary.tone === "warn" ? "warn" : "ok"}
              />
              <Meter
                variant="ring"
                label="Moral"
                value={avgMorale}
                displayValue={`${avgMorale}`}
                statusLabel={moraleStatusLabel}
              />
            </div>

            {/* Secondary Metrics as Horizontal Bars: Energía & Forma */}
            <div className="mt-3 space-y-2.5 pt-3 border-t border-line">
              <Meter
                variant="bar"
                label="Energía del Plantel"
                value={avgEnergy}
                displayValue={`${avgEnergy}%`}
                statusLabel={energyStatusLabel}
                thresholdPct={35}
              />
              <Meter
                variant="bar"
                label="Forma Competitiva"
                value={formScore}
                displayValue={`${formScore}/100`}
                statusLabel={formStatusLabel}
                tone={formScore >= 65 ? "accent" : formScore >= 45 ? "info" : "warn"}
              />
              <div
                className={`rounded-md border px-3 py-2 flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums ${
                  lineupAdapt.tone === "bad"
                    ? "border-loss/45 bg-loss/5 text-loss"
                    : lineupAdapt.tone === "warn"
                      ? "border-warn/45 bg-warn/5 text-warn"
                      : lineupAdapt.tone === "info"
                        ? "border-cyan-tac/35 bg-cyan-tac/5 text-ink"
                        : "border-line bg-elevated/50 text-ink-secondary"
                }`}
                title={lineupAdapt.summary}
              >
                <span className="truncate">
                  ADAPTACIÓN QUINTETO:{" "}
                  <b className="text-ink">
                    {lineupAdapt.stateLabel}
                    {lineupAdapt.hasMentorship ? " · Mentoría +35%" : ""}
                  </b>
                </span>
                <span className="whitespace-nowrap shrink-0">
                  {lineupAdapt.adaptingCount > 0
                    ? `D=${lineupAdapt.experienceDeficit.toFixed(2)}${
                        lineupAdapt.collectivePenalty < 0
                          ? ` · ${(lineupAdapt.collectivePenalty * 100).toFixed(1)}%`
                          : ""
                      }`
                    : "5/5 al 100%"}
                </span>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-line font-mono text-[11px]">
              <div className="rounded bg-elevated/60 px-2.5 py-1.5">
                <div className="text-[10px] text-ink-muted">REP MGR</div>
                <b style={{ color: "var(--vct-cyan)" }}>{rep}/99</b>
              </div>
              <div className="rounded bg-elevated/60 px-2.5 py-1.5">
                <div className="text-[10px] text-ink-muted">FLUJO/SEM</div>
                <b className={club.sponsorWeekly - payroll >= 0 ? "kd-pos" : "kd-neg"}>
                  {fmtMoney(club.sponsorWeekly - payroll)}
                </b>
              </div>
              <div className="rounded bg-elevated/60 px-2.5 py-1.5">
                <div className="text-[10px] text-ink-muted">RÉCORD</div>
                <b className="text-ink">
                  {M.career.wins}W-{M.career.losses}L
                </b>
              </div>
              <div className="rounded bg-elevated/60 px-2.5 py-1.5">
                <div className="text-[10px] text-ink-muted">PTS / TÍTULOS</div>
                <b className="text-ink">
                  {M.schedule.vctPoints[M.userTeam] || 0} ·{" "}
                  <span style={{ color: "var(--gold)" }}>{M.trophies.length}</span>
                </b>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-ink-secondary">
              <span>
                Lesionados:{" "}
                <b className={injured.length ? "kd-neg" : "kd-pos"}>{injured.length}</b>
              </span>
              <span>
                Tope Salarial:{" "}
                <b className={luxuryTax > 0 ? "kd-neg" : "kd-pos"}>
                  {fmtMoney(payroll)} / {fmtMoney(salaryCap)}
                </b>
                {luxuryTax > 0 && (
                  <span className="kd-neg"> · Tax -{fmtMoney(luxuryTax)}/s</span>
                )}
              </span>
            </div>
          </div>

          <div className="mgr-panel">
            <div className="t-group-head">
              <b className="mono">BUZÓN DEL MANAGER</b>
              <span className="mono" style={{ color: "var(--mut)" }}>
                {M.inbox.length} MENSAJES
              </span>
            </div>
            <div className="mgr-inbox-scroll" style={{ maxHeight: "220px" }}>
              {M.inbox.map((msg) => (
                <div key={msg.id} className="mgr-msg">
                  <div className="mgr-msg-top mono">
                    <span className={`mgr-tag tag-${msg.tag.toLowerCase().replace(/\s+/g, "")}`}>
                      {msg.tag}
                    </span>
                    <span style={{ color: "var(--mut)" }}>
                      T{msg.season} · S{msg.week}
                    </span>
                  </div>
                  <b>{msg.title}</b>
                  <p>{msg.text}</p>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>
    </>
  );
}

export function SquadTab() {
  const M = useManagerStore((s) => s.career);
  const toggleStarter = useManagerStore((s) => s.toggleStarter);
  const autoFillLineup = useManagerStore((s) => s.autoFillLineup);
  const setActiveTab = useManagerStore((s) => s.setActiveTab);
  const setPlayerPlan = useManagerStore((s) => s.setPlayerPlan);
  const physioPlayer = useManagerStore((s) => s.physioPlayer);
  const openRenew = useManagerStore((s) => s.openRenew);
  const toggleForSale = useManagerStore((s) => s.toggleForSale);
  const buyCoachCourse = useManagerStore((s) => s.buyCoachCourse);
  const startLearning = useManagerStore((s) => s.startLearning);
  const cancelLearning = useManagerStore((s) => s.cancelLearning);
  const runPlayerTalk = useManagerStore((s) => s.runPlayerTalk);
  const [talkPlayerIdx, setTalkPlayerIdx] = useState<number | null>(null);

  if (!M) return null;

  const club = M.clubs[M.userTeam];
  const healthyStarters = club.players.filter((p) => !p.sub && !(p.injuredWeeks > 0)).length;
  const costMult = getDiffCfg(M).costMult;
  const c = club.coach;
  const isProspectCoach = c.tier === "prospect" || (c.exp || 5) <= 2;
  const coachOvr = calcCoachOvr(c);
  const coachTier = getCoachTier(c);
  const chemSummary = getRosterChemistrySummary(M.rosterChemistry ?? 84, M.adaptationWeeks ?? 0);
  const activeStartersForAdapt = club.players.filter((p) => !p.sub && !(p.injuredWeeks > 0)).slice(0, 5);
  const lineupAdapt = evaluateLineupAdaptation(activeStartersForAdapt);
  const payroll = club.players.reduce((s, p) => s + (p.salary || 2500), 0);
  const salaryCap = calcClubSalaryCap(club, M.settings.difficulty);
  const syncedTalks = syncManagerTalkWindow(M.talks, M.season, M.week);
  const talksLeft = Math.max(0, BALANCE_CONFIG.managerTalks.maxTalksPerWeek - syncedTalks.weeklyUsed);
  const pendingPromisesCount = syncedTalks.promises.filter((pr) => pr.fulfilled === null).length;
  const talkPlayer =
    talkPlayerIdx !== null && club.players[talkPlayerIdx] ? club.players[talkPlayerIdx] : null;
  const talkTopic = talkPlayer ? detectPlayerTalkTopic(talkPlayer) : null;
  const talkMeta = talkPlayer && talkTopic ? getTalkConcernMeta(talkPlayer, talkTopic) : null;
  const talkChoices = talkPlayer && talkTopic ? getTalkOptionsForTopic(talkTopic, talkPlayer) : [];

  const agentsByRole: Record<CoreRole, string[]> = {
    Duelista: [],
    Iniciador: [],
    Controlador: [],
    Centinela: []
  };
  for (const agName of Object.keys(AGENTS)) {
    agentsByRole[AGENTS[agName].role].push(agName);
  }

  const renderDelta = (d: number) =>
    d > 0 ? <sup className="kd-pos">+{d}</sup> : d < 0 ? <sup className="kd-neg">{d}</sup> : null;

  const statBar = (label: string, val: number) => (
    <div className="mgr-coach-stat" key={label}>
      <div className="mono" style={{ display: "flex", justifyContent: "space-between", fontSize: "10.5px" }}>
        <span style={{ color: "var(--mut)" }}>{label}</span>
        <b>{val}</b>
      </div>
      <div className="mgr-learn-track">
        <i
          style={{
            width: `${val}%`,
            background: val >= 90 ? "var(--gold)" : val >= 84 ? "var(--ok)" : "var(--vct-cyan)"
          }}
        />
      </div>
    </div>
  );

  return (
    <>
      <div className="db-controls">
        <span className={`mono ${healthyStarters === 5 ? "kd-pos" : "kd-neg"}`} style={{ fontSize: "11.5px" }}>
          TITULARES: <b>{healthyStarters}/5</b> · QUÍMICA:{" "}
          <b
            className={
              chemSummary.tone === "bad"
                ? "kd-neg"
                : chemSummary.tone === "warn"
                  ? "stat-elite"
                  : "kd-pos"
            }
          >
            {chemSummary.chemistry}% ({chemSummary.label})
          </b>{" "}
          · ADAPTACIÓN:{" "}
          <b
            className={
              lineupAdapt.tone === "bad"
                ? "kd-neg"
                : lineupAdapt.tone === "warn"
                  ? "stat-elite"
                  : "kd-pos"
            }
          >
            {lineupAdapt.stateLabel}
          </b>{" "}
          · NÓMINA:{" "}
          <b className={payroll > salaryCap ? "kd-neg" : "kd-pos"}>
            {fmtMoney(payroll)} / {fmtMoney(salaryCap)}
          </b>{" "}
          · CHARLAS 1-A-1:{" "}
          <b className={talksLeft > 0 ? "kd-pos" : "text-ink-muted"}>
            {talksLeft}/{BALANCE_CONFIG.managerTalks.maxTalksPerWeek}
          </b>
          {pendingPromisesCount > 0 && (
            <>
              {" "}
              · <b className="stat-elite">PROMESAS: {pendingPromisesCount}</b>
            </>
          )}
        </span>
        <div className="btn-group">
          <button type="button" className="t-btn-sm mono" onClick={autoFillLineup}>
            Auto-Alinear Top 5
          </button>
          {healthyStarters < 5 && (
            <button
              type="button"
              className="t-btn-sm mono t-btn-live"
              onClick={() => setActiveTab("academy")}
            >
              Ir a Academia
            </button>
          )}
        </div>
      </div>

      {lineupAdapt.adaptingCount > 0 && (
        <div
          className={`mb-2.5 rounded-lg border px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums ${
            lineupAdapt.tone === "bad"
              ? "border-loss/45 bg-loss/5 text-ink"
              : lineupAdapt.tone === "warn"
                ? "border-warn/45 bg-warn/5 text-ink"
                : "border-cyan-tac/35 bg-surface text-ink"
          }`}
        >
          <span>
            <b
              className={
                lineupAdapt.tone === "bad"
                  ? "kd-neg"
                  : lineupAdapt.tone === "warn"
                    ? "stat-elite"
                    : "text-cyan-tac"
              }
            >
              {lineupAdapt.stateLabel.toUpperCase()}
            </b>{" "}
            · {lineupAdapt.summary}
          </span>
          <span className="text-ink-muted whitespace-nowrap">
            {lineupAdapt.adaptingCount} titular{lineupAdapt.adaptingCount === 1 ? "" : "es"} en integración · Tope banca: {ADAPTATION_CONFIG.benchCap.maxPctWithoutMaps}% sin {ADAPTATION_CONFIG.benchCap.minOfficialMapsToFinish} mapas oficiales
          </span>
        </div>
      )}

      <div className="sc">
        <table>
          <thead>
            <tr>
              <th style={{ textAlign: "left" }}>Jugador</th>
              <th style={{ textAlign: "left" }}>Estado</th>
              <th>EDAD</th>
              <th>PJ</th>
              <th>OVR / POT</th>
              <th>MORAL</th>
              <th>FATIGA</th>
              <th>ADAPT.</th>
              <th>CONTRATO</th>
              <th>AIM</th>
              <th>FD</th>
              <th>CLU</th>
              <th>ENT</th>
              <th>UTI</th>
              <th>IGL</th>
              <th style={{ textAlign: "left" }}>Plan Individual</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {club.players.map((p, idx) => {
              const ovr = calcPlayerOvr(p);
              const isInj = p.injuredWeeks > 0;
              const fatCol =
                p.fatigue >= 76 ? "var(--vct-red)" : p.fatigue >= 55 ? "var(--gold)" : "var(--ok)";
              const morCol =
                p.morale >= 75 ? "var(--ok)" : p.morale <= 45 ? "var(--vct-red)" : "var(--gold)";

              const talkCheck = canTalkToPlayer(syncedTalks, p.n, M.season, M.week);
              const concern = getTalkConcernMeta(p);
              const activePromise = getActivePromiseForPlayer(syncedTalks, p.n);
              const activeWorldRecs = getPlayerActiveWorldRecords(M.recordBook, p.n);

              return (
                <tr key={`${p.n}-${idx}`}>
                  <td style={{ textAlign: "left" }}>
                    <div>
                      <b>{p.n}</b>
                      {activeWorldRecs.length > 0 && (
                        <span
                          className="igl-tag"
                          style={{ color: "var(--gold)", borderColor: "var(--gold)" }}
                          title={`Poseedor de Récord Histórico VCT: ${activeWorldRecs
                            .map((r) => `${r.label} (${formatRecordValue(r.id, r.current?.value ?? 0)})`)
                            .join(" · ")}`}
                        >
                          ★ RÉCORD VCT{activeWorldRecs.length > 1 ? ` ×${activeWorldRecs.length}` : ""}
                        </span>
                      )}
                      {p.isAcademy && (
                        <span className="igl-tag" style={{ color: "var(--ok)", borderColor: "var(--ok)" }}>
                          ACAD
                        </span>
                      )}
                      {p._hushMastery >= 0.9 ? (
                        <span className="igl-tag" style={{ color: "var(--purple)", borderColor: "var(--purple)" }}>
                          HUSH
                        </span>
                      ) : p.hushProgress > 0 ? (
                        <span className="igl-tag">HUSH {p.hushProgress}%</span>
                      ) : null}
                      {concern.badge && (
                        <span
                          className="igl-tag"
                          style={{
                            color: concern.severity === "loss" ? "var(--vct-red)" : "var(--gold)",
                            borderColor:
                              concern.severity === "loss" ? "var(--vct-red)" : "var(--gold)"
                          }}
                          title={concern.prompt}
                        >
                          {concern.badge}
                        </span>
                      )}
                    </div>
                    <small style={{ color: "var(--mut)" }}>
                      <RoleIcon roleStr={p.r} /> {p.r}
                      {isInj && (
                        <>
                          {" "}
                          · <span className="kd-neg">{p.injuryType}</span>
                        </>
                      )}
                      {activePromise && (
                        <>
                          {" "}
                          · <span className="stat-elite">Promesa: {activePromise.summary}</span>
                        </>
                      )}
                    </small>
                  </td>
                  <td style={{ textAlign: "left" }}>
                    {isInj ? (
                      <span
                        className="sub-swap-btn"
                        style={{ borderColor: "var(--vct-red)", color: "var(--vct-red)", cursor: "default" }}
                      >
                        LESIÓN {p.injuredWeeks}S
                      </span>
                    ) : (
                      <button
                        type="button"
                        className={`sub-swap-btn ${p.sub ? "is-sub" : "is-starter"}`}
                        onClick={() => toggleStarter(idx)}
                      >
                        {p.sub ? "6TH SUB ⇄" : "TITULAR ⇄"}
                      </button>
                    )}
                  </td>
                  <td className="mono" style={{ color: "var(--mut)" }}>
                    {p.age}
                  </td>
                  <td className="mono">{p.matchesPlayed || 0}</td>
                  <td
                    className="mono"
                    title={
                      isPlayerPotHidden(p)
                        ? `Potencial sin confirmar · Faltan ${Math.max(1, (p.potRevealMapsTarget || 6) - (p.matchesPlayed || 0))} mapa(s) oficiales (o completar 1 split) para revelar su techo real.`
                        : undefined
                    }
                  >
                    <b>{ovr}</b>{" "}
                    <span
                      style={{
                        color: isPlayerPotHidden(p) ? "var(--vct-cyan)" : "var(--mut)",
                        fontWeight: isPlayerPotHidden(p) ? 700 : undefined
                      }}
                    >
                      / {formatPlayerPotDisplay(p, ovr)}
                    </span>
                  </td>
                  <td className="mono">
                    <div className="mgr-meter">
                      <span>{p.morale}</span>
                      <div className="mgr-bar">
                        <i style={{ width: `${p.morale}%`, background: morCol }} />
                      </div>
                    </div>
                  </td>
                  <td className="mono">
                    <div className="mgr-meter">
                      <span>{p.fatigue}%</span>
                      <div className="mgr-bar">
                        <i style={{ width: `${p.fatigue}%`, background: fatCol }} />
                      </div>
                    </div>
                  </td>
                  <td className="mono" style={{ fontSize: "10.5px" }}>
                    {(() => {
                      const pct = getPlayerAdaptationPct(p);
                      if (pct >= 100) {
                        return <span style={{ color: "var(--mut)" }}>100%</span>;
                      }
                      const disp = formatAdaptationSpeedDisplay(p);
                      const adaptCol =
                        pct >= 75 ? "var(--ok)" : pct >= 45 ? "var(--vct-cyan)" : "var(--gold)";
                      const benchCapped =
                        pct >= ADAPTATION_CONFIG.benchCap.maxPctWithoutMaps &&
                        (p.adaptationMapsInClub || 0) < ADAPTATION_CONFIG.benchCap.minOfficialMapsToFinish;
                      return (
                        <div
                          title={
                            disp.revealed
                              ? `${disp.label} (${disp.estWeeksText} restantes)${benchCapped ? " · Requiere 4 mapas oficiales para superar el 75%" : ""}`
                              : "Ritmo oculto: se revela tras 3 partidos oficiales o 4 semanas en el primer equipo."
                          }
                        >
                          <div className="mgr-meter">
                            <span>{Math.round(pct)}%</span>
                            <div className="mgr-bar">
                              <i style={{ width: `${pct}%`, background: adaptCol }} />
                            </div>
                          </div>
                          <small
                            style={{
                              display: "block",
                              fontSize: "9.5px",
                              color:
                                benchCapped
                                  ? "var(--gold)"
                                  : !disp.revealed
                                    ? "var(--mut)"
                                    : disp.tone === "ok"
                                      ? "var(--ok)"
                                      : disp.tone === "bad"
                                        ? "var(--vct-red)"
                                        : disp.tone === "warn"
                                          ? "var(--gold)"
                                          : "var(--mut)"
                            }}
                          >
                            {benchCapped
                              ? "Tope 75% (<4 mapas)"
                              : disp.revealed
                                ? `${disp.shortLabel} · ${disp.estWeeksText}`
                                : "Sin evaluar"}
                          </small>
                        </div>
                      );
                    })()}
                  </td>
                  <td className="mono" style={{ fontSize: "11px" }}>
                    <span className={(p.contractYears || 2) <= 1 ? "kd-neg" : ""}>
                      <b>{p.contractYears || 2}T</b>
                    </span>{" "}
                    · {fmtMoney(p.salary)}
                    <small style={{ display: "block", fontSize: "9.5px", color: "var(--mut)" }}>
                      {p.promisedRole === "starter"
                        ? "TITULAR"
                        : p.promisedRole === "prospect"
                          ? "PROMESA"
                          : "ROTACIÓN"}
                      {p.transferRequested && (
                        <>
                          {" "}
                          · <b className="kd-neg">PIDE SALIR</b>
                        </>
                      )}
                    </small>
                  </td>
                  <td className="mono">
                    {p.aim}
                    {renderDelta(p.deltas.aim)}
                  </td>
                  <td className="mono">
                    {p.fd}
                    {renderDelta(p.deltas.fd)}
                  </td>
                  <td className="mono">
                    {p.clutch}
                    {renderDelta(p.deltas.clutch)}
                  </td>
                  <td className="mono">
                    {p.entry}
                    {renderDelta(p.deltas.entry)}
                  </td>
                  <td className="mono">
                    {p.util}
                    {renderDelta(p.deltas.util)}
                  </td>
                  <td className="mono">
                    {p.igl}
                    {renderDelta(p.deltas.igl)}
                  </td>
                  <td style={{ textAlign: "left" }}>
                    <select
                      className="cb-mini-sel mono"
                      style={{ width: "164px", minWidth: "164px" }}
                      value={p.plan}
                      onChange={(e) => setPlayerPlan(idx, e.target.value as PlayerPlanId)}
                    >
                      {Object.entries(PLAYER_PLANS).map(([k, obj]) => (
                        <option key={k} value={k}>
                          {obj.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <div className="btn-group" style={{ justifyContent: "flex-end" }}>
                      {isInj && (
                        <button
                          type="button"
                          className="t-btn-sm mono t-btn-live"
                          onClick={() => physioPlayer(idx)}
                        >
                          Fisio $15k
                        </button>
                      )}
                      <button
                        type="button"
                        className="t-btn-sm mono"
                        disabled={!talkCheck.allowed}
                        title={
                          talkCheck.allowed
                            ? `Abrir charla 1-a-1 (${concern.badge || "Refuerzo"})`
                            : talkCheck.reason
                        }
                        onClick={() => setTalkPlayerIdx(idx)}
                      >
                        <MessageSquare className="inline h-3 w-3 mr-1" />
                        {talkCheck.cooldownWeeksLeft > 0
                          ? `Charla (${talkCheck.cooldownWeeksLeft}s)`
                          : "Charla"}
                      </button>
                      <button type="button" className="t-btn-sm mono" onClick={() => openRenew(idx)}>
                        Renovar
                      </button>
                      <button
                        type="button"
                        className={`t-btn-sm mono ${p.forSale ? "is-listed" : ""}`}
                        onClick={() => toggleForSale(idx)}
                        title="Poner o quitar del mercado de transferibles"
                      >
                        {p.forSale ? "En Venta ✓" : "En Venta"}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* 1-on-1 Player Talk Modal */}
      {talkPlayer && talkMeta && talkPlayerIdx !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mgr-talk-dialog-title"
          onClick={() => setTalkPlayerIdx(null)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-line-strong bg-surface p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
              <div>
                <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-tac">
                  Charla 1-a-1 · Vestuario ({talksLeft}/{BALANCE_CONFIG.managerTalks.maxTalksPerWeek} sem.)
                </div>
                <h3
                  id="mgr-talk-dialog-title"
                  className="font-display-vct text-2xl font-bold text-ink mt-0.5"
                >
                  {talkMeta.title}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Cerrar charla"
                onClick={() => setTalkPlayerIdx(null)}
                className="rounded-md border border-line bg-canvas p-1.5 text-ink-secondary hover:text-ink cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-lg border border-line bg-canvas p-3.5 text-xs leading-relaxed text-ink-secondary space-y-1.5">
              <p className="text-ink">{talkMeta.prompt}</p>
              <div className="font-mono text-[11px] text-ink-muted tabular-nums">
                OVR {calcPlayerOvr(talkPlayer)} · Moral {talkPlayer.morale}/100 · Fatiga{" "}
                {talkPlayer.fatigue}% · Contrato {talkPlayer.contractYears}T
              </div>
            </div>

            <div className="space-y-2">
              {talkChoices.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    runPlayerTalk(talkPlayerIdx, ch.id);
                    setTalkPlayerIdx(null);
                  }}
                  className="w-full flex flex-col gap-1 rounded-lg border border-line-strong bg-canvas px-4 py-3 text-left hover:border-cyan-tac hover:bg-elevated transition-colors cursor-pointer"
                >
                  <span className="text-xs font-semibold text-ink">{ch.label}</span>
                  <span className="text-[11px] text-ink-secondary">{ch.description}</span>
                  <span className="font-mono text-[10.5px] text-cyan-tac mt-0.5">{ch.preview}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="mgr-panel mgr-learn-box">
        <div className="t-group-head" style={{ flexWrap: "wrap", gap: "8px" }}>
          <div>
            <b className="mono">HEAD COACH: {c.n}</b>
            <span
              className="igl-tag"
              style={{
                color: isProspectCoach ? "var(--ok)" : "var(--mut)",
                borderColor: isProspectCoach ? "var(--ok)" : "var(--bd-hi)"
              }}
            >
              {isProspectCoach ? "PROMESA" : "CONSAGRADO"}
            </span>
            <span className="mono" style={{ fontSize: "11px", marginLeft: "6px", color: "var(--mut)" }}>
              OVR <b style={{ color: "var(--fg)" }}>{coachOvr}</b> ·{" "}
              <b
                style={{
                  color:
                    coachTier === "mastermind"
                      ? "var(--gold)"
                      : coachTier === "tactical"
                        ? "var(--vct-cyan)"
                        : "var(--mut)"
                }}
              >
                {coachTier === "mastermind"
                  ? "COACHING MASTERMIND (4 OPCIONES)"
                  : coachTier === "tactical"
                    ? "COACHING TÁCTICO (3 OPCIONES)"
                    : "COACHING BÁSICO (2 OPCIONES)"}
              </b>{" "}
              · EXP {c.exp || 5} AÑOS · POT {c.pot || 92}
            </span>
          </div>
          <span className="mono" style={{ fontSize: "10.5px", color: "var(--mut)" }}>
            {isProspectCoach
              ? "Crecimiento acelerado en cursos (+4 por curso)"
              : "Cursos de especialización (+2 por curso)"}
          </span>
        </div>

        <div className="mgr-coach-grid">
          {statBar("TÁCTICA / MACRO", c.macro)}
          {statBar("LECTURA / MICRO", c.micro)}
          {statBar("ANTI-STRAT / ADAPT", c.adapt)}
          {statBar("DESARROLLO JÓVENES", c.dev)}
          {statBar("VESTUARIO / DISC", c.disc)}
        </div>

        {M.coachCourse && (
          <div className="mgr-learn-prog" style={{ marginBottom: "8px" }}>
            <div className="mgr-learn-meta mono">
              <span>
                <span className="igl-tag" style={{ margin: "0 5px 0 0" }}>
                  EN CURSO
                </span>
                <b>{M.coachCourse.name}</b>
              </span>
              <span style={{ color: "var(--mut)" }}>
                {M.coachCourse.done}/{M.coachCourse.weeks} SEM
              </span>
            </div>
            <div className="mgr-learn-track">
              <i
                style={{
                  width: `${Math.round((M.coachCourse.done / M.coachCourse.weeks) * 100)}%`,
                  background: "var(--vct-cyan)"
                }}
              />
            </div>
          </div>
        )}

        <div className="mgr-course-grid">
          {COACH_COURSES.map((cr) => {
            const effCost = Math.round((cr.cost * costMult) / 1000) * 1000;
            const canBuy = !M.coachCourse && club.budget >= effCost;
            return (
              <div key={cr.id} className="mgr-course-card">
                <div className="mono" style={{ display: "flex", justifyContent: "space-between", fontSize: "11px" }}>
                  <b>{cr.name}</b>
                  <span className={club.budget >= effCost ? "kd-pos" : "kd-neg"}>
                    {fmtMoney(effCost)}
                  </span>
                </div>
                <small style={{ fontSize: "11px", lineHeight: 1.25, color: "var(--mut)" }}>
                  {cr.desc}
                </small>
                <div
                  className="mono"
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginTop: "4px",
                    fontSize: "10px"
                  }}
                >
                  <span style={{ color: "var(--mut)" }}>DURACIÓN: {cr.weeks} SEM</span>
                  <button
                    type="button"
                    className="t-btn-sm mono t-btn-live"
                    disabled={!canBuy}
                    onClick={() => buyCoachCourse(cr.id)}
                  >
                    Comprar Curso
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mgr-panel mgr-learn-box">
        <div className="t-group-head">
          <b className="mono">APRENDIZAJE DE ROLES &amp; MAESTRÍA DE AGENTES (MÁX. 4 SEMANAS)</b>
          <span className="mono" style={{ fontSize: "10.5px", color: "var(--mut)" }}>
            Duración según distancia de rol y complejidad del agente · Avanza 1 sem/turno
          </span>
        </div>

        <div className="sc">
          <table>
            <thead>
              <tr>
                <th style={{ textAlign: "left" }}>Jugador</th>
                <th style={{ textAlign: "left" }}>Pool de Agentes Actual</th>
                <th style={{ textAlign: "left" }}>Asignar Rol / Agente</th>
                <th style={{ textAlign: "left" }}>Progreso de Maestría</th>
              </tr>
            </thead>
            <tbody>
              {club.players.map((p, idx) => {
                const known = getKnownAgentsForPlayer(p);
                const hasFullHush = Math.max(HUSH_MASTERY[p.n] || 0, p._hushMastery || 0) >= 0.9;
                const curRoles = (p.r || "").toLowerCase();
                const l = p.learning;
                const isInj = p.injuredWeeks > 0;
                const curLearnVal = l ? `${l.type}::${l.target}` : "";

                const roleOpts = LEARNABLE_ROLES.filter((r) =>
                  r === "IGL" ? !curRoles.includes("igl") : getPlayerRoleDistance(p, r as RoleName) > 0
                );

                return (
                  <tr key={`${p.n}-learn-${idx}`}>
                    <td style={{ textAlign: "left" }}>
                      <b>{p.n}</b>
                      <small style={{ display: "block", color: "var(--mut)" }}>
                        <RoleIcon roleStr={p.r} /> {p.r}
                      </small>
                    </td>
                    <td style={{ textAlign: "left" }}>
                      <div className="mgr-agent-pills mono">
                        {known.slice(0, 6).map((a) => (
                          <span key={a} className={`mgr-ag-chip ${a === "Hush" ? "is-hush" : ""}`}>
                            <AgentIcon agent={a} className="h-4 w-4" />
                            <span>{a}</span>
                          </span>
                        ))}
                        {known.length > 6 && (
                          <span style={{ fontSize: "10px", color: "var(--mut)" }}>
                            +{known.length - 6}
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{ textAlign: "left" }}>
                      <select
                        className="cb-mini-sel mono mgr-learn-select"
                        value={curLearnVal}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (!raw) return;
                          const [t, target] = raw.split("::");
                          if ((t === "agent" || t === "role") && target) {
                            startLearning(idx, t, target);
                          }
                        }}
                      >
                        <option value="">-- Elegir Rol o Agente --</option>
                        {roleOpts.length > 0 && (
                          <optgroup label="ROLES NUEVOS (2–4 SEM)">
                            {roleOpts.map((r) => (
                              <option key={`role::${r}`} value={`role::${r}`}>
                                Rol: {r} ({calcLearningWeeks(p, "role", r)} sem)
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {(["Duelista", "Iniciador", "Controlador", "Centinela"] as const).map(
                          (rKey) => {
                            const agList = agentsByRole[rKey].filter((ag) =>
                              ag === "Hush" ? !hasFullHush : !known.includes(ag)
                            );
                            if (!agList.length) return null;
                            return (
                              <optgroup key={rKey} label={`AGENTES · ${rKey.toUpperCase()}`}>
                                {agList.map((ag) => (
                                  <option key={`agent::${ag}`} value={`agent::${ag}`}>
                                    {ag} ({calcLearningWeeks(p, "agent", ag)} sem)
                                  </option>
                                ))}
                              </optgroup>
                            );
                          }
                        )}
                      </select>
                    </td>
                    <td style={{ textAlign: "left" }}>
                      {l ? (
                        <div className="mgr-learn-prog">
                          <div className="mgr-learn-meta mono">
                            <span>
                              <span className="igl-tag" style={{ margin: "0 5px 0 0" }}>
                                {l.type === "role" ? "ROL" : "AGENTE"}
                              </span>
                              <b>{l.target}</b>
                            </span>
                            <span
                              className={isInj ? "kd-neg" : ""}
                              style={!isInj ? { color: "var(--mut)" } : undefined}
                            >
                              {isInj
                                ? "PAUSADO (LESIÓN)"
                                : `${l.done}/${l.total} SEM · ${
                                    l.total - l.done === 1
                                      ? "Falta 1 sem"
                                      : `Faltan ${Math.max(0, l.total - l.done)} sem`
                                  } (${Math.round((l.done / l.total) * 100)}%)`}
                            </span>
                          </div>
                          <div className="mgr-learn-row">
                            <div className="mgr-learn-track">
                              <i
                                style={{
                                  width: `${Math.round((l.done / l.total) * 100)}%`,
                                  background: isInj
                                    ? "var(--vct-red)"
                                    : l.target === "Hush"
                                      ? "var(--purple)"
                                      : "var(--ok)"
                                }}
                              />
                            </div>
                            <button
                              type="button"
                              className="t-btn-sm mono"
                              onClick={() => cancelLearning(idx)}
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <span className="mono" style={{ fontSize: "11px", color: "var(--mut)" }}>
                          Sin aprendizaje asignado
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

export function TacticsTab() {
  const M = useManagerStore((s) => s.career);
  const tacticsMap = useManagerStore((s) => s.tacticsMap);
  const showMapPoolEditor = useManagerStore((s) => s.showMapPoolEditor);
  const setTacticsMap = useManagerStore((s) => s.setTacticsMap);
  const toggleMapPoolEditor = useManagerStore((s) => s.toggleMapPoolEditor);
  const setCompAgent = useManagerStore((s) => s.setCompAgent);
  const resetMapComp = useManagerStore((s) => s.resetMapComp);
  const toggleMapInPool = useManagerStore((s) => s.toggleMapInPool);
  const manualRotatePool = useManagerStore((s) => s.manualRotatePool);

  if (!M) return null;

  const club = M.clubs[M.userTeam];
  const activeNames = M.activeMapPool;
  const activeMap: MapName = activeNames.includes(tacticsMap) ? tacticsMap : activeNames[0];
  const benchNames = ALL_MAP_NAMES.filter((m) => !activeNames.includes(m));
  const starters = club.players.filter((p) => !p.sub && !(p.injuredWeeks > 0)).slice(0, 5);
  const activeMetaPatch = resolveCareerMetaPatch(M.season, M.activeMetaPatch);
  const comp =
    starters.length === 5
      ? draftTeamComp(
          { name: M.userTeam, players: starters, coach: club.coach, customComp: M.customComps },
          activeMap,
          activeMetaPatch
        )
      : null;
  const savedMap = M.customComps[activeMap] || {};
  const prepPct = (M.mapPrep[activeMap] || 0) * 100;
  const rolesOrder: readonly CoreRole[] = ["Controlador", "Duelista", "Iniciador", "Centinela"];
  const agentsByRole: Record<CoreRole, string[]> = {
    Controlador: Object.keys(AGENTS).filter((a) => AGENTS[a].role === "Controlador"),
    Duelista: Object.keys(AGENTS).filter((a) => AGENTS[a].role === "Duelista"),
    Iniciador: Object.keys(AGENTS).filter((a) => AGENTS[a].role === "Iniciador"),
    Centinela: Object.keys(AGENTS).filter((a) => AGENTS[a].role === "Centinela")
  };

  return (
    <>
      <div className="db-controls">
        <div className="region-tabs">
          {activeNames.map((mp) => {
            const hasCustom = Boolean(M.customComps[mp] && Object.keys(M.customComps[mp]!).length > 0);
            return (
              <button
                key={mp}
                type="button"
                className={`tab-btn mono ${activeMap === mp ? "active" : ""}`}
                onClick={() => setTacticsMap(mp)}
              >
                {mp.toUpperCase()}
                {hasCustom ? " *" : ""}
              </button>
            );
          })}
        </div>
        <div className="btn-group">
          <span className="mono" style={{ fontSize: "11px", alignSelf: "center", color: "var(--mut)" }}>
            PREP MAPA: <b className="kd-pos">+{prepPct.toFixed(1)}%</b>
          </span>
          <button type="button" className="t-btn-sm mono" onClick={toggleMapPoolEditor}>
            {showMapPoolEditor ? "Cerrar Pool (7/13)" : "Pool VCT (7/13)"}
          </button>
          <button type="button" className="t-btn-sm mono" onClick={resetMapComp}>
            Restaurar Auto ({activeMap})
          </button>
        </div>
      </div>

      {showMapPoolEditor && (
        <div className="mgr-panel" style={{ marginBottom: "12px", borderColor: "var(--vct-cyan)" }}>
          <div className="t-group-head" style={{ flexWrap: "wrap", gap: "8px" }}>
            <b className="mono">
              ROTACIÓN VCT DE MAPAS (7 ACTIVOS / {benchNames.length} EN RESERVA)
            </b>
            <button
              type="button"
              className="t-btn-sm mono t-btn-live"
              onClick={manualRotatePool}
            >
              Rotar 2 Mapas Ahora
            </button>
          </div>
          <div className="mono" style={{ fontSize: "11px", marginBottom: "8px", color: "var(--mut)" }}>
            Al cambiar de temporada rotan 2 mapas automáticamente. Haz clic en un mapa en reserva
            para meterlo al pool activo:
          </div>
          <div className="map-pool-grid">
            {activeNames.map((m) => (
              <span key={m} className="map-pool-chip is-active mono">
                {m} · ACTIVO
              </span>
            ))}
            {benchNames.map((m) => (
              <button
                key={m}
                type="button"
                className="map-pool-chip is-bench mono"
                onClick={() => toggleMapInPool(m)}
                title={`Meter ${m} al pool activo`}
              >
                + {m} (RESERVA)
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Active Seasonal Meta Patch Banner */}
      <div
        className="mgr-panel"
        style={{
          marginBottom: "12px",
          borderColor:
            activeMetaPatch.id !== "baseline_2027"
              ? "rgba(245, 183, 49, 0.5)"
              : "var(--vct-line)"
        }}
      >
        <div className="t-group-head" style={{ flexWrap: "wrap", gap: "8px", marginBottom: "6px" }}>
          <div className="flex flex-wrap items-center gap-2">
            <b
              className="mono"
              style={{
                color: activeMetaPatch.id !== "baseline_2027" ? "var(--vct-warn)" : "var(--vct-cyan)"
              }}
            >
              {activeMetaPatch.versionLabel.toUpperCase()}
            </b>
            <span className="mono" style={{ fontSize: "12px", fontWeight: 700 }}>
              {activeMetaPatch.title}
            </span>
          </div>
          <span className="mono" style={{ fontSize: "10.5px", color: "var(--mut)" }}>
            {activeMetaPatch.id === "baseline_2027"
              ? "Nuevo cambio de meta al iniciar 2028"
              : "Impacto activo en COMP y partidos"}
          </span>
        </div>
        {activeMetaPatch.id !== "baseline_2027" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 font-mono text-[11px]">
            <div className="kd-pos">▲ BUFF: {activeMetaPatch.buffLabel}</div>
            <div className="kd-neg">▼ NERF: {activeMetaPatch.nerfLabel}</div>
          </div>
        ) : (
          <div className="mono" style={{ fontSize: "11px", color: "var(--mut)" }}>
            {activeMetaPatch.tacticalHint}
          </div>
        )}
      </div>

      {!comp ? (
        <div className="mgr-alert-bar" style={{ borderColor: "var(--vct-red)" }}>
          <span className="mono">
            Necesitas 5 titulares sanos en Plantilla para diseñar composiciones.
          </span>
        </div>
      ) : (
        <>
          <div className="mgr-panel" style={{ marginBottom: "12px" }}>
            <div className="t-group-head" style={{ flexWrap: "wrap", gap: "8px" }}>
              <div>
                <b className="mono">EVALUACIÓN TÁCTICA EN {activeMap.toUpperCase()}</b>
                <span className="ovr-pill mono" style={{ marginLeft: "8px" }}>
                  COMP {comp.compScore}
                </span>
                <span className="igl-tag">{comp.archetype}</span>
              </div>
              <span className="mono" style={{ fontSize: "11px", color: "var(--mut)" }}>
                {ALL_MAPS[activeMap].desc}
              </span>
            </div>

            <div className="comp-axes mono" style={{ marginBottom: "8px" }}>
              {(
                [
                  ["MAC", comp.bonuses.macro],
                  ["UTI", comp.bonuses.util],
                  ["ENT", comp.bonuses.entrada],
                  ["DEF", comp.bonuses.defensa],
                  ["FLX", comp.bonuses.flex]
                ] as const
              ).map(([l, v]) => {
                const pct = (v * 100).toFixed(1);
                const cls = v > 0.004 ? "kd-pos" : v < -0.004 ? "kd-neg" : "";
                return (
                  <span
                    key={l}
                    className={`axis-pill ${cls}`}
                    style={!cls ? { color: "var(--mut)" } : undefined}
                  >
                    {l} {v > 0 ? "+" : ""}
                    {pct}%
                  </span>
                );
              })}
            </div>

            {comp.synergies.length > 0 && (
              <div className="mono kd-pos" style={{ fontSize: "11px", marginBottom: "4px" }}>
                SINERGIAS: {comp.synergies.join(" · ")}
              </div>
            )}
            {comp.warnings.length > 0 ? (
              <div className="mono kd-neg" style={{ fontSize: "11px" }}>
                PENALIZACIONES: {comp.warnings.join(" · ")}
              </div>
            ) : (
              <div className="mono kd-pos" style={{ fontSize: "11px" }}>
                REQUISITOS TÁCTICOS COMPLETOS: sin penalizaciones de rol.
              </div>
            )}
          </div>

          <div className="sc">
            <table>
              <thead>
                <tr>
                  <th style={{ textAlign: "left" }}>Titular</th>
                  <th style={{ textAlign: "left" }}>Agente Asignado</th>
                  <th style={{ textAlign: "left" }}>Clasificación Táctica</th>
                  <th>FIT MAPA</th>
                  <th>CONFORT</th>
                  <th style={{ textAlign: "left" }}>Elegir Agente Manual</th>
                </tr>
              </thead>
              <tbody>
                {comp.assignments.map((a) => {
                  const chosenManual = savedMap[a.playerName] || "";
                  const agObj = AGENTS[a.agent];
                  return (
                    <tr key={a.playerName}>
                      <td style={{ textAlign: "left" }}>
                        <b>{a.playerName}</b>
                      </td>
                      <td style={{ textAlign: "left" }} className="mono">
                        <span className="inline-flex items-center gap-1.5">
                          <AgentIcon agent={a.agent} className="h-5 w-5" />
                          <RoleIcon roleStr={a.role} />
                          <b>{a.agent}</b>
                          {a.manual ? (
                            <span className="igl-tag">MANUAL</span>
                          ) : (
                            <span style={{ fontSize: "10px", color: "var(--mut)" }}>(AUTO)</span>
                          )}
                        </span>
                      </td>
                      <td style={{ textAlign: "left", fontSize: "11px", color: "var(--mut)" }} className="mono">
                        <span style={agObj?.cannotSoloRole ? { color: "var(--gold)" } : undefined}>
                          {getAgentSpecLabel(a.agent)}
                        </span>
                      </td>
                      <td
                        className={`mono ${a.mapFit >= 92 ? "stat-elite" : a.mapFit >= 85 ? "kd-pos" : ""}`}
                        style={a.mapFit < 85 ? { color: "var(--mut)" } : undefined}
                      >
                        <b>{a.mapFit}</b>
                      </td>
                      <td className={`mono ${a.comfort ? "kd-pos" : "kd-neg"}`}>
                        {a.comfort ? "SÍ" : "FUERA POOL"}
                      </td>
                      <td style={{ textAlign: "left" }}>
                        <select
                          className="cb-mini-sel mono"
                          style={{ width: "215px" }}
                          value={chosenManual}
                          onChange={(e) => setCompAgent(a.playerName, e.target.value)}
                        >
                          <option value="">-- Automático (DT {club.coach.n}) --</option>
                          {rolesOrder.map((r) => (
                            <optgroup key={r} label={r.toUpperCase()}>
                              {agentsByRole[r].map((agName) => (
                                <option key={agName} value={agName}>
                                  {agName} · Fit {AGENTS[agName].maps[activeMap]} (
                                  {getAgentSpecLabel(agName)})
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

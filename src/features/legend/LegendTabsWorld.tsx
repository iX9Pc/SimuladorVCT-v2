import {
  Award,
  Briefcase,
  CheckCircle2,
  Crown,
  Lock,
  MapPin,
  Search
} from "lucide-react";
import { useMemo, useState } from "react";
import { NewsCarousel, type CarouselNewsItem } from "../../components/NewsCarousel.tsx";
import { RecordBookPanel } from "../../components/RecordBookPanel.tsx";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import {
  formatRegionalVenueTag,
  getRegionalVenue,
  getSeasonVenues
} from "../../core/index.ts";
import type { Region } from "../../core/index.ts";
import { useDbStore } from "../../stores/useDbStore.ts";
import { useLegendStore } from "../../stores/useLegendStore.ts";
import {
  LEGEND_ACHIEVEMENTS_CATALOG,
  PARTNER_MIN_SALARY,
  REGION_OPEN_PAYOUTS,
  SUBREGIONS,
  TERRITORY_LABELS,
  VCT_2027_PHASES
} from "./constants.ts";
import {
  calcClubAvgOvr,
  calcLegendOvr,
  checkResidencyCompliance,
  fmtMoney,
  getPhaseMeta
} from "./legendHelpers.ts";
import { calcSeasonContractRT, getContractEndSeason } from "./legendContracts.ts";
import { normalizeLegendNewsItem } from "./legendNewsEngine.ts";
import { LegendTrophyCabinet } from "./LegendTrophyCabinet.tsx";
import type { LegendNewsCategory, LegendPhaseOutcome } from "./types.ts";

function phaseStatusMeta(status: LegendPhaseOutcome["status"]): { label: string; cls: string } {
  switch (status) {
    case "ACTIVE":
      return { label: "EN CURSO", cls: "text-vct font-bold" };
    case "CHAMPION":
      return { label: "CAMPEÓN", cls: "text-warn font-bold" };
    case "QUALIFIED":
      return { label: "CLASIFICADO", cls: "text-win font-semibold" };
    case "RELEGATED_PLAYIN":
      return { label: "CAÍDA A PLAY-INS", cls: "text-warn font-bold" };
    case "ELIMINATED":
      return { label: "ELIMINADO", cls: "text-loss font-semibold" };
    case "SKIPPED":
      return { label: "OMITIDO", cls: "text-ink-muted" };
    default:
      return { label: "PENDIENTE", cls: "text-ink-muted" };
  }
}

export function CircuitTab() {
  const career = useLegendStore((s) => s.career);
  if (!career) return null;

  const seasonVenues = getSeasonVenues(career.season);
  const regionalVenue = getRegionalVenue(career.club.territory);

  return (
    <div className="space-y-6">
      {/* Dynamic Global Tournament Venues Tour */}
      <div className="rounded-lg border border-line bg-surface p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-vct" />
            <h2 className="font-display-vct text-xl font-bold text-ink">
              Gira Global de Sedes · Temporada {career.season}
            </h2>
          </div>
          <span className="font-mono text-[11px] text-ink-muted">
            Rotación continental anual (sin repetir ciudad en 3 temporadas)
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-line bg-canvas p-3 space-y-0.5">
            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-muted">
              Estudio Regional ({TERRITORY_LABELS[career.club.territory]})
            </div>
            <div className="text-sm font-bold text-ink">{regionalVenue.city}</div>
            <div className="font-mono text-[11px] text-ink-secondary truncate">
              {formatRegionalVenueTag(career.club.territory)}
            </div>
          </div>

          <div className="rounded-lg border border-line bg-canvas p-3 space-y-0.5">
            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-tac">
              Masters 1 · {TERRITORY_LABELS[seasonVenues.masters1.region]}
            </div>
            <div className="text-sm font-bold text-ink">
              Masters {seasonVenues.masters1.city}
            </div>
            <div className="font-mono text-[11px] text-ink-secondary truncate">
              {seasonVenues.masters1.arena} ({seasonVenues.masters1.country})
            </div>
          </div>

          <div className="rounded-lg border border-line bg-canvas p-3 space-y-0.5">
            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-tac">
              Masters 2 · {TERRITORY_LABELS[seasonVenues.masters2.region]}
            </div>
            <div className="text-sm font-bold text-ink">
              Masters {seasonVenues.masters2.city}
            </div>
            <div className="font-mono text-[11px] text-ink-secondary truncate">
              {seasonVenues.masters2.arena} ({seasonVenues.masters2.country})
            </div>
          </div>

          <div className="rounded-lg border border-warn/45 bg-warn/[0.06] p-3 space-y-0.5">
            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-warn">
              Champions · {TERRITORY_LABELS[seasonVenues.champions.region]}
            </div>
            <div className="text-sm font-bold text-ink">
              Champions {seasonVenues.champions.city}
            </div>
            <div className="font-mono text-[11px] text-ink-secondary truncate">
              {seasonVenues.champions.arena} ({seasonVenues.champions.country})
            </div>
          </div>
        </div>
      </div>

      {/* 12-Phase VCT 2027 Season Ladder */}
      <div className="rounded-lg border border-line bg-surface p-5 space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between border-b border-line pb-3">
          <div>
            <h2 className="font-display-vct text-2xl font-bold text-ink">
              Ruta Competitiva VCT {career.season} · {TERRITORY_LABELS[career.club.territory]}
            </h2>
            <p className="text-xs text-ink-secondary">
              Sistema abierto 2027: los Partners solo tienen Kickoff asegurado; sin Top 3 hacia
              Masters, caen obligatoriamente a Play-Ins contra equipos del circuito abierto.
            </p>
          </div>
          <span className="font-mono text-xs text-ink-muted whitespace-nowrap">
            Club: {career.club.name} ({career.club.tier})
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {VCT_2027_PHASES.map((ph, idx) => {
            const dynMeta = getPhaseMeta(ph.id, career.season, career.club.territory);
            const out = career.phaseLog[ph.id] || {
              phase: ph.id,
              status: "PENDING",
              note: ph.desc
            };
            const st = phaseStatusMeta(out.status);
            const isCurrent = career.phase === ph.id;
            return (
              <div
                key={ph.id}
                className={`rounded-lg border p-3.5 space-y-1.5 ${
                  isCurrent
                    ? "border-vct bg-vct/10"
                    : "border-line bg-canvas"
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                  <span className="text-ink-muted">
                    {String(idx + 1).padStart(2, "0")} · {ph.tierLabel}
                  </span>
                  <span className={st.cls}>{st.label}</span>
                </div>
                <div className="text-sm font-semibold text-ink">{dynMeta.label}</div>
                {dynMeta.venueLabel && (
                  <div className="font-mono text-[10.5px] text-cyan-tac truncate">
                    {dynMeta.venueLabel}
                  </div>
                )}
                <p className="text-xs text-ink-secondary leading-snug">{out.note || ph.desc}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Split: Championship Points Table + Open Payouts & Map Pool */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7 rounded-lg border border-line bg-surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div>
              <h3 className="font-display-vct text-lg font-bold text-ink">
                Championship Points · {TERRITORY_LABELS[career.club.territory]}
              </h3>
              <p className="font-mono text-[11px] text-ink-muted">
                Los puntos pertenecen al quinteto (regla de continuidad 3/5). Top 3 entra a Champions.
              </p>
            </div>
            <span className="font-mono text-xs text-warn font-semibold tabular-nums">
              Tus CP: {career.club.championshipPoints}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-line bg-canvas/60 font-mono text-[10.5px] text-ink-muted">
                  <th className="px-4 py-2 text-left font-medium">#</th>
                  <th className="px-3 py-2 text-left font-medium">Equipo</th>
                  <th className="px-3 py-2 text-left font-medium">Estatus</th>
                  <th className="px-4 py-2 text-right font-medium">Puntos CP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line font-mono tabular-nums">
                {career.cpTable.map((row, i) => (
                  <tr key={row.clubName} className={row.isUser ? "bg-vct/10" : undefined}>
                    <td className="px-4 py-2.5 text-ink-muted">{i + 1}</td>
                    <td className="px-3 py-2.5 font-sans font-semibold text-ink">
                      {row.clubName} {row.isUser ? "(Tú)" : ""}
                    </td>
                    <td className="px-3 py-2.5 text-[11px]">
                      <span className="text-ink-secondary">{row.tier}</span>
                      {row.inPlayIns && (
                        <span className="ml-2 text-warn font-semibold">· En Play-Ins</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold text-ink">{row.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-5">
          {/* Open Circuit Guaranteed Payouts */}
          <div className="rounded-lg border border-line bg-surface p-5 space-y-3">
            <h3 className="font-display-vct text-lg font-bold text-ink">
              Pagos Fijos Garantizados (Equipos Open)
            </h3>
            <p className="text-xs text-ink-secondary">
              En VCT 2027, los equipos del circuito abierto reciben un pago fijo garantizado al
              clasificar a cada nivel LAN (repartido equitativamente entre los 5 jugadores).
            </p>
            <div className="divide-y divide-line rounded-md border border-line bg-canvas text-xs font-mono tabular-nums">
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-ink-secondary">Kickoff / VCT Cup LAN</span>
                <span className={career.openPayoutsEarned.kickoffOrCup ? "text-win font-bold" : "text-ink"}>
                  {fmtMoney(REGION_OPEN_PAYOUTS.KICKOFF_OR_CUP)} ({fmtMoney(20000)}/jug)
                  {career.openPayoutsEarned.kickoffOrCup ? " ✓" : ""}
                </span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-ink-secondary">VCT Masters Internacional</span>
                <span className={career.openPayoutsEarned.masters ? "text-win font-bold" : "text-ink"}>
                  {fmtMoney(REGION_OPEN_PAYOUTS.MASTERS)} ({fmtMoney(40000)}/jug)
                  {career.openPayoutsEarned.masters ? " ✓" : ""}
                </span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-ink-secondary">VALORANT Champions</span>
                <span className={career.openPayoutsEarned.champions ? "text-win font-bold" : "text-ink"}>
                  {fmtMoney(REGION_OPEN_PAYOUTS.CHAMPIONS)} ({fmtMoney(80000)}/jug)
                  {career.openPayoutsEarned.champions ? " ✓" : ""}
                </span>
              </div>
            </div>
          </div>

          {/* Isolated Map Pool */}
          <div className="rounded-lg border border-line bg-surface p-5 space-y-2.5">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-cyan-tac" />
              <h3 className="font-display-vct text-lg font-bold text-ink">
                Map Pool Activo · T{career.season}
              </h3>
            </div>
            <div className="font-mono text-xs text-ink-secondary">
              {career.activeMapPool.join(" · ")}
            </div>
            <p className="text-[11px] text-ink-muted">
              Aislado de la Base de Datos principal. Rota 2 mapas automáticamente cada Off-Season.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function OffersTab() {
  const career = useLegendStore((s) => s.career);
  const acceptOffer = useLegendStore((s) => s.acceptOffer);
  const acceptRenewalOffer = useLegendStore((s) => s.acceptRenewalOffer);
  const declineRenewalOffer = useLegendStore((s) => s.declineRenewalOffer);
  const acceptOpenCircuitOffer = useLegendStore((s) => s.acceptOpenCircuitOffer);
  const requestPartnerTryout = useLegendStore((s) => s.requestPartnerTryout);

  const dbTeams = useDbStore((s) => s.teams);
  const dbCoaches = useDbStore((s) => s.coaches);
  const dbMeta = useDbStore((s) => s.teamMeta);

  const [regionFilter, setRegionFilter] = useState<Region | "ALL">("ALL");
  const [search, setSearch] = useState("");

  const partnerDirectory = useMemo(() => {
    if (!career) return [];
    return Object.keys(dbTeams)
      .filter((name) => name !== career.club.name)
      .map((name) => {
        const meta = dbMeta[name];
        const territory: Region = meta?.reg || "AMERICAS";
        const clubOvr = calcClubAvgOvr(dbTeams[name] || [], dbCoaches[name]);
        const residency = checkResidencyCompliance(
          career.player.territory,
          territory,
          territory === "CHINA" ? 1 : 0
        );
        return { name, territory, clubOvr, residency };
      })
      .filter((item) => {
        if (regionFilter !== "ALL" && item.territory !== regionFilter) return false;
        if (search.trim() && !item.name.toLowerCase().includes(search.trim().toLowerCase())) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aLocal = a.territory === career.player.territory ? 1 : 0;
        const bLocal = b.territory === career.player.territory ? 1 : 0;
        if (aLocal !== bLocal) return bLocal - aLocal;
        return b.clubOvr - a.clubOvr;
      });
  }, [career, dbCoaches, dbMeta, dbTeams, regionFilter, search]);

  if (!career) return null;
  const { player, club, offers } = career;
  const userOvr = calcLegendOvr(player);
  const rtLive = calcSeasonContractRT(career);
  const rtScore = career.contractRatingScore ?? rtLive.rt;
  const rtStatus = career.contractStatusLabel ?? rtLive.statusLabel;
  const rtNote = career.contractNote ?? rtLive.note;
  const contractEndSeason =
    player.contractEndSeason ??
    getContractEndSeason(career.season, Math.max(1, player.contractSeasonsLeft));
  const isOffseasonFA = career.phase === "OFFSEASON" && Boolean(career.isFreeAgent);
  const tryoutsLeft = career.offseasonTryoutsLeft ?? 3;

  return (
    <div className="space-y-6">
      {/* Current Contract Strip + Expiration + Mid-Season Transparency */}
      <div className="rounded-lg border border-line bg-surface p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Briefcase className="h-4 w-4 text-cyan-tac" />
            <div>
              <h2 className="font-display-vct text-2xl font-bold text-ink">
                {career.isFreeAgent ? "Agencia Libre · Sin Club" : `Contrato Actual · ${club.name}`}
              </h2>
              <p className="font-mono text-xs text-ink-secondary">
                {career.isFreeAgent
                  ? `Residencia: ${TERRITORY_LABELS[player.territory]} · Tryouts Off-Season: ${tryoutsLeft}/3`
                  : `${
                      player.contractType === "PARTNER_PROTECTED"
                        ? `Partner Protegido · ${fmtMoney(player.annualSalary)}/año (Mín. ${fmtMoney(PARTNER_MIN_SALARY)})`
                        : player.contractType === "VISITOR"
                          ? `Visitor VCT China · ${fmtMoney(player.annualSalary)}/año + premios`
                          : "Circuito Abierto · Reparto pagos fijos LAN"
                    } · Fin de contrato: T${contractEndSeason} (${player.contractSeasonsLeft}T rest.)`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
            {!career.isFreeAgent && (
              <span
                className={`rounded border px-2.5 py-1 font-semibold ${
                  rtStatus === "Seguro"
                    ? "border-win/50 bg-win/10 text-win"
                    : rtStatus === "Estable"
                      ? "border-cyan-tac/50 bg-cyan-tac/10 text-cyan-tac"
                      : "border-loss/50 bg-loss/10 text-loss"
                }`}
              >
                Rendimiento RT {rtScore}/100 · {rtStatus}
              </span>
            )}
            {career.rosterLocked ? (
              <span className="inline-flex items-center gap-1.5 text-warn font-semibold">
                <Lock className="h-3.5 w-3.5" />
                <span>Roster Lock Activo</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-win font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Ventana Abierta</span>
              </span>
            )}
          </div>
        </div>

        {!career.isFreeAgent && (
          <p className="rounded-md bg-canvas px-3.5 py-2 text-xs text-ink-secondary border border-line/70">
            <b className="text-ink">Evaluación de Directiva:</b> {rtNote}
          </p>
        )}

        {career.rosterLocked && (
          <p className="text-xs text-warn">{career.rosterLockReason}</p>
        )}
      </div>

      {/* Pending Renewal Offer Card (Off-Season Contract Expiry) */}
      {career.pendingRenewalOffer && (
        <div className="rounded-lg border border-win/50 bg-win/[0.06] p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div>
              <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-win">
                PROPUESTA DE RENOVACIÓN · RT {career.pendingRenewalOffer.rtScore}/100
              </div>
              <h3 className="font-display-vct text-2xl font-bold text-ink">
                {career.pendingRenewalOffer.clubName} quiere renovarte
              </h3>
            </div>
            <div className="text-right font-mono text-xs tabular-nums">
              <div className="text-ink-secondary">
                Duración: <b className="text-ink">{career.pendingRenewalOffer.proposedSeasons} Temp.</b>
              </div>
              <div className="text-win font-bold">
                {fmtMoney(career.pendingRenewalOffer.proposedSalary)}/año
                {career.pendingRenewalOffer.proposedSalary > career.pendingRenewalOffer.previousSalary
                  ? ` (+${Math.round(((career.pendingRenewalOffer.proposedSalary - career.pendingRenewalOffer.previousSalary) / Math.max(1, career.pendingRenewalOffer.previousSalary)) * 100)}%)`
                  : " (sin aumento)"}
              </div>
            </div>
          </div>

          <p className="text-xs text-ink-secondary leading-relaxed">
            {career.pendingRenewalOffer.note} Si rechazas esta oferta, la decisión es definitiva y
            pasarás a Agencia Libre (-4 Rep, -3 Moral).
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={acceptRenewalOffer}
              className="club-cta-btn rounded-md px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Aceptar Renovación ({career.pendingRenewalOffer.proposedSeasons}T)
            </button>
            <button
              type="button"
              onClick={declineRenewalOffer}
              className="rounded-md border border-loss/50 bg-loss/10 px-4 py-2 text-xs font-semibold text-loss hover:bg-loss/20 transition-colors cursor-pointer"
            >
              Rechazar y salir a Agencia Libre
            </button>
          </div>
        </div>
      )}

      {/* Free Agency Banner + Always-Visible Open Circuit Fallback CTA */}
      {career.isFreeAgent && (
        <div className="rounded-lg border border-warn/55 bg-warn/[0.08] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-warn">
                AGENCIA LIBRE ACTIVA · OFF-SEASON T{career.season}
              </div>
              <h3 className="font-display-vct text-2xl font-bold text-ink">
                Explora Tryouts o Firma en Circuito Abierto
              </h3>
            </div>
            <span className="rounded border border-warn/45 bg-canvas px-3 py-1 font-mono text-xs font-bold text-warn tabular-nums">
              Tryouts restantes: {tryoutsLeft}/3
            </span>
          </div>
          <p className="text-xs text-ink-secondary">
            {career.freeAgentReason || "Tu contrato anterior venció."} Puedes solicitar hasta 3
            pruebas privadas (Tryouts) en franquicias Partner sin cooldown, elegir una oferta de la
            lista o asegurar tu temporada con el respaldo de Circuito Abierto.
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={acceptOpenCircuitOffer}
              className="rounded-md border border-win/60 bg-win/15 px-4 py-2 font-mono text-xs font-bold text-win hover:bg-win/25 transition-colors cursor-pointer"
            >
              Aceptar oferta de Circuito Abierto (1 Temp.)
            </button>
          </div>
        </div>
      )}

      {/* Active Offers */}
      <div className="rounded-lg border border-line bg-surface p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <div>
            <h3 className="font-display-vct text-xl font-bold text-ink">
              Ofertas Activas ({offers.length})
            </h3>
            <p className="text-xs text-ink-secondary">
              Destaca en series (Rating 1.12+, MVPs), usa el Escaparate en Receso o solicita
              pruebas privadas a franquicias Partner.
            </p>
          </div>
          <span className="font-mono text-xs text-ink-muted tabular-nums">
            Tu OVR: {userOvr} · Hype: {player.hype}
          </span>
        </div>

        {offers.length === 0 ? (
          <div className="rounded-md bg-canvas px-4 py-6 text-center text-xs text-ink-muted">
            No tienes ofertas sobre la mesa en este momento. Sigue sumando buenas actuaciones o
            solicita un Tryout abajo.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {offers.map((off) => (
              <div
                key={off.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-line-strong bg-canvas p-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <TeamLogo teamName={off.clubName} className="h-8 w-8" />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-ink truncate">
                          {off.clubName}
                        </div>
                        <div className="font-mono text-[11px] text-ink-muted">
                          {off.tier} · {TERRITORY_LABELS[off.territory]} · OVR {off.clubOvr}
                          {off.isEmergency ? " · EMERGENCIA" : ""}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-ink-muted whitespace-nowrap">
                      Expira en {off.expiresInSteps}s
                    </span>
                  </div>

                  <p className="text-xs text-ink-secondary">{off.reason}</p>

                  <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-[11px] tabular-nums">
                    <div>
                      <span className="text-ink-muted">Salario: </span>
                      <span className="font-semibold text-win">
                        {off.annualSalary > 0 ? `${fmtMoney(off.annualSalary)}/año` : "Reparto LAN"}
                      </span>
                    </div>
                    <div>
                      <span className="text-ink-muted">Rol: </span>
                      <span className="font-semibold text-ink">
                        {off.rosterRole === "STAR"
                          ? "Estrella"
                          : off.rosterRole === "STARTER"
                            ? "Titular"
                            : "6to Hombre"}
                      </span>
                    </div>
                  </div>
                  <div
                    className={`font-mono text-[11px] ${
                      off.residencyOk ? "text-win" : "text-loss"
                    }`}
                  >
                    {off.residencyNote}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={career.rosterLocked || !off.residencyOk}
                  onClick={() => acceptOffer(off.id)}
                  className="w-full rounded-md bg-vct px-3.5 py-2 text-xs font-semibold text-white hover:bg-vct-hover disabled:opacity-40 transition-colors cursor-pointer"
                >
                  {career.rosterLocked
                    ? "Bloqueado por Roster Lock"
                    : !off.residencyOk
                      ? "Incumple Regla 3/5"
                      : `Firmar por ${off.clubName}`}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Partner Tryouts Directory */}
      <div className="rounded-lg border border-line bg-surface p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-line pb-3">
          <div>
            <h3 className="font-display-vct text-xl font-bold text-ink">
              Solicitar Pruebas (Tryouts) en Franquicias Partner
            </h3>
            <p className="text-xs text-ink-secondary">
              Envía tu dossier a organizaciones Tier 1. Requiere buen OVR/Hype y cumplir la regla
              de residencia 3/5.
              {isOffseasonFA
                ? ` Tryouts de Agencia Libre disponibles: ${tryoutsLeft}/3 (sin cooldown).`
                : career.tryoutCooldownSteps > 0
                  ? ` Cooldown activo: ${career.tryoutCooldownSteps} semana(s).`
                  : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar club..."
                className="w-40 rounded-md border border-line-strong bg-canvas pl-8 pr-2.5 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:border-vct focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1 rounded-md border border-line bg-canvas p-0.5">
              {(["ALL", "AMERICAS", "EMEA", "PACIFIC", "CHINA"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRegionFilter(r)}
                  className={`rounded px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                    regionFilter === r
                      ? "bg-elevated text-ink"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {r === "ALL" ? "Todas" : r}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-line bg-canvas/60 font-mono text-[10.5px] text-ink-muted">
                <th className="px-3 py-2 text-left font-medium">Franquicia Partner</th>
                <th className="px-3 py-2 text-left font-medium">Región</th>
                <th className="px-3 py-2 text-right font-medium">OVR Club</th>
                <th className="px-3 py-2 text-left font-medium">Residencia 3/5</th>
                <th className="px-3 py-2 text-right font-medium">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {partnerDirectory.map((item) => (
                <tr key={item.name} className="hover:bg-elevated/40">
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <TeamLogo teamName={item.name} className="h-6 w-6" />
                      <span className="font-semibold text-ink">{item.name}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-ink-secondary">
                    {TERRITORY_LABELS[item.territory]}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-ink">
                    {item.clubOvr}
                  </td>
                  <td
                    className={`px-3 py-2.5 font-mono text-[11px] ${
                      item.residency.ok ? "text-win" : "text-loss"
                    }`}
                  >
                    {item.residency.note}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      disabled={
                        career.rosterLocked ||
                        (isOffseasonFA ? tryoutsLeft <= 0 : career.tryoutCooldownSteps > 0) ||
                        !item.residency.ok
                      }
                      onClick={() => requestPartnerTryout(item.name)}
                      className="rounded-md border border-line-strong bg-canvas px-3 py-1.5 font-mono text-[11px] font-semibold text-ink hover:border-vct hover:bg-elevated disabled:opacity-35 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Solicitar Tryout
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function LegendNewsTab() {
  const career = useLegendStore((s) => s.career);
  const [catFilter, setCatFilter] = useState<"ALL" | LegendNewsCategory>("ALL");

  const normalizedNews = useMemo(() => {
    if (!career) return [];
    return (career.news || []).map((n) =>
      normalizeLegendNewsItem(n, career.club.name, career.season)
    );
  }, [career]);

  if (!career) return null;

  const list = normalizedNews.filter((n) => catFilter === "ALL" || n.cat === catFilter);
  const recordCount = normalizedNews.filter((n) => n.cat === "RECORD").length;

  const filterButtons: Array<{ id: "ALL" | LegendNewsCategory; label: string }> = [
    { id: "ALL", label: `TODOS (${normalizedNews.length})` },
    { id: "RECORD", label: recordCount > 0 ? `RÉCORDS (${recordCount})` : "RÉCORDS" },
    { id: "RUMOR", label: "RUMORES" },
    { id: "UPSET", label: "UPSETS" },
    { id: "DRAMA", label: "DRAMA" },
    { id: "OFICIAL", label: "OFICIAL" }
  ];

  return (
    <div className="space-y-4">
      {/* Broadcast Filter Bar + Active Map Pool (Manager Parity) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterButtons.map((btn) => {
            const active = catFilter === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setCatFilter(btn.id)}
                className={`rounded-md border px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? "border-ink bg-ink text-canvas"
                    : "border-line-strong bg-canvas text-ink-secondary hover:border-vct/50 hover:text-ink"
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>

        <div className="font-mono text-[11px] text-ink-muted">
          MAP POOL ACTIVO (T{career.season}):{" "}
          <strong className="text-ink">{career.activeMapPool.join(" · ")}</strong>
        </div>
      </div>

      {/* Featured Visual News Carousel synced with active category filter */}
      <NewsCarousel
        variant="featured"
        sectionTitle="Titulares Destacados VCT"
        items={list.map(
          (n): CarouselNewsItem => ({
            id: n.id,
            cat: n.cat,
            headline: n.headline,
            body: n.body,
            quote: n.quote,
            source: n.source,
            dateLabel: `T${n.season} · ${n.phaseLabel}`,
            teams: n.teams || [],
            hot: n.hot,
            recordComparison: n.recordComparison
          })
        )}
        emptyTitle="Sin noticias en esta categoría"
        emptyBody={`Avanza tu siguiente partido o semana competitiva para recibir cobertura del circuito VCT ${career.season}.`}
      />

      {/* 4-Column Editorial News Grid */}
      <div className="news-grid">
        {list.length ? (
          list.map((n) => (
            <article
              key={n.id}
              className={`news-card ${n.cat === "RECORD" ? "is-record" : n.hot ? "is-hot" : ""}`}
            >
              <div className="news-head">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`news-tag cat-${n.cat.toLowerCase()}`}>
                    {n.cat === "RECORD" ? "RÉCORD" : n.cat}
                  </span>
                  <span className="news-source font-mono uppercase tracking-wider truncate">
                    {n.source}
                  </span>
                </div>
                <span className="font-mono text-[10.5px] text-ink-muted whitespace-nowrap shrink-0">
                  T{n.season} · {n.phaseLabel}
                </span>
              </div>

              <h3>{n.headline}</h3>
              {n.recordComparison && (
                <div className="news-record-compare">
                  <span>
                    Antes: <b>{n.recordComparison.before}</b>
                  </span>
                  <span>
                    Nueva marca: <b className="val-new">{n.recordComparison.after}</b>
                  </span>
                  {n.recordComparison.dethroned && (
                    <span>
                      Destronado: <b>{n.recordComparison.dethroned}</b>
                    </span>
                  )}
                </div>
              )}
              <p>{n.body}</p>

              {n.quote && <blockquote className="news-quote">{n.quote}</blockquote>}

              {n.teams && n.teams.length > 0 && (
                <div className="news-teams mt-auto pt-1">
                  {n.teams.map((teamName) => (
                    <span key={`${n.id}-${teamName}`} className="news-team-pill">
                      <TeamLogo teamName={teamName} className="news-team-logo" />
                      <span>{teamName}</span>
                    </span>
                  ))}
                </div>
              )}
            </article>
          ))
        ) : (
          <div className="col-span-full rounded-lg border border-line bg-surface px-6 py-10 text-center font-mono text-xs text-ink-muted">
            No hay noticias en esta categoría todavía. Avanza tu siguiente partido o semana competitiva para recibir cobertura del circuito VCT {career.season}.
          </div>
        )}
      </div>
    </div>
  );
}

export function LegacyTab() {
  const career = useLegendStore((s) => s.career);
  const openSeasonRecap = useLegendStore((s) => s.openSeasonRecap);
  const [legacySubView, setLegacySubView] = useState<"overview" | "records">("overview");

  if (!career) return null;
  const p = career.player;
  const sub = SUBREGIONS[p.subregionId];
  const avgRating = p.careerMaps > 0 ? (p.careerRatingSum / p.careerMaps).toFixed(2) : "—";
  const avgAcs = p.careerMaps > 0 ? Math.round(p.careerAcsSum / p.careerMaps) : 0;
  const kd = p.careerMaps > 0 ? (p.careerKills / Math.max(1, p.careerDeaths)).toFixed(2) : "—";
  const recaps = career.seasonRecaps || [];
  const brokenWorldCount = career.recordBook
    ? Object.values(career.recordBook.worldRecords).filter((e) => e.current?.isOriginalSeed === false).length
    : 0;
  const isOpenCircuit =
    career.club.tier === "OPEN" ||
    career.phase === "OQ1" ||
    career.phase === "OQ2" ||
    career.phase === "QUAL_PLAYOFFS";
  const openCircuitNotice = isOpenCircuit
    ? "En circuitos Open y Qualifiers tus marcas suman a tus récords personales y de club; los Récords Mundiales VCT se desbloquean en fases oficiales Tier-1 (Kickoff, Stage, Masters y Champions)."
    : undefined;

  return (
    <div className="space-y-6">
      {/* Career Aggregate Strip */}
      <div className="rounded-lg border border-line bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
          <div>
            <h2 className="font-display-vct text-2xl font-bold text-ink">
              Legado de {p.flag} {p.username}
            </h2>
            <p className="font-mono text-xs text-ink-muted">
              {p.countryName} ({sub.label}) · Debut: {p.initialRankLabel} · Club actual: {career.club.name}
            </p>
          </div>
          <span className="font-mono text-xs text-warn font-semibold">
            {career.trophies.length} Trofeos · {p.careerMvps} MVPs
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-6 font-mono tabular-nums text-xs">
          <div className="rounded-md bg-canvas p-3">
            <div className="text-ink-muted">Series W-L</div>
            <div className="text-lg font-bold text-ink mt-0.5">
              {p.careerWins}-{p.careerLosses}
            </div>
          </div>
          <div className="rounded-md bg-canvas p-3">
            <div className="text-ink-muted">Mapas</div>
            <div className="text-lg font-bold text-ink mt-0.5">{p.careerMaps}</div>
          </div>
          <div className="rounded-md bg-canvas p-3">
            <div className="text-ink-muted">Rating 2.0</div>
            <div className="text-lg font-bold text-win mt-0.5">{avgRating}</div>
          </div>
          <div className="rounded-md bg-canvas p-3">
            <div className="text-ink-muted">ACS Medio</div>
            <div className="text-lg font-bold text-ink mt-0.5">{avgAcs || "—"}</div>
          </div>
          <div className="rounded-md bg-canvas p-3">
            <div className="text-ink-muted">K/D</div>
            <div className="text-lg font-bold text-cyan-tac mt-0.5">{kd}</div>
          </div>
          <div className="rounded-md bg-canvas p-3">
            <div className="text-ink-muted">Ganancias</div>
            <div className="text-lg font-bold text-warn mt-0.5">
              {fmtMoney(p.careerEarnings)}
            </div>
          </div>
        </div>
      </div>

      {/* Sub-view switcher: Resumen & Trofeos | Libro de Récords VCT */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLegacySubView("overview")}
            className={`rounded-md border px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
              legacySubView === "overview"
                ? "border-ink bg-ink text-canvas"
                : "border-line-strong bg-canvas text-ink-secondary hover:border-vct/50 hover:text-ink"
            }`}
          >
            RESUMEN &amp; TROFEOS
          </button>
          <button
            type="button"
            onClick={() => setLegacySubView("records")}
            className={`rounded-md border px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
              legacySubView === "records"
                ? "border-ink bg-ink text-canvas"
                : "border-line-strong bg-canvas text-ink-secondary hover:border-vct/50 hover:text-ink"
            }`}
          >
            LIBRO DE RÉCORDS VCT{brokenWorldCount > 0 ? ` (${brokenWorldCount})` : ""}
          </button>
        </div>
        {(career.recordMilestones?.length ?? 0) > 0 && (
          <span className="font-mono text-[11px] text-warn font-semibold">
            {career.recordMilestones!.length} Hito{career.recordMilestones!.length === 1 ? "" : "s"} de Récord Propios
          </span>
        )}
      </div>

      {legacySubView === "records" && career.recordBook ? (
        <div className="space-y-4">
          {(career.recordMilestones?.length ?? 0) > 0 && (
            <div className="rounded-lg border border-warn/40 bg-warn/5 p-4 space-y-2">
              <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-warn">
                Tus Récords Históricos en Carrera
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                {career.recordMilestones!.map((m, idx) => (
                  <div
                    key={`rm-${idx}`}
                    className="rounded-md border border-line bg-surface px-3 py-2 flex items-center gap-2"
                  >
                    <Award className="h-3.5 w-3.5 text-warn shrink-0" />
                    <span className="font-medium text-ink leading-snug">{m}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <RecordBookPanel
            recordBook={career.recordBook}
            season={career.season}
            userClub={career.club.name}
            userRegion={career.club.territory}
            userPlayerName={p.username}
            openCircuitNotice={openCircuitNotice}
          />
        </div>
      ) : (
        <>
      {/* Trophies & Achievements */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-6 rounded-lg border border-line bg-surface p-5">
          <LegendTrophyCabinet trophies={career.trophies} variant="tab" />
        </div>

        <div className="lg:col-span-6 rounded-lg border border-line bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-cyan-tac" />
              <h3 className="font-display-vct text-xl font-bold text-ink">
                Logros ({career.achievements.length}/{LEGEND_ACHIEVEMENTS_CATALOG.length})
              </h3>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {LEGEND_ACHIEVEMENTS_CATALOG.map((ach) => {
              const done = career.achievements.includes(ach.id);
              return (
                <div
                  key={ach.id}
                  className={`rounded-md border px-3 py-2.5 text-xs ${
                    done
                      ? "border-win/40 bg-win/5 text-ink"
                      : "border-line bg-canvas text-ink-muted opacity-70"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{ach.title}</span>
                    {done && <span className="font-mono text-[10px] text-win">OK</span>}
                  </div>
                  <p className="text-[11px] text-ink-secondary mt-0.5">{ach.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Season History + Personal Finance Ledger */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7 rounded-lg border border-line bg-surface overflow-hidden">
          <div className="border-b border-line px-4 py-3 flex items-center justify-between gap-2">
            <h3 className="font-display-vct text-lg font-bold text-ink">
              Historial & Galas por Temporada
            </h3>
            {recaps.length > 0 && (
              <span className="font-mono text-[11px] text-warn font-semibold">
                {recaps.reduce((s, r) => s + r.userWonAwards.length, 0)} Premios Anuales
              </span>
            )}
          </div>
          {career.seasonHistory.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs text-ink-muted">
              Al finalizar tu primera temporada (T{career.season}) aparecerá aquí tu registro anual
              junto a los ganadores y premios individuales del año.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-line bg-canvas/60 font-mono text-[10.5px] text-ink-muted">
                    <th className="px-3 py-2 text-left font-medium">Año</th>
                    <th className="px-3 py-2 text-left font-medium">Club</th>
                    <th className="px-2 py-2 text-right font-medium">OVR</th>
                    <th className="px-2 py-2 text-right font-medium">R2.0</th>
                    <th className="px-2 py-2 text-right font-medium">ACS</th>
                    <th className="px-3 py-2 text-left font-medium">Mejor Fase</th>
                    <th className="px-3 py-2 text-right font-medium">Gala</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line font-mono tabular-nums">
                  {career.seasonHistory.map((s) => {
                    const recap = recaps.find((r) => r.season === s.season);
                    return (
                      <tr key={s.season}>
                        <td className="px-3 py-2 text-ink font-semibold">{s.season}</td>
                        <td className="px-3 py-2 font-sans text-ink">{s.clubName}</td>
                        <td className="px-2 py-2 text-right text-ink">{s.ovrEnd}</td>
                        <td className="px-2 py-2 text-right text-win">{s.avgRating.toFixed(2)}</td>
                        <td className="px-2 py-2 text-right text-ink-secondary">{s.avgAcs}</td>
                        <td className="px-3 py-2 font-sans text-ink-secondary">{s.bestPhase}</td>
                        <td className="px-3 py-2 text-right">
                          {recap ? (
                            <button
                              type="button"
                              onClick={() => openSeasonRecap(s.season)}
                              className="inline-flex items-center gap-1 rounded border border-warn/45 bg-warn/10 px-2 py-1 text-[10.5px] font-semibold text-warn hover:bg-warn/20 transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <Crown className="h-3 w-3" />
                              <span>Ver Gala</span>
                            </button>
                          ) : (
                            <span className="text-ink-muted">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-lg border border-line bg-surface overflow-hidden">
          <div className="border-b border-line px-4 py-3 flex items-center justify-between">
            <h3 className="font-display-vct text-lg font-bold text-ink">
              Movimientos de Patrimonio
            </h3>
            <span className="font-mono text-xs text-win font-semibold tabular-nums">
              {fmtMoney(p.balance)}
            </span>
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-line text-xs">
            {career.financeLog.slice(0, 18).map((entry) => (
              <div key={entry.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <div className="truncate text-ink">{entry.concept}</div>
                  <div className="font-mono text-[10.5px] text-ink-muted">
                    T{entry.season} · {entry.phaseLabel}
                  </div>
                </div>
                <span
                  className={`font-mono font-semibold tabular-nums whitespace-nowrap ${
                    entry.amount >= 0 ? "text-win" : "text-loss"
                  }`}
                >
                  {entry.amount > 0 ? `+${fmtMoney(entry.amount)}` : fmtMoney(entry.amount)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
}

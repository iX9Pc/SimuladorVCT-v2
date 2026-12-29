import {
  Building2,
  Cpu,
  GraduationCap,
  Share2,
  ShieldCheck,
  ShieldAlert,
  Trophy,
  X
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ConfettiCanvas } from "../../components/ConfettiCanvas.tsx";
import { RoleIcon } from "../../components/RoleIcon.tsx";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import {
  ChampionsCupSvg,
  MastersCupSvg,
  RegionalCupSvg,
  TrophyGraphic
} from "../../components/TrophyGraphic.tsx";
import { resolveTrophyGraphicTier } from "../../components/mediaAssets.ts";
import { useDbStore } from "../../stores/useDbStore.ts";
import { useManagerStore } from "../../stores/useManagerStore.ts";
import { getSafeTeamGlowColor } from "../broadcast/broadcastMeta.ts";
import {
  FACILITY_DEFS,
  calcClubSalaryCap,
  calcFacilityWeeklyUpkeep,
  calcWeeklyLuxuryTax,
  evaluateSponsorCompliance,
  formatCleanTrophyTitle,
  getClubFacilities,
  getFacilityUpgradeCost,
  normalizeActiveSponsor
} from "./economyRules.ts";
import type { FacilityKey } from "./economyRules.ts";
import { fmtMoney, getClubAcademyInfo } from "./managerHelpers.ts";
import { ShareCareerCardModal } from "./ManagerModals.tsx";
import { formatManagerDisplay } from "./managerProfile.ts";
import type { FinanceLogEntry, ManagerCareerState, TrophyEntry } from "./types.ts";

type FinanceFilterId = "all" | "prizes" | "sponsors" | "expenses";
type TransferScopeId = "mine" | "global";

function classifyFinanceEntry(f: FinanceLogEntry): Exclude<FinanceFilterId, "all"> {
  const low = f.concept.toLowerCase();
  if (f.amount < 0) return "expenses";
  if (low.includes("sponsor") || low.includes("semanal (sponsors")) return "sponsors";
  return "prizes";
}

function getTrophyTier(t: TrophyEntry): "regional" | "masters" | "champions" {
  if (t.tier) return t.tier;
  const up = t.title.toUpperCase();
  if (up.includes("CHAMPIONS")) return "champions";
  if (up.includes("MASTERS")) return "masters";
  return "regional";
}

function getTrophyAccent(tier: "regional" | "masters" | "champions"): {
  primary: string;
  secondary: string;
  label: string;
} {
  if (tier === "champions") {
    return { primary: "#F5B731", secondary: "#FDE047", label: "VALORANT CHAMPIONS" };
  }
  if (tier === "masters") {
    return { primary: "#7C5CFF", secondary: "#38BDF8", label: "VCT MASTERS" };
  }
  return { primary: "#F59E0B", secondary: "#FB923C", label: "CAMPEÓN REGIONAL" };
}

/**
 * Enrich legacy trophies (saved before opponent/score/MVP capture) using current season schedule if matching.
 */
function enrichTrophyForDisplay(M: ManagerCareerState, raw: TrophyEntry): TrophyEntry {
  const tier = getTrophyTier(raw);
  const cleanTitle = formatCleanTrophyTitle(raw.season, raw.title);
  if (raw.opponent && raw.score) {
    return { ...raw, tier, title: cleanTitle };
  }

  let opponent = raw.opponent;
  let score = raw.score;
  let mapsLine = raw.mapsLine;
  let prizeMoney = raw.prizeMoney;
  let vctPoints = raw.vctPoints;

  if (raw.season === M.season) {
    const candidates = [
      tier === "regional" && cleanTitle.includes("STAGE 1") ? M.schedule.stage1.playoffs[2] : null,
      tier === "regional" && cleanTitle.includes("STAGE 2") ? M.schedule.stage2.playoffs[2] : null,
      tier === "masters" && cleanTitle.includes("1") ? M.schedule.stage1.masters[6] : null,
      tier === "masters" && cleanTitle.includes("2") ? M.schedule.stage2.masters[6] : null,
      tier === "champions" ? M.schedule.champions[M.schedule.champions.length - 1] : null
    ];
    const match = candidates.find(
      (m) => m && m.played && m.winner === raw.club && m.teamA && m.teamB
    );
    if (match && match.teamA && match.teamB) {
      const clubIsA = match.teamA === raw.club;
      opponent = clubIsA ? match.teamB : match.teamA;
      score = clubIsA ? `${match.scoreA}-${match.scoreB}` : `${match.scoreB}-${match.scoreA}`;
      mapsLine = match.mapsLine || undefined;
    }
  }

  if (prizeMoney === undefined) {
    prizeMoney = tier === "champions" ? 1000000 : tier === "masters" ? 350000 : 100000;
  }
  if (vctPoints === undefined) {
    vctPoints = tier === "masters" ? 7 : tier === "regional" ? 5 : undefined;
  }

  // Fallback MVP for legacy trophies saved before per-final MVP capture
  let mvpName = raw.mvpName;
  let mvpRating = raw.mvpRating;
  let mvpRole = raw.mvpRole;
  if (!mvpName && M.clubs[raw.club]) {
    const bestP = M.clubs[raw.club].players
      .slice()
      .sort(
        (a, b) =>
          (b.seasonMaps > 0 ? b.seasonRatingSum / b.seasonMaps : 0) -
          (a.seasonMaps > 0 ? a.seasonRatingSum / a.seasonMaps : 0)
      )[0];
    if (bestP) {
      mvpName = bestP.n;
      mvpRole = bestP.r;
      mvpRating =
        bestP.seasonMaps > 0 ? (bestP.seasonRatingSum / bestP.seasonMaps).toFixed(2) : undefined;
    }
  }

  return {
    ...raw,
    tier,
    title: cleanTitle,
    opponent,
    score,
    mapsLine,
    mvpName,
    mvpRole,
    mvpRating,
    prizeMoney,
    vctPoints
  };
}

function TrophyVictoryReplayModal({
  trophy,
  onClose
}: {
  trophy: TrophyEntry;
  onClose: () => void;
}) {
  const teamMeta = useDbStore((s) => s.teamMeta);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const tier = getTrophyTier(trophy);
  const trophyGraphicTier = resolveTrophyGraphicTier({
    tier: trophy.tier,
    title: trophy.title
  });
  const accent = getTrophyAccent(tier);
  const winnerGlow = getSafeTeamGlowColor(teamMeta, trophy.club);
  const winnerCode = teamMeta[trophy.club]?.code || trophy.club.slice(0, 3).toUpperCase();
  const oppCode = trophy.opponent
    ? teamMeta[trophy.opponent]?.code || trophy.opponent.slice(0, 3).toUpperCase()
    : null;
  const [sWin, sLose] = (trophy.score || "3-0").split("-");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Trofeo ${trophy.title}`}
      className="vct-victory-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/78 backdrop-blur-md"
      onClick={onClose}
    >
      <ConfettiCanvas
        active={true}
        accentColor={winnerGlow}
        secondaryColor={accent.primary}
        className="fixed inset-0 z-60"
      />
      <div
        className="vct-victory-card relative w-full max-w-[580px] overflow-hidden rounded-2xl bg-surface text-ink shadow-2xl"
        style={{
          border: `1.5px solid color-mix(in srgb, ${accent.primary} 60%, var(--line-strong))`,
          boxShadow: `0 28px 80px -16px rgba(0,0,0,0.75), 0 0 42px -12px color-mix(in srgb, ${accent.primary} 38%, transparent)`
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="h-1 w-full"
          style={{ background: `linear-gradient(90deg, ${accent.primary}, ${accent.secondary})` }}
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-16 -translate-x-1/2 h-52 w-52 rounded-full blur-3xl opacity-25"
          style={{ background: `radial-gradient(circle, ${winnerGlow} 0%, transparent 72%)` }}
        />

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar ceremonia"
          className="absolute right-3.5 top-4 z-10 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-canvas/70 text-ink-muted hover:text-ink hover:border-line-strong transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="relative px-6 pt-6 pb-6 sm:px-8 flex flex-col items-center text-center">
          <div className="flex flex-wrap items-center justify-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.14em]">
            <Trophy className="h-3.5 w-3.5 shrink-0" style={{ color: accent.primary }} />
            <span style={{ color: accent.primary }}>{trophy.season} · {trophy.title}</span>
            <span className="text-ink-muted" aria-hidden="true">·</span>
            <span className="text-ink-secondary">GRAN FINAL · BO{trophy.format || 5}</span>
          </div>

          <div className="relative mt-5 mb-3 flex items-center justify-center gap-4">
            <div
              className="flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-2xl bg-canvas/85 p-3.5"
              style={{
                border: `1.5px solid color-mix(in srgb, ${winnerGlow} 45%, var(--line-strong))`,
                boxShadow: `0 0 36px -6px color-mix(in srgb, ${winnerGlow} 55%, transparent)`
              }}
            >
              <TeamLogo teamName={trophy.club} className="h-full w-full" />
            </div>
            <TrophyGraphic
              tier={trophyGraphicTier}
              size="hero"
              showPedestal
              alt={trophy.title}
            />
          </div>

          <div
            className="font-mono text-[10.5px] font-bold uppercase tracking-[0.2em]"
            style={{ color: "#F5B731" }}
          >
            {accent.label} · PALMARÉS OFICIAL
          </div>

          {oppCode ? (
            <div className="mt-1.5 flex items-baseline justify-center gap-3.5 font-display-vct uppercase leading-none tabular-nums">
              <span className="text-2xl sm:text-3xl font-bold" style={{ color: winnerGlow }}>
                {winnerCode}
              </span>
              <span className="text-4xl sm:text-5xl font-bold text-ink tracking-tight">
                {sWin}
                <span className="mx-2 text-ink-muted text-3xl">-</span>
                <span className="text-ink-secondary">{sLose}</span>
              </span>
              <span className="text-2xl sm:text-3xl font-bold text-ink-secondary">
                {oppCode}
              </span>
            </div>
          ) : (
            <div
              className="mt-1.5 font-display-vct text-4xl font-bold uppercase tracking-wide"
              style={{ color: winnerGlow }}
            >
              {trophy.club}
            </div>
          )}

          {trophy.mapsLine && (
            <div className="mt-2 font-mono text-[11px] text-ink-muted tabular-nums">
              {trophy.mapsLine}
            </div>
          )}

          <div className="mt-4 w-full border-t border-b border-line py-3.5 space-y-1">
            <p className="m-0 font-display-vct text-xl font-bold tracking-wide text-ink">
              ¡{trophy.club} CAMPEÓN DE {trophy.title}!
            </p>
            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 font-mono text-[11.5px] font-semibold tabular-nums">
              {trophy.prizeMoney !== undefined && (
                <span className="text-win">+{fmtMoney(trophy.prizeMoney)} Premio Título</span>
              )}
              {trophy.vctPoints && (
                <>
                  <span className="text-ink-muted" aria-hidden="true">·</span>
                  <span className="text-warn">+{trophy.vctPoints} Puntos VCT</span>
                </>
              )}
              {trophy.opponent && (
                <>
                  <span className="text-ink-muted" aria-hidden="true">·</span>
                  <span className="text-ink-secondary">Final ante {trophy.opponent}</span>
                </>
              )}
            </div>
          </div>

          {trophy.mvpName && (
            <div className="mt-4 w-full rounded-xl border border-line bg-canvas/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-left">
              <div className="flex items-center gap-3 min-w-0">
                <TeamLogo teamName={trophy.club} className="h-8 w-8 shrink-0" />
                <div className="min-w-0">
                  <div className="font-mono text-[9.5px] font-bold uppercase tracking-[0.14em] text-warn">
                    MVP DE LA FINAL
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="font-display-vct text-lg font-bold text-ink leading-none">
                      {trophy.mvpName}
                    </span>
                    <span className="font-mono text-[10.5px] text-ink-muted">({winnerCode})</span>
                  </div>
                  {(trophy.mvpAgent || trophy.mvpRole) && (
                    <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10.5px] text-ink-secondary">
                      {trophy.mvpRole && <RoleIcon roleStr={trophy.mvpRole} className="h-3 w-3 shrink-0" />}
                      <span>{trophy.mvpAgent || trophy.mvpRole}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0 font-mono tabular-nums">
                {trophy.mvpKda && (
                  <div className="text-right">
                    <div className="text-[9.5px] uppercase tracking-wider text-ink-muted">K/D/A</div>
                    <div className="text-[13px] font-bold text-ink">{trophy.mvpKda}</div>
                  </div>
                )}
                {trophy.mvpAcs && (
                  <div className="text-right">
                    <div className="text-[9.5px] uppercase tracking-wider text-ink-muted">ACS</div>
                    <div className="text-[13px] font-semibold text-ink-secondary">{trophy.mvpAcs}</div>
                  </div>
                )}
                {trophy.mvpRating && (
                  <div className="text-right pl-3 border-l border-line">
                    <div className="text-[9.5px] uppercase tracking-wider text-ink-muted">R2.0</div>
                    <div className="text-base font-bold text-warn leading-tight">
                      {trophy.mvpRating}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="mt-5 w-full flex justify-center">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-line-strong bg-elevated px-6 py-2 font-mono text-xs font-semibold text-ink hover:bg-canvas transition-colors cursor-pointer"
            >
              Volver a la Vitrina
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Compact progress bar for Weekly Salary Cap (green -> amber -> red)
 */
export function SalaryCapProgressBar({
  payroll,
  salaryCap,
  luxuryTax
}: {
  payroll: number;
  salaryCap: number;
  luxuryTax: number;
}) {
  const ratio = salaryCap > 0 ? payroll / salaryCap : 0;
  const pct = Math.min(100, Math.round(ratio * 100));
  const barColor =
    luxuryTax > 0 || ratio >= 0.95
      ? "var(--status-loss)"
      : ratio >= 0.75
        ? "var(--status-warn)"
        : "var(--status-win)";

  return (
    <div className="flex items-center gap-3 min-w-[240px]">
      <div className="flex-1 min-w-[140px]">
        <div className="flex items-center justify-between gap-2 font-mono text-[10.5px] tabular-nums mb-1">
          <span className="text-ink-muted uppercase tracking-wider">Tope Salarial</span>
          <span className="font-bold" style={{ color: barColor }}>
            {fmtMoney(payroll)} / {fmtMoney(salaryCap)}
            <span className="text-ink-muted font-normal ml-1">({Math.round(ratio * 100)}%)</span>
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-elevated border border-line overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${pct}%`, backgroundColor: barColor }}
          />
        </div>
      </div>
      {luxuryTax > 0 && (
        <span className="font-mono text-[10px] font-bold text-loss whitespace-nowrap shrink-0">
          Lujo -{fmtMoney(luxuryTax)}/s
        </span>
      )}
    </div>
  );
}

function BudgetSparklineChart({
  points,
  currentBudget
}: {
  points: Array<{ s: number; w: number; val: number }>;
  currentBudget: number;
}) {
  const safePts = useMemo(() => {
    if (points.length >= 2) return points;
    const base = points[0]?.val ?? currentBudget;
    return [
      { s: points[0]?.s ?? 2027, w: 1, val: base },
      { s: points[0]?.s ?? 2027, w: 2, val: currentBudget }
    ];
  }, [points, currentBudget]);

  const W = 340;
  const H = 84;
  const padX = 10;
  const padY = 10;
  const vals = safePts.map((p) => p.val);
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
  const span = Math.max(25000, maxV - minV);

  const coords = safePts.map((p, i) => {
    const x = padX + (i / Math.max(1, safePts.length - 1)) * (W - padX * 2);
    const y = H - padY - ((p.val - minV) / span) * (H - padY * 2);
    return { x, y, p };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${H - padY} L${coords[0].x.toFixed(1)},${H - padY} Z`;

  const delta = safePts[safePts.length - 1].val - safePts[0].val;
  const strokeCol = delta >= 0 ? "var(--status-win)" : "var(--status-loss)";
  const last = coords[coords.length - 1];

  return (
    <div className="flex flex-col justify-between rounded-lg border border-line bg-canvas/70 px-3 py-2.5 min-w-0">
      <div className="flex items-center justify-between gap-2 font-mono text-[10px] mb-1">
        <span className="uppercase tracking-wider text-ink-muted">Evolución de Caja</span>
        <span className={delta >= 0 ? "text-win font-semibold" : "text-loss font-semibold"}>
          {delta >= 0 ? "+" : ""}
          {fmtMoney(delta)}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[76px] block overflow-visible">
        <defs>
          <linearGradient id="vctBudgetGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeCol} stopOpacity="0.28" />
            <stop offset="100%" stopColor={strokeCol} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <line
          x1={padX}
          y1={H - padY}
          x2={W - padX}
          y2={H - padY}
          stroke="var(--border-subtle)"
          strokeDasharray="3 3"
        />
        <line
          x1={padX}
          y1={padY}
          x2={W - padX}
          y2={padY}
          stroke="var(--border-subtle)"
          strokeDasharray="3 3"
        />
        <path d={areaPath} fill="url(#vctBudgetGrad)" />
        <path
          d={linePath}
          fill="none"
          stroke={strokeCol}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={last.x} cy={last.y} r="3.6" fill={strokeCol} />
      </svg>
      <div className="flex items-center justify-between font-mono text-[9.5px] text-ink-muted tabular-nums mt-0.5">
        <span>
          T{safePts[0].s}-S{safePts[0].w} · {fmtMoney(safePts[0].val)}
        </span>
        <span>Máx {fmtMoney(maxV)}</span>
      </div>
    </div>
  );
}

export function FinanceAndLegacyOverview() {
  const M = useManagerStore((s) => s.career);
  const upgradeFacility = useManagerStore((s) => s.upgradeFacility);
  const academies = useDbStore((s) => s.academies);
  const teamMeta = useDbStore((s) => s.teamMeta);

  const [finFilter, setFinFilter] = useState<FinanceFilterId>("all");
  const [transferScope, setTransferScope] = useState<TransferScopeId>("mine");
  const [selectedTrophy, setSelectedTrophy] = useState<TrophyEntry | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  if (!M) return null;
  const club = M.clubs[M.userTeam];
  const payroll = club.players.reduce((s, p) => s + (p.salary || 2500), 0);
  const salaryCap = calcClubSalaryCap(club, M.settings.difficulty);
  const luxuryTax = calcWeeklyLuxuryTax(payroll, salaryCap);
  const facilityUpkeep = calcFacilityWeeklyUpkeep(club);
  const netWeekly = club.sponsorWeekly - payroll - luxuryTax - facilityUpkeep;

  // Season income vs expenses
  const seasonFin = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const f of M.financeLog) {
      if (f.s !== M.season) continue;
      if (f.amount >= 0) income += f.amount;
      else expense += Math.abs(f.amount);
    }
    return { income, expense, net: income - expense };
  }, [M.financeLog, M.season]);

  const filteredFinanceLog = useMemo(() => {
    if (finFilter === "all") return M.financeLog;
    return M.financeLog.filter((f) => classifyFinanceEntry(f) === finFilter);
  }, [M.financeLog, finFilter]);

  const filteredTransfers = useMemo(() => {
    if (transferScope === "global") return M.transferLog;
    return M.transferLog.filter(
      (tr) => tr.to === M.userTeam || tr.from === M.userTeam
    );
  }, [M.transferLog, transferScope, M.userTeam]);

  const enrichedTrophies = useMemo(
    () => M.trophies.map((t) => enrichTrophyForDisplay(M, t)).reverse(),
    [M]
  );

  const facilities = getClubFacilities(club);
  const acadInfo = getClubAcademyInfo(M.userTeam, academies, teamMeta, M.clubs);
  const activeSponsors = (club.activeSponsors || []).map((sp) => {
    const norm = normalizeActiveSponsor(sp);
    const comp = evaluateSponsorCompliance(M, norm);
    return { ...norm, comp };
  });

  const seasonTotalVol = Math.max(1, seasonFin.income + seasonFin.expense);
  const incomePct = Math.round((seasonFin.income / seasonTotalVol) * 100);

  const facilityIcons: Record<FacilityKey, typeof Building2> = {
    gamingHouse: Building2,
    academyLab: GraduationCap,
    analyticsDept: Cpu
  };

  return (
    <div className="space-y-4">
      {/* 1. RESUMEN EJECUTIVO DE FINANZAS + MINI-GRÁFICA */}
      <section className="rounded-xl border border-line bg-surface p-4 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-4 items-stretch">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Caja actual */}
            <div className="rounded-lg border border-line bg-canvas/70 p-3 flex flex-col justify-between">
              <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                Caja Disponible
              </span>
              <div
                className={`font-display-vct text-2xl sm:text-3xl font-bold tabular-nums leading-tight mt-1 ${
                  club.budget >= 0 ? "text-ink" : "text-loss"
                }`}
              >
                {fmtMoney(club.budget)}
              </div>
              <div className="font-mono text-[10.5px] text-ink-secondary mt-1.5">
                Inicio T{M.season}: {fmtMoney(M.startBudget)}
              </div>
            </div>

            {/* Flujo neto semanal */}
            <div className="rounded-lg border border-line bg-canvas/70 p-3 flex flex-col justify-between">
              <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                Flujo Neto Semanal
              </span>
              <div
                className={`font-display-vct text-2xl sm:text-3xl font-bold tabular-nums leading-tight mt-1 ${
                  netWeekly >= 0 ? "text-win" : "text-loss"
                }`}
              >
                {netWeekly >= 0 ? "+" : ""}
                {fmtMoney(netWeekly)}
                <span className="text-xs font-mono font-normal text-ink-muted">/sem</span>
              </div>
              <div className="font-mono text-[10px] text-ink-secondary mt-1.5 leading-snug">
                Sponsors {fmtMoney(club.sponsorWeekly)} · Nómina {fmtMoney(payroll)}
                {facilityUpkeep > 0 ? ` · Mant. ${fmtMoney(facilityUpkeep)}` : ""}
                {luxuryTax > 0 ? ` · Lujo ${fmtMoney(luxuryTax)}` : ""}
              </div>
            </div>

            {/* Ingresos vs Gastos Temporada */}
            <div className="rounded-lg border border-line bg-canvas/70 p-3 flex flex-col justify-between">
              <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                Temporada {M.season} (Ing vs. Gas)
              </span>
              <div className="mt-1 space-y-1 font-mono text-[11.5px] tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted">Ingresos</span>
                  <b className="text-win">+{fmtMoney(seasonFin.income)}</b>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted">Gastos</span>
                  <b className="text-loss">-{fmtMoney(seasonFin.expense)}</b>
                </div>
              </div>
              <div className="mt-2">
                <div className="flex h-1.5 w-full rounded-full overflow-hidden bg-elevated">
                  <div
                    className="h-full bg-win"
                    style={{ width: `${incomePct}%` }}
                  />
                  <div
                    className="h-full bg-loss"
                    style={{ width: `${100 - incomePct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Mini-gráfica de evolución del presupuesto */}
          <BudgetSparklineChart
            points={M.budgetHistory || [{ s: M.season, w: M.week, val: club.budget }]}
            currentBudget={club.budget}
          />
        </div>

        {/* Sponsors con Vigencia y Requisitos Vivos */}
        <div className="pt-3 border-t border-line">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.1em] text-ink-muted">
              Patrocinadores Activos ({activeSponsors.length})
            </span>
            <span className="font-mono text-[10.5px] text-ink-secondary">
              Ingreso comercial total: <b className="text-win">{fmtMoney(club.sponsorWeekly)}/sem</b>
            </span>
          </div>

          {activeSponsors.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {activeSponsors.map((sp, idx) => {
                const pctLeft = Math.round(
                  (sp.weeksRemaining / Math.max(1, sp.totalWeeks)) * 100
                );
                return (
                  <div
                    key={`${sp.name}-${idx}`}
                    className="rounded-lg border border-line bg-canvas/70 px-3 py-2.5 flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <b className="text-[13px] text-ink truncate">{sp.name}</b>
                      <span className="font-mono text-[11.5px] font-bold text-win shrink-0 tabular-nums">
                        +{fmtMoney(sp.weekly)}/sem
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between font-mono text-[10px] text-ink-muted tabular-nums">
                        <span>Vigencia restante</span>
                        <span className="text-ink-secondary font-semibold">
                          {sp.weeksRemaining} / {sp.totalWeeks} sem
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-elevated overflow-hidden">
                        <div
                          className="h-full rounded-full bg-cyan-tac"
                          style={{ width: `${pctLeft}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-line/60 font-mono text-[10.5px]">
                      <span className="text-ink-secondary truncate">{sp.reqLabel}</span>
                      <span
                        className={`inline-flex items-center gap-1 font-semibold shrink-0 ${
                          sp.comp.ok ? "text-win" : "text-warn"
                        }`}
                      >
                        {sp.comp.ok ? (
                          <ShieldCheck className="h-3 w-3" />
                        ) : (
                          <ShieldAlert className="h-3 w-3" />
                        )}
                        <span>
                          {sp.comp.ok
                            ? sp.comp.currentText
                            : `Riesgo (${sp.breachWeeks}/3)`}
                        </span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="font-mono text-[11px] text-ink-muted">
              Patrocinio base de franquicia VCT ({fmtMoney(club.sponsorWeekly)}/sem). Gana títulos Regionales, Masters o Champions para firmar contratos comerciales extra con objetivos y bonos de fidelidad.
            </div>
          )}
        </div>
      </section>

      {/* 2. INFRAESTRUCTURA DEL CLUB (INVERSIONES DE CAPITAL) */}
      <section className="rounded-xl border border-line bg-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <b className="font-mono text-xs uppercase tracking-[0.08em] text-ink">
              Infraestructura del Club
            </b>
            <p className="m-0 text-[11.5px] text-ink-secondary mt-0.5">
              Invierte el superávit de caja en instalaciones permanentes para fatiga, cantera y preparación táctica.
            </p>
          </div>
          <span className="font-mono text-[11px] text-ink-muted tabular-nums">
            Mantenimiento actual:{" "}
            <b className="text-ink">{fmtMoney(facilityUpkeep)}/sem</b>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {FACILITY_DEFS.map((def) => {
            const Icon = facilityIcons[def.key];
            const lvl = facilities[def.key];
            const nextCost = getFacilityUpgradeCost(def.key, lvl);
            const isMax = nextCost === null;
            const canAfford = nextCost !== null && club.budget >= nextCost;

            const dynamicStatus =
              def.key === "academyLab"
                ? `Calidad actual: ${acadInfo.quality.toFixed(1)}/10 (${acadInfo.tierLabel})`
                : def.effectSummary(lvl);

            return (
              <div
                key={def.key}
                className="rounded-lg border border-line bg-canvas/70 p-3.5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon className="h-4 w-4 text-cyan-tac shrink-0" />
                      <b className="text-[13px] text-ink leading-tight">{def.name}</b>
                    </div>
                    <span className="font-mono text-[11px] font-bold text-warn shrink-0 tabular-nums">
                      Nv. {lvl}/{def.maxLevel}
                    </span>
                  </div>

                  {/* Level pip bar */}
                  <div className="grid grid-cols-5 gap-1">
                    {[1, 2, 3, 4, 5].map((step) => (
                      <div
                        key={step}
                        className={`h-1.5 rounded-full ${
                          step <= lvl ? "bg-cyan-tac" : "bg-elevated"
                        }`}
                      />
                    ))}
                  </div>

                  <div className="font-mono text-[11px] text-ink-secondary leading-snug">
                    {dynamicStatus}
                  </div>
                  {!isMax && (
                    <div className="font-mono text-[10.5px] text-ink-muted leading-snug">
                      Siguiente (Nv.{lvl + 1}): {def.nextBenefit(lvl + 1)} · +
                      {fmtMoney(def.weeklyUpkeepPerExtraLevel)}/sem mant.
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-line/60 flex items-center justify-between gap-2">
                  {isMax ? (
                    <span className="font-mono text-[11px] font-bold text-win">
                      NIVEL MÁXIMO ALCANZADO
                    </span>
                  ) : (
                    <>
                      <span className="font-mono text-[11.5px] font-bold text-ink tabular-nums">
                        {fmtMoney(nextCost)}
                      </span>
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => upgradeFacility(def.key)}
                        className="rounded-md bg-vct px-3 py-1.5 font-mono text-[11px] font-semibold text-white hover:bg-vct-hover transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        Mejorar a Nv.{lvl + 1}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. VITRINA DE TROFEOS INTERACTIVA (SEPARADA DEL MERCADO GLOBAL) */}
      <section className="rounded-xl border border-line bg-surface p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <ChampionsCupSvg className="h-4 w-4 shrink-0" />
            <b className="font-mono text-xs uppercase tracking-[0.08em] text-ink">
              Palmarés de {formatManagerDisplay(M.managerProfile)} · Vitrina ({enrichedTrophies.length})
            </b>
            <span className="hidden sm:inline text-ink-muted" aria-hidden="true">·</span>
            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-ink-secondary tabular-nums">
              <span className="inline-flex items-center gap-1" title="VALORANT Champions">
                <ChampionsCupSvg className="h-3.5 w-3.5 shrink-0" />
                <b className="text-ink">
                  {enrichedTrophies.filter((t) => getTrophyTier(t) === "champions").length}
                </b>
                <span className="text-ink-muted">Champions</span>
              </span>
              <span className="inline-flex items-center gap-1" title="VCT Masters">
                <MastersCupSvg className="h-3.5 w-3.5 shrink-0" />
                <b className="text-ink">
                  {enrichedTrophies.filter((t) => getTrophyTier(t) === "masters").length}
                </b>
                <span className="text-ink-muted">Masters</span>
              </span>
              <span className="inline-flex items-center gap-1" title="Títulos Regionales y Kickoff">
                <RegionalCupSvg className="h-3.5 w-3.5 shrink-0" />
                <b className="text-ink">
                  {enrichedTrophies.filter((t) => getTrophyTier(t) === "regional").length}
                </b>
                <span className="text-ink-muted">Regionales</span>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-[11px] text-ink-muted tabular-nums">
              RÉCORD MANAGER: <b className="text-ink">{M.career.wins}W-{M.career.losses}L</b> · MEJOR RACHA:{" "}
              <b className="text-warn">{M.bestStreak || 0}W</b>
            </span>
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-cyan-tac/50 bg-cyan-tac/10 px-2.5 py-1 font-mono text-[10.5px] font-bold text-cyan-tac hover:bg-cyan-tac/20 transition-colors cursor-pointer"
            >
              <Share2 className="h-3 w-3" />
              <span>Compartir Carrera</span>
            </button>
          </div>
        </div>

        {enrichedTrophies.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {enrichedTrophies.map((t, i) => {
              const tier = getTrophyTier(t);
              const graphicTier = resolveTrophyGraphicTier({ tier: t.tier, title: t.title });
              const accent = getTrophyAccent(tier);
              const oppCode = t.opponent
                ? teamMeta[t.opponent]?.code || t.opponent.slice(0, 3).toUpperCase()
                : null;
              return (
                <button
                  key={`${t.season}-${t.title}-${i}`}
                  type="button"
                  onClick={() => setSelectedTrophy(t)}
                  className="group relative text-left overflow-hidden rounded-xl border border-line bg-canvas/75 hover:border-line-strong transition-colors cursor-pointer flex flex-col justify-between"
                  style={{
                    borderColor: `color-mix(in srgb, ${accent.primary} 38%, var(--line))`
                  }}
                >
                  <div
                    className="h-[3px] w-full"
                    style={{
                      background: `linear-gradient(90deg, ${accent.primary}, ${accent.secondary})`
                    }}
                  />
                  <div className="p-3.5 space-y-2.5 w-full">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <TrophyGraphic
                          tier={graphicTier}
                          size="md"
                          showPedestal
                          alt={t.title}
                        />
                        <div className="min-w-0">
                          <div
                            className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em]"
                            style={{ color: accent.primary }}
                          >
                            <TeamLogo teamName={t.club} className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">
                              {t.season} · {t.club}
                            </span>
                          </div>
                          <div className="font-display-vct text-lg font-bold uppercase tracking-wide text-ink leading-tight truncate mt-0.5">
                            {t.title}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line/70 font-mono text-[11px] tabular-nums">
                      <span className="text-ink-secondary">
                        {t.score && oppCode ? (
                          <>
                            Final: <b className="text-ink">{t.score}</b> vs{" "}
                            <b className="text-ink">{oppCode}</b>
                          </>
                        ) : (
                          "Título Oficial VCT"
                        )}
                      </span>
                      {t.mvpName && (
                        <span className="text-warn font-semibold truncate">
                          MVP: {t.mvpName}
                          {t.mvpRating ? ` (${t.mvpRating})` : ""}
                        </span>
                      )}
                    </div>

                    <div className="font-mono text-[10px] text-ink-muted group-hover:text-ink transition-colors">
                      Clic para revivir ceremonia de victoria →
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="rounded-lg border border-line bg-canvas/50 px-4 py-6 text-center font-mono text-xs text-ink-muted">
            Tu vitrina aún está vacía. Conquista una Liga Regional, VCT Masters o VALORANT Champions para exhibir aquí tus trofeos con su marcador de final y MVP.
          </div>
        )}
      </section>

      {/* 4. MOVIMIENTOS FINANCIEROS (CON FILTROS) + HISTORIAL DE TRASPASOS (MI CLUB / GLOBAL) */}
      <div className="t-groups-grid">
        {/* Movimientos Financieros */}
        <div className="t-group-card">
          <div className="t-group-head" style={{ flexWrap: "wrap", gap: "8px" }}>
            <b className="mono">MOVIMIENTOS FINANCIEROS</b>
            <div className="flex items-center gap-1 flex-wrap">
              {(
                [
                  ["all", "Todos"],
                  ["prizes", "Premios"],
                  ["sponsors", "Sponsors"],
                  ["expenses", "Gastos"]
                ] as const
              ).map(([fid, label]) => (
                <button
                  key={fid}
                  type="button"
                  onClick={() => setFinFilter(fid)}
                  className={`px-2 py-1 rounded font-mono text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    finFilter === fid
                      ? "bg-ink text-canvas"
                      : "bg-elevated text-ink-secondary hover:text-ink"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="sc" style={{ maxHeight: "320px", overflowY: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th style={{ textAlign: "left" }}>Sem</th>
                  <th style={{ textAlign: "left" }}>Concepto</th>
                  <th>Monto</th>
                </tr>
              </thead>
              <tbody>
                {filteredFinanceLog.length > 0 ? (
                  filteredFinanceLog.map((f, i) => (
                    <tr key={`${f.s}-${f.w}-${i}`}>
                      <td style={{ textAlign: "left", color: "var(--mut)" }} className="mono">
                        T{f.s}-S{f.w}
                      </td>
                      <td style={{ textAlign: "left", whiteSpace: "normal" }}>{f.concept}</td>
                      <td className={`mono ${f.amount >= 0 ? "kd-pos" : "kd-neg"}`}>
                        <b>
                          {f.amount >= 0 ? "+" : ""}
                          {fmtMoney(f.amount)}
                        </b>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={3} className="mono" style={{ color: "var(--mut)" }}>
                      Sin movimientos en esta categoría.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Historial de Traspasos con Filtro Mi Club / Mercado Global y Colores por Categoría */}
        <div className="t-group-card">
          <div className="t-group-head" style={{ flexWrap: "wrap", gap: "8px" }}>
            <b className="mono">HISTORIAL DE TRASPASOS</b>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setTransferScope("mine")}
                className={`px-2.5 py-1 rounded font-mono text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  transferScope === "mine"
                    ? "bg-ink text-canvas"
                    : "bg-elevated text-ink-secondary hover:text-ink"
                }`}
              >
                Movimientos de {M.userTeam}
              </button>
              <button
                type="button"
                onClick={() => setTransferScope("global")}
                className={`px-2.5 py-1 rounded font-mono text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  transferScope === "global"
                    ? "bg-ink text-canvas"
                    : "bg-elevated text-ink-secondary hover:text-ink"
                }`}
              >
                Mercado Global ({M.transferLog.length})
              </button>
            </div>
          </div>

          <div className="sc" style={{ maxHeight: "320px", overflowY: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th style={{ textAlign: "left" }}>Cat</th>
                  <th style={{ textAlign: "left" }}>Jugador</th>
                  <th style={{ textAlign: "left" }}>Movimiento</th>
                  <th>Monto</th>
                </tr>
              </thead>
              <tbody>
                {filteredTransfers.length > 0 ? (
                  filteredTransfers.map((tr, i) => {
                    const isMine = tr.to === M.userTeam || tr.from === M.userTeam;
                    const catColor =
                      tr.type === "ACADEMIA"
                        ? "#22D3EE" // Cyan: positivo, ascenso cantera
                        : tr.type === "DRAFT"
                          ? "#A78BFA" // Purple: Rookie Draft
                          : tr.type === "VENTA"
                            ? "#F59E0B" // Amber: traspaso / venta
                            : "#60A5FA"; // Blue: fichaje
                    const catLabel =
                      tr.type === "VENTA" && !isMine ? "TRASPASO" : tr.type;

                    return (
                      <tr key={`${tr.s}-${tr.w}-${tr.player}-${i}`}>
                        <td
                          style={{ textAlign: "left", color: catColor, fontWeight: 700 }}
                          className="mono"
                        >
                          {catLabel}
                        </td>
                        <td style={{ textAlign: "left" }}>
                          <b>{tr.player}</b>
                        </td>
                        <td style={{ textAlign: "left", color: "var(--mut)" }}>
                          <span className={tr.from === M.userTeam ? "text-ink font-semibold" : ""}>
                            {tr.from}
                          </span>{" "}
                          →{" "}
                          <span className={tr.to === M.userTeam ? "text-ink font-semibold" : ""}>
                            {tr.to}
                          </span>
                        </td>
                        <td className="mono text-ink-secondary">
                          {tr.fee > 0 ? fmtMoney(tr.fee) : "Libre / $0"}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={4} className="mono" style={{ color: "var(--mut)" }}>
                      {transferScope === "mine"
                        ? `${M.userTeam} no tiene movimientos registrados todavía.`
                        : "Sin fichajes registrados en la liga."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal de Ceremonia de Victoria para revivir títulos */}
      {selectedTrophy && (
        <TrophyVictoryReplayModal
          trophy={selectedTrophy}
          onClose={() => setSelectedTrophy(null)}
        />
      )}

      {shareOpen && (
        <ShareCareerCardModal career={M} onClose={() => setShareOpen(false)} />
      )}
    </div>
  );
}

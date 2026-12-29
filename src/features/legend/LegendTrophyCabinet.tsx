import { useMemo } from "react";
import {
  ChampionsCupSvg,
  MastersCupSvg,
  RegionalCupSvg,
  TrophyGraphic
} from "../../components/TrophyGraphic.tsx";
import { resolveTrophyGraphicTier } from "../../components/mediaAssets.ts";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import type { LegendTrophy } from "./types.ts";

export type TrophyPrestigeTier = "champions" | "masters" | "regional";

export function classifyTrophyPrestige(
  trophy: Pick<LegendTrophy, "tier" | "title">
): TrophyPrestigeTier {
  if (trophy.tier === "CHAMPIONS" || /\bchampions\b/i.test(trophy.title)) {
    return "champions";
  }
  if (trophy.tier === "MASTERS" || /\bmasters\b/i.test(trophy.title)) {
    return "masters";
  }
  return "regional";
}

function MvpStarSvg({ className = "h-3 w-3" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M8 1.2L9.85 5.45L14.4 5.95L10.95 8.95L11.95 13.45L8 11.1L4.05 13.45L5.05 8.95L1.6 5.95L6.15 5.45L8 1.2Z" />
    </svg>
  );
}

const PRESTIGE_META: Record<
  TrophyPrestigeTier,
  {
    shortLabel: string;
    cardCls: string;
    tierTextCls: string;
    accentLine: string;
  }
> = {
  champions: {
    shortLabel: "CHAMPIONS",
    cardCls: "border-amber-500/55 bg-amber-500/[0.08] dark:bg-amber-500/10",
    tierTextCls: "text-warn",
    accentLine: "linear-gradient(90deg, #F5B731, #FDE047)"
  },
  masters: {
    shortLabel: "MASTERS",
    cardCls: "border-sky-500/45 bg-sky-500/[0.06] dark:bg-sky-500/[0.08]",
    tierTextCls: "text-cyan-tac",
    accentLine: "linear-gradient(90deg, #7C5CFF, #38BDF8)"
  },
  regional: {
    shortLabel: "REGIONAL",
    cardCls: "border-line-strong bg-canvas/80",
    tierTextCls: "text-ink-muted",
    accentLine: "linear-gradient(90deg, #F59E0B, #FB923C)"
  }
};

export function LegendTrophyCabinet({
  trophies,
  variant = "retired",
  emptyText
}: {
  trophies: LegendTrophy[];
  variant?: "retired" | "tab";
  emptyText?: string;
}) {
  const counts = useMemo(() => {
    let champions = 0;
    let masters = 0;
    let regional = 0;
    for (const t of trophies) {
      const cat = classifyTrophyPrestige(t);
      if (cat === "champions") champions += 1;
      else if (cat === "masters") masters += 1;
      else regional += 1;
    }
    return { champions, masters, regional };
  }, [trophies]);

  const fallbackEmpty =
    emptyText ??
    (variant === "tab"
      ? "Aún no has levantado un trofeo oficial. Conquista Qualifier Playoffs, Kickoff, VCT Cups, Masters o Champions para llenar tu vitrina."
      : "Sin trofeos oficiales registrados.");

  return (
    <div className="space-y-3.5">
      {/* Header + Clean Unboxed Summary Counters */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <ChampionsCupSvg className="h-4 w-4 shrink-0" />
          {variant === "tab" ? (
            <h3 className="font-display-vct text-xl font-bold text-ink">
              Vitrina de Trofeos ({trophies.length})
            </h3>
          ) : (
            <span className="text-sm font-semibold text-ink">
              Vitrina de Trofeos ({trophies.length})
            </span>
          )}
        </div>

        <div
          className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums"
          aria-label="Resumen de títulos por categoría"
        >
          <span
            className={`inline-flex items-center gap-1 whitespace-nowrap ${
              counts.champions > 0 ? "text-warn" : "text-ink-muted"
            }`}
            title="Títulos de VALORANT Champions"
          >
            <ChampionsCupSvg className="h-3.5 w-3.5 shrink-0" />
            <span className="font-bold text-ink">{counts.champions}</span>
            <span>Champions</span>
          </span>

          <span className="text-ink-muted" aria-hidden="true">·</span>

          <span
            className={`inline-flex items-center gap-1 whitespace-nowrap ${
              counts.masters > 0 ? "text-cyan-tac" : "text-ink-muted"
            }`}
            title="Títulos de VCT Masters"
          >
            <MastersCupSvg className="h-3.5 w-3.5 shrink-0" />
            <span className="font-bold text-ink">{counts.masters}</span>
            <span>Masters</span>
          </span>

          <span className="text-ink-muted" aria-hidden="true">·</span>

          <span
            className={`inline-flex items-center gap-1 whitespace-nowrap ${
              counts.regional > 0 ? "text-ink-secondary" : "text-ink-muted"
            }`}
            title="Títulos Regionales (Kickoff, Cups, Qualifiers)"
          >
            <RegionalCupSvg className="h-3.5 w-3.5 shrink-0" />
            <span className="font-bold text-ink">{counts.regional}</span>
            <span>Regionales</span>
          </span>
        </div>
      </div>

      {/* Graphical Trophy Showcase */}
      {trophies.length === 0 ? (
        <p className="text-xs text-ink-muted py-2">{fallbackEmpty}</p>
      ) : (
        <div
          className={
            variant === "tab"
              ? "grid grid-cols-1 md:grid-cols-2 gap-2.5"
              : "space-y-2"
          }
        >
          {trophies.map((t) => {
            const prestige = classifyTrophyPrestige(t);
            const graphicTier = resolveTrophyGraphicTier({ tier: t.tier, title: t.title });
            const meta = PRESTIGE_META[prestige];
            const tierLabel =
              graphicTier === "kickoff"
                ? "KICKOFF"
                : graphicTier === "open"
                  ? "OPEN"
                  : meta.shortLabel;

            return (
              <div
                key={t.id}
                className={`relative overflow-hidden rounded-lg border transition-colors ${meta.cardCls}`}
              >
                <div className="h-[2px] w-full" style={{ background: meta.accentLine }} />
                <div className="flex items-center gap-3 px-3.5 py-3 text-xs">
                  {/* Unified Graphical Trophy Pedestal (PNG + SVG fallback) */}
                  <TrophyGraphic
                    tier={graphicTier}
                    size={variant === "tab" ? "md" : "sm"}
                    showPedestal
                    alt={t.title}
                  />

                  {/* Title & Match Details */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <TeamLogo teamName={t.club} className="h-3.5 w-3.5 shrink-0" />
                      <span className="font-display-vct text-base font-bold tracking-wide text-ink truncate">
                        {t.title}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-ink-secondary tabular-nums truncate">
                      {t.season} · {t.club} · Final {t.score} vs {t.opponent}
                    </div>
                  </div>

                  {/* Right Prestige / MVP Indicator */}
                  <div className="flex shrink-0 flex-col items-end gap-0.5 font-mono tabular-nums">
                    {t.wasMvp ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-warn whitespace-nowrap">
                        <MvpStarSvg className="h-3 w-3 shrink-0" />
                        <span>MVP</span>
                      </span>
                    ) : null}
                    <span className={`text-[10px] font-semibold tracking-wide ${meta.tierTextCls}`}>
                      {tierLabel}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

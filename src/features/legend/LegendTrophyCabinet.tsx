import { useId, useMemo } from "react";
import type { LegendTrophy } from "./types.ts";

export type TrophyPrestigeTier = "champions" | "masters" | "regional";

export function classifyTrophyPrestige(trophy: Pick<LegendTrophy, "tier" | "title">): TrophyPrestigeTier {
  if (trophy.tier === "CHAMPIONS" || /\bchampions\b/i.test(trophy.title)) {
    return "champions";
  }
  if (trophy.tier === "MASTERS" || /\bmasters\b/i.test(trophy.title)) {
    return "masters";
  }
  return "regional";
}

function ChampionsCupSvg({ className = "h-5 w-5" }: { className?: string }) {
  const gradId = useId();
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Crowned VCT Champions Chalice */}
      <path
        d="M7.5 4.25L9.6 6.2L12 3.4L14.4 6.2L16.5 4.25L15.8 7.2H8.2L7.5 4.25Z"
        fill="#FDE68A"
        stroke="#F59E0B"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path
        d="M6.8 7.8H17.2L15.7 13.4C15.2 15.1 13.75 16.2 12 16.2C10.25 16.2 8.8 15.1 8.3 13.4L6.8 7.8Z"
        fill={`url(#${gradId})`}
        stroke="#FCD34D"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path
        d="M6.9 9.1H4.4C4.2 11.4 5.3 13.1 7.6 13.5"
        stroke="#FBBF24"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M17.1 9.1H19.6C19.8 11.4 18.7 13.1 16.4 13.5"
        stroke="#FBBF24"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 16.2V18.9M9.3 18.9H14.7M8 20.6H16"
        stroke="#FBBF24"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path d="M10.4 9.7L12 13.2L13.6 9.7" stroke="#78350F" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
      <defs>
        <linearGradient id={gradId} x1="12" y1="7.8" x2="12" y2="16.2" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FDE68A" />
          <stop offset="0.55" stopColor="#F59E0B" />
          <stop offset="1" stopColor="#B45309" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function MastersCupSvg({ className = "h-5 w-5" }: { className?: string }) {
  const gradId = useId();
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Platinum Twin-Handled VCT Masters Cup */}
      <path
        d="M6.6 5.4H17.4L16.1 12.6C15.7 14.5 14 15.8 12 15.8C10 15.8 8.3 14.5 7.9 12.6L6.6 5.4Z"
        fill={`url(#${gradId})`}
        stroke="#BAE6FD"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path
        d="M6.8 7.2H4.5L5.2 10.7C5.5 11.9 6.4 12.6 7.7 12.7"
        stroke="#7DD3FC"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M17.2 7.2H19.5L18.8 10.7C18.5 11.9 17.6 12.6 16.3 12.7"
        stroke="#7DD3FC"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 15.8V18.8M9.5 18.8H14.5M8.2 20.5H15.8"
        stroke="#CBD5E1"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
      <path d="M12 8L13.3 10.5L12 13L10.7 10.5L12 8Z" fill="#0C4A6E" fillOpacity="0.45" stroke="#E0F2FE" strokeWidth="0.9" />
      <defs>
        <linearGradient id={gradId} x1="12" y1="5.4" x2="12" y2="15.8" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F8FAFC" />
          <stop offset="0.5" stopColor="#BAE6FD" />
          <stop offset="1" stopColor="#64748B" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function RegionalCupSvg({ className = "h-5 w-5" }: { className?: string }) {
  const gradId = useId();
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Bronze / Brushed Silver Regional Goblet */}
      <path
        d="M7.5 6H16.5L15.6 12.2C15.3 14.1 13.8 15.5 12 15.5C10.2 15.5 8.7 14.1 8.4 12.2L7.5 6Z"
        fill={`url(#${gradId})`}
        stroke="#D4D4D8"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M7.6 7.8H5.4C5.4 10 6.4 11.5 8.2 11.9"
        stroke="#A1A1AA"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path
        d="M16.4 7.8H18.6C18.6 10 17.6 11.5 15.8 11.9"
        stroke="#A1A1AA"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path
        d="M12 15.5V18.6M9.6 18.6H14.4M8.5 20.3H15.5"
        stroke="#A1A1AA"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <defs>
        <linearGradient id={gradId} x1="12" y1="6" x2="12" y2="15.5" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E4D2BE" />
          <stop offset="0.55" stopColor="#B8936C" />
          <stop offset="1" stopColor="#71717A" />
        </linearGradient>
      </defs>
    </svg>
  );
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
    iconBoxCls: string;
    titleCls: string;
    tierTextCls: string;
  }
> = {
  champions: {
    shortLabel: "CHAMPIONS",
    cardCls:
      "border-amber-400/70 bg-amber-500/10 shadow-[0_0_18px_rgba(245,158,11,0.14)]",
    iconBoxCls:
      "border-amber-400/70 bg-amber-500/15 shadow-[inset_0_0_12px_rgba(251,191,36,0.22),0_0_10px_rgba(245,158,11,0.22)]",
    titleCls: "text-amber-100",
    tierTextCls: "text-amber-300"
  },
  masters: {
    shortLabel: "MASTERS",
    cardCls:
      "border-sky-400/50 bg-sky-500/[0.06] shadow-[0_0_14px_rgba(56,189,248,0.08)]",
    iconBoxCls:
      "border-sky-400/50 bg-sky-500/10 shadow-[inset_0_0_10px_rgba(125,211,252,0.18)]",
    titleCls: "text-sky-100",
    tierTextCls: "text-sky-300"
  },
  regional: {
    shortLabel: "REGIONAL",
    cardCls: "border-zinc-700 bg-canvas",
    iconBoxCls: "border-zinc-700 bg-zinc-800/70",
    titleCls: "text-ink",
    tierTextCls: "text-zinc-400"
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
    <div className="space-y-3">
      {/* Header + Quick Summary Badges */}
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
          className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] tabular-nums"
          aria-label="Resumen de títulos por categoría"
        >
          <span
            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 whitespace-nowrap ${
              counts.champions > 0
                ? "border-amber-400/60 bg-amber-500/10 text-amber-200"
                : "border-zinc-800 bg-canvas text-zinc-500"
            }`}
            title="Títulos de VALORANT Champions"
          >
            <ChampionsCupSvg className="h-3.5 w-3.5 shrink-0" />
            <span className="font-bold">{counts.champions}</span>
            <span className="text-[10px] tracking-wide">Champions</span>
          </span>

          <span
            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 whitespace-nowrap ${
              counts.masters > 0
                ? "border-sky-400/50 bg-sky-500/10 text-sky-200"
                : "border-zinc-800 bg-canvas text-zinc-500"
            }`}
            title="Títulos de VCT Masters"
          >
            <MastersCupSvg className="h-3.5 w-3.5 shrink-0" />
            <span className="font-bold">{counts.masters}</span>
            <span className="text-[10px] tracking-wide">Masters</span>
          </span>

          <span
            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 whitespace-nowrap ${
              counts.regional > 0
                ? "border-zinc-700 bg-zinc-800/70 text-zinc-200"
                : "border-zinc-800 bg-canvas text-zinc-500"
            }`}
            title="Títulos Regionales (Kickoff, Cups, Qualifiers)"
          >
            <RegionalCupSvg className="h-3.5 w-3.5 shrink-0" />
            <span className="font-bold">{counts.regional}</span>
            <span className="text-[10px] tracking-wide">Regionales</span>
          </span>
        </div>
      </div>

      {/* Trophy Cards */}
      {trophies.length === 0 ? (
        <p className="text-xs text-ink-muted py-2">{fallbackEmpty}</p>
      ) : (
        <div className="space-y-2">
          {trophies.map((t) => {
            const prestige = classifyTrophyPrestige(t);
            const meta = PRESTIGE_META[prestige];
            const tierLabel =
              prestige === "regional" && t.tier === "OPEN" ? "OPEN" : meta.shortLabel;

            return (
              <div
                key={t.id}
                className={`flex items-center gap-3 rounded-md border px-3 py-2.5 text-xs transition-colors ${meta.cardCls}`}
              >
                {/* 40x40px Prestige Trophy Container */}
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md border ${meta.iconBoxCls}`}
                  aria-hidden="true"
                >
                  {prestige === "champions" ? (
                    <ChampionsCupSvg className="h-6 w-6" />
                  ) : prestige === "masters" ? (
                    <MastersCupSvg className="h-6 w-6" />
                  ) : (
                    <RegionalCupSvg className="h-5 w-5" />
                  )}
                </div>

                {/* Title & Match Details */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className={`font-semibold truncate ${meta.titleCls}`}>{t.title}</span>
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-ink-secondary tabular-nums truncate">
                    {t.season} · {t.club} · Final {t.score} vs {t.opponent}
                  </div>
                </div>

                {/* Right Prestige / MVP Indicator */}
                <div className="flex shrink-0 flex-col items-end gap-0.5 font-mono tabular-nums">
                  {t.wasMvp ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 whitespace-nowrap">
                      <MvpStarSvg className="h-3 w-3 shrink-0" />
                      <span>MVP</span>
                    </span>
                  ) : null}
                  <span className={`text-[10px] font-semibold tracking-wide ${meta.tierTextCls}`}>
                    {tierLabel}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

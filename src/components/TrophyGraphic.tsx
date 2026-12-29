import { useId, useMemo } from "react";
import {
  getTrophyAssetCandidates,
  useResilientImage,
  type TrophyGraphicTier
} from "./mediaAssets.ts";

export type { TrophyGraphicTier };

export function ChampionsCupSvg({ className = "h-6 w-6" }: { className?: string }) {
  const gradId = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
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
      <path
        d="M10.4 9.7L12 13.2L13.6 9.7"
        stroke="#78350F"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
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

export function MastersCupSvg({ className = "h-6 w-6" }: { className?: string }) {
  const gradId = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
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
      <path
        d="M12 8L13.3 10.5L12 13L10.7 10.5L12 8Z"
        fill="#0C4A6E"
        fillOpacity="0.45"
        stroke="#E0F2FE"
        strokeWidth="0.9"
      />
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

export function RegionalCupSvg({ className = "h-6 w-6" }: { className?: string }) {
  const gradId = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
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

export function KickoffCupSvg({ className = "h-6 w-6" }: { className?: string }) {
  const gradId = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      {/* Angular VCT Kickoff Shield-Chalice */}
      <path
        d="M7 5.2H17L15.4 13.3L12 15.9L8.6 13.3L7 5.2Z"
        fill={`url(#${gradId})`}
        stroke="#FCA5A5"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M6.8 7.5H4.8L5.6 11.2L8.1 12" stroke="#F87171" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M17.2 7.5H19.2L18.4 11.2L15.9 12" stroke="#F87171" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 15.9V18.8M9.4 18.8H14.6M8.3 20.5H15.7" stroke="#CBD5E1" strokeWidth="1.45" strokeLinecap="round" />
      <path d="M10.5 8.8L12 12L13.5 8.8" stroke="#FEF2F2" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" />
      <defs>
        <linearGradient id={gradId} x1="12" y1="5.2" x2="12" y2="15.9" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FDA4AF" />
          <stop offset="0.55" stopColor="#EF4444" />
          <stop offset="1" stopColor="#991B1B" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function OpenCupSvg({ className = "h-6 w-6" }: { className?: string }) {
  const gradId = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      {/* Sleek Slate-Emerald Open Circuit Cup */}
      <path
        d="M7.6 5.8H16.4L15.4 12.4C15.1 14.2 13.7 15.4 12 15.4C10.3 15.4 8.9 14.2 8.6 12.4L7.6 5.8Z"
        fill={`url(#${gradId})`}
        stroke="#A7F3D0"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M7.7 7.8H5.6C5.6 9.8 6.5 11.2 8.3 11.7" stroke="#6EE7B7" strokeWidth="1.25" strokeLinecap="round" />
      <path d="M16.3 7.8H18.4C18.4 9.8 17.5 11.2 15.7 11.7" stroke="#6EE7B7" strokeWidth="1.25" strokeLinecap="round" />
      <path d="M12 15.4V18.6M9.6 18.6H14.4M8.6 20.3H15.4" stroke="#94A3B8" strokeWidth="1.4" strokeLinecap="round" />
      <defs>
        <linearGradient id={gradId} x1="12" y1="5.8" x2="12" y2="15.4" gradientUnits="userSpaceOnUse">
          <stop stopColor="#D1FAE5" />
          <stop offset="0.55" stopColor="#10B981" />
          <stop offset="1" stopColor="#047857" />
        </linearGradient>
      </defs>
    </svg>
  );
}

const SIZE_MAP = {
  xs: { box: "h-6 w-6 p-0.5 rounded", svg: "h-4 w-4" },
  sm: { box: "h-10 w-10 p-1.5 rounded-lg", svg: "h-6 w-6" },
  md: { box: "h-14 w-14 p-2 rounded-xl", svg: "h-8 w-8" },
  lg: { box: "h-20 w-20 p-2.5 rounded-xl", svg: "h-12 w-12" },
  hero: { box: "h-24 w-24 sm:h-28 sm:w-28 p-2.5 rounded-2xl", svg: "h-16 w-16" }
} as const;

const PEDESTAL_STYLES: Record<
  TrophyGraphicTier,
  { boxCls: string; glowColor: string; label: string }
> = {
  champions: {
    boxCls:
      "border-amber-500/55 bg-amber-500/12 dark:bg-amber-500/14 shadow-[inset_0_0_16px_rgba(245,158,11,0.16)]",
    glowColor: "rgba(245, 183, 49, 0.35)",
    label: "Trofeo VALORANT Champions"
  },
  masters: {
    boxCls:
      "border-sky-500/45 bg-sky-500/10 dark:bg-sky-500/12 shadow-[inset_0_0_14px_rgba(56,189,248,0.14)]",
    glowColor: "rgba(56, 189, 248, 0.30)",
    label: "Trofeo VCT Masters"
  },
  kickoff: {
    boxCls:
      "border-vct/45 bg-vct/10 dark:bg-vct/12 shadow-[inset_0_0_12px_rgba(239,35,26,0.12)]",
    glowColor: "rgba(239, 35, 26, 0.25)",
    label: "Trofeo VCT Kickoff"
  },
  open: {
    boxCls:
      "border-emerald-500/40 bg-emerald-500/10 dark:bg-emerald-500/10",
    glowColor: "rgba(16, 185, 129, 0.24)",
    label: "Trofeo Circuito Open"
  },
  regional: {
    boxCls: "border-line-strong bg-elevated/85",
    glowColor: "rgba(245, 158, 11, 0.20)",
    label: "Trofeo Regional VCT"
  }
};

export interface TrophyGraphicProps {
  tier: TrophyGraphicTier;
  size?: keyof typeof SIZE_MAP;
  showPedestal?: boolean;
  alt?: string;
  className?: string;
}

function FallbackTrophySvg({
  tier,
  className
}: {
  tier: TrophyGraphicTier;
  className: string;
}) {
  if (tier === "champions") return <ChampionsCupSvg className={className} />;
  if (tier === "masters") return <MastersCupSvg className={className} />;
  if (tier === "kickoff") return <KickoffCupSvg className={className} />;
  if (tier === "open") return <OpenCupSvg className={className} />;
  return <RegionalCupSvg className={className} />;
}

/**
 * Unified Trophy Graphic renderer used across SeriesVictoryModal, Manager Trophy Cabinet,
 * and Legend Trophy Cabinet.
 * Loads user PNGs from /trophies/trophy_<tier>.png using object-contain inside padded
 * pedestals so any resolution or non-square ratio keeps intact proportions, with rich SVG fallback.
 */
export function TrophyGraphic({
  tier,
  size = "md",
  showPedestal = true,
  alt,
  className = ""
}: TrophyGraphicProps) {
  const candidates = useMemo(() => getTrophyAssetCandidates(tier), [tier]);
  const img = useResilientImage(`trophy:${tier}`, candidates);
  const sz = SIZE_MAP[size];
  const pedestal = PEDESTAL_STYLES[tier];
  const label = alt || pedestal.label;

  const content = (
    <div className="relative flex h-full w-full items-center justify-center">
      {!img.isLoaded && (
        <FallbackTrophySvg
          tier={tier}
          className={`${sz.svg} drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]`}
        />
      )}
      {img.src && (
        <img
          src={img.src}
          alt={label}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          onLoad={img.handleLoad}
          onError={img.handleError}
          className={`h-full w-full object-contain object-center rounded-md select-none transition-opacity duration-200 ${
            img.isLoaded ? "opacity-100" : "opacity-0 absolute inset-0"
          }`}
          style={{
            filter: `drop-shadow(0 4px 10px ${pedestal.glowColor})`
          }}
        />
      )}
    </div>
  );

  if (!showPedestal) {
    return (
      <span className={`inline-flex shrink-0 items-center justify-center ${sz.box} ${className}`}>
        {content}
      </span>
    );
  }

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center border ${sz.box} ${pedestal.boxCls} ${className}`}
    >
      {content}
    </div>
  );
}

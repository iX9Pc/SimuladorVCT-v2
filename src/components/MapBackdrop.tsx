import { useMemo } from "react";
import { getMapBackdropCandidates, useResilientImage } from "./mediaAssets.ts";

interface MapPalette {
  primary: string;
  secondary: string;
  sites: number;
  angle: number;
}

const MAP_PALETTES: Record<string, MapPalette> = {
  ascent: { primary: "#38BDF8", secondary: "#F59E0B", sites: 2, angle: 132 },
  bind: { primary: "#F59E0B", secondary: "#EA580C", sites: 2, angle: 118 },
  breeze: { primary: "#06B6D4", secondary: "#10B981", sites: 2, angle: 145 },
  haven: { primary: "#EF4444", secondary: "#F59E0B", sites: 3, angle: 126 },
  lotus: { primary: "#10B981", secondary: "#A78BFA", sites: 3, angle: 140 },
  split: { primary: "#6366F1", secondary: "#EC4899", sites: 2, angle: 112 },
  sunset: { primary: "#F97316", secondary: "#A855F7", sites: 2, angle: 150 },
  abyss: { primary: "#3B82F6", secondary: "#64748B", sites: 2, angle: 162 },
  corrode: { primary: "#84CC16", secondary: "#EAB308", sites: 2, angle: 128 },
  fracture: { primary: "#22C55E", secondary: "#F59E0B", sites: 2, angle: 135 },
  icebox: { primary: "#38BDF8", secondary: "#94A3B8", sites: 2, angle: 160 },
  pearl: { primary: "#0EA5E9", secondary: "#F43F5E", sites: 2, angle: 122 },
  summit: { primary: "#94A3B8", secondary: "#38BDF8", sites: 2, angle: 148 }
};

const DEFAULT_PALETTE: MapPalette = {
  primary: "#EF231A",
  secondary: "#38BDF8",
  sites: 2,
  angle: 135
};

function MapTacticalFallbackSvg({
  palette,
  intensity
}: {
  palette: MapPalette;
  intensity: "hud" | "timeout";
}) {
  const strokeOpacity = intensity === "hud" ? 0.16 : 0.12;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {/* Ambient directional map hue wash */}
      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(${palette.angle}deg, color-mix(in srgb, ${palette.primary} ${intensity === "hud" ? "15%" : "11%"}, transparent) 0%, transparent 48%, color-mix(in srgb, ${palette.secondary} ${intensity === "hud" ? "13%" : "9%"}, transparent) 100%)`
        }}
      />

      {/* Crisp geometric radar callout grid (zero ghost typography) */}
      <svg
        viewBox="0 0 800 220"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        fill="none"
      >
        <g stroke="currentColor" strokeOpacity={strokeOpacity} strokeWidth="1" className="text-ink">
          <line x1="0" y1="55" x2="800" y2="55" strokeDasharray="3 7" />
          <line x1="0" y1="110" x2="800" y2="110" />
          <line x1="0" y1="165" x2="800" y2="165" strokeDasharray="3 7" />
          <line x1="160" y1="0" x2="160" y2="220" strokeDasharray="3 7" />
          <line x1="400" y1="0" x2="400" y2="220" />
          <line x1="640" y1="0" x2="640" y2="220" strokeDasharray="3 7" />
        </g>

        {/* Tactical site nodes & lanes */}
        <g stroke={palette.primary} strokeOpacity={intensity === "hud" ? 0.34 : 0.24} strokeWidth="1.25">
          <circle cx="170" cy="110" r="36" strokeDasharray="5 5" />
          <circle cx="170" cy="110" r="14" />
          <path d="M170 74 L350 42 L450 42 L630 74" />
          <path d="M170 146 L340 178 L460 178 L630 146" />
        </g>

        <g stroke={palette.secondary} strokeOpacity={intensity === "hud" ? 0.32 : 0.22} strokeWidth="1.25">
          <circle cx="630" cy="110" r="36" strokeDasharray="5 5" />
          <circle cx="630" cy="110" r="14" />
          {palette.sites === 3 && (
            <>
              <circle cx="400" cy="110" r="24" strokeDasharray="4 4" />
              <circle cx="400" cy="110" r="7" />
            </>
          )}
        </g>

        {/* Reticle crosshairs */}
        <g stroke="currentColor" strokeOpacity={strokeOpacity * 1.4} strokeWidth="1" className="text-ink-muted">
          <path d="M388 110 H412 M400 98 V122" />
          <path d="M162 110 H178 M170 102 V118" />
          <path d="M622 110 H638 M630 102 V118" />
        </g>
      </svg>
    </div>
  );
}

export interface MapBackdropProps {
  mapName?: string | null;
  intensity?: "hud" | "timeout";
  className?: string;
}

/**
 * Translucent atmospheric map background for live match HUD and tactical timeouts.
 * Handles any user PNG resolution or aspect ratio seamlessly via object-cover +
 * soft atmospheric blur + surface-matched scrims, with per-map SVG tactical fallback.
 */
export function MapBackdrop({
  mapName,
  intensity = "hud",
  className = ""
}: MapBackdropProps) {
  const normalized = (mapName || "").trim().toLowerCase();
  const palette = MAP_PALETTES[normalized] || DEFAULT_PALETTE;
  const candidates = useMemo(() => getMapBackdropCandidates(mapName), [mapName]);
  const img = useResilientImage(`map:${normalized || "default"}`, candidates);

  const imgOpacityCls =
    intensity === "hud"
      ? "opacity-[0.14] dark:opacity-[0.19]"
      : "opacity-[0.10] dark:opacity-[0.13]";

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${className}`}
    >
      {/* Always render subtle tactical fallback underneath until image loads (or if absent) */}
      {!img.isLoaded && <MapTacticalFallbackSvg palette={palette} intensity={intensity} />}

      {img.src && (
        <img
          src={img.src}
          alt=""
          referrerPolicy="no-referrer"
          loading="eager"
          decoding="async"
          onLoad={img.handleLoad}
          onError={img.handleError}
          className={`absolute inset-0 h-full w-full object-cover object-center scale-[1.03] blur-[1.5px] transition-opacity duration-300 ${
            img.isLoaded ? imgOpacityCls : "opacity-0"
          }`}
        />
      )}

      {/* Dual-theme edge & center readability scrims anchored to --bg-surface */}
      <div
        className="absolute inset-0"
        style={{
          background:
            intensity === "hud"
              ? "linear-gradient(90deg, color-mix(in srgb, var(--bg-surface) 88%, transparent) 0%, color-mix(in srgb, var(--bg-surface) 56%, transparent) 30%, color-mix(in srgb, var(--bg-surface) 56%, transparent) 70%, color-mix(in srgb, var(--bg-surface) 88%, transparent) 100%)"
              : "linear-gradient(180deg, color-mix(in srgb, var(--bg-surface) 64%, transparent) 0%, color-mix(in srgb, var(--bg-surface) 92%, transparent) 68%, var(--bg-surface) 100%)"
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, color-mix(in srgb, var(--bg-surface) 38%, transparent) 0%, transparent 45%, color-mix(in srgb, var(--bg-surface) 82%, transparent) 100%)"
        }}
      />
    </div>
  );
}

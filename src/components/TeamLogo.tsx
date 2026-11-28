import { useEffect, useState } from "react";
import { useDbStore } from "../stores/useDbStore.ts";

interface TeamLogoProps {
  teamName: string;
  className?: string;
  size?: number;
}

export function TeamLogo({ teamName, className = "h-7 w-7", size }: TeamLogoProps) {
  const meta = useDbStore((s) => s.teamMeta[teamName]);
  const logoFile = meta?.logo || "";
  const color = meta?.color || "#EF231A";
  const code = (meta?.code || teamName.slice(0, 3) || "VCT").toUpperCase().slice(0, 4);
  const logoCls = meta?.logoCls || "";
  const isCustomBadge = !logoFile || logoFile.startsWith("__custom__");

  const primarySrc =
    logoFile.startsWith("http") || logoFile.startsWith("data:") || logoFile.startsWith("/")
      ? logoFile
      : `/${logoFile}`;

  const secondarySrc =
    !logoFile.startsWith("http") && !logoFile.startsWith("data:") && !logoFile.startsWith("/")
      ? `/logos/${logoFile}`
      : null;

  // 0 = primary (/club.png), 1 = secondary (/logos/club.png), 2 = SVG monogram fallback
  const [stage, setStage] = useState<0 | 1 | 2>(isCustomBadge ? 2 : 0);

  useEffect(() => {
    setStage(isCustomBadge ? 2 : 0);
  }, [primarySrc, isCustomBadge]);

  if (stage < 2) {
    const src = stage === 0 ? primarySrc : secondarySrc || primarySrc;
    return (
      <img
        src={src}
        alt={teamName}
        title={teamName}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        className={`team-logo-img shrink-0 object-contain ${className} ${logoCls}`.trim()}
        onError={() => {
          if (stage === 0 && secondarySrc) setStage(1);
          else setStage(2);
        }}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 40 40"
      width={size}
      height={size}
      className={`shrink-0 ${className}`}
      aria-label={teamName}
      role="img"
    >
      <title>{teamName}</title>
      <rect
        x="1"
        y="1"
        width="38"
        height="38"
        rx="8"
        fill="var(--bg-elevated)"
        stroke={color}
        strokeOpacity="0.55"
        strokeWidth="1.5"
      />
      <rect x="5" y="5" width="30" height="3" rx="1.5" fill={color} />
      <text
        x="20"
        y="25.5"
        textAnchor="middle"
        fill="var(--text-primary)"
        fontFamily="Barlow Condensed, sans-serif"
        fontWeight="700"
        fontSize={code.length >= 4 ? "11.5" : "13.5"}
        letterSpacing="0.04em"
      >
        {code}
      </text>
    </svg>
  );
}

import { useDbStore } from "../stores/useDbStore.ts";

interface TeamLogoProps {
  teamName: string;
  className?: string;
  size?: number;
}

export function TeamLogo({ teamName, className = "h-7 w-7", size }: TeamLogoProps) {
  const meta = useDbStore((s) => s.teamMeta[teamName]);
  const color = meta?.color || "#EF231A";
  const code = (meta?.code || teamName.slice(0, 3) || "VCT").toUpperCase().slice(0, 4);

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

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

  const isExternalOrAbsolute =
    logoFile.startsWith("http") || logoFile.startsWith("data:") || logoFile.startsWith("/");

  const primarySrc = isExternalOrAbsolute ? logoFile : `/logos/${logoFile}`;
  const secondarySrc = isExternalOrAbsolute ? null : `/${logoFile}`;

  // 0 = /logos/<club>.png, 1 = /<club>.png, 2 = custom club code badge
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
    <span
      title={teamName}
      aria-label={teamName}
      style={{
        width: size,
        height: size,
        borderColor: color
      }}
      className={`inline-flex shrink-0 items-center justify-center rounded-md border bg-elevated font-display-vct text-[11px] font-bold tracking-wider text-ink select-none ${className}`}
    >
      {code}
    </span>
  );
}

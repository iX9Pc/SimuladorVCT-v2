import { useEffect, useState } from "react";
import { OPEN_CIRCUIT_CLUBS } from "../features/legend/constants.ts";
import { useDbStore } from "../stores/useDbStore.ts";
import { useManagerStore } from "../stores/useManagerStore.ts";

const OPEN_CLUB_META: Record<
  string,
  { logo?: string; logoFallback?: string; logoCls?: string; color: string; code: string }
> = Object.fromEntries(
  OPEN_CIRCUIT_CLUBS.map((c) => [
    c.name,
    {
      logo: c.logo,
      logoFallback: c.logoFallback,
      logoCls: c.logoCls,
      color: c.color,
      code: c.code
    }
  ])
);

interface TeamLogoProps {
  teamName: string;
  className?: string;
  size?: number;
}

export function TeamLogo({ teamName, className = "h-7 w-7", size }: TeamLogoProps) {
  const dbMeta = useDbStore((s) => s.teamMeta[teamName]);
  const mgrCustomLogo = useManagerStore((s) =>
    s.career && s.career.userTeam === teamName && s.career.customClub?.isCustomClub
      ? s.career.customClub.logoDataUrl || ""
      : ""
  );
  const mgrClub = useManagerStore((s) => s.career?.clubs?.[teamName]);
  const openMeta = OPEN_CLUB_META[teamName];

  const logoFile = mgrCustomLogo || mgrClub?.logoFile || dbMeta?.logo || openMeta?.logo || "";
  const fallbackFile = openMeta?.logoFallback || "";
  const color = mgrClub?.color || dbMeta?.color || openMeta?.color || "#EF231A";
  const code = (mgrClub?.code || dbMeta?.code || openMeta?.code || teamName.slice(0, 3) || "VCT")
    .toUpperCase()
    .slice(0, 4);
  const logoCls = mgrCustomLogo ? "" : dbMeta?.logoCls || openMeta?.logoCls || "";
  const isCustomBadge = !logoFile || logoFile.startsWith("__custom__");

  const toCandidates = (file: string): string[] => {
    if (!file || file.startsWith("__custom__")) return [];
    const isExt = file.startsWith("http") || file.startsWith("data:") || file.startsWith("/");
    return isExt ? [file] : [`/logos/${file}`, `/${file}`];
  };

  const candidates = [
    ...toCandidates(logoFile),
    ...toCandidates(fallbackFile)
  ];

  const [candidateIdx, setCandidateIdx] = useState<number>(isCustomBadge ? candidates.length : 0);

  const candidatesKey = candidates.join("|");
  useEffect(() => {
    setCandidateIdx(isCustomBadge ? candidates.length : 0);
  }, [candidatesKey, isCustomBadge, candidates.length]);

  if (candidateIdx < candidates.length) {
    return (
      <img
        src={candidates[candidateIdx]}
        alt={teamName}
        title={teamName}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        className={`team-logo-img shrink-0 object-contain ${className} ${logoCls}`.trim()}
        onError={() => setCandidateIdx((i) => i + 1)}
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

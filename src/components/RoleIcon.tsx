import { useEffect, useState } from "react";
import { getPrimaryRoleFromStr } from "../core/index.ts";

interface RoleIconProps {
  roleStr: string;
  className?: string;
}

function resolveRoleAsset(roleStr: string): { file: string | null; label: string } {
  const r = (roleStr || "").toLowerCase();
  if (
    r.startsWith("iniciador") ||
    (!r.startsWith("duelista") &&
      !r.startsWith("controlador") &&
      !r.startsWith("centinela") &&
      r.includes("iniciador"))
  ) {
    return { file: "iniciador.png", label: "Iniciador" };
  }
  if (
    r.startsWith("controlador") ||
    (!r.startsWith("duelista") && !r.startsWith("centinela") && r.includes("controlador"))
  ) {
    return { file: "controlador.png", label: "Controlador" };
  }
  if (r.startsWith("centinela") || (!r.startsWith("duelista") && r.includes("centinela"))) {
    return { file: "centinela.png", label: "Centinela" };
  }
  if (r.includes("duelista")) {
    return { file: "duelista.png", label: "Duelista" };
  }
  return { file: null, label: "Flex" };
}

function FlexIconSvg({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={`role-ico-svg ${className}`}
      aria-label="Flex"
    >
      <title>Flex</title>
      {/* 4-direction adaptive diamond emblem matching Valorant role silhouette */}
      <path
        d="M8 1.2L10.1 5.9L14.8 8L10.1 10.1L8 14.8L5.9 10.1L1.2 8L5.9 5.9L8 1.2Z"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <circle cx="8" cy="8" r="1.75" fill="currentColor" />
    </svg>
  );
}

function FallbackRoleSvg({ roleStr, className }: { roleStr: string; className: string }) {
  const role = getPrimaryRoleFromStr(roleStr);

  if (role === "Duelista") {
    return (
      <svg viewBox="0 0 16 16" fill="none" className={`role-ico-svg ${className}`} aria-label="Duelista">
        <title>Duelista</title>
        <path d="M8 1.5L13.5 8L8 14.5L2.5 8L8 1.5Z" stroke="currentColor" strokeWidth="1.4" />
        <path d="M8 4.8L10.8 8L8 11.2L5.2 8L8 4.8Z" fill="currentColor" />
      </svg>
    );
  }

  if (role === "Iniciador") {
    return (
      <svg viewBox="0 0 16 16" fill="none" className={`role-ico-svg ${className}`} aria-label="Iniciador">
        <title>Iniciador</title>
        <path
          d="M8 1.5V14.5M1.5 8H14.5M3.8 3.8L12.2 12.2M12.2 3.8L3.8 12.2"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
        />
        <circle cx="8" cy="8" r="2.1" fill="currentColor" />
      </svg>
    );
  }

  if (role === "Controlador") {
    return (
      <svg viewBox="0 0 16 16" fill="none" className={`role-ico-svg ${className}`} aria-label="Controlador">
        <title>Controlador</title>
        <circle cx="8" cy="8" r="5.6" stroke="currentColor" strokeWidth="1.4" />
        <circle cx="8" cy="8" r="2.2" fill="currentColor" />
      </svg>
    );
  }

  if (role === "Centinela") {
    return (
      <svg viewBox="0 0 16 16" fill="none" className={`role-ico-svg ${className}`} aria-label="Centinela">
        <title>Centinela</title>
        <path
          d="M8 1.75L13 3.75V7.9C13 11.15 10.85 13.45 8 14.4C5.15 13.45 3 11.15 3 7.9V3.75L8 1.75Z"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path d="M8 5V11M5.5 8H10.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    );
  }

  return <FlexIconSvg className={className} />;
}

export function RoleIcon({
  roleStr,
  className = "inline-block h-3.5 w-3.5 align-[-2px]"
}: RoleIconProps) {
  const { file, label } = resolveRoleAsset(roleStr);
  // 0 = /role.png, 1 = /roles/role.png, 2 = crisp SVG fallback
  const [stage, setStage] = useState<0 | 1 | 2>(file ? 0 : 2);

  useEffect(() => {
    setStage(file ? 0 : 2);
  }, [file]);

  if (!file) {
    return <FlexIconSvg className={className} />;
  }

  if (stage < 2) {
    const src = stage === 0 ? `/${file}` : `/roles/${file}`;
    return (
      <img
        src={src}
        alt={label}
        title={label}
        loading="lazy"
        decoding="async"
        className={`role-ico shrink-0 object-contain ${className}`}
        onError={() => {
          if (stage === 0) setStage(1);
          else setStage(2);
        }}
      />
    );
  }

  return <FallbackRoleSvg roleStr={roleStr} className={className} />;
}

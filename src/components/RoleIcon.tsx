import { useEffect, useState } from "react";

interface RoleIconProps {
  roleStr: string;
  className?: string;
}

function resolveRoleAsset(roleStr: string): { file: string; label: string; isFlex: boolean } {
  const r = (roleStr || "").toLowerCase();
  if (
    r.startsWith("iniciador") ||
    (!r.startsWith("duelista") &&
      !r.startsWith("controlador") &&
      !r.startsWith("centinela") &&
      r.includes("iniciador"))
  ) {
    return { file: "iniciador.png", label: "Iniciador", isFlex: false };
  }
  if (
    r.startsWith("controlador") ||
    (!r.startsWith("duelista") && !r.startsWith("centinela") && r.includes("controlador"))
  ) {
    return { file: "controlador.png", label: "Controlador", isFlex: false };
  }
  if (r.startsWith("centinela") || (!r.startsWith("duelista") && r.includes("centinela"))) {
    return { file: "centinela.png", label: "Centinela", isFlex: false };
  }
  if (r.includes("duelista")) {
    return { file: "duelista.png", label: "Duelista", isFlex: false };
  }
  return { file: "flex.svg", label: "Flex", isFlex: true };
}

export function RoleIcon({
  roleStr,
  className = "inline-block h-3.5 w-3.5 align-[-2px]"
}: RoleIconProps) {
  const { file, label, isFlex } = resolveRoleAsset(roleStr);
  const [src, setSrc] = useState<string>(`/roles/${file}`);

  useEffect(() => {
    setSrc(`/roles/${file}`);
  }, [file]);

  return (
    <img
      src={src}
      alt={label}
      title={label}
      loading="lazy"
      decoding="async"
      className={`role-ico shrink-0 object-contain ${className}`}
      onError={() => {
        if (!isFlex && src === `/roles/${file}`) {
          setSrc(`/${file}`);
        }
      }}
    />
  );
}

import { getPrimaryRoleFromStr } from "../core/index.ts";

interface RoleIconProps {
  roleStr: string;
  className?: string;
}

export function RoleIcon({ roleStr, className = "inline-block h-3.5 w-3.5 align-[-2px]" }: RoleIconProps) {
  const role = getPrimaryRoleFromStr(roleStr);

  if (role === "Duelista") {
    return (
      <svg
        viewBox="0 0 16 16"
        fill="none"
        className={className}
        aria-label="Duelista"
      >
        <title>Duelista</title>
        <path
          d="M8 1.5L13.5 8L8 14.5L2.5 8L8 1.5Z"
          stroke="currentColor"
          strokeWidth="1.4"
        />
        <path d="M8 4.8L10.8 8L8 11.2L5.2 8L8 4.8Z" fill="currentColor" />
      </svg>
    );
  }

  if (role === "Iniciador") {
    return (
      <svg
        viewBox="0 0 16 16"
        fill="none"
        className={className}
        aria-label="Iniciador"
      >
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
      <svg
        viewBox="0 0 16 16"
        fill="none"
        className={className}
        aria-label="Controlador"
      >
        <title>Controlador</title>
        <circle cx="8" cy="8" r="5.6" stroke="currentColor" strokeWidth="1.4" />
        <circle cx="8" cy="8" r="2.2" fill="currentColor" />
      </svg>
    );
  }

  if (role === "Centinela") {
    return (
      <svg
        viewBox="0 0 16 16"
        fill="none"
        className={className}
        aria-label="Centinela"
      >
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

  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      aria-label="Flex"
    >
      <title>Flex</title>
      <rect x="2.5" y="2.5" width="4.4" height="4.4" rx="0.8" stroke="currentColor" strokeWidth="1.3" />
      <rect x="9.1" y="2.5" width="4.4" height="4.4" rx="0.8" stroke="currentColor" strokeWidth="1.3" />
      <rect x="2.5" y="9.1" width="4.4" height="4.4" rx="0.8" stroke="currentColor" strokeWidth="1.3" />
      <rect x="9.1" y="9.1" width="4.4" height="4.4" rx="0.8" fill="currentColor" />
    </svg>
  );
}

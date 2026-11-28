import type { ManagerPlayer, ManagerProfile, PotScoutTag } from "./types.ts";

export interface ManagerCountryOption {
  code: string;
  name: string;
  flag: string;
}

export const MANAGER_COUNTRIES: readonly ManagerCountryOption[] = [
  { code: "PE", name: "Perú", flag: "🇵🇪" },
  { code: "CL", name: "Chile", flag: "🇨🇱" },
  { code: "AR", name: "Argentina", flag: "🇦🇷" },
  { code: "MX", name: "México", flag: "🇲🇽" },
  { code: "ES", name: "España", flag: "🇪🇸" },
  { code: "CO", name: "Colombia", flag: "🇨🇴" },
  { code: "BR", name: "Brasil", flag: "🇧🇷" },
  { code: "UY", name: "Uruguay", flag: "🇺🇾" },
  { code: "EC", name: "Ecuador", flag: "🇪🇨" },
  { code: "VE", name: "Venezuela", flag: "🇻🇪" },
  { code: "US", name: "Estados Unidos", flag: "🇺🇸" },
  { code: "CA", name: "Canadá", flag: "🇨🇦" },
  { code: "KR", name: "Corea del Sur", flag: "🇰🇷" },
  { code: "JP", name: "Japón", flag: "🇯🇵" },
  { code: "FR", name: "Francia", flag: "🇫🇷" },
  { code: "GB", name: "Reino Unido", flag: "🇬🇧" },
  { code: "DE", name: "Alemania", flag: "🇩🇪" },
  { code: "TR", name: "Turquía", flag: "🇹🇷" },
  { code: "CN", name: "China", flag: "🇨🇳" },
  { code: "INT", name: "Internacional", flag: "🌎" }
] as const;

export const DEFAULT_MANAGER_PROFILE: ManagerProfile = {
  name: "Manager",
  countryCode: "INT",
  countryName: "Internacional",
  flag: "🌎"
};

export function findCountryOption(code: string): ManagerCountryOption {
  return (
    MANAGER_COUNTRIES.find((c) => c.code === code) ||
    MANAGER_COUNTRIES[MANAGER_COUNTRIES.length - 1]
  );
}

export function normalizeManagerProfile(
  raw?: Partial<ManagerProfile> | null
): ManagerProfile {
  const cleanName = (raw?.name || "").trim().slice(0, 22) || DEFAULT_MANAGER_PROFILE.name;
  const country = findCountryOption(raw?.countryCode || DEFAULT_MANAGER_PROFILE.countryCode);
  return {
    name: cleanName,
    countryCode: country.code,
    countryName: country.name,
    flag: raw?.flag || country.flag
  };
}

export function formatManagerDisplay(profile?: ManagerProfile | null): string {
  const norm = normalizeManagerProfile(profile);
  return `${norm.flag} ${norm.name}`;
}

export function getManagerTag(profile?: ManagerProfile | null): string {
  return normalizeManagerProfile(profile).name;
}

/* ═══════════════════════════════════════════════════════════════
   POTENCIAL INCIERTO EN ACADEMIA / OJEO CON RIESGO DE BUST Y SLEEPER
═══════════════════════════════════════════════════════════════ */

function clampInt(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

/**
 * Margen de error (±pts) del rango visible de potencial según Instalaciones de Cantera:
 * Nv. 1: ±8 · Nv. 2: ±7 · Nv. 3: ±5 · Nv. 4: ±4 · Nv. 5: ±3
 */
export function getAcademyUncertaintyMargin(academyLabLevel = 1): number {
  const lvl = clampInt(academyLabLevel, 1, 5);
  const table: Record<number, number> = { 1: 8, 2: 7, 3: 5, 4: 4, 5: 3 };
  return table[lvl] ?? 8;
}

export function getPotScoutTag(potEstMax: number): PotScoutTag {
  if (potEstMax >= 92) return "PROYECCIÓN ÉLITE?";
  if (potEstMax >= 87) return "TALENTO BRUTO?";
  return "PERFIL SÓLIDO";
}

/**
 * Genera el rango visible [potEstMin, potEstMax] a partir de potReal oculto:
 * - ~70% normal: potReal cae dentro del rango visible
 * - ~15% sleeper: potReal queda POR ENCIMA del máximo visible (gema tapada)
 * - ~15% bust: potReal queda POR DEBAJO del mínimo visible (promesa inflada que no revienta)
 */
export function rollUncertainPotRange(
  realPot: number,
  ovr: number,
  academyLabLevel = 1
): { potEstMin: number; potEstMax: number; potScoutTag: PotScoutTag } {
  const safeReal = Math.max(realPot, ovr);
  const margin = getAcademyUncertaintyMargin(academyLabLevel);
  const width = clampInt(margin * 1.45, 5, 13);
  const roll = Math.random();

  let potEstMin: number;
  let potEstMax: number;

  if (roll < 0.15) {
    // Sleeper (~15%): la proyección subestima su techo real
    const underBias = 2 + Math.floor(Math.random() * Math.max(2, Math.round(margin * 0.65)));
    potEstMax = clampInt(safeReal - underBias, Math.max(ovr + 1, 77), 95);
    potEstMin = clampInt(potEstMax - width, Math.max(ovr, 72), potEstMax - 3);
  } else if (roll < 0.30) {
    // Bust (~15%): el informe sobrevalora su techo real (incluso un PROYECCIÓN ÉLITE? puede ser 81 real)
    const overBias = 2 + Math.floor(Math.random() * Math.max(3, Math.round(margin * 0.85)));
    potEstMin = clampInt(safeReal + overBias, Math.max(ovr + 2, 80), 92);
    potEstMax = clampInt(potEstMin + width, potEstMin + 4, 99);
  } else {
    // Normal (~70%): el potencial real cae dentro del rango
    const lowShare = Math.floor(Math.random() * (width - 2)) + 1;
    potEstMin = clampInt(safeReal - lowShare, Math.max(ovr, 73), 94);
    potEstMax = clampInt(potEstMin + width, Math.max(safeReal, potEstMin + 3), 99);
  }

  if (potEstMax < potEstMin + 3) {
    potEstMax = Math.min(99, potEstMin + 3);
  }
  if (potEstMin < ovr) {
    potEstMin = ovr;
    potEstMax = Math.min(99, Math.max(potEstMax, potEstMin + 3));
  }

  return {
    potEstMin,
    potEstMax,
    potScoutTag: getPotScoutTag(potEstMax)
  };
}

/**
 * Informe individual pagado ($5,000): afina el rango visible acercándolo mucho más al potReal
 * (sin quitar del todo el "?" hasta probarlo en escenario oficial).
 */
export function refineUncertainPotRange(
  realPot: number,
  ovr: number,
  academyLabLevel = 1
): { potEstMin: number; potEstMax: number; potScoutTag: PotScoutTag } {
  const safeReal = Math.max(realPot, ovr);
  const baseMargin = getAcademyUncertaintyMargin(academyLabLevel);
  const tightHalf = Math.max(2, Math.floor(baseMargin / 2.2));
  const jitter = Math.floor(Math.random() * 3) - 1;
  const center = clampInt(safeReal + jitter, Math.max(ovr + 1, 75), 97);
  const potEstMin = clampInt(center - tightHalf, Math.max(ovr, 74), 95);
  const potEstMax = clampInt(center + tightHalf, potEstMin + 2, 99);

  return {
    potEstMin,
    potEstMax,
    potScoutTag: getPotScoutTag(potEstMax)
  };
}

export function isPlayerPotHidden(p: Pick<ManagerPlayer, "potRevealed" | "potEstMin" | "potEstMax">): boolean {
  return (
    p.potRevealed === false &&
    typeof p.potEstMin === "number" &&
    typeof p.potEstMax === "number"
  );
}

export function formatPlayerPotDisplay(
  p: Pick<ManagerPlayer, "pot" | "potRevealed" | "potEstMin" | "potEstMax">,
  ovr: number
): string {
  if (isPlayerPotHidden(p)) {
    return `${p.potEstMin}–${p.potEstMax}?`;
  }
  return String(Math.max(p.pot || ovr, ovr));
}

export interface ResolvedClubAccent {
  accent: string;
  contrast: "#0B0B0E" | "#FFFFFF";
  glowSoft: string;
  borderTint: string;
  isFallback: boolean;
}

const NEUTRAL_ACCENT_DARK = "#A1A1AA";
const NEUTRAL_ACCENT_LIGHT = "#52525B";

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function parseHexColor(raw?: string | null): [number, number, number] | null {
  if (!raw || typeof raw !== "string") return null;
  const clean = raw.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [r, g, b];
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return [r, g, b];
  }
  return null;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }
  return [h, s * 100, l * 100];
}

export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hn = ((h % 360) + 360) % 360;
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hn < 60) [r1, g1, b1] = [c, x, 0];
  else if (hn < 120) [r1, g1, b1] = [x, c, 0];
  else if (hn < 180) [r1, g1, b1] = [0, c, x];
  else if (hn < 240) [r1, g1, b1] = [0, x, c];
  else if (hn < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return [(r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255];
}

export function relativeLuminance(hex: string): number {
  const rgb = parseHexColor(hex);
  if (!rgb) return 0;
  const linear = rgb.map((ch) => {
    const v = ch / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

export function wcagContrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const hi = Math.max(lumA, lumB);
  const lo = Math.min(lumA, lumB);
  return (hi + 0.05) / (lo + 0.05);
}

export function pickBestContrastText(bgHex: string): "#0B0B0E" | "#FFFFFF" {
  const darkRatio = wcagContrastRatio(bgHex, "#0B0B0E");
  const lightRatio = wcagContrastRatio(bgHex, "#FFFFFF");
  return darkRatio >= lightRatio ? "#0B0B0E" : "#FFFFFF";
}

function hexToRgba(hex: string, alpha: number): string {
  const rgb = parseHexColor(hex) || [161, 161, 170];
  return `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${alpha})`;
}

/**
 * Resuelve el color dinámico de acento de un club (D1: neutro pizarra en Agencia Libre o color ausente),
 * normaliza luminancia en HSL para evitar negros/blancos ilegibles, y calcula el contraste WCAG del CTA.
 */
export function resolveClubAccent(
  clubColor?: string | null,
  isFreeAgent = false,
  theme: "dark" | "light" = "dark"
): ResolvedClubAccent {
  const fallbackHex = theme === "light" ? NEUTRAL_ACCENT_LIGHT : NEUTRAL_ACCENT_DARK;

  if (isFreeAgent || !clubColor) {
    return {
      accent: fallbackHex,
      contrast: pickBestContrastText(fallbackHex),
      glowSoft: hexToRgba(fallbackHex, theme === "light" ? 0.12 : 0.14),
      borderTint: hexToRgba(fallbackHex, theme === "light" ? 0.35 : 0.42),
      isFallback: true
    };
  }

  const rgb = parseHexColor(clubColor);
  if (!rgb) {
    return {
      accent: fallbackHex,
      contrast: pickBestContrastText(fallbackHex),
      glowSoft: hexToRgba(fallbackHex, theme === "light" ? 0.12 : 0.14),
      borderTint: hexToRgba(fallbackHex, theme === "light" ? 0.35 : 0.42),
      isFallback: true
    };
  }

  let [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);

  if (theme === "dark") {
    // Aclarar colores oscuros o casi negros para visibilidad sobre #111115 / #18181E
    if (s < 10) {
      l = clamp(l, 54, 78);
    } else {
      l = clamp(l, 48, 66);
      s = clamp(s, 36, 92);
    }
  } else {
    // Oscurecer colores demasiado pálidos o blancos en modo claro
    if (s < 10) {
      l = clamp(l, 28, 46);
    } else {
      l = clamp(l, 34, 48);
      s = clamp(s, 38, 90);
    }
  }

  const [nr, ng, nb] = hslToRgb(h, s, l);
  let normalizedHex = rgbToHex(nr, ng, nb);

  // Salvaguarda final WCAG: garantizar >= 4.5:1 con #0B0B0E o #FFFFFF para el CTA
  const bestText = pickBestContrastText(normalizedHex);
  if (wcagContrastRatio(normalizedHex, bestText) < 4.5) {
    const adjustedL = bestText === "#0B0B0E" ? Math.min(72, l + 10) : Math.max(32, l - 10);
    const [ar, ag, ab] = hslToRgb(h, s, adjustedL);
    normalizedHex = rgbToHex(ar, ag, ab);
  }

  const contrast = pickBestContrastText(normalizedHex);
  return {
    accent: normalizedHex,
    contrast,
    glowSoft: hexToRgba(normalizedHex, theme === "light" ? 0.11 : 0.16),
    borderTint: hexToRgba(normalizedHex, theme === "light" ? 0.38 : 0.48),
    isFallback: false
  };
}

/**
 * Detecta colisión visual entre colores de dos clubes en el Hero de Próximo Partido.
 * Si la distancia en HSL cae bajo el umbral, el lado rival usa un neutro tintado.
 */
export function resolveHeroOpponentAccent(
  teamAHex: string,
  teamBRaw?: string | null,
  theme: "dark" | "light" = "dark"
): ResolvedClubAccent {
  const bResolved = resolveClubAccent(teamBRaw, false, theme);
  const rgbA = parseHexColor(teamAHex);
  const rgbB = parseHexColor(bResolved.accent);
  if (!rgbA || !rgbB) return bResolved;

  const [hA, sA, lA] = rgbToHsl(rgbA[0], rgbA[1], rgbA[2]);
  const [hB, sB, lB] = rgbToHsl(rgbB[0], rgbB[1], rgbB[2]);

  const rawHueDiff = Math.abs(hA - hB);
  const hueDist = Math.min(rawHueDiff, 360 - rawHueDiff);
  const satDist = Math.abs(sA - sB);
  const lumDist = Math.abs(lA - lB);

  const bothLowSat = sA < 18 && sB < 18;
  const colliding = bothLowSat
    ? lumDist < 22
    : hueDist < 26 && satDist < 32 && lumDist < 24;

  if (colliding) {
    // Neutro tintado frío/pizarra para separar visualmente el lado rival sin choque
    const neutralOpponent = theme === "light" ? "#64748B" : "#94A3B8";
    return {
      accent: neutralOpponent,
      contrast: pickBestContrastText(neutralOpponent),
      glowSoft: hexToRgba(neutralOpponent, theme === "light" ? 0.12 : 0.16),
      borderTint: hexToRgba(neutralOpponent, theme === "light" ? 0.35 : 0.42),
      isFallback: true
    };
  }

  return bResolved;
}

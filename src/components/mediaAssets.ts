import { useEffect, useState } from "react";

export type NewsVisualCategory = "RECORD" | "UPSET" | "RUMOR" | "DRAMA" | "OFICIAL";
export type TrophyGraphicTier = "champions" | "masters" | "regional" | "kickoff" | "open";

const IMAGE_EXTENSIONS = ["png", "webp", "jpg"] as const;

/**
 * Session-scoped in-memory caches so missing assets never trigger repeated network
 * requests or flicker when navigating tabs, slides, or match rounds.
 */
const failedUrls = new Set<string>();
const resolvedUrls = new Map<string, string>();
const naturalRatios = new Map<string, number>();

export function markMediaUrlFailed(url: string): void {
  failedUrls.add(url);
}

export function markMediaUrlLoaded(
  cacheKey: string,
  url: string,
  naturalWidth?: number,
  naturalHeight?: number
): number | null {
  resolvedUrls.set(cacheKey, url);
  if (naturalWidth && naturalHeight && naturalHeight > 0) {
    const ratio = naturalWidth / naturalHeight;
    naturalRatios.set(url, ratio);
    return ratio;
  }
  return naturalRatios.get(url) ?? null;
}

export function getCachedNaturalRatio(url: string | null): number | null {
  if (!url) return null;
  return naturalRatios.get(url) ?? null;
}

function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function getMapBackdropCandidates(mapName?: string | null): string[] {
  if (!mapName) return [];
  const slug = normalizeSlug(mapName);
  if (!slug) return [];
  return IMAGE_EXTENSIONS.map((ext) => `/maps/${slug}.${ext}`);
}

export interface NewsBackdropContext {
  id?: string;
  headline?: string;
  body?: string;
  teamsCount?: number;
}

function hashText(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function normalizeSearchText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const HISTORIC_TEAM_RE =
  /\b(campeon|campeones|bicampeon|tricampeon|titulo|titulos|champions|masters|dinastia|historic[ao]s?|racha|trofeo|ascenso|ascension|palmares|legado|hall of fame|salon de la fama|leyenda|invicto)\b/;
const PREVIA_RE =
  /\b(previa|arranca|comienza|inicio|inicia|temporada|kickoff|playoffs|clasico|revancha|duelo|enfrentamiento|choque|calendario|map pool|rotacion|se viene|rumbo a|semifinal|gran final|cuartos|octavos|debut|jornada)\b/;
const TEAM_ROSTER_RE =
  /\b(ficha|fichaje|fichajes|plantel|quinteto|roster|traspaso|renueva|renovacion|academia|suplente|titular|entrenador|coach|alineacion|vestuario|firma|contrato|tryout|escuadra|club|equipo)\b/;
const CLUB_RECORD_RE =
  /\b(racha|titulos|titulo|club|equipo|dinastia|palmares|mapa mas largo|internacionales|series ganadas)\b/;

export function resolveNewsBackdropSlugs(
  category: NewsVisualCategory,
  ctx?: NewsBackdropContext
): string[] {
  const baseSlug = category.toLowerCase();
  if (!ctx || (!ctx.headline && !ctx.body && !ctx.id)) {
    return [baseSlug, "generic"];
  }

  const text = normalizeSearchText(`${ctx.headline || ""} ${ctx.body || ""}`);
  const h = hashText(`${ctx.id || ""}|${ctx.headline || ""}`);
  const slugs: string[] = [];

  if (category === "RECORD") {
    if (CLUB_RECORD_RE.test(text)) {
      slugs.push("historic_team", "record2", "record");
    } else if (h % 2 === 1) {
      slugs.push("record2", "record");
    } else {
      slugs.push("record", "record2");
    }
  } else if (HISTORIC_TEAM_RE.test(text)) {
    if (category === "OFICIAL" || category === "UPSET" || h % 2 === 0) {
      slugs.push("historic_team", baseSlug);
    } else {
      slugs.push(baseSlug, "historic_team");
    }
  } else if (PREVIA_RE.test(text)) {
    slugs.push("previa", baseSlug);
  } else if (TEAM_ROSTER_RE.test(text)) {
    if (category === "OFICIAL" || (category === "RUMOR" && h % 2 === 1)) {
      slugs.push("team", baseSlug);
    } else if (category === "DRAMA" && h % 3 === 1) {
      slugs.push("team", baseSlug);
    } else {
      slugs.push(baseSlug, "team");
    }
  } else if (category === "OFICIAL" && (ctx.teamsCount ?? 0) > 0 && h % 2 === 1) {
    slugs.push("team", baseSlug);
  } else {
    slugs.push(baseSlug);
  }

  slugs.push("generic");
  return Array.from(new Set(slugs));
}

export function getNewsBackdropCandidates(
  category: NewsVisualCategory,
  ctx?: NewsBackdropContext
): string[] {
  const slugs = resolveNewsBackdropSlugs(category, ctx);
  const urls: string[] = [];
  for (const slug of slugs) {
    for (const ext of IMAGE_EXTENSIONS) {
      urls.push(`/news/${slug}.${ext}`);
    }
  }
  return urls;
}

export function getTrophyAssetCandidates(tier: TrophyGraphicTier): string[] {
  const primary = IMAGE_EXTENSIONS.map((ext) => `/trophies/trophy_${tier}.${ext}`);
  if (tier === "kickoff" || tier === "open") {
    const regionalFallback = IMAGE_EXTENSIONS.map((ext) => `/trophies/trophy_regional.${ext}`);
    return [...primary, ...regionalFallback];
  }
  return primary;
}

export function resolveTrophyGraphicTier(input: {
  tier?: string | null;
  title?: string | null;
  stage?: string | null;
}): TrophyGraphicTier {
  const rawTier = (input.tier || "").toUpperCase();
  const rawTitle = (input.title || "").toUpperCase();
  const rawStage = (input.stage || "").toUpperCase();
  const combined = `${rawTier} ${rawTitle} ${rawStage}`;

  if (rawTier === "CHAMPIONS" || /\bCHAMPIONS\b/.test(combined)) {
    return "champions";
  }
  if (rawTier === "MASTERS" || /\bMASTERS\b/.test(combined)) {
    return "masters";
  }
  if (rawTier === "KICKOFF" || /\bKICKOFF\b/.test(combined)) {
    return "kickoff";
  }
  if (
    rawTier === "OPEN" ||
    /\bOPEN\b|\bQUALIFIER\b|\bVCT CUP\b|\bCUPS?\b|\bCHALLENGERS\b/.test(combined)
  ) {
    return "open";
  }
  return "regional";
}

function findNextViableIndex(candidates: string[], startIndex: number): number {
  for (let i = startIndex; i < candidates.length; i++) {
    if (!failedUrls.has(candidates[i])) return i;
  }
  return candidates.length;
}

export interface ResilientImageState {
  src: string | null;
  naturalRatio: number | null;
  naturalWidth: number | null;
  isLoaded: boolean;
  handleLoad: (e: React.SyntheticEvent<HTMLImageElement>) => void;
  handleError: () => void;
}

/**
 * Resolves the first available local image candidate with session-wide caching,
 * aspect-ratio inspection, and instant fallback when none exist.
 */
export function useResilientImage(
  cacheKey: string,
  candidates: string[]
): ResilientImageState {
  const candidatesKey = candidates.join("|");

  const getInitialUrl = (): { idx: number; cached: string | null } => {
    const cached = resolvedUrls.get(cacheKey);
    if (cached && candidates.includes(cached) && !failedUrls.has(cached)) {
      return { idx: candidates.indexOf(cached), cached };
    }
    return { idx: findNextViableIndex(candidates, 0), cached: null };
  };

  const [state, setState] = useState<{
    key: string;
    idx: number;
    loadedUrl: string | null;
    ratio: number | null;
    width: number | null;
  }>(() => {
    const init = getInitialUrl();
    const initialSrc = init.idx < candidates.length ? candidates[init.idx] : null;
    return {
      key: `${cacheKey}::${candidatesKey}`,
      idx: init.idx,
      loadedUrl: init.cached,
      ratio: getCachedNaturalRatio(initialSrc),
      width: null
    };
  });

  useEffect(() => {
    const compositeKey = `${cacheKey}::${candidatesKey}`;
    setState((prev) => {
      if (prev.key === compositeKey) return prev;
      const init = getInitialUrl();
      const nextSrc = init.idx < candidates.length ? candidates[init.idx] : null;
      return {
        key: compositeKey,
        idx: init.idx,
        loadedUrl: init.cached,
        ratio: getCachedNaturalRatio(nextSrc),
        width: null
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey, candidatesKey]);

  const currentSrc = state.idx < candidates.length ? candidates[state.idx] : null;

  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    if (!currentSrc) return;
    const nw = e.currentTarget.naturalWidth || 0;
    const nh = e.currentTarget.naturalHeight || 0;
    const ratio = markMediaUrlLoaded(cacheKey, currentSrc, nw, nh);
    setState((prev) => ({
      ...prev,
      loadedUrl: currentSrc,
      ratio,
      width: nw || prev.width
    }));
  };

  const handleError = () => {
    if (!currentSrc) return;
    markMediaUrlFailed(currentSrc);
    if (resolvedUrls.get(cacheKey) === currentSrc) {
      resolvedUrls.delete(cacheKey);
    }
    setState((prev) => ({
      ...prev,
      idx: findNextViableIndex(candidates, prev.idx + 1),
      loadedUrl: null,
      ratio: null,
      width: null
    }));
  };

  return {
    src: currentSrc,
    naturalRatio: state.ratio,
    naturalWidth: state.width,
    isLoaded: Boolean(currentSrc && state.loadedUrl === currentSrc),
    handleLoad,
    handleError
  };
}

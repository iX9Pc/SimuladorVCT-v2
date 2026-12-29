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

export function getNewsBackdropCandidates(category: NewsVisualCategory): string[] {
  const slug = category.toLowerCase();
  const specific = IMAGE_EXTENSIONS.map((ext) => `/news/${slug}.${ext}`);
  const generic = IMAGE_EXTENSIONS.map((ext) => `/news/generic.${ext}`);
  return [...specific, ...generic];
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

import { ChevronLeft, ChevronRight, ArrowRight, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { TeamLogo } from "./TeamLogo.tsx";
import {
  getNewsBackdropCandidates,
  resolveNewsBackdropSlugs,
  useResilientImage,
  type NewsBackdropContext,
  type NewsVisualCategory
} from "./mediaAssets.ts";

export interface CarouselNewsItem {
  id: string;
  cat: NewsVisualCategory;
  headline: string;
  body: string;
  quote?: string;
  source?: string;
  dateLabel: string;
  teams: string[];
  hot?: boolean;
  recordComparison?: {
    before: string;
    after: string;
    dethroned?: string;
  };
}

export interface NewsCarouselProps {
  items: CarouselNewsItem[];
  variant?: "hub" | "featured";
  sectionTitle?: string;
  emptyTitle?: string;
  emptyBody?: string;
  onViewAll?: () => void;
  viewAllLabel?: string;
  maxSlides?: number;
}

const CATEGORY_META: Record<
  NewsVisualCategory,
  {
    label: string;
    accent: string;
    bgFrom: string;
    bgVia: string;
    bgTo: string;
    gridTint: string;
  }
> = {
  RECORD: {
    label: "Récord Histórico VCT",
    accent: "#F5B731",
    bgFrom: "#1C1406",
    bgVia: "#261B07",
    bgTo: "#0D0B09",
    gridTint: "rgba(245, 183, 49, 0.22)"
  },
  UPSET: {
    label: "Sorpresa del Circuito",
    accent: "#FB923C",
    bgFrom: "#1B110A",
    bgVia: "#281509",
    bgTo: "#0D0B0E",
    gridTint: "rgba(251, 146, 60, 0.20)"
  },
  RUMOR: {
    label: "Rumores de Mercado",
    accent: "#A78BFA",
    bgFrom: "#120E1D",
    bgVia: "#1B1330",
    bgTo: "#0B0B11",
    gridTint: "rgba(167, 139, 250, 0.20)"
  },
  DRAMA: {
    label: "Tensión y Vestuario",
    accent: "#EF231A",
    bgFrom: "#1D0B0D",
    bgVia: "#290D10",
    bgTo: "#0C0A0C",
    gridTint: "rgba(239, 35, 26, 0.22)"
  },
  OFICIAL: {
    label: "Anuncio Oficial",
    accent: "#38BDF8",
    bgFrom: "#08141E",
    bgVia: "#0B1E2E",
    bgTo: "#090C11",
    gridTint: "rgba(56, 189, 248, 0.20)"
  }
};

function NewsFallbackStageArt({ cat }: { cat: NewsVisualCategory }) {
  const meta = CATEGORY_META[cat];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      style={{
        background: `linear-gradient(128deg, ${meta.bgFrom} 0%, ${meta.bgVia} 52%, ${meta.bgTo} 100%)`
      }}
    >
      {/* Subtle stage lighting beams + architectural broadcast geometry */}
      <div
        className="absolute -right-16 -top-16 h-64 w-64 rounded-full blur-3xl opacity-30"
        style={{ background: `radial-gradient(circle, ${meta.accent} 0%, transparent 70%)` }}
      />
      <div
        className="absolute -left-20 bottom-0 h-48 w-64 rounded-full blur-3xl opacity-15"
        style={{ background: `radial-gradient(circle, ${meta.accent} 0%, transparent 75%)` }}
      />

      <svg
        viewBox="0 0 960 320"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        fill="none"
      >
        <g stroke={meta.gridTint} strokeWidth="1">
          <line x1="0" y1="80" x2="960" y2="80" strokeDasharray="3 8" />
          <line x1="0" y1="160" x2="960" y2="160" />
          <line x1="0" y1="240" x2="960" y2="240" strokeDasharray="3 8" />
          <line x1="680" y1="0" x2="560" y2="320" />
          <line x1="760" y1="0" x2="640" y2="320" />
          <line x1="840" y1="0" x2="720" y2="320" />
        </g>

        {/* Broadcast arena geometric rings on right anchor */}
        <g stroke={meta.accent} strokeOpacity="0.28" strokeWidth="1.25">
          <circle cx="800" cy="145" r="88" strokeDasharray="6 6" />
          <circle cx="800" cy="145" r="52" />
          <path d="M775 145 H825 M800 120 V170" strokeOpacity="0.4" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Dedicated proportional media viewport for NewsCarousel slides & full-article modal.
 * Keeps every photo vivid, centered, and unclipped instead of stretching across an ultrawide banner:
 * - Portrait / square (< 1.32): full uncropped image dead-center (object-contain) over a soft blurred ambient fill.
 * - 3:2 / 4:3 landscape (1.32 - 1.62): object-cover framed at 50% 35% so trophies/heads/arenas stay intact.
 * - 16:9 widescreen (>= 1.62): crisp full-bleed object-cover centered dead-center.
 */
function NewsMediaFrame({
  cat,
  headline,
  context,
  className = ""
}: {
  cat: NewsVisualCategory;
  headline: string;
  context?: NewsBackdropContext;
  className?: string;
}) {
  const primarySlug = useMemo(
    () => resolveNewsBackdropSlugs(cat, context)[0] || cat.toLowerCase(),
    [cat, context]
  );
  const candidates = useMemo(
    () => getNewsBackdropCandidates(cat, context),
    [cat, context]
  );
  const img = useResilientImage(`news:${cat}:${primarySlug}`, candidates);

  const isPortraitOrSquare = img.naturalRatio !== null && img.naturalRatio < 1.32;
  const isClassicLandscape =
    img.naturalRatio !== null && img.naturalRatio >= 1.32 && img.naturalRatio < 1.62;

  return (
    <div
      className={`relative overflow-hidden select-none bg-[#07080c] ${className}`}
    >
      <NewsFallbackStageArt cat={cat} />

      {img.src && isPortraitOrSquare && (
        /* Soft blurred ambient fill so square/vertical images have seamless edges */
        <img
          src={img.src}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className={`pointer-events-none absolute inset-0 h-full w-full object-cover scale-110 blur-2xl brightness-[0.42] transition-opacity duration-300 ${
            img.isLoaded ? "opacity-90" : "opacity-0"
          }`}
        />
      )}

      {img.src && (
        <img
          src={img.src}
          alt={headline}
          referrerPolicy="no-referrer"
          loading="eager"
          decoding="async"
          onLoad={img.handleLoad}
          onError={img.handleError}
          className={`relative z-10 h-full w-full transition-opacity duration-300 ${
            isPortraitOrSquare
              ? "object-contain object-center"
              : isClassicLandscape
              ? "object-cover object-[50%_35%]"
              : "object-cover object-center"
          } ${img.isLoaded ? "opacity-100" : "opacity-0"}`}
        />
      )}

      {/* Subtle polish vignette only at outer edges so the photo stays bright and crisp */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20"
        style={{
          background:
            "linear-gradient(180deg, rgba(7,8,12,0.12) 0%, transparent 25%, transparent 78%, rgba(7,8,12,0.28) 100%)"
        }}
      />
    </div>
  );
}

/**
 * Editorial visual news carousel shared across Manager Hub, Manager News,
 * Legend Week Hub, and Legend Press tab.
 */
export function NewsCarousel({
  items,
  variant = "hub",
  sectionTitle,
  emptyTitle = "Sin titulares destacados todavía",
  emptyBody = "Avanza tu semana competitiva o disputa tu próxima serie oficial para generar cobertura del circuito VCT.",
  onViewAll,
  viewAllLabel = "Ver todas en Noticias",
  maxSlides = 6
}: NewsCarouselProps) {
  // Prioritize RECORD headlines, then hot news, preserving recency order within each bucket
  const slides = useMemo(() => {
    if (!items.length) return [];
    if (variant === "featured") {
      return items.slice(0, maxSlides);
    }
    const indexed = items.map((item, idx) => ({ item, idx }));
    indexed.sort((a, b) => {
      const score = (n: CarouselNewsItem) =>
        n.cat === "RECORD" ? 3 : n.hot ? 2 : n.cat === "UPSET" ? 1 : 0;
      const diff = score(b.item) - score(a.item);
      if (diff !== 0) return diff;
      return a.idx - b.idx;
    });
    return indexed.slice(0, maxSlides).map((x) => x.item);
  }, [items, variant, maxSlides]);

  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [expandedItem, setExpandedItem] = useState<CarouselNewsItem | null>(null);
  const touchStartX = useRef<number | null>(null);

  const safeIdx = slides.length > 0 ? activeIdx % slides.length : 0;
  const activeSlide = slides[safeIdx] || null;

  useEffect(() => {
    setActiveIdx(0);
  }, [slides.length, slides[0]?.id]);

  useEffect(() => {
    if (slides.length <= 1 || paused || expandedItem) return;
    if (typeof window !== "undefined") {
      const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      if (reduceMotion) return;
    }
    const timer = window.setInterval(() => {
      setActiveIdx((i) => (i + 1) % slides.length);
    }, 7500);
    return () => window.clearInterval(timer);
  }, [slides.length, paused, expandedItem]);

  useEffect(() => {
    if (!expandedItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpandedItem(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expandedItem]);

  const goPrev = () => {
    if (slides.length <= 1) return;
    setActiveIdx((i) => (i - 1 + slides.length) % slides.length);
  };

  const goNext = () => {
    if (slides.length <= 1) return;
    setActiveIdx((i) => (i + 1) % slides.length);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      goPrev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      goNext();
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) > 42) {
      if (delta < 0) goNext();
      else goPrev();
    }
  };

  if (!activeSlide) {
    return (
      <section
        aria-label={sectionTitle || "Noticias VCT"}
        className="relative overflow-hidden rounded-xl border border-line bg-[#0b0d13] text-white"
      >
        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_320px] lg:grid-cols-[minmax(0,1fr)_370px]">
          <div className="relative flex flex-col justify-between gap-4 px-5 py-5 sm:px-6">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-[11px] font-semibold tracking-wider text-sky-300">
                {sectionTitle || "Cobertura VCT"}
              </span>
              {onViewAll && (
                <button
                  type="button"
                  onClick={onViewAll}
                  className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-white/85 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{viewAllLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="max-w-2xl space-y-1.5">
              <h3 className="m-0 font-display-vct text-2xl font-bold tracking-wide text-white">
                {emptyTitle}
              </h3>
              <p className="m-0 text-xs sm:text-sm text-white/75 leading-relaxed">{emptyBody}</p>
            </div>
          </div>
          <NewsMediaFrame
            cat="OFICIAL"
            headline={emptyTitle}
            context={{ headline: "previa temporada", body: emptyBody }}
            className="aspect-[16/9] md:aspect-auto md:h-full md:min-h-[180px] border-t md:border-t-0 md:border-l border-white/10"
          />
        </div>
      </section>
    );
  }

  const catMeta = CATEGORY_META[activeSlide.cat] || CATEGORY_META.OFICIAL;
  const gridColsCls =
    variant === "featured"
      ? "md:grid-cols-[minmax(0,1fr)_380px] lg:grid-cols-[minmax(0,1fr)_450px]"
      : "md:grid-cols-[minmax(0,1fr)_340px] lg:grid-cols-[minmax(0,1fr)_400px]";
  const mediaHeightCls =
    variant === "featured"
      ? "aspect-[16/9] md:aspect-auto md:h-[260px] lg:h-[275px]"
      : "aspect-[16/9] md:aspect-auto md:h-[220px] lg:h-[235px]";

  return (
    <>
      <section
        aria-label={sectionTitle || "Carrusel de Noticias VCT"}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocusCapture={() => setPaused(true)}
        onBlurCapture={() => setPaused(false)}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="relative overflow-hidden rounded-xl border border-line-strong bg-[#0b0d13] text-white outline-none focus-visible:ring-2 focus-visible:ring-vct"
      >
        {/* Top category accent hairline */}
        <div
          className="h-[2px] w-full"
          style={{
            background: `linear-gradient(90deg, ${catMeta.accent} 0%, transparent 72%)`
          }}
        />

        {/* Split Editorial Layout: Copy Left, Dedicated Proportional Media Right */}
        <div className={`grid grid-cols-1 ${gridColsCls}`}>
          {/* Left Column: Editorial Headline, Summary & Controls */}
          <div
            className="relative flex flex-col justify-between gap-3.5 px-5 py-4 sm:px-6 sm:py-5 order-2 md:order-1"
            style={{
              background: `radial-gradient(circle at 0% 0%, ${catMeta.bgVia} 0%, #0b0d13 62%)`
            }}
          >
            {/* Top bar: unboxed metadata + counter / view-all */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] tabular-nums min-w-0">
                <span className="font-bold tracking-wide" style={{ color: catMeta.accent }}>
                  {catMeta.label}
                </span>
                {activeSlide.source && (
                  <>
                    <span className="text-white/40" aria-hidden="true">·</span>
                    <span className="text-white/75 truncate">{activeSlide.source}</span>
                  </>
                )}
                <span className="text-white/40" aria-hidden="true">·</span>
                <span className="text-white/60 whitespace-nowrap">{activeSlide.dateLabel}</span>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {slides.length > 1 && (
                  <span className="font-mono text-[11px] text-white/60 tabular-nums whitespace-nowrap">
                    {safeIdx + 1} / {slides.length}
                  </span>
                )}
                {onViewAll && (
                  <button
                    type="button"
                    onClick={onViewAll}
                    className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-white/85 hover:text-white underline-offset-4 hover:underline transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>{viewAllLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                  </button>
                )}
              </div>
            </div>

            {/* Center headline & body */}
            <div className="space-y-1.5 my-auto">
              <h3 className="m-0 font-display-vct text-xl sm:text-[26px] font-bold leading-[1.12] tracking-wide text-white text-balance">
                {activeSlide.headline}
              </h3>

              {activeSlide.recordComparison && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11.5px] tabular-nums text-amber-200">
                  <span>
                    Antes: <strong className="text-white/85">{activeSlide.recordComparison.before}</strong>
                  </span>
                  <span aria-hidden="true" className="text-white/40">→</span>
                  <span>
                    Nueva marca: <strong className="text-amber-300">{activeSlide.recordComparison.after}</strong>
                  </span>
                  {activeSlide.recordComparison.dethroned && (
                    <>
                      <span aria-hidden="true" className="text-white/40">·</span>
                      <span className="text-white/75">
                        Destronado: <strong className="text-white">{activeSlide.recordComparison.dethroned}</strong>
                      </span>
                    </>
                  )}
                </div>
              )}

              <p className="m-0 text-xs sm:text-[13px] leading-relaxed text-white/78 line-clamp-2">
                {activeSlide.body}
              </p>
            </div>

            {/* Bottom bar: Teams + Read Full Note + Slide Navigation */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-white/10">
              <div className="flex flex-wrap items-center gap-3 min-w-0">
                {activeSlide.teams.length > 0 && (
                  <div className="flex items-center gap-2.5 min-w-0">
                    {activeSlide.teams.slice(0, 2).map((teamName) => (
                      <span
                        key={`${activeSlide.id}-${teamName}`}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-white/90 min-w-0"
                      >
                        <TeamLogo teamName={teamName} className="h-4 w-4 shrink-0" />
                        <span className="truncate max-w-[130px]">{teamName}</span>
                      </span>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setExpandedItem(activeSlide)}
                  className="font-mono text-[11px] font-semibold text-white/90 hover:text-white underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Leer nota completa
                </button>
              </div>

              {slides.length > 1 && (
                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center gap-1.5" role="tablist" aria-label="Seleccionar titular">
                    {slides.map((s, idx) => {
                      const isActive = idx === safeIdx;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          aria-label={`Noticia ${idx + 1}: ${s.headline}`}
                          onClick={() => setActiveIdx(idx)}
                          className={`h-1.5 rounded-full transition-all cursor-pointer ${
                            isActive ? "w-5 bg-white" : "w-1.5 bg-white/35 hover:bg-white/65"
                          }`}
                        />
                      );
                    })}
                  </div>

                  <div className="ml-1 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={goPrev}
                      aria-label="Noticia anterior"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/20 bg-white/5 text-white/90 hover:bg-white/15 hover:border-white/40 transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={goNext}
                      aria-label="Siguiente noticia"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/20 bg-white/5 text-white/90 hover:bg-white/15 hover:border-white/40 transition-colors cursor-pointer"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Column (Top on mobile): Dedicated Unobstructed News Photo */}
          <NewsMediaFrame
            cat={activeSlide.cat}
            headline={activeSlide.headline}
            context={{
              id: activeSlide.id,
              headline: activeSlide.headline,
              body: activeSlide.body,
              teamsCount: activeSlide.teams.length
            }}
            className={`${mediaHeightCls} order-1 md:order-2 border-b md:border-b-0 md:border-l border-white/10`}
          />
        </div>
      </section>

      {/* Full Article Detail Modal */}
      {expandedItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={expandedItem.headline}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => setExpandedItem(null)}
        >
          <div
            className="relative w-full max-w-xl overflow-hidden rounded-xl border border-line-strong bg-surface text-ink shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative">
              <NewsMediaFrame
                cat={expandedItem.cat}
                headline={expandedItem.headline}
                context={{
                  id: expandedItem.id,
                  headline: expandedItem.headline,
                  body: expandedItem.body,
                  teamsCount: expandedItem.teams.length
                }}
                className="aspect-[16/9] max-h-64 w-full border-b border-line"
              />
              <button
                type="button"
                onClick={() => setExpandedItem(null)}
                aria-label="Cerrar noticia"
                className="absolute right-3 top-3 z-30 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/25 bg-black/65 text-white hover:bg-black/85 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <div className="flex flex-wrap items-center gap-x-2 font-mono text-[11px] text-ink-muted tabular-nums">
                  <span
                    className="font-bold"
                    style={{ color: (CATEGORY_META[expandedItem.cat] || CATEGORY_META.OFICIAL).accent }}
                  >
                    {(CATEGORY_META[expandedItem.cat] || CATEGORY_META.OFICIAL).label}
                  </span>
                  {expandedItem.source && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{expandedItem.source}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{expandedItem.dateLabel}</span>
                </div>
                <h3 className="mt-1.5 m-0 font-display-vct text-2xl font-bold leading-tight text-ink">
                  {expandedItem.headline}
                </h3>
              </div>

              {expandedItem.recordComparison && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warn/40 bg-warn/10 px-3.5 py-2.5 font-mono text-xs tabular-nums">
                  <span className="text-ink-secondary">
                    Antes: <b className="text-ink">{expandedItem.recordComparison.before}</b>
                  </span>
                  <span className="text-warn font-bold">
                    Nueva marca: {expandedItem.recordComparison.after}
                  </span>
                  {expandedItem.recordComparison.dethroned && (
                    <span className="text-ink-secondary">
                      Destronado: <b className="text-ink">{expandedItem.recordComparison.dethroned}</b>
                    </span>
                  )}
                </div>
              )}

              <p className="m-0 text-sm leading-relaxed text-ink-secondary">
                {expandedItem.body}
              </p>

              {expandedItem.quote && (
                <blockquote className="m-0 rounded-lg border border-line bg-elevated/60 px-4 py-3 text-xs italic leading-relaxed text-ink">
                  {expandedItem.quote}
                </blockquote>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-line">
                <div className="flex flex-wrap items-center gap-3">
                  {expandedItem.teams.map((teamName) => (
                    <span
                      key={`modal-${expandedItem.id}-${teamName}`}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-ink"
                    >
                      <TeamLogo teamName={teamName} className="h-4 w-4 shrink-0" />
                      <span>{teamName}</span>
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setExpandedItem(null)}
                  className="rounded-lg border border-line-strong bg-elevated px-4 py-2 font-mono text-xs font-semibold text-ink hover:bg-canvas transition-colors cursor-pointer whitespace-nowrap"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

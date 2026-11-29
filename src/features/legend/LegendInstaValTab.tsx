import { Heart, MapPin, MessageCircle, Sparkles, Tv } from "lucide-react";
import { useMemo, useState } from "react";
import { AgentIcon } from "../../components/AgentIcon.tsx";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import { resolveClubAccent } from "../../core/index.ts";
import { useLegendStore } from "../../stores/useLegendStore.ts";
import { useUiStore } from "../../stores/useUiStore.ts";
import {
  INSTAVAL_MAX_REWARDED_LIKES_PER_WEEK,
  INSTAVAL_MAX_REWARDED_REPLIES_PER_WEEK,
  getReplyPreviewText,
  renderInstaValPost
} from "./legendInstaVal.ts";
import type { InstaValPost, InstaValReplyTone } from "./types.ts";

type FeedFilter = "all" | "mine" | "pros";

const TONE_OPTIONS: ReadonlyArray<{
  tone: InstaValReplyTone;
  label: string;
  hint: string;
  accentClass: string;
}> = [
  {
    tone: "HUMILDE",
    label: "Humilde",
    hint: "+Rep, +Moral, +Coach",
    accentClass: "hover:border-emerald-400/60 hover:text-emerald-300"
  },
  {
    tone: "GRACIOSO",
    label: "Gracioso",
    hint: "+Hype, +Rep, +Moral",
    accentClass: "hover:border-sky-400/60 hover:text-sky-300"
  },
  {
    tone: "PICANTE",
    label: "Picante",
    hint: "++Hype, ±Rep / +Conf",
    accentClass: "hover:border-amber-400/60 hover:text-amber-300"
  }
];

function formatLikesCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(n);
}

export function LegendInstaValTab() {
  const C = useLegendStore((s) => s.career);
  const toggleInstaValLike = useLegendStore((s) => s.toggleInstaValLike);
  const replyToInstaValPost = useLegendStore((s) => s.replyToInstaValPost);
  const theme = useUiStore((s) => s.theme);

  const [filter, setFilter] = useState<FeedFilter>("all");

  const insta = C?.instaVal;
  const posts = insta?.posts ?? [];
  const likedSet = useMemo(() => new Set(insta?.likedIds ?? []), [insta?.likedIds]);
  const repliedMap = insta?.repliedIds ?? {};

  const filteredPosts = useMemo(() => {
    if (filter === "mine") return posts.filter((p) => p.authorRef.isUser);
    if (filter === "pros") return posts.filter((p) => !p.authorRef.isUser);
    return posts;
  }, [posts, filter]);

  if (!C || !insta) return null;

  const likesLeft = Math.max(
    0,
    INSTAVAL_MAX_REWARDED_LIKES_PER_WEEK - insta.weeklyActions.likesRewarded
  );
  const repliesLeft = Math.max(
    0,
    INSTAVAL_MAX_REWARDED_REPLIES_PER_WEEK - insta.weeklyActions.repliesRewarded
  );

  const renderGraphicCard = (post: InstaValPost, headline: string, subline: string, badgeText: string) => {
    const resolved = resolveClubAccent(
      post.ctx.clubColor || post.authorRef.clubColor,
      !post.ctx.clubColor && !post.authorRef.clubColor,
      theme
    );

    const cardBg =
      theme === "dark"
        ? `radial-gradient(circle at 18% 20%, ${resolved.borderTint}, transparent 58%), radial-gradient(circle at 86% 85%, ${resolved.glowSoft}, transparent 55%), linear-gradient(145deg, #16161d 0%, #0e0e13 100%)`
        : `radial-gradient(circle at 18% 20%, ${resolved.glowSoft}, transparent 60%), linear-gradient(145deg, #ffffff 0%, #f1f5f9 100%)`;

    return (
      <div
        className="relative aspect-[16/10] w-full overflow-hidden rounded-lg border select-none flex flex-col justify-between p-4"
        style={{
          background: cardBg,
          borderColor: resolved.borderTint
        }}
      >
        {/* Decorative subtle tactical SVG grid */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.12]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern id={`iv-grid-${post.id}`} width="24" height="24" patternUnits="userSpaceOnUse">
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke={resolved.accent}
                strokeWidth="0.7"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#iv-grid-${post.id})`} />
        </svg>

        {/* Top row: event badge + city/arena badge */}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <span
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em]"
            style={{
              backgroundColor: resolved.accent,
              color: resolved.contrast
            }}
          >
            {post.kind === "stream" ? (
              <Tv className="h-3 w-3" />
            ) : (
              <Sparkles className="h-3 w-3" />
            )}
            <span>{badgeText}</span>
          </span>

          {(post.ctx.city || post.ctx.arena) && (
            <span className="inline-flex items-center gap-1 rounded border border-line-strong bg-surface/85 px-2 py-0.5 font-mono text-[10px] font-semibold text-ink">
              <MapPin className="h-3 w-3 shrink-0" style={{ color: resolved.accent }} />
              <span className="truncate max-w-[160px]">
                {post.ctx.city || post.ctx.arena}
              </span>
            </span>
          )}
        </div>

        {/* Center row: club logo + agent icon + bold headline */}
        <div className="relative z-10 flex items-center gap-3.5 my-auto py-2">
          <div className="flex items-center -space-x-2 shrink-0">
            {post.ctx.clubName && (
              <span
                className="flex h-12 w-12 items-center justify-center rounded-xl border bg-surface/90 p-1.5 shadow-sm"
                style={{ borderColor: resolved.borderTint }}
              >
                <TeamLogo teamName={post.ctx.clubName} className="h-9 w-9 object-contain" />
              </span>
            )}
            {post.ctx.agentName && (
              <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-line-strong bg-elevated/95 p-1 shadow-sm">
                <AgentIcon agent={post.ctx.agentName} size={34} />
              </span>
            )}
            {!post.ctx.clubName && !post.ctx.agentName && (
              <span
                className="flex h-12 w-12 items-center justify-center rounded-xl border font-display-vct text-lg font-bold"
                style={{
                  borderColor: resolved.borderTint,
                  backgroundColor: "rgba(24,24,30,0.9)",
                  color: resolved.accent
                }}
              >
                {post.authorRef.displayName.slice(0, 2).toUpperCase()}
              </span>
            )}
          </div>

          <div className="min-w-0">
            <div className="font-display-vct text-xl sm:text-2xl font-bold uppercase tracking-wide text-ink leading-tight truncate">
              {headline}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-ink-secondary tabular-nums truncate">
              {subline}
            </div>
          </div>
        </div>

        {/* Bottom metadata strip */}
        <div className="relative z-10 flex items-center justify-between gap-2 pt-2 border-t border-white/10 font-mono text-[10px] uppercase tracking-wider text-ink-secondary">
          <span className="truncate">
            {post.authorRef.handle} · {post.ctx.phaseLabel}
          </span>
          <span className="shrink-0 tabular-nums font-semibold" style={{ color: resolved.accent }}>
            T{post.ctx.season}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Compact InstaVal Header & Filter Bar */}
      <div className="mgr-panel flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <b className="font-display-vct text-lg uppercase tracking-wider text-ink">
              INSTAVAL · RED VCT
            </b>
            <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded border border-line-strong bg-elevated text-ink-secondary">
              {posts.length} POSTS
            </span>
          </div>
          <p className="mt-0.5 font-mono text-[11px] text-ink-secondary">
            Likes con +1 Hype restantes esta semana:{" "}
            <b className={likesLeft > 0 ? "kd-pos" : "text-ink-muted"}>
              {likesLeft}/{INSTAVAL_MAX_REWARDED_LIKES_PER_WEEK}
            </b>{" "}
            · Respuestas con impacto:{" "}
            <b className={repliesLeft > 0 ? "kd-pos" : "text-ink-muted"}>
              {repliesLeft}/{INSTAVAL_MAX_REWARDED_REPLIES_PER_WEEK}
            </b>
          </p>
        </div>

        <div className="flex items-center gap-1.5" role="tablist" aria-label="Filtrar feed de InstaVal">
          {(
            [
              { id: "all", label: `Todos (${posts.length})` },
              {
                id: "mine",
                label: `Mis Posts (${posts.filter((p) => p.authorRef.isUser).length})`
              },
              {
                id: "pros",
                label: `Pros & Red (${posts.filter((p) => !p.authorRef.isUser).length})`
              }
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={`rounded-md border px-3 py-1.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                filter === f.id
                  ? "club-tab-active bg-elevated text-ink border-line-strong"
                  : "border-line bg-surface text-ink-secondary hover:text-ink"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Feed Cards Grid */}
      {filteredPosts.length === 0 ? (
        <div className="mgr-panel text-center py-8 font-mono text-xs text-ink-secondary">
          No hay publicaciones en esta categoría todavía. Juega partidos, haz stream o avanza la temporada para llenar tu feed.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredPosts.map((post) => {
            const rendered = renderInstaValPost(post, C.player.username);
            const isLiked = likedSet.has(post.id);
            const myReplyTone = repliedMap[post.id];
            const authorAccent = resolveClubAccent(
              post.authorRef.clubColor,
              !post.authorRef.clubColor,
              theme
            );
            const likesDisplay = formatLikesCount(post.baseLikes + (isLiked ? 1 : 0));

            return (
              <article
                key={post.id}
                className="rounded-xl border border-line bg-surface p-4 flex flex-col gap-3"
              >
                {/* Author Header */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border bg-elevated overflow-hidden"
                      style={{ borderColor: authorAccent.borderTint }}
                    >
                      {post.authorRef.clubName ? (
                        <TeamLogo
                          teamName={post.authorRef.clubName}
                          className="h-6 w-6 object-contain"
                        />
                      ) : (
                        <span
                          className="font-mono text-xs font-bold"
                          style={{ color: authorAccent.accent }}
                        >
                          {post.authorRef.displayName.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <b className="text-sm font-semibold text-ink truncate">
                          {post.authorRef.displayName}
                        </b>
                        <span className="font-mono text-[10px] text-ink-muted truncate">
                          {post.authorRef.handle}
                        </span>
                      </div>
                      <div className="font-mono text-[10px] uppercase tracking-wider text-ink-secondary">
                        {post.authorRef.roleBadge}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-[10px] text-ink-muted shrink-0">
                    T{post.ctx.season} · {post.ctx.phaseLabel}
                  </span>
                </div>

                {/* 16:10 CSS+SVG Graphic Card */}
                {renderGraphicCard(post, rendered.headline, rendered.subline, rendered.badgeText)}

                {/* Caption */}
                <p className="text-[13px] leading-relaxed text-ink">
                  <b className="mr-1.5 font-mono text-xs text-ink">{post.authorRef.handle}</b>
                  <span className="text-ink-secondary">{rendered.caption}</span>
                </p>

                {/* Like & Reply Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line">
                  <button
                    type="button"
                    onClick={() => toggleInstaValLike(post.id)}
                    aria-pressed={isLiked}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                      isLiked
                        ? "border-rose-500/60 bg-rose-500/15 text-rose-300"
                        : "border-line-strong bg-elevated text-ink-secondary hover:text-ink"
                    }`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${isLiked ? "fill-current" : ""}`} />
                    <span className="tabular-nums">{likesDisplay}</span>
                    {!isLiked && !post.authorRef.isUser && likesLeft > 0 && (
                      <span className="text-[9.5px] text-emerald-400">+1 Hype</span>
                    )}
                  </button>

                  {myReplyTone ? (
                    <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-ink-secondary">
                      <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Respondido ({myReplyTone})</span>
                    </span>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[10px] text-ink-muted mr-0.5">Responder:</span>
                      {TONE_OPTIONS.map((opt) => (
                        <button
                          key={opt.tone}
                          type="button"
                          title={opt.hint}
                          onClick={() => replyToInstaValPost(post.id, opt.tone)}
                          className={`rounded border border-line-strong bg-elevated px-2 py-1 font-mono text-[10.5px] font-semibold text-ink-secondary transition-colors cursor-pointer ${opt.accentClass}`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Reactive Fan Comments + User Reply */}
                <div className="space-y-1.5 rounded-lg bg-elevated/55 p-2.5 border border-line/70">
                  {rendered.comments.map((cm, i) => (
                    <div key={`${post.id}-c-${i}`} className="text-xs leading-snug">
                      <span className="font-mono text-[11px] font-semibold text-ink mr-1.5">
                        {cm.handle}
                      </span>
                      {cm.tag && (
                        <span className="mr-1.5 font-mono text-[9.5px] uppercase tracking-wider text-ink-muted">
                          [{cm.tag}]
                        </span>
                      )}
                      <span className="text-ink-secondary">{cm.text}</span>
                    </div>
                  ))}

                  {myReplyTone && (
                    <div className="pt-1.5 mt-1.5 border-t border-line text-xs leading-snug">
                      <span className="font-mono text-[11px] font-bold text-ink mr-1.5">
                        @{C.player.username.toLowerCase().replace(/[^a-z0-9_]/g, "")}
                      </span>
                      <span
                        className="mr-1.5 font-mono text-[9.5px] uppercase tracking-wider font-semibold"
                        style={{ color: "var(--club-accent)" }}
                      >
                        [{myReplyTone}]
                      </span>
                      <span className="text-ink">{getReplyPreviewText(myReplyTone, post)}</span>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Mandatory Fictional Network Disclaimer */}
      <p className="text-center font-mono text-[11px] text-ink-muted pt-1">
        InstaVal es una red ficticia dentro del juego.
      </p>
    </div>
  );
}

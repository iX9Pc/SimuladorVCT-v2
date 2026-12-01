import {
  Coffee,
  CornerDownRight,
  Heart,
  MapPin,
  MessageCircle,
  PenSquare,
  RefreshCw,
  Send,
  Sparkles,
  Tv,
  Users,
  X
} from "lucide-react";
import { useMemo, useState } from "react";
import { AgentIcon } from "../../components/AgentIcon.tsx";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import { BALANCE_CONFIG, makeStablePlayerId } from "../../core/balanceConfig.ts";
import { resolveClubAccent } from "../../core/index.ts";
import { useLegendStore } from "../../stores/useLegendStore.ts";
import { useUiStore } from "../../stores/useUiStore.ts";
import {
  INSTAVAL_MAX_REWARDED_LIKES_PER_WEEK,
  INSTAVAL_MAX_REWARDED_MANUAL_POSTS_PER_WEEK,
  INSTAVAL_MAX_REWARDED_REPLIES_PER_WEEK,
  MANUAL_POST_CATEGORIES,
  buildReplyPreview,
  getReplyPreviewText,
  getToneOptionsForRelation,
  renderAuthorBackReplyText,
  renderInstaValPost,
  renderReplyThreadUserText,
  resolvePostRelation
} from "./legendInstaVal.ts";
import type {
  InstaValAuthorRelation,
  InstaValManualPostCategory,
  InstaValPost,
  InstaValReplyTone
} from "./types.ts";

type FeedFilter = "all" | "mine" | "pros" | "social";

interface DraftReplyState {
  tone: InstaValReplyTone;
  variantIndex: number;
}

interface TaggableActor {
  playerId: string;
  displayName: string;
  clubName: string;
  isTeammate: boolean;
  label: string;
}

function formatLikesCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(n);
}

function relationLabel(rel: InstaValAuthorRelation): string {
  if (rel === "self") return "Tu perfil";
  if (rel === "teammate") return "Compañero";
  if (rel === "rival") return "Rival";
  if (rel === "media") return "Prensa VCT";
  return "Pro VCT";
}

function toneAccentClass(tone: InstaValReplyTone): string {
  if (tone === "HUMILDE") return "hover:border-emerald-400/60 hover:text-emerald-300";
  if (tone === "GRACIOSO") return "hover:border-sky-400/60 hover:text-sky-300";
  if (tone === "DIRECTO") return "hover:border-cyan-400/60 hover:text-cyan-300";
  return "hover:border-amber-400/60 hover:text-amber-300";
}

function toneActiveClass(tone: InstaValReplyTone): string {
  if (tone === "HUMILDE") return "border-emerald-400/70 bg-emerald-500/15 text-emerald-300";
  if (tone === "GRACIOSO") return "border-sky-400/70 bg-sky-500/15 text-sky-300";
  if (tone === "DIRECTO") return "border-cyan-400/70 bg-cyan-500/15 text-cyan-300";
  return "border-amber-400/70 bg-amber-500/15 text-amber-300";
}

export function LegendInstaValTab() {
  const C = useLegendStore((s) => s.career);
  const toggleInstaValLike = useLegendStore((s) => s.toggleInstaValLike);
  const replyToInstaValPost = useLegendStore((s) => s.replyToInstaValPost);
  const createManualInstaValPost = useLegendStore((s) => s.createManualInstaValPost);
  const theme = useUiStore((s) => s.theme);

  const [filter, setFilter] = useState<FeedFilter>("all");
  const [replyDrafts, setReplyDrafts] = useState<Record<string, DraftReplyState>>({});

  // Manual post composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [manualCategory, setManualCategory] = useState<InstaValManualPostCategory>("team_outing");
  const [manualCaption, setManualCaption] = useState(MANUAL_POST_CATEGORIES[0].defaultCaption);
  const [manualTaggedId, setManualTaggedId] = useState<string>("");
  const [manualError, setManualError] = useState<string | null>(null);

  const insta = C?.instaVal;
  const posts = insta?.posts ?? [];
  const likedSet = useMemo(() => new Set(insta?.likedIds ?? []), [insta?.likedIds]);
  const repliedMap = insta?.repliedIds ?? {};
  const replyThreads = insta?.replyThreads ?? {};
  const recentByAuthor = insta?.recentRepliesByAuthor ?? {};

  const filteredPosts = useMemo(() => {
    if (filter === "mine") return posts.filter((p) => p.authorRef.isUser);
    if (filter === "pros") return posts.filter((p) => !p.authorRef.isUser);
    if (filter === "social") return posts.filter((p) => p.kind === "social");
    return posts;
  }, [posts, filter]);

  // Build taggable actors list (current teammates + known rivalries + upcoming opponents)
  const taggableActors = useMemo<TaggableActor[]>(() => {
    if (!C) return [];
    const seen = new Set<string>();
    const list: TaggableActor[] = [];

    if (!C.isFreeAgent) {
      for (const tm of C.club.teammates) {
        const pid = makeStablePlayerId(tm.n);
        if (seen.has(pid)) continue;
        seen.add(pid);
        list.push({
          playerId: pid,
          displayName: tm.n,
          clubName: C.club.name,
          isTeammate: true,
          label: `${tm.n} · Compañero (${C.club.name})`
        });
      }
    }

    for (const r of Object.values(C.socialGraph?.proRivalries || {})) {
      if (seen.has(r.playerId)) continue;
      seen.add(r.playerId);
      list.push({
        playerId: r.playerId,
        displayName: r.displayName,
        clubName: r.clubName,
        isTeammate: false,
        label: `${r.displayName} · ${r.relation === "RIVAL" ? "Rival" : "Amigo Pro"} (${r.clubName})`
      });
    }

    if (C.nextMatch) {
      for (const opp of C.nextMatch.opponentPlayers.slice(0, 3)) {
        const pid = makeStablePlayerId(opp.n);
        if (seen.has(pid)) continue;
        seen.add(pid);
        list.push({
          playerId: pid,
          displayName: opp.n,
          clubName: C.nextMatch.opponentName,
          isTeammate: false,
          label: `${opp.n} · Próximo rival (${C.nextMatch.opponentName})`
        });
      }
    }
    return list;
  }, [C]);

  if (!C || !insta) return null;

  const likesLeft = Math.max(
    0,
    INSTAVAL_MAX_REWARDED_LIKES_PER_WEEK - insta.weeklyActions.likesRewarded
  );
  const repliesLeft = Math.max(
    0,
    INSTAVAL_MAX_REWARDED_REPLIES_PER_WEEK - insta.weeklyActions.repliesRewarded
  );
  const manualPostsLeft = Math.max(
    0,
    INSTAVAL_MAX_REWARDED_MANUAL_POSTS_PER_WEEK - (insta.weeklyActions.manualPostsRewarded ?? 0)
  );
  const activeCatMeta =
    MANUAL_POST_CATEGORIES.find((c) => c.id === manualCategory) || MANUAL_POST_CATEGORIES[0];

  const handleCategoryChange = (cat: InstaValManualPostCategory) => {
    setManualCategory(cat);
    const meta = MANUAL_POST_CATEGORIES.find((c) => c.id === cat);
    if (meta) {
      setManualCaption(meta.defaultCaption);
      if (!meta.allowsTag) setManualTaggedId("");
    }
    setManualError(null);
  };

  const handlePublishManual = () => {
    const trimmed = manualCaption.trim();
    if (trimmed.length < 4) {
      setManualError("Escribe al menos 4 caracteres para publicar tu post.");
      return;
    }
    if (trimmed.length > BALANCE_CONFIG.storage.maxManualCaptionLength) {
      setManualError(`Máximo ${BALANCE_CONFIG.storage.maxManualCaptionLength} caracteres.`);
      return;
    }
    const tagged = activeCatMeta.allowsTag
      ? taggableActors.find((a) => a.playerId === manualTaggedId) || null
      : null;

    const res = createManualInstaValPost({
      category: manualCategory,
      caption: trimmed,
      tagged: tagged
        ? {
            playerId: tagged.playerId,
            displayName: tagged.displayName,
            clubName: tagged.clubName,
            isTeammate: tagged.isTeammate
          }
        : null
    });
    if (!res.ok) {
      setManualError(res.error);
      return;
    }
    setManualError(null);
    setComposerOpen(false);
    setManualTaggedId("");
  };

  const openDraftTone = (postId: string, tone: InstaValReplyTone) => {
    setReplyDrafts((prev) => {
      const cur = prev[postId];
      if (cur && cur.tone === tone) {
        const next = { ...prev };
        delete next[postId];
        return next;
      }
      return { ...prev, [postId]: { tone, variantIndex: 0 } };
    });
  };

  const cycleDraftVariant = (postId: string) => {
    setReplyDrafts((prev) => {
      const cur = prev[postId];
      if (!cur) return prev;
      return { ...prev, [postId]: { ...cur, variantIndex: cur.variantIndex + 1 } };
    });
  };

  const closeDraft = (postId: string) => {
    setReplyDrafts((prev) => {
      const next = { ...prev };
      delete next[postId];
      return next;
    });
  };

  const submitDraft = (postId: string, tone: InstaValReplyTone, variantIndex: number) => {
    replyToInstaValPost(postId, tone, variantIndex);
    closeDraft(postId);
  };

  const renderGraphicCard = (
    post: InstaValPost,
    headline: string,
    subline: string,
    badgeText: string
  ) => {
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
            ) : post.kind === "social" ? (
              <Coffee className="h-3 w-3" />
            ) : (
              <Sparkles className="h-3 w-3" />
            )}
            <span>{badgeText}</span>
          </span>

          {(post.ctx.city || post.ctx.arena || post.ctx.companionName) && (
            <span className="inline-flex items-center gap-1 rounded border border-line-strong bg-surface/85 px-2 py-0.5 font-mono text-[10px] font-semibold text-ink">
              {post.ctx.companionName ? (
                <Users className="h-3 w-3 shrink-0" style={{ color: resolved.accent }} />
              ) : (
                <MapPin className="h-3 w-3 shrink-0" style={{ color: resolved.accent }} />
              )}
              <span className="truncate max-w-[165px]">
                {post.ctx.companionName
                  ? `con ${post.ctx.companionName}`
                  : post.ctx.city || post.ctx.arena}
              </span>
            </span>
          )}
        </div>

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
      {/* Compact InstaVal Header, Weekly Quotas, Composer Toggle & Filter Bar */}
      <div className="mgr-panel space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <b className="font-display-vct text-lg uppercase tracking-wider text-ink">
                INSTAVAL · RED VCT
              </b>
              <span className="font-mono text-[10.5px] text-ink-secondary tabular-nums">
                {posts.length} posts
              </span>
            </div>
            <p className="mt-0.5 font-mono text-[11px] text-ink-secondary tabular-nums">
              Likes (+1 Hype):{" "}
              <b className={likesLeft > 0 ? "kd-pos" : "text-ink-muted"}>
                {likesLeft}/{INSTAVAL_MAX_REWARDED_LIKES_PER_WEEK}
              </b>{" "}
              · Respuestas:{" "}
              <b className={repliesLeft > 0 ? "kd-pos" : "text-ink-muted"}>
                {repliesLeft}/{INSTAVAL_MAX_REWARDED_REPLIES_PER_WEEK}
              </b>{" "}
              · Post propio:{" "}
              <b className={manualPostsLeft > 0 ? "kd-pos" : "text-ink-muted"}>
                {manualPostsLeft}/{INSTAVAL_MAX_REWARDED_MANUAL_POSTS_PER_WEEK}
              </b>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={C.retired}
              onClick={() => setComposerOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md club-cta-btn px-3 py-1.5 font-mono text-[11px] font-semibold whitespace-nowrap disabled:opacity-40 cursor-pointer"
            >
              {composerOpen ? <X className="h-3.5 w-3.5" /> : <PenSquare className="h-3.5 w-3.5" />}
              <span>{composerOpen ? "Cerrar editor" : "Publicar post"}</span>
            </button>

            <div
              className="flex flex-wrap items-center gap-1"
              role="tablist"
              aria-label="Filtrar feed de InstaVal"
            >
              {(
                [
                  { id: "all", label: `Todos (${posts.length})` },
                  {
                    id: "mine",
                    label: `Míos (${posts.filter((p) => p.authorRef.isUser).length})`
                  },
                  {
                    id: "pros",
                    label: `Pros (${posts.filter((p) => !p.authorRef.isUser).length})`
                  },
                  {
                    id: "social",
                    label: `Vida Social (${posts.filter((p) => p.kind === "social").length})`
                  }
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === f.id}
                  onClick={() => setFilter(f.id)}
                  className={`rounded-md border px-2.5 py-1.5 font-mono text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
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
        </div>

        {/* Collapsible Manual Post Composer */}
        {composerOpen && !C.retired && (
          <div className="rounded-lg border border-line-strong bg-canvas p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono text-xs font-semibold text-ink">
                Nueva publicación en tu perfil (@{C.player.username.toLowerCase().replace(/[^a-z0-9_]/g, "")})
              </div>
              <span className="font-mono text-[11px] text-ink-secondary">
                {manualPostsLeft > 0
                  ? "Primer post semanal otorga Hype + Reputación + reacción en cadena"
                  : "Cupo semanal recompensado completo · publicación cosmética"}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {MANUAL_POST_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleCategoryChange(cat.id)}
                  className={`rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    manualCategory === cat.id
                      ? "club-tab-active border-line-strong bg-elevated text-ink"
                      : "border-line bg-surface text-ink-secondary hover:text-ink"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {activeCatMeta.allowsTag && taggableActors.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor="instaval-tag-select"
                  className="font-mono text-[11px] text-ink-secondary shrink-0"
                >
                  Etiquetar (opcional):
                </label>
                <select
                  id="instaval-tag-select"
                  value={manualTaggedId}
                  onChange={(e) => setManualTaggedId(e.target.value)}
                  className="rounded-md border border-line-strong bg-surface px-2.5 py-1.5 font-mono text-xs text-ink focus:outline-none focus:border-cyan-tac"
                >
                  <option value="">Sin etiqueta</option>
                  {taggableActors.map((a) => (
                    <option key={a.playerId} value={a.playerId}>
                      {a.label}
                    </option>
                  ))}
                </select>
                {manualTaggedId && (
                  <span className="font-mono text-[10.5px] text-win">
                    Responderá en los comentarios y sumará vínculo
                  </span>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <textarea
                rows={2}
                maxLength={BALANCE_CONFIG.storage.maxManualCaptionLength}
                value={manualCaption}
                onChange={(e) => {
                  setManualCaption(e.target.value);
                  if (manualError) setManualError(null);
                }}
                placeholder="Cuenta cómo va la semana, una cena del equipo o calienta el próximo partido..."
                className="w-full rounded-md border border-line-strong bg-surface px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-cyan-tac resize-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    manualError ? "text-loss" : "text-ink-muted"
                  }`}
                >
                  {manualError ||
                    `${manualCaption.trim().length}/${BALANCE_CONFIG.storage.maxManualCaptionLength} caracteres`}
                </span>
                <button
                  type="button"
                  onClick={handlePublishManual}
                  className="inline-flex items-center gap-1.5 rounded-md club-cta-btn px-3.5 py-1.5 font-mono text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Publicar ahora</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Feed Cards Grid */}
      {filteredPosts.length === 0 ? (
        <div className="mgr-panel text-center py-8 font-mono text-xs text-ink-secondary">
          No hay publicaciones en esta categoría todavía. Publica algo propio, aprovecha tu Día Libre o juega una serie para dar vida al feed.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredPosts.map((post) => {
            const rendered = renderInstaValPost(post, C.player.username);
            const relation = resolvePostRelation(post);
            const toneOptions = getToneOptionsForRelation(relation);
            const isLiked = likedSet.has(post.id);
            const myReplyTone = repliedMap[post.id];
            const thread = replyThreads[post.id];
            const draft = replyDrafts[post.id];

            const authorKey = draft
              ? `${post.authorRef.playerId || makeStablePlayerId(post.authorRef.displayName)}|${draft.tone}`
              : "";
            const draftPreview = draft
              ? buildReplyPreview({
                  post,
                  tone: draft.tone,
                  variantIndex: draft.variantIndex,
                  playerUsername: C.player.username,
                  recentUsedIds: recentByAuthor[authorKey] || [],
                  saveId: C.saveId || C.player.username
                })
              : null;

            const authorAccent = resolveClubAccent(
              post.authorRef.clubColor,
              !post.authorRef.clubColor,
              theme
            );
            const likesDisplay = formatLikesCount(post.baseLikes + (isLiked ? 1 : 0));

            const renderedUserReply = myReplyTone
              ? thread && thread.templateId !== "manual_tag_trigger"
                ? renderReplyThreadUserText(post, thread, C.player.username, C.saveId)
                : getReplyPreviewText(myReplyTone, post, C.player.username, 0)
              : null;

            const renderedBackReply = thread?.authorReply
              ? renderAuthorBackReplyText(thread.authorReply)
              : null;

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
                      <div className="font-mono text-[10px] uppercase tracking-wider text-ink-secondary truncate">
                        {post.authorRef.roleBadge} · {relationLabel(relation)}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-[10px] text-ink-muted shrink-0 tabular-nums">
                    T{post.ctx.season} · {post.ctx.phaseLabel}
                  </span>
                </div>

                {/* 16:10 Graphic Card */}
                {renderGraphicCard(post, rendered.headline, rendered.subline, rendered.badgeText)}

                {/* Caption */}
                <p className="text-[13px] leading-relaxed text-ink">
                  <b className="mr-1.5 font-mono text-xs text-ink">{post.authorRef.handle}</b>
                  <span className="text-ink-secondary">{rendered.caption}</span>
                </p>

                {/* Like & Contextual Tone Selector Row */}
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
                      {toneOptions.map((opt) => {
                        const isSelected = draft?.tone === opt.tone;
                        return (
                          <button
                            key={opt.tone}
                            type="button"
                            title={opt.hint}
                            aria-pressed={isSelected}
                            onClick={() => openDraftTone(post.id, opt.tone)}
                            className={`rounded border px-2 py-1 font-mono text-[10.5px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                              isSelected
                                ? toneActiveClass(opt.tone)
                                : `border-line-strong bg-elevated text-ink-secondary ${toneAccentClass(opt.tone)}`
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Inline Reply Preview Box (Before Sending!) */}
                {!myReplyTone && draft && draftPreview && (
                  <div className="rounded-lg border border-cyan-tac/40 bg-canvas p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 font-mono text-[10.5px]">
                      <span className="font-semibold text-cyan-tac">
                        Vista previa ({draftPreview.tone}) · para {post.authorRef.displayName}
                      </span>
                      <span className="text-ink-muted tabular-nums">
                        Variante {(draftPreview.variantIndex % draftPreview.totalVariants) + 1}/{draftPreview.totalVariants}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-ink bg-surface/80 rounded border border-line px-3 py-2">
                      “{draftPreview.text}”
                    </p>
                    {draftPreview.exhausted && (
                      <p className="font-mono text-[10.5px] text-warn">
                        Ya viste todas las variantes de este tono para esta publicación.
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => cycleDraftVariant(post.id)}
                          className="inline-flex items-center gap-1 rounded border border-line-strong bg-elevated px-2.5 py-1 font-mono text-[10.5px] font-semibold text-ink-secondary hover:text-ink whitespace-nowrap cursor-pointer"
                        >
                          <RefreshCw className="h-3 w-3" />
                          <span>Otra frase</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => closeDraft(post.id)}
                          className="rounded border border-line bg-surface px-2.5 py-1 font-mono text-[10.5px] text-ink-muted hover:text-ink cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          submitDraft(post.id, draftPreview.tone, draftPreview.variantIndex)
                        }
                        className="inline-flex items-center gap-1.5 rounded club-cta-btn px-3 py-1 font-mono text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                      >
                        <Send className="h-3 w-3" />
                        <span>Enviar respuesta</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Reactive Fan Comments + User Reply + Seeded Author Back-Reply */}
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

                  {renderedUserReply && myReplyTone && (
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
                      <span className="text-ink">{renderedUserReply}</span>
                    </div>
                  )}

                  {renderedBackReply && thread?.authorReply && (
                    <div className="ml-3 pl-2.5 border-l-2 border-cyan-tac/50 pt-1 text-xs leading-snug">
                      <div className="flex items-start gap-1.5">
                        <CornerDownRight className="h-3 w-3 text-cyan-tac shrink-0 mt-0.5" />
                        <div>
                          <span className="font-mono text-[11px] font-bold text-ink mr-1.5">
                            {thread.authorReply.authorHandle}
                          </span>
                          <span className="mr-1.5 font-mono text-[9.5px] uppercase tracking-wider text-cyan-tac">
                            [{relationLabel(thread.authorReply.authorRelation)}]
                          </span>
                          <span className="text-ink-secondary">{renderedBackReply}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="text-center font-mono text-[11px] text-ink-muted pt-1">
        InstaVal es una red ficticia dentro del juego.
      </p>
    </div>
  );
}

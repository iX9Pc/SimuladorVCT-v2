import { BALANCE_CONFIG, fnv1aHash } from "../../core/balanceConfig.ts";
import { calcSeasonContractRT, ensureFallbackOffer, getContractEndSeason } from "./legendContracts.ts";
import {
  createEmptyInstaValState,
  getInstaValWeekKey,
  pruneInstaValPosts,
  seedInitialInstaValFeed
} from "./legendInstaVal.ts";
import { computeInitialPotRange, refineLegendPotRange } from "./legendPot.ts";
import {
  createEmptySocialBudget,
  createEmptySocialGraph,
  pruneProRivalries,
  syncSocialGraphRoster
} from "./legendSocialGraph.ts";
import type {
  InstaValManualPostMeta,
  InstaValReplyThread,
  InstaValReplyTone,
  InstaValState,
  LegendCareerState,
  LegendPlayerState,
  SocialEvent
} from "./types.ts";

/**
 * Pure versioned migration & hydration pipeline for Legend Mode saves (Plan v2).
 *
 * Versions:
 * - v0 (legacy saves with no saveVersion)
 * - v1 (hidden POT range + expiring contracts + Free Agency fields)
 * - v2 (InstaVal social feed + safe sanitization)
 * - v3 (InstaVal v2 reply threads/manual posts + Social Graph + Day Off + Playoff Talk)
 */

export const CURRENT_LEGEND_SAVE_VERSION = 3;

function calcSimpleOvr(p: LegendPlayerState): number {
  return Math.round(
    (p.aim + p.fd + p.clutch + p.entry + p.util + p.igl + p.conf + p.cons) / 8
  );
}

function isValidReplyTone(val: unknown): val is InstaValReplyTone {
  return val === "HUMILDE" || val === "GRACIOSO" || val === "PICANTE" || val === "DIRECTO";
}

function makeFallbackSaveId(career: LegendCareerState): string {
  const h = fnv1aHash(
    `${career.player?.username || "legend"}|${career.player?.countryCode || "XX"}|${career.season || 2027}|${career.player?.pot || 80}`
  );
  return `leg-${h.toString(36)}`;
}

function sanitizeInstaVal(raw: unknown, career: LegendCareerState): InstaValState {
  const weekKey = getInstaValWeekKey(career);
  if (!raw || typeof raw !== "object") {
    return seedInitialInstaValFeed(career);
  }
  const obj = raw as Partial<InstaValState>;
  const validPosts = Array.isArray(obj.posts)
    ? obj.posts.filter(
        (p) =>
          p &&
          typeof p === "object" &&
          typeof p.id === "string" &&
          typeof p.templateId === "string" &&
          p.authorRef &&
          typeof p.authorRef.handle === "string" &&
          p.ctx &&
          typeof p.ctx.season === "number"
      )
    : [];

  if (validPosts.length === 0) {
    return seedInitialInstaValFeed(career);
  }

  const validPostIds = new Set(validPosts.map((p) => p.id));
  const likedIds = Array.isArray(obj.likedIds)
    ? obj.likedIds.filter((id): id is string => typeof id === "string" && validPostIds.has(id))
    : [];

  const repliedIds: InstaValState["repliedIds"] = {};
  if (obj.repliedIds && typeof obj.repliedIds === "object") {
    for (const [k, v] of Object.entries(obj.repliedIds)) {
      if (validPostIds.has(k) && isValidReplyTone(v)) {
        repliedIds[k] = v;
      }
    }
  }

  const replyThreads: Record<string, InstaValReplyThread> = {};
  if (obj.replyThreads && typeof obj.replyThreads === "object") {
    for (const [k, v] of Object.entries(obj.replyThreads)) {
      if (
        validPostIds.has(k) &&
        v &&
        typeof v === "object" &&
        isValidReplyTone(v.tone) &&
        typeof v.templateId === "string" &&
        typeof v.variantIndex === "number"
      ) {
        replyThreads[k] = {
          tone: v.tone,
          templateId: v.templateId,
          variantIndex: Math.max(0, Math.floor(v.variantIndex)),
          slots: v.slots && typeof v.slots === "object" ? v.slots : {},
          seed: typeof v.seed === "number" && Number.isFinite(v.seed) ? v.seed : 0,
          authorReply:
            v.authorReply &&
            typeof v.authorReply === "object" &&
            typeof v.authorReply.templateId === "string"
              ? v.authorReply
              : null
        };
      }
    }
  }

  const recentRepliesByAuthor: Record<string, string[]> = {};
  if (obj.recentRepliesByAuthor && typeof obj.recentRepliesByAuthor === "object") {
    for (const [k, arr] of Object.entries(obj.recentRepliesByAuthor)) {
      if (Array.isArray(arr)) {
        recentRepliesByAuthor[k] = arr
          .filter((x): x is string => typeof x === "string")
          .slice(-BALANCE_CONFIG.storage.maxRecentRepliesPerAuthor);
      }
    }
  }

  const manualPosts: InstaValManualPostMeta[] = Array.isArray(obj.manualPosts)
    ? obj.manualPosts
        .filter(
          (m): m is InstaValManualPostMeta =>
            Boolean(
              m &&
                typeof m === "object" &&
                typeof m.id === "string" &&
                typeof m.category === "string" &&
                typeof m.customCaption === "string"
            )
        )
        .slice(0, 30)
    : [];

  const wa = obj.weeklyActions && typeof obj.weeklyActions === "object" ? obj.weeklyActions : null;
  const recentTones = Array.isArray(wa?.recentTones)
    ? wa.recentTones.filter(isValidReplyTone)
    : [];

  const base = createEmptyInstaValState(typeof wa?.weekKey === "string" ? wa.weekKey : weekKey);
  return pruneInstaValPosts({
    posts: validPosts,
    likedIds,
    repliedIds,
    replyThreads,
    recentRepliesByAuthor,
    manualPosts,
    weeklyActions: {
      weekKey: base.weeklyActions.weekKey,
      likesRewarded:
        typeof wa?.likesRewarded === "number" && Number.isFinite(wa.likesRewarded)
          ? Math.max(0, wa.likesRewarded)
          : 0,
      repliesRewarded:
        typeof wa?.repliesRewarded === "number" && Number.isFinite(wa.repliesRewarded)
          ? Math.max(0, wa.repliesRewarded)
          : 0,
      manualPostsRewarded:
        typeof wa?.manualPostsRewarded === "number" && Number.isFinite(wa.manualPostsRewarded)
          ? Math.max(0, wa.manualPostsRewarded)
          : 0,
      postsGeneratedThisWeek:
        typeof wa?.postsGeneratedThisWeek === "number" && Number.isFinite(wa.postsGeneratedThisWeek)
          ? Math.max(0, wa.postsGeneratedThisWeek)
          : 0,
      recentTones: recentTones.slice(-3)
    }
  });
}

function sanitizeSocialEvents(raw: unknown): SocialEvent[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (e): e is SocialEvent =>
        Boolean(
          e &&
            typeof e === "object" &&
            typeof e.id === "string" &&
            typeof e.type === "string" &&
            Array.isArray(e.actorIds) &&
            typeof e.reason === "string"
        )
    )
    .slice(0, BALANCE_CONFIG.storage.maxSocialEvents);
}

function migrateV0ToV1(C: LegendCareerState): LegendCareerState {
  const seasonsPlayed = Array.isArray(C.seasonHistory) ? C.seasonHistory.length : 0;
  const ovr = calcSimpleOvr(C.player);
  const privateCoachLevel = C.player.investments?.privateCoach || 0;

  // Decision D3: saves with >=1 season played, season > 2027, or age >= 23 reveal POT directly
  const shouldForceReveal = seasonsPlayed >= 1 || C.season > 2027 || C.player.age >= 23;
  const potEst =
    typeof C.player.potEstMin === "number" && typeof C.player.potEstMax === "number"
      ? refineLegendPotRange({
          player: C.player,
          ovr,
          seasonsPlayed,
          privateCoachLevel
        })
      : computeInitialPotRange({
          potTrue: C.player.pot,
          ovr,
          age: C.player.age,
          seasonsPlayed,
          privateCoachLevel,
          seedKey: `${C.player.username}|${C.player.countryCode}|${C.player.pot}`,
          existingSeed: C.player.potOffsetSeed,
          forceReveal: shouldForceReveal
        });

  const contractSeasonsLeft = Math.max(0, C.player.contractSeasonsLeft ?? 1);
  const contractEndSeason =
    typeof C.player.contractEndSeason === "number" && Number.isFinite(C.player.contractEndSeason)
      ? C.player.contractEndSeason
      : getContractEndSeason(C.season, Math.max(1, contractSeasonsLeft));

  const next: LegendCareerState = {
    ...C,
    saveVersion: 1,
    club: {
      ...C.club,
      color: typeof C.club.color === "string" && C.club.color.trim().length > 0 ? C.club.color : "#A1A1AA"
    },
    player: {
      ...C.player,
      potEstMin: potEst.potEstMin,
      potEstMax: potEst.potEstMax,
      potRevealed: potEst.potRevealed,
      potScoutTag: potEst.potScoutTag,
      potOffsetSeed: potEst.potOffsetSeed,
      contractSeasonsLeft,
      contractEndSeason
    },
    isFreeAgent: Boolean(C.isFreeAgent),
    freeAgentReason: C.freeAgentReason || undefined,
    pendingRenewalOffer: C.pendingRenewalOffer ?? null,
    offseasonTryoutsLeft:
      typeof C.offseasonTryoutsLeft === "number" && Number.isFinite(C.offseasonTryoutsLeft)
        ? Math.max(0, Math.min(3, Math.round(C.offseasonTryoutsLeft)))
        : 3,
    seasonSeriesWins: typeof C.seasonSeriesWins === "number" ? C.seasonSeriesWins : C.phaseWins || 0,
    seasonSeriesLosses: typeof C.seasonSeriesLosses === "number" ? C.seasonSeriesLosses : C.phaseLosses || 0
  };

  const rtEval = calcSeasonContractRT(next);
  next.contractRatingScore = typeof C.contractRatingScore === "number" ? C.contractRatingScore : rtEval.rt;
  next.contractStatusLabel = C.contractStatusLabel || rtEval.statusLabel;
  next.contractNote = C.contractNote || rtEval.note;

  if (next.phase === "OFFSEASON" && (next.isFreeAgent || next.offers.length === 0)) {
    next.offers = ensureFallbackOffer(next);
  }

  return next;
}

function migrateV1ToV2(C: LegendCareerState): LegendCareerState {
  return {
    ...C,
    saveVersion: 2,
    instaVal: sanitizeInstaVal(C.instaVal, C)
  };
}

function migrateV2ToV3(C: LegendCareerState): LegendCareerState {
  const weekKey = getInstaValWeekKey(C);
  const saveId = typeof C.saveId === "string" && C.saveId.trim().length > 0 ? C.saveId : makeFallbackSaveId(C);
  const baseGraph = C.socialGraph && typeof C.socialGraph === "object" ? C.socialGraph : createEmptySocialGraph();
  const baseEvents = sanitizeSocialEvents(C.socialEvents);

  const synced = syncSocialGraphRoster(
    {
      teammateBonds: baseGraph.teammateBonds && typeof baseGraph.teammateBonds === "object" ? baseGraph.teammateBonds : {},
      proRivalries: pruneProRivalries(
        baseGraph.proRivalries && typeof baseGraph.proRivalries === "object" ? baseGraph.proRivalries : {}
      )
    },
    baseEvents,
    C.club.name,
    Array.isArray(C.club.teammates) ? C.club.teammates : [],
    weekKey,
    Boolean(C.isFreeAgent)
  );

  const rawBudget = C.socialBudget && typeof C.socialBudget === "object" ? C.socialBudget : null;
  const socialBudget =
    rawBudget && typeof rawBudget.weekKey === "string"
      ? {
          weekKey: rawBudget.weekKey,
          moraleDeltaUsed: Number.isFinite(rawBudget.moraleDeltaUsed) ? rawBudget.moraleDeltaUsed : 0,
          hypeDeltaUsed: Number.isFinite(rawBudget.hypeDeltaUsed) ? rawBudget.hypeDeltaUsed : 0,
          affinityByActor:
            rawBudget.affinityByActor && typeof rawBudget.affinityByActor === "object"
              ? rawBudget.affinityByActor
              : {},
          rivalryByActor:
            rawBudget.rivalryByActor && typeof rawBudget.rivalryByActor === "object"
              ? rawBudget.rivalryByActor
              : {},
          interactionsByActor:
            rawBudget.interactionsByActor && typeof rawBudget.interactionsByActor === "object"
              ? rawBudget.interactionsByActor
              : {}
        }
      : createEmptySocialBudget(weekKey);

  const dayOffState =
    C.dayOffState && typeof C.dayOffState === "object"
      ? {
          lastUsedWeekKey:
            typeof C.dayOffState.lastUsedWeekKey === "string" ? C.dayOffState.lastUsedWeekKey : null,
          lastPlan: C.dayOffState.lastPlan ?? null,
          lastSummary: typeof C.dayOffState.lastSummary === "string" ? C.dayOffState.lastSummary : undefined
        }
      : { lastUsedWeekKey: null, lastPlan: null };

  const playoffTalkBonus =
    C.playoffTalkBonus &&
    typeof C.playoffTalkBonus === "object" &&
    typeof C.playoffTalkBonus.appliedMatchId === "string" &&
    C.nextMatch &&
    C.playoffTalkBonus.appliedMatchId === C.nextMatch.id
      ? C.playoffTalkBonus
      : null;

  return {
    ...C,
    saveVersion: 3,
    saveId,
    instaVal: sanitizeInstaVal(C.instaVal, { ...C, saveId }),
    socialEvents: synced.events,
    socialGraph: synced.graph,
    socialBudget,
    dayOffState,
    playoffTalkBonus
  };
}

/**
 * Pure hydration entry point for localStorage & JSON imports.
 * Never mutates input; idempotent across repeated calls; never throws on corrupt partial fields.
 */
export function hydrateLegendCareer(raw: LegendCareerState): LegendCareerState {
  try {
    let state: LegendCareerState = structuredClone(raw);
    const currentVersion =
      typeof state.saveVersion === "number" && Number.isFinite(state.saveVersion)
        ? state.saveVersion
        : 0;

    if (currentVersion < 1) {
      state = migrateV0ToV1(state);
    }
    if ((state.saveVersion ?? 0) < 2) {
      state = migrateV1ToV2(state);
    }
    if ((state.saveVersion ?? 0) < 3) {
      state = migrateV2ToV3(state);
    }

    // Always enforce safety invariants even on v3 saves
    if (!state.saveId || typeof state.saveId !== "string") {
      state.saveId = makeFallbackSaveId(state);
    }
    state.instaVal = sanitizeInstaVal(state.instaVal, state);
    state.socialEvents = sanitizeSocialEvents(state.socialEvents);

    const weekKey = getInstaValWeekKey(state);
    const synced = syncSocialGraphRoster(
      state.socialGraph,
      state.socialEvents,
      state.club.name,
      Array.isArray(state.club.teammates) ? state.club.teammates : [],
      weekKey,
      Boolean(state.isFreeAgent)
    );
    state.socialGraph = synced.graph;
    state.socialEvents = synced.events;

    if (!state.socialBudget || typeof state.socialBudget !== "object") {
      state.socialBudget = createEmptySocialBudget(weekKey);
    }
    if (!state.dayOffState || typeof state.dayOffState !== "object") {
      state.dayOffState = { lastUsedWeekKey: null, lastPlan: null };
    }
    // Expire any stale playoff talk bonus if nextMatch moved on
    if (
      state.playoffTalkBonus &&
      (!state.nextMatch || state.playoffTalkBonus.appliedMatchId !== state.nextMatch.id)
    ) {
      state.playoffTalkBonus = null;
    }

    if (state.phase === "OFFSEASON" && state.isFreeAgent) {
      state.offers = ensureFallbackOffer(state);
    }
    if (!state.club.color || typeof state.club.color !== "string") {
      state.club.color = "#A1A1AA";
    }
    if (typeof state.player.contractEndSeason !== "number") {
      state.player.contractEndSeason = getContractEndSeason(
        state.season,
        Math.max(1, state.player.contractSeasonsLeft || 1)
      );
    }
    state.saveVersion = CURRENT_LEGEND_SAVE_VERSION;
    return state;
  } catch (err) {
    console.warn("[legendMigrations] Corrupt Legend save field detected, applying safe fallback.", err);
    const fallback = structuredClone(raw);
    const weekKey = getInstaValWeekKey(fallback);
    fallback.saveId = fallback.saveId || makeFallbackSaveId(fallback);
    fallback.instaVal = seedInitialInstaValFeed(fallback);
    fallback.socialEvents = [];
    fallback.socialGraph = createEmptySocialGraph();
    fallback.socialBudget = createEmptySocialBudget(weekKey);
    fallback.dayOffState = { lastUsedWeekKey: null, lastPlan: null };
    fallback.playoffTalkBonus = null;
    fallback.saveVersion = CURRENT_LEGEND_SAVE_VERSION;
    return fallback;
  }
}

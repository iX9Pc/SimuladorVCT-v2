import { calcSeasonContractRT, ensureFallbackOffer, getContractEndSeason } from "./legendContracts.ts";
import {
  createEmptyInstaValState,
  getInstaValWeekKey,
  pruneInstaValPosts,
  seedInitialInstaValFeed
} from "./legendInstaVal.ts";
import { computeInitialPotRange, refineLegendPotRange } from "./legendPot.ts";
import type { InstaValState, LegendCareerState, LegendPlayerState } from "./types.ts";

/**
 * Pure versioned migration & hydration pipeline for Legend Mode saves (Plan v2).
 *
 * Versions:
 * - v0 (legacy saves with no saveVersion)
 * - v1 (hidden POT range + expiring contracts + Free Agency fields)
 * - v2 (InstaVal social feed + safe sanitization)
 */

export const CURRENT_LEGEND_SAVE_VERSION = 2;

function calcSimpleOvr(p: LegendPlayerState): number {
  return Math.round(
    (p.aim + p.fd + p.clutch + p.entry + p.util + p.igl + p.conf + p.cons) / 8
  );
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
      if (validPostIds.has(k) && (v === "HUMILDE" || v === "GRACIOSO" || v === "PICANTE")) {
        repliedIds[k] = v;
      }
    }
  }

  const wa = obj.weeklyActions && typeof obj.weeklyActions === "object" ? obj.weeklyActions : null;
  const recentTones = Array.isArray(wa?.recentTones)
    ? wa.recentTones.filter(
        (t): t is "HUMILDE" | "GRACIOSO" | "PICANTE" =>
          t === "HUMILDE" || t === "GRACIOSO" || t === "PICANTE"
      )
    : [];

  const base = createEmptyInstaValState(typeof wa?.weekKey === "string" ? wa.weekKey : weekKey);
  return pruneInstaValPosts({
    posts: validPosts,
    likedIds,
    repliedIds,
    weeklyActions: {
      weekKey: base.weeklyActions.weekKey,
      likesRewarded: typeof wa?.likesRewarded === "number" && Number.isFinite(wa.likesRewarded) ? Math.max(0, wa.likesRewarded) : 0,
      repliesRewarded: typeof wa?.repliesRewarded === "number" && Number.isFinite(wa.repliesRewarded) ? Math.max(0, wa.repliesRewarded) : 0,
      postsGeneratedThisWeek:
        typeof wa?.postsGeneratedThisWeek === "number" && Number.isFinite(wa.postsGeneratedThisWeek)
          ? Math.max(0, wa.postsGeneratedThisWeek)
          : 0,
      recentTones: recentTones.slice(-3)
    }
  });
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

  // If loaded mid-offseason as Free Agent (or with 0 offers in Off-Season), guarantee fallback offer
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

/**
 * Pure hydration entry point for localStorage & JSON imports.
 * Never mutates input; idempotent across repeated calls.
 */
export function hydrateLegendCareer(raw: LegendCareerState): LegendCareerState {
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

  // Always enforce safety invariants even on v2 saves (e.g. corrupt instaVal or missing fallback)
  state.instaVal = sanitizeInstaVal(state.instaVal, state);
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
}

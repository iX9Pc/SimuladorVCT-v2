import { BALANCE_CONFIG, fnv1aHash, makeStablePlayerId } from "../../core/balanceConfig.ts";
import { getStablePlayerId, sanitizeVctRecordBook } from "../../core/index.ts";
import {
  ensurePlayerAdaptationSpeed,
  markPlayerFullyAdapted
} from "./adaptationEngine.ts";
import { seedHistoricRivalries } from "./dilemmasAndRivalries.ts";
import type {
  ClubDivision,
  ClubRivalryMatchEntry,
  ClubRivalryRecord,
  CustomClubState,
  ManagerCareerState,
  ManagerPlayerPromise,
  ManagerTalkState
} from "./types.ts";

/**
 * Pure, exception-safe migration & hydration pipeline for Manager Mode saves.
 *
 * Versions:
 * - v1 (legacy saves without schemaVersion)
 * - v2 (explicit schemaVersion, 1-on-1 talks + promises, enriched H2H rivalry history/streak/stance)
 * - v3 (custom club identity/logoDataUrl, Challengers -> Ascension -> VCT division progression)
 */
export const CURRENT_MANAGER_SCHEMA_VERSION = 3;

export function createDefaultCustomClubState(season = 2027): CustomClubState {
  return {
    isCustomClub: false,
    division: "vct_partner",
    foundedSeason: season,
    ascendedSeason: null,
    ascensionSeasonsInVct: 0,
    challengersClubs: [],
    relegatedVctClub: null,
    pendingPromotion: false
  };
}

function sanitizeCustomClubState(raw: unknown, season: number): CustomClubState {
  const fallback = createDefaultCustomClubState(season);
  if (!raw || typeof raw !== "object") return fallback;

  const obj = raw as Partial<CustomClubState>;
  const division: ClubDivision =
    obj.division === "challengers" ||
    obj.division === "vct_ascension" ||
    obj.division === "vct_partner"
      ? obj.division
      : obj.isCustomClub
        ? "challengers"
        : "vct_partner";

  const logoDataUrl =
    typeof obj.logoDataUrl === "string" && obj.logoDataUrl.startsWith("data:image/")
      ? obj.logoDataUrl
      : undefined;

  return {
    isCustomClub: Boolean(obj.isCustomClub),
    logoDataUrl,
    division,
    foundedSeason:
      typeof obj.foundedSeason === "number" && Number.isFinite(obj.foundedSeason)
        ? obj.foundedSeason
        : season,
    ascendedSeason:
      typeof obj.ascendedSeason === "number" && Number.isFinite(obj.ascendedSeason)
        ? obj.ascendedSeason
        : null,
    ascensionSeasonsInVct:
      typeof obj.ascensionSeasonsInVct === "number" && Number.isFinite(obj.ascensionSeasonsInVct)
        ? Math.max(0, Math.round(obj.ascensionSeasonsInVct))
        : 0,
    challengersClubs: Array.isArray(obj.challengersClubs)
      ? obj.challengersClubs.filter((x): x is string => typeof x === "string")
      : [],
    relegatedVctClub: typeof obj.relegatedVctClub === "string" ? obj.relegatedVctClub : null,
    pendingPromotion: Boolean(obj.pendingPromotion)
  };
}

export function makeManagerWeekKey(season: number, week: number): string {
  return `${season}-${week}`;
}

export function createEmptyManagerTalkState(season = 2027, week = 1): ManagerTalkState {
  return {
    weekKey: makeManagerWeekKey(season, week),
    weeklyUsed: 0,
    cooldowns: {},
    promises: [],
    recentNotes: []
  };
}

function sanitizeTalkState(raw: unknown, season: number, week: number): ManagerTalkState {
  const fallback = createEmptyManagerTalkState(season, week);
  if (!raw || typeof raw !== "object") return fallback;

  const obj = raw as Partial<ManagerTalkState>;
  const cooldowns: Record<string, number> = {};
  if (obj.cooldowns && typeof obj.cooldowns === "object") {
    for (const [k, v] of Object.entries(obj.cooldowns)) {
      if (typeof k === "string" && typeof v === "number" && Number.isFinite(v)) {
        cooldowns[k] = v;
      }
    }
  }

  const promises: ManagerPlayerPromise[] = Array.isArray(obj.promises)
    ? obj.promises
        .filter(
          (pr): pr is ManagerPlayerPromise =>
            Boolean(pr) &&
            typeof pr === "object" &&
            typeof pr.id === "string" &&
            typeof pr.playerName === "string" &&
            (pr.type === "minutes" || pr.type === "renewal" || pr.type === "rest")
        )
        .map((pr) => ({
          ...pr,
          playerId: typeof pr.playerId === "string" && pr.playerId ? pr.playerId : makeStablePlayerId(pr.playerName),
          fulfilled: pr.fulfilled === true ? true : pr.fulfilled === false ? false : null
        }))
        .slice(-24)
    : [];

  const recentNotes = Array.isArray(obj.recentNotes)
    ? obj.recentNotes.filter((n): n is string => typeof n === "string").slice(0, 12)
    : [];

  const expectedWeekKey = makeManagerWeekKey(season, week);
  const weekKey = typeof obj.weekKey === "string" ? obj.weekKey : expectedWeekKey;
  const weeklyUsed =
    weekKey === expectedWeekKey && typeof obj.weeklyUsed === "number" && Number.isFinite(obj.weeklyUsed)
      ? Math.max(0, Math.min(BALANCE_CONFIG.managerTalks.maxTalksPerWeek, Math.round(obj.weeklyUsed)))
      : 0;

  return {
    weekKey: expectedWeekKey,
    weeklyUsed,
    cooldowns,
    promises,
    recentNotes
  };
}

function sanitizeRivalries(raw: unknown): Record<string, ClubRivalryRecord> {
  if (!raw || typeof raw !== "object") return {};
  const result: Record<string, ClubRivalryRecord> = {};
  for (const [opp, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!val || typeof val !== "object") continue;
    const rec = val as Partial<ClubRivalryRecord>;
    const history: ClubRivalryMatchEntry[] = Array.isArray(rec.history)
      ? rec.history
          .filter(
            (h): h is ClubRivalryMatchEntry =>
              Boolean(h) &&
              typeof h === "object" &&
              typeof h.season === "number" &&
              typeof h.stage === "string" &&
              typeof h.score === "string" &&
              typeof h.won === "boolean"
          )
          .slice(0, BALANCE_CONFIG.storage.maxRivalryHistoryEntries)
      : [];
    const streak =
      typeof rec.streak === "number" && Number.isFinite(rec.streak)
        ? Math.round(rec.streak)
        : 0;
    const preMatchStance =
      rec.preMatchStance === "respect" || rec.preMatchStance === "hype"
        ? rec.preMatchStance
        : null;

    result[opp] = {
      opponent: typeof rec.opponent === "string" ? rec.opponent : opp,
      heat: typeof rec.heat === "number" && Number.isFinite(rec.heat) ? Math.max(0, Math.min(100, rec.heat)) : 15,
      wins: typeof rec.wins === "number" && Number.isFinite(rec.wins) ? Math.max(0, rec.wins) : 0,
      losses: typeof rec.losses === "number" && Number.isFinite(rec.losses) ? Math.max(0, rec.losses) : 0,
      lastSeason: typeof rec.lastSeason === "number" ? rec.lastSeason : 2027,
      lastWeek: typeof rec.lastWeek === "number" ? rec.lastWeek : 1,
      reason: typeof rec.reason === "string" ? rec.reason : "Cruce oficial VCT",
      history,
      streak,
      preMatchStance
    };
  }
  return result;
}

/**
 * Pure, non-throwing migration for Manager Mode saves.
 */
export function hydrateManagerCareer(raw: ManagerCareerState): ManagerCareerState {
  try {
    const state = structuredClone(raw);
    const season = typeof state.season === "number" && Number.isFinite(state.season) ? state.season : 2027;
    const week = typeof state.week === "number" && Number.isFinite(state.week) ? state.week : 1;

    state.rivalries = sanitizeRivalries(state.rivalries);
    if (state.userTeam && state.clubs) {
      state.rivalries = seedHistoricRivalries(state.userTeam, state.clubs, state.rivalries);
    }
    state.talks = sanitizeTalkState(state.talks, season, week);
    state.customClub = sanitizeCustomClubState(state.customClub, season);
    state.rosterChemistry =
      typeof state.rosterChemistry === "number" && Number.isFinite(state.rosterChemistry)
        ? Math.max(45, Math.min(100, state.rosterChemistry))
        : 84;
    const intlCounts: Record<string, number> = {};
    if (Array.isArray(state.seasonHistory)) {
      for (const sh of state.seasonHistory) {
        if (sh.m1 && sh.m1 !== "-") intlCounts[sh.m1] = (intlCounts[sh.m1] || 0) + 1;
        if (sh.m2 && sh.m2 !== "-") intlCounts[sh.m2] = (intlCounts[sh.m2] || 0) + 1;
        if (sh.champions && sh.champions !== "-") {
          intlCounts[sh.champions] = (intlCounts[sh.champions] || 0) + 1;
        }
      }
    }
    if (!state.saveId || typeof state.saveId !== "string") {
      state.saveId = `mgr-${fnv1aHash(`${state.userTeam || "club"}|${season}|${state.startBudget || 0}`).toString(36)}`;
    }
    const saveId = state.saveId;

    // Migrate club rosters: existing players on clubs without adaptationPct are treated as 100% adapted
    if (state.clubs && typeof state.clubs === "object") {
      for (const [cName, club] of Object.entries(state.clubs)) {
        if (!club || !Array.isArray(club.players)) continue;
        for (const p of club.players) {
          if (!p.id) p.id = getStablePlayerId(p, false);
          if (typeof p.adaptationPct !== "number" || !Number.isFinite(p.adaptationPct)) {
            markPlayerFullyAdapted(p, cName, saveId);
          } else {
            ensurePlayerAdaptationSpeed(p, saveId);
            if (!p.clubAdaptationHistory) p.clubAdaptationHistory = { [cName]: p.adaptationPct };
          }
        }
      }
    }

    // Unsigned prospects / FAs receive deterministic adaptationSpeed from saveId + playerId (anti-reload)
    if (Array.isArray(state.academy)) {
      for (const p of state.academy) {
        if (!p.id) p.id = getStablePlayerId(p, false);
        ensurePlayerAdaptationSpeed(p, saveId);
        if (typeof p.adaptationRevealed !== "boolean") p.adaptationRevealed = false;
      }
    }
    if (Array.isArray(state.freeAgents)) {
      for (const p of state.freeAgents) {
        if (!p.id) p.id = getStablePlayerId(p, true);
        ensurePlayerAdaptationSpeed(p, saveId);
        if (typeof p.adaptationRevealed !== "boolean") p.adaptationRevealed = false;
      }
    }
    if (Array.isArray(state.scoutedPool)) {
      for (const sp of state.scoutedPool) {
        if (!sp?.player) continue;
        if (!sp.player.id) sp.player.id = getStablePlayerId(sp.player, false);
        ensurePlayerAdaptationSpeed(sp.player, saveId);
        if (typeof sp.player.adaptationRevealed !== "boolean") {
          sp.player.adaptationRevealed = sp.scoutedLevel >= 2;
        }
      }
    }
    if (state.rookieDraft && Array.isArray(state.rookieDraft.prospects)) {
      for (const pr of state.rookieDraft.prospects) {
        if (!pr?.player) continue;
        if (!pr.player.id) pr.player.id = getStablePlayerId(pr.player, false);
        ensurePlayerAdaptationSpeed(pr.player, saveId);
        if (typeof pr.player.adaptationRevealed !== "boolean") pr.player.adaptationRevealed = false;
      }
    }

    state.recordBook = sanitizeVctRecordBook(state.recordBook, season, {
      existingIntlTitlesByClub: intlCounts,
      legacyCareerHistoryCount: Array.isArray(state.seasonHistory) ? state.seasonHistory.length : 0
    });
    state.schemaVersion = CURRENT_MANAGER_SCHEMA_VERSION;
    return state;
  } catch (err) {
    console.warn("[managerMigrations] Corrupt field encountered; applying safe defaults:", err);
    return {
      ...raw,
      rivalries: sanitizeRivalries((raw as Partial<ManagerCareerState>)?.rivalries),
      talks: createEmptyManagerTalkState(raw?.season ?? 2027, raw?.week ?? 1),
      customClub: sanitizeCustomClubState((raw as Partial<ManagerCareerState>)?.customClub, raw?.season ?? 2027),
      recordBook: sanitizeVctRecordBook((raw as Partial<ManagerCareerState>)?.recordBook, raw?.season ?? 2027),
      schemaVersion: CURRENT_MANAGER_SCHEMA_VERSION
    };
  }
}

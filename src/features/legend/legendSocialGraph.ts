import {
  BALANCE_CONFIG,
  clampNumber,
  fnv1aHash,
  makeStablePlayerId,
  parseWeekKeyOrdinal
} from "../../core/balanceConfig.ts";
import type { Player } from "../../core/index.ts";
import { DEFAULT_TEAMS, TEAM_NAMES } from "../../data/officialData.ts";
import type {
  LegendCareerState,
  LegendDayOffPlanId,
  LegendPlayoffTalkApproach,
  LegendPlayoffTalkBonus,
  LegendSocialGraph,
  LegendSocialWeeklyBudget,
  ProRivalry,
  SocialEvent,
  SocialEventType,
  TeammateBond,
  TeammateBondLevel
} from "./types.ts";

export function createEmptySocialGraph(): LegendSocialGraph {
  return {
    teammateBonds: {},
    proRivalries: {}
  };
}

export function createEmptySocialBudget(weekKey = "2027-0"): LegendSocialWeeklyBudget {
  return {
    weekKey,
    moraleDeltaUsed: 0,
    hypeDeltaUsed: 0,
    affinityByActor: {},
    rivalryByActor: {},
    interactionsByActor: {}
  };
}

export function syncSocialBudget(
  budget: LegendSocialWeeklyBudget | undefined,
  weekKey: string
): LegendSocialWeeklyBudget {
  if (budget && budget.weekKey === weekKey) return budget;
  return createEmptySocialBudget(weekKey);
}

export function getBondLevel(affinity: number): TeammateBondLevel {
  if (affinity >= BALANCE_CONFIG.socialGraph.synergyThresholdElite) return "Dupla Histórica";
  if (affinity >= BALANCE_CONFIG.socialGraph.synergyThresholdHigh) return "Cómplice";
  if (affinity >= 45) return "Cordial";
  return "Frío";
}

export function appendSocialEvent(
  events: SocialEvent[] | undefined,
  params: {
    type: SocialEventType;
    actorIds: string[];
    weekKey: string;
    delta: number;
    reason: string;
  }
): SocialEvent[] {
  const list = Array.isArray(events) ? events : [];
  const nextId = `se-${params.weekKey}-${list.length}-${fnv1aHash(`${params.type}|${params.actorIds.join(",")}|${params.reason}|${list.length}`).toString(36).slice(0, 5)}`;
  const entry: SocialEvent = {
    id: nextId,
    type: params.type,
    actorIds: params.actorIds,
    weekKey: params.weekKey,
    delta: params.delta,
    reason: params.reason
  };
  return [entry, ...list].slice(0, BALANCE_CONFIG.storage.maxSocialEvents);
}

export function getRecentWhyEvents(
  events: SocialEvent[] | undefined,
  playerId: string,
  limit = 3
): SocialEvent[] {
  if (!Array.isArray(events)) return [];
  return events.filter((e) => e.actorIds.includes(playerId)).slice(0, limit);
}

/**
 * Enforces the global weekly budget across InstaVal, Day Off, and Playoff Talk
 * so no social loop can be farmed beyond BALANCE_CONFIG caps.
 */
export function applyBudgetedMoraleHype(
  budget: LegendSocialWeeklyBudget,
  requestedMorale: number,
  requestedHype: number
): {
  nextBudget: LegendSocialWeeklyBudget;
  morale: number;
  hype: number;
  capped: boolean;
} {
  const maxM = BALANCE_CONFIG.socialBudget.maxWeeklyMoraleDelta;
  const minM = BALANCE_CONFIG.socialBudget.minWeeklyMoraleDelta;
  const maxH = BALANCE_CONFIG.socialBudget.maxWeeklyHypeDelta;
  const minH = BALANCE_CONFIG.socialBudget.minWeeklyHypeDelta;

  const nextMoraleUsed = clampNumber(budget.moraleDeltaUsed + requestedMorale, minM, maxM);
  const nextHypeUsed = clampNumber(budget.hypeDeltaUsed + requestedHype, minH, maxH);

  const morale = nextMoraleUsed - budget.moraleDeltaUsed;
  const hype = nextHypeUsed - budget.hypeDeltaUsed;
  const capped = morale !== requestedMorale || hype !== requestedHype;

  return {
    nextBudget: {
      ...budget,
      moraleDeltaUsed: nextMoraleUsed,
      hypeDeltaUsed: nextHypeUsed
    },
    morale,
    hype,
    capped
  };
}

/**
 * Prunes proRivalries to max 8 entries, evicting lowest intensity + oldest week first.
 */
export function pruneProRivalries(
  rivalries: Record<string, ProRivalry>
): Record<string, ProRivalry> {
  const entries = Object.values(rivalries);
  if (entries.length <= BALANCE_CONFIG.storage.maxProRivalries) return rivalries;
  const sorted = [...entries].sort((a, b) => {
    if (b.intensity !== a.intensity) return b.intensity - a.intensity;
    return parseWeekKeyOrdinal(b.lastWeekKey) - parseWeekKeyOrdinal(a.lastWeekKey);
  });
  const kept: Record<string, ProRivalry> = {};
  for (const r of sorted.slice(0, BALANCE_CONFIG.storage.maxProRivalries)) {
    kept[r.playerId] = r;
  }
  return kept;
}

/**
 * Ensures current roster teammates exist in socialGraph, archives departed teammates,
 * and handles the edge case where a former rival becomes a teammate.
 */
export function syncSocialGraphRoster(
  graph: LegendSocialGraph | undefined,
  events: SocialEvent[] | undefined,
  clubName: string,
  teammates: Array<{ n: string }>,
  weekKey: string,
  isFreeAgent: boolean
): { graph: LegendSocialGraph; events: SocialEvent[] } {
  const nextGraph: LegendSocialGraph = {
    teammateBonds: { ...(graph?.teammateBonds || {}) },
    proRivalries: { ...(graph?.proRivalries || {}) }
  };
  let nextEvents = Array.isArray(events) ? [...events] : [];

  const activeIds = new Set<string>();
  if (!isFreeAgent) {
    for (const tm of teammates) {
      const pid = makeStablePlayerId(tm.n);
      activeIds.add(pid);

      // Edge case: a rival becomes a teammate -> convert rivalry to moderate starting bond
      const existingRival = nextGraph.proRivalries[pid];
      if (existingRival) {
        const initAff =
          existingRival.relation === "AMIGO"
            ? clampNumber(BALANCE_CONFIG.socialGraph.defaultTeammateAffinity + Math.round(existingRival.intensity * 0.18), 55, 78)
            : BALANCE_CONFIG.socialGraph.convertedRivalInitialAffinity;
        nextGraph.teammateBonds[pid] = {
          playerId: pid,
          displayName: tm.n,
          clubName,
          affinity: initAff,
          level: getBondLevel(initAff),
          lastWeekKey: weekKey,
          archived: false
        };
        delete nextGraph.proRivalries[pid];
        nextEvents = appendSocialEvent(nextEvents, {
          type: "roster_transfer",
          actorIds: [pid],
          weekKey,
          delta: initAff - 50,
          reason:
            existingRival.relation === "RIVAL"
              ? `Ex-rival (${existingRival.displayName}) ahora comparte vestuario en ${clubName}.`
              : `Reencuentro con ${existingRival.displayName} como compañero en ${clubName}.`
        });
      } else if (!nextGraph.teammateBonds[pid]) {
        const initAff = BALANCE_CONFIG.socialGraph.defaultTeammateAffinity;
        nextGraph.teammateBonds[pid] = {
          playerId: pid,
          displayName: tm.n,
          clubName,
          affinity: initAff,
          level: getBondLevel(initAff),
          lastWeekKey: weekKey,
          archived: false
        };
      } else {
        nextGraph.teammateBonds[pid] = {
          ...nextGraph.teammateBonds[pid],
          displayName: tm.n,
          clubName,
          archived: false
        };
      }
    }
  }

  // Archive bonds of players no longer on the user's current roster
  for (const [pid, bond] of Object.entries(nextGraph.teammateBonds)) {
    if (!activeIds.has(pid) && !bond.archived) {
      nextGraph.teammateBonds[pid] = { ...bond, archived: true };
    }
  }

  return { graph: nextGraph, events: nextEvents };
}

/**
 * Applies gentle decay toward neutral (50 for bonds, 0 for rivalries) when idle >= 4 weeks.
 */
export function applySocialDecay(
  graph: LegendSocialGraph,
  currentWeekKey: string
): LegendSocialGraph {
  const curOrd = parseWeekKeyOrdinal(currentWeekKey);
  const idleMin = BALANCE_CONFIG.socialGraph.decayIdleWeeks;
  const nextBonds: Record<string, TeammateBond> = {};
  for (const [pid, b] of Object.entries(graph.teammateBonds)) {
    const gap = curOrd - parseWeekKeyOrdinal(b.lastWeekKey);
    if (gap >= idleMin && b.affinity !== BALANCE_CONFIG.socialGraph.affinityNeutralTarget) {
      const dir = b.affinity > BALANCE_CONFIG.socialGraph.affinityNeutralTarget ? -1 : 1;
      const step = Math.min(
        BALANCE_CONFIG.socialGraph.affinityDecayStep,
        Math.abs(b.affinity - BALANCE_CONFIG.socialGraph.affinityNeutralTarget)
      );
      const nextAff = clampNumber(b.affinity + dir * step, 0, 100);
      nextBonds[pid] = { ...b, affinity: nextAff, level: getBondLevel(nextAff) };
    } else {
      nextBonds[pid] = b;
    }
  }

  const nextRivals: Record<string, ProRivalry> = {};
  for (const [pid, r] of Object.entries(graph.proRivalries)) {
    const gap = curOrd - parseWeekKeyOrdinal(r.lastWeekKey);
    if (gap >= idleMin && r.intensity > 0) {
      const nextInt = Math.max(0, r.intensity - BALANCE_CONFIG.socialGraph.rivalryDecayStep);
      nextRivals[pid] = { ...r, intensity: nextInt };
    } else {
      nextRivals[pid] = r;
    }
  }

  return {
    teammateBonds: nextBonds,
    proRivalries: pruneProRivalries(nextRivals)
  };
}

/**
 * Adjusts teammate affinity or pro rivalry with weekly per-actor cap and
 * 3rd-interaction diminishing returns (x0.5).
 */
export function applyActorSocialDelta(params: {
  graph: LegendSocialGraph;
  budget: LegendSocialWeeklyBudget;
  events: SocialEvent[];
  playerId: string;
  displayName: string;
  clubName: string;
  isTeammate: boolean;
  relationHint?: "AMIGO" | "RIVAL";
  requestedDelta: number;
  weekKey: string;
  eventType: SocialEventType;
  reason: string;
  overrideWeeklyCap?: number;
}): {
  graph: LegendSocialGraph;
  budget: LegendSocialWeeklyBudget;
  events: SocialEvent[];
  appliedDelta: number;
  diminished: boolean;
} {
  const {
    graph,
    budget,
    events,
    playerId,
    displayName,
    clubName,
    isTeammate,
    relationHint = "RIVAL",
    requestedDelta,
    weekKey,
    eventType,
    reason,
    overrideWeeklyCap
  } = params;

  const nextBudget: LegendSocialWeeklyBudget = {
    ...budget,
    affinityByActor: { ...budget.affinityByActor },
    rivalryByActor: { ...budget.rivalryByActor },
    interactionsByActor: { ...budget.interactionsByActor }
  };

  const prevCount = nextBudget.interactionsByActor[playerId] || 0;
  const diminished = prevCount >= BALANCE_CONFIG.instaVal.samePersonDiminishAfter;
  const scaled =
    requestedDelta === 0
      ? 0
      : Math.sign(requestedDelta) *
        Math.max(
          1,
          Math.round(
            Math.abs(requestedDelta) * (diminished ? BALANCE_CONFIG.instaVal.samePersonDiminishMult : 1)
          )
        );
  nextBudget.interactionsByActor[playerId] = prevCount + 1;

  const nextGraph: LegendSocialGraph = {
    teammateBonds: { ...graph.teammateBonds },
    proRivalries: { ...graph.proRivalries }
  };

  let appliedDelta = 0;

  if (isTeammate) {
    const cap = overrideWeeklyCap ?? BALANCE_CONFIG.socialBudget.maxWeeklyAffinityPerTeammate;
    const used = nextBudget.affinityByActor[playerId] || 0;
    const clampedUsed = clampNumber(used + scaled, -cap, cap);
    appliedDelta = clampedUsed - used;
    nextBudget.affinityByActor[playerId] = clampedUsed;

    const prevBond = nextGraph.teammateBonds[playerId] || {
      playerId,
      displayName,
      clubName,
      affinity: BALANCE_CONFIG.socialGraph.defaultTeammateAffinity,
      level: getBondLevel(BALANCE_CONFIG.socialGraph.defaultTeammateAffinity),
      lastWeekKey: weekKey,
      archived: false
    };
    const nextAff = clampNumber(prevBond.affinity + appliedDelta, 0, 100);
    nextGraph.teammateBonds[playerId] = {
      ...prevBond,
      displayName,
      clubName,
      affinity: nextAff,
      level: getBondLevel(nextAff),
      lastWeekKey: weekKey,
      archived: false
    };
  } else {
    const cap = overrideWeeklyCap ?? BALANCE_CONFIG.socialBudget.maxWeeklyRivalryPerPro;
    const used = nextBudget.rivalryByActor[playerId] || 0;
    const clampedUsed = clampNumber(used + scaled, -cap, cap);
    appliedDelta = clampedUsed - used;
    nextBudget.rivalryByActor[playerId] = clampedUsed;

    const prevRiv = nextGraph.proRivalries[playerId];
    const nextInt = clampNumber((prevRiv?.intensity ?? 18) + Math.abs(appliedDelta), 0, 100);
    const nextRel: "AMIGO" | "RIVAL" =
      prevRiv && prevRiv.intensity >= 45 && prevRiv.relation !== relationHint
        ? prevRiv.relation
        : relationHint;

    nextGraph.proRivalries[playerId] = {
      playerId,
      displayName,
      clubName,
      relation: nextRel,
      intensity: nextInt,
      h2hWins: prevRiv?.h2hWins ?? 0,
      h2hLosses: prevRiv?.h2hLosses ?? 0,
      lastNote: reason,
      lastWeekKey: weekKey
    };
    nextGraph.proRivalries = pruneProRivalries(nextGraph.proRivalries);
  }

  const nextEvents =
    appliedDelta !== 0
      ? appendSocialEvent(events, {
          type: eventType,
          actorIds: [playerId],
          weekKey,
          delta: appliedDelta,
          reason
        })
      : events;

  return {
    graph: nextGraph,
    budget: nextBudget,
    events: nextEvents,
    appliedDelta,
    diminished
  };
}

/**
 * Updates true H2H win/loss counts ONLY when playing an actual opposite-team series.
 */
export function recordMatchH2HInSocialGraph(params: {
  graph: LegendSocialGraph;
  events: SocialEvent[];
  opponentClub: string;
  opponentPlayers: Player[];
  won: boolean;
  scoreStr: string;
  phaseLabel: string;
  weekKey: string;
  isHighStakes: boolean;
}): { graph: LegendSocialGraph; events: SocialEvent[]; highlightedRival: ProRivalry | null } {
  const {
    graph,
    events,
    opponentClub,
    opponentPlayers,
    won,
    scoreStr,
    phaseLabel,
    weekKey,
    isHighStakes
  } = params;

  const nextGraph: LegendSocialGraph = {
    teammateBonds: { ...graph.teammateBonds },
    proRivalries: { ...graph.proRivalries }
  };
  let nextEvents = [...events];
  let highlightedRival: ProRivalry | null = null;

  // Update any existing pro rivalry on the opposing roster
  for (const opp of opponentPlayers) {
    const pid = makeStablePlayerId(opp.n);
    const existing = nextGraph.proRivalries[pid];
    if (existing) {
      const gain = isHighStakes ? 10 : 6;
      const updated: ProRivalry = {
        ...existing,
        clubName: opponentClub,
        intensity: clampNumber(existing.intensity + gain, 0, 100),
        h2hWins: existing.h2hWins + (won ? 1 : 0),
        h2hLosses: existing.h2hLosses + (won ? 0 : 1),
        lastNote: `${won ? "Victoria" : "Derrota"} ${scoreStr} en ${phaseLabel}`,
        lastWeekKey: weekKey
      };
      nextGraph.proRivalries[pid] = updated;
      highlightedRival = updated;
      nextEvents = appendSocialEvent(nextEvents, {
        type: "match_h2h",
        actorIds: [pid],
        weekKey,
        delta: gain,
        reason: `Cruce directo vs ${opp.n} (${opponentClub}): ${won ? "W" : "L"} ${scoreStr} en ${phaseLabel}.`
      });
    }
  }

  // In high-stakes matches, if no rival existed yet on the opponent, spark one with their star player
  if (!highlightedRival && isHighStakes && opponentPlayers.length > 0) {
    const star = [...opponentPlayers].sort((a, b) => b.aim + b.clutch - (a.aim + a.clutch))[0];
    if (star) {
      const pid = makeStablePlayerId(star.n);
      const created: ProRivalry = {
        playerId: pid,
        displayName: star.n,
        clubName: opponentClub,
        relation: "RIVAL",
        intensity: 34,
        h2hWins: won ? 1 : 0,
        h2hLosses: won ? 0 : 1,
        lastNote: `Choque intenso ${scoreStr} en ${phaseLabel}`,
        lastWeekKey: weekKey
      };
      nextGraph.proRivalries[pid] = created;
      highlightedRival = created;
      nextEvents = appendSocialEvent(nextEvents, {
        type: "match_h2h",
        actorIds: [pid],
        weekKey,
        delta: 34,
        reason: `Nace rivalidad personal con ${star.n} tras ${scoreStr} en ${phaseLabel}.`
      });
    }
  }

  nextGraph.proRivalries = pruneProRivalries(nextGraph.proRivalries);
  return { graph: nextGraph, events: nextEvents, highlightedRival };
}

/**
 * Computes team bond average (0..100) for current non-archived teammates.
 */
export function getAverageTeammateBond(
  graph: LegendSocialGraph | undefined,
  teammates: Array<{ n: string }>
): number {
  if (!graph || teammates.length === 0) return BALANCE_CONFIG.socialGraph.defaultTeammateAffinity;
  let sum = 0;
  let count = 0;
  for (const tm of teammates) {
    const b = graph.teammateBonds[makeStablePlayerId(tm.n)];
    if (b) {
      sum += b.affinity;
      count += 1;
    }
  }
  return count > 0 ? Math.round(sum / count) : BALANCE_CONFIG.socialGraph.defaultTeammateAffinity;
}

/**
 * Finds an active rival/friend on the upcoming opponent roster for pre-match duel callout.
 */
export function findUpcomingRivalMatchup(
  career: LegendCareerState
): ProRivalry | null {
  if (!career.nextMatch || !career.socialGraph) return null;
  for (const opp of career.nextMatch.opponentPlayers) {
    const pid = makeStablePlayerId(opp.n);
    const r = career.socialGraph.proRivalries[pid];
    if (r && r.intensity >= 25) return r;
  }
  return null;
}

/**
 * Picks a deterministic friendly/rival pro outside the user's club for Day Off duos.
 */
export function pickProForDayOff(career: LegendCareerState): {
  playerId: string;
  displayName: string;
  clubName: string;
} {
  const existing = Object.values(career.socialGraph?.proRivalries || {});
  const weekKey = `${career.season}-${career.stepInSeason}`;
  const seed = fnv1aHash(`${career.saveId || career.player.username}|dayoff|${weekKey}`);

  if (existing.length > 0 && seed % 2 === 0) {
    const chosen = existing[seed % existing.length];
    return {
      playerId: chosen.playerId,
      displayName: chosen.displayName,
      clubName: chosen.clubName
    };
  }

  const clubs = TEAM_NAMES.filter((t) => t !== career.club.name);
  const clubName = clubs[seed % Math.max(1, clubs.length)] || TEAM_NAMES[0];
  const roster = DEFAULT_TEAMS[clubName] || [];
  const p = roster[(seed >> 3) % Math.max(1, roster.length)];
  const displayName = p?.n || `${clubName} Pro`;
  return {
    playerId: makeStablePlayerId(displayName),
    displayName,
    clubName
  };
}

export interface DayOffPlanOption {
  id: LegendDayOffPlanId;
  title: string;
  subtitle: string;
  effectsLabel: string;
  postsToInstaVal: boolean;
  disabled?: boolean;
  disabledReason?: string;
}

export function getDayOffPlanOptions(career: LegendCareerState): DayOffPlanOption[] {
  const injured = Boolean(career.injury && career.injury.weeksRemaining > 0);
  const injReason = injured
    ? `Bloqueado por baja médica (${career.injury!.name}, ${career.injury!.weeksRemaining} sem.)`
    : undefined;

  const base: DayOffPlanOption[] = career.isFreeAgent
    ? [
        {
          id: "fa_pro_train",
          title: "Duo Ranked con un Pro VCT",
          subtitle: "Mantén visibilidad en el circuito mientras escuchas ofertas.",
          effectsLabel: "+3 Hype · Vínculo con pro · -4 Fatiga · Post InstaVal",
          postsToInstaVal: true
        },
        {
          id: "personal_rest",
          title: "Desconexión Total",
          subtitle: "Baja pulsaciones fuera del servidor y recarga batería mental.",
          effectsLabel: "-16 Fatiga · +4 Moral · Post relajado",
          postsToInstaVal: true
        },
        {
          id: "fa_agent_call",
          title: "Café y Plan con tu Representante",
          subtitle: "Alinea expectativas de mercado y prepara tus próximos tryouts.",
          effectsLabel: "+3 Rep · +3 Moral · Sin fatiga",
          postsToInstaVal: false
        }
      ]
    : [
        {
          id: "team_dinner",
          title: "Cena / Salida con el Roster",
          subtitle: `Juntada fuera del servidor con tus compañeros de ${career.club.name}.`,
          effectsLabel: "+7 Afinidad · +5 Moral · -6 Fatiga · Post InstaVal",
          postsToInstaVal: true
        },
        {
          id: "rival_duo",
          title: "Duo / Juntada con un Pro Rival",
          subtitle: "Sesión nocturna de ranked o café en la sede con una figura de otro club.",
          effectsLabel: "+3 Hype · +6 Relación Pro · -3 Fatiga · Post InstaVal",
          postsToInstaVal: true
        },
        {
          id: "personal_rest",
          title: "Salida Privada y Descanso",
          subtitle: "Día libre lejos de los scrims para limpiar cabeza y recuperar físico.",
          effectsLabel: "-16 Fatiga · +4 Moral · Post personal",
          postsToInstaVal: true
        },
        {
          id: "coach_coffee",
          title: "Café Táctico con el Coach",
          subtitle: `Charla tranquila con ${career.club.coach.n} sobre roles y lecturas.`,
          effectsLabel: "+5 Confianza Coach · +2 Moral · -4 Fatiga",
          postsToInstaVal: false
        }
      ];

  if (!injured) return base;
  return base.map((opt) => ({ ...opt, disabled: true, disabledReason: injReason }));
}

export function isPlayoffTalkEligible(career: LegendCareerState): boolean {
  if (career.isFreeAgent || career.retired || career.eliminatedCurrentSplit) return false;
  if (!career.nextMatch) return false;
  const m = career.nextMatch;
  const isHighStage =
    m.isFinal ||
    m.isElimination ||
    m.isQualificationMatch ||
    m.phase === "MASTERS_1" ||
    m.phase === "MASTERS_2" ||
    m.phase === "CHAMPIONS" ||
    m.phase === "QUAL_PLAYOFFS";
  return isHighStage;
}

export interface PlayoffTalkOption {
  approach: LegendPlayoffTalkApproach;
  title: string;
  desc: string;
  keyStatHint: string;
}

export const PLAYOFF_TALK_OPTIONS: readonly PlayoffTalkOption[] = [
  {
    approach: "leader",
    title: "Discurso de Líder · Calma",
    desc: "Ordenar las comunicaciones y recordar el plan ronda a ronda.",
    keyStatHint: "Escala con IGL y Química"
  },
  {
    approach: "fire",
    title: "Fuego Competitivo · Presión",
    desc: "Encender al quinteto para salir a arrollar desde la pistola.",
    keyStatHint: "Escala con Confianza (riesgo si hay tensión)"
  },
  {
    approach: "tactical",
    title: "Ajuste Táctico con el IGL",
    desc: "Repasar setups de antistrat y timing de utilidades en la pizarra.",
    keyStatHint: "Escala con Utilidad e IGL"
  },
  {
    approach: "humor",
    title: "Quitar Presión con Humor",
    desc: "Soltar los nervios del escenario con una broma interna del roster.",
    keyStatHint: "Escala con Química del vestuario"
  }
];

/**
 * Evaluates a pre-series Playoff/LAN locker room talk deterministically.
 * Result is bounded within [-0.015, +0.035] matchMod and depends on leadership + team bond.
 */
export function evaluatePlayoffTalk(
  career: LegendCareerState,
  approach: LegendPlayoffTalkApproach
): LegendPlayoffTalkBonus {
  const p = career.player;
  const matchId = career.nextMatch?.id || `match-${career.season}-${career.stepInSeason}`;
  const avgBond = getAverageTeammateBond(career.socialGraph, career.club.teammates);
  const cfg = BALANCE_CONFIG.playoffTalk;

  let score = 0;
  let label = "";
  let outcomeText = "";
  let moraleBoost = 0;
  let clutchBoost = 0;
  let entryBoost = 0;

  if (approach === "leader") {
    score = (p.igl - cfg.leaderThresholdIgl) * 0.04 + (avgBond - 55) * 0.02;
    label = "Vestuario: Calma de Líder";
    if (score >= 0.45) {
      moraleBoost = 4;
      clutchBoost = 3;
      outcomeText = "El vestuario compró tu serenidad: comunicaciones limpias y nervios de acero en clutch.";
    } else if (score >= -0.2) {
      moraleBoost = 2;
      clutchBoost = 1;
      outcomeText = "Mensaje sólido antes de salir al escenario; el quinteto entra concentrado.";
    } else {
      moraleBoost = 0;
      outcomeText = "El discurso sonó algo forzado para tu rol actual; impacto neutro en la serie.";
    }
  } else if (approach === "fire") {
    score = (p.conf - cfg.fireThresholdConf) * 0.045 + (avgBond - 58) * 0.02;
    label = "Vestuario: Fuego Competitivo";
    if (score >= 0.45) {
      moraleBoost = 4;
      entryBoost = 4;
      outcomeText = "¡Explosión de energía! El roster salió a comerse la primera mitad desde la ronda pistola.";
    } else if (score >= -0.15) {
      moraleBoost = 2;
      entryBoost = 2;
      outcomeText = "Buen empujón anímico para salir agresivos en las aperturas.";
    } else {
      moraleBoost = -2;
      entryBoost = -1;
      outcomeText = "Demasiada tensión en un vestuario frío: algunos compañeros entraron acelerados.";
    }
  } else if (approach === "tactical") {
    score = ((p.util + p.igl) / 2 - cfg.tacticalThresholdUtil) * 0.045 + (p.coachTrust - 55) * 0.015;
    label = "Vestuario: Ajuste Táctico";
    if (score >= 0.4) {
      moraleBoost = 2;
      clutchBoost = 2;
      entryBoost = 2;
      outcomeText = "Gran lectura en la pizarra junto al staff: el equipo detectó las tendencias del rival.";
    } else if (score >= -0.2) {
      moraleBoost = 1;
      clutchBoost = 1;
      outcomeText = "Repaso claro de setups defensivos y rotaciones clave.";
    } else {
      moraleBoost = 0;
      outcomeText = "Sobrecarga de información de último minuto; decidieron volver al plan base.";
    }
  } else {
    // humor
    score = (avgBond - cfg.humorChemThreshold) * 0.05 + (p.morale - 60) * 0.015;
    label = "Vestuario: Ambiente Relajado";
    if (score >= 0.4) {
      moraleBoost = 5;
      clutchBoost = 2;
      outcomeText = "Risas antes del túnel de salida: cero miedo escénico y química al máximo.";
    } else if (score >= -0.2) {
      moraleBoost = 2;
      outcomeText = "Bajó la tensión del backstage y el quinteto salió suelto.";
    } else {
      moraleBoost = -1;
      outcomeText = "Con la química baja, la broma no terminó de caer bien antes de una serie tan tensa.";
    }
  }

  const rawMod =
    score >= 0.45
      ? 0.028 + Math.min(0.007, (score - 0.45) * 0.01)
      : score >= -0.15
        ? 0.012
        : approach === "fire" || approach === "humor"
          ? -0.012
          : 0;

  return {
    approach,
    moraleBoost,
    clutchBoost,
    entryBoost,
    matchMod: clampNumber(Number(rawMod.toFixed(4)), cfg.minMatchMod, cfg.maxMatchMod),
    label,
    outcomeText,
    appliedMatchId: matchId
  };
}

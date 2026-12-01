import {
  BALANCE_CONFIG,
  clampNumber,
  makeAbsoluteWeek,
  makeStablePlayerId
} from "../../core/balanceConfig.ts";
import { calcPlayerOvr } from "./managerHelpers.ts";
import { createEmptyManagerTalkState, makeManagerWeekKey } from "./managerMigrations.ts";
import type {
  ManagerCareerState,
  ManagerPlayer,
  ManagerPlayerPromise,
  ManagerPromiseType,
  ManagerTalkState,
  ManagerTalkTopic
} from "./types.ts";

export interface ManagerTalkChoice {
  id: string;
  label: string;
  description: string;
  preview: string;
  moraleDelta: number;
  chemistryDelta: number;
  fatigueDelta: number;
  unhappyReset?: boolean;
  promise?: {
    type: ManagerPromiseType;
    dueInWeeks: number;
    label: string;
  };
}

export interface TalkConcernMeta {
  topic: ManagerTalkTopic;
  badge: string | null;
  title: string;
  prompt: string;
  severity: "warn" | "loss" | "info" | "ok";
}

/**
 * Deterministic topic detection with strict tie-break priority (Plan v2):
 * contract > minutes > morale > fatigue > praise
 */
export function detectPlayerTalkTopic(player: ManagerPlayer): ManagerTalkTopic {
  if ((player.contractYears ?? 2) <= 1 && !player.isAcademy) {
    return "contract";
  }
  if (Boolean(player.sub) && ((player.unhappyWeeks || 0) >= 2 || calcPlayerOvr(player) >= 82)) {
    return "minutes";
  }
  if ((player.morale ?? 75) < 55 || (player.unhappyWeeks || 0) >= 2) {
    return "morale";
  }
  if ((player.fatigue ?? 0) >= 72) {
    return "fatigue";
  }
  return "praise";
}

export function getTalkConcernMeta(player: ManagerPlayer, topic?: ManagerTalkTopic): TalkConcernMeta {
  const resolved = topic ?? detectPlayerTalkTopic(player);
  if (resolved === "contract") {
    return {
      topic: "contract",
      badge: "Contrato",
      title: `Futuro contractual de ${player.n}`,
      prompt: `${player.n} entra en su último año de contrato (${player.contractYears}T restante) y quiere saber si forma parte del proyecto a largo plazo.`,
      severity: "warn"
    };
  }
  if (resolved === "minutes") {
    return {
      topic: "minutes",
      badge: "Minutos",
      title: `Rol y titularidad de ${player.n}`,
      prompt: `${player.n} siente que tiene nivel (OVR ${calcPlayerOvr(player)}) para estar en el quinteto titular y pide claridad sobre sus minutos.`,
      severity: "loss"
    };
  }
  if (resolved === "morale") {
    return {
      topic: "morale",
      badge: "Moral",
      title: `Confianza y estado anímico de ${player.n}`,
      prompt: `La moral de ${player.n} (${player.morale ?? 75}/100) está tocada tras las últimas semanas. Una conversación directa puede reconducir su enfoque.`,
      severity: "loss"
    };
  }
  if (resolved === "fatigue") {
    return {
      topic: "fatigue",
      badge: "Fatiga",
      title: `Carga física y mental de ${player.n}`,
      prompt: `${player.n} acumula ${player.fatigue ?? 0}% de fatiga y está cerca del agotamiento competitivo.`,
      severity: "warn"
    };
  }
  return {
    topic: "praise",
    badge: null,
    title: `Charla de refuerzo con ${player.n}`,
    prompt: `${player.n} mantiene una dinámica positiva en el vestuario. Puedes reforzar su liderazgo o exigirle un salto de nivel.`,
    severity: "ok"
  };
}

export function getTalkOptionsForTopic(
  topic: ManagerTalkTopic,
  player: ManagerPlayer
): ManagerTalkChoice[] {
  if (topic === "contract") {
    return [
      {
        id: "contract_promise_renewal",
        label: `Prometer renovación en las próximas ${BALANCE_CONFIG.managerTalks.promiseWindowWeeks} semanas`,
        description: "Le aseguras que es pieza clave y abrirás mesa de renovación pronto.",
        preview: `+9 Moral · +4 Química · Promesa (${BALANCE_CONFIG.managerTalks.promiseWindowWeeks} sem: renovar a ≥2T)`,
        moraleDelta: 9,
        chemistryDelta: 4,
        fatigueDelta: 0,
        unhappyReset: true,
        promise: {
          type: "renewal",
          dueInWeeks: BALANCE_CONFIG.managerTalks.promiseWindowWeeks,
          label: `Renovar contrato de ${player.n} en ≤${BALANCE_CONFIG.managerTalks.promiseWindowWeeks} semanas`
        }
      },
      {
        id: "contract_earn_it",
        label: "Pedir que demuestre su valor en el servidor",
        description: "Sin promesas vacías: el nuevo contrato dependerá de los resultados.",
        preview: "+3 Moral · +2 Química · Sin promesa",
        moraleDelta: 3,
        chemistryDelta: 2,
        fatigueDelta: 0
      },
      {
        id: "contract_honest_market",
        label: "Ser transparente: evaluaremos el mercado al final del año",
        description: "Evitas falsas expectativas aunque enfría el corto plazo.",
        preview: "-3 Moral · +3 Química (honestidad) · Sin promesa",
        moraleDelta: -3,
        chemistryDelta: 3,
        fatigueDelta: 0
      }
    ];
  }

  if (topic === "minutes") {
    return [
      {
        id: "minutes_promise_starter",
        label: "Prometerle titularidad en las próximas 3 semanas",
        description: "Le garantizas un hueco en el quinteto titular para demostrar su nivel.",
        preview: "+10 Moral · +3 Química · Promesa (3 sem: titular)",
        moraleDelta: 10,
        chemistryDelta: 3,
        fatigueDelta: 0,
        unhappyReset: true,
        promise: {
          type: "minutes",
          dueInWeeks: 3,
          label: `Dar titularidad a ${player.n} en ≤3 semanas`
        }
      },
      {
        id: "minutes_sixth_man_role",
        label: "Valorar su rol estratégico de 6to hombre",
        description: "Explicas que su polivalencia es clave para rotaciones y bajas.",
        preview: "+5 Moral · +4 Química · Sin promesa",
        moraleDelta: 5,
        chemistryDelta: 4,
        fatigueDelta: 0
      },
      {
        id: "minutes_firm_merit",
        label: "Exigir más trabajo en scrims antes de mover el quinteto",
        description: "Postura firme de meritocracia del cuerpo técnico.",
        preview: "-2 Moral · +5 Química del vestuario",
        moraleDelta: -2,
        chemistryDelta: 5,
        fatigueDelta: 0
      }
    ];
  }

  if (topic === "morale") {
    return [
      {
        id: "morale_support",
        label: "Respaldo total en privado y quitarle presión",
        description: "Le recuerdas por qué está en el club y le das margen de error.",
        preview: "+9 Moral · +4 Química · -5 Fatiga",
        moraleDelta: 9,
        chemistryDelta: 4,
        fatigueDelta: -5,
        unhappyReset: true
      },
      {
        id: "morale_vod_focus",
        label: "Revisar sus mejores rondas en VOD juntos",
        description: "Refuerzo técnico concreto para recuperar la confianza en duelos.",
        preview: "+6 Moral · +5 Química",
        moraleDelta: 6,
        chemistryDelta: 5,
        fatigueDelta: 0
      },
      {
        id: "morale_challenge",
        label: "Desafiar su orgullo competitivo",
        description: "Tono directo para despertar hambre de revancha en la próxima serie.",
        preview: "+4 Moral · +2 Química (alto carácter)",
        moraleDelta: 4,
        chemistryDelta: 2,
        fatigueDelta: 0
      }
    ];
  }

  if (topic === "fatigue") {
    return [
      {
        id: "fatigue_promise_rest",
        label: "Prometerle reducción de carga esta quincena",
        description: "Ajustarás los entrenamientos o le darás rotación para recuperar piernas.",
        preview: "+6 Moral · -10 Fatiga · Promesa (2 sem: fatiga ≤55%)",
        moraleDelta: 6,
        chemistryDelta: 3,
        fatigueDelta: -10,
        promise: {
          type: "rest",
          dueInWeeks: 2,
          label: `Bajar fatiga de ${player.n} a ≤55% en ≤2 semanas`
        }
      },
      {
        id: "fatigue_light_session",
        label: "Cambiar su rutina a sesiones ligeras hoy",
        description: "Alivio inmediato sin comprometer el calendario de prácticas.",
        preview: "+4 Moral · -7 Fatiga · +2 Química",
        moraleDelta: 4,
        chemistryDelta: 2,
        fatigueDelta: -7
      },
      {
        id: "fatigue_push_through",
        label: "Pedirle un último esfuerzo por el equipo",
        description: "Le explicas que el tramo de torneo exige sacrificio colectivo.",
        preview: "-2 Moral · +5 Química · Sin descanso",
        moraleDelta: -2,
        chemistryDelta: 5,
        fatigueDelta: 0
      }
    ];
  }

  // praise
  return [
    {
      id: "praise_leadership",
      label: "Elogiar su profesionalismo y liderazgo",
      description: "Reconoces su impacto positivo en el vestuario y en los scrims.",
      preview: "+6 Moral · +5 Química",
      moraleDelta: 6,
      chemistryDelta: 5,
      fatigueDelta: 0
    },
    {
      id: "praise_raise_bar",
      label: "Felicitarle y pedirle un paso más en Playoffs",
      description: "Refuerzo ambicioso orientado a cerrar series grandes.",
      preview: "+4 Moral · +4 Química · -3 Fatiga",
      moraleDelta: 4,
      chemistryDelta: 4,
      fatigueDelta: -3
    },
    {
      id: "praise_mentor",
      label: "Pedirle que acompañe a los compañeros en la química",
      description: "Usa su buen momento para cohesionar al quinteto entero.",
      preview: "+3 Moral · +7 Química del vestuario",
      moraleDelta: 3,
      chemistryDelta: 7,
      fatigueDelta: 0
    }
  ];
}

export function syncManagerTalkWindow(
  talks: ManagerTalkState | undefined,
  season: number,
  week: number
): ManagerTalkState {
  const weekKey = makeManagerWeekKey(season, week);
  if (!talks) return createEmptyManagerTalkState(season, week);
  if (talks.weekKey === weekKey) return talks;
  return {
    ...talks,
    weekKey,
    weeklyUsed: 0
  };
}

export function canTalkToPlayer(
  talks: ManagerTalkState | undefined,
  playerName: string,
  season: number,
  week: number
): { allowed: boolean; reason?: string; talksLeft: number; cooldownWeeksLeft: number } {
  const synced = syncManagerTalkWindow(talks, season, week);
  const maxPerWeek = BALANCE_CONFIG.managerTalks.maxTalksPerWeek;
  const talksLeft = Math.max(0, maxPerWeek - synced.weeklyUsed);

  const pid = makeStablePlayerId(playerName);
  const curAbs = makeAbsoluteWeek(season, week);
  const lastAbs = synced.cooldowns[pid];
  const cdTotal = BALANCE_CONFIG.managerTalks.playerCooldownWeeks;
  const cooldownWeeksLeft =
    typeof lastAbs === "number" ? Math.max(0, cdTotal - (curAbs - lastAbs)) : 0;

  if (talksLeft <= 0) {
    return {
      allowed: false,
      reason: `Ya realizaste tus ${maxPerWeek} charlas 1-a-1 esta semana.`,
      talksLeft: 0,
      cooldownWeeksLeft
    };
  }
  if (cooldownWeeksLeft > 0) {
    return {
      allowed: false,
      reason: `Enfriamiento activo (${cooldownWeeksLeft} sem. restantes con ${playerName}).`,
      talksLeft,
      cooldownWeeksLeft
    };
  }
  return { allowed: true, talksLeft, cooldownWeeksLeft: 0 };
}

export function getActivePromiseForPlayer(
  talks: ManagerTalkState | undefined,
  playerName: string
): ManagerPlayerPromise | null {
  if (!talks || !Array.isArray(talks.promises)) return null;
  const pid = makeStablePlayerId(playerName);
  return talks.promises.find((p) => p.playerId === pid && p.fulfilled === null) || null;
}

function addWeeksToCalendar(season: number, week: number, add: number): { season: number; week: number } {
  let s = season;
  let w = week + add;
  while (w > 33) {
    w -= 33;
    s += 1;
  }
  return { season: s, week: w };
}

export function resolvePlayerTalk(
  M: ManagerCareerState,
  playerIdx: number,
  choiceId: string
): { ok: true; summary: string; promiseCreated: ManagerPlayerPromise | null } | { ok: false; error: string } {
  const club = M.clubs[M.userTeam];
  const player = club?.players[playerIdx];
  if (!club || !player) {
    return { ok: false, error: "Jugador no encontrado en la plantilla." };
  }

  const synced = syncManagerTalkWindow(M.talks, M.season, M.week);
  const eligibility = canTalkToPlayer(synced, player.n, M.season, M.week);
  if (!eligibility.allowed) {
    return { ok: false, error: eligibility.reason || "Charla no disponible." };
  }

  const topic = detectPlayerTalkTopic(player);
  const choices = getTalkOptionsForTopic(topic, player);
  const choice = choices.find((c) => c.id === choiceId);
  if (!choice) {
    return { ok: false, error: "Opción de charla no válida." };
  }

  // Apply bounded stat changes
  player.morale = clampNumber((player.morale ?? 75) + choice.moraleDelta, 15, 100);
  player.fatigue = clampNumber((player.fatigue ?? 0) + choice.fatigueDelta, 0, 100);
  if (choice.unhappyReset) {
    player.unhappyWeeks = 0;
  }
  M.rosterChemistry = clampNumber((M.rosterChemistry ?? 75) + choice.chemistryDelta, 20, 100);

  const pid = makeStablePlayerId(player.n);
  const curAbs = makeAbsoluteWeek(M.season, M.week);

  let promiseCreated: ManagerPlayerPromise | null = null;
  let nextPromises = [...synced.promises];
  if (choice.promise) {
    const filtered = nextPromises.filter(
      (pr) => !(pr.playerId === pid && pr.fulfilled === null && pr.type === choice.promise!.type)
    );
    const due = addWeeksToCalendar(M.season, M.week, choice.promise.dueInWeeks);
    const newPromise: ManagerPlayerPromise = {
      id: `pr-${pid}-${curAbs}-${choice.promise.type}`,
      playerId: pid,
      playerName: player.n,
      type: choice.promise.type,
      createdSeason: M.season,
      createdWeek: M.week,
      dueSeason: due.season,
      dueWeek: due.week,
      fulfilled: null,
      summary: choice.promise.label
    };
    promiseCreated = newPromise;
    filtered.push(newPromise);
    nextPromises = filtered;
  }

  const summary = `Charla 1-a-1 con ${player.n}: ${choice.label} (${choice.moraleDelta >= 0 ? "+" : ""}${choice.moraleDelta} Moral, ${choice.chemistryDelta >= 0 ? "+" : ""}${choice.chemistryDelta} Química${promiseCreated ? ` · Promesa activa` : ""}).`;

  M.talks = {
    weekKey: synced.weekKey,
    weeklyUsed: synced.weeklyUsed + 1,
    cooldowns: {
      ...synced.cooldowns,
      [pid]: curAbs
    },
    promises: nextPromises,
    recentNotes: [summary, ...(synced.recentNotes || [])].slice(0, 12)
  };

  return { ok: true, summary, promiseCreated };
}

/**
 * Evaluates pending promises every week in advanceWeek().
 * Fulfilled promises reward morale & chemistry; breached promises apply a strictly harsher penalty
 * than the original benefit so promises carry real managerial weight.
 */
export function evaluateDuePromises(M: ManagerCareerState): {
  fulfilled: string[];
  breached: string[];
} {
  const fulfilled: string[] = [];
  const breached: string[] = [];
  if (!M.talks || !Array.isArray(M.talks.promises) || M.talks.promises.length === 0) {
    return { fulfilled, breached };
  }

  const club = M.clubs[M.userTeam];
  if (!club) return { fulfilled, breached };

  const curAbs = makeAbsoluteWeek(M.season, M.week);
  const remaining: ManagerPlayerPromise[] = [];

  for (const pr of M.talks.promises) {
    if (pr.fulfilled !== null) continue;
    const player = club.players.find((p) => makeStablePlayerId(p.n) === pr.playerId);
    if (!player) {
      // Player transferred/released -> drop cleanly
      continue;
    }

    const isMetNow =
      (pr.type === "minutes" && !player.sub) ||
      (pr.type === "renewal" && (player.contractYears ?? 0) >= 2) ||
      (pr.type === "rest" && (player.fatigue ?? 0) <= 55);

    if (isMetNow) {
      player.morale = clampNumber(
        (player.morale ?? 75) + BALANCE_CONFIG.managerTalks.promiseFulfillMorale,
        15,
        100
      );
      player.unhappyWeeks = 0;
      M.rosterChemistry = clampNumber(
        (M.rosterChemistry ?? 75) + BALANCE_CONFIG.managerTalks.promiseFulfillChem,
        20,
        100
      );
      fulfilled.push(
        `Promesa cumplida con ${player.n} (${pr.summary}): +${BALANCE_CONFIG.managerTalks.promiseFulfillMorale} Moral, +${BALANCE_CONFIG.managerTalks.promiseFulfillChem} Química.`
      );
      continue;
    }

    const dueAbs = makeAbsoluteWeek(pr.dueSeason, pr.dueWeek);
    if (curAbs >= dueAbs) {
      player.morale = clampNumber(
        (player.morale ?? 75) + BALANCE_CONFIG.managerTalks.promiseBreachMorale,
        10,
        100
      );
      player.unhappyWeeks =
        (player.unhappyWeeks || 0) + BALANCE_CONFIG.managerTalks.promiseBreachUnhappyDelta;
      M.rosterChemistry = clampNumber(
        (M.rosterChemistry ?? 75) + BALANCE_CONFIG.managerTalks.promiseBreachChem,
        15,
        100
      );
      breached.push(
        `Promesa incumplida con ${player.n} (${pr.summary}): ${BALANCE_CONFIG.managerTalks.promiseBreachMorale} Moral, ${BALANCE_CONFIG.managerTalks.promiseBreachChem} Química.`
      );
      continue;
    }

    remaining.push(pr);
  }

  M.talks = {
    ...syncManagerTalkWindow(M.talks, M.season, M.week),
    promises: remaining
  };

  return { fulfilled, breached };
}

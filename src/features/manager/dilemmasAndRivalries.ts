import { BALANCE_CONFIG } from "../../core/balanceConfig.ts";
import { calcPlayerOvr, clamp, fmtMoney } from "./managerHelpers.ts";
import { calcClubSalaryCap } from "./economyRules.ts";
import { getManagerTag } from "./managerProfile.ts";
import type {
  ClubRivalryMatchEntry,
  ClubRivalryRecord,
  ManagerCareerState,
  PendingDilemma,
  RivalryPreMatchStance
} from "./types.ts";

export function isClasicoHeat(heat: number): boolean {
  return heat >= 60;
}

export function getRivalryTierLabel(heat: number): string {
  if (heat >= 85) return "Némesis";
  if (heat >= 60) return "Clásico VCT";
  if (heat >= 40) return "Rivalidad";
  if (heat >= 22) return "Tensión";
  return "Cruce";
}

export function getRivalryRecord(
  M: ManagerCareerState,
  opponent: string
): ClubRivalryRecord | null {
  return M.rivalries?.[opponent] || null;
}

interface HistoricRivalryDef {
  a: string;
  b: string;
  heat: number;
  label: string;
}

export const HISTORIC_VCT_RIVALRIES: HistoricRivalryDef[] = [
  // AMERICAS
  { a: "KRÜ Esports", b: "Leviatán", heat: 74, label: "El Clásico LATAM" },
  { a: "LOUD", b: "MIBR", heat: 70, label: "Clásico Brasileño" },
  { a: "LOUD", b: "FURIA", heat: 64, label: "Derbi Brasileño" },
  { a: "MIBR", b: "FURIA", heat: 62, label: "Derbi Brasileño" },
  { a: "Sentinels", b: "100 Thieves", heat: 72, label: "Clásico Norteamericano" },
  { a: "Sentinels", b: "G2 Esports", heat: 65, label: "Rivalidad Top Americas" },
  { a: "NRG", b: "Sentinels", heat: 64, label: "Clásico NA" },
  { a: "NRG", b: "G2 Esports", heat: 62, label: "Choque de Titánes NA" },
  // EMEA
  { a: "Karmine Corp", b: "Gentle Mates", heat: 76, label: "Le Classique Français" },
  { a: "FUT Esports", b: "BBL Esports", heat: 74, label: "Derbi Turco" },
  { a: "Fnatic", b: "Team Liquid", heat: 70, label: "Clásico Histórico EMEA" },
  { a: "Fnatic", b: "Team Heretics", heat: 66, label: "Rivalidad Élite EMEA" },
  { a: "Team Vitality", b: "Karmine Corp", heat: 64, label: "Derbi Francés" },
  // PACIFIC
  { a: "ZETA DIVISION", b: "Crazy Raccoon", heat: 76, label: "Clásico Japonés" },
  { a: "T1", b: "Gen.G", heat: 74, label: "Clásico Coreano" },
  { a: "Paper Rex", b: "Gen.G", heat: 66, label: "Rivalidad Élite Pacific" },
  { a: "Paper Rex", b: "Rex Regum Qeon", heat: 64, label: "Derbi SEA" },
  { a: "FULL SENSE", b: "Rex Regum Qeon", heat: 62, label: "Rivalidad del Sudeste Asiático" },
  // CHINA
  { a: "EDward Gaming", b: "Bilibili Gaming", heat: 72, label: "Clásico Chino VCT" },
  { a: "JD Gaming", b: "Bilibili Gaming", heat: 68, label: "Clásico CN" },
  { a: "All Gamers", b: "TYLOO", heat: 68, label: "Clásico Histórico FPS CN" },
  { a: "EDward Gaming", b: "Trace Esports", heat: 63, label: "Rivalidad CN" }
];

export function seedHistoricRivalries(
  userTeam: string,
  availableClubs: Record<string, unknown>,
  existing?: Record<string, ClubRivalryRecord>
): Record<string, ClubRivalryRecord> {
  const out: Record<string, ClubRivalryRecord> = { ...(existing || {}) };
  for (const def of HISTORIC_VCT_RIVALRIES) {
    let opp: string | null = null;
    if (def.a === userTeam) opp = def.b;
    else if (def.b === userTeam) opp = def.a;
    if (!opp || !availableClubs[opp]) continue;

    const prev = out[opp];
    if (!prev) {
      out[opp] = {
        opponent: opp,
        heat: def.heat,
        wins: 0,
        losses: 0,
        lastSeason: 2027,
        lastWeek: 1,
        reason: `${def.label} (Rivalidad Histórica VCT)`,
        history: [],
        streak: 0,
        preMatchStance: null
      };
    } else if (prev.heat < def.heat) {
      out[opp] = {
        ...prev,
        heat: def.heat,
        reason: (prev.history?.length || 0) > 0 ? prev.reason : `${def.label} (Rivalidad Histórica VCT)`
      };
    }
  }
  return out;
}

export function evaluatePreMatchStanceOutcome(
  stance: RivalryPreMatchStance | null | undefined,
  userWon: boolean,
  opponent: string
): {
  moraleDelta: number;
  boardDelta: number;
  chemistryDelta: number;
  summary: string | null;
} {
  if (!stance) {
    return { moraleDelta: 0, boardDelta: 0, chemistryDelta: 0, summary: null };
  }
  if (stance === "hype") {
    if (userWon) {
      return {
        moraleDelta: 8,
        boardDelta: 5,
        chemistryDelta: 4,
        summary: `¡Respaldaste tus declaraciones ante ${opponent}! (+8 Moral, +5 Directiva, +4 Química).`
      };
    }
    return {
      moraleDelta: -9,
      boardDelta: -6,
      chemistryDelta: -4,
      summary: `Calentar la previa ante ${opponent} salió caro tras la derrota (-9 Moral, -6 Directiva, -4 Química).`
    };
  }
  // respect
  if (userWon) {
    return {
      moraleDelta: 2,
      boardDelta: 1,
      chemistryDelta: 2,
      summary: `Victoria serena ante ${opponent} con respeto táctico (+2 Moral, +2 Química).`
    };
  }
  return {
    moraleDelta: -2,
    boardDelta: 0,
    chemistryDelta: 0,
    summary: `Derrota controlada ante ${opponent} sin ruido mediático (-2 Moral).`
  };
}

export function updateRivalryAfterMatch(
  M: ManagerCareerState,
  opponent: string,
  userWon: boolean,
  stage: string,
  scoreDiff: number,
  scoreStr?: string
): {
  becameClasico: boolean;
  record: ClubRivalryRecord;
  stanceOutcome: ReturnType<typeof evaluatePreMatchStanceOutcome>;
} {
  if (!M.rivalries) M.rivalries = {};
  const prev = M.rivalries[opponent];
  const wasClasico = prev ? isClasicoHeat(prev.heat) : false;

  const isPlayoffOrIntl =
    stage.includes("po") || stage.includes("masters") || stage === "champions";
  const isClose = scoreDiff <= 1;
  const heatGain =
    (isPlayoffOrIntl ? 26 : 14) + (isClose ? 12 : 4) + (!userWon ? 8 : 4);

  const stageClean =
    stage === "champions"
      ? "Champions"
      : stage.includes("masters")
        ? "Masters"
        : stage.includes("po")
          ? "Playoffs"
          : "Liga Regular";

  const reason =
    stage === "champions"
      ? `Choque en VALORANT Champions (T${M.season})`
      : stage.includes("masters")
        ? `Cruce internacional en Masters (T${M.season})`
        : stage.includes("po")
          ? `Eliminatoria directa en Playoffs Regionales (T${M.season})`
          : isClose
            ? `Serie al límite en Fase Regular (T${M.season})`
            : `Duelo directo de liga regional (T${M.season})`;

  const prevStreak = prev?.streak || 0;
  const nextStreak = userWon
    ? prevStreak > 0
      ? prevStreak + 1
      : 1
    : prevStreak < 0
      ? prevStreak - 1
      : -1;

  const entry: ClubRivalryMatchEntry = {
    season: M.season,
    stage: stageClean,
    score: scoreStr || (userWon ? `W (+${Math.max(1, scoreDiff)})` : `L (-${Math.max(1, scoreDiff)})`),
    won: userWon
  };

  const prevHistory = Array.isArray(prev?.history) ? prev.history : [];
  const nextHistory = [entry, ...prevHistory].slice(0, BALANCE_CONFIG.storage.maxRivalryHistoryEntries);
  const stanceOutcome = evaluatePreMatchStanceOutcome(prev?.preMatchStance, userWon, opponent);

  const next: ClubRivalryRecord = {
    opponent,
    heat: clamp((prev?.heat || 15) + heatGain + (prev?.preMatchStance === "hype" ? 8 : 0), 0, 100),
    wins: (prev?.wins || 0) + (userWon ? 1 : 0),
    losses: (prev?.losses || 0) + (userWon ? 0 : 1),
    lastSeason: M.season,
    lastWeek: M.week,
    reason,
    history: nextHistory,
    streak: nextStreak,
    preMatchStance: null
  };

  M.rivalries[opponent] = next;
  return {
    becameClasico: !wasClasico && isClasicoHeat(next.heat),
    record: next,
    stanceOutcome
  };
}

export function maybeGenerateWeeklyDilemma(M: ManagerCareerState): PendingDilemma | null {
  if (M.pendingDilemma || M.week <= 1 || M.week >= 33) return null;
  const gap = M.week - (M.lastDilemmaWeek || 0);
  if (gap < 3) return null;
  if (Math.random() > 0.55) return null;

  const club = M.clubs[M.userTeam];
  const mgrName = getManagerTag(M.managerProfile);
  const starters = club.players.filter((p) => !p.sub && !(p.injuredWeeks > 0));
  const star =
    starters.slice().sort((a, b) => calcPlayerOvr(b) - calcPlayerOvr(a))[0] || club.players[0];
  const igl =
    starters.slice().sort((a, b) => b.igl - a.igl)[0] || club.players[0];
  const rookie = club.players.find((p) => p.isAcademy || p.age <= 20);
  const payroll = club.players.reduce((s, p) => s + (p.salary || 2500), 0);
  const cap = calcClubSalaryCap(club, M.settings.difficulty);

  const candidates: PendingDilemma[] = [];

  if (payroll > cap) {
    candidates.push({
      id: `dil-cap-${M.season}-${M.week}`,
      season: M.season,
      week: M.week,
      category: "FINANZAS",
      title: "Presión de la Directiva por el Tope Salarial",
      body: `La nómina semanal (${fmtMoney(payroll)}) supera el tope recomendado (${fmtMoney(cap)}) y está generando impuesto de lujo. La junta exige a ${mgrName} una señal de control financiero.`,
      choices: [
        {
          id: "cut_bonus",
          label: "Recortar viáticos y primas menores",
          preview: "+$30,000 caja · +5 Directiva · -5 Moral",
          budgetDelta: 30000,
          boardDelta: 5,
          moraleDelta: -5,
          newsHeadline: `La directiva respalda el ajuste financiero de ${mgrName} en ${M.userTeam}`,
          newsCat: "OFICIAL",
          outcomeText: `La directiva valoró el ajuste de gastos impulsado por ${mgrName}, aunque el plantel notó el recorte.`
        },
        {
          id: "defend_project",
          label: "Defender la inversión galáctica",
          preview: "-6 Directiva · +5 Moral · +4 Química",
          boardDelta: -6,
          moraleDelta: 5,
          chemistryDelta: 4,
          newsHeadline: `Polémica en redes por la gestión de ${mgrName}: ${M.userTeam} ignora el tope salarial`,
          newsCat: "DRAMA",
          outcomeText: `El vestuario cerró filas con ${mgrName}, pero la junta exige trofeos inmediatos.`
        }
      ]
    });
  }

  if (M.adaptationWeeks > 0 || M.rosterChemistry < 74) {
    candidates.push({
      id: `dil-ego-${M.season}-${M.week}`,
      season: M.season,
      week: M.week,
      category: "VESTUARIO",
      title: `Choque de egos en el quinteto alrededor de ${star.n}`,
      body: `Tras los cambios recientes en el roster, ${star.n} reclama más recursos y libertad en el mapa mientras el resto pide una estructura más equilibrada.`,
      subjectPlayer: star.n,
      choices: [
        {
          id: "back_system",
          label: "Priorizar sistema colectivo y disciplina",
          preview: "+10 Química · +3 Directiva · -4 Moral",
          chemistryDelta: 10,
          boardDelta: 3,
          moraleDelta: -4,
          outcomeText: "El equipo aceptó el rol colectivo; la química del quinteto subió de golpe."
        },
        {
          id: "back_star",
          label: `Construir el plan alrededor de ${star.n}`,
          preview: "+6 Moral · +1.8% Prep. próximo partido · -5 Química",
          moraleDelta: 6,
          prepBonus: 0.018,
          chemistryDelta: -5,
          outcomeText: `${star.n} salió enchufado para el próximo duelo, aunque quedaron roces internos.`
        },
        {
          id: "team_dinner",
          label: "Sesión privada con psicólogo deportivo ($14,000)",
          preview: "-$14,000 · +8 Química · +5 Moral",
          budgetDelta: -14000,
          chemistryDelta: 8,
          moraleDelta: 5,
          outcomeText: "La intervención profesional calmó el vestuario sin sacrificar rendimiento."
        }
      ]
    });
  }

  if (rookie) {
    candidates.push({
      id: `dil-rookie-${M.season}-${M.week}`,
      season: M.season,
      week: M.week,
      category: "PRENSA",
      title: `Clip viral de ${rookie.n} dispara el hype en redes`,
      body: `Un ace en ranked de ${rookie.n} (${rookie.age} años) superó el millón de vistas. La afición pide foco mediático y minutos importantes para la joven promesa.`,
      subjectPlayer: rookie.n,
      choices: [
        {
          id: "media_push",
          label: "Lanzar campaña mediática con patrocinadores",
          preview: "+$28,000 · +4 Directiva · +6 Fatiga",
          budgetDelta: 28000,
          boardDelta: 4,
          fatigueDelta: 6,
          newsHeadline: `Fenómeno mediático: ${M.userTeam} capitaliza la explosión viral de ${rookie.n}`,
          newsCat: "OFICIAL",
          outcomeText: "Los patrocinadores celebraron el impacto comercial del juvenil."
        },
        {
          id: "protect_kid",
          label: "Protegerlo del ruido y enfocarlo en scrims",
          preview: "+6 Química · +4 Moral · -5 Fatiga",
          chemistryDelta: 6,
          moraleDelta: 4,
          fatigueDelta: -5,
          outcomeText: "El cuerpo técnico aplaudió tu gestión para evitar presión innecesaria."
        }
      ]
    });
  }

  candidates.push(
    {
      id: `dil-sponsor-${M.season}-${M.week}`,
      season: M.season,
      week: M.week,
      category: "SPONSOR",
      title: "Propuesta relámpago de sponsor polémico",
      body: `Una plataforma de apuestas cripto ofrece una inyección inmediata de $55,000 por aparecer en las camisetas de ${M.userTeam} este mes, pero podría generar críticas de la comunidad.`,
      choices: [
        {
          id: "accept_crypto",
          label: "Aceptar el acuerdo ($55,000)",
          preview: "+$55,000 caja · -6 Directiva · -4 Moral",
          budgetDelta: 55000,
          boardDelta: -6,
          moraleDelta: -4,
          newsHeadline: `Polémica en redes por la gestión de ${mgrName}: ${M.userTeam} firma sponsor controvertido`,
          newsCat: "DRAMA",
          outcomeText: "El dinero alivió la tesorería, aunque la prensa criticó el movimiento."
        },
        {
          id: "reject_crypto",
          label: "Rechazar para cuidar la reputación del club",
          preview: "+6 Directiva · +4 Moral",
          boardDelta: 6,
          moraleDelta: 4,
          newsHeadline: `La directiva respalda el proyecto de ${mgrName} tras rechazar un sponsor polémico`,
          newsCat: "OFICIAL",
          outcomeText: "La directiva y los aficionados elogiaron la integridad de la organización."
        }
      ]
    },
    {
      id: `dil-scrims-${M.season}-${M.week}`,
      season: M.season,
      week: M.week,
      category: "TÁCTICA",
      title: "Filtración de VODs de scrims en foros",
      body: `Se filtró una ronda de prácticas de ${M.userTeam} mostrando vuestras ejecuciones favoritas. DT ${club.coach.n} y ${igl.n} proponen respuestas opuestas.`,
      subjectPlayer: igl.n,
      choices: [
        {
          id: "rebuild_playbook",
          label: "Rehacer el libreto con sesiones extra nocturnas",
          preview: "+2.2% Prep. próximo partido · +10 Fatiga · +3 Química",
          prepBonus: 0.022,
          fatigueDelta: 10,
          chemistryDelta: 3,
          outcomeText: "El nuevo playbook sorprenderá al rival, a costa de piernas cansadas."
        },
        {
          id: "use_as_bait",
          label: "Convertir la filtración en trampa (anti-strat)",
          preview: "+1.4% Prep. próximo partido · +4 Moral",
          prepBonus: 0.014,
          moraleDelta: 4,
          newsHeadline: `Juego mental: DT ${club.coach.n} convierte una filtración de scrims en cebo táctico`,
          newsCat: "RUMOR",
          outcomeText: "El equipo entrenó variaciones rápidas para castigar a quien copie la filtración."
        }
      ]
    },
    {
      id: `dil-igl-${M.season}-${M.week}`,
      season: M.season,
      week: M.week,
      category: "VESTUARIO",
      title: `Disputa táctica entre ${igl.n} y DT ${club.coach.n}`,
      body: `${igl.n} quiere más libertad para improvisar mid-rounds en directo, mientras DT ${club.coach.n} insiste en ejecutar al pie de la letra las llamadas preparadas.`,
      subjectPlayer: igl.n,
      choices: [
        {
          id: "back_coach",
          label: `Respaldar la autoridad de DT ${club.coach.n}`,
          preview: "+1.5% Prep. · +4 Directiva · -4 Moral",
          prepBonus: 0.015,
          boardDelta: 4,
          moraleDelta: -4,
          outcomeText: "La estructura táctica quedó intacta bajo el mando del cuerpo técnico."
        },
        {
          id: "back_igl",
          label: `Dar autonomía a ${igl.n} dentro del servidor`,
          preview: "+7 Moral · +5 Química · -2 Directiva",
          moraleDelta: 7,
          chemistryDelta: 5,
          boardDelta: -2,
          outcomeText: `${igl.n} agradeció la confianza y el ambiente de prácticas mejoró notablemente.`
        }
      ]
    }
  );

  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  return chosen || null;
}

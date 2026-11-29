import {
  formatRegionalVenueTag,
  formatTournamentVenueBanner,
  getPrimaryRoleFromStr,
  getRegionalVenue,
  getSeasonVenues
} from "../../core/index.ts";
import type { Coach, Player, Region, RoleName, TeamMeta } from "../../core/index.ts";
import { calcClubAvgOvr, calcLegendOvr, clamp } from "./legendHelpers.ts";
import type {
  LegendAllProMember,
  LegendCareerState,
  LegendMatchFixture,
  LegendMvpInterviewOption,
  LegendMvpInterviewPrompt,
  LegendSeasonAwardEntry,
  LegendSeasonChampionEntry,
  LegendSeasonRecap
} from "./types.ts";

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

const STAGE_REPORTERS: Array<{ name: string; outlet: string }> = [
  { name: "Yinsu", outlet: "VCT BROADCAST DESK" },
  { name: "Mimi", outlet: "VCT STAGE INTERVIEW" },
  { name: "Goldenboy", outlet: "ESCENARIO LAN VCT" },
  { name: "Sliggy", outlet: "MESA TÁCTICA VCT" },
  { name: "Pansy", outlet: "CASTERS DESK" },
  { name: "Balla", outlet: "VLR.GG LIVE" },
  { name: "Achilios", outlet: "VCT GLOBAL FEED" },
  { name: "Bren", outlet: "POST-MATCH DESK" }
];

interface InterviewTemplate {
  id: string;
  match: (ctx: InterviewCtx) => boolean;
  contextBadge: (ctx: InterviewCtx) => string;
  question: (ctx: InterviewCtx) => string;
  options: (ctx: InterviewCtx) => LegendMvpInterviewOption[];
}

interface InterviewCtx {
  username: string;
  clubName: string;
  oppName: string;
  stageLabel: string;
  scoreStr: string;
  agent: string;
  rating: number;
  acs: number;
  kills: number;
  deaths: number;
  assists: number;
  isFinal: boolean;
  isGlobal: boolean;
  isUpset: boolean;
  isPlayIn: boolean;
  isClose: boolean;
  won: boolean;
}

const INTERVIEW_TEMPLATES: InterviewTemplate[] = [
  {
    id: "grand_final_trophy",
    match: (c) => c.isFinal && c.won,
    contextBadge: () => "GRAN FINAL · MVP DEL TÍTULO",
    question: (c) =>
      `${c.username}, acabas de levantar el trofeo en ${c.stageLabel} venciendo ${c.scoreStr} a ${c.oppName} con ${c.rating.toFixed(2)} de Rating 2.0 usando ${c.agent}. ¿Qué significa esta noche para tu carrera?`,
    options: (c) => [
      {
        id: "humble_team",
        tone: "HUMILDE",
        label: "Agradecer al cuerpo técnico y a todo el quinteto",
        quote: `Sin mis cuatro compañeros y el staff de ${c.clubName} nada de esto existe. Yo solo rematé lo que preparamos toda la semana.`,
        advisorHint: "Dispara Confianza del Coach y Reputación profesional sin riesgo.",
        moraleDelta: 6,
        hypeDelta: 5,
        reputationDelta: 9,
        coachTrustDelta: 9,
        confDelta: 0
      },
      {
        id: "confident_era",
        tone: "CONFIADO",
        label: "Declarar que empieza tu era en el circuito VCT",
        quote: `Vinimos a demostrar quién manda en el servidor. Hoy con ${c.agent} sentí que nadie podía pararnos, y esto apenas empieza.`,
        advisorHint: "Máximo salto de Hype y +1 Confianza (CNF), pero exige espalda ante el coach.",
        moraleDelta: 8,
        hypeDelta: 14,
        reputationDelta: 4,
        coachTrustDelta: -2,
        confDelta: 1
      },
      {
        id: "tactical_prep",
        tone: "TÁCTICO",
        label: "Desglosar el anti-strat que rompió a su rival",
        quote: `Leímos cada rotación de ${c.oppName} desde el veto. Ajustamos el ritmo en mid-round y nunca pudieron adaptarse.`,
        advisorHint: "Equilibrio élite: enamora a analistas, scouts Partner y a tu coach.",
        moraleDelta: 5,
        hypeDelta: 6,
        reputationDelta: 10,
        coachTrustDelta: 8,
        confDelta: 0
      },
      {
        id: "fans_shoutout",
        tone: "FANS",
        label: "Dedicar el trofeo a la afición y tu región",
        quote: `Escuchar a toda la grada gritar nuestro nombre en las rondas finales nos dio alas. ¡Este título es para todos los que creyeron!`,
        advisorHint: "Sube Hype masivo, Moral y simpatía global de sponsors.",
        moraleDelta: 9,
        hypeDelta: 12,
        reputationDelta: 6,
        coachTrustDelta: 3,
        confDelta: 0
      }
    ]
  },
  {
    id: "open_upset_giant",
    match: (c) => c.isUpset && c.won,
    contextBadge: () => "BATACAZO HISTÓRICO · MVP",
    question: (c) =>
      `Nadie en el panel apostaba por ${c.clubName} frente al Partner ${c.oppName}, y cerraste la serie ${c.scoreStr} como MVP con ${c.acs} ACS. ¿Qué le dices a los que dudaban del circuito abierto?`,
    options: (c) => [
      {
        id: "spicy_warning",
        tone: "CONFIADO",
        label: "Avisar a los Partners que ninguno está a salvo",
        quote: `El escudo Partner no gana rondas. Si ${c.oppName} nos subestimó, que tomen nota los demás: vinimos a quitarles el sitio.`,
        advisorHint: "Titular viral garantizado (+Hype y +1 CNF), puede generar ligera tensión.",
        moraleDelta: 7,
        hypeDelta: 15,
        reputationDelta: 5,
        coachTrustDelta: -2,
        confDelta: 1
      },
      {
        id: "respect_grind",
        tone: "HUMILDE",
        label: "Destacar el hambre y trabajo silencioso del roster",
        quote: `Respetamos muchísimo a ${c.oppName}, pero llevamos meses entrenando 12 horas al día para noches como hoy. El trabajo habló por nosotros.`,
        advisorHint: "Aumenta fuertemente tu Reputación ante franquicias Partner y tu Coach.",
        moraleDelta: 6,
        hypeDelta: 7,
        reputationDelta: 10,
        coachTrustDelta: 8,
        confDelta: 0
      },
      {
        id: "tactical_veto",
        tone: "TÁCTICO",
        label: "Explicar cómo castigaron las rutinas del favorito",
        quote: `Estudiamos sus últimas demos: siempre rotaban temprano ante presión en medio. Con ${c.agent} aprovechamos esos huecos una y otra vez.`,
        advisorHint: "Los scouts Tier 1 aman a jugadores con esta lectura (+Reputación y +Coach).",
        moraleDelta: 5,
        hypeDelta: 6,
        reputationDelta: 11,
        coachTrustDelta: 7,
        confDelta: 0
      },
      {
        id: "underdog_fans",
        tone: "FANS",
        label: "Celebrar con los jugadores del servidor que sueñan con esto",
        quote: `Hace poco estaba en Ranked soñando con este escenario. Si estás grindeando en el Open Qualifier, sigue empujando: sí se puede.`,
        advisorHint: "Conecta emocionalmente con toda la comunidad (+Hype y +Moral).",
        moraleDelta: 9,
        hypeDelta: 12,
        reputationDelta: 7,
        coachTrustDelta: 3,
        confDelta: 0
      }
    ]
  },
  {
    id: "playin_survival",
    match: (c) => c.isPlayIn && c.won,
    contextBadge: () => "SUPERVIVENCIA PLAY-INS · MVP",
    question: (c) =>
      `La presión de los Play-Ins era asfixiante y te echaste a ${c.clubName} al hombro (${c.kills}/${c.deaths}/${c.assists}) ante ${c.oppName}. ¿Cómo mantuviste la cabeza fría?`,
    options: (c) => [
      {
        id: "ice_veins",
        tone: "CONFIADO",
        label: "Afirmar que te creces cuando todo está en juego",
        quote: `Cuando la serie es a vida o muerte es cuando mejor disparo. Me encanta ese silencio tenso antes de cada ronda decisiva.`,
        advisorHint: "Dispara Hype y eleva tu temple (+1 CNF).",
        moraleDelta: 7,
        hypeDelta: 12,
        reputationDelta: 4,
        coachTrustDelta: 0,
        confDelta: 1
      },
      {
        id: "team_comms",
        tone: "HUMILDE",
        label: "Acreditar la calma en los comms del equipo",
        quote: `Nadie entró en pánico cuando se apretó el marcador. El coach nos dio pausas clave y el equipo confió en cada llamada.`,
        advisorHint: "Fortalece la química del vestuario (+Coach y +Moral).",
        moraleDelta: 6,
        hypeDelta: 4,
        reputationDelta: 7,
        coachTrustDelta: 9,
        confDelta: 0
      },
      {
        id: "macro_discipline",
        tone: "TÁCTICO",
        label: "Resaltar el control económico y disciplina en retakes",
        quote: `En Play-Ins la gente se precipita por nervios. Nosotros jugamos cada trade con calma y cuidamos la economía ronda a ronda.`,
        advisorHint: "Perfil ultra profesional (+Reputación y +Coach).",
        moraleDelta: 5,
        hypeDelta: 5,
        reputationDelta: 9,
        coachTrustDelta: 7,
        confDelta: 0
      },
      {
        id: "fans_energy",
        tone: "FANS",
        label: "Agradecer el apoyo en el momento más delicado",
        quote: `Sabíamos que mucha gente estaba sufriendo con nosotros en el chat y en la arena. Hoy cumplimos por ellos.`,
        advisorHint: "Excelente balance de Hype, Moral y buena imagen.",
        moraleDelta: 8,
        hypeDelta: 10,
        reputationDelta: 6,
        coachTrustDelta: 3,
        confDelta: 0
      }
    ]
  },
  {
    id: "global_stage_clinic",
    match: (c) => c.isGlobal && c.won,
    contextBadge: () => "ESCENARIO INTERNACIONAL · MVP",
    question: (c) =>
      `Brillaste en el escenario global de ${c.stageLabel} contra ${c.oppName} (${c.rating.toFixed(2)} R2.0 con ${c.agent}). ¿Sientes que tu región está un paso por delante del resto del mundo?`,
    options: (c) => [
      {
        id: "region_pride",
        tone: "CONFIADO",
        label: "Sacar pecho y lanzar un dardo al resto de regiones",
        quote: `Hoy quedó claro quién dicta el ritmo internacional. Nos dijeron que ${c.oppName} tenía mejor macro, pero en el servidor mandamos nosotros.`,
        advisorHint: "Incendia las redes internacionales (+14 Hype y +1 CNF), ligero riesgo con el coach.",
        moraleDelta: 7,
        hypeDelta: 14,
        reputationDelta: 5,
        coachTrustDelta: -2,
        confDelta: 1
      },
      {
        id: "respect_global",
        tone: "HUMILDE",
        label: "Mostrar respeto al rival y mantener los pies en la tierra",
        quote: `${c.oppName} nos exigió al máximo. Ganar aquí es enorme, pero un torneo internacional solo se gana manteniendo esta humildad hasta el último mapa.`,
        advisorHint: "Imagen de superestrella madura (+Reputación y +Coach).",
        moraleDelta: 6,
        hypeDelta: 6,
        reputationDelta: 10,
        coachTrustDelta: 8,
        confDelta: 0
      },
      {
        id: "agent_mastery",
        tone: "TÁCTICO",
        label: "Analizar el impacto de tu pick de agente en el meta",
        quote: `Preparamos protocolos específicos con ${c.agent} para neutralizar sus aperturas. El trabajo de análisis previo marcó la diferencia.`,
        advisorHint: "Altamente valorado por analistas y entrenadores.",
        moraleDelta: 5,
        hypeDelta: 7,
        reputationDelta: 9,
        coachTrustDelta: 7,
        confDelta: 0
      },
      {
        id: "global_crowd",
        tone: "FANS",
        label: "Rendirte al ambiente del público internacional",
        quote: `Jugar frente a una arena así con miles de personas gritando cada clutch es el sueño de cualquier jugador. ¡Gracias por esta energía!`,
        advisorHint: "Dispara simpatía mundial y moral del jugador.",
        moraleDelta: 9,
        hypeDelta: 11,
        reputationDelta: 7,
        coachTrustDelta: 3,
        confDelta: 0
      }
    ]
  },
  {
    id: "high_acs_domination",
    match: (c) => c.won && (c.acs >= 255 || c.rating >= 1.38),
    contextBadge: () => "RECITAL MECÁNICO · MVP",
    question: (c) =>
      `¡Qué exhibición individual, ${c.username}! ${c.acs} de ACS y ${c.kills}/${c.deaths}/${c.assists} con ${c.agent} ante ${c.oppName}. ¿En qué momento sentiste que eras imparable hoy?`,
    options: (c) => [
      {
        id: "aim_god",
        tone: "CONFIADO",
        label: "Decir que nadie en el servidor podía ganarte un 1v1",
        quote: `Desde el calentamiento sabía que hoy caían todos los disparos. Cuando entro en ese estado, solo pido que me pongan duelos delante.`,
        advisorHint: "Aumenta muchísimo el Hype y suma +1 Confianza (CNF).",
        moraleDelta: 8,
        hypeDelta: 13,
        reputationDelta: 4,
        coachTrustDelta: -2,
        confDelta: 1
      },
      {
        id: "setup_teammates",
        tone: "HUMILDE",
        label: "Dar el crédito a las flashes y soporte de tus compañeros",
        quote: `La gente mira mis ${c.kills} bajas, pero mis compañeros me pusieron flashes y recon perfectos en cada entrada. Así es fácil brillar.`,
        advisorHint: "Maximiza la química de equipo y la confianza de tu coach.",
        moraleDelta: 6,
        hypeDelta: 5,
        reputationDelta: 8,
        coachTrustDelta: 9,
        confDelta: 0
      },
      {
        id: "timing_study",
        tone: "TÁCTICO",
        label: "Atribuirlo al estudio de timings y posicionamiento",
        quote: `No fue solo puntería: sabíamos en qué segundo exacto limpiaban cada esquina y solo tuve que esperar el timing correcto.`,
        advisorHint: "Eleva tu estatus como jugador inteligente (+Reputación y +Coach).",
        moraleDelta: 5,
        hypeDelta: 6,
        reputationDelta: 10,
        coachTrustDelta: 7,
        confDelta: 0
      },
      {
        id: "fans_show",
        tone: "FANS",
        label: "Dedicar los highlights a quienes siguen tu stream y carrera",
        quote: `Me gusta dar espectáculo y que la gente disfrute viendo a ${c.clubName}. ¡Espero que hayan grabado esos clips para redes!`,
        advisorHint: "Impulsa tu marca personal, Hype y Moral.",
        moraleDelta: 8,
        hypeDelta: 11,
        reputationDelta: 6,
        coachTrustDelta: 2,
        confDelta: 0
      }
    ]
  },
  {
    id: "mvp_in_defeat",
    match: (c) => !c.won,
    contextBadge: () => "MVP A PESAR DE LA DERROTA",
    question: (c) =>
      `Fue una caída dura (${c.scoreStr} ante ${c.oppName}), pero aun así te llevaste el MVP del partido con ${c.rating.toFixed(2)} R2.0. ¿Cómo digieres una noche así?`,
    options: (c) => [
      {
        id: "protect_team",
        tone: "HUMILDE",
        label: "Asumir responsabilidad colectiva y proteger al roster",
        quote: `El MVP no sirve si perdemos. Ganamos como equipo y perdemos como equipo; vamos a revisar juntos cada ronda y volveremos más fuertes.`,
        advisorHint: "Respuesta de capitán: enorme subida de Confianza del Coach y Reputación.",
        moraleDelta: 5,
        hypeDelta: 4,
        reputationDelta: 10,
        coachTrustDelta: 10,
        confDelta: 0
      },
      {
        id: "hungry_revenge",
        tone: "CONFIADO",
        label: "Prometer revancha inmediata en el próximo cruce",
        quote: `Me voy con rabia porque sé que podemos ganarles. Que ${c.oppName} disfrute hoy, porque la próxima vez no nos van a frenar.`,
        advisorHint: "Genera narrativa de rivalidad (+Hype y +Moral), leve fricción con el coach.",
        moraleDelta: 7,
        hypeDelta: 11,
        reputationDelta: 4,
        coachTrustDelta: -2,
        confDelta: 1
      },
      {
        id: "clinical_fix",
        tone: "TÁCTICO",
        label: "Señalar los ajustes tácticos concretos para la próxima serie",
        quote: `Nos faltó cerrar un par de post-plants y leer mejor sus eco rounds. Ya detectamos el patrón y lo corregiremos en scrims mañana mismo.`,
        advisorHint: "Muestra frialdad analítica y evita dramas internos.",
        moraleDelta: 4,
        hypeDelta: 4,
        reputationDelta: 8,
        coachTrustDelta: 7,
        confDelta: 0
      },
      {
        id: "thank_fans_loss",
        tone: "FANS",
        label: "Pedir disculpas a la afición y agradecer el aliento",
        quote: `Duele no haber podido darles la victoria hoy, pero sus mensajes nos levantan la cabeza. Vamos a dejarnos todo en la siguiente serie.`,
        advisorHint: "Refuerza la lealtad de tu comunidad y suaviza la moral.",
        moraleDelta: 7,
        hypeDelta: 8,
        reputationDelta: 7,
        coachTrustDelta: 4,
        confDelta: 0
      }
    ]
  },
  {
    id: "close_thriller",
    match: (c) => c.won && c.isClose,
    contextBadge: () => "SERIE DE INFARTO · MVP",
    question: (c) =>
      `Una batalla cerradísima (${c.scoreStr}) frente a ${c.oppName} donde tus rondas clave definieron el cierre. ¿Qué pasaba por tu mente en el mapa decisivo?`,
    options: (c) => [
      {
        id: "trust_instinct",
        tone: "CONFIADO",
        label: "Confiar en tu instinto y pedir la jugada decisiva",
        quote: `En el mapa decisivo miré al equipo y les dije: 'dénme el duelo'. Para momentos de infarto es que uno entrena toda la vida.`,
        advisorHint: "Fuerte subida de Hype y +1 Confianza (CNF).",
        moraleDelta: 7,
        hypeDelta: 12,
        reputationDelta: 5,
        coachTrustDelta: -1,
        confDelta: 1
      },
      {
        id: "credit_unity",
        tone: "HUMILDE",
        label: "Destacar que el equipo nunca bajó los brazos",
        quote: `Cuando se apretó el marcador nadie se señaló. Nos reímos en la pausa táctica, respiramos hondo y sacamos adelante las rondas juntos.`,
        advisorHint: "Fortalece moral y confianza del staff técnico.",
        moraleDelta: 7,
        hypeDelta: 5,
        reputationDelta: 8,
        coachTrustDelta: 8,
        confDelta: 0
      },
      {
        id: "read_patterns",
        tone: "TÁCTICO",
        label: "Explicar el cambio de ritmo que rompió el empate",
        quote: `Notamos que ${c.oppName} repetía el mismo stack defensivo en rondas armadas. Cambiamos a ejecuciones lentas con ${c.agent} y se quedaron sin respuestas.`,
        advisorHint: "Gran reconocimiento de analistas y entrenadores.",
        moraleDelta: 5,
        hypeDelta: 6,
        reputationDelta: 9,
        coachTrustDelta: 7,
        confDelta: 0
      },
      {
        id: "hype_crowd",
        tone: "FANS",
        label: "Bajar la adrenalina celebrando con los seguidores",
        quote: `¡Perdón por casi provocarles un infarto! Pero ganar series así de apretadas sabe diez veces mejor con su apoyo.`,
        advisorHint: "Sube Hype, Moral y cercanía con la audiencia.",
        moraleDelta: 8,
        hypeDelta: 11,
        reputationDelta: 6,
        coachTrustDelta: 3,
        confDelta: 0
      }
    ]
  },
  {
    id: "standard_mvp_spotlight",
    match: () => true,
    contextBadge: () => "MVP DE LA SERIE · ZONA MIXTA",
    question: (c) =>
      `${c.username}, fuiste elegido MVP de la serie (${c.scoreStr} vs ${c.oppName}) firmando ${c.rating.toFixed(2)} R2.0 y ${c.acs} ACS con ${c.agent}. ¿Cuál es el techo de ${c.clubName} esta temporada?`,
    options: (c) => [
      {
        id: "step_by_step",
        tone: "HUMILDE",
        label: "Ir partido a partido sin perder el hambre",
        quote: `Estamos muy contentos con la victoria, pero todavía cometemos errores que queremos pulir. Si seguimos trabajando así, podemos pelear contra cualquiera.`,
        advisorHint: "Discurso sólido y confiable (+Coach y +Reputación).",
        moraleDelta: 6,
        hypeDelta: 5,
        reputationDelta: 8,
        coachTrustDelta: 8,
        confDelta: 0
      },
      {
        id: "bold_contender",
        tone: "CONFIADO",
        label: "Colocar a tu equipo entre los favoritos al título",
        quote: `No estamos aquí solo para participar. Hoy demostramos que ${c.clubName} tiene potencia de fuego para pelear por levantar trofeos este año.`,
        advisorHint: "Mucho Hype y +1 Confianza (CNF), pequeña presión extra.",
        moraleDelta: 7,
        hypeDelta: 12,
        reputationDelta: 4,
        coachTrustDelta: -1,
        confDelta: 1
      },
      {
        id: "system_growth",
        tone: "TÁCTICO",
        label: "Hablar de la evolución del map pool y la utilidad",
        quote: `Hemos trabajado mucho nuestra profundidad de mapas y el uso de ${c.agent}. Hoy se vio un equipo mucho más ordenado en mid-round.`,
        advisorHint: "Muy valorado por el staff y scouts del circuito.",
        moraleDelta: 5,
        hypeDelta: 6,
        reputationDelta: 9,
        coachTrustDelta: 7,
        confDelta: 0
      },
      {
        id: "fans_grateful",
        tone: "FANS",
        label: "Mandar un saludo directo a los fans y tu país",
        quote: `Siempre veo las banderas y el apoyo en redes antes de salir a jugar. Este MVP va dedicado a toda la gente que nos sigue cada jornada.`,
        advisorHint: "Impulsa Hype, Moral y atractivo comercial.",
        moraleDelta: 8,
        hypeDelta: 10,
        reputationDelta: 6,
        coachTrustDelta: 3,
        confDelta: 0
      }
    ]
  }
];

export function generateMvpInterview(
  C: LegendCareerState,
  fixture: LegendMatchFixture,
  opts: {
    won: boolean;
    scoreStr: string;
    userAgent: string;
    userRating: number;
    userAcs: number;
    userKills: number;
    userDeaths: number;
    userAssists: number;
  }
): LegendMvpInterviewPrompt {
  const p = C.player;
  const mediaLvl = p.investments.mediaAdvisor || 0;
  const isGlobal =
    fixture.phase === "MASTERS_1" ||
    fixture.phase === "MASTERS_2" ||
    fixture.phase === "CHAMPIONS";
  const isUpset =
    (C.club.tier === "OPEN" || C.club.tier === "GAME_CHANGERS") &&
    fixture.opponentTier === "PARTNER";
  const isPlayIn = fixture.phase === "PLAYINS_C1" || fixture.phase === "PLAYINS_C2";
  const scoreParts = opts.scoreStr.split("-").map((n) => parseInt(n, 10));
  const isClose =
    scoreParts.length === 2 &&
    !Number.isNaN(scoreParts[0]) &&
    !Number.isNaN(scoreParts[1]) &&
    Math.abs(scoreParts[0] - scoreParts[1]) <= 1;

  const ctx: InterviewCtx = {
    username: p.username,
    clubName: C.club.name,
    oppName: fixture.opponentName,
    stageLabel: fixture.stageLabel,
    scoreStr: opts.scoreStr,
    agent: opts.userAgent,
    rating: opts.userRating,
    acs: opts.userAcs,
    kills: opts.userKills,
    deaths: opts.userDeaths,
    assists: opts.userAssists,
    isFinal: fixture.isFinal,
    isGlobal,
    isUpset,
    isPlayIn,
    isClose,
    won: opts.won
  };

  const matching = INTERVIEW_TEMPLATES.filter((t) => t.match(ctx));
  const template = matching.length > 1 && Math.random() < 0.72 ? matching[0] : pick(matching);
  const reporter = pick(STAGE_REPORTERS);

  const options = template.options(ctx).map((o) => ({ ...o }));

  // Recommend the highest strategic option based on current player needs when mediaAdvisor >= 1
  if (mediaLvl >= 1) {
    let bestIdx = 0;
    if (p.coachTrust < 65) {
      bestIdx = options.findIndex((o) => o.tone === "HUMILDE");
    } else if (p.hype < 55) {
      bestIdx = options.findIndex((o) => o.tone === "FANS" || o.tone === "CONFIADO");
    } else if (p.reputation < 70) {
      bestIdx = options.findIndex((o) => o.tone === "TÁCTICO");
    } else {
      bestIdx = options.findIndex((o) => o.tone === "CONFIADO");
    }
    if (bestIdx < 0) bestIdx = 0;
    options[bestIdx].isRecommended = true;
  }

  // Unlock exclusive 5th PR Masterclass option when mediaAdvisor >= 2!
  if (mediaLvl >= 2) {
    const eliteBonus = mediaLvl >= 3 ? 3 : 0;
    options.push({
      id: "pr_masterclass",
      tone: "PR_ELITE",
      label:
        mediaLvl >= 3
          ? "Discurso Maestro de Director de Comunicaciones (PR Nv.3)"
          : "Respuesta Blindada por Asesor de Media (PR Nv.2)",
      quote: `Hoy ${C.club.name} demostró carácter, preparación y respeto por la competencia. Gracias al staff por el plan con ${opts.userAgent} y a cada fan que nos empuja: vamos por todo en VCT ${C.season}.`,
      advisorHint:
        "Respuesta preparada en camerinos: eleva Hype, Reputación, Moral, Coach y +1 Confianza sin ninguna penalización.",
      isRecommended: true,
      isPrElite: true,
      moraleDelta: 8 + eliteBonus,
      hypeDelta: 12 + eliteBonus,
      reputationDelta: 10 + eliteBonus,
      coachTrustDelta: 8 + Math.floor(eliteBonus / 2),
      confDelta: 1
    });
  }

  const advisorBriefing =
    mediaLvl === 0
      ? null
      : mediaLvl === 1
        ? `Tu Media Trainer (Nv.1) te marcó la respuesta más inteligente para tu situación actual (+35% impacto positivo en entrevistas).`
        : mediaLvl === 2
          ? `Tu Asesor PR (Nv.2) preparó una respuesta blindada de élite en camerinos, amortigua cualquier polémica y potencia +55% tus ganancias mediáticas.`
          : `Tu Director de Comunicaciones (Nv.3) domina la narrativa del escenario: respuesta maestra desbloqueada, cero penalizaciones y +75% impacto en Hype y Reputación.`;

  return {
    id: `INT-${C.season}-${Date.now().toString(36)}`,
    season: C.season,
    stageLabel: fixture.stageLabel,
    opponentName: fixture.opponentName,
    scoreStr: opts.scoreStr,
    userRating: opts.userRating,
    userAcs: opts.userAcs,
    userKills: opts.userKills,
    userDeaths: opts.userDeaths,
    userAssists: opts.userAssists,
    userAgent: opts.userAgent,
    reporterName: reporter.name,
    outlet: reporter.outlet,
    contextBadge: template.contextBadge(ctx),
    question: template.question(ctx),
    mediaAdvisorLevel: mediaLvl,
    advisorBriefing,
    options
  };
}

export function resolveMvpInterviewChoice(
  prompt: LegendMvpInterviewPrompt,
  optionId: string,
  playerUsername: string,
  clubName: string,
  mediaAdvisorLevel: number
): {
  chosen: LegendMvpInterviewOption;
  moraleDelta: number;
  hypeDelta: number;
  reputationDelta: number;
  coachTrustDelta: number;
  confDelta: number;
  summaryText: string;
  newsHeadline: string;
  newsBody: string;
  newsQuote: string;
  newsCat: "OFICIAL" | "DRAMA";
} {
  const chosen = prompt.options.find((o) => o.id === optionId) || prompt.options[0];
  const posMult =
    mediaAdvisorLevel >= 3 ? 1.75 : mediaAdvisorLevel === 2 ? 1.55 : mediaAdvisorLevel === 1 ? 1.35 : 1.0;

  const scale = (v: number): number => {
    if (v > 0) return Math.round(v * posMult);
    if (v < 0) {
      // Media Advisor shields negative backlash!
      if (mediaAdvisorLevel >= 3) return 0;
      if (mediaAdvisorLevel === 2) return Math.ceil(v * 0.4);
      if (mediaAdvisorLevel === 1) return Math.ceil(v * 0.7);
      return v;
    }
    return 0;
  };

  const moraleDelta = scale(chosen.moraleDelta);
  const hypeDelta = scale(chosen.hypeDelta);
  const reputationDelta = scale(chosen.reputationDelta);
  const coachTrustDelta = scale(chosen.coachTrustDelta);
  const confDelta = chosen.confDelta; // +1 permanent CNF if earned

  const parts: string[] = [];
  if (hypeDelta !== 0) parts.push(`${hypeDelta > 0 ? "+" : ""}${hypeDelta} Hype`);
  if (reputationDelta !== 0) parts.push(`${reputationDelta > 0 ? "+" : ""}${reputationDelta} Rep`);
  if (moraleDelta !== 0) parts.push(`${moraleDelta > 0 ? "+" : ""}${moraleDelta} Moral`);
  if (coachTrustDelta !== 0) parts.push(`${coachTrustDelta > 0 ? "+" : ""}${coachTrustDelta} Coach`);
  if (confDelta > 0) parts.push(`+${confDelta} Confianza (CNF)`);

  const summaryText = `Entrevista MVP completada: ${parts.join(" · ")}.`;

  const headlineByTone: Record<LegendMvpInterviewOption["tone"], string[]> = {
    HUMILDE: [
      `${playerUsername} brilla como MVP pero cede todo el foco a ${clubName}`,
      `Liderazgo silencioso: ${playerUsername} destaca el trabajo colectivo tras tumbar a ${prompt.opponentName}`
    ],
    CONFIADO: [
      `Declaración incendiaria de ${playerUsername} tras su MVP frente a ${prompt.opponentName}`,
      `${playerUsername} enciende el micrófono en ${prompt.stageLabel}: "Nadie puede pararnos"`
    ],
    TÁCTICO: [
      `Clase táctica de ${playerUsername} en zona mixta tras desarmar a ${prompt.opponentName}`,
      `${playerUsername} revela las claves del plan de ${clubName} con ${prompt.userAgent}`
    ],
    FANS: [
      `${playerUsername} se rinde a la afición tras ser MVP en ${prompt.stageLabel}`,
      `Ovación total: ${playerUsername} dedica su exhibición (${prompt.userRating.toFixed(2)} R2.0) a los fans`
    ],
    PR_ELITE: [
      `Discurso de superestrella: ${playerUsername} conquista a prensa y afición tras su MVP`,
      `${playerUsername} firma una entrevista de manual y dispara la imagen global de ${clubName}`
    ]
  };

  const newsHeadline = pick(headlineByTone[chosen.tone]);
  const newsBody = `Tras recibir el trofeo de MVP (${prompt.userRating.toFixed(2)} R2.0 · ${prompt.userAcs} ACS) en el ${prompt.scoreStr} frente a ${prompt.opponentName}, ${playerUsername} atendió a ${prompt.reporterName} (${prompt.outlet}) y dejó uno de los momentos más comentados de la jornada.`;
  const newsQuote = `"${chosen.quote}" — ${playerUsername} (${clubName})`;
  const newsCat = chosen.tone === "CONFIADO" ? "DRAMA" : "OFICIAL";

  return {
    chosen,
    moraleDelta,
    hypeDelta,
    reputationDelta,
    coachTrustDelta,
    confDelta,
    summaryText,
    newsHeadline,
    newsBody,
    newsQuote,
    newsCat
  };
}

/**
 * Generates the comprehensive End-of-Season VCT Gala Recap:
 * - Yearly Global & Regional Champions (faithful to user's trophies + real Partner clubs)
 * - Individual Awards (MVP of the Year, Rookie/Breakout, Best by Role, Coach of the Year)
 * - VCT All-Pro First Team (5 players)
 * Strictly READ-ONLY over dbTeams, dbCoaches, dbMeta.
 */
export function buildLegendSeasonRecap(
  C: LegendCareerState,
  dbTeams: Record<string, Player[]>,
  dbCoaches: Record<string, Coach>,
  dbMeta: Record<string, TeamMeta>,
  bestPhase: string
): LegendSeasonRecap {
  const p = C.player;
  const season = C.season;
  const maps = Math.max(1, p.seasonMaps);
  const userAvgRating = Number((p.seasonRatingSum / maps).toFixed(2));
  const userAvgAcs = Math.round(p.seasonAcsSum / maps);
  const userKd = Number((p.seasonKills / Math.max(1, p.seasonDeaths)).toFixed(2));
  const userOvr = calcLegendOvr(p);

  const seasonTrophies = C.trophies.filter((t) => t.season === season);
  const allPartnerNames = Object.keys(dbTeams).filter(
    (name) => Array.isArray(dbTeams[name]) && dbTeams[name].length > 0
  );

  // Rank partner clubs by roster+coach OVR with subtle yearly variance
  const clubRankings = allPartnerNames
    .map((name) => {
      const ovr = calcClubAvgOvr(dbTeams[name] || [], dbCoaches[name]);
      return {
        name,
        reg: (dbMeta[name]?.reg || "AMERICAS") as Region,
        score: ovr + (Math.random() * 5.2 - 1.8)
      };
    })
    .sort((a, b) => b.score - a.score);

  const pickBestClub = (region?: Region, exclude: string[] = []): string => {
    const filtered = clubRankings.filter(
      (c) => (!region || c.reg === region) && !exclude.includes(c.name)
    );
    const pool = filtered.length ? filtered.slice(0, Math.min(4, filtered.length)) : clubRankings.slice(0, 4);
    return (pool[Math.floor(Math.random() * pool.length)]?.name) || C.club.name;
  };

  // 1. Champions of the Year (with dynamic rotating venues!)
  const seasonVenues = getSeasonVenues(season);
  const champions: LegendSeasonChampionEntry[] = [];
  const usedGlobal: string[] = [];

  const champTrophy = seasonTrophies.find((t) => t.tier === "CHAMPIONS");
  const championsWinner = champTrophy ? champTrophy.club : pickBestClub(undefined, usedGlobal);
  usedGlobal.push(championsWinner);
  champions.push({
    id: `CH-WORLD-${season}`,
    title: `VALORANT Champions ${seasonVenues.champions.city} ${season}`,
    venueLabel: formatTournamentVenueBanner("CHAMPIONS", seasonVenues.champions),
    tier: "CHAMPIONS",
    winnerClub: championsWinner,
    runnerUpClub: champTrophy ? champTrophy.opponent : pickBestClub(undefined, usedGlobal),
    isUserClub: championsWinner === C.club.name
  });

  const m2Trophy = seasonTrophies.find(
    (t) => t.tier === "MASTERS" && (t.title.includes(seasonVenues.masters2.city) || t.title.includes("Masters 2"))
  );
  const m2Winner = m2Trophy ? m2Trophy.club : pickBestClub(undefined, usedGlobal);
  usedGlobal.push(m2Winner);
  champions.push({
    id: `CH-M2-${season}`,
    title: `VCT Masters ${seasonVenues.masters2.city} ${season}`,
    venueLabel: formatTournamentVenueBanner("MASTERS", seasonVenues.masters2),
    tier: "MASTERS",
    winnerClub: m2Winner,
    runnerUpClub: m2Trophy ? m2Trophy.opponent : pickBestClub(undefined, [m2Winner]),
    isUserClub: m2Winner === C.club.name
  });

  const m1Trophy = seasonTrophies.find(
    (t) =>
      t.tier === "MASTERS" &&
      t !== m2Trophy &&
      (t.title.includes(seasonVenues.masters1.city) || t.title.includes("Masters 1") || !m2Trophy)
  );
  const m1Winner = m1Trophy ? m1Trophy.club : pickBestClub(undefined, usedGlobal);
  champions.push({
    id: `CH-M1-${season}`,
    title: `VCT Masters ${seasonVenues.masters1.city} ${season}`,
    venueLabel: formatTournamentVenueBanner("MASTERS", seasonVenues.masters1),
    tier: "MASTERS",
    winnerClub: m1Winner,
    runnerUpClub: m1Trophy ? m1Trophy.opponent : pickBestClub(undefined, [m1Winner]),
    isUserClub: m1Winner === C.club.name
  });

  const regions: Array<{ reg: Region; label: string }> = [
    { reg: "AMERICAS", label: "VCT Americas" },
    { reg: "EMEA", label: "VCT EMEA" },
    { reg: "PACIFIC", label: "VCT Pacific" },
    { reg: "CHINA", label: "VCT China" }
  ];

  regions.forEach(({ reg, label }) => {
    const userRegTrophy =
      C.club.territory === reg
        ? seasonTrophies.find((t) => t.tier === "REGIONAL")
        : undefined;
    const winner = userRegTrophy ? userRegTrophy.club : pickBestClub(reg);
    champions.push({
      id: `CH-REG-${reg}-${season}`,
      title: `Campeón Regional · ${label}`,
      venueLabel: formatRegionalVenueTag(getRegionalVenue(reg)),
      tier: "REGIONAL",
      region: reg,
      winnerClub: winner,
      runnerUpClub: userRegTrophy ? userRegTrophy.opponent : undefined,
      isUserClub: winner === C.club.name
    });
  });

  // 2. Build candidate pool of real VCT players across all Partner rosters
  interface Candidate {
    name: string;
    club: string;
    role: RoleName;
    roleStr: string;
    ovr: number;
    simRating: number;
    simAcs: number;
    awardScore: number;
    isUser: boolean;
    isYoung: boolean;
  }

  const candidates: Candidate[] = [];
  allPartnerNames.forEach((clubName) => {
    const clubWinsBonus =
      clubName === championsWinner ? 11 : clubName === m1Winner || clubName === m2Winner ? 7 : 0;
    const roster = (dbTeams[clubName] || []).filter((pl) => !pl.sub).slice(0, 5);
    roster.forEach((pl, idx) => {
      if (pl.n.toLowerCase() === p.username.toLowerCase()) return;
      const ovr = calcLegendOvr(pl);
      const role = getPrimaryRoleFromStr(pl.r);
      const simRating = Number(
        clamp(0.94 + (ovr - 78) * 0.024 + (Math.random() * 0.16 - 0.06), 0.92, 1.44).toFixed(2)
      );
      const simAcs = Math.round(
        clamp(185 + (pl.aim - 78) * 3.1 + (role === "Duelista" ? 26 : 0) + (Math.random() * 24 - 10), 175, 286)
      );
      const awardScore =
        simRating * 58 + (simAcs - 180) * 0.16 + ovr * 0.35 + clubWinsBonus + Math.random() * 4;
      candidates.push({
        name: pl.n,
        club: clubName,
        role,
        roleStr: pl.r,
        ovr,
        simRating,
        simAcs,
        awardScore,
        isUser: false,
        isYoung: idx >= 3 || (pl.pot >= 90 && ovr <= 87)
      });
    });
  });

  // User candidate score (reward real deep runs, MVPs, and strong Rating 2.0!)
  const userTrophyBonus =
    seasonTrophies.some((t) => t.tier === "CHAMPIONS")
      ? 16
      : seasonTrophies.some((t) => t.tier === "MASTERS")
        ? 11
        : seasonTrophies.some((t) => t.tier === "REGIONAL")
          ? 6
          : 0;
  const userTierFactor =
    C.club.tier === "PARTNER"
      ? 1.0
      : C.phaseLog.MASTERS_1.status !== "SKIPPED" || C.phaseLog.MASTERS_2.status !== "SKIPPED" || C.phaseLog.CHAMPIONS.status !== "SKIPPED"
        ? 0.98
        : 0.92;
  const userMapsCred = p.seasonMaps >= 8 ? 1.0 : p.seasonMaps >= 4 ? 0.94 : 0.84;

  const userCandidate: Candidate = {
    name: p.username,
    club: C.club.name,
    role: p.role,
    roleStr: p.secondaryRole ? `${p.role}/${p.secondaryRole}` : p.role,
    ovr: userOvr,
    simRating: userAvgRating,
    simAcs: userAvgAcs,
    awardScore:
      (userAvgRating * 60 +
        (userAvgAcs - 180) * 0.18 +
        userOvr * 0.35 +
        p.seasonMvps * 2.4 +
        userTrophyBonus) *
      userTierFactor *
      userMapsCred,
    isUser: true,
    isYoung: p.age <= 20 || C.seasonHistory.length <= 1
  };
  candidates.push(userCandidate);

  const sortedAll = [...candidates].sort((a, b) => b.awardScore - a.awardScore);
  const mvpYear = sortedAll[0];

  const rookiePool = candidates
    .filter((c) => c.isYoung && (c.name !== mvpYear.name || c.isUser))
    .sort((a, b) => b.awardScore - a.awardScore);
  const rookieYear = rookiePool[0] || sortedAll[1] || mvpYear;

  const bestByRole = (targetRole: RoleName): Candidate => {
    const roleMatches = candidates
      .filter((c) => c.role === targetRole || (c.isUser && p.secondaryRole === targetRole))
      .sort((a, b) => b.awardScore - a.awardScore);
    return roleMatches[0] || sortedAll[0];
  };

  const bestDuelist = bestByRole("Duelista");
  const bestInitiator = bestByRole("Iniciador");
  const bestController = bestByRole("Controlador");
  const bestSentinel = bestByRole("Centinela");

  // Coach of the Year
  const coachWinnerClub = championsWinner;
  const coachIsUserClub = coachWinnerClub === C.club.name;
  const winningCoach = coachIsUserClub
    ? C.club.coach
    : dbCoaches[coachWinnerClub] || { n: "Head Coach", macro: 89, micro: 88, adapt: 88, dev: 86, disc: 87 };

  const awards: LegendSeasonAwardEntry[] = [
    {
      id: "player_of_year",
      title: `MVP del Año VCT ${season}`,
      subtitle: "Mejor jugador absoluto de la temporada global",
      winnerName: mvpYear.name,
      clubName: mvpYear.club,
      roleStr: mvpYear.roleStr,
      statLine: `${mvpYear.simRating.toFixed(2)} R2.0 · ${mvpYear.simAcs} ACS`,
      isUser: mvpYear.isUser
    },
    {
      id: "rookie_of_year",
      title: "Revelación / Novato del Año",
      subtitle: "Mayor irrupción joven o ascenso meteórico",
      winnerName: rookieYear.name,
      clubName: rookieYear.club,
      roleStr: rookieYear.roleStr,
      statLine: `${rookieYear.simRating.toFixed(2)} R2.0 · OVR ${rookieYear.ovr}`,
      isUser: rookieYear.isUser
    },
    {
      id: "best_duelist",
      title: "Duelista del Año",
      subtitle: "Máximo impacto en aperturas y creación de espacio",
      winnerName: bestDuelist.name,
      clubName: bestDuelist.club,
      roleStr: bestDuelist.roleStr,
      statLine: `${bestDuelist.simRating.toFixed(2)} R2.0 · ${bestDuelist.simAcs} ACS`,
      isUser: bestDuelist.isUser
    },
    {
      id: "best_initiator",
      title: "Iniciador del Año",
      subtitle: "Mejor soporte de información, flashes y coordinación",
      winnerName: bestInitiator.name,
      clubName: bestInitiator.club,
      roleStr: bestInitiator.roleStr,
      statLine: `${bestInitiator.simRating.toFixed(2)} R2.0 · ${bestInitiator.simAcs} ACS`,
      isUser: bestInitiator.isUser
    },
    {
      id: "best_controller",
      title: "Controlador del Año",
      subtitle: "Dominio de humos, tiempos y lectura macro",
      winnerName: bestController.name,
      clubName: bestController.club,
      roleStr: bestController.roleStr,
      statLine: `${bestController.simRating.toFixed(2)} R2.0 · ${bestController.simAcs} ACS`,
      isUser: bestController.isUser
    },
    {
      id: "best_sentinel",
      title: "Centinela del Año",
      subtitle: "Ancla inquebrantable de sites y especialista en clutch",
      winnerName: bestSentinel.name,
      clubName: bestSentinel.club,
      roleStr: bestSentinel.roleStr,
      statLine: `${bestSentinel.simRating.toFixed(2)} R2.0 · ${bestSentinel.simAcs} ACS`,
      isUser: bestSentinel.isUser
    },
    {
      id: "coach_of_year",
      title: "Entrenador del Año",
      subtitle: "Mejor dirección táctica, vetos y gestión de campeonato",
      winnerName: `DT ${winningCoach.n}`,
      clubName: coachWinnerClub,
      roleStr: "Head Coach",
      statLine: `MAC ${winningCoach.macro} · ADP ${winningCoach.adapt}`,
      isUser: false
    }
  ];

  // 3. VCT All-Pro First Team (5 unique players)
  const usedNames = new Set<string>();
  const pickUniqueForRole = (role: RoleName, preferred: Candidate): LegendAllProMember => {
    let chosen = preferred;
    if (usedNames.has(chosen.name)) {
      const alt = candidates
        .filter((c) => c.role === role && !usedNames.has(c.name))
        .sort((a, b) => b.awardScore - a.awardScore)[0];
      if (alt) chosen = alt;
    }
    usedNames.add(chosen.name);
    return {
      role,
      playerName: chosen.name,
      clubName: chosen.club,
      rating: chosen.simRating.toFixed(2),
      isUser: chosen.isUser
    };
  };

  const bestFlex =
    candidates
      .filter((c) => !usedNames.has(c.name) && (c.role === "Flex" || c.role === "Iniciador" || c.role === "Duelista"))
      .sort((a, b) => b.awardScore - a.awardScore)[0] || sortedAll[4];

  const allPro: LegendAllProMember[] = [
    pickUniqueForRole("Duelista", bestDuelist),
    pickUniqueForRole("Iniciador", bestInitiator),
    pickUniqueForRole("Controlador", bestController),
    pickUniqueForRole("Centinela", bestSentinel),
    pickUniqueForRole("Flex", bestFlex)
  ];

  const userWonAwards = awards.filter((a) => a.isUser).map((a) => a.title);
  if (allPro.some((m) => m.isUser) && !userWonAwards.includes("Quinteto Ideal VCT All-Pro")) {
    userWonAwards.push("Quinteto Ideal VCT All-Pro");
  }

  return {
    season,
    champions,
    awards,
    allPro,
    userWonAwards,
    userSummary: {
      clubName: C.club.name,
      ovrEnd: userOvr,
      avgRating: userAvgRating,
      avgAcs: userAvgAcs,
      kd: userKd,
      mvps: p.seasonMvps,
      maps: p.seasonMaps,
      bestPhase,
      trophiesThisSeason: seasonTrophies.length
    }
  };
}

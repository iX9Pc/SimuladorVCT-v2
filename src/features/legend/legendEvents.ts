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
  age: number;
  seasonCount: number;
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
      },
      {
        id: "toxic_final_ego",
        tone: "POLEMICO",
        isRiskyTrap: true,
        fineAmount: 10000,
        label: "Humillar a tu rival en vivo y decir que la final fue un entrenamiento",
        quote: `Sinceramente pensé que ${c.oppName} daría pelea. Ganarles ${c.scoreStr} fue más fácil que un scrim de calentamiento; el trofeo era nuestro antes de sentarnos.`,
        advisorHint: "PELIGRO PR: Sobrepasa la línea antideportiva. Riesgo de multa Riot y caída fuerte de imagen.",
        moraleDelta: -4,
        hypeDelta: 8,
        reputationDelta: -12,
        coachTrustDelta: -10,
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
      },
      {
        id: "toxic_partner_insult",
        tone: "POLEMICO",
        isRiskyTrap: true,
        fineAmount: 8000,
        label: "Acusar a los Partners de cobrar salario sin merecer su plaza",
        quote: `La mitad de los Partners como ${c.oppName} solo están aquí por enchufe y marketing. Juegan sin hambre y dan vergüenza frente a un equipo real.`,
        advisorHint: "PELIGRO PR: Insultar el sistema de franquicias enfada a Riot y espanta ofertas Partner.",
        moraleDelta: -3,
        hypeDelta: 9,
        reputationDelta: -13,
        coachTrustDelta: -9,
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
        id: "blame_teammates_carry",
        tone: "POLEMICO",
        isRiskyTrap: true,
        fineAmount: 5000,
        label: "Decir que te tocó carrear solo porque tus compañeros se congelaron",
        quote: `La verdad es que a varios en el equipo les tembló la mano hoy. Si no hacía ${c.kills} bajas yo solo, estábamos eliminados en el primer mapa.`,
        advisorHint: "PELIGRO PR: Señalar públicamente a tus compañeros destruye el vestuario y la confianza del coach.",
        moraleDelta: -9,
        hypeDelta: 3,
        reputationDelta: -10,
        coachTrustDelta: -15,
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
      },
      {
        id: "disrespect_region",
        tone: "POLEMICO",
        isRiskyTrap: true,
        fineAmount: 12000,
        label: "Llamar 'región de relleno' a la liga de tu rival frente al público",
        quote: `No sé por qué le dan tantos cupos a la región de ${c.oppName}. Juegan como si fuera un lobby de Ascendente; vinimos de paseo.`,
        advisorHint: "PELIGRO PR: Ofensa regional en vivo; multa garantizada de Riot y abucheo global.",
        moraleDelta: -6,
        hypeDelta: 6,
        reputationDelta: -14,
        coachTrustDelta: -11,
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
        label: "Decir que hoy estabas en estado de gracia en cada duelo",
        quote: `Desde el calentamiento sabía que hoy caían todos los disparos. Cuando entro en ese estado, solo pido que me pongan duelos delante.`,
        advisorHint: "Aumenta muchísimo el Hype y suma +1 Confianza (CNF).",
        moraleDelta: 8,
        hypeDelta: 13,
        reputationDelta: 4,
        coachTrustDelta: -1,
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
        id: "arrogant_no_practice",
        tone: "POLEMICO",
        isRiskyTrap: true,
        fineAmount: 6000,
        label: "Presumir que ni siquiera calentaste ni viste VODs del rival",
        quote: `Ni vi una sola demo de ${c.oppName} y dormí cuatro horas. Cuando tienes talento natural como el mío, estudiar al rival es una pérdida de tiempo.`,
        advisorHint: "PELIGRO PR: Poco profesional. Enfada gravemente a tu cuerpo técnico y sponsors.",
        moraleDelta: -4,
        hypeDelta: 5,
        reputationDelta: -11,
        coachTrustDelta: -13,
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
      },
      {
        id: "throw_coach_under_bus",
        tone: "POLEMICO",
        isRiskyTrap: true,
        fineAmount: 7500,
        label: "Culpar al veto del coach y quejarte de la organización del torneo",
        quote: `Yo hice ${c.rating.toFixed(2)} de Rating, no puedo hacer más si el veto fue horrible y las computadoras del escenario van fatal. Así es imposible.`,
        advisorHint: "PELIGRO PR: Criticar el hardware de Riot y a tu entrenador provoca sanción y ruptura interna.",
        moraleDelta: -8,
        hypeDelta: 2,
        reputationDelta: -12,
        coachTrustDelta: -16,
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
        id: "mock_choke",
        tone: "POLEMICO",
        isRiskyTrap: true,
        fineAmount: 6000,
        label: "Burlarte de que el rival se congeló en los momentos decisivos",
        quote: `Todos sabemos que ${c.oppName} siempre se achica cuando pasan de la ronda 10. Solo esperamos a que regalaran la serie por nervios.`,
        advisorHint: "PELIGRO PR: Burla directa al rival que te resta Reputación y provoca represalia mediática.",
        moraleDelta: -3,
        hypeDelta: 7,
        reputationDelta: -10,
        coachTrustDelta: -8,
        confDelta: 0
      }
    ]
  },
  {
    id: "map_veto_mindgames",
    match: (c) => c.won,
    contextBadge: () => "GUERRA DE VETOS · ANÁLISIS",
    question: (c) =>
      `Sorprendieron a toda la mesa de analistas dejando pasar el mapa favorito de ${c.oppName} y aun así cerraron ${c.scoreStr}. ¿Fue una trampa planeada con el cuerpo técnico?`,
    options: (c) => [
      {
        id: "veto_chess",
        tone: "TÁCTICO",
        label: "Confirmar que prepararon un anti-strat específico toda la semana",
        quote: `Queríamos jugarles en su terreno. Analizamos su defensa en mid y diseñamos dos ejecuciones con ${c.agent} que desarmaron por completo su protocolo.`,
        advisorHint: "Brilla ante analistas y scouts: máximo impulso de Reputación y Coach Trust.",
        moraleDelta: 5,
        hypeDelta: 7,
        reputationDelta: 11,
        coachTrustDelta: 9,
        confDelta: 0
      },
      {
        id: "veto_trust_coach",
        tone: "HUMILDE",
        label: "Reconocer la valentía del entrenador en la pizarra",
        quote: `Todo el mérito es del staff técnico de ${c.clubName}. Nos convencieron de que podíamos ganarles ahí y ejecutamos su plan al pie de la letra.`,
        advisorHint: "Asegura máxima química con tu cuerpo técnico.",
        moraleDelta: 6,
        hypeDelta: 4,
        reputationDelta: 8,
        coachTrustDelta: 10,
        confDelta: 0
      },
      {
        id: "veto_fans_entertainment",
        tone: "FANS",
        label: "Sonreír y decir que querían regalar una serie memorable",
        quote: `¡A los fans les encantan los duelos sin miedo! Entramos a su mejor mapa para dar espectáculo y funcionó de maravilla.`,
        advisorHint: "Gran impulso de Hype y simpatía comercial.",
        moraleDelta: 8,
        hypeDelta: 11,
        reputationDelta: 6,
        coachTrustDelta: 3,
        confDelta: 0
      },
      {
        id: "leak_scrim_secrets",
        tone: "POLEMICO",
        isRiskyTrap: true,
        fineAmount: 5000,
        label: "Revelar por accidente en vivo la táctica secreta que guardaban para Playoffs",
        quote: `En realidad llevamos tres semanas ocultando un fake en B con doble utilidad en scrims y casi nos olvidamos de usarlo... ups, supongo que ya lo saben todos.`,
        advisorHint: "PELIGRO PR: Filtrar preparaciones privadas del equipo en cámara molesta seriamente al coach.",
        moraleDelta: -5,
        hypeDelta: 4,
        reputationDelta: -7,
        coachTrustDelta: -14,
        confDelta: 0
      }
    ]
  },
  {
    id: "agent_pocket_pick",
    match: (c) => c.won,
    contextBadge: () => "MAESTRÍA DE AGENTE · META",
    question: (c) =>
      `Tu actuación con ${c.agent} (${c.kills}/${c.deaths}/${c.assists} · ${c.acs} ACS) dejó sin respuestas a ${c.oppName}. ¿Cómo encaja ${c.agent} en tu estilo de juego actual?`,
    options: (c) => [
      {
        id: "agent_lab",
        tone: "TÁCTICO",
        label: "Explicar las líneas de utilidad y timings que perfeccionaste",
        quote: `Pasé horas en servidores privados puliendo timings con ${c.agent}. No se trata solo de disparar, sino de obligar al rival a girar la mira en el segundo exacto.`,
        advisorHint: "Perfil de maestro táctico (+Reputación y +Coach).",
        moraleDelta: 5,
        hypeDelta: 6,
        reputationDelta: 10,
        coachTrustDelta: 8,
        confDelta: 0
      },
      {
        id: "agent_signature",
        tone: "CONFIADO",
        label: "Reclamar que hoy por hoy eres el mejor del mundo con este agente",
        quote: `Que sigan dejándome libre a ${c.agent}. Con este nivel de comodidad siento que marco el estándar del meta ahora mismo.`,
        advisorHint: "Eleva tu aura personal (+Hype y +1 CNF).",
        moraleDelta: 7,
        hypeDelta: 12,
        reputationDelta: 5,
        coachTrustDelta: 0,
        confDelta: 1
      },
      {
        id: "agent_fans_guide",
        tone: "FANS",
        label: "Prometer consejos para los fans que mainean ese agente en Ranked",
        quote: `A todos los que juegan ${c.agent} en sus partidas: no tengan miedo de tomar espacio. ¡Pronto subiré algunos consejos para la comunidad!`,
        advisorHint: "Fideliza audiencia y dispara tu popularidad.",
        moraleDelta: 8,
        hypeDelta: 11,
        reputationDelta: 7,
        coachTrustDelta: 3,
        confDelta: 0
      },
      {
        id: "agent_rant_devs",
        tone: "POLEMICO",
        isRiskyTrap: true,
        fineAmount: 8500,
        label: "Quejarte en vivo de que el meta está roto y el parche es pésimo",
        quote: `Honestamente solo juego ${c.agent} porque el equipo de balance no tiene ni idea de cómo arreglar este parche. Está rotísimo y aburre.`,
        advisorHint: "PELIGRO PR: Criticar duramente a Riot en su propia transmisión oficial acarrea multa segura.",
        moraleDelta: -4,
        hypeDelta: 6,
        reputationDelta: -11,
        coachTrustDelta: -9,
        confDelta: 0
      }
    ]
  },
  {
    id: "locker_room_chemistry",
    match: (c) => c.won,
    contextBadge: () => "VESTUARIO & QUÍMICA · MVP",
    question: (c) =>
      `Se les vio riendo y chocando los cinco incluso tras perder rondas clave contra ${c.oppName}. ¿Cuál es el secreto del ambiente interno en ${c.clubName}?`,
    options: (c) => [
      {
        id: "chem_brotherhood",
        tone: "HUMILDE",
        label: "Hablar de la confianza ciega entre los cinco titulares y el staff",
        quote: `Cuando fallas un tiro y escuchas a tu equipo decirte 'no pasa nada, la siguiente es tuya', juegas sin miedo. En ${c.clubName} somos una familia.`,
        advisorHint: "Refuerza la cohesión interna (+Moral, +Coach y +Reputación).",
        moraleDelta: 9,
        hypeDelta: 5,
        reputationDelta: 9,
        coachTrustDelta: 9,
        confDelta: 0
      },
      {
        id: "chem_fans_vibe",
        tone: "FANS",
        label: "Compartir una anécdota divertida del backstage con el público",
        quote: `Antes de salir al escenario apostamos quién se llevaba el primer clutch y casi nos caemos de la silla riendo. Ese buen rollo se nota en el servidor.`,
        advisorHint: "Carisma puro: sube Moral y Hype con los seguidores.",
        moraleDelta: 9,
        hypeDelta: 11,
        reputationDelta: 6,
        coachTrustDelta: 4,
        confDelta: 0
      },
      {
        id: "chem_tactical_comms",
        tone: "TÁCTICO",
        label: "Explicar que trabajan la comunicación estructurada bajo estrés",
        quote: `Entrenamos los protocolos de voz tanto como la puntería. Mantener comms limpios cuando vas abajo evita decisiones impulsivas.`,
        advisorHint: "Imagen de líder profesional y disciplinado.",
        moraleDelta: 5,
        hypeDelta: 5,
        reputationDelta: 9,
        coachTrustDelta: 8,
        confDelta: 0
      },
      {
        id: "chem_dismissive",
        tone: "POLEMICO",
        isRiskyTrap: true,
        fineAmount: 5000,
        label: "Responder seco que no necesitas amigos, solo gente que haga su trabajo",
        quote: `No estamos aquí para ser mejores amigos ni para reírnos. Mientras me den buena utilidad y no molesten mis duelos, por mí perfecto.`,
        advisorHint: "PELIGRO PR: Actitud fría/tóxica que hunde la moral del vestuario y la confianza del coach.",
        moraleDelta: -10,
        hypeDelta: 2,
        reputationDelta: -10,
        coachTrustDelta: -13,
        confDelta: 0
      }
    ]
  },
  {
    id: "young_prodigy_rise",
    match: (c) => c.won && (c.age <= 20 || c.seasonCount <= 1),
    contextBadge: () => "PRODIGIO EN ASCENSO · MVP",
    question: (c) =>
      `Con apenas ${c.age} años acabas de firmar ${c.rating.toFixed(2)} R2.0 en ${c.stageLabel} ante ${c.oppName}. ¿Sientes vértigo al verte ya en boca de toda la escena VCT?`,
    options: (c) => [
      {
        id: "prodigy_humble",
        tone: "HUMILDE",
        label: "Agradecer a los veteranos que te guían y mantener los pies en la tierra",
        quote: `Tengo muchísimo que aprender todavía. Escucho cada consejo de mis compañeros y del coach porque sé que llegar es difícil, pero mantenerse lo es más.`,
        advisorHint: "Madurez impropia de tu edad (+Reputación y +Coach).",
        moraleDelta: 6,
        hypeDelta: 6,
        reputationDelta: 11,
        coachTrustDelta: 9,
        confDelta: 0
      },
      {
        id: "prodigy_fearless",
        tone: "CONFIADO",
        label: "Decir que la nueva generación no respeta reputaciones pasadas",
        quote: `No miro los nombres en el scoreboard, solo cabezas. La nueva generación llegó sin miedo y hoy lo demostramos en el servidor.`,
        advisorHint: "Narrativa explosiva de joven estrella (+Hype y +1 CNF).",
        moraleDelta: 8,
        hypeDelta: 13,
        reputationDelta: 5,
        coachTrustDelta: -1,
        confDelta: 1
      },
      {
        id: "prodigy_fans",
        tone: "FANS",
        label: "Mandar un abrazo a tu familia y a quienes te vieron empezar",
        quote: `Hace no tanto estaba viendo estos torneos desde mi habitación. Mandar un saludo enorme a mi familia y a toda la gente que me apoya desde el día uno.`,
        advisorHint: "Historia conmovedora que dispara simpatía y moral.",
        moraleDelta: 10,
        hypeDelta: 11,
        reputationDelta: 8,
        coachTrustDelta: 4,
        confDelta: 0
      },
      {
        id: "prodigy_cocky_trap",
        tone: "POLEMICO",
        isRiskyTrap: true,
        fineAmount: 6500,
        label: "Decir que las leyendas veteranas ya deberían retirarse porque son lentas",
        quote: `Con todo respeto, los veteranos de ${c.oppName} ya tienen reflejos de museo. Deberían hacerse a un lado y dejarnos el VCT a los jóvenes.`,
        advisorHint: "PELIGRO PR: Falta de respeto a referentes de la liga; reacción negativa de fans y Riot.",
        moraleDelta: -4,
        hypeDelta: 7,
        reputationDelta: -12,
        coachTrustDelta: -10,
        confDelta: 0
      }
    ]
  },
  {
    id: "veteran_legacy_question",
    match: (c) => c.won && (c.age >= 22 || c.seasonCount >= 2),
    contextBadge: () => "LEGADO & EXPERIENCIA · MVP",
    question: (c) =>
      `Llevas varias temporadas en la élite y sigues dominando como MVP (${c.rating.toFixed(2)} R2.0 ante ${c.oppName}). ¿Qué te mantiene con esta hambre competitiva año tras año?`,
    options: (c) => [
      {
        id: "vet_craft",
        tone: "TÁCTICO",
        label: "Explicar que reinventas tu juego con cada cambio de meta",
        quote: `El juego evoluciona cada seis meses. Estudiar nuevas utilidades y adaptar mi lectura con ${c.agent} es lo que me mantiene obsesionado por mejorar.`,
        advisorHint: "Respeto absoluto de entrenadores y analistas internacionales.",
        moraleDelta: 5,
        hypeDelta: 6,
        reputationDelta: 11,
        coachTrustDelta: 9,
        confDelta: 0
      },
      {
        id: "vet_fans",
        tone: "FANS",
        label: "Decir que el cariño del público y las noches en LAN te dan vida",
        quote: `Cuando sales a una arena llena y sientes el rugido de la gente tras un clutch, recuerdas exactamente por qué amas este esport.`,
        advisorHint: "Enorme conexión emocional (+Moral y +Hype).",
        moraleDelta: 9,
        hypeDelta: 11,
        reputationDelta: 8,
        coachTrustDelta: 4,
        confDelta: 0
      },
      {
        id: "vet_humble",
        tone: "HUMILDE",
        label: "Destacar el privilegio de competir y ayudar a crecer a tu club",
        quote: `No doy por sentado ni un solo día en el Tier 1. Mi meta es dejar a ${c.clubName} en lo más alto y ayudar a que mis compañeros brillen.`,
        advisorHint: "Liderazgo ejemplar (+Coach y +Reputación).",
        moraleDelta: 6,
        hypeDelta: 5,
        reputationDelta: 10,
        coachTrustDelta: 9,
        confDelta: 0
      },
      {
        id: "vet_burnout_money",
        tone: "POLEMICO",
        isRiskyTrap: true,
        fineAmount: 7000,
        label: "Bromear con que solo sigues jugando por los cheques y el dinero fácil",
        quote: `¿Hambre competitiva? Bueno, mientras los clubes sigan pagando estos contratos y rivales como ${c.oppName} regalen premios, yo sigo cobrando.`,
        advisorHint: "PELIGRO PR: Comentario cínico que enfurece a patrocinadores, directiva y aficionados.",
        moraleDelta: -6,
        hypeDelta: 3,
        reputationDelta: -13,
        coachTrustDelta: -11,
        confDelta: 0
      }
    ]
  },
  {
    id: "clutch_pressure_desk",
    match: (c) => c.won && c.kills >= 30,
    contextBadge: () => "FACTOR CLUTCH · ZONA MIXTA",
    question: (c) =>
      `Con ${c.kills} bajas en la serie y varias rondas críticas cerradas con temple de acero ante ${c.oppName}, el público coreó tu nombre. ¿Cómo desconectas el ruido externo en un 1v2?`,
    options: (c) => [
      {
        id: "clutch_breathe",
        tone: "TÁCTICO",
        label: "Describir tu proceso mental: información, reloj y aislamiento de 1v1",
        quote: `En un 1vX solo miro el reloj y cuento la utilidad que le queda al rival. Si conviertes un 1v2 en dos duelos limpios de 1v1, las probabilidades cambian.`,
        advisorHint: "Mente fría de élite (+Reputación y +Coach).",
        moraleDelta: 6,
        hypeDelta: 6,
        reputationDelta: 10,
        coachTrustDelta: 8,
        confDelta: 0
      },
      {
        id: "clutch_team_info",
        tone: "HUMILDE",
        label: "Dar crédito a los callouts limpios y el silencio de tus compañeros",
        quote: `Mis compañeros me dieron la posición exacta y guardaron silencio absoluto. Ganar esos clutches es 50% disparo y 50% disciplina de comms.`,
        advisorHint: "Potencia vestuario y confianza del staff.",
        moraleDelta: 7,
        hypeDelta: 5,
        reputationDelta: 8,
        coachTrustDelta: 9,
        confDelta: 0
      },
      {
        id: "clutch_fans_roar",
        tone: "FANS",
        label: "Confesar que el rugido de la grada al ganar el clutch te pone la piel de gallina",
        quote: `Durante la ronda solo escucho los pasos, pero cuando cae el último y retumba la arena... no hay sensación igual en el mundo.`,
        advisorHint: "Dispara Hype y Moral con gran carisma.",
        moraleDelta: 9,
        hypeDelta: 11,
        reputationDelta: 7,
        coachTrustDelta: 3,
        confDelta: 0
      },
      {
        id: "clutch_bait_joke",
        tone: "POLEMICO",
        isRiskyTrap: true,
        fineAmount: 5500,
        label: "Insistir en que el rival jugó fatal sus post-plants y te regaló los clutches",
        quote: `No fue mérito mío, simplemente ${c.oppName} jugó esos post-plants como si nunca hubieran practicado. Me salieron en fila india uno por uno.`,
        advisorHint: "PELIGRO PR: Despreciar así al rival se vuelve viral por las razones equivocadas (-Rep y -Coach).",
        moraleDelta: -3,
        hypeDelta: 5,
        reputationDelta: -10,
        coachTrustDelta: -8,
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
      },
      {
        id: "dismiss_interview",
        tone: "POLEMICO",
        isRiskyTrap: true,
        fineAmount: 5000,
        label: "Cortar la entrevista molesto diciendo que las preguntas siempre son iguales",
        quote: `Siempre hacen las mismas preguntas aburridas. Ganamos, fui MVP y ya está; si no hay nada serio que preguntar prefiero irme al hotel.`,
        advisorHint: "PELIGRO PR: Desplante a la prensa oficial VCT. Multa administrativa y golpe duro a tu imagen.",
        moraleDelta: -5,
        hypeDelta: -3,
        reputationDelta: -12,
        coachTrustDelta: -9,
        confDelta: 0
      }
    ]
  }
];

const PR_ELITE_SPEECHES = [
  (club: string, agent: string, season: number) =>
    `Hoy ${club} demostró carácter, preparación y respeto por la competencia. Gracias al staff por el plan con ${agent} y a cada fan que nos empuja: vamos por todo en VCT ${season}.`,
  (club: string, agent: string, season: number) =>
    `Cada ronda que cerramos hoy con ${agent} es reflejo de semanas de disciplina en ${club}. Respetamos al rival, agradecemos a la grada y seguimos con hambre intacta en VCT ${season}.`,
  (club: string, agent: string, season: number) =>
    `Este MVP pertenece a los cinco que salimos al escenario y al staff de ${club}. Pulimos detalles clave con ${agent} y hoy dimos un paso firme en nuestra ruta VCT ${season}.`,
  (club: string, agent: string, season: number) =>
    `Me siento privilegiado de representar a ${club} frente a una afición increíble. El trabajo táctico con ${agent} dio frutos y seguiremos exigiendo nuestra mejor versión en VCT ${season}.`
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
    age: p.age,
    seasonCount: C.seasonHistory.length,
    isFinal: fixture.isFinal,
    isGlobal,
    isUpset,
    isPlayIn,
    isClose,
    won: opts.won
  };

  const matching = INTERVIEW_TEMPLATES.filter((t) => t.match(ctx));
  // High priority for signature moments (final / defeat / upset), otherwise pick widely for strong variety!
  const isSignatureMoment = ctx.isFinal || !ctx.won || ctx.isUpset || ctx.isPlayIn;
  const template =
    isSignatureMoment && matching.length > 1 && Math.random() < 0.62
      ? matching[0]
      : pick(matching);
  const reporter = pick(STAGE_REPORTERS);

  const options = template.options(ctx).map((o) => ({ ...o }));

  // Smart, non-repetitive Media Advisor scoring (NEVER defaults endlessly to CONFIADO, NEVER recommends risky traps!)
  if (mediaLvl >= 1) {
    // Flag risky PR traps clearly when Media Advisor is hired
    options.forEach((o) => {
      if (o.isRiskyTrap || o.tone === "POLEMICO") {
        o.riskWarning =
          o.fineAmount && o.fineAmount > 0
            ? `ALERTA PR: Riesgo de multa Riot (-$${o.fineAmount.toLocaleString("en-US")}) y caída severa de Reputación/Coach.`
            : "ALERTA PR: Respuesta polémica con alto riesgo de sanción mediática.";
      }
    });

    const safeIndices = options
      .map((o, idx) => ({ o, idx }))
      .filter(({ o }) => !o.isRiskyTrap && o.tone !== "POLEMICO");

    if (safeIndices.length > 0) {
      // Compute dynamic deficit weights so recommendation genuinely responds to player's lowest pillar + context + rotation
      const coachNeed = Math.max(0.4, (100 - p.coachTrust) / 35);
      const repNeed = Math.max(0.4, (100 - p.reputation) / 35);
      const hypeNeed = Math.max(0.4, (100 - p.hype) / 35);
      const moraleNeed = Math.max(0.4, (100 - p.morale) / 35);

      const rotationSeed = (C.mvpInterviewsCompleted || 0) + C.stepInSeason + C.season;
      const preferredCycle: Array<LegendMvpInterviewOption["tone"]> = [
        "TÁCTICO",
        "HUMILDE",
        "FANS",
        "CONFIADO"
      ];
      const cycleTone = preferredCycle[rotationSeed % preferredCycle.length];

      let bestIdx = safeIndices[0].idx;
      let bestScore = -Infinity;

      safeIndices.forEach(({ o, idx }) => {
        let score =
          o.coachTrustDelta * coachNeed +
          o.reputationDelta * repNeed +
          o.hypeDelta * hypeNeed +
          o.moraleDelta * moraleNeed +
          o.confDelta * 4;

        // Contextual editorial awareness
        if (!ctx.won && (o.tone === "HUMILDE" || o.tone === "TÁCTICO")) score += 8;
        if (ctx.isFinal && (o.tone === "FANS" || o.tone === "HUMILDE")) score += 6;
        if (ctx.isUpset && o.tone === "TÁCTICO") score += 6;
        if (o.tone === cycleTone) score += 7; // ensures lively variety even when all stats are 90+!

        if (score > bestScore) {
          bestScore = score;
          bestIdx = idx;
        }
      });

      options[bestIdx].isRecommended = true;
    }
  }

  // Unlock exclusive 5th PR Masterclass option when mediaAdvisor >= 2!
  if (mediaLvl >= 2) {
    const eliteBonus = mediaLvl >= 3 ? 3 : 0;
    const speechBuilder =
      PR_ELITE_SPEECHES[((C.mvpInterviewsCompleted || 0) + C.stepInSeason) % PR_ELITE_SPEECHES.length];
    options.push({
      id: "pr_masterclass",
      tone: "PR_ELITE",
      label:
        mediaLvl >= 3
          ? "Discurso Maestro de Director de Comunicaciones (PR Nv.3)"
          : "Respuesta Blindada por Asesor de Media (PR Nv.2)",
      quote: speechBuilder(C.club.name, opts.userAgent, C.season),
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
        ? `Tu Media Trainer (Nv.1) evaluó tu contexto actual, marcó la respuesta más equilibrada y te alerta de frases con riesgo de multa PR (+35% impacto positivo).`
        : mediaLvl === 2
          ? `Tu Asesor PR (Nv.2) detectó trampas mediáticas, preparó una respuesta blindada en camerinos y potencia +55% tus ganancias en entrevistas.`
          : `Tu Director de Comunicaciones (Nv.3) domina la narrativa global: alerta de sanciones PR activa, discurso maestro desbloqueado y +75% impacto positivo.`;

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
  fineAmount: number;
  isBacklash: boolean;
  summaryText: string;
  newsHeadline: string;
  newsBody: string;
  newsQuote: string;
  newsCat: "OFICIAL" | "DRAMA";
} {
  const chosen = prompt.options.find((o) => o.id === optionId) || prompt.options[0];
  const isBacklash = Boolean(chosen.isRiskyTrap || chosen.tone === "POLEMICO");
  const posMult =
    mediaAdvisorLevel >= 3 ? 1.75 : mediaAdvisorLevel === 2 ? 1.55 : mediaAdvisorLevel === 1 ? 1.35 : 1.0;

  const scale = (v: number): number => {
    if (v > 0) return isBacklash ? v : Math.round(v * posMult);
    if (v < 0) {
      // Ignoring a risky PR trap still causes real consequences even with a Media Advisor (advisor only softens ~25-40%)
      if (isBacklash) {
        const shield = mediaAdvisorLevel >= 3 ? 0.6 : mediaAdvisorLevel === 2 ? 0.72 : mediaAdvisorLevel === 1 ? 0.85 : 1.0;
        return Math.min(-2, Math.round(v * shield));
      }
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
  const confDelta = chosen.confDelta;
  const rawFine = isBacklash ? chosen.fineAmount || 5000 : 0;
  const fineAmount =
    rawFine > 0
      ? Math.round((rawFine * (mediaAdvisorLevel >= 3 ? 0.65 : mediaAdvisorLevel === 2 ? 0.8 : 1)) / 500) * 500
      : 0;

  const parts: string[] = [];
  if (hypeDelta !== 0) parts.push(`${hypeDelta > 0 ? "+" : ""}${hypeDelta} Hype`);
  if (reputationDelta !== 0) parts.push(`${reputationDelta > 0 ? "+" : ""}${reputationDelta} Rep`);
  if (moraleDelta !== 0) parts.push(`${moraleDelta > 0 ? "+" : ""}${moraleDelta} Moral`);
  if (coachTrustDelta !== 0) parts.push(`${coachTrustDelta > 0 ? "+" : ""}${coachTrustDelta} Coach`);
  if (confDelta > 0) parts.push(`+${confDelta} Confianza (CNF)`);
  if (fineAmount > 0) parts.push(`Multa Riot -$${fineAmount.toLocaleString("en-US")}`);

  const summaryText = isBacklash
    ? `¡Polémica post-partido! ${parts.join(" · ")}.`
    : `Entrevista MVP completada: ${parts.join(" · ")}.`;

  const headlineByTone: Record<LegendMvpInterviewOption["tone"], string[]> = {
    HUMILDE: [
      `${playerUsername} brilla como MVP pero cede todo el foco a ${clubName}`,
      `Liderazgo silencioso: ${playerUsername} destaca el trabajo colectivo tras tumbar a ${prompt.opponentName}`
    ],
    CONFIADO: [
      `Declaración picante de ${playerUsername} tras su MVP frente a ${prompt.opponentName}`,
      `${playerUsername} enciende el micrófono en ${prompt.stageLabel}: confianza máxima tras brillar`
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
    ],
    POLEMICO: [
      `¡ESCÁNDALO EN ZONA MIXTA! ${playerUsername} desata polémica tras el partido y recibe sanción VCT`,
      `Tensión tras el MVP: las declaraciones de ${playerUsername} contra ${prompt.opponentName} sacuden el circuito`
    ]
  };

  const newsHeadline = pick(headlineByTone[chosen.tone]);
  const newsBody = isBacklash
    ? `Aunque firmó el MVP (${prompt.userRating.toFixed(2)} R2.0 · ${prompt.userAcs} ACS) ante ${prompt.opponentName}, las palabras de ${playerUsername} ante ${prompt.reporterName} (${prompt.outlet}) generaron una ola de críticas en redes, tensión en el vestuario de ${clubName}${fineAmount > 0 ? ` y una multa disciplinaria de $${fineAmount.toLocaleString("en-US")} USD por conducta pública.` : "."}`
    : `Tras recibir el trofeo de MVP (${prompt.userRating.toFixed(2)} R2.0 · ${prompt.userAcs} ACS) en el ${prompt.scoreStr} frente a ${prompt.opponentName}, ${playerUsername} atendió a ${prompt.reporterName} (${prompt.outlet}) y dejó uno de los momentos más comentados de la jornada.`;
  const newsQuote = `"${chosen.quote}" — ${playerUsername} (${clubName})`;
  const newsCat = isBacklash || chosen.tone === "CONFIADO" ? "DRAMA" : "OFICIAL";

  return {
    chosen,
    moraleDelta,
    hypeDelta,
    reputationDelta,
    coachTrustDelta,
    confDelta,
    fineAmount,
    isBacklash,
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
    venueLabel: formatTournamentVenueBanner("CHAMPIONS", season),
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
    venueLabel: formatTournamentVenueBanner("MASTERS_2", season),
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
    venueLabel: formatTournamentVenueBanner("MASTERS_1", season),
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
      venueLabel: formatRegionalVenueTag(reg),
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

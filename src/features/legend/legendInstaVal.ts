import {
  BALANCE_CONFIG,
  fnv1aHash,
  makeStablePlayerId
} from "../../core/balanceConfig.ts";
import { getSeasonVenues } from "../../core/index.ts";
import { DEFAULT_TEAMS, TEAM_META, TEAM_NAMES } from "../../data/officialData.ts";
import type {
  InstaValAuthorRef,
  InstaValAuthorRelation,
  InstaValAuthorReplyData,
  InstaValManualPostCategory,
  InstaValPost,
  InstaValPostContext,
  InstaValPostKind,
  InstaValReplyThread,
  InstaValReplyTone,
  InstaValState,
  LegendCareerState
} from "./types.ts";

/**
 * InstaVal v2 — Contextual, seeded, composable social engine for Legend Mode.
 *
 * Key guarantees (Plan v2):
 * 1. Frozen `authorRelation` at post creation (`self | teammate | rival | pro | media`).
 * 2. Tone × Relation compatibility matrix (never hostile toward teammates; `media` swaps `PICANTE` -> `DIRECTO`).
 * 3. Composable reply templates (`apertura + núcleo + cierre`) with >= 4 variants per valid cell
 *    and ZERO unresolved `{slots}`, plus 6-item anti-repeat buffer per author+tone.
 * 4. Seeded author back-replies stored as compact `{ templateId, variantIndex, slots }` (not prose).
 * 5. Healthy private-life & hangout posts (`kind: "social"`) for user, teammates, rivals, and VCT pros.
 * 6. Manual post composer with inline validation & category/tone/tagged-driven reactions (never fake text parsing).
 */

export const INSTAVAL_MAX_POSTS = BALANCE_CONFIG.storage.maxInstaValPosts;
export const INSTAVAL_MAX_POSTS_PER_WEEK = BALANCE_CONFIG.instaVal.maxPostsGeneratedPerWeek;
export const INSTAVAL_MAX_REWARDED_LIKES_PER_WEEK = BALANCE_CONFIG.instaVal.maxRewardedLikesPerWeek;
export const INSTAVAL_MAX_REWARDED_REPLIES_PER_WEEK = BALANCE_CONFIG.instaVal.maxRewardedRepliesPerWeek;
export const INSTAVAL_MAX_REWARDED_MANUAL_POSTS_PER_WEEK =
  BALANCE_CONFIG.instaVal.maxRewardedManualPostsPerWeek;
export const INSTAVAL_ANTI_REPEAT_WINDOW = BALANCE_CONFIG.instaVal.antiRepeatTemplateWindow;

export interface RenderedInstaValComment {
  handle: string;
  text: string;
  tag?: string;
}

export interface RenderedInstaValPost {
  caption: string;
  headline: string;
  subline: string;
  badgeText: string;
  comments: RenderedInstaValComment[];
}

export interface InstaValReplyPreview {
  tone: InstaValReplyTone;
  templateId: string;
  variantIndex: number;
  totalVariants: number;
  text: string;
  slots: Record<string, string>;
  exhausted: boolean;
}

export interface InstaValActionResult {
  nextState: InstaValState;
  rewarded: boolean;
  diminished: boolean;
  summary: string;
  deltas: {
    hype: number;
    reputation: number;
    morale: number;
    coachTrust: number;
    conf: number;
  };
  socialActor?: {
    playerId: string;
    displayName: string;
    clubName: string;
    isTeammate: boolean;
    relationHint: "AMIGO" | "RIVAL";
    delta: number;
    reason: string;
  };
}

interface PostTemplate {
  id: string;
  kind: InstaValPostKind;
  badge: (ctx: InstaValPostContext) => string;
  headline: (ctx: InstaValPostContext, author: InstaValAuthorRef) => string;
  subline: (ctx: InstaValPostContext, author: InstaValAuthorRef) => string;
  caption: (ctx: InstaValPostContext, author: InstaValAuthorRef) => string;
}

function pickFrom<T>(arr: readonly T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

function fillSlots(template: string, slots: Record<string, string>): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, key: string) => {
    const val = slots[key];
    return typeof val === "string" && val.length > 0 ? val : "";
  });
}

function sanitizeCaptionInput(raw: string): string {
  return raw
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/* ═══════════════════════════════════════════════════════════════
   POST TEMPLATES (including vibrant healthy social/hangout life)
═══════════════════════════════════════════════════════════════ */
const POST_TEMPLATES: readonly PostTemplate[] = [
  // ---- MATCH ----
  {
    id: "match_win_mvp",
    kind: "match",
    badge: (c) => (c.isMvp ? "MVP DE LA SERIE" : "VICTORIA OFICIAL"),
    headline: (c) => `${c.scoreStr || "2-0"} vs ${c.opponentName || "Rival"}`,
    subline: (c) =>
      `${c.phaseLabel} · ${c.rating ? `${c.rating.toFixed(2)} R2.0` : "Serie cerrada"}${c.acs ? ` · ${c.acs} ACS` : ""}`,
    caption: (c, a) =>
      a.isUser
        ? `Cerramos ${c.scoreStr || "2-0"} ante ${c.opponentName || "el rival"} en ${c.phaseLabel}${c.isMvp ? " con MVP incluido" : ""}. ${c.kdStr ? `Tarjeta de ${c.kdStr}` : "Trabajo de todo el quinteto"} y la mira ya en el próximo mapa.`
        : `Gran victoria ${c.scoreStr || "2-0"} frente a ${c.opponentName || "un rival durísimo"} en ${c.phaseLabel}. GGs y seguimos enfocados en el siguiente cruce.`
  },
  {
    id: "match_win_clutch",
    kind: "match",
    badge: () => "SERIE DE INFARTO",
    headline: (c) => `GGs ${c.opponentName || "Rival"} · ${c.scoreStr || "2-1"}`,
    subline: (c) => `${c.phaseLabel}${c.agentName ? ` · ${c.agentName}` : ""}`,
    caption: (c, a) =>
      a.isUser
        ? `Qué serie sufrida contra ${c.opponentName || "el rival"} (${c.scoreStr || "2-1"}). Cada ronda contó en ${c.phaseLabel}. Gracias a los que bancaron hasta el final.`
        : `Partidazo contra ${c.opponentName || "el rival"} (${c.scoreStr || "2-1"}). Respeto total al rival, toca revisar VODs y ajustar detalles.`
  },
  {
    id: "match_loss_respect",
    kind: "match",
    badge: () => "POST-PARTIDO",
    headline: (c) => `Caída ${c.scoreStr || "0-2"} vs ${c.opponentName || "Rival"}`,
    subline: (c) => `${c.phaseLabel}${c.rating ? ` · ${c.rating.toFixed(2)} R2.0` : ""}`,
    caption: (c, a) =>
      a.isUser
        ? `Dura derrota ${c.scoreStr || "0-2"} frente a ${c.opponentName || "el rival"}. Sin excusas: mañana volvemos al servidor y a pulir errores.`
        : `No salió como queríamos hoy ante ${c.opponentName || "el rival"} (${c.scoreStr || "0-2"}). GGs a ellos, toca entrenar más fuerte esta semana.`
  },
  {
    id: "match_pro_recap",
    kind: "match",
    badge: () => "VCT MATCHDAY",
    headline: (c, a) => `${a.clubName || "VCT"} en ritmo de torneo`,
    subline: (c) => `${c.phaseLabel} · Temporada ${c.season}`,
    caption: (c, a) =>
      `Jornada intensa en ${c.phaseLabel} con ${a.clubName || "el equipo"}. Gran ambiente en la arena y mucho nivel en la liga este año.`
  },

  // ---- TRAVEL ----
  {
    id: "travel_venue_arrival",
    kind: "travel",
    badge: (c) => (c.city ? `LAN · ${c.city.toUpperCase()}` : "VIAJE INTERNACIONAL"),
    headline: (c) => `Aterrizamos en ${c.city || "la sede LAN"}`,
    subline: (c) => `${c.arena || "Arena VCT"} · ${c.phaseLabel}`,
    caption: (c, a) =>
      a.isUser
        ? `¡Llegamos a ${c.city || "la sede LAN"}! Primera visita a ${c.arena || "la arena"} antes de arrancar ${c.phaseLabel}. Se siente la energía del escenario.`
        : `Ya instalados en ${c.city || "la sede"} para disputar ${c.phaseLabel} en ${c.arena || "la arena oficial"}. Con ganas de escuchar al público.`
  },
  {
    id: "travel_media_day",
    kind: "travel",
    badge: () => "MEDIA DAY VCT",
    headline: (c) => `${c.arena || "Escenario LAN"} · Todo listo`,
    subline: (c) => `${c.city || "Sede VCT"} · T${c.season}`,
    caption: (c) =>
      `Media day terminado en ${c.city || "la sede"}. Luces, cámaras y mañana se compite de verdad en ${c.arena || "el escenario principal"}.`
  },

  // ---- CONTRACT ----
  {
    id: "contract_signed",
    kind: "contract",
    badge: () => "NUEVO CONTRATO",
    headline: (c) => `Oficial: ${c.clubName || "Nuevo Club"}`,
    subline: (c) =>
      `${c.contractSeasons ? `${c.contractSeasons} Temp.` : "Nueva etapa"} · Temporada ${c.season}`,
    caption: (c, a) =>
      a.isUser
        ? `¡Firmado! Nuevo capítulo defendiendo a ${c.clubName || "mi nuevo equipo"}${c.contractSeasons ? ` por ${c.contractSeasons} temporada(s)` : ""}. Gracias por la confianza.`
        : `Ilusionado con el proyecto de ${c.clubName || "el club"} para esta temporada. A dejarlo todo en el servidor.`
  },
  {
    id: "contract_renewed",
    kind: "contract",
    badge: () => "RENOVACIÓN OFICIAL",
    headline: (c) => `Seguimos en ${c.clubName || "casa"}`,
    subline: (c) =>
      `${c.contractSeasons ? `+${c.contractSeasons} Temp.` : "Contrato renovado"} · T${c.season}`,
    caption: (c) =>
      `Feliz de anunciar mi renovación con ${c.clubName || "el club"}. Todavía tenemos cuentas pendientes y trofeos por levantar juntos.`
  },
  {
    id: "contract_free_agent",
    kind: "contract",
    badge: () => "AGENTE LIBRE",
    headline: () => "LFT · Escuchando ofertas",
    subline: (c) => `Off-Season T${c.season} · Disponible para Tryouts`,
    caption: (c) =>
      `Termina mi ciclo en ${c.clubName || "mi último club"}. Agradecido por lo vivido, ahora paso a Agencia Libre (LFT) y listo para demostrar en tryouts.`
  },

  // ---- STREAM ----
  {
    id: "stream_watchparty",
    kind: "stream",
    badge: () => "WATCHPARTY EN VIVO",
    headline: (c) => `${c.viewers ? `${c.viewers.toLocaleString("es-ES")} viewers` : "Directo viral"} en Watchparty`,
    subline: (c) => `${c.phaseLabel} · Comunidad encendida`,
    caption: (c) =>
      `Qué locura de watchparty hoy analizando ${c.phaseLabel}${c.viewers ? ` con pico de ${c.viewers.toLocaleString("es-ES")} personas` : ""}. El chat no perdonó una sola jugada.`
  },
  {
    id: "stream_ranked_clip",
    kind: "stream",
    badge: () => "CLIP DE RANKED",
    headline: (c) => `Ace en Radiante con ${c.agentName || "Jett"}`,
    subline: (c) => `${c.viewers ? `${c.viewers.toLocaleString("es-ES")} en directo` : "Grind nocturno"}`,
    caption: (c) =>
      `Sesión intensa de Ranked en stream con ${c.agentName || "mi main"}. Ese clutch 1v4 ya está dando vueltas por todos los clips.`
  },
  {
    id: "stream_chill_qa",
    kind: "stream",
    badge: () => "CHARLA & Q&A",
    headline: () => "Noche de Q&A con el chat",
    subline: (c) => `${c.viewers ? `${c.viewers.toLocaleString("es-ES")} conectados` : "Directo relajado"}`,
    caption: () =>
      `Gracias por pasarse por el stream de preguntas y respuestas. Me despeja muchísimo charlar con ustedes entre semana de scrims.`
  },

  // ---- LIFESTYLE ----
  {
    id: "lifestyle_bootcamp",
    kind: "lifestyle",
    badge: () => "BOOTCAMP",
    headline: (c) => `Doble turno de scrims · ${c.clubName || "Equipo"}`,
    subline: (c) => `${c.phaseLabel} · Modo enfoque total`,
    caption: () =>
      `10 horas de oficina entre scrims, lineups y revisión de VODs. Café, teclado nuevo y cero distracciones esta semana.`
  },
  {
    id: "lifestyle_upgrade",
    kind: "lifestyle",
    badge: () => "VIDA PRO",
    headline: (c) => c.customTag || "Subiendo de nivel fuera del servidor",
    subline: (c) => `Temporada ${c.season} · Inversión personal`,
    caption: (c) =>
      `Nuevo paso fuera del servidor (${c.customTag || "mejora de entorno"}). Cuidar los detalles diarios también suma rondas en LAN.`
  },
  {
    id: "lifestyle_recovery",
    kind: "lifestyle",
    badge: () => "RECUPERACIÓN",
    headline: () => "Fisio, descanso y streams tranquilos",
    subline: (c) => `${c.phaseLabel} · Volviendo al 100%`,
    caption: () =>
      `Toca bajar revoluciones y respetar la recuperación médica. Aprovecho para ver partidas con el chat y volver más fuerte.`
  },

  // ---- SOCIAL / PRIVATE LIFE & HANGOUTS (ALL ACTORS — HEALTHY TONE) ----
  {
    id: "social_team_dinner",
    kind: "social",
    badge: () => "CENA DE EQUIPO",
    headline: (c, a) => `Noche de mesa larga · ${a.clubName || c.clubName || "Roster"}`,
    subline: (c) => `${c.city || "Post-scrim"} · ${c.activityTag || "Química fuera del server"}`,
    caption: (c, a) =>
      c.customCaption ||
      `Después de una semana pesada de scrims tocó cena grupal${c.companionName ? ` con ${c.companionName} y todo el roster de ${a.clubName || c.clubName || "equipo"}` : ` con la gente de ${a.clubName || c.clubName || "el club"}`}. Risas, parrilla y cero hablar de lineups por dos horas.`
  },
  {
    id: "social_rival_hangout",
    kind: "social",
    badge: () => "JUNTADA VCT",
    headline: (c) => `Café y duo nocturno${c.companionName ? ` con ${c.companionName}` : ""}`,
    subline: (c) => `${c.city || "Fuera de escenario"} · Rivales en LAN, amigos afuera`,
    caption: (c) =>
      c.customCaption ||
      `En el servidor nos sacamos chispas, pero afuera siempre hay tiempo para un buen café y un par de ranked${c.companionName ? ` con ${c.companionName}` : ""}. El mejor lado del circuito.`
  },
  {
    id: "social_city_walk",
    kind: "social",
    badge: (c) => (c.city ? `PASEO · ${c.city.toUpperCase()}` : "DÍA LIBRE"),
    headline: (c) => `Recorriendo ${c.city || "la ciudad"} en día libre`,
    subline: (c) => `${c.activityTag || "Desconexión"} · ${c.phaseLabel}`,
    caption: (c) =>
      c.customCaption ||
      `Tarde libre caminando por ${c.city || "la ciudad"} con buen café y música${c.companionName ? ` junto a ${c.companionName}` : ""}. Recargar energía fuera de la PC vale oro en torneo largo.`
  },
  {
    id: "social_padel_gym",
    kind: "social",
    badge: () => "OFF-SERVER",
    headline: (c) => c.activityTag || "Partido de pádel y merienda",
    subline: (c, a) => `${a.clubName || c.clubName || "Circuito VCT"} · Despejando mente`,
    caption: (c) =>
      c.customCaption ||
      `Hoy cambiamos el mouse por la paleta${c.companionName ? ` en un 2v2 contra ${c.companionName}` : " con el staff y los chicos"}. Algunos tienen mejor aim en Valorant que en la cancha, pero se pasó genial.`
  },
  {
    id: "social_ranked_duo_night",
    kind: "social",
    badge: () => "DUO NOCTURNO",
    headline: (c) => `Lobby de medianoche${c.companionName ? ` + ${c.companionName}` : ""}`,
    subline: (c) => `${c.agentName ? `${c.agentName} instalock` : "Radiante EU/NA"} · T${c.season}`,
    caption: (c) =>
      c.customCaption ||
      `Nos prometimos jugar "solo una ranked tranqui"${c.companionName ? ` con ${c.companionName}` : ""} y terminamos a las 2 AM riéndonos de cada ronda eco. Mañana el coach nos mata.`
  },
  {
    id: "social_manual_banter",
    kind: "social",
    badge: () => "PREVIA CALIENTE",
    headline: (c) =>
      c.companionName ? `Aviso para ${c.companionName}` : `Rumbo a ${c.phaseLabel}`,
    subline: (c) => `${c.clubName || "VCT"} · Temporada ${c.season}`,
    caption: (c) =>
      c.customCaption ||
      `Semana clave de preparación en ${c.phaseLabel}. Que se vayan preparando del otro lado porque llegamos afilados.`
  },
  {
    id: "social_manual_fans",
    kind: "social",
    badge: () => "COMUNIDAD",
    headline: (c, a) => `Gracias por el aguante · ${a.displayName}`,
    subline: (c) => `${c.phaseLabel} · Temporada ${c.season}`,
    caption: (c) =>
      c.customCaption ||
      `Leer sus mensajes después de cada jornada da una motivación enorme. ¡Seguimos empujando juntos esta temporada!`
  }
];

const FICTIONAL_FAN_HANDLES = [
  "@spike_diff_99",
  "@radiant_kiddo",
  "@eco_round_enjoyer",
  "@vct_latam_memes",
  "@clutch_minister_fan",
  "@aimlab_all_day",
  "@tactical_timeout",
  "@instalock_duelist",
  "@valorant_insider_gg",
  "@lan_crowd_noise",
  "@vod_reviewer_pro",
  "@mid_lurk_king",
  "@asado_y_scrims",
  "@coffee_then_ranked"
] as const;

const FICTIONAL_CREATOR_AUTHORS: readonly InstaValAuthorRef[] = [
  {
    playerId: "media_vct_desk_daily",
    handle: "@vct_desk_daily",
    displayName: "VCT Desk Daily",
    roleBadge: "MEDIA FICTICIA",
    clubColor: "#38BDF8",
    isUser: false,
    isRealPro: false,
    authorRelation: "media"
  },
  {
    playerId: "media_scrimbux_insider",
    handle: "@scrimbux_insider",
    displayName: "ScrimBux Insider",
    roleBadge: "COMUNIDAD",
    clubColor: "#A78BFA",
    isUser: false,
    isRealPro: false,
    authorRelation: "media"
  },
  {
    playerId: "media_radiant_clips_hq",
    handle: "@radiant_clips_hq",
    displayName: "Radiant Clips HQ",
    roleBadge: "CLIPS",
    clubColor: "#F59E0B",
    isUser: false,
    isRealPro: false,
    authorRelation: "media"
  }
];

const SOCIAL_CITIES = [
  "Los Ángeles",
  "Seúl",
  "Madrid",
  "São Paulo",
  "Berlín",
  "Tokio",
  "Shanghái",
  "Toronto"
] as const;

const SOCIAL_ACTIVITIES = [
  "Korean BBQ post-scrim",
  "Café de especialidad",
  "Partido de pádel",
  "Ramen nocturno",
  "Asado del plantel",
  "Caminata por el centro",
  "Sesión de bowling"
] as const;

/* ═══════════════════════════════════════════════════════════════
   TONE × RELATION COMPATIBILITY MATRIX (Plan v2 §2.1)
═══════════════════════════════════════════════════════════════ */
export interface ToneOptionDescriptor {
  tone: InstaValReplyTone;
  label: string;
  hint: string;
  accentClass: string;
}

export function resolvePostRelation(post: InstaValPost): InstaValAuthorRelation {
  if (post.authorRelation) return post.authorRelation;
  if (post.authorRef.authorRelation) return post.authorRef.authorRelation;
  if (post.authorRef.isUser) return "self";
  if (!post.authorRef.isRealPro) return "media";
  return "pro";
}

export function getToneOptionsForRelation(relation: InstaValAuthorRelation): ToneOptionDescriptor[] {
  if (relation === "media") {
    return [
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
        tone: "DIRECTO",
        label: "Directo",
        hint: "+Hype, +Conf (sin drama)",
        accentClass: "hover:border-amber-400/60 hover:text-amber-300"
      }
    ];
  }

  return [
    {
      tone: "HUMILDE",
      label: relation === "rival" ? "Respeto" : "Humilde",
      hint: "+Rep, +Moral, +Vínculo",
      accentClass: "hover:border-emerald-400/60 hover:text-emerald-300"
    },
    {
      tone: "GRACIOSO",
      label: "Gracioso",
      hint: "+Hype, +Rep, +Vínculo",
      accentClass: "hover:border-sky-400/60 hover:text-sky-300"
    },
    {
      tone: "PICANTE",
      label: relation === "teammate" ? "Banter" : relation === "pro" ? "Desafío" : "Picante",
      hint: relation === "teammate" ? "+Hype, +Afinidad" : "++Hype, ±Rep / +Rivalidad",
      accentClass: "hover:border-amber-400/60 hover:text-amber-300"
    }
  ];
}

/* ═══════════════════════════════════════════════════════════════
   COMPOSABLE REPLY TEMPLATE ENGINE (apertura + núcleo + cierre)
   Every valid (relation × tone) cell has >= 4 distinct openings,
   paired with contextual cores & closings -> 1,000+ combinations
   with ZERO incongruence and ZERO unresolved slots.
═══════════════════════════════════════════════════════════════ */
interface ComposableBank {
  openings: readonly string[];
  closings: readonly string[];
}

const REPLY_MATRIX: Record<
  InstaValAuthorRelation,
  Partial<Record<InstaValReplyTone, ComposableBank>>
> = {
  self: {
    HUMILDE: {
      openings: [
        "Gracias de verdad a todos los que bancan cada semana.",
        "Nada de esto sale solo sin el laburo diario que hay atrás.",
        "Paso a paso, con los pies en la tierra en {phase}.",
        "Valoro muchísimo cada mensaje que llega después de la jornada.",
        "Agradecido con el apoyo de la gente y el esfuerzo del vestuario."
      ],
      closings: [
        "Mañana seguimos puliendo detalles.",
        "A descansar hoy y volver más firmes.",
        "Todavía queda muchísima temporada por delante.",
        "Gracias por estar siempre del otro lado."
      ]
    },
    GRACIOSO: {
      openings: [
        "Juro que antes de subir esto casi me quedo dormido sobre el teclado.",
        "Si el coach ve la hora a la que publiqué esto me manda a correr vueltas.",
        "El café doble antes del mapa hizo el 80% del trabajo, no lo voy a negar.",
        "Confirmado: mi crosshair solo responde cuando hay buena comida de por medio.",
        "Por suerte nadie grabó el calentamiento de 5 minutos antes."
      ],
      closings: [
        "Igual se acepta cualquier invitación a comer.",
        "El chat ya me está pidiendo clips para mañana.",
        "Prometo no volver a comprar sheriff en eco... quizás.",
        "Seguimos con buenas vibras en {phase}."
      ]
    },
    PICANTE: {
      openings: [
        "Esto recién empieza y todavía ni mostramos nuestro techo.",
        "Anoten bien la fecha porque en {phase} vamos por todo.",
        "Mucho ruido afuera, pero la respuesta siempre está en el servidor.",
        "El que dudaba al principio de la temporada ya se está quedando sin excusas.",
        "No vine a pasear a {phase}: vine a dejar huella."
      ],
      closings: [
        "Nos vemos en el próximo mapa.",
        "El nivel real se mide cuando quema el escenario.",
        "Que tomen nota los que vienen en la llave.",
        "Cabeza fría, mira filosa."
      ]
    }
  },
  teammate: {
    HUMILDE: {
      openings: [
        "Un lujo compartir servidor y vestuario contigo, {author}.",
        "Qué grande eres {author}, siempre sumando adentro y afuera.",
        "Orgulloso de tenerte en el mismo lado del mapa, {author}.",
        "Con compañeros así en {club} da gusto competir cada semana.",
        "Siempre tirando para adelante, {author}, qué crack."
      ],
      closings: [
        "A seguir construyendo juntos esta temporada.",
        "Mañana rompemos los scrims de nuevo.",
        "Lo mejor de {club} todavía está por llegar.",
        "Se valora muchísimo tu energía en el equipo."
      ]
    },
    GRACIOSO: {
      openings: [
        "Todo muy lindo {author}, pero todavía me debes un drop de Vandal de ayer.",
        "Ojo con {author} subiendo fotos en vez de practicar los smokes de {phase}.",
        "Confirmo que {author} tardó 20 minutos en elegir el filtro de este post.",
        "Gran post {author}, aunque en la mesa pediste el postre antes que la entrada.",
        "Si jugáramos los pistols con la misma velocidad con la que {author} sube fotos, invictos."
      ],
      closings: [
        "Mañana te pago el café igual.",
        "No cambies nunca, crack.",
        "Ya te estoy pasando la cuenta en el próximo scrim.",
        "El mejor dúo fuera del server."
      ]
    },
    PICANTE: {
      // Per matrix: friendly banter ONLY toward teammates, never hostile
      openings: [
        "Ojo {author} que la próxima serie me llevo yo el MVP, ya te avisé.",
        "Te dejé brillar hoy {author}, pero en {phase} te voy a pelear cada kill.",
        "Mucho estilo en la foto {author}, ahora falta que me ganes el 1v1 de calentamiento.",
        "Acepto la apuesta {author}: el que haga menos ACS paga la próxima cena del roster.",
        "Disfruta la fama esta semana {author}, que mañana volvemos a competir por el top frag."
      ],
      closings: [
        "Trato hecho, sin excusas.",
        "Nos vemos mañana en el servidor de práctica.",
        "Con este pique sano no nos para nadie.",
        "Que gane el más afilado del vestuario."
      ]
    }
  },
  rival: {
    HUMILDE: {
      openings: [
        "Respeto total por tu nivel en esta temporada, {author}.",
        "Siempre es un placer medirse contra competidores como tú, {author}.",
        "Gran trabajo con {club}, {author}. Así da gusto que crezca la liga.",
        "Admiración sincera {author}, partidos como los nuestros elevan el circuito.",
        "Buena vibra {author}, ojalá volvamos a cruzarnos en instancias grandes."
      ],
      closings: [
        "Nos vemos en el escenario cuando toque revancha.",
        "Éxitos en lo que sigue de {phase}.",
        "Siempre un partidazo frente a {club}.",
        "Deporte limpio adentro y afuera."
      ]
    },
    GRACIOSO: {
      openings: [
        "Afuera todo risa {author}, pero en el servidor deja de flashear mi ángulo por favor.",
        "Qué buen post {author}, casi me haces olvidar la ronda eco que nos robaste.",
        "Invita al próximo café {author}, que hablando tranquilo nos robamos menos rondas.",
        "Por fin un post tuyo donde no aparezco del lado equivocado del killfeed, {author}.",
        "Tregua oficial fuera de LAN {author}, pero en la llave no me pidas piedad."
      ],
      closings: [
        "La próxima ronda de café va por tu cuenta.",
        "Buen ambiente siempre, crack.",
        "Nos vemos en el próximo cruce de {phase}.",
        "Suerte (pero no contra nosotros)."
      ]
    },
    PICANTE: {
      openings: [
        "Guarda este post {author}, que en nuestro próximo cruce en {phase} cambiamos la historia.",
        "Disfruta el momento {author}: cuando nos volvamos a cruzar con {club} no te dejo ni plantar.",
        "Buen nivel {author}, pero todavía tienes pendiente pasar por mi site en LAN.",
        "Te tengo bien estudiado en los VODs {author}, la revancha va a ser cine.",
        "Ojalá nos toque en la misma llave {author}, tengo ganas de definir esto en el escenario."
      ],
      closings: [
        "Nos vemos en el servidor, sin excusas.",
        "Que llegue rápido el próximo cruce.",
        "Respeto siempre, pero el mapa es nuestro.",
        "Prepara tus mejores reads para la próxima."
      ]
    }
  },
  pro: {
    HUMILDE: {
      openings: [
        "Qué buen nivel vienen mostrando en {club}, {author}. Mucho respeto.",
        "Da gusto ver ese ambiente en {club}, {author}. ¡Éxitos en {phase}!",
        "Grande {author}, siempre sumando calidad al circuito VCT.",
        "Excelente energía {author}, ojalá nos crucemos pronto en LAN.",
        "Seguimos de cerca lo que están armando en {club}, {author}. ¡A seguir así!"
      ],
      closings: [
        "Un abrazo grande y buena semana de torneo.",
        "Mucho éxito en lo que viene de la temporada.",
        "Nos vemos por la arena en {phase}.",
        "A romperla en el circuito."
      ]
    },
    GRACIOSO: {
      openings: [
        "Ese plan se ve mil veces mejor que hacer 6 horas de Deathmatch, {author}.",
        "Avisa la próxima {author} que me sumo al lobby nocturno sin pensarlo.",
        "Tremendo post {author}, ahora pásame la sensibilidad porque esa mira no es legal.",
        "Por fin alguien en el circuito sube algo que no sea solo una captura del marcador, {author}.",
        "Nivel Radiante también eligiendo los planes fuera del server, {author}."
      ],
      closings: [
        "Cuando coincida la sede, sale café seguro.",
        "Un crack total, {author}.",
        "Avísenme para el próximo duo.",
        "¡Que sigan los buenos momentos!"
      ]
    },
    PICANTE: {
      // Softened to sporty competitive challenge for neutral pros
      openings: [
        "Ojo {author} que si nos cruzamos en {phase} quiero ese duelo 1v1 en el mapa decisivo.",
        "Buen ritmo con {club}, {author}, pero cuando toque vernos las caras vamos a salir con todo.",
        "Me gusta el nivel que traen {author}; ojalá se dé el cruce pronto para medir fuerzas.",
        "Tomando nota de {club} esta semana, {author}. En el escenario va a ser un partidazo.",
        "Buena forma {author}, ahora falta ver cómo aguantan nuestro ritmo en LAN."
      ],
      closings: [
        "Nos vemos en la llave de {phase}.",
        "Con ganas de ese cruce oficial.",
        "Duelo de alto vuelo asegurado.",
        "A demostrarlo en el servidor."
      ]
    }
  },
  media: {
    HUMILDE: {
      openings: [
        "Gracias por la cobertura que le dan al circuito cada semana.",
        "Siempre suma tener espacios que muestren el trabajo de todos los equipos.",
        "Buena nota sobre {phase}, el nivel de toda la liga está altísimo este año.",
        "Se agradece el seguimiento constante a los jugadores y a la escena.",
        "Gran resumen de la semana, da gusto ver la comunidad tan activa."
      ],
      closings: [
        "Nosotros seguimos enfocados en el próximo partido.",
        "¡A seguir disfrutando de esta temporada!",
        "Gracias por el espacio siempre.",
        "Lo mejor de {phase} recién arranca."
      ]
    },
    GRACIOSO: {
      openings: [
        "Por fin salen datos buenos sin exponer mis rondas eco de los martes.",
        "Necesito saber quién es la fuente interna porque saben más de los scrims que yo.",
        "Si me vuelven a poner en portada al menos elijan una foto donde no esté bostezando.",
        "El community manager de esta cuenta merece contrato de Tier 1.",
        "Leyendo esto mientras desayuno para ver si hoy toca elogio o meme."
      ],
      closings: [
        "Buen trabajo como siempre.",
        "El chat va a debatir esto toda la tarde.",
        "Un saludo al equipo editorial.",
        "Prometo darles buenos clips la semana que viene."
      ]
    },
    DIRECTO: {
      openings: [
        "Interesante lectura, pero en el servidor las series se ganan ronda a ronda y no en predicciones.",
        "Respeto el análisis, aunque los números de esta semana no cuentan toda la historia.",
        "Buen punto sobre {phase}; nosotros preferimos hablar dentro del mapa el día del partido.",
        "Las tablas de mitad de split nunca cuentan quién levanta el trofeo al final.",
        "Tomo nota del debate: el próximo cruce va a dejar todo claro en el escenario."
      ],
      closings: [
        "Nos vemos en la próxima jornada.",
        "El servidor siempre tiene la última palabra.",
        "Enfocados al 100% en competir.",
        "Ahí veremos quién está realmente listo."
      ]
    }
  }
};

function getContextualCore(
  relation: InstaValAuthorRelation,
  post: InstaValPost,
  tone: InstaValReplyTone,
  seed: number
): string {
  const c = post.ctx;
  if (post.kind === "social") {
    const cores =
      relation === "self"
        ? [
            "Despejar la cabeza afuera ayuda muchísimo a volver fresco a los scrims.",
            "Estos ratos fuera de la PC son los que te sostienen en una temporada larga.",
            "Qué bien viene bajar revoluciones y compartir un buen rato."
          ]
        : [
            "Se nota el buen clima afuera del servidor, eso después se ve en el juego.",
            "Esos planes fuera de la PC son los que más se disfrutan en un año tan intenso.",
            "Buenísimo ver a los jugadores relajarse un poco entre torneo y torneo."
          ];
    return pickFrom(cores, seed);
  }
  if (post.kind === "travel") {
    const cores = [
      `El público de ${c.city || "esta sede"} siempre le da un condimento único a la LAN.`,
      `Jugar en ${c.arena || "una arena así"} es por lo que entrenamos todo el año.`,
      `Se viene un torneo enorme en ${c.city || "la sede"} y nadie quiere regalar nada.`
    ];
    return pickFrom(cores, seed);
  }
  if (post.kind === "contract") {
    if (relation === "self") {
      return c.customTag === "free_agent" || post.templateId === "contract_free_agent"
        ? "Confío en lo que puedo aportar y ya estoy listo para el próximo desafío."
        : `Muy motivado con esta etapa junto a ${c.clubName || "el club"}.`;
    }
    return `Gran movimiento para ${c.clubName || "el proyecto"}, suma mucho nivel a la liga.`;
  }
  if (post.kind === "stream") {
    return relation === "self"
      ? "El chat estuvo imparable hoy, qué buen rato pasamos en directo."
      : "Qué buena onda se armó en ese directo, la comunidad la rompió.";
  }
  if (post.kind === "match") {
    if (relation === "self") {
      if (c.won === false) {
        return tone === "PICANTE"
          ? `Esta caída ${c.scoreStr || ""} contra ${c.opponentName || "el rival"} queda marcada como combustible puro.`
          : `Duele caer ${c.scoreStr || ""} ante ${c.opponentName || "el rival"}, pero toca aprender rápido y levantar.`;
      }
      return c.isMvp
        ? `Salir MVP en ${c.scoreStr || "esta serie"} frente a ${c.opponentName || "el rival"} es un envión tremendo.`
        : `Sacar ${c.scoreStr || "la victoria"} contra ${c.opponentName || "el rival"} nos da mucha confianza.`;
    }
    if (c.won === false) {
      return `Tienen plantel de sobra en ${c.clubName || "el club"} para dar vuelta la página rápido.`;
    }
    return `Se vieron muy sólidos en ese ${c.scoreStr || "cruce"} contra ${c.opponentName || "su rival"}.`;
  }
  // lifestyle / fallback
  return relation === "self"
    ? "Cada detalle de la rutina diaria termina sumando cuando llegan los playoffs."
    : "Se nota el compromiso diario detrás de cada semana del circuito.";
}

function buildReplySlots(post: InstaValPost, playerUsername: string): Record<string, string> {
  return {
    author: post.authorRef.displayName || "crack",
    handle: post.authorRef.handle || "@pro",
    club: post.ctx.clubName || post.authorRef.clubName || "el equipo",
    opp: post.ctx.opponentName || "el rival",
    agent: post.ctx.agentName || "su agente",
    city: post.ctx.city || "la sede",
    phase: post.ctx.phaseLabel || "esta fase",
    score: post.ctx.scoreStr || "la serie",
    player: playerUsername || "crack",
    companion: post.ctx.companionName || post.authorRef.displayName
  };
}

/**
 * Generates a deterministic, context-safe preview for a given `(post, tone, variantIndex)`,
 * skipping up to 6 recently used template IDs for that author+tone until exhausted.
 */
export function buildReplyPreview(params: {
  post: InstaValPost;
  tone: InstaValReplyTone;
  variantIndex: number;
  playerUsername: string;
  recentUsedIds?: string[];
  saveId?: string;
}): InstaValReplyPreview {
  const { post, tone, variantIndex, playerUsername, recentUsedIds = [], saveId = "legend" } = params;
  const relation = resolvePostRelation(post);
  const effectiveTone: InstaValReplyTone =
    relation === "media" && tone === "PICANTE" ? "DIRECTO" : tone;
  const bank =
    REPLY_MATRIX[relation][effectiveTone] ||
    REPLY_MATRIX[relation].HUMILDE ||
    REPLY_MATRIX.pro.HUMILDE!;

  const totalVariants = bank.openings.length;
  const recentSet = new Set(recentUsedIds.slice(-BALANCE_CONFIG.storage.maxRecentRepliesPerAuthor));
  const baseSeed = fnv1aHash(`${saveId}|${post.ctx.weekKey}|${post.id}|${effectiveTone}`);

  // Build deterministic ordering of candidate opening indices
  const orderedIndices: number[] = [];
  for (let i = 0; i < totalVariants; i++) {
    orderedIndices.push((baseSeed + i) % totalVariants);
  }

  const freshIndices = orderedIndices.filter(
    (idx) => !recentSet.has(`rep:${relation}:${effectiveTone}:${idx}`)
  );
  const pool = freshIndices.length > 0 ? freshIndices : orderedIndices;
  const exhausted = variantIndex >= pool.length || freshIndices.length === 0;
  const chosenOpenIdx = pool[Math.abs(variantIndex) % pool.length];
  const chosenCloseIdx = (baseSeed + chosenOpenIdx * 3 + variantIndex) % bank.closings.length;

  const slots = buildReplySlots(post, playerUsername);
  const opening = fillSlots(bank.openings[chosenOpenIdx], slots);
  const core = fillSlots(getContextualCore(relation, post, effectiveTone, baseSeed + variantIndex), slots);
  const closing = fillSlots(bank.closings[chosenCloseIdx], slots);

  return {
    tone: effectiveTone,
    templateId: `rep:${relation}:${effectiveTone}:${chosenOpenIdx}`,
    variantIndex,
    totalVariants: pool.length,
    text: `${opening} ${core} ${closing}`.replace(/\s+/g, " ").trim(),
    slots,
    exhausted
  };
}

export function renderReplyThreadUserText(
  post: InstaValPost,
  thread: InstaValReplyThread,
  playerUsername: string,
  saveId = "legend"
): string {
  const relation = resolvePostRelation(post);
  const effectiveTone: InstaValReplyTone =
    relation === "media" && thread.tone === "PICANTE" ? "DIRECTO" : thread.tone;
  const bank =
    REPLY_MATRIX[relation][effectiveTone] ||
    REPLY_MATRIX[relation].HUMILDE ||
    REPLY_MATRIX.pro.HUMILDE!;

  const parts = thread.templateId.split(":");
  const parsedIdx = Number(parts[3]);
  const baseSeed = fnv1aHash(`${saveId}|${post.ctx.weekKey}|${post.id}|${effectiveTone}`);
  const chosenOpenIdx =
    Number.isFinite(parsedIdx) && parsedIdx >= 0
      ? parsedIdx % bank.openings.length
      : (baseSeed + Math.abs(thread.variantIndex)) % bank.openings.length;
  const chosenCloseIdx = (baseSeed + chosenOpenIdx * 3 + Math.abs(thread.variantIndex)) % bank.closings.length;

  const slots =
    thread.slots && Object.keys(thread.slots).length > 0
      ? thread.slots
      : buildReplySlots(post, playerUsername);
  const opening = fillSlots(bank.openings[chosenOpenIdx], slots);
  const core = fillSlots(
    getContextualCore(relation, post, effectiveTone, baseSeed + Math.abs(thread.variantIndex)),
    slots
  );
  const closing = fillSlots(bank.closings[chosenCloseIdx], slots);
  return `${opening} ${core} ${closing}`.replace(/\s+/g, " ").trim();
}

/* ═══════════════════════════════════════════════════════════════
   AUTHOR BACK-REPLY ENGINE (seeded, compact ids + slots)
═══════════════════════════════════════════════════════════════ */
const BACK_REPLY_TEMPLATES: Record<
  InstaValAuthorRelation,
  Record<"HUMILDE" | "GRACIOSO" | "PICANTE" | "DIRECTO", readonly string[]>
> = {
  self: {
    // On user's own post, a teammate or tagged companion chimes in!
    HUMILDE: [
      "¡A seguir con esa humildad {player}, nos vemos mañana en scrims!",
      "Un orgullo jugar a tu lado {player}, vamos paso a paso.",
      "Esa mentalidad te lleva lejos {player}. ¡Vamos con todo en {phase}!",
      "Siempre sumando {player}, el vestuario está a full contigo."
    ],
    GRACIOSO: [
      "JAJAJA confirmo totalmente lo que dijo {player}, no exagera ni un poco.",
      "Dejen de darle café a {player} antes de los partidos por favor.",
      "El mejor post de la semana {player}, igual mañana me invitas el almuerzo.",
      "Qué personaje eres {player}, así nunca se aburre el equipo."
    ],
    PICANTE: [
      "Esa es la actitud {player}, que se agarren en {phase}.",
      "¡Así te quiero ver {player}! Mañana salimos a arrollar el mapa.",
      "Ya calentó la previa {player}, ahora a respaldarlo en la arena.",
      "Modo bestia activado {player}, vamos a por todas."
    ],
    DIRECTO: [
      "Claro y directo {player}. A demostrarlo en el servidor.",
      "Sin vueltas {player}, nos vemos en el mapa."
    ]
  },
  teammate: {
    HUMILDE: [
      "¡Gracias hermano! Con este grupo en {club} vamos a llegar lejísimos.",
      "Qué grande eres {player}, placer compartir equipo contigo.",
      "Siempre juntos en las buenas y en las duras, {player}. ¡Vamos {club}!",
      "Te quiero siempre en mi quinteto {player}."
    ],
    GRACIOSO: [
      "JAJAJA mañana te dropeo dos Vandals si clavas el primer entry, {player}.",
      "No me quemes así delante de los fans {player}, la próxima pago yo el café.",
      "Ok me descubriste {player}, pero el postre estaba increíble.",
      "Trato hecho {player}, mañana en calentamiento te demuestro quién manda."
    ],
    PICANTE: [
      "¡Apuesta aceptada {player}! Si me ganas el MVP te pago el asado completo.",
      "Me encanta ese pique sano {player}, mañana vamos a ver quién cierra el top frag.",
      "Guarda fuerzas para el rival {player}, que el 1v1 interno ya sabes cómo termina.",
      "Challenge accepted {player}, nos vemos en el servidor de práctica."
    ],
    DIRECTO: [
      "Anotado {player}, a romperla mañana.",
      "Claro que sí {player}, vamos con todo."
    ]
  },
  rival: {
    HUMILDE: [
      "Respeto mutuo {player}. Siempre da gusto competir contra alguien de tu nivel.",
      "Gracias {player}, ojalá nos volvamos a ver en una final de {phase}.",
      "Grande {player}, éxitos en lo que viene (menos cuando nos crucemos).",
      "Se valora mucho ese respeto {player}. ¡Nos vemos en la arena!"
    ],
    GRACIOSO: [
      "JAJAJA trato hecho {player}, afuera sale café pero adentro no te suelto el ángulo.",
      "No prometo dejar de flashear tu site {player}, pero el café va por mi cuenta.",
      "Qué crack {player}, la próxima hacemos un duo tranqui después del torneo.",
      "Jajaja justo esa ronda eco fue puro talento, admite {player}."
    ],
    PICANTE: [
      "Me gusta que tengas memoria {player}. En la revancha vamos a ver quién manda en {phase}.",
      "Anotado {player}, trae tus mejores strats porque en {club} estamos listos.",
      "Eso quería escuchar {player}. Que nos cruce la llave cuanto antes.",
      "Acepto el guante {player}, en el escenario se define todo."
    ],
    DIRECTO: [
      "Nos vemos en el mapa {player}, que gane el mejor.",
      "Mensaje recibido {player}, buena suerte en {phase}."
    ]
  },
  pro: {
    HUMILDE: [
      "¡Muchas gracias {player}! Éxitos también para ti esta temporada.",
      "Se agradece muchísimo el mensaje {player}, nos vemos por el circuito.",
      "Igualmente {player}, gran nivel vienen mostrando ustedes también.",
      "¡Abrazo grande {player}! Ojalá coincidamos en la próxima LAN."
    ],
    GRACIOSO: [
      "JAJAJA cuando quieras armamos duo nocturno {player}, avisa nomás.",
      "Te paso el crosshair si me enseñas ese lineup, {player}.",
      "Totalmente {player}, un buen café rinde más que 10 Deathmatch seguidos.",
      "Anotado para la próxima juntada en sede, {player}."
    ],
    PICANTE: [
      "¡Ojalá se dé ese cruce en {phase}, {player}! Sería un partidazo.",
      "Me gusta el desafío {player}, nos vemos cuando toque el escenario.",
      "Guarda esas ganas para la LAN {player}, va a estar buenísimo el duelo.",
      "Aceptado el reto deportivo {player}, que gane el más fino."
    ],
    DIRECTO: [
      "Nos vemos pronto en la liga {player}.",
      "Totalmente {player}, el servidor define todo."
    ]
  },
  media: {
    HUMILDE: [
      "¡Gracias por pasarte {player}! Todo el éxito para lo que sigue en {phase}.",
      "Un placer cubrir la temporada {player}, atentos a tu próximo mapa.",
      "Gracias por la buena onda {player}. ¡Nos vemos en la cobertura post-partido!",
      "Siempre un gusto leerte por acá, {player}."
    ],
    GRACIOSO: [
      "Prometemos elegir una mejor foto la próxima vez, {player}.",
      "Nuestras fuentes están bajo secreto profesional, {player}, pero aceptamos clips.",
      "Si nos mandas un ace esta semana te ponemos portada completa, {player}.",
      "El community manager agradece el elogio, {player}."
    ],
    PICANTE: [
      "Tomamos nota {player}, el servidor hablará en la próxima fecha.",
      "Veremos si los números te dan la razón en {phase}, {player}."
    ],
    DIRECTO: [
      "Respuesta clara {player}. Estaremos siguiendo de cerca tu próxima serie en {phase}.",
      "Anotado para el debate del escritorio, {player}. ¡A demostrarlo en el mapa!",
      "Sin vueltas, como debe ser. Nos vemos en el análisis post-partido, {player}.",
      "Veremos qué dice el marcador en la próxima jornada, {player}."
    ]
  }
};

export function generateAuthorBackReply(params: {
  post: InstaValPost;
  tone: InstaValReplyTone;
  playerUsername: string;
  career: LegendCareerState;
}): InstaValAuthorReplyData | null {
  const { post, tone, playerUsername, career } = params;
  const relation = resolvePostRelation(post);
  const seed = fnv1aHash(
    `${career.saveId || playerUsername}|backreply|${post.id}|${tone}`
  );

  // Determine who replies back
  let authorId = post.authorRef.playerId || makeStablePlayerId(post.authorRef.displayName);
  let authorHandle = post.authorRef.handle;
  let authorName = post.authorRef.displayName;

  if (relation === "self") {
    // On own post, tagged companion or a current teammate replies!
    if (post.ctx.companionName) {
      authorName = post.ctx.companionName;
      authorId = post.ctx.companionId || makeStablePlayerId(authorName);
      authorHandle = `@${authorName.toLowerCase().replace(/[^a-z0-9_]/g, "")}_vct`;
    } else if (!career.isFreeAgent && career.club.teammates.length > 0) {
      const tm = career.club.teammates[seed % career.club.teammates.length];
      authorName = tm.n;
      authorId = makeStablePlayerId(tm.n);
      authorHandle = `@${tm.n.toLowerCase().replace(/[^a-z0-9_]/g, "")}_vct`;
    } else {
      return null;
    }
  }

  const bank = BACK_REPLY_TEMPLATES[relation][tone] || BACK_REPLY_TEMPLATES[relation].HUMILDE;
  const variantIndex = seed % bank.length;
  const slots: Record<string, string> = {
    player: playerUsername,
    club: post.ctx.clubName || career.club.name || "el club",
    phase: post.ctx.phaseLabel || career.phase
  };

  return {
    authorId,
    authorHandle,
    authorName,
    authorRelation: relation,
    templateId: `back:${relation}:${tone}:${variantIndex}`,
    variantIndex,
    slots
  };
}

export function renderAuthorBackReplyText(reply: InstaValAuthorReplyData): string {
  const parts = reply.templateId.split(":");
  const rel = (parts[1] as InstaValAuthorRelation) || reply.authorRelation || "pro";
  const tone = (parts[2] as InstaValReplyTone) || "HUMILDE";
  const bank = BACK_REPLY_TEMPLATES[rel]?.[tone] || BACK_REPLY_TEMPLATES.pro.HUMILDE;
  const tpl = bank[Math.abs(reply.variantIndex) % bank.length] || bank[0];
  return fillSlots(tpl, reply.slots);
}

/* ═══════════════════════════════════════════════════════════════
   STATE MANAGEMENT & FEED GENERATION
═══════════════════════════════════════════════════════════════ */
export function createEmptyInstaValState(weekKey = "2027-0"): InstaValState {
  return {
    posts: [],
    likedIds: [],
    repliedIds: {},
    replyThreads: {},
    recentRepliesByAuthor: {},
    manualPosts: [],
    weeklyActions: {
      weekKey,
      likesRewarded: 0,
      repliesRewarded: 0,
      manualPostsRewarded: 0,
      postsGeneratedThisWeek: 0,
      recentTones: []
    }
  };
}

export function getInstaValWeekKey(career: Pick<LegendCareerState, "season" | "stepInSeason">): string {
  return `${career.season}-${career.stepInSeason}`;
}

function syncWeeklyWindow(state: InstaValState, weekKey: string): InstaValState {
  if (state.weeklyActions.weekKey === weekKey) {
    return {
      ...state,
      replyThreads: state.replyThreads || {},
      recentRepliesByAuthor: state.recentRepliesByAuthor || {},
      manualPosts: state.manualPosts || [],
      weeklyActions: {
        ...state.weeklyActions,
        manualPostsRewarded: state.weeklyActions.manualPostsRewarded ?? 0
      }
    };
  }
  return {
    ...state,
    replyThreads: state.replyThreads || {},
    recentRepliesByAuthor: state.recentRepliesByAuthor || {},
    manualPosts: state.manualPosts || [],
    weeklyActions: {
      weekKey,
      likesRewarded: 0,
      repliesRewarded: 0,
      manualPostsRewarded: 0,
      postsGeneratedThisWeek: 0,
      recentTones: state.weeklyActions.recentTones.slice(-2)
    }
  };
}

/**
 * Smart pruning: keep max 80 posts & max 60 reply threads, prioritizing engaged posts.
 */
export function pruneInstaValPosts(state: InstaValState): InstaValState {
  const maxPosts = BALANCE_CONFIG.storage.maxInstaValPosts;
  const maxThreads = BALANCE_CONFIG.storage.maxReplyThreads;
  const likedSet = new Set(state.likedIds);
  const repliedSet = new Set(Object.keys(state.repliedIds));

  const kept = [...state.posts];
  while (kept.length > maxPosts) {
    let dropIdx = -1;
    for (let i = kept.length - 1; i >= 0; i--) {
      if (!likedSet.has(kept[i].id) && !repliedSet.has(kept[i].id)) {
        dropIdx = i;
        break;
      }
    }
    if (dropIdx === -1) dropIdx = kept.length - 1;
    kept.splice(dropIdx, 1);
  }

  const keptIds = new Set(kept.map((p) => p.id));
  const nextLiked = state.likedIds.filter((id) => keptIds.has(id));
  const nextReplied: Record<string, InstaValReplyTone> = {};
  const nextThreads: Record<string, InstaValReplyThread> = {};

  let threadCount = 0;
  for (const p of kept) {
    if (state.repliedIds[p.id]) {
      nextReplied[p.id] = state.repliedIds[p.id];
    }
    if (state.replyThreads?.[p.id] && threadCount < maxThreads) {
      nextThreads[p.id] = state.replyThreads[p.id];
      threadCount += 1;
    }
  }

  return {
    ...state,
    posts: kept,
    likedIds: nextLiked,
    repliedIds: nextReplied,
    replyThreads: nextThreads,
    recentRepliesByAuthor: state.recentRepliesByAuthor || {},
    manualPosts: (state.manualPosts || []).slice(0, 30)
  };
}

function pickTemplate(
  kind: InstaValPostKind,
  preferredIds: string[],
  recentTemplateIds: Set<string>,
  seed: number
): PostTemplate {
  const candidates = POST_TEMPLATES.filter((t) => t.kind === kind);
  const preferredFresh = preferredIds
    .map((id) => candidates.find((c) => c.id === id))
    .filter((t): t is PostTemplate => Boolean(t && !recentTemplateIds.has(t.id)));
  if (preferredFresh.length > 0) return pickFrom(preferredFresh, seed);

  const anyFresh = candidates.filter((c) => !recentTemplateIds.has(c.id));
  if (anyFresh.length > 0) return pickFrom(anyFresh, seed);

  const preferredAny = preferredIds
    .map((id) => candidates.find((c) => c.id === id))
    .filter((t): t is PostTemplate => Boolean(t));
  if (preferredAny.length > 0) return pickFrom(preferredAny, seed);

  return candidates[0] || POST_TEMPLATES[0];
}

function pickRealProAuthor(
  seed: number,
  excludeClub?: string,
  rivalMap?: Record<string, { relation: "AMIGO" | "RIVAL"; intensity: number }>
): InstaValAuthorRef {
  const teamNames = TEAM_NAMES.filter((t) => t !== excludeClub);
  const chosenTeamName = teamNames[Math.abs(seed) % Math.max(1, teamNames.length)] || TEAM_NAMES[0];
  const players = DEFAULT_TEAMS[chosenTeamName] || [];
  const meta = TEAM_META[chosenTeamName];
  const chosenPlayer = players[Math.abs(seed >> 3) % Math.max(1, players.length)];
  const displayName = chosenPlayer?.n || `${chosenTeamName} Star`;
  const cleanHandle = displayName.toLowerCase().replace(/[^a-z0-9_]/g, "") || "vctpro";
  const playerId = makeStablePlayerId(displayName);
  const rivalEntry = rivalMap?.[playerId];
  const relation: InstaValAuthorRelation =
    rivalEntry && rivalEntry.relation === "RIVAL" && rivalEntry.intensity >= 25 ? "rival" : "pro";

  return {
    playerId,
    handle: `@${cleanHandle}_vct`,
    displayName,
    roleBadge: `${chosenTeamName} · ${relation === "rival" ? "RIVAL" : "PRO"}`,
    clubName: chosenTeamName,
    clubColor: meta?.color || "#94A3B8",
    isUser: false,
    isRealPro: true,
    authorRelation: relation
  };
}

function pickTeammateAuthor(career: LegendCareerState, seed: number): InstaValAuthorRef | null {
  if (career.isFreeAgent || career.club.teammates.length === 0) return null;
  const tm = career.club.teammates[Math.abs(seed) % career.club.teammates.length];
  const cleanHandle = tm.n.toLowerCase().replace(/[^a-z0-9_]/g, "") || "teammate";
  return {
    playerId: makeStablePlayerId(tm.n),
    handle: `@${cleanHandle}_vct`,
    displayName: tm.n,
    roleBadge: `${career.club.code} · COMPAÑERO`,
    clubName: career.club.name,
    clubColor: career.club.color,
    isUser: false,
    isRealPro: true,
    authorRelation: "teammate"
  };
}

export function buildUserAuthorRef(career: LegendCareerState): InstaValAuthorRef {
  const cleanHandle = career.player.username.toLowerCase().replace(/[^a-z0-9_]/g, "") || "legend";
  return {
    playerId: makeStablePlayerId(career.player.username),
    handle: `@${cleanHandle}`,
    displayName: career.player.username,
    roleBadge: career.isFreeAgent ? "AGENTE LIBRE" : `${career.club.code} · ${career.player.role.toUpperCase()}`,
    clubName: career.isFreeAgent ? undefined : career.club.name,
    clubColor: career.isFreeAgent ? undefined : career.club.color,
    isUser: true,
    isRealPro: false,
    authorRelation: "self"
  };
}

export function pushInstaValPost(
  state: InstaValState,
  params: {
    kind: InstaValPostKind;
    authorRef: InstaValAuthorRef;
    preferredTemplates: string[];
    ctx: InstaValPostContext;
    bypassWeeklyCap?: boolean;
    saveId?: string;
  }
): InstaValState {
  let next = syncWeeklyWindow(state, params.ctx.weekKey);
  if (!params.bypassWeeklyCap && next.weeklyActions.postsGeneratedThisWeek >= INSTAVAL_MAX_POSTS_PER_WEEK) {
    return next;
  }

  const frozenRelation: InstaValAuthorRelation =
    params.authorRef.authorRelation ||
    (params.authorRef.isUser ? "self" : params.authorRef.isRealPro ? "pro" : "media");

  const authorRef: InstaValAuthorRef = {
    ...params.authorRef,
    playerId: params.authorRef.playerId || makeStablePlayerId(params.authorRef.displayName),
    authorRelation: frozenRelation
  };

  const recent12 = new Set(next.posts.slice(0, INSTAVAL_ANTI_REPEAT_WINDOW).map((p) => p.templateId));
  const seed = fnv1aHash(
    `${params.saveId || "vct"}|${params.ctx.weekKey}|${authorRef.handle}|${params.kind}|${next.posts.length}|${params.ctx.opponentName || ""}|${params.ctx.companionName || ""}`
  );
  const template = pickTemplate(params.kind, params.preferredTemplates, recent12, seed);

  const baseLikes = Math.max(
    120,
    Math.round(
      (authorRef.isRealPro ? 2800 : 650 + (params.ctx.hype || 30) * 55) *
        (0.85 + ((seed % 35) / 100))
    )
  );

  const post: InstaValPost = {
    id: `iv-${params.ctx.weekKey}-${next.posts.length}-${seed.toString(36).slice(0, 5)}`,
    kind: params.kind,
    authorRef,
    authorRelation: frozenRelation,
    templateId: template.id,
    seed,
    ctx: params.ctx,
    baseLikes
  };

  next = {
    ...next,
    posts: [post, ...next.posts],
    weeklyActions: {
      ...next.weeklyActions,
      postsGeneratedThisWeek: next.weeklyActions.postsGeneratedThisWeek + 1
    }
  };

  return pruneInstaValPosts(next);
}

/**
 * Generates vibrant ambient posts:
 * - Teammate social hangouts (team dinners, padel, ranked duos)
 * - Rival / VCT Pro healthy social life (coffee with rivals, city walks, post-match)
 * - Venue travel & sports recaps
 * - Media / community posts
 */
export function generateAmbientProPost(career: LegendCareerState, state: InstaValState): InstaValState {
  const weekKey = getInstaValWeekKey(career);
  const saveId = career.saveId || career.player.username;
  const seed = fnv1aHash(`${saveId}|ambient|${weekKey}|${state.posts.length}`);
  const venues = getSeasonVenues(career.season);
  const isTravel =
    career.phase === "MASTERS_1" || career.phase === "MASTERS_2" || career.phase === "CHAMPIONS";
  const bucket = seed % 10;

  // 30%: Teammate social / private life post (if user has a team)
  if (bucket < 3 && !career.isFreeAgent && career.club.teammates.length > 0) {
    const tmAuthor = pickTeammateAuthor(career, seed);
    if (tmAuthor) {
      const otherTms = career.club.teammates.filter((t) => t.n !== tmAuthor.displayName);
      const companion =
        seed % 2 === 0
          ? career.player.username
          : otherTms[(seed >> 2) % Math.max(1, otherTms.length)]?.n || career.player.username;
      const city = isTravel ? venues.masters1.city : pickFrom(SOCIAL_CITIES, seed >> 3);
      return pushInstaValPost(state, {
        kind: "social",
        authorRef: tmAuthor,
        preferredTemplates: ["social_team_dinner", "social_padel_gym", "social_ranked_duo_night"],
        ctx: {
          season: career.season,
          phaseLabel: career.phase,
          weekKey,
          clubName: career.club.name,
          clubColor: career.club.color,
          companionName: companion,
          companionId: makeStablePlayerId(companion),
          city,
          activityTag: pickFrom(SOCIAL_ACTIVITIES, seed >> 4)
        },
        saveId
      });
    }
  }

  // 30%: Rival or VCT Pro healthy social hangout (coffee with rival, city walk, ranked duo)
  if (bucket < 6) {
    const proAuthor = pickRealProAuthor(seed, career.club.name, career.socialGraph?.proRivalries);
    const companionPro = pickRealProAuthor(seed + 17, proAuthor.clubName);
    const city = isTravel
      ? (career.phase === "CHAMPIONS" ? venues.champions.city : venues.masters1.city)
      : pickFrom(SOCIAL_CITIES, seed >> 2);
    return pushInstaValPost(state, {
      kind: "social",
      authorRef: proAuthor,
      preferredTemplates: ["social_rival_hangout", "social_city_walk", "social_ranked_duo_night", "social_team_dinner"],
      ctx: {
        season: career.season,
        phaseLabel: career.phase,
        weekKey,
        clubName: proAuthor.clubName,
        clubColor: proAuthor.clubColor,
        companionName: companionPro.displayName,
        companionId: companionPro.playerId,
        companionClub: companionPro.clubName,
        city,
        activityTag: pickFrom(SOCIAL_ACTIVITIES, seed >> 5)
      },
      saveId
    });
  }

  // 25%: Real pro sports or LAN travel update
  if (bucket < 8) {
    const proAuthor = pickRealProAuthor(seed, career.club.name, career.socialGraph?.proRivalries);
    if (isTravel) {
      const venue =
        career.phase === "CHAMPIONS"
          ? venues.champions
          : career.phase === "MASTERS_2"
            ? venues.masters2
            : venues.masters1;
      return pushInstaValPost(state, {
        kind: "travel",
        authorRef: proAuthor,
        preferredTemplates: ["travel_venue_arrival", "travel_media_day"],
        ctx: {
          season: career.season,
          phaseLabel: career.phase,
          weekKey,
          clubName: proAuthor.clubName,
          clubColor: proAuthor.clubColor,
          city: venue.city,
          arena: venue.arena
        },
        saveId
      });
    }
    const oppNames = TEAM_NAMES.filter((n) => n !== proAuthor.clubName);
    const oppName = oppNames[(seed >> 2) % Math.max(1, oppNames.length)] || "Sentinels";
    const won = seed % 3 !== 0;
    return pushInstaValPost(state, {
      kind: "match",
      authorRef: proAuthor,
      preferredTemplates: won ? ["match_win_mvp", "match_win_clutch", "match_pro_recap"] : ["match_loss_respect"],
      ctx: {
        season: career.season,
        phaseLabel: career.phase,
        weekKey,
        clubName: proAuthor.clubName,
        clubColor: proAuthor.clubColor,
        opponentName: oppName,
        scoreStr: won ? (seed % 2 === 0 ? "2-0" : "2-1") : "1-2",
        won,
        rating: won ? 1.18 : 0.94
      },
      saveId
    });
  }

  // 15%: Fictional media / community card
  const creator = pickFrom(FICTIONAL_CREATOR_AUTHORS, seed);
  return pushInstaValPost(state, {
    kind: "lifestyle",
    authorRef: creator,
    preferredTemplates: ["lifestyle_bootcamp"],
    ctx: {
      season: career.season,
      phaseLabel: career.phase,
      weekKey,
      clubName: career.club.name,
      clubColor: creator.clubColor
    },
    saveId
  });
}

/**
 * Seeds a lively 4-post initial feed for new careers or empty InstaVal saves.
 */
export function seedInitialInstaValFeed(career: LegendCareerState): InstaValState {
  const weekKey = getInstaValWeekKey(career);
  const saveId = career.saveId || career.player.username;
  let state = createEmptyInstaValState(weekKey);
  const venues = getSeasonVenues(career.season);
  const userAuthor = buildUserAuthorRef(career);

  // 1) User debut / bootcamp card
  state = pushInstaValPost(state, {
    kind: career.isFreeAgent ? "contract" : "lifestyle",
    authorRef: userAuthor,
    preferredTemplates: career.isFreeAgent ? ["contract_free_agent"] : ["lifestyle_bootcamp"],
    ctx: {
      season: career.season,
      phaseLabel: career.phase,
      weekKey,
      clubName: career.club.name,
      clubColor: career.club.color,
      agentName: career.player._agentPool[0] || "Jett",
      hype: career.player.hype
    },
    bypassWeeklyCap: true,
    saveId
  });

  // 2) Teammate social post (if on a team)
  const tm = pickTeammateAuthor(career, fnv1aHash(`${saveId}|seed_tm`));
  if (tm) {
    state = pushInstaValPost(state, {
      kind: "social",
      authorRef: tm,
      preferredTemplates: ["social_team_dinner"],
      ctx: {
        season: career.season,
        phaseLabel: career.phase,
        weekKey,
        clubName: career.club.name,
        clubColor: career.club.color,
        companionName: career.player.username,
        companionId: makeStablePlayerId(career.player.username),
        activityTag: "Cena de bienvenida del roster"
      },
      bypassWeeklyCap: true,
      saveId
    });
  }

  // 3) VCT pro social hangout
  const pro1 = pickRealProAuthor(fnv1aHash(`${saveId}|seed1|${career.season}`), career.club.name);
  const proFriend = pickRealProAuthor(fnv1aHash(`${saveId}|seed1b|${career.season}`), pro1.clubName);
  state = pushInstaValPost(state, {
    kind: "social",
    authorRef: pro1,
    preferredTemplates: ["social_rival_hangout", "social_city_walk"],
    ctx: {
      season: career.season,
      phaseLabel: career.phase,
      weekKey,
      clubName: pro1.clubName,
      clubColor: pro1.clubColor,
      companionName: proFriend.displayName,
      companionId: proFriend.playerId,
      city: venues.masters1.city,
      activityTag: "Café y duo nocturno"
    },
    bypassWeeklyCap: true,
    saveId
  });

  // 4) Second real pro match recap
  const pro2 = pickRealProAuthor(fnv1aHash(`${saveId}|seed2|${career.season}`), pro1.clubName);
  state = pushInstaValPost(state, {
    kind: "match",
    authorRef: pro2,
    preferredTemplates: ["match_pro_recap", "match_win_clutch"],
    ctx: {
      season: career.season,
      phaseLabel: career.phase,
      weekKey,
      clubName: pro2.clubName,
      clubColor: pro2.clubColor,
      opponentName: pro1.clubName || "Fnatic",
      scoreStr: "2-1",
      won: true,
      rating: 1.15
    },
    bypassWeeklyCap: true,
    saveId
  });

  return {
    ...state,
    weeklyActions: {
      ...state.weeklyActions,
      postsGeneratedThisWeek: 0
    }
  };
}

/**
 * Renders caption, graphic card headlines, and 2-3 deterministic fan comments.
 */
export function renderInstaValPost(
  post: InstaValPost,
  playerUsername: string
): RenderedInstaValPost {
  const tpl =
    POST_TEMPLATES.find((t) => t.id === post.templateId) ||
    POST_TEMPLATES.find((t) => t.kind === post.kind) ||
    POST_TEMPLATES[0];

  const c = post.ctx;
  const comments: RenderedInstaValComment[] = [];
  const usedHandles = new Set<string>();
  const nextHandle = (offset: number): string => {
    for (let i = 0; i < FICTIONAL_FAN_HANDLES.length; i++) {
      const h = FICTIONAL_FAN_HANDLES[(post.seed + offset + i) % FICTIONAL_FAN_HANDLES.length];
      if (!usedHandles.has(h)) {
        usedHandles.add(h);
        return h;
      }
    }
    return "@vct_viewer";
  };

  if (post.kind === "social") {
    if (c.manualCategory === "prematch_banter") {
      comments.push({
        handle: nextHandle(1),
        text: c.companionName
          ? `Ufff se prendió la previa contra ${c.companionName}, mañana no me pierdo ni el calentamiento.`
          : `Qué linda confianza antes de ${c.phaseLabel}, ojalá cumplan en el mapa.`,
        tag: "PREVIA"
      });
      comments.push({
        handle: nextHandle(4),
        text: "Esto le hacía falta a la liga, pique sano y show en el escenario.",
        tag: "HYPE"
      });
    } else if (c.manualCategory === "fan_thanks") {
      comments.push({
        handle: nextHandle(1),
        text: `Siempre bancando a ${post.authorRef.displayName}, a romperla toda esta temporada.`,
        tag: "APOYO"
      });
      comments.push({
        handle: nextHandle(5),
        text: "Se nota cuando un jugador aprecia a su comunidad, crack adentro y afuera.",
        tag: "COMUNIDAD"
      });
    } else {
      comments.push({
        handle: nextHandle(1),
        text: c.companionName
          ? `Qué dupla inesperada ${post.authorRef.displayName} + ${c.companionName}, el mejor contenido de la semana.`
          : `Qué buen ambiente en ${c.clubName || "el circuito"}, así se construye química de verdad.`,
        tag: "VIBRA"
      });
      comments.push({
        handle: nextHandle(4),
        text: c.city
          ? `Disfruten ${c.city} que después vienen semanas durísimas de torneo.`
          : "Merecidísimo descanso después de tanto scrim, igual mañana queremos clips.",
        tag: "FANS"
      });
      if (post.authorRef.isUser && (c.hype || 0) >= 60) {
        comments.push({
          handle: nextHandle(8),
          text: `${playerUsername} disfrutando la vida de estrella Tier 1, se lo ganó en el servidor.`,
          tag: "HYPE"
        });
      }
    }
  } else if (post.authorRef.isUser && post.kind === "match" && c.won === false && c.streamedRecently) {
    comments.push({
      handle: nextHandle(1),
      text: `Menos Twitch y más Deathmatch, ${playerUsername}... se notó el cansancio en el mapa decisivo.`,
      tag: "CRÍTICA"
    });
    comments.push({
      handle: nextHandle(4),
      text: "El stream estuvo buenísimo ayer pero hoy en el servidor faltó puntería. A reenfocar.",
      tag: "OPINIÓN"
    });
    comments.push({
      handle: nextHandle(7),
      text: "Igual se banca en las malas, la próxima serie vuelve el prime.",
      tag: "APOYO"
    });
  } else if (post.authorRef.isUser && post.kind === "match" && c.won && c.isMvp) {
    comments.push({
      handle: nextHandle(1),
      text: `${c.rating ? `${c.rating.toFixed(2)} de Rating` : "MVP absoluto"} con ${c.agentName || "ese agente"}, qué recital acaba de dar ${playerUsername}.`,
      tag: "ELOGIO"
    });
    comments.push({
      handle: nextHandle(3),
      text: "Que alguien le revise el crosshair porque hoy no falló ni un headshot.",
      tag: "MEME"
    });
    comments.push({
      handle: nextHandle(6),
      text: "Si mantiene este nivel todo el año va directo al All-Pro.",
      tag: "HYPE"
    });
  } else if (post.kind === "stream") {
    comments.push({
      handle: nextHandle(2),
      text: `Ese clip con ${c.agentName || "el main"} fue cine puro, el chat explotó.`,
      tag: "CLIP"
    });
    comments.push({
      handle: nextHandle(5),
      text:
        (c.hype || 0) >= 65
          ? "Contenido de Tier 1 y todavía rinde en torneo, el dueño de Twitch."
          : "Ojo con desvelarse antes de la jornada oficial, pero qué buen directo.",
      tag: "CHAT"
    });
  } else if (post.kind === "contract") {
    comments.push({
      handle: nextHandle(1),
      text:
        post.templateId === "contract_free_agent"
          ? `Alguien de Tier 1 que llame ya a ${playerUsername}, talento libre en el mercado.`
          : `Fichaje clave para ${c.clubName || "el roster"}. Con ganas de verlos debutar.`,
      tag: "MERCADO"
    });
    comments.push({
      handle: nextHandle(4),
      text:
        post.templateId === "contract_free_agent"
          ? "Agencia libre picante este off-season, ojalá caiga en un proyecto serio."
          : "Buen movimiento de la directiva, suma muchísimo en el servidor.",
      tag: "ANÁLISIS"
    });
  } else if (post.kind === "travel") {
    comments.push({
      handle: nextHandle(2),
      text: `${c.city || "Esta sede"} siempre tiene una hinchada increíble en LAN.`,
      tag: "SEDE"
    });
    comments.push({
      handle: nextHandle(5),
      text: `A romperla en ${c.arena || "la arena"}, se viene un torneo histórico.`,
      tag: "LAN"
    });
  } else {
    comments.push({
      handle: nextHandle(1),
      text: c.won
        ? "Qué bien se ve el equipo cuando entran las rotaciones limpias."
        : "Cabeza arriba, temporada larga todavía para remontar.",
      tag: "VCT"
    });
    comments.push({
      handle: nextHandle(4),
      text:
        (c.hype || 0) >= 70
          ? "Cada semana dando de qué hablar en el circuito."
          : "A seguir sumando horas de scrims, el nivel está altísimo este año.",
      tag: "COMUNIDAD"
    });
  }

  return {
    caption: c.customCaption ? c.customCaption : tpl.caption(c, post.authorRef),
    headline: tpl.headline(c, post.authorRef),
    subline: tpl.subline(c, post.authorRef),
    badgeText: tpl.badge(c),
    comments: comments.slice(0, 3)
  };
}

export function applyInstaValLike(
  state: InstaValState,
  postId: string,
  weekKey: string
): InstaValActionResult {
  const synced = syncWeeklyWindow(state, weekKey);
  const post = synced.posts.find((p) => p.id === postId);
  const zero = { hype: 0, reputation: 0, morale: 0, coachTrust: 0, conf: 0 };
  if (!post) {
    return { nextState: synced, rewarded: false, diminished: false, summary: "Post no encontrado.", deltas: zero };
  }

  const alreadyLiked = synced.likedIds.includes(postId);
  if (alreadyLiked) {
    return {
      nextState: {
        ...synced,
        likedIds: synced.likedIds.filter((id) => id !== postId)
      },
      rewarded: false,
      diminished: false,
      summary: "Like retirado.",
      deltas: zero
    };
  }

  const canReward =
    !post.authorRef.isUser &&
    synced.weeklyActions.likesRewarded < INSTAVAL_MAX_REWARDED_LIKES_PER_WEEK;

  const nextState: InstaValState = {
    ...synced,
    likedIds: [...synced.likedIds, postId],
    weeklyActions: {
      ...synced.weeklyActions,
      likesRewarded: synced.weeklyActions.likesRewarded + (canReward ? 1 : 0)
    }
  };

  const rel = resolvePostRelation(post);
  const socialActor =
    canReward && (rel === "teammate" || rel === "rival" || rel === "pro")
      ? {
          playerId: post.authorRef.playerId || makeStablePlayerId(post.authorRef.displayName),
          displayName: post.authorRef.displayName,
          clubName: post.authorRef.clubName || "VCT",
          isTeammate: rel === "teammate",
          relationHint: "AMIGO" as const,
          delta: 1,
          reason: `Like en InstaVal al post de ${post.authorRef.displayName}.`
        }
      : undefined;

  return {
    nextState,
    rewarded: canReward,
    diminished: false,
    summary: canReward
      ? `Like a ${post.authorRef.displayName} (+${BALANCE_CONFIG.instaVal.likeHypeDelta} Hype · ${nextState.weeklyActions.likesRewarded}/${INSTAVAL_MAX_REWARDED_LIKES_PER_WEEK} sem).`
      : "Like registrado (cosmético).",
    deltas: { ...zero, hype: canReward ? BALANCE_CONFIG.instaVal.likeHypeDelta : 0 },
    socialActor
  };
}

export function applyInstaValReply(params: {
  state: InstaValState;
  postId: string;
  tone: InstaValReplyTone;
  variantIndex: number;
  weekKey: string;
  career: LegendCareerState;
}): InstaValActionResult {
  const { state, postId, tone, variantIndex, weekKey, career } = params;
  const synced = syncWeeklyWindow(state, weekKey);
  const post = synced.posts.find((p) => p.id === postId);
  const zero = { hype: 0, reputation: 0, morale: 0, coachTrust: 0, conf: 0 };

  if (!post) {
    return { nextState: synced, rewarded: false, diminished: false, summary: "Post no encontrado.", deltas: zero };
  }
  if (synced.repliedIds[postId]) {
    return { nextState: synced, rewarded: false, diminished: false, summary: "Ya respondiste este post.", deltas: zero };
  }

  const relation = resolvePostRelation(post);
  const authorKey = `${post.authorRef.playerId || makeStablePlayerId(post.authorRef.displayName)}|${tone}`;
  const recentForAuthor = synced.recentRepliesByAuthor?.[authorKey] || [];
  const preview = buildReplyPreview({
    post,
    tone,
    variantIndex,
    playerUsername: career.player.username,
    recentUsedIds: recentForAuthor,
    saveId: career.saveId || career.player.username
  });
  const effectiveTone = preview.tone;

  const canReward = synced.weeklyActions.repliesRewarded < INSTAVAL_MAX_REWARDED_REPLIES_PER_WEEK;
  const recent = synced.weeklyActions.recentTones;
  const isThirdSameTone =
    recent.length >= BALANCE_CONFIG.instaVal.sameToneDiminishAfter &&
    recent[recent.length - 1] === effectiveTone &&
    recent[recent.length - 2] === effectiveTone;
  const mult = isThirdSameTone ? BALANCE_CONFIG.instaVal.sameToneDiminishMult : 1;
  const scale = (v: number) => (v === 0 ? 0 : Math.sign(v) * Math.max(1, Math.round(Math.abs(v) * mult)));

  let deltas = { ...zero };
  if (canReward) {
    if (effectiveTone === "HUMILDE") {
      deltas = {
        hype: 0,
        reputation: scale(post.ctx.isMvp || post.ctx.won ? 3 : 2),
        morale: scale(2),
        coachTrust: scale(1),
        conf: 0
      };
    } else if (effectiveTone === "GRACIOSO") {
      deltas = {
        hype: scale(post.kind === "stream" || post.kind === "social" || (post.ctx.hype || 0) >= 60 ? 4 : 3),
        reputation: scale(2),
        morale: scale(2),
        coachTrust: 0,
        conf: 0
      };
    } else if (effectiveTone === "DIRECTO") {
      deltas = {
        hype: scale(3),
        reputation: scale(1),
        morale: 0,
        coachTrust: 0,
        conf: scale(2)
      };
    } else {
      // PICANTE
      const lostMatch = post.kind === "match" && post.ctx.won === false && relation === "self";
      deltas = {
        hype: scale(post.ctx.won || post.ctx.isMvp ? 6 : 4),
        reputation: lostMatch ? -3 : relation === "teammate" ? 1 : post.kind === "match" ? 0 : -1,
        morale: relation === "teammate" ? scale(2) : 0,
        coachTrust: lostMatch ? -1 : 0,
        conf: lostMatch ? 0 : scale(2)
      };
    }
  }

  const authorReply = generateAuthorBackReply({
    post,
    tone: effectiveTone,
    playerUsername: career.player.username,
    career
  });

  const thread: InstaValReplyThread = {
    tone: effectiveTone,
    templateId: preview.templateId,
    variantIndex: preview.variantIndex,
    slots: preview.slots,
    seed: post.seed,
    authorReply
  };

  const nextRecentByAuthor: Record<string, string[]> = {
    ...(synced.recentRepliesByAuthor || {}),
    [authorKey]: [...recentForAuthor, preview.templateId].slice(
      -BALANCE_CONFIG.storage.maxRecentRepliesPerAuthor
    )
  };

  const nextState = pruneInstaValPosts({
    ...synced,
    repliedIds: { ...synced.repliedIds, [postId]: effectiveTone },
    replyThreads: { ...(synced.replyThreads || {}), [postId]: thread },
    recentRepliesByAuthor: nextRecentByAuthor,
    weeklyActions: {
      ...synced.weeklyActions,
      repliesRewarded: synced.weeklyActions.repliesRewarded + (canReward ? 1 : 0),
      recentTones: [...recent, effectiveTone].slice(-3)
    }
  });

  // Determine social bond/rivalry delta
  let socialActor: InstaValActionResult["socialActor"] = undefined;
  if (relation === "teammate") {
    socialActor = {
      playerId: post.authorRef.playerId || makeStablePlayerId(post.authorRef.displayName),
      displayName: post.authorRef.displayName,
      clubName: post.authorRef.clubName || career.club.name,
      isTeammate: true,
      relationHint: "AMIGO",
      delta: effectiveTone === "HUMILDE" ? 4 : 3,
      reason: `Interacción (${effectiveTone.toLowerCase()}) con ${post.authorRef.displayName} en InstaVal.`
    };
  } else if (relation === "rival" || relation === "pro") {
    const isSpicy = effectiveTone === "PICANTE";
    socialActor = {
      playerId: post.authorRef.playerId || makeStablePlayerId(post.authorRef.displayName),
      displayName: post.authorRef.displayName,
      clubName: post.authorRef.clubName || "VCT",
      isTeammate: false,
      relationHint: isSpicy ? "RIVAL" : "AMIGO",
      delta: isSpicy ? 5 : 3,
      reason: isSpicy
        ? `Cruce picante en InstaVal con ${post.authorRef.displayName}.`
        : `Buena onda en InstaVal con ${post.authorRef.displayName}.`
    };
  } else if (relation === "self" && authorReply && authorReply.authorName) {
    const isTm = career.club.teammates.some((t) => makeStablePlayerId(t.n) === authorReply.authorId);
    if (isTm) {
      socialActor = {
        playerId: authorReply.authorId,
        displayName: authorReply.authorName,
        clubName: career.club.name,
        isTeammate: true,
        relationHint: "AMIGO",
        delta: 2,
        reason: `${authorReply.authorName} comentó en tu hilo de InstaVal.`
      };
    }
  }

  const parts: string[] = [];
  if (deltas.hype) parts.push(`${deltas.hype > 0 ? "+" : ""}${deltas.hype} Hype`);
  if (deltas.reputation) parts.push(`${deltas.reputation > 0 ? "+" : ""}${deltas.reputation} Rep`);
  if (deltas.morale) parts.push(`${deltas.morale > 0 ? "+" : ""}${deltas.morale} Moral`);
  if (deltas.coachTrust) parts.push(`${deltas.coachTrust > 0 ? "+" : ""}${deltas.coachTrust} Coach`);
  if (deltas.conf) parts.push(`${deltas.conf > 0 ? "+" : ""}${deltas.conf} Conf`);

  const summary = canReward
    ? `Respuesta ${effectiveTone} publicada (${parts.join(", ")})${isThirdSameTone ? " · Efecto al 50% por repetir tono" : ""}.`
    : `Respuesta ${effectiveTone} publicada (cosmética — tope de ${INSTAVAL_MAX_REWARDED_REPLIES_PER_WEEK}/sem alcanzado).`;

  return {
    nextState,
    rewarded: canReward,
    diminished: canReward && isThirdSameTone,
    summary,
    deltas,
    socialActor
  };
}

export const MANUAL_POST_CATEGORIES: ReadonlyArray<{
  id: InstaValManualPostCategory;
  label: string;
  defaultCaption: string;
  templateId: string;
  allowsTag: boolean;
}> = [
  {
    id: "team_outing",
    label: "Salida / Cena con equipo",
    defaultCaption: "Gran cena con la gente del equipo para despejar después de tantos scrims. Química al 100%.",
    templateId: "social_team_dinner",
    allowsTag: true
  },
  {
    id: "pro_hangout",
    label: "Juntada / Duo con pro",
    defaultCaption: "Café, charla y un par de ranked nocturnas. Rivales en el escenario, buena onda afuera.",
    templateId: "social_rival_hangout",
    allowsTag: true
  },
  {
    id: "prematch_banter",
    label: "Banter pre-partido",
    defaultCaption: "Semana afilada de entrenamiento. Que preparen sus mejores strats porque llegamos con todo.",
    templateId: "social_manual_banter",
    allowsTag: true
  },
  {
    id: "day_off",
    label: "Día libre / Lifestyle",
    defaultCaption: "Tarde tranquila fuera del servidor para recargar pilas. Mañana volvemos con todo al mapa.",
    templateId: "social_city_walk",
    allowsTag: false
  },
  {
    id: "fan_thanks",
    label: "Mensaje a los fans",
    defaultCaption: "Gracias a todos los que bancan en cada transmisión y cada semana del circuito.",
    templateId: "social_manual_fans",
    allowsTag: false
  }
];

export function createManualInstaValPost(params: {
  career: LegendCareerState;
  state: InstaValState;
  category: InstaValManualPostCategory;
  caption: string;
  tagged?: {
    playerId: string;
    displayName: string;
    clubName: string;
    isTeammate: boolean;
  } | null;
}): { ok: true; result: InstaValActionResult } | { ok: false; error: string } {
  const { career, state, category, caption, tagged } = params;
  const cleaned = sanitizeCaptionInput(caption);
  if (cleaned.length < 4) {
    return { ok: false, error: "Escribe al menos 4 caracteres para publicar tu post." };
  }
  if (cleaned.length > BALANCE_CONFIG.storage.maxManualCaptionLength) {
    return {
      ok: false,
      error: `El texto supera el límite de ${BALANCE_CONFIG.storage.maxManualCaptionLength} caracteres.`
    };
  }

  const weekKey = getInstaValWeekKey(career);
  const synced = syncWeeklyWindow(state, weekKey);
  const catMeta =
    MANUAL_POST_CATEGORIES.find((c) => c.id === category) || MANUAL_POST_CATEGORIES[0];

  const userAuthor = buildUserAuthorRef(career);
  const canReward =
    (synced.weeklyActions.manualPostsRewarded ?? 0) < INSTAVAL_MAX_REWARDED_MANUAL_POSTS_PER_WEEK;

  const afterPost = pushInstaValPost(synced, {
    kind: "social",
    authorRef: userAuthor,
    preferredTemplates: [catMeta.templateId],
    ctx: {
      season: career.season,
      phaseLabel: career.phase,
      weekKey,
      clubName: career.isFreeAgent ? undefined : career.club.name,
      clubColor: career.isFreeAgent ? undefined : career.club.color,
      agentName: career.player._agentPool?.[0],
      hype: career.player.hype,
      companionName: tagged?.displayName,
      companionId: tagged?.playerId,
      companionClub: tagged?.clubName,
      manualCategory: category,
      customCaption: cleaned,
      activityTag: catMeta.label
    },
    bypassWeeklyCap: true,
    saveId: career.saveId || career.player.username
  });

  const createdPost = afterPost.posts[0];
  const nextManuals = [
    {
      id: createdPost.id,
      category,
      customCaption: cleaned,
      taggedPlayerId: tagged?.playerId,
      weekKey
    },
    ...(afterPost.manualPosts || [])
  ].slice(0, 30);

  // If someone was tagged, seed an immediate organic reply in replyThreads under their handle!
  let nextThreads = { ...(afterPost.replyThreads || {}) };
  if (tagged && createdPost) {
    const toneHint: InstaValReplyTone =
      category === "prematch_banter" ? "PICANTE" : category === "pro_hangout" ? "GRACIOSO" : "HUMILDE";
    const backRel: InstaValAuthorRelation = tagged.isTeammate
      ? "teammate"
      : category === "prematch_banter"
        ? "rival"
        : "pro";
    const bank = BACK_REPLY_TEMPLATES[backRel][toneHint] || BACK_REPLY_TEMPLATES[backRel].HUMILDE;
    const vIdx = fnv1aHash(`${career.saveId || career.player.username}|tag|${createdPost.id}`) % bank.length;
    const taggedReply: InstaValAuthorReplyData = {
      authorId: tagged.playerId,
      authorHandle: `@${tagged.displayName.toLowerCase().replace(/[^a-z0-9_]/g, "")}_vct`,
      authorName: tagged.displayName,
      authorRelation: backRel,
      templateId: `back:${backRel}:${toneHint}:${vIdx}`,
      variantIndex: vIdx,
      slots: {
        player: career.player.username,
        club: tagged.clubName || career.club.name,
        phase: career.phase
      }
    };
    nextThreads[createdPost.id] = {
      tone: toneHint,
      templateId: "manual_tag_trigger",
      variantIndex: 0,
      slots: {},
      seed: createdPost.seed,
      authorReply: taggedReply
    };
  }

  const nextState: InstaValState = pruneInstaValPosts({
    ...afterPost,
    replyThreads: nextThreads,
    manualPosts: nextManuals,
    weeklyActions: {
      ...afterPost.weeklyActions,
      manualPostsRewarded:
        (afterPost.weeklyActions.manualPostsRewarded ?? 0) + (canReward ? 1 : 0)
    }
  });

  const deltas = canReward
    ? {
        hype: category === "prematch_banter" ? 4 : BALANCE_CONFIG.instaVal.manualPostHypeDelta,
        reputation: category === "fan_thanks" ? 2 : BALANCE_CONFIG.instaVal.manualPostRepDelta,
        morale: category === "day_off" || category === "team_outing" ? 2 : BALANCE_CONFIG.instaVal.manualPostMoraleDelta,
        coachTrust: 0,
        conf: category === "prematch_banter" ? 1 : 0
      }
    : { hype: 0, reputation: 0, morale: 0, coachTrust: 0, conf: 0 };

  const socialActor = tagged
    ? {
        playerId: tagged.playerId,
        displayName: tagged.displayName,
        clubName: tagged.clubName,
        isTeammate: tagged.isTeammate,
        relationHint: (category === "prematch_banter" && !tagged.isTeammate ? "RIVAL" : "AMIGO") as "AMIGO" | "RIVAL",
        delta: tagged.isTeammate ? 4 : 4,
        reason: `Etiquetaste a ${tagged.displayName} en tu post (${catMeta.label}).`
      }
    : undefined;

  return {
    ok: true,
    result: {
      nextState,
      rewarded: canReward,
      diminished: false,
      summary: canReward
        ? `Post publicado en InstaVal (+${deltas.hype} Hype, +${deltas.reputation} Rep).`
        : "Post publicado en InstaVal (cosmético — tope de 1 post recompensado/sem).",
      deltas,
      socialActor
    }
  };
}

/**
 * Legacy helper kept for backward compatibility if any external caller invokes it.
 */
export function getReplyPreviewText(
  tone: InstaValReplyTone,
  post: InstaValPost,
  playerUsername = "Jugador",
  variantIndex = 0
): string {
  return buildReplyPreview({
    post,
    tone,
    variantIndex,
    playerUsername
  }).text;
}

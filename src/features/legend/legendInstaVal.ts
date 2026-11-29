import { getSeasonVenues } from "../../core/index.ts";
import { DEFAULT_TEAMS, TEAM_META, TEAM_NAMES } from "../../data/officialData.ts";
import type {
  InstaValAuthorRef,
  InstaValPost,
  InstaValPostContext,
  InstaValPostKind,
  InstaValReplyTone,
  InstaValState,
  LegendCareerState
} from "./types.ts";

/**
 * InstaVal — Deterministic in-game social feed for Legend Mode (Plan v2).
 *
 * Strict D2 Moderation Rule:
 * - Real pro players from BASE_TEAMS ONLY post sports, venue travel, and respectful post-match updates.
 * - Personal life (bootcamps, days off), spicy banter, and fan critiques come ONLY from
 *   the user's character and fictional handles.
 */

export const INSTAVAL_MAX_POSTS = 36;
export const INSTAVAL_MAX_POSTS_PER_WEEK = 4;
export const INSTAVAL_MAX_REWARDED_LIKES_PER_WEEK = 3;
export const INSTAVAL_MAX_REWARDED_REPLIES_PER_WEEK = 2;
export const INSTAVAL_ANTI_REPEAT_WINDOW = 12;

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
}

interface PostTemplate {
  id: string;
  kind: InstaValPostKind;
  allowRealPro: boolean;
  badge: (ctx: InstaValPostContext) => string;
  headline: (ctx: InstaValPostContext, author: InstaValAuthorRef) => string;
  subline: (ctx: InstaValPostContext, author: InstaValAuthorRef) => string;
  caption: (ctx: InstaValPostContext, author: InstaValAuthorRef) => string;
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickFrom<T>(arr: readonly T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

const POST_TEMPLATES: readonly PostTemplate[] = [
  // ---- MATCH (User & Real Pro safe sports updates) ----
  {
    id: "match_win_mvp",
    kind: "match",
    allowRealPro: true,
    badge: (c) => (c.isMvp ? "MVP DE LA SERIE" : "VICTORIA OFICIAL"),
    headline: (c) => `${c.scoreStr || "2-0"} vs ${c.opponentName || "Rival"}`,
    subline: (c) =>
      `${c.phaseLabel} · ${c.rating ? `${c.rating.toFixed(2)} R2.0` : "Serie cerrada"}${c.acs ? ` · ${c.acs} ACS` : ""}`,
    caption: (c, a) =>
      a.isRealPro
        ? `Gran victoria ${c.scoreStr || "2-0"} frente a ${c.opponentName || "un rival durísimo"} en ${c.phaseLabel}. GGs y seguimos enfocados en el siguiente cruce.`
        : `Cerramos ${c.scoreStr || "2-0"} ante ${c.opponentName || "el rival"} en ${c.phaseLabel}${c.isMvp ? " con MVP incluido" : ""}. ${c.kdStr ? `Tarjeta de ${c.kdStr}` : "Trabajo de todo el quinteto"} y la mira ya en el próximo mapa.`
  },
  {
    id: "match_win_clutch",
    kind: "match",
    allowRealPro: true,
    badge: () => "SERIE DE INFARTO",
    headline: (c) => `GGs ${c.opponentName || "Rival"} · ${c.scoreStr || "2-1"}`,
    subline: (c) => `${c.phaseLabel}${c.agentName ? ` · ${c.agentName}` : ""}`,
    caption: (c, a) =>
      a.isRealPro
        ? `Partidazo contra ${c.opponentName || "el rival"} (${c.scoreStr || "2-1"}). Respeto total al rival, toca revisar VODs y ajustar detalles.`
        : `Qué serie sufrida contra ${c.opponentName || "el rival"} (${c.scoreStr || "2-1"}). Cada ronda contó en ${c.phaseLabel}. Gracias a los que bancaron hasta el final.`
  },
  {
    id: "match_loss_respect",
    kind: "match",
    allowRealPro: true,
    badge: () => "POST-PARTIDO",
    headline: (c) => `Caída ${c.scoreStr || "0-2"} vs ${c.opponentName || "Rival"}`,
    subline: (c) => `${c.phaseLabel}${c.rating ? ` · ${c.rating.toFixed(2)} R2.0` : ""}`,
    caption: (c, a) =>
      a.isRealPro
        ? `No salió como queríamos hoy ante ${c.opponentName || "el rival"} (${c.scoreStr || "0-2"}). GGs a ellos, toca entrenar más fuerte esta semana.`
        : `Dura derrota ${c.scoreStr || "0-2"} frente a ${c.opponentName || "el rival"}. Sin excusas: mañana volvemos al servidor y a pulir errores.`
  },
  {
    id: "match_pro_recap",
    kind: "match",
    allowRealPro: true,
    badge: () => "VCT MATCHDAY",
    headline: (c, a) => `${a.clubName || "VCT"} en ritmo de torneo`,
    subline: (c) => `${c.phaseLabel} · Temporada ${c.season}`,
    caption: (c, a) =>
      `Jornada intensa en ${c.phaseLabel} con ${a.clubName || "el equipo"}. Gran ambiente en la arena y mucho nivel en la liga este año.`
  },

  // ---- TRAVEL (User & Real Pro safe venue updates) ----
  {
    id: "travel_venue_arrival",
    kind: "travel",
    allowRealPro: true,
    badge: (c) => (c.city ? `LAN · ${c.city.toUpperCase()}` : "VIAJE INTERNACIONAL"),
    headline: (c) => `Aterrizamos en ${c.city || "la sede LAN"}`,
    subline: (c) => `${c.arena || "Arena VCT"} · ${c.phaseLabel}`,
    caption: (c, a) =>
      a.isRealPro
        ? `Ya instalados en ${c.city || "la sede"} para disputar ${c.phaseLabel} en ${c.arena || "la arena oficial"}. Con ganas de escuchar al público.`
        : `¡Llegamos a ${c.city || "la sede LAN"}! Primera visita a ${c.arena || "la arena"} antes de arrancar ${c.phaseLabel}. Se siente la presión del escenario.`
  },
  {
    id: "travel_media_day",
    kind: "travel",
    allowRealPro: true,
    badge: () => "MEDIA DAY VCT",
    headline: (c) => `${c.arena || "Escenario LAN"} · Todo listo`,
    subline: (c) => `${c.city || "Sede VCT"} · T${c.season}`,
    caption: (c) =>
      `Media day terminado en ${c.city || "la sede"}. Luces, cámaras y mañana se compite de verdad en ${c.arena || "el escenario principal"}.`
  },

  // ---- CONTRACT (User & Real Pro safe roster/contract news) ----
  {
    id: "contract_signed",
    kind: "contract",
    allowRealPro: true,
    badge: () => "NUEVO CONTRATO",
    headline: (c) => `Oficial: ${c.clubName || "Nuevo Club"}`,
    subline: (c) =>
      `${c.contractSeasons ? `${c.contractSeasons} Temp.` : "Nueva etapa"} · Temporada ${c.season}`,
    caption: (c, a) =>
      a.isRealPro
        ? `Ilusionado con el proyecto de ${c.clubName || "el club"} para esta temporada. A dejarlo todo en el servidor.`
        : `¡Firmado! Nuevo capítulo defendiendo a ${c.clubName || "mi nuevo equipo"}${c.contractSeasons ? ` por ${c.contractSeasons} temporada(s)` : ""}. Gracias por la confianza.`
  },
  {
    id: "contract_renewed",
    kind: "contract",
    allowRealPro: true,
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
    allowRealPro: false,
    badge: () => "AGENTE LIBRE",
    headline: () => "LFT · Escuchando ofertas",
    subline: (c) => `Off-Season T${c.season} · Disponible para Tryouts`,
    caption: (c) =>
      `Termina mi ciclo en ${c.clubName || "mi último club"}. Agradecido por lo vivido, ahora paso a Agencia Libre (LFT) y listo para demostrar en tryouts.`
  },

  // ---- STREAM (User & fictional creators ONLY, never real pros) ----
  {
    id: "stream_watchparty",
    kind: "stream",
    allowRealPro: false,
    badge: () => "WATCHPARTY EN VIVO",
    headline: (c) => `${c.viewers ? `${c.viewers.toLocaleString("es-ES")} viewers` : "Directo viral"} en Watchparty`,
    subline: (c) => `${c.phaseLabel} · Comunidad encendida`,
    caption: (c) =>
      `Qué locura de watchparty hoy analizando ${c.phaseLabel}${c.viewers ? ` con pico de ${c.viewers.toLocaleString("es-ES")} personas` : ""}. El chat no perdonó una sola jugada.`
  },
  {
    id: "stream_ranked_clip",
    kind: "stream",
    allowRealPro: false,
    badge: () => "CLIP DE RANKED",
    headline: (c) => `Ace en Radiante con ${c.agentName || "Jett"}`,
    subline: (c) => `${c.viewers ? `${c.viewers.toLocaleString("es-ES")} en directo` : "Grind nocturno"}`,
    caption: (c) =>
      `Sesión intensa de Ranked en stream con ${c.agentName || "mi main"}. Ese clutch 1v4 ya está dando vueltas por todos los clips.`
  },
  {
    id: "stream_chill_qa",
    kind: "stream",
    allowRealPro: false,
    badge: () => "CHARLA & Q&A",
    headline: () => "Noche de Q&A con el chat",
    subline: (c) => `${c.viewers ? `${c.viewers.toLocaleString("es-ES")} conectados` : "Directo relajado"}`,
    caption: () =>
      `Gracias por pasarse por el stream de preguntas y respuestas. Me despeja muchísimo charlar con ustedes entre semana de scrims.`
  },

  // ---- LIFESTYLE (User & fictional ONLY — NEVER real pros per D2) ----
  {
    id: "lifestyle_bootcamp",
    kind: "lifestyle",
    allowRealPro: false,
    badge: () => "BOOTCAMP",
    headline: (c) => `Doble turno de scrims · ${c.clubName || "Equipo"}`,
    subline: (c) => `${c.phaseLabel} · Modo enfoque total`,
    caption: () =>
      `10 horas de oficina entre scrims, lineups y revisión de VODs. Café, teclado nuevo y cero distracciones esta semana.`
  },
  {
    id: "lifestyle_upgrade",
    kind: "lifestyle",
    allowRealPro: false,
    badge: () => "VIDA PRO",
    headline: (c) => c.customTag || "Subiendo de nivel fuera del servidor",
    subline: (c) => `Temporada ${c.season} · Inversión personal`,
    caption: (c) =>
      `Nuevo paso fuera del servidor (${c.customTag || "mejora de entorno"}). Cuidar los detalles diarios también suma rondas en LAN.`
  },
  {
    id: "lifestyle_recovery",
    kind: "lifestyle",
    allowRealPro: false,
    badge: () => "RECUPERACIÓN",
    headline: () => "Fisio, descanso y streams tranquilos",
    subline: (c) => `${c.phaseLabel} · Volviendo al 100%`,
    caption: () =>
      `Toca bajar revoluciones y respetar la recuperación médica. Aprovecho para ver partidas con el chat y volver más fuerte.`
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
  "@mid_lurk_king"
] as const;

const FICTIONAL_CREATOR_AUTHORS: readonly InstaValAuthorRef[] = [
  {
    handle: "@vct_desk_daily",
    displayName: "VCT Desk Daily",
    roleBadge: "MEDIA FICTICIA",
    clubColor: "#38BDF8",
    isUser: false,
    isRealPro: false
  },
  {
    handle: "@scrimbux_insider",
    displayName: "ScrimBux Insider",
    roleBadge: "COMUNIDAD",
    clubColor: "#A78BFA",
    isUser: false,
    isRealPro: false
  },
  {
    handle: "@radiant_clips_hq",
    displayName: "Radiant Clips HQ",
    roleBadge: "CLIPS",
    clubColor: "#F59E0B",
    isUser: false,
    isRealPro: false
  }
];

export function createEmptyInstaValState(weekKey = "2027-0"): InstaValState {
  return {
    posts: [],
    likedIds: [],
    repliedIds: {},
    weeklyActions: {
      weekKey,
      likesRewarded: 0,
      repliesRewarded: 0,
      postsGeneratedThisWeek: 0,
      recentTones: []
    }
  };
}

export function getInstaValWeekKey(career: Pick<LegendCareerState, "season" | "stepInSeason">): string {
  return `${career.season}-${career.stepInSeason}`;
}

function syncWeeklyWindow(state: InstaValState, weekKey: string): InstaValState {
  if (state.weeklyActions.weekKey === weekKey) return state;
  return {
    ...state,
    weeklyActions: {
      weekKey,
      likesRewarded: 0,
      repliesRewarded: 0,
      postsGeneratedThisWeek: 0,
      recentTones: state.weeklyActions.recentTones.slice(-2)
    }
  };
}

/**
 * Smart pruning: keep max 36 posts, prioritizing posts the user liked or replied to
 * when trimming oldest entries.
 */
export function pruneInstaValPosts(state: InstaValState): InstaValState {
  if (state.posts.length <= INSTAVAL_MAX_POSTS) return state;
  const likedSet = new Set(state.likedIds);
  const repliedSet = new Set(Object.keys(state.repliedIds));

  // Newest posts sit at index 0; drop oldest unengaged posts first
  const kept = [...state.posts];
  while (kept.length > INSTAVAL_MAX_POSTS) {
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
  for (const [k, v] of Object.entries(state.repliedIds)) {
    if (keptIds.has(k)) nextReplied[k] = v;
  }

  return {
    ...state,
    posts: kept,
    likedIds: nextLiked,
    repliedIds: nextReplied
  };
}

function pickTemplate(
  kind: InstaValPostKind,
  isRealPro: boolean,
  preferredIds: string[],
  recentTemplateIds: Set<string>,
  seed: number
): PostTemplate {
  const candidates = POST_TEMPLATES.filter(
    (t) => t.kind === kind && (!isRealPro || t.allowRealPro)
  );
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

function pickRealProAuthor(seed: number, excludeClub?: string): InstaValAuthorRef {
  const teamNames = TEAM_NAMES.filter((t) => t !== excludeClub);
  const chosenTeamName = teamNames[Math.abs(seed) % Math.max(1, teamNames.length)] || TEAM_NAMES[0];
  const players = DEFAULT_TEAMS[chosenTeamName] || [];
  const meta = TEAM_META[chosenTeamName];
  const chosenPlayer = players[Math.abs(seed >> 3) % Math.max(1, players.length)];
  const displayName = chosenPlayer?.n || `${chosenTeamName} Star`;
  const cleanHandle = displayName.toLowerCase().replace(/[^a-z0-9_]/g, "") || "vctpro";

  return {
    handle: `@${cleanHandle}_vct`,
    displayName,
    roleBadge: `${chosenTeamName} · PRO`,
    clubName: chosenTeamName,
    clubColor: meta?.color || "#94A3B8",
    isUser: false,
    isRealPro: true
  };
}

export function buildUserAuthorRef(career: LegendCareerState): InstaValAuthorRef {
  const cleanHandle = career.player.username.toLowerCase().replace(/[^a-z0-9_]/g, "") || "legend";
  return {
    handle: `@${cleanHandle}`,
    displayName: career.player.username,
    roleBadge: career.isFreeAgent ? "AGENTE LIBRE" : `${career.club.code} · ${career.player.role.toUpperCase()}`,
    clubName: career.isFreeAgent ? undefined : career.club.name,
    clubColor: career.isFreeAgent ? undefined : career.club.color,
    isUser: true,
    isRealPro: false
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
  }
): InstaValState {
  let next = syncWeeklyWindow(state, params.ctx.weekKey);
  if (!params.bypassWeeklyCap && next.weeklyActions.postsGeneratedThisWeek >= INSTAVAL_MAX_POSTS_PER_WEEK) {
    return next;
  }

  // Enforce D2: real pros can NEVER post stream or lifestyle content
  if (params.authorRef.isRealPro && (params.kind === "stream" || params.kind === "lifestyle")) {
    return next;
  }

  const recent12 = new Set(next.posts.slice(0, INSTAVAL_ANTI_REPEAT_WINDOW).map((p) => p.templateId));
  const seed = hashSeed(
    `${params.ctx.weekKey}|${params.authorRef.handle}|${params.kind}|${next.posts.length}|${params.ctx.opponentName || ""}`
  );
  const template = pickTemplate(
    params.kind,
    params.authorRef.isRealPro,
    params.preferredTemplates,
    recent12,
    seed
  );

  const baseLikes = Math.max(
    120,
    Math.round(
      (params.authorRef.isRealPro ? 2800 : 650 + (params.ctx.hype || 30) * 55) *
        (0.85 + ((seed % 35) / 100))
    )
  );

  const post: InstaValPost = {
    id: `iv-${params.ctx.weekKey}-${next.posts.length}-${seed.toString(36).slice(0, 5)}`,
    kind: params.kind,
    authorRef: params.authorRef,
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
 * Generates an ambient sports-only post from a real pro player OR a fictional community post.
 */
export function generateAmbientProPost(career: LegendCareerState, state: InstaValState): InstaValState {
  const weekKey = getInstaValWeekKey(career);
  const seed = hashSeed(`ambient|${weekKey}|${state.posts.length}|${career.player.username}`);
  const venues = getSeasonVenues(career.season);
  const isTravel =
    career.phase === "MASTERS_1" || career.phase === "MASTERS_2" || career.phase === "CHAMPIONS";

  // 70% real pro sports/travel post, 30% fictional bootcamp/community post
  if (seed % 10 < 7) {
    const proAuthor = pickRealProAuthor(seed, career.club.name);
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
        }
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
      }
    });
  }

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
    }
  });
}

/**
 * Seeds an initial 3-post feed for new careers or migrated saves with empty InstaVal.
 */
export function seedInitialInstaValFeed(career: LegendCareerState): InstaValState {
  const weekKey = getInstaValWeekKey(career);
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
    bypassWeeklyCap: true
  });

  // 2) Real pro venue / sports card
  const pro1 = pickRealProAuthor(hashSeed(`seed1|${career.season}`), career.club.name);
  state = pushInstaValPost(state, {
    kind: "travel",
    authorRef: pro1,
    preferredTemplates: ["travel_venue_arrival"],
    ctx: {
      season: career.season,
      phaseLabel: `Masters ${venues.masters1.city}`,
      weekKey,
      clubName: pro1.clubName,
      clubColor: pro1.clubColor,
      city: venues.masters1.city,
      arena: venues.masters1.arena
    },
    bypassWeeklyCap: true
  });

  // 3) Second real pro match recap
  const pro2 = pickRealProAuthor(hashSeed(`seed2|${career.season}|${career.player.username}`), pro1.clubName);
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
    bypassWeeklyCap: true
  });

  // Reset weekly counter so user's first week still allows organic posts
  return {
    ...state,
    weeklyActions: {
      ...state.weeklyActions,
      postsGeneratedThisWeek: 0
    }
  };
}

/**
 * Renders caption, visual card headlines, and 2-3 deterministic reactive fan comments.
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

  if (post.authorRef.isUser && post.kind === "match" && c.won === false && c.streamedRecently) {
    // Explicit reaction when user streamed recently and lost!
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
    caption: tpl.caption(c, post.authorRef),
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

  return {
    nextState,
    rewarded: canReward,
    diminished: false,
    summary: canReward
      ? `Like a ${post.authorRef.displayName} (+1 Hype · ${nextState.weeklyActions.likesRewarded}/${INSTAVAL_MAX_REWARDED_LIKES_PER_WEEK} sem).`
      : "Like registrado (cosmético).",
    deltas: { ...zero, hype: canReward ? 1 : 0 }
  };
}

export function applyInstaValReply(
  state: InstaValState,
  postId: string,
  tone: InstaValReplyTone,
  weekKey: string
): InstaValActionResult {
  const synced = syncWeeklyWindow(state, weekKey);
  const post = synced.posts.find((p) => p.id === postId);
  const zero = { hype: 0, reputation: 0, morale: 0, coachTrust: 0, conf: 0 };

  if (!post) {
    return { nextState: synced, rewarded: false, diminished: false, summary: "Post no encontrado.", deltas: zero };
  }
  if (synced.repliedIds[postId]) {
    return { nextState: synced, rewarded: false, diminished: false, summary: "Ya respondiste este post.", deltas: zero };
  }

  const canReward = synced.weeklyActions.repliesRewarded < INSTAVAL_MAX_REWARDED_REPLIES_PER_WEEK;
  const recent = synced.weeklyActions.recentTones;
  const isThirdSameTone = recent.length >= 2 && recent[recent.length - 1] === tone && recent[recent.length - 2] === tone;
  const mult = isThirdSameTone ? 0.5 : 1;

  const scale = (v: number) => (v === 0 ? 0 : Math.sign(v) * Math.max(1, Math.round(Math.abs(v) * mult)));

  let deltas = { ...zero };
  if (canReward) {
    if (tone === "HUMILDE") {
      deltas = {
        hype: 0,
        reputation: scale(post.ctx.isMvp || post.ctx.won ? 3 : 2),
        morale: scale(2),
        coachTrust: scale(1),
        conf: 0
      };
    } else if (tone === "GRACIOSO") {
      deltas = {
        hype: scale(post.kind === "stream" || (post.ctx.hype || 0) >= 60 ? 4 : 3),
        reputation: scale(2),
        morale: scale(2),
        coachTrust: 0,
        conf: 0
      };
    } else {
      // PICANTE
      const lostMatch = post.kind === "match" && post.ctx.won === false;
      deltas = {
        hype: scale(post.ctx.won || post.ctx.isMvp ? 7 : 5),
        reputation: lostMatch ? -3 : post.kind === "match" ? 0 : -2,
        morale: 0,
        coachTrust: lostMatch ? -1 : 0,
        conf: lostMatch ? 0 : scale(2)
      };
    }
  }

  const nextState: InstaValState = {
    ...synced,
    repliedIds: { ...synced.repliedIds, [postId]: tone },
    weeklyActions: {
      ...synced.weeklyActions,
      repliesRewarded: synced.weeklyActions.repliesRewarded + (canReward ? 1 : 0),
      recentTones: [...recent, tone].slice(-3)
    }
  };

  const parts: string[] = [];
  if (deltas.hype) parts.push(`${deltas.hype > 0 ? "+" : ""}${deltas.hype} Hype`);
  if (deltas.reputation) parts.push(`${deltas.reputation > 0 ? "+" : ""}${deltas.reputation} Rep`);
  if (deltas.morale) parts.push(`${deltas.morale > 0 ? "+" : ""}${deltas.morale} Moral`);
  if (deltas.coachTrust) parts.push(`${deltas.coachTrust > 0 ? "+" : ""}${deltas.coachTrust} Coach`);
  if (deltas.conf) parts.push(`${deltas.conf > 0 ? "+" : ""}${deltas.conf} Conf`);

  const summary = canReward
    ? `Respuesta ${tone} publicada (${parts.join(", ")})${isThirdSameTone ? " · Efecto reducido (50%) por repetir tono" : ""}.`
    : `Respuesta ${tone} publicada (cosmética — tope de ${INSTAVAL_MAX_REWARDED_REPLIES_PER_WEEK}/sem alcanzado).`;

  return {
    nextState,
    rewarded: canReward,
    diminished: canReward && isThirdSameTone,
    summary,
    deltas
  };
}

export function getReplyPreviewText(tone: InstaValReplyTone, post: InstaValPost): string {
  if (tone === "HUMILDE") {
    return post.ctx.won === false
      ? "Asumo mi parte, gracias por el aguante. A trabajar el doble."
      : "Todo mérito del equipo y el staff. Seguimos paso a paso.";
  }
  if (tone === "GRACIOSO") {
    return post.kind === "stream"
      ? "El chat me debe una skin si vuelvo a clavar ese flick."
      : "Si ven mi crosshair temblando es táctica avanzada para despistar.";
  }
  return post.ctx.won === false
    ? "Guarden este post para la revancha. No me olvido de esta serie."
    : "Que tomen nota los rivales: apenas estamos calentando.";
}

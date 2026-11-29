import { getSeasonVenues, formatTournamentVenueBanner } from "../../core/index.ts";
import { clamp, getPhaseMeta } from "./legendHelpers.ts";
import type {
  LegendCareerState,
  LegendCreatorOffer,
  LegendNewsItem,
  LegendPlayerState,
  LegendStreamActivityId,
  LegendStreamLogEntry,
  LegendStreamingState
} from "./types.ts";

export interface Tier1CreatorOrg {
  name: string;
  code: string;
  color: string;
  baseSalary: number;
  followerBoostPct: number;
  hypeBonus: number;
  pitch: string;
}

export const TIER1_CREATOR_ORGS: Tier1CreatorOrg[] = [
  {
    name: "Sentinels",
    code: "SEN",
    color: "#EF231A",
    baseSalary: 7200,
    followerBoostPct: 28,
    hypeBonus: 5,
    pitch: "La mayor máquina de contenido y watchparties de Americas quiere tu canal como embajador oficial."
  },
  {
    name: "G2 Esports",
    code: "G2",
    color: "#E5E7EB",
    baseSalary: 6800,
    followerBoostPct: 24,
    hypeBonus: 4,
    pitch: "Marca global con campañas virales y raids constantes en directos internacionales."
  },
  {
    name: "KRÜ Esports",
    code: "KRU",
    color: "#EC4899",
    baseSalary: 6200,
    followerBoostPct: 26,
    hypeBonus: 5,
    pitch: "Audiencia hispana masiva, watchparties explosivas y comunidad ultra fiel."
  },
  {
    name: "Leviatán",
    code: "LEV",
    color: "#38BDF8",
    baseSalary: 6000,
    followerBoostPct: 22,
    hypeBonus: 4,
    pitch: "Proyecto de contenido LATAM/NA con sponsors premium de hardware y energía."
  },
  {
    name: "T1",
    code: "T1",
    color: "#E2012D",
    baseSalary: 7400,
    followerBoostPct: 26,
    hypeBonus: 5,
    pitch: "Gigante asiático con alcance global y patrocinadores de primer nivel."
  },
  {
    name: "Fnatic",
    code: "FNC",
    color: "#FF5900",
    baseSalary: 6700,
    followerBoostPct: 23,
    hypeBonus: 4,
    pitch: "Histórica casa europea ofreciendo contrato paralelo de creador oficial en LAN y Twitch."
  },
  {
    name: "Paper Rex",
    code: "PRX",
    color: "#F43F5E",
    baseSalary: 6400,
    followerBoostPct: 25,
    hypeBonus: 5,
    pitch: "Estilo W-Gaming viral que dispara clips y retención de espectadores."
  },
  {
    name: "LOUD",
    code: "LOUD",
    color: "#22C55E",
    baseSalary: 7000,
    followerBoostPct: 30,
    hypeBonus: 6,
    pitch: "Una de las comunidades más grandes de esports del planeta respaldando tus directos."
  },
  {
    name: "Team Heretics",
    code: "TH",
    color: "#FACC15",
    baseSalary: 6500,
    followerBoostPct: 25,
    hypeBonus: 4,
    pitch: "Ecosistema líder de creadores en EMEA con producción audiovisual de élite."
  },
  {
    name: "EDward Gaming",
    code: "EDG",
    color: "#E2E8F0",
    baseSalary: 6900,
    followerBoostPct: 24,
    hypeBonus: 4,
    pitch: "Campeones chinos buscando expandir su red internacional de creadores competitivos."
  }
];

export const CREATOR_UNLOCK_FOLLOWERS = 250_000;
export const CREATOR_UNLOCK_REP = 55;

export function formatFollowers(n: number): string {
  const safe = Math.max(0, Math.round(n || 0));
  if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(2)}M`;
  if (safe >= 1_000) return `${(safe / 1_000).toFixed(1)}k`;
  return String(safe);
}

export function formatViewers(n: number): string {
  return Math.max(0, Math.round(n || 0)).toLocaleString("en-US");
}

export function createInitialStreamingState(player: LegendPlayerState): LegendStreamingState {
  const originBonus = player.scoutingOrigin === "viral_radiant" ? 18_500 : 0;
  const followers = Math.max(
    1_800,
    Math.round(2_400 + (player.reputation || 25) * 620 + (player.hype || 25) * 380 + originBonus)
  );
  const avgViewers = Math.max(120, Math.round(followers * 0.022));
  const streamHype = clamp(Math.round((player.hype || 30) * 0.72 + (originBonus > 0 ? 14 : 4)), 15, 85);

  return {
    followers,
    avgViewers,
    streamHype,
    creatorBrand: null,
    creatorOffers: [],
    lastStreamWeekKey: null,
    totalStreams: 0,
    peakViewersRecord: avgViewers,
    rankedFormBuff: 0,
    history: []
  };
}

/**
 * Ensures full backwards compatibility for existing localStorage/JSON Legend saves
 * that predate Streamer Mode.
 */
export function ensureStreamingState(career: LegendCareerState): LegendStreamingState {
  const raw = career.streaming;
  if (!raw) {
    return createInitialStreamingState(career.player);
  }
  const fallback = createInitialStreamingState(career.player);
  return {
    followers: typeof raw.followers === "number" && Number.isFinite(raw.followers) ? Math.max(0, Math.round(raw.followers)) : fallback.followers,
    avgViewers: typeof raw.avgViewers === "number" && Number.isFinite(raw.avgViewers) ? Math.max(50, Math.round(raw.avgViewers)) : fallback.avgViewers,
    streamHype: typeof raw.streamHype === "number" && Number.isFinite(raw.streamHype) ? clamp(Math.round(raw.streamHype), 0, 100) : fallback.streamHype,
    creatorBrand: raw.creatorBrand ?? null,
    creatorOffers: Array.isArray(raw.creatorOffers) ? raw.creatorOffers : [],
    lastStreamWeekKey: raw.lastStreamWeekKey ?? null,
    totalStreams: typeof raw.totalStreams === "number" ? raw.totalStreams : 0,
    peakViewersRecord: typeof raw.peakViewersRecord === "number" ? Math.max(raw.peakViewersRecord, raw.avgViewers ?? 100) : fallback.avgViewers,
    rankedFormBuff: typeof raw.rankedFormBuff === "number" ? clamp(raw.rankedFormBuff, 0, 2) : 0,
    history: Array.isArray(raw.history) ? raw.history.slice(0, 24) : []
  };
}

export function getStreamWeekKey(career: LegendCareerState): string {
  const injLeft = career.injury?.weeksRemaining || 0;
  return `S${career.season}-${career.phase}-ST${career.stepInSeason}-R${career.recessWeeksRemaining}-INJ${injLeft}`;
}

export interface StreamWatchpartyContext {
  tournamentTitle: string;
  venueBanner: string;
  city: string;
  arena: string;
  matchupA: string;
  matchupB: string;
  stageText: string;
  tier: "masters" | "champions";
}

export interface StreamAvailabilityInfo {
  available: boolean;
  alreadyStreamedThisWeek: boolean;
  isInjuryRecovery: boolean;
  blocksRankedGrind: boolean;
  badgeText: string;
  reason: string;
  isWatchpartyAvailable: boolean;
  watchpartyContext: StreamWatchpartyContext | null;
}

export function getStreamAvailability(
  career: LegendCareerState,
  dbTeamNames: string[] = []
): StreamAvailabilityInfo {
  const streaming = ensureStreamingState(career);
  const weekKey = getStreamWeekKey(career);
  const alreadyStreamed = streaming.lastStreamWeekKey === weekKey;

  const isInjured = Boolean(career.injury && career.injury.weeksRemaining > 0);
  const blocksRankedGrind = Boolean(isInjured && career.injury?.blocksRankedStream);
  const isOffseason = career.phase === "OFFSEASON";
  const isRecess = career.recessWeeksRemaining > 0;
  const isEliminated = career.eliminatedCurrentSplit;
  const isNoOfficialMatch = !career.nextMatch;
  const isInternationalPhase =
    career.phase === "MASTERS_1" ||
    career.phase === "MASTERS_2" ||
    career.phase === "CHAMPIONS";

  // Check if user missed Masters/Champions or is in break while global tournament runs
  const missedM1 = !career.qualifiedToMasters1 && (career.phase === "PLAYINS_C1" || career.phase === "MASTERS_1");
  const missedM2 = !career.qualifiedToMasters2 && (career.phase === "PLAYINS_C2" || career.phase === "MASTERS_2");
  const missedGlobal =
    (isInternationalPhase && (isNoOfficialMatch || isEliminated)) ||
    ((isRecess || isEliminated) && (missedM1 || missedM2 || career.phase === "CUP_2" || career.phase === "CHAMPIONS"));

  const canStreamWindow = isInjured || isOffseason || isRecess || isEliminated || isNoOfficialMatch;

  let watchpartyContext: StreamWatchpartyContext | null = null;
  if (canStreamWindow && (isInjured || missedGlobal || isOffseason)) {
    const venues = getSeasonVenues(career.season);
    const isChampWindow =
      career.phase === "CHAMPIONS" ||
      career.phase === "OFFSEASON" ||
      career.phase === "CUP_2";
    const isM2Window = career.phase === "MASTERS_2" || career.phase === "PLAYINS_C2";

    const chosenVenue = isChampWindow
      ? venues.champions
      : isM2Window
        ? venues.masters2
        : venues.masters1;
    const tier: "masters" | "champions" = isChampWindow ? "champions" : "masters";
    const tournamentTitle =
      tier === "champions"
        ? `VALORANT Champions ${chosenVenue.city} ${career.season}`
        : `VCT Masters ${chosenVenue.city} ${career.season}`;
    const venueBanner = formatTournamentVenueBanner(
      isChampWindow ? "CHAMPIONS" : isM2Window ? "MASTERS_2" : "MASTERS_1",
      career.season
    );

    const pool = dbTeamNames.filter((n) => n !== career.club.name);
    const fallbackTeams = ["Sentinels", "Fnatic", "Paper Rex", "EDward Gaming", "G2 Esports", "Gen.G", "Team Heretics", "LOUD"];
    const sourcePool = pool.length >= 2 ? pool : fallbackTeams;
    const seed = career.season * 13 + career.stepInSeason * 7 + career.recessWeeksRemaining * 3;
    const idxA = Math.abs(seed) % sourcePool.length;
    let idxB = Math.abs(seed * 5 + 3) % sourcePool.length;
    if (idxB === idxA) idxB = (idxA + 1) % sourcePool.length;

    const stageOptions =
      tier === "champions"
        ? ["Playoffs Mundiales · Upper Semifinal", "Eliminatoria Decisiva Top 6", "Gran Final Internacional"]
        : ["Playoffs Internacionales · Lower Final", "Semifinal de Bracket", "Cruce de Candidatos al Título"];

    watchpartyContext = {
      tournamentTitle,
      venueBanner,
      city: chosenVenue.city,
      arena: chosenVenue.arena,
      matchupA: sourcePool[idxA],
      matchupB: sourcePool[idxB],
      stageText: stageOptions[Math.abs(seed) % stageOptions.length],
      tier
    };
  }

  if (!canStreamWindow) {
    return {
      available: false,
      alreadyStreamedThisWeek: false,
      isInjuryRecovery: false,
      blocksRankedGrind: false,
      badgeText: "PARTIDO OFICIAL",
      reason:
        "Tienes serie oficial programada esta semana. El Modo Streamer se habilita en semanas de descanso, lesión en recuperación, Off-Season o cuando no clasifiques a un Masters / Champions.",
      isWatchpartyAvailable: false,
      watchpartyContext: null
    };
  }

  if (alreadyStreamed) {
    return {
      available: false,
      alreadyStreamedThisWeek: true,
      isInjuryRecovery: isInjured,
      blocksRankedGrind,
      badgeText: "DIRECTO COMPLETADO",
      reason: isInjured
        ? `Ya transmitiste esta semana de recuperación (${career.injury?.weeksRemaining} sem. restantes). Avanza 1 semana de rehabilitación para abrir otro directo.`
        : "Ya realizaste tu transmisión semanal. Avanza la semana o entra a la siguiente fase libre para abrir otro directo.",
      isWatchpartyAvailable: false,
      watchpartyContext
    };
  }

  const reason = isInjured
    ? `Baja médica activa (${career.injury?.name} · ${career.injury?.weeksRemaining} sem. restantes): aprovecha tu recuperación para emitir Watchparties o Chill Q&A y crecer tu canal.`
    : isOffseason
      ? "Pretemporada / Off-Season activa: sin partidos oficiales, canal libre para emitir y hacer crecer tu comunidad."
      : isRecess
        ? `Semana de descanso / receso (${career.recessWeeksRemaining} sem.): momento ideal para Watchparty o Grind en directo.`
        : "No tienes partido oficial activo en este torneo internacional: aprovecha la ventana para prender directo.";

  return {
    available: true,
    alreadyStreamedThisWeek: false,
    isInjuryRecovery: isInjured,
    blocksRankedGrind,
    badgeText: isInjured ? "EN VIVO · RECUPERACIÓN" : "EN VIVO / DISPONIBLE",
    reason,
    isWatchpartyAvailable:
      isInjured || Boolean(watchpartyContext && !isOffseason) || Boolean(watchpartyContext && missedGlobal),
    watchpartyContext
  };
}

export function maybeGenerateCreatorOffer(
  career: LegendCareerState,
  streaming: LegendStreamingState
): LegendCreatorOffer | null {
  if (streaming.creatorBrand) return null;
  if (streaming.followers < CREATOR_UNLOCK_FOLLOWERS) return null;
  if (career.player.reputation < CREATOR_UNLOCK_REP) return null;
  if (streaming.creatorOffers.length >= 2) return null;

  const existingNames = new Set(streaming.creatorOffers.map((o) => o.orgName));
  const candidates = TIER1_CREATOR_ORGS.filter((o) => !existingNames.has(o.name));
  if (!candidates.length) return null;

  const org = candidates[Math.floor(Math.random() * candidates.length)];
  const scaleMult = 1 + Math.min(1.1, (streaming.followers - CREATOR_UNLOCK_FOLLOWERS) / 600_000);
  const mediaMult = 1 + (career.player.investments.brandAgent || 0) * 0.14;
  const monthlySalary = Math.round((org.baseSalary * scaleMult * mediaMult) / 250) * 250;

  return {
    id: `COF-${org.code}-${Date.now().toString(36)}`,
    orgName: org.name,
    orgCode: org.code,
    orgColor: org.color,
    monthlySalary,
    seasons: 2,
    followerBoostPct: org.followerBoostPct,
    hypeBonus: org.hypeBonus,
    reason: org.pitch,
    expiresInSteps: 6
  };
}

export interface StreamExecutionResult {
  nextStreaming: LegendStreamingState;
  revenue: number;
  fatigueDelta: number;
  moraleDelta: number;
  hypeDelta: number;
  reputationDelta: number;
  coachTrustDelta: number;
  spDelta: number;
  summaryToast: string;
  newsItem: LegendNewsItem;
  newCreatorOffer: LegendCreatorOffer | null;
}

export function executeStreamActivity(
  career: LegendCareerState,
  activityId: LegendStreamActivityId,
  dbTeamNames: string[]
): StreamExecutionResult {
  const prev = ensureStreamingState(career);
  const avail = getStreamAvailability(career, dbTeamNames);
  const p = career.player;
  const phaseMeta = getPhaseMeta(career.phase, career.season, career.club.territory);
  const weekKey = getStreamWeekKey(career);

  const brandBoost = prev.creatorBrand ? 1 + prev.creatorBrand.followerBoostPct / 100 : 1;
  const periphBoost = 1 + (p.investments.peripheralBrand || 0) * 0.22;
  const mediaBoost =
    (1 + (p.investments.mediaAdvisor || 0) * 0.12 + (p.investments.brandAgent || 0) * 0.16) *
    periphBoost;
  const hypeFactor = 0.72 + (prev.streamHype / 100) * 0.78;
  const repFactor = 0.8 + (p.reputation / 100) * 0.55;
  const baseAudience = Math.max(280, Math.round(prev.followers * 0.024 * hypeFactor * brandBoost));

  let title = "";
  let peakViewers = baseAudience;
  let followersGained = 0;
  let revenue = 0;
  let fatigueDelta = 0;
  let moraleDelta = 0;
  let hypeDelta = 0;
  let reputationDelta = 0;
  let coachTrustDelta = 0;
  let spDelta = 0;
  let streamHypeDelta = 0;
  let rankedFormBuff = prev.rankedFormBuff;
  let summary = "";
  let eventTag: string | undefined;
  let newsCat: LegendNewsItem["cat"] = "OFICIAL";
  let newsSource = "TWITCH / VCT MEDIA";
  let newsHeadline = "";
  let newsBody = "";
  let newsQuote = "";
  let newsTeams: string[] = [career.club.name];
  let newsHot = false;

  if (activityId === "watchparty") {
    const wp = avail.watchpartyContext;
    const matchLabel = wp ? `${wp.matchupA} vs ${wp.matchupB}` : "Playoffs Internacionales VCT";
    const eventLabel = wp ? wp.tournamentTitle : `VCT Internacional ${career.season}`;
    const venueStr = wp ? `${wp.city} · ${wp.arena}` : "Escenario Global VCT";

    title = `Watchparty Oficial: ${matchLabel}`;
    peakViewers = Math.round(baseAudience * (2.15 + Math.random() * 0.75) * (wp?.tier === "champions" ? 1.35 : 1.1));
    followersGained = Math.round((7_800 + peakViewers * 1.18 + p.hype * 145) * brandBoost * mediaBoost);
    revenue = Math.round((2_400 + peakViewers * 0.42) * mediaBoost * (prev.creatorBrand ? 1.25 : 1));
    fatigueDelta = 4;
    moraleDelta = 5;
    hypeDelta = 8 + (prev.creatorBrand?.hypeBonus ? 2 : 0);
    reputationDelta = 4;
    streamHypeDelta = 14;
    eventTag = wp?.tier === "champions" ? "WATCHPARTY CHAMPIONS" : "WATCHPARTY MASTERS";

    summary = `Co-stream de ${matchLabel} (${venueStr}): pico de ${formatViewers(peakViewers)} espectadores, +${formatFollowers(followersGained)} seguidores y +$${revenue.toLocaleString("en-US")} en sponsors.`;

    newsHeadline = `${p.username} rompe marcas en su Watchparty de ${eventLabel} (${formatViewers(peakViewers)} espectadores)`;
    newsBody = `Desde su canal oficial, ${p.username} analizó en vivo el choque ${matchLabel} jugado en ${venueStr}. Su lectura de rondas y reacciones dispararon +${formatFollowers(followersGained)} nuevos seguidores en una sola tarde.`;
    newsQuote = `"Analizar a ${wp?.matchupA || "los favoritos"} en directo me da ideas brutales para cuando volvamos al servidor." — ${p.username}`;
    newsSource = "CO-STREAM DESK";
    newsTeams = wp ? [career.club.name, wp.matchupA, wp.matchupB] : [career.club.name];
    newsHot = peakViewers >= 12_000;
  } else if (activityId === "ranked_grind") {
    const mainAgent = p._agentPool[0] || "Jett";
    const secondAgent = p._agentPool[1] || mainAgent;
    title = `Grind Ranked Radiante (${mainAgent} / ${secondAgent})`;
    peakViewers = Math.round(baseAudience * (1.28 + Math.random() * 0.42));
    followersGained = Math.round((4_200 + peakViewers * 0.85 + p.aim * 65) * brandBoost * mediaBoost);
    revenue = Math.round((1_350 + peakViewers * 0.28) * mediaBoost);
    fatigueDelta = 11;
    moraleDelta = 2;
    hypeDelta = 5;
    reputationDelta = 2;
    spDelta = 1;
    streamHypeDelta = 8;
    rankedFormBuff = Math.min(2, Math.max(1, prev.rankedFormBuff + 1));

    const roll = Math.random();
    if (roll < 0.34) {
      // Viral Ace Clip!
      eventTag = "CLIP VIRAL · ACE";
      const extraFollowers = Math.round(followersGained * 0.85 + 6_500);
      followersGained += extraFollowers;
      peakViewers = Math.round(peakViewers * 1.45);
      hypeDelta += 7;
      reputationDelta += 4;
      streamHypeDelta += 10;
      rankedFormBuff = 2;
      summary = `¡CLIP VIRAL! Ace 1v4 con ${mainAgent} en directo: +${formatFollowers(followersGained)} seguidores, +2 AIM/CNF para tu próxima serie y +$${revenue.toLocaleString("en-US")}.`;
      newsCat = "OFICIAL";
      newsSource = "VLR.GG CLIPS";
      newsHeadline = `¡Clip viral! ${p.username} firma un Ace 1v4 con ${mainAgent} en pleno directo de Radiante`;
      newsBody = `Durante su maratón de Ranked en vivo (${formatViewers(peakViewers)} espectadores), ${p.username} liquidó a cuatro rivales con ${mainAgent} y superó el millón de reproducciones en horas, sumando +${formatFollowers(followersGained)} seguidores.`;
      newsQuote = `"Si llega así de caliente a la próxima serie oficial, que se preparen los rivales." — Chat & Analistas`;
      newsHot = true;
    } else if (roll < 0.56) {
      // Ranked Pro Drama!
      eventTag = "POLÉMICA EN RANKED";
      const extraFollowers = Math.round(followersGained * 0.42 + 3_200);
      followersGained += extraFollowers;
      hypeDelta += 8;
      reputationDelta -= 2;
      coachTrustDelta -= 2;
      streamHypeDelta += 9;
      summary = `Cruce picante en lobby Radiante contra otro pro player: se viralizó el debate (+${formatFollowers(followersGained)} seguidores, +${hypeDelta} Hype, -2 Coach, +${rankedFormBuff} AIM/CNF).`;
      newsCat = "DRAMA";
      newsSource = "REDES / DRAMA VCT";
      newsHeadline = `Tensión en servidor Radiante: ${p.username} protagoniza cruce en directo con otro pro player`;
      newsBody = `Un desacuerdo táctico en el lobby de Radiante mientras jugaba ${mainAgent} encendió las redes durante el stream de ${p.username}. Aunque el clip disparó su audiencia (${formatViewers(peakViewers)} pico), el cuerpo técnico pidió templanza.`;
      newsQuote = `"En ranked la gente se relaja demasiado; si entro al servidor es para competir al 100%." — ${p.username}`;
      newsHot = true;
    } else {
      eventTag = "FORMA RADIANTE";
      summary = `Maratón sólida de 8 horas con ${mainAgent} y ${secondAgent}: +${rankedFormBuff} AIM/CNF temporal, +1 SP, +${formatFollowers(followersGained)} seguidores y +$${revenue.toLocaleString("en-US")}.`;
      newsCat = "OFICIAL";
      newsSource = "TWITCH RADIANTE";
      newsHeadline = `${p.username} mantiene la mira afilada con una maratón de Ranked Radiante en directo`;
      newsBody = `Sin partidos oficiales esta semana, ${p.username} acumuló victorias con ${mainAgent} ante ${formatViewers(peakViewers)} espectadores y llega enchufado para su próximo compromiso con ${career.club.name}.`;
      newsQuote = `"El nivel de forma que mantiene fuera de torneo explica su consistencia en LAN." — Spike.gg`;
    }
  } else {
    // chill_qa
    title = "Stream Chill & Q&A con la Comunidad";
    peakViewers = Math.round(baseAudience * (1.12 + Math.random() * 0.35));
    followersGained = Math.round((3_100 + peakViewers * 0.72 + p.reputation * 55) * brandBoost * mediaBoost);
    revenue = Math.round((1_600 + peakViewers * 0.32) * mediaBoost * (prev.creatorBrand ? 1.2 : 1));
    fatigueDelta = -16;
    moraleDelta = 11;
    hypeDelta = 4;
    reputationDelta = 5;
    coachTrustDelta = 2;
    streamHypeDelta = 6;
    eventTag = "COMUNIDAD & RELAX";

    summary = `Charla relajada, VODs antiguos y Q&A con subs: -16 Fatiga, +11 Moral, +${formatFollowers(followersGained)} seguidores y +$${revenue.toLocaleString("en-US")} sin desgaste.`;
    newsCat = "OFICIAL";
    newsSource = "COMUNIDAD VCT";
    newsHeadline = `Cercanía total: ${p.username} responde preguntas de fans y comparte anécdotas de ${career.club.name}`;
    newsBody = `En una transmisión distendida con ${formatViewers(peakViewers)} espectadores de pico, ${p.username} habló sobre sus objetivos en VCT ${career.season}, consejos para subir de rango y el ambiente del vestuario.`;
    newsQuote = `"A veces apagar la presión del ranked y charlar con la comunidad te recarga más que cualquier descanso." — ${p.username}`;
  }

  const nextFollowers = prev.followers + followersGained;
  const nextStreamHype = clamp(prev.streamHype + streamHypeDelta, 0, 100);
  const blendedAvg = Math.round(
    prev.avgViewers * 0.58 +
      (activityId === "chill_qa" ? peakViewers * 0.62 : peakViewers * 0.48) * repFactor
  );
  const nextAvgViewers = Math.max(150, Math.round(Math.max(blendedAvg, nextFollowers * 0.015)));
  const nextPeakRecord = Math.max(prev.peakViewersRecord, peakViewers);

  const logEntry: LegendStreamLogEntry = {
    id: `STR-${Date.now().toString(36)}`,
    season: career.season,
    phaseLabel: phaseMeta.short,
    activityId,
    title,
    peakViewers,
    followersGained,
    revenue,
    summary,
    eventTag
  };

  const nextStreaming: LegendStreamingState = {
    ...prev,
    followers: nextFollowers,
    avgViewers: nextAvgViewers,
    streamHype: nextStreamHype,
    lastStreamWeekKey: weekKey,
    totalStreams: prev.totalStreams + 1,
    peakViewersRecord: nextPeakRecord,
    rankedFormBuff,
    history: [logEntry, ...prev.history].slice(0, 20)
  };

  const newCreatorOffer = maybeGenerateCreatorOffer(career, nextStreaming);
  if (newCreatorOffer) {
    nextStreaming.creatorOffers = [newCreatorOffer, ...nextStreaming.creatorOffers].slice(0, 3);
  }

  const newsItem: LegendNewsItem = {
    id: `LN-STR-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    season: career.season,
    phaseLabel: phaseMeta.short,
    cat: newsCat,
    source: newsSource,
    headline: newsHeadline,
    body: newsBody,
    quote: newsQuote,
    teams: newsTeams,
    hot: newsHot
  };

  return {
    nextStreaming,
    revenue,
    fatigueDelta,
    moraleDelta,
    hypeDelta,
    reputationDelta,
    coachTrustDelta,
    spDelta,
    summaryToast: summary,
    newsItem,
    newCreatorOffer
  };
}

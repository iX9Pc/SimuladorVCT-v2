import type { Coach, MapName, Player, Region, SeriesResult, TeamMeta } from "../../core/index.ts";
import { OPEN_CIRCUIT_CLUBS } from "./constants.ts";
import { getPhaseMeta } from "./legendHelpers.ts";
import type {
  LegendCareerState,
  LegendMatchFixture,
  LegendNewsCategory,
  LegendNewsItem
} from "./types.ts";

const MAP_ABBR: Record<string, string> = {
  Ascent: "ASC",
  Bind: "BIN",
  Breeze: "BRE",
  Fracture: "FRA",
  Haven: "HAV",
  Icebox: "ICE",
  Lotus: "LOT",
  Pearl: "PEA",
  Split: "SPL",
  Sunset: "SUN",
  Abyss: "ABY",
  Corrode: "COR",
  Summit: "SUM"
};

const REGION_LEAGUE_LABEL: Record<Region, string> = {
  AMERICAS: "VCT Americas",
  EMEA: "VCT EMEA",
  PACIFIC: "VCT Pacific",
  CHINA: "VCT CN"
};

const NOTABLE_FREE_AGENTS: Record<Region, string[]> = {
  AMERICAS: ["saadhak", "Demon1", "Marved", "pancada", "BcJ", "yay", "N4RRATE", "nzr"],
  EMEA: ["nAts", "cNed", "ardiis", "Sayf", "Jamppi", "Starxo", "Mistic", "Shao"],
  PACIFIC: ["Jinggg", "F0rsakeN", "stax", "MaKo", "BuZz", "Laz", "Meiy", "PatMen"],
  CHINA: ["ZmjjKK", "CHICHOO", "nobody", "Smoggy", "whzy", "FengF", "Life", "BerLIN"]
};

const MVP_QUOTES = [
  '"Impacto constante en primera sangre y cero errores en post-plant; una serie de manual." — Informe Técnico',
  '"Cuando entra en esta zona, da igual el veto o la economía: te rompe el mapa solo." — Caster Desk',
  '"Cada duelo de apertura fue una clase magistral de timing y disciplina de mira." — Mesa de Análisis',
  '"Imposible planificar contra este nivel de lectura; fue un espectáculo absoluto en LAN." — VLR.GG Desk'
];

const UPSET_QUOTES = [
  '"Nadie en el panel les dio una oportunidad en el veto y terminaron silenciando todo el estadio." — Caster Desk',
  '"El formato abierto de VCT 2027 existe exactamente para noches así: el escudo Partner ya no garantiza nada." — VLR.GG Crónica',
  '"Salieron sin complejos, castigaron cada rotación tardía y firmaron el batacazo de la semana." — Spike.gg Análisis',
  '"De los servidores de Open Qualifier directo a destrozar las apuestas internacionales." — Cobertura Open'
];

const RUMOR_QUOTES = [
  '"Fuentes del servidor confirman dos bloques completos de práctica a puerta cerrada esta semana." — Insider VCT',
  '"El staff busca un ajuste inmediato antes del próximo Roster Lock; las conversaciones están avanzadas." — Scrim Leaks',
  '"No hay firma oficial todavía, pero varios rivales ya lo vieron en el lobby de prácticas." — VLR.GG Insider'
];

const DRAMA_QUOTES = [
  '"Contra ellos ya no existen partidos amistosos; cada ronda se juega como una final." — Vestuario',
  '"La comunidad debate si insistir en esa composición les va a costar el boleto a Masters." — Mesa de Casters',
  '"Caer a los Play-Ins frente a equipos hambrientos del Open Qualifier es el peor escenario posible para un Partner." — Analista VCT',
  '"Si no corrigen las lecturas defensivas antes del próximo cruce, habrá cambios urgentes en el roster." — Spike.gg'
];

const OPEN_CLUB_STAR_NAMES = [
  "k1ng",
  "keznit",
  "florescent",
  "koalanoob",
  "Zander",
  "v1c",
  "mitch",
  "Mel",
  "kaajak",
  "Kamo",
  "Xeus",
  "doma",
  "tomaszy",
  "Juv3nile",
  "Aoi",
  "Slowly",
  "SiuFatBB",
  "Juicy",
  "Deryeon",
  "Rarga"
];

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function abbrMap(m: MapName): string {
  return MAP_ABBR[m] || m.slice(0, 3).toUpperCase();
}

function makeScoreline(pool: MapName[], mapsCount: 2 | 3): string {
  const chosen = [...pool].sort(() => Math.random() - 0.5).slice(0, mapsCount);
  return chosen
    .map((m, idx) => {
      const loserRounds = 5 + Math.floor(Math.random() * 7);
      const isClose = Math.random() < 0.25;
      const winR = isClose ? 14 : 13;
      const losR = isClose ? 12 : loserRounds;
      const swapped = mapsCount === 3 && idx === 1;
      return `${abbrMap(m)} ${swapped ? `${losR}-${winR}` : `${winR}-${losR}`}`;
    })
    .join(" · ");
}

function mapLegacyTagToCat(tag?: LegendNewsItem["tag"]): LegendNewsCategory {
  if (tag === "DRAMA" || tag === "PLAY-INS") return "DRAMA";
  if (tag === "SCOUTING") return "RUMOR";
  return "OFICIAL";
}

function mapLegacyTagToSource(tag?: LegendNewsItem["tag"]): string {
  switch (tag) {
    case "TROFEO":
      return "VLR.GG CRÓNICA";
    case "FICHAJE":
      return "MERCADO VCT";
    case "SCOUTING":
      return "VLR.GG INSIDER";
    case "PLAY-INS":
      return "MESA DE CASTERS";
    case "RANKED":
      return "COBERTURA OPEN QUALIFIER";
    case "DRAMA":
      return "SPIKE.GG ANÁLISIS";
    default:
      return "VCT OFICIAL";
  }
}

export function normalizeLegendNewsItem(
  raw: Partial<LegendNewsItem>,
  fallbackClub?: string,
  fallbackSeason = 2027
): LegendNewsItem {
  const cat: LegendNewsCategory =
    raw.cat && ["OFICIAL", "RUMOR", "UPSET", "DRAMA"].includes(raw.cat)
      ? raw.cat
      : mapLegacyTagToCat(raw.tag);
  const source = raw.source || mapLegacyTagToSource(raw.tag);
  const teams = Array.isArray(raw.teams)
    ? raw.teams.filter(Boolean)
    : fallbackClub
      ? [fallbackClub]
      : [];

  return {
    id: raw.id || `LN-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    season: typeof raw.season === "number" ? raw.season : fallbackSeason,
    phaseLabel: raw.phaseLabel || "VCT 2027",
    cat,
    source,
    headline: raw.headline || "Actualización del circuito VCT 2027",
    body: raw.body || "",
    quote: raw.quote,
    teams,
    hot: Boolean(raw.hot || raw.tag === "TROFEO" || raw.tag === "DRAMA" || raw.tag === "PLAY-INS"),
    tag: raw.tag
  };
}

export function createLegendEditorialItem(
  C: LegendCareerState,
  opts: {
    cat: LegendNewsCategory;
    source: string;
    headline: string;
    body: string;
    quote?: string;
    teams?: string[];
    hot?: boolean;
    tag?: LegendNewsItem["tag"];
  }
): LegendNewsItem {
  const phaseMeta = getPhaseMeta(C.phase);
  return {
    id: `LN-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    season: C.season,
    phaseLabel: phaseMeta.short,
    cat: opts.cat,
    source: opts.source,
    headline: opts.headline,
    body: opts.body,
    quote: opts.quote,
    teams: (opts.teams || []).filter(Boolean),
    hot: Boolean(opts.hot),
    tag: opts.tag
  };
}

export function prependLegendNews(C: LegendCareerState, items: LegendNewsItem[]): void {
  if (!items.length) return;
  const existingHeadlines = new Set((C.news || []).slice(0, 30).map((n) => n.headline));
  const fresh: LegendNewsItem[] = [];
  for (const item of items) {
    if (existingHeadlines.has(item.headline)) continue;
    existingHeadlines.add(item.headline);
    fresh.push(item);
  }
  C.news = [...fresh, ...(C.news || [])].slice(0, 75);
}

/**
 * Generates an editorial match chronicle for the user's own Legend match
 * when the match stands out (MVP, upset vs Partner, high rating, or tough loss).
 */
export function buildUserMatchEditorialNews(
  C: LegendCareerState,
  fixture: LegendMatchFixture,
  series: SeriesResult,
  opts: {
    won: boolean;
    scoreStr: string;
    userAgent: string;
    userRating: number;
    userAcs: number;
    userKills: number;
    userDeaths: number;
    userAssists: number;
    isMvp: boolean;
  }
): LegendNewsItem | null {
  const p = C.player;
  const mapSummary = series.maps
    .map((m) => `${abbrMap(m.mapName)} ${m.sc[0]}-${m.sc[1]}`)
    .join(" · ");
  const isOpenVsPartner =
    (C.club.tier === "OPEN" || C.club.tier === "GAME_CHANGERS") &&
    fixture.opponentTier === "PARTNER";

  if (opts.won && isOpenVsPartner) {
    return createLegendEditorialItem(C, {
      cat: "UPSET",
      source: "VLR.GG CRÓNICA",
      headline: `¡Batacazo! ${C.club.name} tumba al Partner ${fixture.opponentName} con recital de ${p.username}`,
      body: `En ${fixture.stageLabel}, el conjunto de circuito abierto ${C.club.name} sorprendió al circuito al imponerse ${opts.scoreStr} (${mapSummary}). ${p.username} brilló jugando ${opts.userAgent} con ${opts.userAcs} ACS, ${opts.userRating.toFixed(2)} de Rating 2.0 y ${opts.userKills}/${opts.userDeaths}/${opts.userAssists}.`,
      quote: pick(UPSET_QUOTES),
      teams: [C.club.name, fixture.opponentName],
      hot: true
    });
  }

  if (opts.won && (opts.isMvp || opts.userRating >= 1.24)) {
    return createLegendEditorialItem(C, {
      cat: "OFICIAL",
      source: opts.isMvp ? "VLR.GG MVP" : "SPIKE.GG ANÁLISIS",
      headline: opts.isMvp
        ? `Recital absoluto de ${p.username} (${opts.userRating.toFixed(2)} R2.0) en el triunfo de ${C.club.name}`
        : `${p.username} firma una tarjeta de élite (${opts.userAcs} ACS) para guiar a ${C.club.name}`,
      body: `En un cruce exigente de ${fixture.stageLabel}, ${C.club.name} se apoyó en el estado de gracia de ${p.username} (${opts.userAgent}) para imponerse ${opts.scoreStr} sobre ${fixture.opponentName} (${mapSummary}). Su registro de ${opts.userKills}/${opts.userDeaths}/${opts.userAssists} dispara su cotización en el circuito VCT ${C.season}.`,
      quote: pick(MVP_QUOTES),
      teams: [C.club.name, fixture.opponentName],
      hot: opts.isMvp
    });
  }

  if (!opts.won && (fixture.isElimination || C.club.tier === "PARTNER")) {
    return createLegendEditorialItem(C, {
      cat: "DRAMA",
      source: "SPIKE.GG ANÁLISIS",
      headline: `Alarma en ${C.club.name}: caída ${opts.scoreStr} ante ${fixture.opponentName} en ${fixture.stageLabel}`,
      body: `${fixture.opponentName} controló el ritmo de la serie (${mapSummary}) y dejó bajo presión a ${C.club.name}. ${p.username} cerró con ${opts.userRating.toFixed(2)} R2.0 y ${opts.userAcs} ACS (${opts.userKills}/${opts.userDeaths}/${opts.userAssists}) jugando ${opts.userAgent}.`,
      quote: `"Habrá que revisar el veto y los ajustes en mitad de mapa antes del próximo cruce." — Informe Técnico`,
      teams: [C.club.name, fixture.opponentName],
      hot: fixture.isElimination
    });
  }

  return null;
}

/**
 * Generates 2–4 rich editorial stories covering the ENTIRE global VCT ecosystem
 * (all 4 regions: Americas, EMEA, Pacific, China + Open Qualifiers & Play-Ins).
 * Strictly READ-ONLY over dbTeams, dbCoaches, dbMeta, and OPEN_CIRCUIT_CLUBS.
 */
export function generateGlobalLegendNewsBatch(
  C: LegendCareerState,
  dbTeams: Record<string, Player[]>,
  dbCoaches: Record<string, Coach>,
  dbMeta: Record<string, TeamMeta>,
  count = 3
): LegendNewsItem[] {
  const phaseMeta = getPhaseMeta(C.phase);
  const pool = C.activeMapPool.length >= 3 ? C.activeMapPool : (["Ascent", "Lotus", "Split", "Bind"] as MapName[]);
  const regions: Region[] = ["AMERICAS", "EMEA", "PACIFIC", "CHINA"];
  const allPartnerNames = Object.keys(dbTeams).filter(
    (name) => name !== C.club.name && Array.isArray(dbTeams[name]) && dbTeams[name].length > 0
  );
  if (allPartnerNames.length < 2) return [];

  const partnersByRegion = (reg: Region) =>
    allPartnerNames.filter((name) => dbMeta[name]?.reg === reg);

  const openByRegion = (reg: Region) =>
    OPEN_CIRCUIT_CLUBS.filter((oc) => oc.territory === reg && oc.name !== C.club.name);

  const generators: Array<() => LegendNewsItem | null> = [
    // 1. Rival Star MVP Performance (VLR.GG MVP / SPIKE.GG ANÁLISIS)
    () => {
      const reg = pick(regions);
      const list = partnersByRegion(reg);
      const candidates = list.length >= 2 ? list : allPartnerNames;
      const shuffled = [...candidates].sort(() => Math.random() - 0.5);
      const winner = shuffled[0];
      const loser = shuffled[1];
      const roster = dbTeams[winner];
      if (!winner || !loser || !roster?.length) return null;

      // Pick one of the top players on the winning roster
      const sortedPlayers = [...roster].sort((a, b) => (b.aim + b.fd) - (a.aim + a.fd));
      const star = sortedPlayers[Math.floor(Math.random() * Math.min(3, sortedPlayers.length))];
      const is20 = Math.random() < 0.55;
      const mapsStr = makeScoreline(pool, is20 ? 2 : 3);
      const seriesScore = is20 ? "2-0" : "2-1";
      const acs = 238 + Math.floor(Math.random() * 58);
      const rating = (1.31 + Math.random() * 0.39).toFixed(2);
      const kills = (is20 ? 40 : 58) + Math.floor(Math.random() * 16);
      const deaths = (is20 ? 24 : 38) + Math.floor(Math.random() * 11);
      const assists = 8 + Math.floor(Math.random() * 12);
      const isMvpOutlet = Math.random() < 0.5;
      const leagueName = REGION_LEAGUE_LABEL[dbMeta[winner]?.reg || reg];

      return createLegendEditorialItem(C, {
        cat: "OFICIAL",
        source: isMvpOutlet ? "VLR.GG MVP" : "SPIKE.GG ANÁLISIS",
        headline: isMvpOutlet
          ? `Recital absoluto de ${star.n} (${rating} R2.0) en el triunfo de ${winner}`
          : `${star.n} firma una tarjeta de élite (${acs} ACS) para guiar a ${winner}`,
        body: isMvpOutlet
          ? `${star.n} convirtió la jornada de ${leagueName} (${phaseMeta.short}) en su patio de juegos ante ${loser}. Con ${acs} ACS y un contundente ${kills}/${deaths}/${assists} jugando ${star.r}, lideró la victoria ${seriesScore} (${mapsStr}) imponiendo ritmo en cada ronda armada.`
          : `En un cruce exigente de ${leagueName} · ${phaseMeta.short}, ${winner} se apoyó en el estado de gracia de ${star.n} para imponerse ${seriesScore} sobre ${loser} (${mapsStr}). Su ${rating} de Rating 2.0 y registro de ${kills}/${deaths}/${assists} lo colocan en la carrera por el MVP del split.`,
        quote: pick(MVP_QUOTES),
        teams: [winner, loser],
        hot: parseFloat(rating) >= 1.52
      });
    },

    // 2. Open Qualifier / Play-In Giant-Killing Upset (UPSET)
    () => {
      const reg = pick(regions);
      const openList = openByRegion(reg);
      const partnerList = partnersByRegion(reg);
      const openClub = openList.length ? pick(openList) : pick(OPEN_CIRCUIT_CLUBS.filter((o) => o.name !== C.club.name));
      const partner = partnerList.length ? pick(partnerList) : pick(allPartnerNames);
      if (!openClub || !partner) return null;

      const starAlias = pick(OPEN_CLUB_STAR_NAMES);
      const mapsStr = makeScoreline(pool, 3);
      const leagueName = REGION_LEAGUE_LABEL[openClub.territory];
      const isGc = openClub.tier === "GAME_CHANGERS";

      return createLegendEditorialItem(C, {
        cat: "UPSET",
        source: isGc ? "VLR.GG CRÓNICA" : "COBERTURA OPEN QUALIFIER",
        headline: `¡Terremoto en ${leagueName}! ${openClub.name} sorprende a ${partner} en serie 2-1`,
        body: `${openClub.name} (${isGc ? "Game Changers" : "Circuito Abierto"}) dio la campanada de la semana al derribar al Partner ${partner} (${mapsStr}). Liderados por el temple de ${starAlias} y el plan táctico de DT ${openClub.coachName}, demuestran que las puertas del VCT ${C.season} están abiertas para cualquiera.`,
        quote: pick(UPSET_QUOTES),
        teams: [openClub.name, partner],
        hot: true
      });
    },

    // 3. Scrim Leaks & Roster Mania Rumors (RUMOR)
    () => {
      const reg = pick(regions);
      const partnerList = partnersByRegion(reg);
      const club = partnerList.length ? pick(partnerList) : pick(allPartnerNames);
      const faPool = NOTABLE_FREE_AGENTS[dbMeta[club]?.reg || reg] || NOTABLE_FREE_AGENTS.AMERICAS;
      const targetPlayer = pick(faPool);
      const rivalClub = partnerList.find((n) => n !== club) || allPartnerNames.find((n) => n !== club);
      const mapFocus = pick(pool);
      const isTransferRumor = Math.random() < 0.55;

      return createLegendEditorialItem(C, {
        cat: "RUMOR",
        source: isTransferRumor ? "SCRIM LEAKS" : "VLR.GG INSIDER",
        headline: isTransferRumor
          ? `Avistado en scrims: ${club} prueba al agente libre ${targetPlayer}`
          : `Rumores de mercado: ${club} tantea refuerzos del Open Qualifier tras ajustar su roster`,
        body: isTransferRumor
          ? `Capturas filtradas desde los servidores privados de ${REGION_LEAGUE_LABEL[dbMeta[club]?.reg || reg]} muestran a ${club} entrenando composiciones en ${mapFocus} con ${targetPlayer} de cara al tramo decisivo de ${phaseMeta.label}.`
          : `Varios agentes confirman que la directiva de ${club} sigue muy de cerca a las figuras emergentes del circuito abierto${rivalClub ? ` mientras compite con ${rivalClub} por reforzar su quinteto` : ""} antes del cierre de ventana.`,
        quote: pick(RUMOR_QUOTES),
        teams: rivalClub && !isTransferRumor ? [club, rivalClub] : [club],
        hot: false
      });
    },

    // 4. Coach Tactical Debate / Rivalry Drama (DRAMA)
    () => {
      const reg = pick(regions);
      const partnerList = partnersByRegion(reg);
      const candidates = partnerList.length >= 2 ? partnerList : allPartnerNames;
      const shuffled = [...candidates].sort(() => Math.random() - 0.5);
      const clubA = shuffled[0];
      const clubB = shuffled[1];
      const coachA = dbCoaches[clubA];
      const mapFocus = pick(pool);
      const isRivalry = Math.random() < 0.52 && Boolean(clubB);

      if (isRivalry && clubA && clubB) {
        return createLegendEditorialItem(C, {
          cat: "DRAMA",
          source: "VLR.GG RIVALIDADES",
          headline: `Nace una rivalidad feroz: ${clubA} y ${clubB} encienden ${REGION_LEAGUE_LABEL[dbMeta[clubA]?.reg || reg]}`,
          body: `Con los Championship Points de T${C.season} al rojo vivo en ${phaseMeta.short}, el cara a cara entre ${clubA} y ${clubB} divide a los analistas. Ambos rosters intercambiaron declaraciones tras sus últimos bloques de scrims en ${mapFocus}.`,
          quote: `"Contra ${clubB} ya no existen partidos amistosos." — Vestuario de ${clubA}`,
          teams: [clubA, clubB],
          hot: true
        });
      }

      return createLegendEditorialItem(C, {
        cat: "DRAMA",
        source: "SPIKE.GG ANÁLISIS",
        headline: `Debate táctico: cuestionan las composiciones de DT ${coachA?.n || "Head Coach"} en ${clubA}`,
        body: `Tras insistir con doble iniciador sin centinela en ${mapFocus}, la mesa técnica debate si el plan de ${clubA} aguantará la presión de los Playoffs y el riesgo real de caer a los Play-Ins de VCT ${C.season}.`,
        quote: pick(DRAMA_QUOTES),
        teams: [clubA],
        hot: false
      });
    },

    // 5. Partner Play-In Pressure / Open Payout Milestone (OFICIAL / DRAMA)
    () => {
      const reg = pick(regions);
      const openList = openByRegion(reg);
      const partnerList = partnersByRegion(reg);
      const isOpenCash = Math.random() < 0.5 && openList.length > 0;

      if (isOpenCash) {
        const oc = pick(openList);
        return createLegendEditorialItem(C, {
          cat: "OFICIAL",
          source: "COBERTURA OPEN QUALIFIER",
          headline: `${oc.name} asegura su pase LAN en ${REGION_LEAGUE_LABEL[oc.territory]} y activa el bono de $100,000 USD`,
          body: `El proyecto dirigido por DT ${oc.coachName} confirma el éxito del modelo abierto VCT ${C.season}: tras superar la llave subregional, el equipo garantiza su pago fijo de participación y amenaza a los equipos Partner.`,
          quote: `"Cada jugador del circuito abierto sueña con pisar el escenario LAN y demostrar que pertenece al Tier 1." — Mesa de Casters`,
          teams: [oc.name],
          hot: false
        });
      }

      const partner = partnerList.length ? pick(partnerList) : pick(allPartnerNames);
      const challenger = openList.length ? pick(openList) : pick(OPEN_CIRCUIT_CLUBS.filter((o) => o.name !== C.club.name));
      return createLegendEditorialItem(C, {
        cat: "DRAMA",
        source: "MESA DE CASTERS",
        headline: `Alerta Play-Ins en ${REGION_LEAGUE_LABEL[dbMeta[partner]?.reg || reg]}: ${partner} siente la presión de ${challenger.name}`,
        body: `Con el nuevo formato sin red de seguridad de VCT ${C.season}, cualquier tropiezo antes de Masters envía a ${partner} directo a defender su plaza LAN contra revelaciones como ${challenger.name}.`,
        quote: pick(DRAMA_QUOTES),
        teams: [partner, challenger.name],
        hot: true
      });
    }
  ];

  // Shuffle generator order so each batch has diverse categories & regions
  const order = [...generators].sort(() => Math.random() - 0.5);
  const out: LegendNewsItem[] = [];
  for (const gen of order) {
    if (out.length >= count) break;
    const item = gen();
    if (item) out.push(item);
  }
  return out;
}

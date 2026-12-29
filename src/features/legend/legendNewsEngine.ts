import { getSeasonVenues } from "../../core/index.ts";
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
  AMERICAS: ["saadhak", "Demon1", "Marved", "pancada", "BcJ", "yay", "N4RRATE", "nzr", "tuyz", "Sacy"],
  EMEA: ["nAts", "cNed", "ardiis", "Sayf", "Jamppi", "Starxo", "Mistic", "Shao", "ScreaM", "Redgar"],
  PACIFIC: ["Jinggg", "F0rsakeN", "stax", "MaKo", "BuZz", "Laz", "Meiy", "PatMen", "Dep", "Rb"],
  CHINA: ["ZmjjKK", "CHICHOO", "nobody", "Smoggy", "whzy", "FengF", "Life", "BerLIN", "Haodong", "rin"]
};

const META_AGENTS = [
  "Hush",
  "Waylay",
  "Tejo",
  "Vyse",
  "Clove",
  "Neon",
  "Yoru",
  "Cypher",
  "Omen",
  "Sova",
  "Chamber",
  "Viper",
  "Iso",
  "Jett"
];

const MVP_QUOTES = [
  '"Impacto constante en primera sangre y cero errores en post-plant; una serie de manual." — Informe Técnico',
  '"Cuando entra en esta zona, da igual el veto o la economía: te rompe el mapa solo." — Caster Desk',
  '"Cada duelo de apertura fue una clase magistral de timing y disciplina de mira." — Mesa de Análisis',
  '"Imposible planificar contra este nivel de lectura; fue un espectáculo absoluto en LAN." — VLR.GG Desk',
  '"Ganó duelos imposibles en rondas económicas y nunca dejó respirar al IGL rival." — Spike.gg',
  '"Si sostiene este ritmo todo el split, nadie le discute el premio al MVP del año." — Panel Internacional',
  '"Su control del ritmo en mid-round convirtió un mapa parejo en un monólogo." — Broadcast Desk',
  '"Mira quirúrgica, calma en 1v2 y decisiones de veterano en cada ronda armada." — Scout Report'
];

const UPSET_QUOTES = [
  '"Nadie en el panel les dio una oportunidad en el veto y terminaron silenciando todo el estadio." — Caster Desk',
  '"El formato abierto de VCT existe exactamente para noches así: el escudo Partner ya no garantiza nada." — VLR.GG Crónica',
  '"Salieron sin complejos, castigaron cada rotación tardía y firmaron el batacazo de la semana." — Spike.gg Análisis',
  '"De los servidores de Open Qualifier directo a destrozar las apuestas internacionales." — Cobertura Open',
  '"Jugaron sin miedo, se comieron los duelos de apertura y exhibieron las grietas del favorito." — Mesa Táctica',
  '"Una clase de preparación: trajeron anti-strats específicos para cada ronda de pistolas." — Informe LAN',
  '"La grada estalló en la ronda final; el circuito abierto está más vivo que nunca." — Post-Match Desk',
  '"No fue suerte ni un buen mapa aislado: superaron al Partner en utilidad y temple." — VLR.GG Análisis'
];

const RUMOR_QUOTES = [
  '"Fuentes del servidor confirman dos bloques completos de práctica a puerta cerrada esta semana." — Insider VCT',
  '"El staff busca un ajuste inmediato antes del próximo Roster Lock; las conversaciones están avanzadas." — Scrim Leaks',
  '"No hay firma oficial todavía, pero varios rivales ya lo vieron en el lobby de prácticas." — VLR.GG Insider',
  '"Dos franquicias ya preguntaron por su cláusula y el mercado promete explotar en días." — Mercado VCT',
  '"El entrenador quiere más potencia en aperturas y evalúa mover piezas antes del cierre." — Radio Vestuario',
  '"Varios ojeadores estuvieron presentes en los scrims nocturnos tomando notas de su pool." — Scouting Desk'
];

const DRAMA_QUOTES = [
  '"Contra ellos ya no existen partidos amistosos; cada ronda se juega como una final." — Vestuario',
  '"La comunidad debate si insistir en esa composición les va a costar el boleto a Masters." — Mesa de Casters',
  '"Caer a los Play-Ins frente a equipos hambrientos del Open Qualifier es el peor escenario posible para un Partner." — Analista VCT',
  '"Si no corrigen las lecturas defensivas antes del próximo cruce, habrá cambios urgentes en el roster." — Spike.gg',
  '"Las declaraciones cruzadas en zona mixta dejaron el próximo enfrentamiento al rojo vivo." — VLR.GG',
  '"El vestuario promete respuesta inmediata tras una semana llena de críticas en redes." — Crónica Regional',
  '"Los números en defensa preocupan y la presión de la afición empieza a notarse en el escenario." — Panel VCT'
];

const META_QUOTES = [
  '"Quien no adapte su composición antes de los playoffs va a regalar el control del mapa." — Analista Táctico',
  '"La combinación de doble controlador y presión tardía está redefiniendo cómo se defiende el site." — Spike.gg Lab',
  '"Los equipos del circuito abierto están innovando más rápido que varios clubes Partner." — Mesa Técnica',
  '"Bloquear ese agente en el veto se volvió prioridad absoluta tras los últimos resultados LAN." — Broadcast Desk'
];

const LOSS_QUOTES = [
  '"Habrá que revisar el veto y los ajustes en mitad de mapa antes del próximo cruce." — Informe Técnico',
  '"El margen de error en esta fase es mínimo; cada ronda económica perdida se paga carísima." — Mesa de Casters',
  '"Las sensaciones en los primeros mapas no bastaron cuando el rival apretó en el cierre." — Spike.gg Análisis',
  '"Toca resetear la mente rápido: el calendario no perdona una segunda desconexión." — VLR.GG Crónica'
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
  "Rarga",
  "reduxx",
  "oxy",
  "brawk",
  "miniBoo",
  "kajaak",
  "Primmie"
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
      const loserRounds = 4 + Math.floor(Math.random() * 8);
      const isClose = Math.random() < 0.28;
      const winR = isClose ? (Math.random() < 0.4 ? 15 : 14) : 13;
      const losR = isClose ? winR - 2 : loserRounds;
      const swapped = mapsCount === 3 && idx === 1;
      return `${abbrMap(m)} ${swapped ? `${losR}-${winR}` : `${winR}-${losR}`}`;
    })
    .join(" · ");
}

function headlineSignature(headline: string): string {
  return headline
    .toLowerCase()
    .replace(/[^a-záéíóúñ0-9\s]/gi, "")
    .split(/\s+/)
    .slice(0, 3)
    .join(" ");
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
    raw.cat && ["OFICIAL", "RUMOR", "UPSET", "DRAMA", "RECORD"].includes(raw.cat)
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
    headline: raw.headline || "Actualización del circuito VCT",
    body: raw.body || "",
    quote: raw.quote,
    teams,
    hot: Boolean(raw.hot || raw.cat === "RECORD" || raw.tag === "TROFEO" || raw.tag === "DRAMA" || raw.tag === "PLAY-INS"),
    tag: raw.tag,
    recordTier: raw.recordTier,
    recordId: raw.recordId,
    recordComparison: raw.recordComparison,
    isNearMiss: raw.isNearMiss,
    isBitterFeat: raw.isBitterFeat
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
  const phaseMeta = getPhaseMeta(C.phase, C.season, C.club.territory);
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
  const recent = (C.news || []).slice(0, 28);
  const existingHeadlines = new Set(recent.map((n) => n.headline));
  const recentSigs = new Set(recent.slice(0, 8).map((n) => headlineSignature(n.headline)));
  const fresh: LegendNewsItem[] = [];
  for (const item of items) {
    if (existingHeadlines.has(item.headline)) continue;
    const sig = headlineSignature(item.headline);
    // Avoid back-to-back near-duplicate template openings unless it's a direct user highlight
    const isUserNews = item.teams.includes(C.club.name);
    if (!isUserNews && recentSigs.has(sig)) continue;
    existingHeadlines.add(item.headline);
    recentSigs.add(sig);
    fresh.push(item);
  }
  C.news = [...fresh, ...(C.news || [])].slice(0, 80);
}

/**
 * Generates a richly varied editorial match chronicle for the user's own Legend match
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
    const headlines = [
      `¡Batacazo! ${C.club.name} tumba al Partner ${fixture.opponentName} con recital de ${p.username}`,
      `Golpe sobre la mesa: ${p.username} y ${C.club.name} derriban a ${fixture.opponentName} (${opts.scoreStr})`,
      `El circuito abierto ruge: ${C.club.name} deja sin respuestas al Partner ${fixture.opponentName}`,
      `Noche inolvidable de ${p.username} (${opts.userRating.toFixed(2)} R2.0) para tumbar a ${fixture.opponentName}`
    ];
    const bodies = [
      `En ${fixture.stageLabel}, el conjunto de circuito abierto ${C.club.name} sorprendió al circuito al imponerse ${opts.scoreStr} (${mapSummary}). ${p.username} brilló jugando ${opts.userAgent} con ${opts.userAcs} ACS, ${opts.userRating.toFixed(2)} de Rating 2.0 y ${opts.userKills}/${opts.userDeaths}/${opts.userAssists}.`,
      `Con un plan valiente y máxima sangre fría en rondas cerradas, ${C.club.name} derrotó ${opts.scoreStr} a ${fixture.opponentName} (${mapSummary}). ${p.username} firmó ${opts.userKills} bajas con ${opts.userAgent} y silenció por completo a los pronósticos.`,
      `El modelo abierto vuelve a dar espectáculo en ${fixture.stageLabel}: ${C.club.name} superó a ${fixture.opponentName} (${mapSummary}) apoyado en un descomunal ${p.username} (${opts.userAcs} ACS · ${opts.userRating.toFixed(2)} R2.0).`
    ];
    return createLegendEditorialItem(C, {
      cat: "UPSET",
      source: pick(["VLR.GG CRÓNICA", "COBERTURA OPEN QUALIFIER", "BROADCAST DESK"]),
      headline: pick(headlines),
      body: pick(bodies),
      quote: pick(UPSET_QUOTES),
      teams: [C.club.name, fixture.opponentName],
      hot: true
    });
  }

  if (opts.won && (opts.isMvp || opts.userRating >= 1.22)) {
    const mvpHeadlines = [
      `Recital absoluto de ${p.username} (${opts.userRating.toFixed(2)} R2.0) en el triunfo de ${C.club.name}`,
      `${p.username} toma el control total con ${opts.userAgent} y guía a ${C.club.name} (${opts.scoreStr})`,
      `Exhibición MVP de ${p.username} (${opts.userAcs} ACS): ${fixture.opponentName} no encontró respuestas`,
      `${p.username} desarma a ${fixture.opponentName} en ${fixture.stageLabel} con una serie impecable`,
      `Masterclass de ${p.username} (${opts.userKills}/${opts.userDeaths}/${opts.userAssists}) para catapultar a ${C.club.name}`,
      `Imparable en el servidor: ${p.username} domina el cruce frente a ${fixture.opponentName}`
    ];
    const eliteHeadlines = [
      `${p.username} firma una tarjeta de élite (${opts.userAcs} ACS) para guiar a ${C.club.name}`,
      `Peso pesado en ${C.club.name}: ${p.username} marca diferencias con ${opts.userAgent}`,
      `${C.club.name} doblega ${opts.scoreStr} a ${fixture.opponentName} al ritmo de ${p.username}`,
      `Sólida actuación de ${p.username} (${opts.userRating.toFixed(2)} R2.0) en el avance de ${C.club.name}`
    ];
    const bodies = [
      `En ${fixture.stageLabel}, ${C.club.name} encontró en ${p.username} (${opts.userAgent}) a su faro ofensivo para cerrar el ${opts.scoreStr} sobre ${fixture.opponentName} (${mapSummary}). Su registro de ${opts.userKills}/${opts.userDeaths}/${opts.userAssists} confirma su gran momento en VCT ${C.season}.`,
      `Con ${opts.userAcs} de ACS y ${opts.userRating.toFixed(2)} de Rating 2.0, ${p.username} marcó el pulso de toda la serie ante ${fixture.opponentName} (${mapSummary}). El quinteto de ${C.club.name} capitalizó cada apertura para sellar el ${opts.scoreStr}.`,
      `${fixture.opponentName} intentó ajustar el veto, pero ${p.username} dominó cada intercambio clave jugando ${opts.userAgent} (${opts.userKills}/${opts.userDeaths}/${opts.userAssists}). ${C.club.name} se lleva un triunfo contundente (${mapSummary}) en ${fixture.stageLabel}.`,
      `Actuación de bandera para ${p.username}: su temple en rondas armadas y su eficacia con ${opts.userAgent} inclinaron la balanza en el ${opts.scoreStr} de ${C.club.name} frente a ${fixture.opponentName} (${mapSummary}).`
    ];
    return createLegendEditorialItem(C, {
      cat: "OFICIAL",
      source: opts.isMvp
        ? pick(["VLR.GG MVP", "BROADCAST DESK", "MESA DE ANÁLISIS"])
        : pick(["SPIKE.GG ANÁLISIS", "VLR.GG CRÓNICA", "INFORME TÉCNICO"]),
      headline: opts.isMvp ? pick(mvpHeadlines) : pick(eliteHeadlines),
      body: pick(bodies),
      quote: pick(MVP_QUOTES),
      teams: [C.club.name, fixture.opponentName],
      hot: opts.isMvp
    });
  }

  if (!opts.won && (fixture.isElimination || C.club.tier === "PARTNER")) {
    const lossHeadlines = [
      `Alarma en ${C.club.name}: caída ${opts.scoreStr} ante ${fixture.opponentName} en ${fixture.stageLabel}`,
      `Golpe duro para ${C.club.name}: ${fixture.opponentName} se lleva la serie ${opts.scoreStr}`,
      `Noche cuesta arriba para ${p.username} y ${C.club.name} frente a un firme ${fixture.opponentName}`,
      `${fixture.opponentName} frena el impulso de ${C.club.name} (${opts.scoreStr}) en ${fixture.stageLabel}`
    ];
    const lossBodies = [
      `${fixture.opponentName} impuso su lectura desde el inicio (${mapSummary}) y puso bajo presión a ${C.club.name}. ${p.username} cerró con ${opts.userRating.toFixed(2)} R2.0 y ${opts.userAcs} ACS (${opts.userKills}/${opts.userDeaths}/${opts.userAssists}) jugando ${opts.userAgent}.`,
      `A pesar de los intentos de reacción de ${p.username} con ${opts.userAgent} (${opts.userAcs} ACS), ${C.club.name} cedió los tramos decisivos ante ${fixture.opponentName} (${mapSummary}) y deberá corregir detalles rápido.`,
      `El plan táctico de ${fixture.opponentName} neutralizó las ejecuciones de ${C.club.name} (${mapSummary}). Con ${opts.userKills}/${opts.userDeaths}/${opts.userAssists}, ${p.username} buscará pasar página antes de la próxima jornada.`
    ];
    return createLegendEditorialItem(C, {
      cat: "DRAMA",
      source: pick(["SPIKE.GG ANÁLISIS", "VLR.GG CRÓNICA", "MESA DE CASTERS"]),
      headline: pick(lossHeadlines),
      body: pick(lossBodies),
      quote: pick(LOSS_QUOTES),
      teams: [C.club.name, fixture.opponentName],
      hot: fixture.isElimination
    });
  }

  return null;
}

/**
 * Generates 2–4 rich editorial stories covering the ENTIRE global VCT ecosystem
 * (all 4 regions: Americas, EMEA, Pacific, China + Open Qualifiers & Play-Ins),
 * deduplicating recent headlines, templates, and featured clubs so consecutive cards stay fresh.
 * Strictly READ-ONLY over dbTeams, dbCoaches, dbMeta, and OPEN_CIRCUIT_CLUBS.
 */
export function generateGlobalLegendNewsBatch(
  C: LegendCareerState,
  dbTeams: Record<string, Player[]>,
  dbCoaches: Record<string, Coach>,
  dbMeta: Record<string, TeamMeta>,
  count = 3
): LegendNewsItem[] {
  const phaseMeta = getPhaseMeta(C.phase, C.season, C.club.territory);
  const pool =
    C.activeMapPool.length >= 3
      ? C.activeMapPool
      : (["Ascent", "Lotus", "Split", "Bind"] as MapName[]);
  const regions: Region[] = ["AMERICAS", "EMEA", "PACIFIC", "CHINA"];
  const allPartnerNames = Object.keys(dbTeams).filter(
    (name) => name !== C.club.name && Array.isArray(dbTeams[name]) && dbTeams[name].length > 0
  );
  if (allPartnerNames.length < 2) return [];

  // Track clubs featured in the latest 6 stories so we spread coverage widely!
  const recentTeams = new Set<string>(
    (C.news || [])
      .slice(0, 6)
      .flatMap((n) => n.teams || [])
  );
  const usedInBatch = new Set<string>();

  const pickFreshFrom = <T extends string>(list: T[], fallback: T[]): T => {
    const fresh = list.filter((x) => !usedInBatch.has(x) && !recentTeams.has(x));
    if (fresh.length) return pick(fresh);
    const semiFresh = list.filter((x) => !usedInBatch.has(x));
    if (semiFresh.length) return pick(semiFresh);
    return pick(list.length ? list : fallback);
  };

  const partnersByRegion = (reg: Region) =>
    allPartnerNames.filter((name) => dbMeta[name]?.reg === reg);

  const openByRegion = (reg: Region) =>
    OPEN_CIRCUIT_CLUBS.filter((oc) => oc.territory === reg && oc.name !== C.club.name);

  const generators: Array<() => LegendNewsItem | null> = [
    // 1. Rival Star MVP Performance (6 distinct headline/body styles)
    () => {
      const reg = pick(regions);
      const list = partnersByRegion(reg);
      const candidates = list.length >= 2 ? list : allPartnerNames;
      const winner = pickFreshFrom(candidates, allPartnerNames);
      const loserPool = candidates.filter((n) => n !== winner);
      const loser = pickFreshFrom(loserPool, allPartnerNames.filter((n) => n !== winner));
      const roster = dbTeams[winner];
      if (!winner || !loser || !roster?.length) return null;

      usedInBatch.add(winner);
      usedInBatch.add(loser);

      const sortedPlayers = [...roster].sort((a, b) => b.aim + b.fd - (a.aim + a.fd));
      const star = sortedPlayers[Math.floor(Math.random() * Math.min(4, sortedPlayers.length))];
      const is20 = Math.random() < 0.55;
      const mapsStr = makeScoreline(pool, is20 ? 2 : 3);
      const seriesScore = is20 ? "2-0" : "2-1";
      const acs = 236 + Math.floor(Math.random() * 62);
      const rating = (1.3 + Math.random() * 0.4).toFixed(2);
      const kills = (is20 ? 39 : 57) + Math.floor(Math.random() * 17);
      const deaths = (is20 ? 23 : 37) + Math.floor(Math.random() * 11);
      const assists = 7 + Math.floor(Math.random() * 14);
      const leagueName = REGION_LEAGUE_LABEL[dbMeta[winner]?.reg || reg];

      const templates = [
        {
          source: "VLR.GG MVP",
          headline: `Recital de ${star.n} (${rating} R2.0) en el triunfo ${seriesScore} de ${winner}`,
          body: `${star.n} convirtió la jornada de ${leagueName} (${phaseMeta.short}) en su escenario propio ante ${loser}. Con ${acs} ACS y ${kills}/${deaths}/${assists} como ${star.r}, marcó la pauta de la serie (${mapsStr}).`
        },
        {
          source: "SPIKE.GG ANÁLISIS",
          headline: `${star.n} firma ${acs} ACS y lidera la barrida táctica de ${winner} sobre ${loser}`,
          body: `Sin dar respiro desde las rondas de pistolas, ${winner} superó ${seriesScore} a ${loser} (${mapsStr}) en ${leagueName}. ${star.n} terminó con ${rating} de Rating 2.0 y ${kills} bajas decisivas.`
        },
        {
          source: "BROADCAST DESK",
          headline: `Noche de superestrella: ${star.n} desarma a ${loser} en ${leagueName}`,
          body: `La defensa de ${loser} jamás encontró antídoto contra el ritmo de ${star.n} (${kills}/${deaths}/${assists}). ${winner} suma puntos vitales en ${phaseMeta.short} tras imponerse ${seriesScore} (${mapsStr}).`
        },
        {
          source: "INFORME TÉCNICO",
          headline: `${winner} impone jerarquía en ${leagueName} con un ${star.n} intratable`,
          body: `En un duelo de alto voltaje (${mapsStr}), ${star.n} respondió en cada clutch y cerró con ${acs} ACS y ${rating} R2.0 para inclinar el ${seriesScore} a favor de ${winner}.`
        },
        {
          source: "MESA DE ANÁLISIS",
          headline: `El estado de gracia de ${star.n} impulsa a ${winner} en ${phaseMeta.short}`,
          body: `Jugando ${star.r} con precisión quirúrgica (${kills}/${deaths}/${assists}), ${star.n} fue la gran figura en el ${seriesScore} sobre ${loser} (${mapsStr}) y se mete en la conversación por el MVP del año.`
        }
      ];

      const chosen = pick(templates);
      return createLegendEditorialItem(C, {
        cat: "OFICIAL",
        source: chosen.source,
        headline: chosen.headline,
        body: chosen.body,
        quote: pick(MVP_QUOTES),
        teams: [winner, loser],
        hot: parseFloat(rating) >= 1.52
      });
    },

    // 2. Open Qualifier / Game Changers / Play-In Giant-Killing Upset (6 varied styles)
    () => {
      const reg = pick(regions);
      const openList = openByRegion(reg);
      const partnerList = partnersByRegion(reg);
      const freshOpen = openList.filter((o) => !usedInBatch.has(o.name) && !recentTeams.has(o.name));
      const openClub = freshOpen.length
        ? pick(freshOpen)
        : openList.length
          ? pick(openList)
          : pick(OPEN_CIRCUIT_CLUBS.filter((o) => o.name !== C.club.name));
      const partner = pickFreshFrom(partnerList, allPartnerNames);
      if (!openClub || !partner) return null;

      usedInBatch.add(openClub.name);
      usedInBatch.add(partner);

      const starAlias = pick(OPEN_CLUB_STAR_NAMES);
      const is20 = Math.random() < 0.3;
      const score = is20 ? "2-0" : "2-1";
      const mapsStr = makeScoreline(pool, is20 ? 2 : 3);
      const leagueName = REGION_LEAGUE_LABEL[openClub.territory];
      const isGc = openClub.tier === "GAME_CHANGERS";
      const tierText = isGc ? "Game Changers" : "Circuito Abierto";

      const templates = [
        {
          source: isGc ? "VLR.GG CRÓNICA" : "COBERTURA OPEN QUALIFIER",
          headline: `¡Batacazo en ${leagueName}! ${openClub.name} derriba a ${partner} (${score})`,
          body: `${openClub.name} (${tierText}) rompió todas las quinielas al doblegar al Partner ${partner} (${mapsStr}). Con ${starAlias} encendido y un veto impecable de DT ${openClub.coachName}, sacuden el tablero de VCT ${C.season}.`
        },
        {
          source: "BROADCAST DESK",
          headline: `Sorpresa mayúscula: ${openClub.name} silencia a ${partner} en serie ${score}`,
          body: `Nadie esperaba este guion en ${leagueName}: el quinteto dirigido por DT ${openClub.coachName} dominó las rondas armadas (${mapsStr}) con ${starAlias} firmando múltiples clutches frente a ${partner}.`
        },
        {
          source: "SPIKE.GG ANÁLISIS",
          headline: `El circuito abierto golpea fuerte: ${partner} cae ante ${openClub.name}`,
          body: `Sin complejos ni respeto por el escudo Partner, ${openClub.name} castigó cada rotación tardía de ${partner} (${mapsStr}). ${starAlias} fue la pesadilla constante en aperturas.`
        },
        {
          source: "VLR.GG UPSET",
          headline: `${openClub.name} firma la gesta de la jornada frente a ${partner} en ${leagueName}`,
          body: `Desde ${tierText} hasta tumbar a un gigante de franquicia: ${openClub.name} cerró el ${score} (${mapsStr}) con temple de hierro bajo la pizarra de DT ${openClub.coachName}.`
        },
        {
          source: "MESA DE CASTERS",
          headline: `Alarma Partner en ${leagueName}: ${openClub.name} exhibe a ${partner} (${score})`,
          body: `El formato abierto de VCT ${C.season} vuelve a regalar drama puro. ${starAlias} encabezó la ofensiva de ${openClub.name} en un memorable ${mapsStr} que deja tocado a ${partner}.`
        }
      ];

      const chosen = pick(templates);
      return createLegendEditorialItem(C, {
        cat: "UPSET",
        source: chosen.source,
        headline: chosen.headline,
        body: chosen.body,
        quote: pick(UPSET_QUOTES),
        teams: [openClub.name, partner],
        hot: true
      });
    },

    // 3. Scrim Leaks & Roster Mania Rumors (5 varied styles)
    () => {
      const reg = pick(regions);
      const partnerList = partnersByRegion(reg);
      const club = pickFreshFrom(partnerList, allPartnerNames);
      const faPool = NOTABLE_FREE_AGENTS[dbMeta[club]?.reg || reg] || NOTABLE_FREE_AGENTS.AMERICAS;
      const targetPlayer = pick(faPool);
      const rivalClub = pickFreshFrom(
        partnerList.filter((n) => n !== club),
        allPartnerNames.filter((n) => n !== club)
      );
      const mapFocus = pick(pool);
      const leagueName = REGION_LEAGUE_LABEL[dbMeta[club]?.reg || reg];

      usedInBatch.add(club);

      const templates = [
        {
          source: "SCRIM LEAKS",
          headline: `Avistado en scrims: ${club} prueba al agente libre ${targetPlayer}`,
          body: `Capturas filtradas desde los servidores privados de ${leagueName} muestran a ${club} ensayando ejecuciones en ${mapFocus} junto a ${targetPlayer} antes del tramo decisivo de ${phaseMeta.label}.`,
          teams: [club]
        },
        {
          source: "VLR.GG INSIDER",
          headline: `Puja abierta en ${leagueName}: ${club} y ${rivalClub} siguen de cerca a ${targetPlayer}`,
          body: `Fuentes del mercado señalan que ambas directivas ya iniciaron sondeos por ${targetPlayer} pensando en reforzar su quinteto antes del próximo Roster Lock.`,
          teams: [club, rivalClub]
        },
        {
          source: "MERCADO VCT",
          headline: `Radar de scouting: ${club} observa joyas del Open Qualifier de ${leagueName}`,
          body: `Con el gran nivel mostrado por los equipos abiertos en VCT ${C.season}, el cuerpo técnico de ${club} envió analistas a seguir scrims subregionales buscando un perfil agresivo.`,
          teams: [club]
        },
        {
          source: "SCRIM LEAKS",
          headline: `¿Cambio de roles en ${club}? Prueban una alineación alternativa en ${mapFocus}`,
          body: `Rivales que entrenaron ayer contra ${club} reportan ajustes llamativos en la distribución de agentes y sesiones a puerta cerrada con ${targetPlayer}.`,
          teams: [club]
        },
        {
          source: "RADIO VESTUARIO",
          headline: `Movimientos silenciosos: ${club} prepara oferta de renovación antes de Roster Mania`,
          body: `Para evitar la fuga de talento hacia ${rivalClub}, la gerencia de ${club} trabaja a contrarreloj en blindar a su núcleo titular con miras al cierre de ${C.season}.`,
          teams: [club, rivalClub]
        }
      ];

      const chosen = pick(templates);
      return createLegendEditorialItem(C, {
        cat: "RUMOR",
        source: chosen.source,
        headline: chosen.headline,
        body: chosen.body,
        quote: pick(RUMOR_QUOTES),
        teams: chosen.teams,
        hot: false
      });
    },

    // 4. Coach Tactical Debate & Rivalries (5 varied styles)
    () => {
      const reg = pick(regions);
      const partnerList = partnersByRegion(reg);
      const candidates = partnerList.length >= 2 ? partnerList : allPartnerNames;
      const clubA = pickFreshFrom(candidates, allPartnerNames);
      const clubB = pickFreshFrom(
        candidates.filter((n) => n !== clubA),
        allPartnerNames.filter((n) => n !== clubA)
      );
      const coachA = dbCoaches[clubA];
      const mapFocus = pick(pool);
      const agentA = pick(META_AGENTS);
      const leagueName = REGION_LEAGUE_LABEL[dbMeta[clubA]?.reg || reg];

      usedInBatch.add(clubA);
      if (clubB) usedInBatch.add(clubB);

      const templates = [
        {
          source: "VLR.GG RIVALIDADES",
          headline: `Tensión máxima en ${leagueName}: ${clubA} y ${clubB} calientan su próximo cruce`,
          body: `Con los Championship Points de T${C.season} al rojo vivo en ${phaseMeta.short}, ambos quintetos intercambiaron dardos tras sus últimos bloques de scrims en ${mapFocus}.`,
          quote: `"Contra ${clubB} ya no existen partidos amistosos." — Vestuario de ${clubA}`,
          teams: [clubA, clubB],
          hot: true
        },
        {
          source: "SPIKE.GG ANÁLISIS",
          headline: `Debate táctico: cuestionan la apuesta de DT ${coachA?.n || "Head Coach"} con ${agentA} en ${clubA}`,
          body: `Tras insistir con composiciones sin centinela puro en ${mapFocus}, los analistas debaten si la pizarra de ${clubA} resistirá la presión de Playoffs en ${leagueName}.`,
          quote: pick(DRAMA_QUOTES),
          teams: [clubA],
          hot: false
        },
        {
          source: "MESA DE CASTERS",
          headline: `Choque de estilos en ${leagueName}: el macro de ${clubA} contra el caos de ${clubB}`,
          body: `Los analistas están divididos antes de un posible cruce decisivo en ${phaseMeta.label}. Mientras ${clubA} confía en protocolos lentos, ${clubB} lidera el circuito en ritmo de entrada.`,
          quote: pick(DRAMA_QUOTES),
          teams: [clubA, clubB],
          hot: false
        },
        {
          source: "CRÓNICA REGIONAL",
          headline: `Presión en el banquillo: ${clubA} necesita reaccionar tras un inicio irregular`,
          body: `La afición exige respuestas en ${leagueName} después de varios mapas cerrados que se escaparon en el post-plant. DT ${coachA?.n || "el cuerpo técnico"} pidió paciencia y ajustes en ${mapFocus}.`,
          quote: pick(DRAMA_QUOTES),
          teams: [clubA],
          hot: true
        }
      ];

      const chosen = pick(templates);
      return createLegendEditorialItem(C, {
        cat: "DRAMA",
        source: chosen.source,
        headline: chosen.headline,
        body: chosen.body,
        quote: chosen.quote,
        teams: chosen.teams,
        hot: chosen.hot
      });
    },

    // 5. Partner Play-In Pressure & Open Payout Milestones (4 varied styles)
    () => {
      const reg = pick(regions);
      const openList = openByRegion(reg);
      const partnerList = partnersByRegion(reg);
      const oc = openList.length
        ? pick(openList)
        : pick(OPEN_CIRCUIT_CLUBS.filter((o) => o.name !== C.club.name));
      const partner = pickFreshFrom(partnerList, allPartnerNames);
      const leagueName = REGION_LEAGUE_LABEL[oc.territory];

      usedInBatch.add(oc.name);
      usedInBatch.add(partner);

      const templates = [
        {
          cat: "OFICIAL" as LegendNewsCategory,
          source: "COBERTURA OPEN QUALIFIER",
          headline: `${oc.name} sella boleto LAN en ${leagueName} y cobra el bono de $100,000 USD`,
          body: `El proyecto dirigido por DT ${oc.coachName} confirma la fuerza del sistema abierto VCT ${C.season}: tras superar la llave subregional, garantiza su pago fijo y desafía a las franquicias Partner.`,
          quote: `"Cada jugador del circuito abierto sueña con pisar el escenario LAN y demostrar que pertenece al Tier 1." — Mesa de Casters`,
          teams: [oc.name],
          hot: false
        },
        {
          cat: "DRAMA" as LegendNewsCategory,
          source: "MESA DE CASTERS",
          headline: `Alerta Play-Ins en ${leagueName}: ${partner} siente el aliento de ${oc.name}`,
          body: `Sin red de seguridad para los Partners fuera del Top 3, cualquier tropiezo enviará a ${partner} a defender su plaza LAN frente a equipos hambrientos como ${oc.name}.`,
          quote: pick(DRAMA_QUOTES),
          teams: [partner, oc.name],
          hot: true
        },
        {
          cat: "OFICIAL" as LegendNewsCategory,
          source: "VCT FINANZAS",
          headline: `Impulso al Tier 2: ${oc.name} reinvierte sus ganancias LAN en staff técnico`,
          body: `Tras asegurar su presencia presencial en ${leagueName}, la organización de DT ${oc.coachName} suma analista de datos y bootcamp extendido para plantar cara a clubes como ${partner}.`,
          quote: `"Los pagos fijos garantizados han profesionalizado por completo el circuito abierto." — VLR.GG`,
          teams: [oc.name],
          hot: false
        }
      ];

      const chosen = pick(templates);
      return createLegendEditorialItem(C, {
        cat: chosen.cat,
        source: chosen.source,
        headline: chosen.headline,
        body: chosen.body,
        quote: chosen.quote,
        teams: chosen.teams,
        hot: chosen.hot
      });
    },

    // 6. NEW ARCHETYPE: Power Ranking Surge & Unbeaten Streaks (OFICIAL)
    () => {
      const reg = pick(regions);
      const partnerList = partnersByRegion(reg);
      const club = pickFreshFrom(partnerList, allPartnerNames);
      const roster = dbTeams[club] || [];
      const star = roster[0]?.n || "su estrella";
      const coach = dbCoaches[club]?.n || "su cuerpo técnico";
      const mapFav = pick(pool);
      const streak = 4 + Math.floor(Math.random() * 5);
      const leagueName = REGION_LEAGUE_LABEL[dbMeta[club]?.reg || reg];

      usedInBatch.add(club);

      const templates = [
        {
          source: "VLR.GG POWER RANKING",
          headline: `Racha imparable: ${club} suma ${streak} mapas seguidos sin derrota en ${leagueName}`,
          body: `Bajo la batuta de DT ${coach} y con ${star} liderando en impacto de primera sangre, ${club} se coloca en la cima del Power Ranking de ${phaseMeta.short} con dominio total en ${mapFav}.`
        },
        {
          source: "SPIKE.GG DATOS",
          headline: `Fortaleza impenetrable: ${club} lidera el circuito con 74% de efectividad en ${mapFav}`,
          body: `Los números avanzados colocan a ${club} como el rival a evitar en el veto. El bloque liderado por ${star} convierte cada ventaja de primera baja en ronda asegurada.`
        },
        {
          source: "BROADCAST DESK",
          headline: `${club} dispara sus opciones de Champions tras un arranque arrollador en ${phaseMeta.short}`,
          body: `Con una disciplina defensiva envidiable y ${streak} victorias consecutivas en mapas oficiales, el conjunto de ${leagueName} manda un mensaje claro al resto de regiones.`
        }
      ];

      const chosen = pick(templates);
      return createLegendEditorialItem(C, {
        cat: "OFICIAL",
        source: chosen.source,
        headline: chosen.headline,
        body: chosen.body,
        quote: pick(MVP_QUOTES),
        teams: [club],
        hot: false
      });
    },

    // 7. NEW ARCHETYPE: Map Meta & Agent Innovation (OFICIAL / RUMOR)
    () => {
      const reg = pick(regions);
      const partnerList = partnersByRegion(reg);
      const club = pickFreshFrom(partnerList, allPartnerNames);
      const mapFocus = pick(pool);
      const agentFocus = pick(META_AGENTS);
      const leagueName = REGION_LEAGUE_LABEL[dbMeta[club]?.reg || reg];

      usedInBatch.add(club);

      const templates = [
        {
          source: "SPIKE.GG LAB",
          headline: `Revolución del meta en ${mapFocus}: ${agentFocus} supera el 65% de pickrate en ${leagueName}`,
          body: `Varios equipos encabezados por ${club} están redefiniendo cómo se juega ${mapFocus} en VCT ${C.season}. Las nuevas utilidades combinadas con ${agentFocus} obligan a replantear los vetos semanales.`
        },
        {
          source: "MESA TÁCTICA",
          headline: `Laboratorio abierto: ${club} populariza un nuevo setup de ${agentFocus} en ${mapFocus}`,
          body: `Desde la última jornada de ${phaseMeta.short}, analistas de las cuatro regiones estudian las ejecuciones tardías que ${club} estrenó en ${mapFocus} con resultados demoledores.`
        }
      ];

      const chosen = pick(templates);
      return createLegendEditorialItem(C, {
        cat: "OFICIAL",
        source: chosen.source,
        headline: chosen.headline,
        body: chosen.body,
        quote: pick(META_QUOTES),
        teams: [club],
        hot: false
      });
    },

    // 8. NEW ARCHETYPE: Zone Mixte / Viral Player Statement (DRAMA)
    () => {
      const reg = pick(regions);
      const partnerList = partnersByRegion(reg);
      const clubA = pickFreshFrom(partnerList, allPartnerNames);
      const clubB = pickFreshFrom(
        partnerList.filter((n) => n !== clubA),
        allPartnerNames.filter((n) => n !== clubA)
      );
      const rosterA = dbTeams[clubA] || [];
      const speaker = rosterA.length ? pick(rosterA).n : "el capitán";
      const leagueName = REGION_LEAGUE_LABEL[dbMeta[clubA]?.reg || reg];

      usedInBatch.add(clubA);

      return createLegendEditorialItem(C, {
        cat: "DRAMA",
        source: "ZONA MIXTA VCT",
        headline: `${speaker} (${clubA}) lanza un dardo directo a ${clubB} en zona mixta`,
        body: `Tras terminar su bloque de prensa en ${leagueName}, ${speaker} aseguró que el estilo predecible de ${clubB} no aguantará una serie al mejor de cinco en playoffs de ${phaseMeta.label}.`,
        quote: `"En fase regular cualquiera brilla, pero cuando llegue el escenario grande veremos quién aguanta la presión." — ${speaker}`,
        teams: clubB ? [clubA, clubB] : [clubA],
        hot: false
      });
    },

    // 9. Global Tour Venue Preview (Dynamic Rotating City & Arena)
    () => {
      const venues = getSeasonVenues(C.season);
      const isChampNext = C.phase === "CUP_2" || C.phase === "CHAMPIONS" || C.phase === "PLAYINS_C2";
      const isM2Next = C.phase === "CUP_1" || C.phase === "MASTERS_2" || C.phase === "PLAYINS_C1";
      const target = isChampNext ? venues.champions : isM2Next ? venues.masters2 : venues.masters1;
      const tourName = isChampNext
        ? `VALORANT Champions ${target.city} ${C.season}`
        : `VCT Masters ${target.city}`;
      const favClub = pickFreshFrom(allPartnerNames, allPartnerNames);
      usedInBatch.add(favClub);

      return createLegendEditorialItem(C, {
        cat: "OFICIAL",
        source: "VCT GLOBAL TOUR",
        headline: `Cuenta regresiva en ${target.city}: el ${target.arena} espera por ${tourName}`,
        body: `Entradas agotadas en ${target.city} (${target.country}) para recibir a la élite de las cuatro regiones internacionales. ${favClub} figura entre los grandes candidatos a brillar sobre el escenario del ${target.arena}.`,
        quote: `"Jugar un LAN en el ${target.arena} con el público de ${target.city} es uno de los mayores sueños del circuito." — Broadcast Desk`,
        teams: [favClub],
        hot: isChampNext
      });
    }
  ];

  // Shuffle generator order so every batch combines diverse categories, outlets & regions
  const order = [...generators].sort(() => Math.random() - 0.5);
  const out: LegendNewsItem[] = [];
  for (const gen of order) {
    if (out.length >= count) break;
    const item = gen();
    if (item) out.push(item);
  }
  return out;
}

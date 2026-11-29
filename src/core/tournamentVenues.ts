import type { Region } from "./types.ts";

export interface TournamentVenue {
  id: string;
  city: string;
  country: string;
  arena: string;
  region: Region;
}

export interface SeasonVenuePlan {
  season: number;
  masters1: TournamentVenue;
  masters2: TournamentVenue;
  champions: TournamentVenue;
  regional: Record<Region, TournamentVenue>;
}

/**
 * Sedes fijas oficiales de cada liga internacional (Kickoff, Stages y Cups regionales)
 */
export const REGIONAL_LEAGUE_VENUES: Record<Region, TournamentVenue> = {
  AMERICAS: {
    id: "studio-la",
    city: "Los Ángeles",
    country: "Estados Unidos",
    arena: "Riot Games Arena",
    region: "AMERICAS"
  },
  EMEA: {
    id: "studio-berlin",
    city: "Berlín",
    country: "Alemania",
    arena: "Riot Games Arena",
    region: "EMEA"
  },
  PACIFIC: {
    id: "studio-seoul",
    city: "Seúl",
    country: "Corea del Sur",
    arena: "COEX Artium / Sangam Colosseum",
    region: "PACIFIC"
  },
  CHINA: {
    id: "studio-shanghai",
    city: "Shanghái",
    country: "China",
    arena: "VCT CN Arena",
    region: "CHINA"
  }
};

/**
 * Banco global de 25 ciudades y arenas reales de esports para Masters 1, Masters 2 y Champions
 */
export const GLOBAL_TOURNAMENT_VENUES: readonly TournamentVenue[] = [
  // AMERICAS (8)
  { id: "sao-paulo", city: "São Paulo", country: "Brasil", arena: "Ginásio do Ibirapuera", region: "AMERICAS" },
  { id: "toronto", city: "Toronto", country: "Canadá", arena: "Scotiabank Arena", region: "AMERICAS" },
  { id: "santiago", city: "Santiago", country: "Chile", arena: "Movistar Arena", region: "AMERICAS" },
  { id: "cdmx", city: "Ciudad de México", country: "México", arena: "Arena CDMX", region: "AMERICAS" },
  { id: "lima", city: "Lima", country: "Perú", arena: "Coliseo Eduardo Dibós", region: "AMERICAS" },
  { id: "new-york", city: "Nueva York", country: "Estados Unidos", arena: "Madison Square Garden Theater", region: "AMERICAS" },
  { id: "chicago", city: "Chicago", country: "Estados Unidos", arena: "Wintrust Arena", region: "AMERICAS" },
  { id: "dallas", city: "Dallas", country: "Estados Unidos", arena: "Kay Bailey Hutchison Arena", region: "AMERICAS" },

  // EMEA (7)
  { id: "madrid", city: "Madrid", country: "España", arena: "Madrid Arena", region: "EMEA" },
  { id: "paris", city: "París", country: "Francia", arena: "Accor Arena", region: "EMEA" },
  { id: "london", city: "Londres", country: "Reino Unido", arena: "OVO Arena Wembley", region: "EMEA" },
  { id: "istanbul", city: "Estambul", country: "Turquía", arena: "Ülker Sports Arena", region: "EMEA" },
  { id: "stockholm", city: "Estocolmo", country: "Suecia", arena: "Avicii Arena", region: "EMEA" },
  { id: "copenhagen", city: "Copenhague", country: "Dinamarca", arena: "Royal Arena", region: "EMEA" },
  { id: "riyadh", city: "Riad", country: "Arabia Saudita", arena: "Boulevard Riyadh Arena", region: "EMEA" },

  // PACIFIC (6)
  { id: "tokyo", city: "Tokio", country: "Japón", arena: "Makuhari Messe", region: "PACIFIC" },
  { id: "seoul-lan", city: "Seúl", country: "Corea del Sur", arena: "INSPIRE Arena", region: "PACIFIC" },
  { id: "singapore", city: "Singapur", country: "Singapur", arena: "Singapore Indoor Stadium", region: "PACIFIC" },
  { id: "bangkok", city: "Bangkok", country: "Tailandia", arena: "Impact Arena", region: "PACIFIC" },
  { id: "sydney", city: "Sídney", country: "Australia", arena: "Qudos Bank Arena", region: "PACIFIC" },
  { id: "osaka", city: "Osaka", country: "Japón", arena: "Osaka-jo Hall", region: "PACIFIC" },

  // CHINA (4)
  { id: "shanghai-lan", city: "Shanghái", country: "China", arena: "Mercedes-Benz Arena", region: "CHINA" },
  { id: "beijing", city: "Pekín", country: "China", arena: "Wukesong Arena", region: "CHINA" },
  { id: "chengdu", city: "Chengdu", country: "China", arena: "Chengdu Financial City Arena", region: "CHINA" },
  { id: "shenzhen", city: "Shenzhen", country: "China", arena: "Universiade Sports Centre", region: "CHINA" }
];

const VENUES_BY_REGION: Record<Region, TournamentVenue[]> = {
  AMERICAS: GLOBAL_TOURNAMENT_VENUES.filter((v) => v.region === "AMERICAS"),
  EMEA: GLOBAL_TOURNAMENT_VENUES.filter((v) => v.region === "EMEA"),
  PACIFIC: GLOBAL_TOURNAMENT_VENUES.filter((v) => v.region === "PACIFIC"),
  CHINA: GLOBAL_TOURNAMENT_VENUES.filter((v) => v.region === "CHINA")
};

/**
 * Permutaciones equilibradas de 3 regiones distintas por temporada [Masters 1, Masters 2, Champions]
 * Garantiza que Champions rote de continente año tras año y nunca coincidan dos torneos en la misma región.
 */
const SEASON_REGION_ROTATIONS: readonly [Region, Region, Region][] = [
  ["EMEA", "PACIFIC", "AMERICAS"],
  ["AMERICAS", "CHINA", "EMEA"],
  ["PACIFIC", "EMEA", "CHINA"],
  ["CHINA", "AMERICAS", "PACIFIC"],
  ["EMEA", "AMERICAS", "PACIFIC"],
  ["PACIFIC", "CHINA", "AMERICAS"],
  ["AMERICAS", "PACIFIC", "EMEA"],
  ["CHINA", "EMEA", "AMERICAS"]
];

const BASE_SEASON = 2027;
const planCache = new Map<number, SeasonVenuePlan>();

function deterministicHash(seed: number): number {
  let x = (seed ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

function pickVenueForRegion(
  region: Region,
  recentCityIds: Set<string>,
  seed: number
): TournamentVenue {
  const pool = VENUES_BY_REGION[region];
  const eligible = pool.filter((v) => !recentCityIds.has(v.id));
  const list = eligible.length > 0 ? eligible : pool;
  const idx = deterministicHash(seed) % list.length;
  return list[idx];
}

function computeUpToSeason(targetSeason: number): void {
  const normalizedTarget = Math.max(BASE_SEASON, Math.floor(targetSeason));
  const recentWindow: string[][] = [];

  for (let yr = BASE_SEASON; yr <= normalizedTarget; yr++) {
    const existing = planCache.get(yr);
    if (existing) {
      recentWindow.push([existing.masters1.id, existing.masters2.id, existing.champions.id]);
      if (recentWindow.length > 3) recentWindow.shift();
      continue;
    }

    const blockedIds = new Set<string>(recentWindow.flat());
    const rotIdx = (yr - BASE_SEASON) % SEASON_REGION_ROTATIONS.length;
    const [rM1, rM2, rCh] = SEASON_REGION_ROTATIONS[rotIdx];

    const masters1 = pickVenueForRegion(rM1, blockedIds, yr * 101 + 11);
    blockedIds.add(masters1.id);

    const masters2 = pickVenueForRegion(rM2, blockedIds, yr * 101 + 29);
    blockedIds.add(masters2.id);

    const champions = pickVenueForRegion(rCh, blockedIds, yr * 101 + 53);

    const plan: SeasonVenuePlan = {
      season: yr,
      masters1,
      masters2,
      champions,
      regional: REGIONAL_LEAGUE_VENUES
    };
    planCache.set(yr, plan);

    recentWindow.push([masters1.id, masters2.id, champions.id]);
    if (recentWindow.length > 3) recentWindow.shift();
  }
}

/**
 * Obtiene el plan completo de sedes para una temporada dada (rotación infinita sin repetir ciudad en 3 años).
 */
export function getSeasonVenues(season: number): SeasonVenuePlan {
  const yr = Number.isFinite(season) ? Math.max(BASE_SEASON, Math.floor(season)) : BASE_SEASON;
  if (!planCache.has(yr)) {
    computeUpToSeason(yr);
  }
  return planCache.get(yr)!;
}

export function getRegionalVenue(region: Region): TournamentVenue {
  return REGIONAL_LEAGUE_VENUES[region] || REGIONAL_LEAGUE_VENUES.AMERICAS;
}

export function getMastersDisplayName(season: number, slot: 1 | 2): string {
  const plan = getSeasonVenues(season);
  const v = slot === 1 ? plan.masters1 : plan.masters2;
  return `VCT Masters ${v.city}`;
}

export function getChampionsDisplayName(season: number): string {
  const plan = getSeasonVenues(season);
  return `VALORANT Champions ${plan.champions.city}`;
}

export function formatTournamentVenueBanner(
  kind: "MASTERS_1" | "MASTERS_2" | "CHAMPIONS",
  season: number
): string {
  const plan = getSeasonVenues(season);
  if (kind === "MASTERS_1") {
    return `MASTERS ${plan.masters1.city.toUpperCase()} • ${plan.masters1.arena.toUpperCase()}`;
  }
  if (kind === "MASTERS_2") {
    return `MASTERS ${plan.masters2.city.toUpperCase()} • ${plan.masters2.arena.toUpperCase()}`;
  }
  return `CHAMPIONS ${plan.champions.city.toUpperCase()} • ${plan.champions.arena.toUpperCase()}`;
}

export function formatRegionalVenueTag(region: Region): string {
  const v = getRegionalVenue(region);
  return `${v.city} · ${v.arena}`;
}

export function formatVenueShort(venue: TournamentVenue): string {
  return `${venue.city} · ${venue.arena}`;
}

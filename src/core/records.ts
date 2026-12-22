import type { MatchResult, SeriesResult } from "./types.ts";

export type RecordId =
  | "map_kills"
  | "bo3_kills"
  | "bo5_kills"
  | "map_acs"
  | "map_rating"
  | "map_fb"
  | "map_clutches"
  | "map_rounds"
  | "club_win_streak"
  | "club_intl_titles";

export type Verification = "confirmado" | "sin_confirmar" | "umbral_juego";

export type RecordScope = "individual" | "match" | "club";

export type RecordImpactTier = "world" | "club_region" | "personal_season";

export interface RecordHolderRef {
  name: string;
  club?: string;
  since?: string;
}

export interface RecordMark {
  value: number;
  holders: RecordHolderRef[];
  context: string;
  date?: string; // AAAA-MM-DD o AAAA-MM
  tournament?: string;
  opponent?: string;
  mapName?: string;
  season?: number;
  week?: number;
  isOriginalSeed?: boolean;
  wasDefeat?: boolean;
}

export interface RecordSeed {
  id: RecordId;
  label: string;
  unit: string;
  scope: RecordScope;
  cumulative: boolean;
  verification: Verification;
  lanNote?: string;
  marks: RecordMark[]; // de la más antigua a la más reciente
}

export interface VctRecordEntry {
  id: RecordId;
  label: string;
  unit: string;
  scope: RecordScope;
  cumulative: boolean;
  verification: Verification;
  lanNote?: string;
  current: RecordMark | null;
  previousHolders: RecordMark[];
  seasonBest: RecordMark | null;
}

export interface RecordRematchEntry {
  id: string;
  recordId: RecordId;
  recordLabel: string;
  dethronedName: string;
  dethronedClub: string;
  newHolderName: string;
  newHolderClub: string;
  oldValue: number;
  newValue: number;
  season: number;
  week: number;
  resolved?: boolean;
}

export interface RecordAnniversaryEntry {
  id: string;
  recordId: RecordId;
  recordLabel: string;
  holderName: string;
  holderClub: string;
  value: number;
  season: number;
  week: number;
  announcedSeasons: number[];
}

export interface ClubStreakTracker {
  current: number;
  brokeWorldAt?: number;
  lastMilestoneNotified?: number;
}

export interface VctRecordBook {
  version: number;
  startDate: string;
  trackingStartedSeason: number;
  backfilledFromHistory: boolean;
  migrationNotice?: string;
  worldRecords: Record<RecordId, VctRecordEntry>;
  clubRecords: Record<string, Partial<Record<RecordId, RecordMark>>>;
  regionRecords: Record<string, Partial<Record<RecordId, RecordMark>>>;
  personalBests: Record<string, Partial<Record<RecordId, RecordMark>>>;
  appliedEventIds: string[];
  streakTracker: Record<string, ClubStreakTracker>;
  pendingRematches: RecordRematchEntry[];
  anniversaries: RecordAnniversaryEntry[];
}

export type RecordEventKind =
  | "broken"
  | "tied"
  | "near_miss"
  | "streak_milestone"
  | "streak_ended";

export interface RecordBreakEvent {
  eventId: string;
  tier: RecordImpactTier;
  kind: RecordEventKind;
  recordId: RecordId;
  recordLabel: string;
  unit: string;
  verification: Verification;
  newValue: number;
  oldValue: number;
  holderName: string;
  holderClub: string;
  opponentClub: string;
  region?: string;
  mapName?: string;
  scoreStr?: string;
  tournament: string;
  season: number;
  week: number;
  wasDefeat?: boolean;
  dethronedHolders: RecordHolderRef[];
  dethronedContext?: string;
  triggerMapIdx?: number;
  triggerRound?: number;
  confirmAtMapEnd?: boolean;
  confirmAtSeriesEnd?: boolean;
  streakBreakerClub?: string;
  streakBrokenLength?: number;
}

export interface LiveRecordBreakAlert {
  eventId: string;
  recordId: RecordId;
  recordLabel: string;
  unit: string;
  kind: "broken" | "tied";
  holderName: string;
  holderClub: string;
  newValue: number;
  oldValue: number;
  dethronedLabel: string;
  mapName?: string;
  triggerMapIdx: number;
  triggerRound: number;
  confirmAtMapEnd?: boolean;
  confirmAtSeriesEnd?: boolean;
}

export interface LiveRecordChase {
  recordId: RecordId;
  recordLabel: string;
  unit: string;
  holderName: string;
  holderClub: string;
  currentValue: number;
  targetValue: number;
  remainingToTie: number;
  remainingToBreak: number;
  mapIdx: number;
}

export interface RecordNewsDraft {
  eventIds: string[];
  cat: "RECORD" | "OFICIAL" | "DRAMA";
  source: string;
  title: string;
  body: string;
  quote: string;
  teams: string[];
  hot: boolean;
  tier: RecordImpactTier;
  recordId?: RecordId;
  isReaction?: boolean;
  isNearMiss?: boolean;
  isBitterFeat?: boolean;
  comparison?: {
    before: string;
    after: string;
    dethroned: string;
  };
}

export interface EvaluateSeriesContext {
  matchId: string;
  tournament: string;
  season: number;
  week: number;
  regionA?: string;
  regionB?: string;
  userClub?: string;
  userPlayerName?: string;
  isOfficialVct?: boolean;
  /** Map of active club roster names -> club name, used to know if a dethroned holder is still active in the league */
  activePlayerClubMap?: Record<string, string>;
}

// Semilla del Libro de Récords VCT. Consultada en línea el 2026-12-22.
export const VCT_RECORD_SEED: RecordSeed[] = [
  {
    id: "map_kills",
    label: "Más kills en un mapa",
    unit: "kills",
    scope: "individual",
    cumulative: true,
    verification: "confirmado",
    lanNote: "Récord en LAN: aspas con 47 kills (Leviatán vs Sentinels · Lotus 19-17 · 2024-04-13).",
    marks: [
      {
        value: 48,
        holders: [{ name: "Asuna", club: "100 Thieves" }],
        context: "vs Version1 · Icebox 19-17 · NA Stage 3 Challengers 2021 (online)",
        date: "2021-07-08",
        tournament: "NA Stage 3 Challengers 2021",
        opponent: "Version1",
        mapName: "Icebox",
        isOriginalSeed: true
      }
    ]
  },
  {
    id: "bo3_kills",
    label: "Más kills en una Bo3",
    unit: "kills",
    scope: "individual",
    cumulative: true,
    verification: "confirmado",
    marks: [
      {
        value: 82,
        holders: [{ name: "aspas", club: "MIBR" }],
        context: "vs KRÜ Esports · 2-1 · Americas Kickoff 2025",
        date: "2025-02",
        tournament: "VCT Americas Kickoff 2025",
        opponent: "KRÜ Esports",
        isOriginalSeed: true
      }
    ]
  },
  {
    id: "bo5_kills",
    label: "Más kills en una Bo5",
    unit: "kills",
    scope: "individual",
    cumulative: true,
    verification: "confirmado",
    marks: [
      {
        value: 111,
        holders: [{ name: "cNed", club: "Acend" }],
        context: "vs Team Heretics · 3-2 · Europe Stage 1 Masters 2021",
        date: "2021-03-21",
        tournament: "VCT Europe Stage 1 Masters 2021",
        opponent: "Team Heretics",
        isOriginalSeed: true
      },
      {
        value: 126,
        holders: [{ name: "marteen", club: "Gentle Mates" }],
        context: "vs Fnatic · 3-2 · EMEA Kickoff 2026",
        date: "2026-02-14",
        tournament: "VCT EMEA Kickoff 2026",
        opponent: "Fnatic",
        isOriginalSeed: true
      }
    ]
  },
  {
    id: "map_acs",
    label: "Mayor ACS en un mapa",
    unit: "ACS",
    scope: "individual",
    cumulative: false,
    verification: "confirmado",
    marks: [
      {
        value: 509,
        holders: [{ name: "Meiy", club: "DetonatioN FocusMe" }],
        context: "Icebox · Pacific Stage 2 2025",
        date: "2025-07",
        tournament: "VCT Pacific Stage 2 2025",
        mapName: "Icebox",
        isOriginalSeed: true
      },
      {
        value: 516,
        holders: [{ name: "PatMen", club: "Global Esports" }],
        context: "vs DetonatioN FocusMe · Breeze 13-3 · Pacific Kickoff 2026",
        date: "2026-02-01",
        tournament: "VCT Pacific Kickoff 2026",
        opponent: "DetonatioN FocusMe",
        mapName: "Breeze",
        isOriginalSeed: true
      }
    ]
  },
  {
    id: "map_rating",
    label: "Mayor Rating 2.0 en un mapa",
    unit: "R2.0",
    scope: "individual",
    cumulative: false,
    verification: "sin_confirmar",
    marks: [
      {
        value: 2.49,
        holders: [{ name: "Cryocells", club: "100 Thieves" }],
        context: "vs FUT Esports · Bind 13-5 · Masters Shanghai 2024",
        date: "2024-05",
        tournament: "Masters Shanghai 2024",
        opponent: "FUT Esports",
        mapName: "Bind",
        isOriginalSeed: true
      }
    ]
  },
  {
    id: "map_fb",
    label: "Más first bloods en un mapa",
    unit: "FB",
    scope: "individual",
    cumulative: true,
    verification: "umbral_juego",
    marks: [
      {
        value: 10,
        holders: [],
        context: "Umbral del juego",
        isOriginalSeed: true
      }
    ]
  },
  {
    id: "map_clutches",
    label: "Más clutches en un mapa",
    unit: "clutches",
    scope: "individual",
    cumulative: true,
    verification: "umbral_juego",
    marks: [
      {
        value: 4,
        holders: [],
        context: "Umbral del juego",
        isOriginalSeed: true
      }
    ]
  },
  {
    id: "map_rounds",
    label: "Mapa más largo (rondas)",
    unit: "rondas",
    scope: "match",
    cumulative: true,
    verification: "confirmado",
    marks: [
      {
        value: 48,
        holders: [{ name: "BBL Esports" }, { name: "FUT Esports" }],
        context: "BBL 25-23 FUT · Ascent · EMEA Stage 1 2025",
        date: "2025-04-23",
        tournament: "VCT EMEA Stage 1 2025",
        mapName: "Ascent",
        isOriginalSeed: true
      }
    ]
  },
  {
    id: "club_win_streak",
    label: "Mayor racha de series ganadas",
    unit: "series",
    scope: "club",
    cumulative: false,
    verification: "confirmado",
    marks: [
      {
        value: 21,
        holders: [{ name: "Fnatic", club: "Fnatic" }],
        context: "Oct. 2022 a may. 2023, incluye torneos off-season",
        date: "2023-05",
        isOriginalSeed: true
      }
    ]
  },
  {
    id: "club_intl_titles",
    label: "Más títulos internacionales",
    unit: "títulos",
    scope: "club",
    cumulative: false,
    verification: "confirmado",
    marks: [
      {
        value: 2,
        holders: [
          { name: "Fnatic", club: "Fnatic", since: "2023-06" },
          { name: "Sentinels", club: "Sentinels", since: "2024-03" },
          { name: "LOUD", club: "LOUD", since: "2026-10" }
        ],
        context: "Masters y Champions",
        isOriginalSeed: true
      }
    ]
  }
];

export const RECORD_ORDER: RecordId[] = [
  "map_kills",
  "bo3_kills",
  "bo5_kills",
  "map_acs",
  "map_rating",
  "map_fb",
  "map_clutches",
  "map_rounds",
  "club_win_streak",
  "club_intl_titles"
];

/**
 * Marcas conocidas al empezar una partida. startDate: "AAAA-MM-DD".
 * Una marca fechada solo con mes cuenta a partir del mes siguiente.
 * mark = null significa que la semilla no tiene una marca anterior a esa fecha.
 */
export function getSeedAt(startDate: string) {
  const known = (d?: string) =>
    !d || (d.length === 7 ? d < startDate.slice(0, 7) : d < startDate);

  return VCT_RECORD_SEED.map(({ marks, ...record }) => {
    const past = marks
      .map((m) => ({
        ...m,
        isOriginalSeed: true,
        holders: m.holders.filter((h) => known(h.since))
      }))
      .filter((m, i) => known(m.date) && (m.holders.length > 0 || marks[i].holders.length === 0));
    return { ...record, mark: past.at(-1) ?? null, previous: past.slice(0, -1) };
  });
}

export function formatRecordValue(recordId: RecordId, value: number): string {
  if (recordId === "map_rating") return value.toFixed(2);
  return String(Math.round(value));
}

export function formatRecordHolders(holders: RecordHolderRef[]): string {
  if (!holders || holders.length === 0) return "Umbral inicial del juego";
  return holders
    .map((h) => (h.club && h.club !== h.name ? `${h.name} (${h.club})` : h.name))
    .join(" / ");
}

export function verificationLabel(v: Verification): string {
  if (v === "confirmado") return "Confirmado VCT";
  if (v === "sin_confirmar") return "Sin confirmar";
  return "Umbral del juego";
}

export function createInitialVctRecordBook(
  startDate = "2027-01-01",
  trackingStartedSeason = 2027,
  opts?: { backfilledFromHistory?: boolean; migrationNotice?: string }
): VctRecordBook {
  const seeded = getSeedAt(startDate);
  const worldRecords = {} as Record<RecordId, VctRecordEntry>;
  for (const item of seeded) {
    worldRecords[item.id] = {
      id: item.id,
      label: item.label,
      unit: item.unit,
      scope: item.scope,
      cumulative: item.cumulative,
      verification: item.verification,
      lanNote: item.lanNote,
      current: item.mark ? structuredClone(item.mark) : null,
      previousHolders: item.previous.map((p) => structuredClone(p)),
      seasonBest: null
    };
  }
  return {
    version: 1,
    startDate,
    trackingStartedSeason,
    backfilledFromHistory: Boolean(opts?.backfilledFromHistory),
    migrationNotice: opts?.migrationNotice,
    worldRecords,
    clubRecords: {},
    regionRecords: {},
    personalBests: {},
    appliedEventIds: [],
    streakTracker: {},
    pendingRematches: [],
    anniversaries: []
  };
}

export function sanitizeVctRecordBook(
  raw: VctRecordBook | undefined | null,
  fallbackSeason = 2027,
  opts?: {
    existingIntlTitlesByClub?: Record<string, number>;
    legacyCareerHistoryCount?: number;
  }
): VctRecordBook {
  const startDate = `${Math.min(fallbackSeason, 2027)}-01-01`;
  if (!raw || typeof raw !== "object" || !raw.worldRecords) {
    const hasLegacy = (opts?.legacyCareerHistoryCount ?? 0) > 0;
    const book = createInitialVctRecordBook(startDate, fallbackSeason, {
      backfilledFromHistory: hasLegacy && Boolean(opts?.existingIntlTitlesByClub),
      migrationNotice: hasLegacy
        ? `Seguimiento detallado activado en la temporada ${fallbackSeason}. Las marcas de mapa/serie previas no estaban registradas en el guardado antiguo.`
        : undefined
    });
    if (opts?.existingIntlTitlesByClub) {
      backfillIntlTitles(book, opts.existingIntlTitlesByClub, fallbackSeason);
    }
    return book;
  }

  const base = createInitialVctRecordBook(raw.startDate || startDate, raw.trackingStartedSeason || fallbackSeason);
  const mergedWorld = {} as Record<RecordId, VctRecordEntry>;
  for (const id of RECORD_ORDER) {
    const existing = raw.worldRecords[id];
    const seedEntry = base.worldRecords[id];
    if (existing && typeof existing === "object") {
      mergedWorld[id] = {
        ...seedEntry,
        ...existing,
        label: seedEntry.label,
        unit: seedEntry.unit,
        scope: seedEntry.scope,
        cumulative: seedEntry.cumulative,
        lanNote: seedEntry.lanNote,
        previousHolders: Array.isArray(existing.previousHolders) ? existing.previousHolders : [],
        seasonBest: existing.seasonBest ?? null
      };
    } else {
      mergedWorld[id] = seedEntry;
    }
  }

  return {
    version: 1,
    startDate: raw.startDate || startDate,
    trackingStartedSeason: raw.trackingStartedSeason || fallbackSeason,
    backfilledFromHistory: Boolean(raw.backfilledFromHistory),
    migrationNotice: raw.migrationNotice,
    worldRecords: mergedWorld,
    clubRecords: raw.clubRecords && typeof raw.clubRecords === "object" ? raw.clubRecords : {},
    regionRecords: raw.regionRecords && typeof raw.regionRecords === "object" ? raw.regionRecords : {},
    personalBests: raw.personalBests && typeof raw.personalBests === "object" ? raw.personalBests : {},
    appliedEventIds: Array.isArray(raw.appliedEventIds) ? raw.appliedEventIds.slice(-600) : [],
    streakTracker: raw.streakTracker && typeof raw.streakTracker === "object" ? raw.streakTracker : {},
    pendingRematches: Array.isArray(raw.pendingRematches) ? raw.pendingRematches.slice(-24) : [],
    anniversaries: Array.isArray(raw.anniversaries) ? raw.anniversaries.slice(-32) : []
  };
}

function backfillIntlTitles(
  book: VctRecordBook,
  titlesByClub: Record<string, number>,
  season: number
): void {
  const entry = book.worldRecords.club_intl_titles;
  if (!entry) return;
  const seedBase: Record<string, number> = { Fnatic: 2, Sentinels: 2, LOUD: 2 };
  const combined: Record<string, number> = { ...seedBase };
  for (const [club, extra] of Object.entries(titlesByClub)) {
    combined[club] = (combined[club] || 0) + extra;
  }
  let maxVal = entry.current?.value ?? 0;
  let leaders: RecordHolderRef[] = entry.current ? [...entry.current.holders] : [];
  for (const [club, total] of Object.entries(combined)) {
    if (total > maxVal) {
      maxVal = total;
      leaders = [{ name: club, club, since: `${season}` }];
    } else if (total === maxVal && !leaders.some((h) => h.name === club)) {
      leaders.push({ name: club, club, since: `${season}` });
    }
  }
  if (entry.current && maxVal > entry.current.value) {
    entry.previousHolders.push(structuredClone(entry.current));
    entry.current = {
      value: maxVal,
      holders: leaders,
      context: `Masters y Champions · reconstruido hasta T${season}`,
      season,
      isOriginalSeed: false
    };
  } else if (entry.current && leaders.length > entry.current.holders.length) {
    entry.current = { ...entry.current, holders: leaders };
  }
}

export function resetRecordBookSeasonBests(book: VctRecordBook): void {
  for (const id of RECORD_ORDER) {
    if (book.worldRecords[id]) {
      book.worldRecords[id].seasonBest = null;
    }
  }
}

function normalizeName(s: string): string {
  return String(s || "").trim().toLowerCase();
}

function hasAppliedEvent(book: VctRecordBook, eventId: string): boolean {
  return book.appliedEventIds.includes(eventId);
}

function markEventApplied(book: VctRecordBook, eventId: string): void {
  if (!book.appliedEventIds.includes(eventId)) {
    book.appliedEventIds.push(eventId);
    if (book.appliedEventIds.length > 600) {
      book.appliedEventIds.splice(0, book.appliedEventIds.length - 600);
    }
  }
}

export interface ComputedMapPlayerMetrics {
  unitId: string;
  teamIdx: 0 | 1;
  playerName: string;
  clubName: string;
  opponentClub: string;
  k: number;
  d: number;
  a: number;
  fb: number;
  fd: number;
  cl: number;
  kastRounds: number;
  acs: number;
  rating: number;
  wonMap: boolean;
}

/**
 * Exact same ACS / Rating 2.0 / FB / Clutch calculation used by BroadcastViewer (stats.ts).
 */
export function computeMapMetrics(map: MatchResult, upToRounds?: number): ComputedMapPlayerMetrics[] {
  const maxR = Math.min(upToRounds ?? map.rounds.length, map.rounds.length);
  const byId: Record<string, ComputedMapPlayerMetrics> = {};
  const mapWinner: 0 | 1 = map.sc[0] >= map.sc[1] ? 0 : 1;

  map.teams.forEach((team, ti) => {
    const teamIdx = ti as 0 | 1;
    const oppClub = map.teams[1 - teamIdx]?.name || "";
    team.units.forEach((u, idx) => {
      const id = `${teamIdx}-${idx}`;
      byId[id] = {
        unitId: id,
        teamIdx,
        playerName: u.p.n,
        clubName: team.name,
        opponentClub: oppClub,
        k: 0,
        d: 0,
        a: 0,
        fb: 0,
        fd: 0,
        cl: 0,
        kastRounds: 0,
        acs: 0,
        rating: 1,
        wonMap: teamIdx === mapWinner
      };
    });
  });

  const multiKillBonus: Record<string, number> = {};
  for (let r = 0; r < maxR; r++) {
    const round = map.rounds[r];
    if (!round) break;
    const kastSet = new Set<string>(round.survivors || []);
    const roundKills: Record<string, number> = {};
    for (const ev of round.ev) {
      if (byId[ev.k]) {
        byId[ev.k].k++;
        roundKills[ev.k] = (roundKills[ev.k] || 0) + 1;
        kastSet.add(ev.k);
      }
      if (byId[ev.v]) {
        byId[ev.v].d++;
      }
      if (ev.as && byId[ev.as]) {
        byId[ev.as].a++;
        kastSet.add(ev.as);
      }
      if (ev.tr && byId[ev.v]) {
        kastSet.add(ev.v);
      }
      if (ev.fb) {
        if (byId[ev.k]) byId[ev.k].fb++;
        if (byId[ev.v]) byId[ev.v].fd++;
      }
    }
    for (const [kid, cnt] of Object.entries(roundKills)) {
      if (cnt >= 2) multiKillBonus[kid] = (multiKillBonus[kid] || 0) + (cnt - 1) * 55;
    }
    if (round.cl && round.cl.won && byId[round.cl.id]) {
      byId[round.cl.id].cl++;
    }
    kastSet.forEach((id) => {
      if (byId[id]) byId[id].kastRounds++;
    });
  }

  const rds = Math.max(1, maxR);
  return Object.values(byId).map((m) => {
    const mk = multiKillBonus[m.unitId] || 0;
    const acs = maxR
      ? Math.round((m.k * 195 + m.a * 30 + m.fb * 30 + m.cl * 95 + mk) / rds + 38)
      : 0;
    const kast = maxR ? Math.round((m.kastRounds / rds) * 100) : 0;
    const kpr = m.k / rds;
    const dpr = m.d / rds;
    const apr = m.a / rds;
    const ratingRaw = maxR
      ? 0.32 +
        kpr * 0.72 +
        (1 - dpr) * 0.42 +
        apr * 0.28 +
        (kast / 100) * 0.26 +
        ((m.fb - m.fd) / rds) * 0.35 +
        (m.cl / rds) * 0.5
      : 1;
    return {
      ...m,
      acs,
      rating: Number(ratingRaw.toFixed(2))
    };
  });
}

function findMapTriggerRound(
  map: MatchResult,
  unitId: string,
  metric: "k" | "fb" | "cl",
  targetValue: number
): number {
  let acc = 0;
  for (let r = 0; r < map.rounds.length; r++) {
    const round = map.rounds[r];
    if (metric === "cl") {
      if (round.cl && round.cl.won && round.cl.id === unitId) acc++;
    } else {
      for (const ev of round.ev) {
        if (ev.k === unitId) {
          if (metric === "k") acc++;
          else if (metric === "fb" && ev.fb) acc++;
        }
      }
    }
    if (acc >= targetValue) return r + 1;
  }
  return map.rounds.length;
}

function findSeriesKillTrigger(
  series: SeriesResult,
  playerName: string,
  teamName: string,
  targetValue: number
): { triggerMapIdx: number; triggerRound: number } {
  let acc = 0;
  for (let mi = 0; mi < series.maps.length; mi++) {
    const map = series.maps[mi];
    let unitId: string | null = null;
    for (let ti = 0; ti < 2; ti++) {
      if (map.teams[ti].name !== teamName) continue;
      const idx = map.teams[ti].units.findIndex((u) => u.p.n === playerName);
      if (idx >= 0) {
        unitId = `${ti}-${idx}`;
        break;
      }
    }
    if (!unitId) continue;
    for (let r = 0; r < map.rounds.length; r++) {
      for (const ev of map.rounds[r].ev) {
        if (ev.k === unitId) acc++;
      }
      if (acc >= targetValue) {
        return { triggerMapIdx: mi, triggerRound: r + 1 };
      }
    }
  }
  const lastIdx = Math.max(0, series.maps.length - 1);
  return { triggerMapIdx: lastIdx, triggerRound: series.maps[lastIdx]?.rounds.length || 1 };
}

function formatMapScore(map: MatchResult, teamIdx: 0 | 1): string {
  const a = map.sc[teamIdx];
  const b = map.sc[1 - teamIdx];
  return `${a}-${b}`;
}

function getSeriesFormat(series: SeriesResult): "Bo1" | "Bo3" | "Bo5" {
  if (series.format === 5 || series.maps.length >= 4) return "Bo5";
  if (series.format === 3 || series.maps.length >= 2) return "Bo3";
  return "Bo1";
}

function updateSecondaryRecord(
  container: Record<string, Partial<Record<RecordId, RecordMark>>>,
  bucketKey: string,
  recordId: RecordId,
  mark: RecordMark
): { broken: boolean; prevValue: number } {
  if (!bucketKey) return { broken: false, prevValue: 0 };
  if (!container[bucketKey]) container[bucketKey] = {};
  const existing = container[bucketKey][recordId];
  if (!existing) {
    container[bucketKey][recordId] = mark;
    return { broken: false, prevValue: 0 };
  }
  if (mark.value > existing.value) {
    const prevValue = existing.value;
    container[bucketKey][recordId] = mark;
    return { broken: true, prevValue };
  }
  return { broken: false, prevValue: existing.value };
}

export function getWorldThresholdsSnapshot(book: VctRecordBook): Record<RecordId, number> {
  const out = {} as Record<RecordId, number>;
  for (const id of RECORD_ORDER) {
    out[id] = book.worldRecords[id]?.current?.value ?? 0;
  }
  return out;
}

/**
 * Evaluates a completed official VCT series against World (Tier 1), Club/Region (Tier 2),
 * and Personal/Season (Tier 3) records. Strictly idempotent by eventId.
 */
export function evaluateSeriesForRecords(
  book: VctRecordBook,
  series: SeriesResult,
  ctx: EvaluateSeriesContext
): { events: RecordBreakEvent[]; liveAlerts: LiveRecordBreakAlert[] } {
  const events: RecordBreakEvent[] = [];
  const liveAlerts: LiveRecordBreakAlert[] = [];
  if (!series || !series.maps || series.maps.length === 0) return { events, liveAlerts };

  const isOfficialVct = ctx.isOfficialVct !== false;
  const boFmt = getSeriesFormat(series);
  const seriesScoreStr = `${series.seriesScore[0]}-${series.seriesScore[1]}`;
  const seriesWinnerName =
    series.seriesScore[0] >= series.seriesScore[1]
      ? series.maps[0].teams[0].name
      : series.maps[0].teams[1].name;

  const updateWorldAndTiers = (params: {
    recordId: RecordId;
    value: number;
    holderName: string;
    holderClub: string;
    opponentClub: string;
    region?: string;
    mapName?: string;
    scoreStr?: string;
    wasDefeat?: boolean;
    triggerMapIdx: number;
    triggerRound: number;
    confirmAtMapEnd?: boolean;
    confirmAtSeriesEnd?: boolean;
    nearMissDelta?: number;
    multiHolderMatch?: RecordHolderRef[];
  }) => {
    const entry = book.worldRecords[params.recordId];
    if (!entry) return;
    const holders: RecordHolderRef[] = params.multiHolderMatch || [
      {
        name: params.holderName,
        club: params.holderClub,
        since: `T${ctx.season}`
      }
    ];
    const markContext = params.mapName
      ? `vs ${params.opponentClub} · ${params.mapName} ${params.scoreStr || ""} · ${ctx.tournament} T${ctx.season}`
      : `vs ${params.opponentClub} · ${params.scoreStr || seriesScoreStr} · ${ctx.tournament} T${ctx.season}`;

    const candidateMark: RecordMark = {
      value: params.value,
      holders,
      context: markContext.replace(/\s+/g, " ").trim(),
      date: `${ctx.season}-S${ctx.week}`,
      tournament: ctx.tournament,
      opponent: params.opponentClub,
      mapName: params.mapName,
      season: ctx.season,
      week: ctx.week,
      isOriginalSeed: false,
      wasDefeat: params.wasDefeat
    };

    // Always update seasonBest (Tier 3) when official VCT
    if (isOfficialVct) {
      if (!entry.seasonBest || params.value > entry.seasonBest.value) {
        entry.seasonBest = structuredClone(candidateMark);
      }
    }

    const prevWorld = entry.current;
    const prevVal = prevWorld?.value ?? 0;

    // Tier 1: World Record (strictly official VCT)
    if (isOfficialVct && prevWorld) {
      if (params.value > prevVal) {
        const eventId = `${ctx.matchId}::${params.recordId}::${normalizeName(params.holderName)}::world_break`;
        if (!hasAppliedEvent(book, eventId)) {
          markEventApplied(book, eventId);
          const dethronedHolders = structuredClone(prevWorld.holders);
          const dethronedContext = prevWorld.context;

          // Push previous holder to lineage if it had a real holder
          if (prevWorld.holders.length > 0) {
            entry.previousHolders.push(structuredClone(prevWorld));
          }
          entry.current = structuredClone(candidateMark);

          // Record anniversary for future seasons
          book.anniversaries.push({
            id: `ann_${eventId}`,
            recordId: params.recordId,
            recordLabel: entry.label,
            holderName: params.holderName,
            holderClub: params.holderClub,
            value: params.value,
            season: ctx.season,
            week: ctx.week,
            announcedSeasons: [ctx.season]
          });

          // Track rematch if a dethroned player/club is active and different from new holder
          const firstDethroned = dethronedHolders[0];
          if (firstDethroned && normalizeName(firstDethroned.name) !== normalizeName(params.holderName)) {
            const activeClub =
              ctx.activePlayerClubMap?.[normalizeName(firstDethroned.name)] || firstDethroned.club || "";
            if (activeClub && activeClub !== params.holderClub) {
              book.pendingRematches.push({
                id: `rematch_${eventId}`,
                recordId: params.recordId,
                recordLabel: entry.label,
                dethronedName: firstDethroned.name,
                dethronedClub: activeClub,
                newHolderName: params.holderName,
                newHolderClub: params.holderClub,
                oldValue: prevVal,
                newValue: params.value,
                season: ctx.season,
                week: ctx.week,
                resolved: false
              });
            }
          }

          events.push({
            eventId,
            tier: "world",
            kind: "broken",
            recordId: params.recordId,
            recordLabel: entry.label,
            unit: entry.unit,
            verification: entry.verification,
            newValue: params.value,
            oldValue: prevVal,
            holderName: params.holderName,
            holderClub: params.holderClub,
            opponentClub: params.opponentClub,
            region: params.region,
            mapName: params.mapName,
            scoreStr: params.scoreStr,
            tournament: ctx.tournament,
            season: ctx.season,
            week: ctx.week,
            wasDefeat: params.wasDefeat,
            dethronedHolders,
            dethronedContext,
            triggerMapIdx: params.triggerMapIdx,
            triggerRound: params.triggerRound,
            confirmAtMapEnd: params.confirmAtMapEnd,
            confirmAtSeriesEnd: params.confirmAtSeriesEnd
          });

          liveAlerts.push({
            eventId,
            recordId: params.recordId,
            recordLabel: entry.label,
            unit: entry.unit,
            kind: "broken",
            holderName: params.holderName,
            holderClub: params.holderClub,
            newValue: params.value,
            oldValue: prevVal,
            dethronedLabel: formatRecordHolders(dethronedHolders),
            mapName: params.mapName,
            triggerMapIdx: params.triggerMapIdx,
            triggerRound: params.triggerRound,
            confirmAtMapEnd: params.confirmAtMapEnd,
            confirmAtSeriesEnd: params.confirmAtSeriesEnd
          });
        }
        // Also update club/region/personal silently so they stay consistent
        if (params.holderClub) updateSecondaryRecord(book.clubRecords, params.holderClub, params.recordId, candidateMark);
        if (params.region) updateSecondaryRecord(book.regionRecords, params.region, params.recordId, candidateMark);
        if (entry.scope === "individual") {
          updateSecondaryRecord(book.personalBests, normalizeName(params.holderName), params.recordId, candidateMark);
        }
        return;
      }

      // Exact tie -> co-holder (reduced recognition, no full bonus)
      if (params.value === prevVal && prevVal > 0) {
        const alreadyHolder = prevWorld.holders.some(
          (h) => normalizeName(h.name) === normalizeName(params.holderName)
        );
        if (!alreadyHolder) {
          const eventId = `${ctx.matchId}::${params.recordId}::${normalizeName(params.holderName)}::world_tie`;
          if (!hasAppliedEvent(book, eventId)) {
            markEventApplied(book, eventId);
            const existingHolders = structuredClone(prevWorld.holders);
            entry.current = {
              ...prevWorld,
              holders: [...prevWorld.holders, ...holders]
            };
            events.push({
              eventId,
              tier: "world",
              kind: "tied",
              recordId: params.recordId,
              recordLabel: entry.label,
              unit: entry.unit,
              verification: entry.verification,
              newValue: params.value,
              oldValue: prevVal,
              holderName: params.holderName,
              holderClub: params.holderClub,
              opponentClub: params.opponentClub,
              region: params.region,
              mapName: params.mapName,
              scoreStr: params.scoreStr,
              tournament: ctx.tournament,
              season: ctx.season,
              week: ctx.week,
              wasDefeat: params.wasDefeat,
              dethronedHolders: existingHolders,
              dethronedContext: prevWorld.context,
              triggerMapIdx: params.triggerMapIdx,
              triggerRound: params.triggerRound,
              confirmAtMapEnd: params.confirmAtMapEnd,
              confirmAtSeriesEnd: params.confirmAtSeriesEnd
            });
            liveAlerts.push({
              eventId,
              recordId: params.recordId,
              recordLabel: entry.label,
              unit: entry.unit,
              kind: "tied",
              holderName: params.holderName,
              holderClub: params.holderClub,
              newValue: params.value,
              oldValue: prevVal,
              dethronedLabel: formatRecordHolders(existingHolders),
              mapName: params.mapName,
              triggerMapIdx: params.triggerMapIdx,
              triggerRound: params.triggerRound,
              confirmAtMapEnd: params.confirmAtMapEnd,
              confirmAtSeriesEnd: params.confirmAtSeriesEnd
            });
          }
        }
      } else if (
        entry.cumulative &&
        entry.verification !== "umbral_juego" &&
        params.nearMissDelta &&
        params.value === prevVal - params.nearMissDelta &&
        params.value > 0
      ) {
        // Near miss ("Se quedó a una de la historia")
        const eventId = `${ctx.matchId}::${params.recordId}::${normalizeName(params.holderName)}::near_miss`;
        if (!hasAppliedEvent(book, eventId)) {
          markEventApplied(book, eventId);
          events.push({
            eventId,
            tier: "world",
            kind: "near_miss",
            recordId: params.recordId,
            recordLabel: entry.label,
            unit: entry.unit,
            verification: entry.verification,
            newValue: params.value,
            oldValue: prevVal,
            holderName: params.holderName,
            holderClub: params.holderClub,
            opponentClub: params.opponentClub,
            region: params.region,
            mapName: params.mapName,
            scoreStr: params.scoreStr,
            tournament: ctx.tournament,
            season: ctx.season,
            week: ctx.week,
            wasDefeat: params.wasDefeat,
            dethronedHolders: structuredClone(prevWorld.holders),
            dethronedContext: prevWorld.context
          });
        }
      }
    }

    // Tier 2: Club / Region record (only fire news/event for user club or major standout threshold to prevent noise)
    const isUserInvolved =
      (ctx.userClub && (params.holderClub === ctx.userClub || params.opponentClub === ctx.userClub)) ||
      (ctx.userPlayerName && normalizeName(params.holderName) === normalizeName(ctx.userPlayerName));

    const clubRes = params.holderClub
      ? updateSecondaryRecord(book.clubRecords, params.holderClub, params.recordId, candidateMark)
      : { broken: false, prevValue: 0 };
    const regionRes = params.region
      ? updateSecondaryRecord(book.regionRecords, params.region, params.recordId, candidateMark)
      : { broken: false, prevValue: 0 };

    // Minimum credible floor for Tier 2 news so week-2 small numbers don't spam headlines
    const tier2Floors: Partial<Record<RecordId, number>> = {
      map_kills: 30,
      bo3_kills: 58,
      bo5_kills: 88,
      map_acs: 340,
      map_rating: 1.78,
      map_fb: 7,
      map_clutches: 3,
      map_rounds: 32
    };
    const floor = tier2Floors[params.recordId] ?? 999;

    if (isOfficialVct && params.value >= floor && (clubRes.broken || regionRes.broken) && isUserInvolved) {
      const scopeTag = regionRes.broken ? "region" : "club";
      const eventId = `${ctx.matchId}::${params.recordId}::${normalizeName(params.holderName)}::${scopeTag}`;
      if (!hasAppliedEvent(book, eventId)) {
        markEventApplied(book, eventId);
        events.push({
          eventId,
          tier: "club_region",
          kind: "broken",
          recordId: params.recordId,
          recordLabel: `${entry.label} (${regionRes.broken ? `VCT ${params.region}` : params.holderClub})`,
          unit: entry.unit,
          verification: entry.verification,
          newValue: params.value,
          oldValue: regionRes.broken ? regionRes.prevValue : clubRes.prevValue,
          holderName: params.holderName,
          holderClub: params.holderClub,
          opponentClub: params.opponentClub,
          region: params.region,
          mapName: params.mapName,
          scoreStr: params.scoreStr,
          tournament: ctx.tournament,
          season: ctx.season,
          week: ctx.week,
          wasDefeat: params.wasDefeat,
          dethronedHolders: []
        });
      }
    }

    // Tier 3: Personal best (track for user player in Legend Mode or user club starters)
    if (entry.scope === "individual" && isUserInvolved) {
      const pbRes = updateSecondaryRecord(
        book.personalBests,
        normalizeName(params.holderName),
        params.recordId,
        candidateMark
      );
      if (
        pbRes.broken &&
        ctx.userPlayerName &&
        normalizeName(params.holderName) === normalizeName(ctx.userPlayerName) &&
        params.value >= Math.round(floor * 0.85)
      ) {
        const eventId = `${ctx.matchId}::${params.recordId}::${normalizeName(params.holderName)}::pb`;
        if (!hasAppliedEvent(book, eventId)) {
          markEventApplied(book, eventId);
          events.push({
            eventId,
            tier: "personal_season",
            kind: "broken",
            recordId: params.recordId,
            recordLabel: `Récord personal: ${entry.label}`,
            unit: entry.unit,
            verification: entry.verification,
            newValue: params.value,
            oldValue: pbRes.prevValue,
            holderName: params.holderName,
            holderClub: params.holderClub,
            opponentClub: params.opponentClub,
            region: params.region,
            mapName: params.mapName,
            scoreStr: params.scoreStr,
            tournament: ctx.tournament,
            season: ctx.season,
            week: ctx.week,
            wasDefeat: params.wasDefeat,
            dethronedHolders: []
          });
        }
      }
    }
  };

  // 1. Map-level records
  const seriesKillsByPlayer = new Map<
    string,
    { playerName: string; clubName: string; opponentClub: string; region?: string; kills: number }
  >();

  series.maps.forEach((map, mapIdx) => {
    const metrics = computeMapMetrics(map);
    const totalRounds = map.rounds.length;
    const regionFor = (ti: 0 | 1) => (ti === 0 ? ctx.regionA : ctx.regionB);

    // Map length (OT rounds)
    const mapScoreA = `${map.sc[0]}-${map.sc[1]}`;
    const club0 = map.teams[0].name;
    const club1 = map.teams[1].name;
    updateWorldAndTiers({
      recordId: "map_rounds",
      value: totalRounds,
      holderName: `${club0} vs ${club1}`,
      holderClub: club0,
      opponentClub: club1,
      region: ctx.regionA || ctx.regionB,
      mapName: map.mapName,
      scoreStr: mapScoreA,
      triggerMapIdx: mapIdx,
      triggerRound: Math.min(totalRounds, (book.worldRecords.map_rounds.current?.value ?? 48) + 1),
      nearMissDelta: 2, // OT always advances in pairs
      multiHolderMatch: [
        { name: club0, club: club0, since: `T${ctx.season}` },
        { name: club1, club: club1, since: `T${ctx.season}` }
      ]
    });

    // Individual map records (take best candidates per map to avoid same-map duplicate ties)
    const sortedByKills = [...metrics].sort((a, b) => b.k - a.k);
    const sortedByAcs = [...metrics].sort((a, b) => b.acs - a.acs);
    const sortedByRating = [...metrics].sort((a, b) => b.rating - a.rating);
    const sortedByFb = [...metrics].sort((a, b) => b.fb - a.fb);
    const sortedByCl = [...metrics].sort((a, b) => b.cl - a.cl);

    for (const m of metrics) {
      const key = `${m.clubName}::${normalizeName(m.playerName)}`;
      const prev = seriesKillsByPlayer.get(key);
      if (prev) {
        prev.kills += m.k;
      } else {
        seriesKillsByPlayer.set(key, {
          playerName: m.playerName,
          clubName: m.clubName,
          opponentClub: m.opponentClub,
          region: regionFor(m.teamIdx),
          kills: m.k
        });
      }
    }

    const topK = sortedByKills[0];
    if (topK) {
      const target = (book.worldRecords.map_kills.current?.value ?? 48) + 1;
      updateWorldAndTiers({
        recordId: "map_kills",
        value: topK.k,
        holderName: topK.playerName,
        holderClub: topK.clubName,
        opponentClub: topK.opponentClub,
        region: regionFor(topK.teamIdx),
        mapName: map.mapName,
        scoreStr: formatMapScore(map, topK.teamIdx),
        wasDefeat: !topK.wonMap,
        triggerMapIdx: mapIdx,
        triggerRound: findMapTriggerRound(map, topK.unitId, "k", Math.min(topK.k, target)),
        nearMissDelta: 1
      });
    }

    const topAcs = sortedByAcs[0];
    if (topAcs) {
      updateWorldAndTiers({
        recordId: "map_acs",
        value: topAcs.acs,
        holderName: topAcs.playerName,
        holderClub: topAcs.clubName,
        opponentClub: topAcs.opponentClub,
        region: regionFor(topAcs.teamIdx),
        mapName: map.mapName,
        scoreStr: formatMapScore(map, topAcs.teamIdx),
        wasDefeat: !topAcs.wonMap,
        triggerMapIdx: mapIdx,
        triggerRound: totalRounds,
        confirmAtMapEnd: true
      });
    }

    const topRating = sortedByRating[0];
    if (topRating) {
      updateWorldAndTiers({
        recordId: "map_rating",
        value: topRating.rating,
        holderName: topRating.playerName,
        holderClub: topRating.clubName,
        opponentClub: topRating.opponentClub,
        region: regionFor(topRating.teamIdx),
        mapName: map.mapName,
        scoreStr: formatMapScore(map, topRating.teamIdx),
        wasDefeat: !topRating.wonMap,
        triggerMapIdx: mapIdx,
        triggerRound: totalRounds,
        confirmAtMapEnd: true
      });
    }

    const topFb = sortedByFb[0];
    if (topFb) {
      const target = (book.worldRecords.map_fb.current?.value ?? 10) + 1;
      updateWorldAndTiers({
        recordId: "map_fb",
        value: topFb.fb,
        holderName: topFb.playerName,
        holderClub: topFb.clubName,
        opponentClub: topFb.opponentClub,
        region: regionFor(topFb.teamIdx),
        mapName: map.mapName,
        scoreStr: formatMapScore(map, topFb.teamIdx),
        wasDefeat: !topFb.wonMap,
        triggerMapIdx: mapIdx,
        triggerRound: findMapTriggerRound(map, topFb.unitId, "fb", Math.min(topFb.fb, target)),
        nearMissDelta: 1
      });
    }

    const topCl = sortedByCl[0];
    if (topCl) {
      const target = (book.worldRecords.map_clutches.current?.value ?? 4) + 1;
      updateWorldAndTiers({
        recordId: "map_clutches",
        value: topCl.cl,
        holderName: topCl.playerName,
        holderClub: topCl.clubName,
        opponentClub: topCl.opponentClub,
        region: regionFor(topCl.teamIdx),
        mapName: map.mapName,
        scoreStr: formatMapScore(map, topCl.teamIdx),
        wasDefeat: !topCl.wonMap,
        triggerMapIdx: mapIdx,
        triggerRound: findMapTriggerRound(map, topCl.unitId, "cl", Math.min(topCl.cl, target)),
        nearMissDelta: 1
      });
    }
  });

  // 2. Series-level kills (Bo3 / Bo5)
  if (boFmt === "Bo3" || boFmt === "Bo5") {
    const recId: RecordId = boFmt === "Bo5" ? "bo5_kills" : "bo3_kills";
    const sortedSeries = Array.from(seriesKillsByPlayer.values()).sort((a, b) => b.kills - a.kills);
    const top = sortedSeries[0];
    if (top) {
      const target = (book.worldRecords[recId].current?.value ?? (boFmt === "Bo5" ? 126 : 82)) + 1;
      const trig = findSeriesKillTrigger(series, top.playerName, top.clubName, Math.min(top.kills, target));
      const playerScoreStr =
        top.clubName === series.maps[0].teams[0].name
          ? `${series.seriesScore[0]}-${series.seriesScore[1]}`
          : `${series.seriesScore[1]}-${series.seriesScore[0]}`;
      updateWorldAndTiers({
        recordId: recId,
        value: top.kills,
        holderName: top.playerName,
        holderClub: top.clubName,
        opponentClub: top.opponentClub,
        region: top.region,
        scoreStr: playerScoreStr,
        wasDefeat: top.clubName !== seriesWinnerName,
        triggerMapIdx: trig.triggerMapIdx,
        triggerRound: trig.triggerRound,
        confirmAtSeriesEnd: false,
        nearMissDelta: 1
      });
    }
  }

  return { events, liveAlerts };
}

/**
 * Updates club win-streak tracker and international title records with anti-spam rules:
 * - Streak: 1 Bombazo when breaking the world record, silent increments after, milestone news every +5,
 *   and a dramatic "streak_ended" news putting the streak-breaking club as protagonist!
 */
export function evaluateClubSeriesOutcome(
  book: VctRecordBook,
  params: {
    matchId: string;
    winnerClub: string;
    loserClub: string;
    tournament: string;
    season: number;
    week: number;
    isOfficialVct?: boolean;
  }
): RecordBreakEvent[] {
  const events: RecordBreakEvent[] = [];
  if (params.isOfficialVct === false) return events;

  const { winnerClub, loserClub, tournament, season, week, matchId } = params;
  const streakEntry = book.worldRecords.club_win_streak;
  if (!streakEntry) return events;

  // Handle loser streak termination
  const loserTracker = book.streakTracker[loserClub];
  if (loserTracker && loserTracker.current > 0) {
    const prevStreak = loserTracker.current;
    const wasRecordStreak = Boolean(loserTracker.brokeWorldAt);
    book.streakTracker[loserClub] = { current: 0 };

    if (wasRecordStreak && prevStreak >= (streakEntry.current?.value ?? 21)) {
      const eventId = `${matchId}::club_win_streak::${normalizeName(loserClub)}::ended`;
      if (!hasAppliedEvent(book, eventId)) {
        markEventApplied(book, eventId);
        events.push({
          eventId,
          tier: "world",
          kind: "streak_ended",
          recordId: "club_win_streak",
          recordLabel: streakEntry.label,
          unit: streakEntry.unit,
          verification: streakEntry.verification,
          newValue: prevStreak,
          oldValue: prevStreak,
          holderName: winnerClub,
          holderClub: winnerClub,
          opponentClub: loserClub,
          tournament,
          season,
          week,
          dethronedHolders: [{ name: loserClub, club: loserClub }],
          streakBreakerClub: winnerClub,
          streakBrokenLength: prevStreak
        });
      }
    }
  }

  // Increment winner streak
  const cur = book.streakTracker[winnerClub] || { current: 0 };
  const nextCount = cur.current + 1;
  cur.current = nextCount;
  book.streakTracker[winnerClub] = cur;

  const mark: RecordMark = {
    value: nextCount,
    holders: [{ name: winnerClub, club: winnerClub, since: `T${season}` }],
    context: `${tournament} · T${season} S${week}`,
    date: `${season}-S${week}`,
    tournament,
    opponent: loserClub,
    season,
    week,
    isOriginalSeed: false
  };

  if (!streakEntry.seasonBest || nextCount > streakEntry.seasonBest.value) {
    streakEntry.seasonBest = structuredClone(mark);
  }
  updateSecondaryRecord(book.clubRecords, winnerClub, "club_win_streak", mark);

  const prevWorld = streakEntry.current;
  const worldVal = prevWorld?.value ?? 21;

  if (nextCount > worldVal) {
    if (!cur.brokeWorldAt) {
      // First break -> single Bombazo
      const eventId = `streak::${normalizeName(winnerClub)}::break_${nextCount}`;
      cur.brokeWorldAt = nextCount;
      cur.lastMilestoneNotified = nextCount;
      if (!hasAppliedEvent(book, eventId)) {
        markEventApplied(book, eventId);
        const dethroned = prevWorld ? structuredClone(prevWorld.holders) : [];
        if (prevWorld && prevWorld.holders.length > 0) {
          streakEntry.previousHolders.push(structuredClone(prevWorld));
        }
        streakEntry.current = structuredClone(mark);
        events.push({
          eventId,
          tier: "world",
          kind: "broken",
          recordId: "club_win_streak",
          recordLabel: streakEntry.label,
          unit: streakEntry.unit,
          verification: streakEntry.verification,
          newValue: nextCount,
          oldValue: worldVal,
          holderName: winnerClub,
          holderClub: winnerClub,
          opponentClub: loserClub,
          tournament,
          season,
          week,
          dethronedHolders: dethroned,
          dethronedContext: prevWorld?.context
        });
      }
    } else {
      // Already holding the active record streak -> update silently, notify only every +5
      streakEntry.current = structuredClone(mark);
      const lastMil = cur.lastMilestoneNotified ?? cur.brokeWorldAt;
      if (nextCount - lastMil >= 5) {
        const eventId = `streak::${normalizeName(winnerClub)}::milestone_${nextCount}`;
        cur.lastMilestoneNotified = nextCount;
        if (!hasAppliedEvent(book, eventId)) {
          markEventApplied(book, eventId);
          events.push({
            eventId,
            tier: "world",
            kind: "streak_milestone",
            recordId: "club_win_streak",
            recordLabel: streakEntry.label,
            unit: streakEntry.unit,
            verification: streakEntry.verification,
            newValue: nextCount,
            oldValue: lastMil,
            holderName: winnerClub,
            holderClub: winnerClub,
            opponentClub: loserClub,
            tournament,
            season,
            week,
            dethronedHolders: []
          });
        }
      }
    }
  } else if (nextCount === worldVal && prevWorld) {
    const already = prevWorld.holders.some((h) => normalizeName(h.name) === normalizeName(winnerClub));
    if (!already) {
      const eventId = `${matchId}::club_win_streak::${normalizeName(winnerClub)}::world_tie`;
      if (!hasAppliedEvent(book, eventId)) {
        markEventApplied(book, eventId);
        const existing = structuredClone(prevWorld.holders);
        streakEntry.current = {
          ...prevWorld,
          holders: [...prevWorld.holders, { name: winnerClub, club: winnerClub, since: `T${season}` }]
        };
        events.push({
          eventId,
          tier: "world",
          kind: "tied",
          recordId: "club_win_streak",
          recordLabel: streakEntry.label,
          unit: streakEntry.unit,
          verification: streakEntry.verification,
          newValue: nextCount,
          oldValue: worldVal,
          holderName: winnerClub,
          holderClub: winnerClub,
          opponentClub: loserClub,
          tournament,
          season,
          week,
          dethronedHolders: existing
        });
      }
    }
  }

  return events;
}

/**
 * Evaluates international VCT titles (Masters / Champions) when a club wins an international trophy.
 */
export function evaluateClubIntlTitlesRecord(
  book: VctRecordBook,
  params: {
    matchId: string;
    clubName: string;
    totalIntlTitles: number; // Including real pre-2027 seed titles!
    tournament: string;
    season: number;
    week: number;
  }
): RecordBreakEvent[] {
  const events: RecordBreakEvent[] = [];
  const entry = book.worldRecords.club_intl_titles;
  if (!entry || !entry.current) return events;
  const prevVal = entry.current.value;
  const { clubName, totalIntlTitles, tournament, season, week, matchId } = params;

  const mark: RecordMark = {
    value: totalIntlTitles,
    holders: [{ name: clubName, club: clubName, since: `T${season}` }],
    context: `Masters y Champions · ${tournament} T${season}`,
    date: `${season}-S${week}`,
    tournament,
    season,
    week,
    isOriginalSeed: false
  };

  if (totalIntlTitles > prevVal) {
    const eventId = `${matchId}::club_intl_titles::${normalizeName(clubName)}::${totalIntlTitles}`;
    if (!hasAppliedEvent(book, eventId)) {
      markEventApplied(book, eventId);
      const dethroned = structuredClone(entry.current.holders);
      entry.previousHolders.push(structuredClone(entry.current));
      entry.current = structuredClone(mark);
      events.push({
        eventId,
        tier: "world",
        kind: "broken",
        recordId: "club_intl_titles",
        recordLabel: entry.label,
        unit: entry.unit,
        verification: entry.verification,
        newValue: totalIntlTitles,
        oldValue: prevVal,
        holderName: clubName,
        holderClub: clubName,
        opponentClub: "",
        tournament,
        season,
        week,
        dethronedHolders: dethroned,
        dethronedContext: "Masters y Champions"
      });
    }
  } else if (totalIntlTitles === prevVal) {
    const already = entry.current.holders.some((h) => normalizeName(h.name) === normalizeName(clubName));
    if (!already) {
      const eventId = `${matchId}::club_intl_titles::${normalizeName(clubName)}::tie_${totalIntlTitles}`;
      if (!hasAppliedEvent(book, eventId)) {
        markEventApplied(book, eventId);
        const existing = structuredClone(entry.current.holders);
        entry.current = {
          ...entry.current,
          holders: [...entry.current.holders, { name: clubName, club: clubName, since: `T${season}` }]
        };
        events.push({
          eventId,
          tier: "world",
          kind: "tied",
          recordId: "club_intl_titles",
          recordLabel: entry.label,
          unit: entry.unit,
          verification: entry.verification,
          newValue: totalIntlTitles,
          oldValue: prevVal,
          holderName: clubName,
          holderClub: clubName,
          opponentClub: "",
          tournament,
          season,
          week,
          dethronedHolders: existing
        });
      }
    }
  }

  return events;
}

/** Baseline real international titles prior to 2027 (Masters & Champions) */
export const PRE_2027_INTL_TITLES: Record<string, number> = {
  Fnatic: 2,
  Sentinels: 2,
  LOUD: 2,
  "Paper Rex": 1,
  "EDward Gaming": 1,
  "Gen.G": 1,
  "Evil Geniuses": 1,
  NRG: 1,
  T1: 1,
  "Team Heretics": 0,
  "G2 Esports": 0
};

/**
 * Computes LIVE "A Tiro" chase indicator STRICTLY from already-revealed rounds (0..shownRounds).
 * Never inspects unrevealed future rounds! Only applies to cumulative records.
 */
export function computeLiveRecordChase(
  series: SeriesResult,
  activeMapIdx: number,
  shownRounds: number,
  preMatchThresholds: Record<RecordId, number>,
  mapFinished: boolean
): LiveRecordChase | null {
  if (!series || !series.maps || activeMapIdx < 0 || activeMapIdx >= series.maps.length) return null;
  const map = series.maps[activeMapIdx];
  if (!map || shownRounds <= 0 || mapFinished) return null;

  const candidates: (LiveRecordChase & { ratio: number })[] = [];
  const metrics = computeMapMetrics(map, shownRounds);

  const checkCandidate = (
    recordId: RecordId,
    label: string,
    unit: string,
    holderName: string,
    holderClub: string,
    currentVal: number,
    targetVal: number
  ) => {
    if (targetVal <= 0 || currentVal <= 0) return;
    // Only show "a tiro" between 90% and targetVal (once > targetVal, the break alert takes over)
    const minChase = Math.ceil(targetVal * 0.9);
    if (currentVal >= minChase && currentVal <= targetVal) {
      candidates.push({
        recordId,
        recordLabel: label,
        unit,
        holderName,
        holderClub,
        currentValue: currentVal,
        targetValue: targetVal,
        remainingToTie: Math.max(0, targetVal - currentVal),
        remainingToBreak: targetVal - currentVal + 1,
        mapIdx: activeMapIdx,
        ratio: currentVal / targetVal
      });
    }
  };

  // 1. Map kills
  const topK = [...metrics].sort((a, b) => b.k - a.k)[0];
  if (topK) {
    checkCandidate("map_kills", "Récord de kills en mapa", "kills", topK.playerName, topK.clubName, topK.k, preMatchThresholds.map_kills || 48);
  }

  // 2. Map First Bloods
  const topFb = [...metrics].sort((a, b) => b.fb - a.fb)[0];
  if (topFb) {
    checkCandidate("map_fb", "Récord de First Bloods", "FB", topFb.playerName, topFb.clubName, topFb.fb, preMatchThresholds.map_fb || 10);
  }

  // 3. Map Clutches
  const topCl = [...metrics].sort((a, b) => b.cl - a.cl)[0];
  if (topCl) {
    checkCandidate("map_clutches", "Récord de Clutches", "clutches", topCl.playerName, topCl.clubName, topCl.cl, preMatchThresholds.map_clutches || 4);
  }

  // 4. Map rounds (OT length)
  checkCandidate(
    "map_rounds",
    "Mapa más largo VCT",
    "rondas",
    `${map.teams[0].name} vs ${map.teams[1].name}`,
    map.teams[0].name,
    shownRounds,
    preMatchThresholds.map_rounds || 48
  );

  // 5. Series cumulative kills (Bo3 / Bo5) across completed maps < activeMapIdx + revealed rounds of activeMapIdx
  const boFmt = getSeriesFormat(series);
  if ((boFmt === "Bo3" || boFmt === "Bo5") && activeMapIdx >= 1) {
    const recId: RecordId = boFmt === "Bo5" ? "bo5_kills" : "bo3_kills";
    const target = preMatchThresholds[recId] || (boFmt === "Bo5" ? 126 : 82);
    const acc = new Map<string, { name: string; club: string; kills: number }>();
    for (let mi = 0; mi <= activeMapIdx; mi++) {
      const m = series.maps[mi];
      const mStats = computeMapMetrics(m, mi === activeMapIdx ? shownRounds : m.rounds.length);
      for (const p of mStats) {
        const key = `${p.clubName}::${normalizeName(p.playerName)}`;
        const prev = acc.get(key);
        if (prev) prev.kills += p.k;
        else acc.set(key, { name: p.playerName, club: p.clubName, kills: p.k });
      }
    }
    const topSer = Array.from(acc.values()).sort((a, b) => b.kills - a.kills)[0];
    if (topSer) {
      checkCandidate(
        recId,
        boFmt === "Bo5" ? "Récord de kills en Bo5" : "Récord de kills en Bo3",
        "kills",
        topSer.name,
        topSer.club,
        topSer.kills,
        target
      );
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.ratio - a.ratio);
  const { ratio: _ignored, ...best } = candidates[0];
  return best;
}

const RECORD_PRIORITY: Record<RecordId, number> = {
  bo5_kills: 100,
  map_kills: 96,
  bo3_kills: 94,
  club_intl_titles: 92,
  club_win_streak: 90,
  map_rounds: 88,
  map_acs: 84,
  map_rating: 82,
  map_fb: 76,
  map_clutches: 74
};

/**
 * Generates consolidated Spanish editorial news drafts:
 * - Multiple world breaks in the same series -> 1 headline Bombazo listing all broken marks.
 * - Defeat -> "Hazaña amarga" tone.
 * - Dethroned active holder -> reaction quote / follow-up note.
 * - Near miss -> "Se quedó a una de la historia".
 * - Streak ended -> protagonist is the club that ended the streak.
 */
export function buildRecordNewsDrafts(
  events: RecordBreakEvent[],
  opts?: { activePlayerClubMap?: Record<string, string> }
): RecordNewsDraft[] {
  const drafts: RecordNewsDraft[] = [];
  if (!events || events.length === 0) return drafts;

  const worldBreaks = events
    .filter((e) => e.tier === "world" && e.kind === "broken")
    .sort((a, b) => (RECORD_PRIORITY[b.recordId] || 0) - (RECORD_PRIORITY[a.recordId] || 0));
  const worldTies = events.filter((e) => e.tier === "world" && e.kind === "tied");
  const nearMisses = events.filter((e) => e.tier === "world" && e.kind === "near_miss");
  const streakMilestones = events.filter((e) => e.kind === "streak_milestone");
  const streakEnds = events.filter((e) => e.kind === "streak_ended");
  const secondaryBreaks = events.filter((e) => e.tier === "club_region" && e.kind === "broken");
  const personalBreaks = events.filter((e) => e.tier === "personal_season" && e.kind === "broken");

  // 1. Consolidated World Break Bombazo
  if (worldBreaks.length > 0) {
    const main = worldBreaks[0];
    const extras = worldBreaks.slice(1);
    const valStr = `${formatRecordValue(main.recordId, main.newValue)} ${main.unit}`;
    const oldStr = `${formatRecordValue(main.recordId, main.oldValue)} ${main.unit}`;
    const dethronedStr = formatRecordHolders(main.dethronedHolders);
    const isBitter = Boolean(main.wasDefeat);

    let title: string;
    if (main.recordId === "map_rounds") {
      title = `BOMBAZO HISTÓRICO: ${main.holderClub} y ${main.opponentClub} firman el mapa más largo del VCT (${main.newValue} rondas)`;
    } else if (main.recordId === "club_win_streak") {
      title = `BOMBAZO HISTÓRICO: ${main.holderClub} rompe el récord mundial con ${main.newValue} series ganadas al hilo`;
    } else if (main.recordId === "club_intl_titles") {
      title = `BOMBAZO HISTÓRICO: ${main.holderClub} se corona el club más laureado del VCT (${main.newValue} títulos)`;
    } else if (isBitter) {
      title = `HAZAÑA AMARGA Y RÉCORD VCT: ${main.holderName} destroza la marca con ${valStr}, pero ${main.holderClub} cae ante ${main.opponentClub}`;
    } else {
      title = `BOMBAZO HISTÓRICO: ${main.holderName} (${main.holderClub}) rompe el récord VCT de ${main.recordLabel.toLowerCase()} (${valStr})`;
    }

    const extraSummary =
      extras.length > 0
        ? ` Además, en la misma serie también cayeron ${extras
            .map((e) => `${e.recordLabel.toLowerCase()} (${formatRecordValue(e.recordId, e.newValue)} ${e.unit} por ${e.holderName})`)
            .join(" y ")}.`
        : "";

    const matchContext = main.mapName
      ? `en ${main.mapName} (${main.scoreStr || ""}) ante ${main.opponentClub}`
      : main.opponentClub
        ? `frente a ${main.opponentClub} (${main.scoreStr || ""})`
        : `en ${main.tournament}`;

    const dethronedPhrase =
      main.dethronedHolders.length > 0
        ? `La nueva marca supera los ${oldStr} que ostentaba ${dethronedStr}.`
        : `La marca pulveriza el umbral de referencia de ${oldStr} y abre el libro oficial de la categoría.`;

    const bitterPhrase = isBitter
      ? ` Pese a la derrota de ${main.holderClub}, el mundo del esports se rinde ante una exhibición individual irrepetible que deja sabor agridulce en el vestuario.`
      : ` La actuación desata un terremoto mediático en todo el circuito internacional y eleva inmediatamente el prestigio de ${main.holderClub}.`;

    const body = `${main.holderName} escribió una página dorada en ${main.tournament} (T${main.season}) ${matchContext} al registrar ${valStr}. ${dethronedPhrase}${bitterPhrase}${extraSummary}`.replace(/\s+/g, " ");

    const quote = isBitter
      ? `"Cambiaría este récord ahora mismo por haber ganado el mapa, pero dejamos todo en el servidor." — ${main.holderName}`
      : `"Lo que acabamos de presenciar no pasa ni una vez cada varios años. Historia pura del VCT." — Mesa de Analistas VCT`;

    const teams = Array.from(new Set([main.holderClub, main.opponentClub].filter(Boolean)));
    drafts.push({
      eventIds: worldBreaks.map((e) => e.eventId),
      cat: "RECORD",
      source: "VCT ARCHIVE · EDICIÓN ESPECIAL",
      title,
      body,
      quote,
      teams,
      hot: true,
      tier: "world",
      recordId: main.recordId,
      isBitterFeat: isBitter,
      comparison: {
        before: oldStr,
        after: valStr,
        dethroned: dethronedStr
      }
    });

    // Reaction from dethroned active holder!
    const firstDethroned = main.dethronedHolders[0];
    if (
      firstDethroned &&
      main.recordId !== "map_rounds" &&
      normalizeName(firstDethroned.name) !== normalizeName(main.holderName)
    ) {
      const dClub =
        opts?.activePlayerClubMap?.[normalizeName(firstDethroned.name)] || firstDethroned.club || "";
      if (dClub && dClub !== main.holderClub) {
        drafts.push({
          eventIds: [`reaction_${main.eventId}`],
          cat: "DRAMA",
          source: "VLR.GG REACCIONES",
          title: `${firstDethroned.name} responde tras perder su récord ante ${main.holderName}: «Nos vemos en el próximo cruce»`,
          body: `Tras caer su marca histórica de ${oldStr} en ${main.recordLabel.toLowerCase()}, ${firstDethroned.name} (${dClub}) reaccionó en redes felicitando a ${main.holderName} (${main.holderClub}) con un desafío abierto. El próximo enfrentamiento entre ${dClub} y ${main.holderClub} ya se perfila como una revancha histórica en el calendario.`,
          quote: `"Respeto total por los ${valStr}, pero ese récord tiene fecha de caducidad. Cuando nos crucemos en el servidor vamos a hablar." — ${firstDethroned.name}`,
          teams: Array.from(new Set([dClub, main.holderClub].filter(Boolean))),
          hot: false,
          tier: "world",
          recordId: main.recordId,
          isReaction: true
        });
      }
    }
  }

  // 2. World Ties (emit separately only if no world break already consolidated this series)
  if (worldBreaks.length === 0) {
    for (const ev of worldTies.slice(0, 1)) {
      const valStr = `${formatRecordValue(ev.recordId, ev.newValue)} ${ev.unit}`;
      const prevStr = formatRecordHolders(ev.dethronedHolders);
      drafts.push({
        eventIds: [ev.eventId],
        cat: "RECORD",
        source: "VCT ARCHIVE · CO-POSEEDOR",
        title: `IGUALA LA HISTORIA: ${ev.holderName} empata el récord VCT de ${ev.recordLabel.toLowerCase()} (${valStr})`,
        body: `${ev.holderName} (${ev.holderClub}) igualó la marca histórica de ${valStr} en ${ev.tournament} ${ev.mapName ? `sobre ${ev.mapName} ` : ""}${ev.opponentClub ? `ante ${ev.opponentClub}` : ""}. Desde hoy comparte el trono del Libro de Récords junto a ${prevStr}.`,
        quote: `"A un paso de quedarse con el récord en solitario, pero su nombre ya queda grabado en la cima del VCT." — Broadcast Desk`,
        teams: Array.from(new Set([ev.holderClub, ev.opponentClub].filter(Boolean))),
        hot: true,
        tier: "world",
        recordId: ev.recordId,
        comparison: { before: valStr, after: valStr, dethroned: prevStr }
      });
    }
  }

  // 3. Streak Milestones (+5) & Streak Ended
  for (const ev of streakMilestones) {
    drafts.push({
      eventIds: [ev.eventId],
      cat: "RECORD",
      source: "VCT ARCHIVE · DINASTÍA",
      title: `IMPARABLES: ${ev.holderClub} estira su récord mundial a ${ev.newValue} series invicto`,
      body: `Tras derrotar a ${ev.opponentClub} en ${ev.tournament}, ${ev.holderClub} amplía todavía más su marca histórica de victorias consecutivas hasta ${ev.newValue} series sin conocer la derrota. Ningún rival ha logrado descifrar su preparación.`,
      quote: `"Ya no juegan contra los rivales, juegan contra los libros de historia." — Informe VCT`,
      teams: Array.from(new Set([ev.holderClub, ev.opponentClub].filter(Boolean))),
      hot: true,
      tier: "world",
      recordId: "club_win_streak"
    });
  }

  for (const ev of streakEnds) {
    const breaker = ev.streakBreakerClub || ev.holderClub;
    const victim = ev.opponentClub;
    const len = ev.streakBrokenLength || ev.newValue;
    drafts.push({
      eventIds: [ev.eventId],
      cat: "RECORD",
      source: "VCT ARCHIVE · FIN DE ERA",
      title: `BOMBAZO: ${breaker} termina con la racha histórica de ${victim} (${len} series)`,
      body: `Lo que parecía imposible ocurrió en ${ev.tournament}. ${breaker} firmó una exhibición táctica impecable para derribar a ${victim} y poner punto final a su histórica racha mundial de ${len} victorias consecutivas.`,
      quote: `"Sabíamos que todos daban por hecho el ${len + 1}-0, pero salimos a arruinarles la fiesta." — Vestuario de ${breaker}`,
      teams: Array.from(new Set([breaker, victim].filter(Boolean))),
      hot: true,
      tier: "world",
      recordId: "club_win_streak"
    });
  }

  // 4. Near Misses ("Se quedó a una de la historia")
  for (const ev of nearMisses.slice(0, 1)) {
    const valStr = `${formatRecordValue(ev.recordId, ev.newValue)} ${ev.unit}`;
    const targetStr = `${formatRecordValue(ev.recordId, ev.oldValue)} ${ev.unit}`;
    const unitSingle = ev.recordId === "map_rounds" ? "una prórroga" : `1 ${ev.unit.replace(/s$/, "")}`;
    drafts.push({
      eventIds: [ev.eventId],
      cat: "RECORD",
      source: "SPIKE.GG · A LAS PUERTAS",
      title: `SE QUEDÓ A ${unitSingle.toUpperCase()} DE LA HISTORIA: ${ev.holderName} firmó ${valStr} en ${ev.tournament}`,
      body: `Rozó la inmortalidad. ${ev.holderName} (${ev.holderClub}) cerró ${ev.mapName ? `${ev.mapName} ` : "la serie "}frente a ${ev.opponentClub} con ${valStr}, quedándose a un suspiro del récord mundial vigente (${targetStr} de ${formatRecordHolders(ev.dethronedHolders)}).`,
      quote: `"Cuando miras el marcador al final y ves que te faltó uno solo, te quedas helado." — Caster Desk`,
      teams: Array.from(new Set([ev.holderClub, ev.opponentClub].filter(Boolean))),
      hot: false,
      tier: "world",
      recordId: ev.recordId,
      isNearMiss: true
    });
  }

  // 5. Tier 2: Club / Region Record (consolidate max 1 per series)
  if (secondaryBreaks.length > 0 && worldBreaks.length === 0) {
    const topSec = secondaryBreaks.sort(
      (a, b) => (RECORD_PRIORITY[b.recordId] || 0) - (RECORD_PRIORITY[a.recordId] || 0)
    )[0];
    const valStr = `${formatRecordValue(topSec.recordId, topSec.newValue)} ${topSec.unit}`;
    const oldStr = `${formatRecordValue(topSec.recordId, topSec.oldValue)} ${topSec.unit}`;
    drafts.push({
      eventIds: secondaryBreaks.map((e) => e.eventId),
      cat: "RECORD",
      source: "VCT STATS · RÉCORD DE CLUB/LIGA",
      title: `Nueva marca de ${topSec.recordLabel}: ${topSec.holderName} alcanza ${valStr}`,
      body: `${topSec.holderName} (${topSec.holderClub}) fijó un nuevo techo en ${topSec.recordLabel} con ${valStr} ${topSec.mapName ? `en ${topSec.mapName} ` : ""}ante ${topSec.opponentClub}, superando la marca previa de ${oldStr}.`,
      quote: `"Números de superestrella que ya marcan época dentro de la franquicia." — Análisis de Liga`,
      teams: Array.from(new Set([topSec.holderClub, topSec.opponentClub].filter(Boolean))),
      hot: false,
      tier: "club_region",
      recordId: topSec.recordId,
      comparison: { before: oldStr, after: valStr, dethroned: topSec.holderClub }
    });
  }

  // 6. Tier 3: Personal Best (lightweight feed line for Legend player)
  if (personalBreaks.length > 0 && worldBreaks.length === 0 && secondaryBreaks.length === 0) {
    const topPb = personalBreaks[0];
    const valStr = `${formatRecordValue(topPb.recordId, topPb.newValue)} ${topPb.unit}`;
    drafts.push({
      eventIds: [topPb.eventId],
      cat: "OFICIAL",
      source: "TRACKER PERSONAL",
      title: `Nuevo récord personal de ${topPb.holderName}: ${valStr} (${topPb.recordLabel.replace("Récord personal: ", "")})`,
      body: `${topPb.holderName} firmó su mejor marca personal hasta la fecha con ${valStr} frente a ${topPb.opponentClub} en ${topPb.tournament}.`,
      quote: `"Paso a paso superando mi propio techo." — ${topPb.holderName}`,
      teams: Array.from(new Set([topPb.holderClub, topPb.opponentClub].filter(Boolean))),
      hot: false,
      tier: "personal_season",
      recordId: topPb.recordId
    });
  }

  return drafts;
}

/**
 * Calculates capped per-series Manager Mode bonuses for records broken by the user's club/players.
 */
export function computeManagerRecordBonuses(
  events: RecordBreakEvent[],
  userClub: string
): {
  boardDelta: number;
  cashBonus: number;
  protagonistMorale: Record<string, number>;
  teamMoraleDelta: number;
  repDelta: number;
  summaryLabels: string[];
} {
  let boardDelta = 0;
  let cashBonus = 0;
  let teamMoraleDelta = 0;
  let repDelta = 0;
  const protagonistMorale: Record<string, number> = {};
  const summaryLabels: string[] = [];

  for (const ev of events) {
    const isUserRecord =
      ev.holderClub === userClub || (ev.recordId === "map_rounds" && (ev.holderClub === userClub || ev.opponentClub === userClub));
    if (!isUserRecord) continue;

    if (ev.tier === "world" && ev.kind === "broken") {
      boardDelta += 6;
      cashBonus += 25000;
      teamMoraleDelta += 4;
      repDelta += 5;
      if (ev.holderName && ev.holderName !== userClub) {
        protagonistMorale[ev.holderName] = Math.min(10, (protagonistMorale[ev.holderName] || 0) + 8);
      }
      summaryLabels.push(`${ev.recordLabel}: ${formatRecordValue(ev.recordId, ev.newValue)} ${ev.unit}`);
    } else if (ev.tier === "world" && (ev.kind === "tied" || ev.kind === "streak_milestone" || ev.kind === "streak_ended")) {
      boardDelta += 2;
      cashBonus += 8000;
      teamMoraleDelta += 2;
      repDelta += 2;
      summaryLabels.push(`${ev.recordLabel} (${ev.kind === "tied" ? "empate histórico" : "hito"})`);
    } else if (ev.tier === "club_region" && ev.kind === "broken") {
      boardDelta += 2;
      cashBonus += 6000;
      teamMoraleDelta += 2;
      repDelta += 1;
      if (ev.holderName && ev.holderName !== userClub) {
        protagonistMorale[ev.holderName] = Math.min(6, (protagonistMorale[ev.holderName] || 0) + 4);
      }
      summaryLabels.push(`${ev.recordLabel}`);
    }
  }

  // Hard per-series cap to prevent multi-record inflation
  return {
    boardDelta: Math.min(8, boardDelta),
    cashBonus: Math.min(35000, cashBonus),
    protagonistMorale,
    teamMoraleDelta: Math.min(5, teamMoraleDelta),
    repDelta: Math.min(7, repDelta),
    summaryLabels
  };
}

/**
 * Calculates capped per-series Legend Mode bonuses for records broken by the user's player.
 */
export function computeLegendRecordBonuses(
  events: RecordBreakEvent[],
  userPlayerName: string,
  userClub: string
): {
  hypeDelta: number;
  moraleDelta: number;
  coachTrustDelta: number;
  marketBoostPct: number;
  milestones: string[];
} {
  let hypeDelta = 0;
  let moraleDelta = 0;
  let coachTrustDelta = 0;
  let marketBoostPct = 0;
  const milestones: string[] = [];

  for (const ev of events) {
    const isMyPlayer = normalizeName(ev.holderName) === normalizeName(userPlayerName);
    const isMyClubRecord =
      (ev.recordId === "map_rounds" || ev.recordId === "club_win_streak" || ev.recordId === "club_intl_titles") &&
      (ev.holderClub === userClub || ev.opponentClub === userClub);

    if (!isMyPlayer && !isMyClubRecord) continue;

    if (ev.tier === "world" && ev.kind === "broken") {
      hypeDelta += isMyPlayer ? 12 : 6;
      moraleDelta += isMyPlayer ? 10 : 5;
      coachTrustDelta += isMyPlayer ? 6 : 3;
      marketBoostPct += isMyPlayer ? 15 : 5;
      milestones.push(
        `Récord Histórico VCT: ${ev.recordLabel} (${formatRecordValue(ev.recordId, ev.newValue)} ${ev.unit} en ${ev.tournament} T${ev.season})`
      );
    } else if (ev.tier === "world" && ev.kind === "tied") {
      hypeDelta += isMyPlayer ? 5 : 2;
      moraleDelta += 4;
      coachTrustDelta += 2;
      milestones.push(
        `Igualó Récord VCT: ${ev.recordLabel} (${formatRecordValue(ev.recordId, ev.newValue)} ${ev.unit} T${ev.season})`
      );
    } else if (ev.tier === "club_region" && ev.kind === "broken" && isMyPlayer) {
      hypeDelta += 4;
      moraleDelta += 4;
      coachTrustDelta += 2;
    } else if (ev.tier === "personal_season" && ev.kind === "broken" && isMyPlayer) {
      moraleDelta += 1;
    }
  }

  return {
    hypeDelta: Math.min(16, hypeDelta),
    moraleDelta: Math.min(12, moraleDelta),
    coachTrustDelta: Math.min(8, coachTrustDelta),
    marketBoostPct: Math.min(25, marketBoostPct),
    milestones
  };
}

/**
 * Returns active VCT World Records currently held by a given player (for profile badge, market value, renewal demands).
 */
export function getPlayerActiveWorldRecords(
  book: VctRecordBook | undefined | null,
  playerName: string
): VctRecordEntry[] {
  if (!book || !playerName) return [];
  const norm = normalizeName(playerName);
  const out: VctRecordEntry[] = [];
  for (const id of RECORD_ORDER) {
    const entry = book.worldRecords[id];
    if (!entry || entry.scope !== "individual" || !entry.current) continue;
    if (entry.current.holders.some((h) => normalizeName(h.name) === norm)) {
      out.push(entry);
    }
  }
  return out;
}

/** Market value multiplier for players holding active VCT World Records (+15% for 1, +25% for 2+). */
export function getRecordMarketValueMultiplier(
  book: VctRecordBook | undefined | null,
  playerName: string
): number {
  const held = getPlayerActiveWorldRecords(book, playerName).length;
  if (held >= 2) return 1.25;
  if (held === 1) return 1.15;
  return 1;
}

/** Salary renewal demand multiplier for players holding active VCT World Records (+12% for 1, +20% for 2+). */
export function getRecordSalaryDemandMultiplier(
  book: VctRecordBook | undefined | null,
  playerName: string
): number {
  const held = getPlayerActiveWorldRecords(book, playerName).length;
  if (held >= 2) return 1.2;
  if (held === 1) return 1.12;
  return 1;
}

/**
 * Checks if a scheduled matchup triggers a pending "Revancha Histórica" from a recent dethronement.
 */
export function findPendingRecordRematch(
  book: VctRecordBook | undefined | null,
  clubA: string,
  clubB: string
): RecordRematchEntry | null {
  if (!book || !book.pendingRematches) return null;
  return (
    book.pendingRematches.find(
      (r) =>
        !r.resolved &&
        ((r.dethronedClub === clubA && r.newHolderClub === clubB) ||
          (r.dethronedClub === clubB && r.newHolderClub === clubA))
    ) || null
  );
}

/**
 * Checks for season-anniversary mentions of records broken in previous career seasons on the same week.
 */
export function checkRecordAnniversaries(
  book: VctRecordBook | undefined | null,
  season: number,
  week: number
): RecordNewsDraft[] {
  if (!book || !book.anniversaries) return [];
  const drafts: RecordNewsDraft[] = [];
  for (const ann of book.anniversaries) {
    if (season <= ann.season || ann.week !== week) continue;
    if (ann.announcedSeasons.includes(season)) continue;
    // Only celebrate if the record STILL stands!
    const current = book.worldRecords[ann.recordId]?.current;
    if (!current || current.value !== ann.value) continue;
    ann.announcedSeasons.push(season);
    const years = season - ann.season;
    const yrLabel = years === 1 ? "un año" : `${years} años`;
    drafts.push({
      eventIds: [`anniversary::${ann.id}::${season}`],
      cat: "RECORD",
      source: "VCT ARCHIVE · ANIVERSARIO",
      title: `Se cumple ${yrLabel} del récord histórico de ${ann.holderName} (${formatRecordValue(ann.recordId, ann.value)} ${book.worldRecords[ann.recordId].unit})`,
      body: `Tal semana como hoy en la temporada ${ann.season}, ${ann.holderName} (${ann.holderClub}) estableció la marca vigente de ${ann.recordLabel.toLowerCase()} con ${formatRecordValue(ann.recordId, ann.value)} ${book.worldRecords[ann.recordId].unit}. Nadie ha podido derribarla desde entonces.`,
      quote: `"Las grandes marcas se valoran aún más cuando pasan los años y siguen intactas." — Archivo VCT`,
      teams: [ann.holderClub].filter(Boolean),
      hot: false,
      tier: "world",
      recordId: ann.recordId
    });
    break; // Max 1 anniversary per week
  }
  return drafts;
}

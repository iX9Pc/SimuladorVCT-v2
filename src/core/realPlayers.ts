import { PLAYER_AGENTS, ROLE_DEFAULT_AGENTS, getPrimaryRoleFromStr, parsePlayerRoles } from "./agents.ts";
import { clampNumber, fnv1aHash, makeStablePlayerId } from "./balanceConfig.ts";
import type { Player, Region, RoleName, TeamMeta } from "./types.ts";

export interface RealPlayerBioMeta {
  age: number;
  countryCode: string;
  territory?: Region;
}

export interface RealFreeAgentSeed {
  id: string;
  n: string;
  r: string;
  aim: number;
  fd: number;
  clutch: number;
  entry: number;
  util: number;
  igl: number;
  conf: number;
  cons: number;
  pot: number;
  age: number;
  countryCode: string;
  territory: Region;
  agents: string[];
}

export interface RealProCatalogEntry {
  playerId: string;
  vlrId?: string;
  n: string;
  r: string;
  primaryRole: RoleName;
  secondaryRole: RoleName | "IGL" | null;
  aim: number;
  fd: number;
  clutch: number;
  entry: number;
  util: number;
  igl: number;
  conf: number;
  cons: number;
  ovr: number;
  pot: number;
  age: number;
  isSixthMan: boolean;
  source: "partner" | "free_agent";
  clubName: string | null;
  clubCode: string | null;
  clubColor: string | null;
  territory: Region;
  countryCode: string;
  agentPool: string[];
}

/**
 * 18 real Free Agents shared as a single source of truth between Manager Mode
 * and Legend Mode Real Pro Career.
 */
export const REAL_FREE_AGENTS_SEED: readonly RealFreeAgentSeed[] = [
  { id: "fa_derke", n: "Derke", r: "Duelista", aim: 94, fd: 93, clutch: 88, entry: 95, util: 80, igl: 69, conf: 89, cons: 85, pot: 93, age: 23, countryCode: "FI", territory: "EMEA", agents: ["Jett", "Raze", "Yoru", "Chamber", "Neon"] },
  { id: "fa_less", n: "Less", r: "Centinela", aim: 94, fd: 84, clutch: 94, entry: 84, util: 89, igl: 69, conf: 90, cons: 85, pot: 92, age: 21, countryCode: "BR", territory: "AMERICAS", agents: ["Viper", "Killjoy", "Cypher", "Chamber", "Veto"] },
  { id: "fa_leo", n: "Leo", r: "Iniciador", aim: 91, fd: 77, clutch: 94, entry: 73, util: 96, igl: 74, conf: 90, cons: 93, pot: 94, age: 22, countryCode: "SE", territory: "EMEA", agents: ["Sova", "Fade", "Tejo", "Skye"] },
  { id: "fa_demon1", n: "Demon1", r: "Duelista/Controlador", aim: 95, fd: 92, clutch: 88, entry: 93, util: 72, igl: 59, conf: 90, cons: 88, pot: 92, age: 24, countryCode: "US", territory: "AMERICAS", agents: ["Jett", "Chamber", "Brimstone", "Astra", "Neon"] },
  { id: "fa_meteor", n: "Meteor", r: "Centinela/Duelista", aim: 91, fd: 93, clutch: 85, entry: 92, util: 73, igl: 61, conf: 87, cons: 81, pot: 90, age: 26, countryCode: "KR", territory: "PACIFIC", agents: ["Chamber", "Killjoy", "Cypher", "Jett", "Yoru"] },
  { id: "fa_cauanzin", n: "cauanzin", r: "Iniciador", aim: 87, fd: 84, clutch: 88, entry: 81, util: 93, igl: 70, conf: 81, cons: 83, pot: 90, age: 21, countryCode: "BR", territory: "AMERICAS", agents: ["Fade", "Sova", "Skye", "Breach", "Tejo"] },
  { id: "fa_munchkin", n: "Munchkin", r: "Flex/IGL", aim: 82, fd: 80, clutch: 84, entry: 82, util: 89, igl: 91, conf: 89, cons: 74, pot: 86, age: 28, countryCode: "KR", territory: "PACIFIC", agents: ["Viper", "KAY/O", "Omen", "Killjoy", "Sage"] },
  { id: "fa_saadhak", n: "saadhak", r: "Flex/IGL", aim: 89, fd: 83, clutch: 88, entry: 81, util: 91, igl: 94, conf: 91, cons: 76, pot: 89, age: 29, countryCode: "AR", territory: "AMERICAS", agents: ["KAY/O", "Sova", "Fade", "Cypher", "Viper"] },
  { id: "fa_s0m", n: "s0m", r: "Controlador", aim: 94, fd: 87, clutch: 95, entry: 86, util: 90, igl: 66, conf: 91, cons: 86, pot: 94, age: 24, countryCode: "US", territory: "AMERICAS", agents: ["Omen", "Astra", "Harbor", "Miks", "Viper"] },
  { id: "fa_trexx", n: "trexx", r: "Iniciador", aim: 92, fd: 82, clutch: 92, entry: 81, util: 96, igl: 74, conf: 85, cons: 91, pot: 93, age: 22, countryCode: "RU", territory: "EMEA", agents: ["Fade", "Sova", "KAY/O", "Tejo", "Raze"] },
  { id: "fa_miniboo", n: "MiniBoo", r: "Duelista", aim: 92, fd: 92, clutch: 85, entry: 95, util: 73, igl: 63, conf: 82, cons: 77, pot: 92, age: 21, countryCode: "NL", territory: "EMEA", agents: ["Neon", "Raze", "Yoru", "Jett"] },
  { id: "fa_verno", n: "Verno", r: "Iniciador", aim: 91, fd: 82, clutch: 91, entry: 79, util: 91, igl: 68, conf: 84, cons: 92, pot: 91, age: 20, countryCode: "US", territory: "AMERICAS", agents: ["Sova", "Fade", "Skye", "Tejo", "Chamber"] },
  { id: "fa_sheydos", n: "sheydos", r: "Flex/Centinela", aim: 93, fd: 86, clutch: 93, entry: 83, util: 88, igl: 69, conf: 85, cons: 92, pot: 93, age: 25, countryCode: "RU", territory: "EMEA", agents: ["Sage", "Skye", "Killjoy", "Cypher", "Fade"] },
  { id: "fa_rarga", n: "Rarga", r: "Duelista", aim: 88, fd: 86, clutch: 81, entry: 89, util: 70, igl: 60, conf: 80, cons: 79, pot: 87, age: 24, countryCode: "RU", territory: "CHINA", agents: ["Neon", "Jett", "Yoru", "Raze", "Chamber"] },
  { id: "fa_hfmi0dzjc9z7", n: "hfmi0dzjc9z7", r: "Centinela", aim: 85, fd: 81, clutch: 92, entry: 80, util: 86, igl: 67, conf: 79, cons: 87, pot: 88, age: 23, countryCode: "CN", territory: "CHINA", agents: ["Cypher", "Killjoy", "Veto", "Vyse", "Chamber"] },
  { id: "fa_crazyguy", n: "crazyguy", r: "Iniciador/IGL", aim: 87, fd: 79, clutch: 86, entry: 82, util: 92, igl: 87, conf: 82, cons: 87, pot: 89, age: 29, countryCode: "VN", territory: "PACIFIC", agents: ["Sova", "Omen", "Fade", "Breach", "Sage"] },
  { id: "fa_jonahp", n: "JonahP", r: "Flex/Iniciador", aim: 84, fd: 79, clutch: 87, entry: 80, util: 93, igl: 71, conf: 79, cons: 89, pot: 88, age: 26, countryCode: "CA", territory: "AMERICAS", agents: ["Skye", "Sova", "KAY/O", "Breach", "Viper"] },
  { id: "fa_reduxx", n: "Reduxx", r: "Duelista/Flex", aim: 89, fd: 90, clutch: 79, entry: 90, util: 73, igl: 65, conf: 72, cons: 89, pot: 94, age: 19, countryCode: "US", territory: "AMERICAS", agents: ["Jett", "Raze", "Neon", "Omen", "Reyna"] }
];

/**
 * Deterministic real biographical metadata (age as of VCT 2027 season start & countryCode)
 * indexed by stable player ID from data/teams.json.
 */
export const REAL_PLAYER_BIO: Record<string, RealPlayerBioMeta> = {
  // Sentinels
  oxy: { age: 21, countryCode: "US", territory: "AMERICAS" },
  canezerra: { age: 18, countryCode: "US", territory: "AMERICAS" },
  brawk: { age: 26, countryCode: "US", territory: "AMERICAS" },
  keiko: { age: 22, countryCode: "GB", territory: "EMEA" },
  johnqt: { age: 28, countryCode: "MA", territory: "EMEA" },
  zellsis: { age: 28, countryCode: "US", territory: "AMERICAS" },
  // NRG
  zekken: { age: 21, countryCode: "US", territory: "AMERICAS" },
  mada: { age: 22, countryCode: "CA", territory: "AMERICAS" },
  skuba: { age: 23, countryCode: "US", territory: "AMERICAS" },
  eeiu: { age: 25, countryCode: "CA", territory: "AMERICAS" },
  ethan: { age: 26, countryCode: "US", territory: "AMERICAS" },
  // G2 Esports
  hyunmin: { age: 20, countryCode: "KR", territory: "PACIFIC" },
  sato: { age: 19, countryCode: "BR", territory: "AMERICAS" },
  trent: { age: 22, countryCode: "US", territory: "AMERICAS" },
  kingg: { age: 25, countryCode: "CL", territory: "AMERICAS" },
  leaf: { age: 23, countryCode: "US", territory: "AMERICAS" },
  // 100 Thieves
  cryocells: { age: 23, countryCode: "US", territory: "AMERICAS" },
  asuna: { age: 23, countryCode: "US", territory: "AMERICAS" },
  timotino: { age: 19, countryCode: "CA", territory: "AMERICAS" },
  bang: { age: 22, countryCode: "US", territory: "AMERICAS" },
  vora: { age: 21, countryCode: "CA", territory: "AMERICAS" },
  // Leviatán
  "neon-lev": { age: 19, countryCode: "BR", territory: "AMERICAS" },
  spike: { age: 19, countryCode: "BR", territory: "AMERICAS" },
  blowz: { age: 20, countryCode: "BR", territory: "AMERICAS" },
  erde: { age: 19, countryCode: "AR", territory: "AMERICAS" },
  lukxo: { age: 20, countryCode: "BR", territory: "AMERICAS" },
  // LOUD
  tkzin: { age: 19, countryCode: "BR", territory: "AMERICAS" },
  davih: { age: 20, countryCode: "BR", territory: "AMERICAS" },
  artzin: { age: 23, countryCode: "BR", territory: "AMERICAS" },
  basic: { age: 21, countryCode: "BR", territory: "AMERICAS" },
  cortezia: { age: 21, countryCode: "BR", territory: "AMERICAS" },
  // MIBR
  dgzin: { age: 26, countryCode: "BR", territory: "AMERICAS" },
  turkish: { age: 21, countryCode: "BR", territory: "AMERICAS" },
  kring: { age: 21, countryCode: "BR", territory: "AMERICAS" },
  phc: { age: 22, countryCode: "BR", territory: "AMERICAS" },
  mazino: { age: 25, countryCode: "CL", territory: "AMERICAS" },
  // KRÜ Esports
  raised: { age: 20, countryCode: "CL", territory: "AMERICAS" },
  darker: { age: 21, countryCode: "CO", territory: "AMERICAS" },
  "david-kru": { age: 20, countryCode: "AR", territory: "AMERICAS" },
  shyy: { age: 22, countryCode: "CL", territory: "AMERICAS" },
  beng: { age: 22, countryCode: "AR", territory: "AMERICAS" },
  // Fnatic
  kaajak: { age: 22, countryCode: "PL", territory: "EMEA" },
  marteen: { age: 21, countryCode: "DE", territory: "EMEA" },
  cloud: { age: 23, countryCode: "RU", territory: "EMEA" },
  valyn: { age: 23, countryCode: "US", territory: "AMERICAS" },
  minny: { age: 20, countryCode: "DE", territory: "EMEA" },
  // FUT Esports
  aspas: { age: 23, countryCode: "BR", territory: "AMERICAS" },
  wo0t: { age: 20, countryCode: "TR", territory: "EMEA" },
  batujnax: { age: 20, countryCode: "TR", territory: "EMEA" },
  hezacoil: { age: 21, countryCode: "TR", territory: "EMEA" },
  yetujey: { age: 21, countryCode: "TR", territory: "EMEA" },
  // Gentle Mates
  kozzy: { age: 21, countryCode: "FR", territory: "EMEA" },
  alfajer: { age: 21, countryCode: "TR", territory: "EMEA" },
  boaster: { age: 31, countryCode: "GB", territory: "EMEA" },
  ruxic: { age: 20, countryCode: "TR", territory: "EMEA" },
  magnum: { age: 25, countryCode: "DE", territory: "EMEA" },
  // Karmine Corp
  lewn: { age: 20, countryCode: "TR", territory: "EMEA" },
  n4rrate: { age: 24, countryCode: "US", territory: "AMERICAS" },
  avez: { age: 21, countryCode: "EG", territory: "EMEA" },
  dos9: { age: 21, countryCode: "KZ", territory: "EMEA" },
  suygetsu: { age: 24, countryCode: "RU", territory: "EMEA" },
  chaza: { age: 20, countryCode: "FR", territory: "EMEA" },
  // Team Vitality
  jawgemo: { age: 27, countryCode: "US", territory: "AMERICAS" },
  jamppi: { age: 25, countryCode: "FI", territory: "EMEA" },
  sayonara: { age: 18, countryCode: "DE", territory: "EMEA" },
  profek: { age: 22, countryCode: "PL", territory: "EMEA" },
  chronicle: { age: 24, countryCode: "RU", territory: "EMEA" },
  // Team Heretics
  jamelinho213: { age: 19, countryCode: "ES", territory: "EMEA" },
  hiro: { age: 20, countryCode: "NL", territory: "EMEA" },
  riens: { age: 21, countryCode: "TR", territory: "EMEA" },
  chloric: { age: 21, countryCode: "GB", territory: "EMEA" },
  benjyfishy: { age: 22, countryCode: "GB", territory: "EMEA" },
  // Team Liquid
  kamo: { age: 21, countryCode: "PL", territory: "EMEA" },
  gsr: { age: 21, countryCode: "GB", territory: "EMEA" },
  kachoww: { age: 20, countryCode: "FR", territory: "EMEA" },
  kicks: { age: 21, countryCode: "FI", territory: "EMEA" },
  nats: { age: 24, countryCode: "RU", territory: "EMEA" },
  // BBL Esports
  comeback: { age: 19, countryCode: "TR", territory: "EMEA" },
  lar0k: { age: 20, countryCode: "TR", territory: "EMEA" },
  loita: { age: 20, countryCode: "TR", territory: "EMEA" },
  oroni: { age: 21, countryCode: "TR", territory: "EMEA" },
  rose: { age: 22, countryCode: "TR", territory: "EMEA" },
  // T1
  buzz: { age: 24, countryCode: "KR", territory: "PACIFIC" },
  izu: { age: 21, countryCode: "KR", territory: "PACIFIC" },
  tenz: { age: 25, countryCode: "CA", territory: "AMERICAS" },
  crashies: { age: 28, countryCode: "US", territory: "AMERICAS" },
  stax: { age: 26, countryCode: "KR", territory: "PACIFIC" },
  // Paper Rex
  something: { age: 24, countryCode: "RU", territory: "EMEA" },
  primmie: { age: 21, countryCode: "TH", territory: "PACIFIC" },
  forsaken: { age: 22, countryCode: "ID", territory: "PACIFIC" },
  invy: { age: 22, countryCode: "PH", territory: "PACIFIC" },
  patmen: { age: 25, countryCode: "PH", territory: "PACIFIC" },
  // Gen.G
  t3xture: { age: 27, countryCode: "KR", territory: "PACIFIC" },
  dambi: { age: 22, countryCode: "KR", territory: "PACIFIC" },
  ray: { age: 21, countryCode: "KR", territory: "PACIFIC" },
  karon: { age: 24, countryCode: "KR", territory: "PACIFIC" },
  mako: { age: 25, countryCode: "KR", territory: "PACIFIC" },
  xiesta: { age: 22, countryCode: "KR", territory: "PACIFIC" },
  // Rex Regum Qeon
  jemkin: { age: 22, countryCode: "RU", territory: "EMEA" },
  monyet: { age: 21, countryCode: "ID", territory: "PACIFIC" },
  "autumn-player": { age: 24, countryCode: "AU", territory: "PACIFIC" },
  xffero: { age: 23, countryCode: "ID", territory: "PACIFIC" },
  xavi8k: { age: 23, countryCode: "PH", territory: "PACIFIC" },
  // ZETA DIVISION
  absol: { age: 20, countryCode: "JP", territory: "PACIFIC" },
  syouta: { age: 22, countryCode: "JP", territory: "PACIFIC" },
  eko: { age: 23, countryCode: "KR", territory: "PACIFIC" },
  yatsuka: { age: 21, countryCode: "JP", territory: "PACIFIC" },
  "ken-zeta": { age: 22, countryCode: "JP", territory: "PACIFIC" },
  // FULL SENSE
  ara: { age: 21, countryCode: "TH", territory: "PACIFIC" },
  killua: { age: 20, countryCode: "TH", territory: "PACIFIC" },
  jitboys: { age: 22, countryCode: "TH", territory: "PACIFIC" },
  "leviathan-fs": { age: 21, countryCode: "TH", territory: "PACIFIC" },
  kr1stal: { age: 24, countryCode: "RU", territory: "EMEA" },
  seph1roth: { age: 22, countryCode: "TH", territory: "PACIFIC" },
  // Crazy Raccoon
  meiy: { age: 23, countryCode: "JP", territory: "PACIFIC" },
  akame: { age: 22, countryCode: "KR", territory: "PACIFIC" },
  aace: { age: 21, countryCode: "JP", territory: "PACIFIC" },
  sugarz3ro: { age: 23, countryCode: "JP", territory: "PACIFIC" },
  clz: { age: 25, countryCode: "JP", territory: "PACIFIC" },
  // Xi Lai Gaming
  zmjjkk: { age: 22, countryCode: "CN", territory: "CHINA" },
  "zeus-xlg": { age: 21, countryCode: "CN", territory: "CHINA" },
  d4v41: { age: 28, countryCode: "MY", territory: "PACIFIC" },
  happywei: { age: 22, countryCode: "CN", territory: "CHINA" },
  wsleo: { age: 22, countryCode: "TW", territory: "CHINA" },
  // EDward Gaming
  stew: { age: 20, countryCode: "KR", territory: "PACIFIC" },
  jieni7: { age: 20, countryCode: "CN", territory: "CHINA" },
  rossy: { age: 23, countryCode: "US", territory: "AMERICAS" },
  iamgrq: { age: 22, countryCode: "CN", territory: "CHINA" },
  yosemite: { age: 25, countryCode: "CN", territory: "CHINA" },
  zjc: { age: 21, countryCode: "CN", territory: "CHINA" },
  // Bilibili Gaming
  whzy: { age: 24, countryCode: "CN", territory: "CHINA" },
  alvinboy: { age: 21, countryCode: "CN", territory: "CHINA" },
  nephh: { age: 23, countryCode: "SG", territory: "PACIFIC" },
  smoggy: { age: 24, countryCode: "CN", territory: "CHINA" },
  knight: { age: 24, countryCode: "CN", territory: "CHINA" },
  // Weibo Gaming
  babybay: { age: 31, countryCode: "US", territory: "AMERICAS" },
  yoyo: { age: 21, countryCode: "CN", territory: "CHINA" },
  heybay: { age: 24, countryCode: "HK", territory: "CHINA" },
  lysoar: { age: 22, countryCode: "CN", territory: "CHINA" },
  erv: { age: 21, countryCode: "CN", territory: "CHINA" },
  satoshi: { age: 20, countryCode: "CN", territory: "CHINA" },
  razziss: { age: 21, countryCode: "CN", territory: "CHINA" },
  // TYLOO
  splash: { age: 21, countryCode: "CN", territory: "CHINA" },
  slowly: { age: 22, countryCode: "CN", territory: "CHINA" },
  siufatbb: { age: 24, countryCode: "HK", territory: "CHINA" },
  sunflower: { age: 22, countryCode: "CN", territory: "CHINA" },
  sharks: { age: 21, countryCode: "CN", territory: "CHINA" },
  xihe: { age: 20, countryCode: "CN", territory: "CHINA" },
  // Trace Esports
  kai: { age: 23, countryCode: "CN", territory: "CHINA" },
  nobody: { age: 24, countryCode: "CN", territory: "CHINA" },
  nicc: { age: 23, countryCode: "CN", territory: "CHINA" },
  chichoo: { age: 25, countryCode: "CN", territory: "CHINA" },
  fengf: { age: 23, countryCode: "CN", territory: "CHINA" },
  abo: { age: 24, countryCode: "CN", territory: "CHINA" },
  // JD Gaming
  glacier: { age: 21, countryCode: "CN", territory: "CHINA" },
  zhe: { age: 21, countryCode: "CN", territory: "CHINA" },
  berlin: { age: 24, countryCode: "TW", territory: "CHINA" },
  jkuro: { age: 23, countryCode: "HK", territory: "CHINA" },
  yuicaw: { age: 23, countryCode: "TW", territory: "CHINA" },
  crownfisher: { age: 21, countryCode: "CN", territory: "CHINA" },
  // All Gamers
  jinggg: { age: 23, countryCode: "SG", territory: "PACIFIC" },
  f4ngeer: { age: 21, countryCode: "RU", territory: "EMEA" },
  shr1mp: { age: 22, countryCode: "CN", territory: "CHINA" },
  k1ra: { age: 20, countryCode: "CN", territory: "CHINA" },
  spring: { age: 21, countryCode: "TW", territory: "CHINA" }
};

const REGION_DEFAULT_COUNTRY: Record<Region, string> = {
  AMERICAS: "US",
  EMEA: "GB",
  PACIFIC: "KR",
  CHINA: "CN"
};

export function getStablePlayerId(
  p: { id?: string; n: string },
  isFreeAgent = false
): string {
  if (typeof p.id === "string" && p.id.trim().length > 0) {
    return p.id.trim().toLowerCase();
  }
  const base = makeStablePlayerId(p.n).replace(/^pl_/, "");
  return isFreeAgent ? `fa_${base}` : base;
}

/**
 * Single canonical anti-clone filter used across own squad, opponent rosters,
 * offers, and free agents in Legend Mode.
 */
export function filterOutExcludedPlayer<T extends { id?: string; n: string }>(
  players: T[],
  excludedId?: string | null,
  excludedName?: string | null
): T[] {
  const normId = excludedId ? excludedId.trim().toLowerCase() : "";
  const normName = excludedName ? excludedName.trim().toLowerCase() : "";
  if (!normId && !normName) return players;

  return players.filter((p) => {
    const pid = getStablePlayerId(p);
    if (normId && pid === normId) return false;
    if (normName && p.n.trim().toLowerCase() === normName) return false;
    return true;
  });
}

export function calcCorePlayerOvr(
  p: Pick<Player, "aim" | "fd" | "clutch" | "entry" | "util">
): number {
  return Math.round(p.aim * 0.35 + p.fd * 0.18 + p.clutch * 0.15 + p.entry * 0.15 + p.util * 0.17);
}

/**
 * Deterministic age lookup for any real player:
 * 1) Explicit REAL_PLAYER_BIO / REAL_FREE_AGENTS_SEED age
 * 2) Deterministic formula seeded by stable playerId + (pot - ovr) (zero Math.random())
 */
export function getDeterministicPlayerAge(
  p: Pick<Player, "id" | "n" | "aim" | "fd" | "clutch" | "entry" | "util" | "pot" | "conf">,
  explicitAge?: number
): number {
  if (typeof explicitAge === "number" && Number.isFinite(explicitAge)) {
    return clampNumber(Math.round(explicitAge), 17, 36);
  }
  const pid = getStablePlayerId(p);
  const bio = REAL_PLAYER_BIO[pid];
  if (bio) return bio.age;
  const fa = REAL_FREE_AGENTS_SEED.find(
    (f) => f.id === pid || f.n.toLowerCase() === p.n.trim().toLowerCase()
  );
  if (fa) return fa.age;

  const ovr = calcCorePlayerOvr(p);
  const gap = Math.max(0, (p.pot || ovr) - ovr);
  const hashOffset = (fnv1aHash(pid) % 3) - 1; // -1, 0, +1
  return clampNumber(23 - Math.round(gap * 0.45) + (p.conf < 72 ? -1 : 0) + hashOffset, 18, 29);
}

export function getDeterministicPlayerCountryCode(
  p: { id?: string; n: string },
  fallbackRegion: Region = "AMERICAS"
): { countryCode: string; territory: Region } {
  const pid = getStablePlayerId(p);
  const bio = REAL_PLAYER_BIO[pid];
  if (bio) {
    return {
      countryCode: bio.countryCode,
      territory: bio.territory || fallbackRegion
    };
  }
  const fa = REAL_FREE_AGENTS_SEED.find(
    (f) => f.id === pid || f.n.toLowerCase() === p.n.trim().toLowerCase()
  );
  if (fa) {
    return {
      countryCode: fa.countryCode,
      territory: fa.territory
    };
  }
  return {
    countryCode: REGION_DEFAULT_COUNTRY[fallbackRegion] || "US",
    territory: fallbackRegion
  };
}

function parseSecondaryRoleFromStr(roleStr: string, primary: RoleName): RoleName | "IGL" | null {
  const upper = (roleStr || "").toUpperCase();
  if (upper.includes("IGL")) return "IGL";
  const parsed = parsePlayerRoles(roleStr);
  if (parsed.secondary && parsed.secondary !== primary) {
    return parsed.secondary;
  }
  return null;
}

/**
 * Builds the complete real pro catalog (165 Partner pros + 18 Real Free Agents = 183 pros),
 * deduplicated by stable playerId and lowercase nick.
 */
export function buildRealProCatalog(
  dbTeams: Record<string, Player[]>,
  dbMeta: Record<string, TeamMeta>
): RealProCatalogEntry[] {
  const catalog: RealProCatalogEntry[] = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();

  for (const [clubName, players] of Object.entries(dbTeams)) {
    const meta = dbMeta[clubName];
    const clubReg: Region = meta?.reg || "AMERICAS";
    for (const p of players || []) {
      const playerId = getStablePlayerId(p, false);
      const normName = p.n.trim().toLowerCase();
      if (seenIds.has(playerId) || seenNames.has(normName)) continue;
      seenIds.add(playerId);
      seenNames.add(normName);

      const primaryRole = getPrimaryRoleFromStr(p.r);
      const secondaryRole = parseSecondaryRoleFromStr(p.r, primaryRole);
      const ovr = calcCorePlayerOvr(p);
      const age = getDeterministicPlayerAge(p);
      const geo = getDeterministicPlayerCountryCode(p, clubReg);
      const agentPool =
        Array.isArray(p._agentPool) && p._agentPool.length > 0
          ? [...p._agentPool]
          : PLAYER_AGENTS[p.n]?.length
            ? [...PLAYER_AGENTS[p.n]]
            : (ROLE_DEFAULT_AGENTS[primaryRole] || ROLE_DEFAULT_AGENTS.Flex).slice(0, 4);

      catalog.push({
        playerId,
        vlrId: p.vlrId,
        n: p.n,
        r: p.r,
        primaryRole,
        secondaryRole,
        aim: p.aim,
        fd: p.fd,
        clutch: p.clutch,
        entry: p.entry,
        util: p.util,
        igl: p.igl,
        conf: p.conf,
        cons: p.cons,
        ovr,
        pot: Math.max(p.pot || ovr, ovr),
        age,
        isSixthMan: Boolean(p.sub),
        source: "partner",
        clubName,
        clubCode: meta?.code || clubName.slice(0, 3).toUpperCase(),
        clubColor: meta?.color || "#38BDF8",
        territory: geo.territory,
        countryCode: geo.countryCode,
        agentPool
      });
    }
  }

  for (const fa of REAL_FREE_AGENTS_SEED) {
    const playerId = fa.id;
    const normName = fa.n.trim().toLowerCase();
    if (seenIds.has(playerId) || seenNames.has(normName)) continue;
    seenIds.add(playerId);
    seenNames.add(normName);

    const primaryRole = getPrimaryRoleFromStr(fa.r);
    const secondaryRole = parseSecondaryRoleFromStr(fa.r, primaryRole);
    const ovr = calcCorePlayerOvr(fa);

    catalog.push({
      playerId,
      n: fa.n,
      r: fa.r,
      primaryRole,
      secondaryRole,
      aim: fa.aim,
      fd: fa.fd,
      clutch: fa.clutch,
      entry: fa.entry,
      util: fa.util,
      igl: fa.igl,
      conf: fa.conf,
      cons: fa.cons,
      ovr,
      pot: Math.max(fa.pot, ovr),
      age: fa.age,
      isSixthMan: false,
      source: "free_agent",
      clubName: null,
      clubCode: null,
      clubColor: null,
      territory: fa.territory,
      countryCode: fa.countryCode,
      agentPool: [...fa.agents]
    });
  }

  return catalog.sort((a, b) => b.ovr - a.ovr || b.pot - a.pot || a.n.localeCompare(b.n));
}

import type { AgentConfig, MapName, Player, RoleName } from "./types.ts";

type BaseSevenMaps = Pick<
  Record<MapName, number>,
  "Ascent" | "Bind" | "Breeze" | "Haven" | "Lotus" | "Split" | "Sunset"
>;

type ExtraSixMaps = Pick<
  Record<MapName, number>,
  "Abyss" | "Corrode" | "Fracture" | "Icebox" | "Pearl" | "Summit"
>;

type RawAgentConfig = Omit<AgentConfig, "maps"> & { maps: BaseSevenMaps };

const BASE_AGENTS: Record<string, RawAgentConfig> = {
  // Duelistas (9)
  Jett:    { role: "Duelista", secondaryRole: null,        entryType: "dive",    cannotSoloRole: false, op: true,  ecoBoost: 1.0,  maps: { Ascent: 96, Bind: 76, Breeze: 97, Haven: 93, Lotus: 82, Split: 85, Sunset: 82 } },
  Raze:    { role: "Duelista", secondaryRole: null,        entryType: "dive",    cannotSoloRole: false, op: false, ecoBoost: 1.0,  maps: { Ascent: 79, Bind: 98, Breeze: 71, Haven: 80, Lotus: 96, Split: 98, Sunset: 92 } },
  Neon:    { role: "Duelista", secondaryRole: null,        entryType: "dive",    cannotSoloRole: false, op: false, ecoBoost: 1.02, maps: { Ascent: 83, Bind: 84, Breeze: 86, Haven: 96, Lotus: 94, Split: 89, Sunset: 96 } },
  Waylay:  { role: "Duelista", secondaryRole: null,        entryType: "dive",    cannotSoloRole: false, op: true,  ecoBoost: 1.0,  maps: { Ascent: 90, Bind: 84, Breeze: 89, Haven: 90, Lotus: 88, Split: 88, Sunset: 89 } },
  Hush:    { role: "Duelista", secondaryRole: null,        entryType: "dive",    cannotSoloRole: false, op: false, ecoBoost: 1.03, hush: true, maps: { Ascent: 90, Bind: 92, Breeze: 84, Haven: 93, Lotus: 95, Split: 96, Sunset: 95 } },
  Yoru:    { role: "Duelista", secondaryRole: "Iniciador", entryType: "hybrid",  cannotSoloRole: false, op: true,  ecoBoost: 1.02, maps: { Ascent: 86, Bind: 94, Breeze: 95, Haven: 91, Lotus: 87, Split: 90, Sunset: 85 } },
  Phoenix: { role: "Duelista", secondaryRole: "Iniciador", entryType: "contact", cannotSoloRole: true,  op: false, ecoBoost: 1.02, maps: { Ascent: 82, Bind: 84, Breeze: 72, Haven: 85, Lotus: 80, Split: 84, Sunset: 86 } },
  Iso:     { role: "Duelista", secondaryRole: null,        entryType: "contact", cannotSoloRole: true,  op: false, ecoBoost: 1.04, maps: { Ascent: 85, Bind: 80, Breeze: 85, Haven: 92, Lotus: 86, Split: 82, Sunset: 84 } },
  Reyna:   { role: "Duelista", secondaryRole: null,        entryType: "contact", cannotSoloRole: true,  op: false, ecoBoost: 1.03, maps: { Ascent: 78, Bind: 76, Breeze: 82, Haven: 80, Lotus: 78, Split: 80, Sunset: 81 } },

  // Iniciadores (7)
  Sova:    { role: "Iniciador", secondaryRole: null,       initType: "recon",    cannotSoloRole: false, op: false, ecoBoost: 1.0,  maps: { Ascent: 98, Bind: 78, Breeze: 98, Haven: 96, Lotus: 83, Split: 74, Sunset: 89 } },
  Fade:    { role: "Iniciador", secondaryRole: null,       initType: "recon",    cannotSoloRole: false, op: false, ecoBoost: 1.0,  maps: { Ascent: 84, Bind: 93, Breeze: 76, Haven: 83, Lotus: 96, Split: 91, Sunset: 89 } },
  Skye:    { role: "Iniciador", secondaryRole: null,       initType: "hybrid",   cannotSoloRole: false, op: false, ecoBoost: 1.0,  maps: { Ascent: 80, Bind: 95, Breeze: 87, Haven: 85, Lotus: 83, Split: 93, Sunset: 82 } },
  Gekko:   { role: "Iniciador", secondaryRole: null,       initType: "hybrid",   cannotSoloRole: false, op: false, ecoBoost: 1.01, maps: { Ascent: 83, Bind: 92, Breeze: 79, Haven: 83, Lotus: 88, Split: 86, Sunset: 93 } },
  Tejo:    { role: "Iniciador", secondaryRole: null,       initType: "hybrid",   cannotSoloRole: false, op: false, ecoBoost: 1.02, maps: { Ascent: 86, Bind: 94, Breeze: 83, Haven: 92, Lotus: 94, Split: 91, Sunset: 90 } },
  "KAY/O": { role: "Iniciador", secondaryRole: "Duelista", initType: "flash",    cannotSoloRole: true,  op: false, ecoBoost: 1.0,  maps: { Ascent: 95, Bind: 78, Breeze: 89, Haven: 87, Lotus: 81, Split: 85, Sunset: 85 } },
  Breach:  { role: "Iniciador", secondaryRole: null,       initType: "flash",    cannotSoloRole: true,  op: false, ecoBoost: 1.0,  maps: { Ascent: 80, Bind: 83, Breeze: 70, Haven: 94, Lotus: 90, Split: 93, Sunset: 93 } },

  // Controladores (7)
  Omen:      { role: "Controlador", secondaryRole: null,        smokeType: "pure",        cannotSoloRole: false, op: false, ecoBoost: 1.01, maps: { Ascent: 98, Bind: 82, Breeze: 80, Haven: 97, Lotus: 97, Split: 96, Sunset: 95 } },
  Brimstone: { role: "Controlador", secondaryRole: null,        smokeType: "pure",        cannotSoloRole: false, op: false, ecoBoost: 1.0,  maps: { Ascent: 78, Bind: 97, Breeze: 70, Haven: 78, Lotus: 76, Split: 82, Sunset: 78 } },
  Astra:     { role: "Controlador", secondaryRole: null,        smokeType: "pure",        cannotSoloRole: false, op: false, ecoBoost: 1.0,  maps: { Ascent: 85, Bind: 86, Breeze: 79, Haven: 89, Lotus: 88, Split: 94, Sunset: 85 } },
  Miks:      { role: "Controlador", secondaryRole: null,        smokeType: "pure",        cannotSoloRole: false, op: false, ecoBoost: 1.02, maps: { Ascent: 86, Bind: 92, Breeze: 77, Haven: 88, Lotus: 91, Split: 93, Sunset: 92 } },
  Clove:     { role: "Controlador", secondaryRole: "Duelista",  smokeType: "hybrid_dome", cannotSoloRole: false, op: false, ecoBoost: 1.03, maps: { Ascent: 84, Bind: 82, Breeze: 74, Haven: 85, Lotus: 86, Split: 87, Sunset: 89 } },
  Viper:     { role: "Controlador", secondaryRole: "Centinela", smokeType: "hybrid_wall", cannotSoloRole: true,  op: false, ecoBoost: 1.0,  wall: true, maps: { Ascent: 79, Bind: 97, Breeze: 99, Haven: 83, Lotus: 95, Split: 90, Sunset: 85 } },
  Harbor:    { role: "Controlador", secondaryRole: "Iniciador", smokeType: "hybrid_wall", cannotSoloRole: true,  op: false, ecoBoost: 1.0,  wall: true, maps: { Ascent: 78, Bind: 84, Breeze: 90, Haven: 80, Lotus: 83, Split: 81, Sunset: 82 } },

  // Centinelas (7)
  Cypher:   { role: "Centinela", secondaryRole: null,          sentinelType: "pure",   cannotSoloRole: false, op: false, ecoBoost: 1.0,  maps: { Ascent: 89, Bind: 90, Breeze: 95, Haven: 94, Lotus: 88, Split: 96, Sunset: 98 } },
  Killjoy:  { role: "Centinela", secondaryRole: null,          sentinelType: "pure",   cannotSoloRole: false, op: false, ecoBoost: 1.0,  maps: { Ascent: 97, Bind: 83, Breeze: 79, Haven: 92, Lotus: 95, Split: 84, Sunset: 81 } },
  Vyse:     { role: "Centinela", secondaryRole: null,          sentinelType: "pure",   cannotSoloRole: false, op: false, ecoBoost: 1.0,  maps: { Ascent: 90, Bind: 92, Breeze: 80, Haven: 91, Lotus: 90, Split: 94, Sunset: 89 } },
  Veto:     { role: "Centinela", secondaryRole: null,          sentinelType: "pure",   cannotSoloRole: false, op: false, ecoBoost: 1.02, maps: { Ascent: 90, Bind: 93, Breeze: 84, Haven: 91, Lotus: 94, Split: 93, Sunset: 91 } },
  Chamber:  { role: "Centinela", secondaryRole: "Duelista",    sentinelType: "hybrid", cannotSoloRole: true,  op: true,  ecoBoost: 1.13, maps: { Ascent: 82, Bind: 85, Breeze: 98, Haven: 88, Lotus: 90, Split: 79, Sunset: 86 } },
  Deadlock: { role: "Centinela", secondaryRole: "Iniciador",   sentinelType: "hybrid", cannotSoloRole: true,  op: false, ecoBoost: 1.0,  maps: { Ascent: 87, Bind: 91, Breeze: 76, Haven: 83, Lotus: 85, Split: 90, Sunset: 85 } },
  Sage:     { role: "Centinela", secondaryRole: "Controlador", sentinelType: "hybrid", cannotSoloRole: true,  op: false, ecoBoost: 1.0,  maps: { Ascent: 80, Bind: 83, Breeze: 74, Haven: 82, Lotus: 79, Split: 89, Sunset: 84 } }
};

const EXTRA_MAP_FITS: Record<string, ExtraSixMaps> = {
  Jett:      { Abyss: 96, Corrode: 84, Fracture: 80, Icebox: 94, Pearl: 93, Summit: 89 },
  Raze:      { Abyss: 78, Corrode: 94, Fracture: 97, Icebox: 79, Pearl: 82, Summit: 93 },
  Neon:      { Abyss: 88, Corrode: 92, Fracture: 96, Icebox: 83, Pearl: 90, Summit: 94 },
  Waylay:    { Abyss: 91, Corrode: 88, Fracture: 89, Icebox: 88, Pearl: 88, Summit: 90 },
  Hush:      { Abyss: 89, Corrode: 94, Fracture: 95, Icebox: 87, Pearl: 91, Summit: 95 },
  Yoru:      { Abyss: 94, Corrode: 88, Fracture: 86, Icebox: 86, Pearl: 93, Summit: 90 },
  Phoenix:   { Abyss: 76, Corrode: 84, Fracture: 84, Icebox: 77, Pearl: 85, Summit: 84 },
  Iso:       { Abyss: 84, Corrode: 85, Fracture: 83, Icebox: 84, Pearl: 86, Summit: 86 },
  Reyna:     { Abyss: 82, Corrode: 79, Fracture: 78, Icebox: 82, Pearl: 81, Summit: 80 },
  Sova:      { Abyss: 97, Corrode: 84, Fracture: 74, Icebox: 96, Pearl: 92, Summit: 91 },
  Fade:      { Abyss: 83, Corrode: 94, Fracture: 85, Icebox: 79, Pearl: 94, Summit: 92 },
  Skye:      { Abyss: 82, Corrode: 87, Fracture: 86, Icebox: 80, Pearl: 87, Summit: 86 },
  Gekko:     { Abyss: 85, Corrode: 88, Fracture: 88, Icebox: 94, Pearl: 87, Summit: 88 },
  Tejo:      { Abyss: 87, Corrode: 93, Fracture: 96, Icebox: 88, Pearl: 92, Summit: 91 },
  "KAY/O":   { Abyss: 88, Corrode: 85, Fracture: 87, Icebox: 89, Pearl: 88, Summit: 87 },
  Breach:    { Abyss: 80, Corrode: 91, Fracture: 98, Icebox: 72, Pearl: 82, Summit: 90 },
  Omen:      { Abyss: 95, Corrode: 96, Fracture: 82, Icebox: 83, Pearl: 86, Summit: 96 },
  Brimstone: { Abyss: 74, Corrode: 85, Fracture: 98, Icebox: 71, Pearl: 80, Summit: 84 },
  Astra:     { Abyss: 95, Corrode: 88, Fracture: 84, Icebox: 76, Pearl: 97, Summit: 88 },
  Miks:      { Abyss: 87, Corrode: 93, Fracture: 88, Icebox: 84, Pearl: 90, Summit: 94 },
  Clove:     { Abyss: 80, Corrode: 87, Fracture: 84, Icebox: 79, Pearl: 84, Summit: 88 },
  Viper:     { Abyss: 85, Corrode: 94, Fracture: 86, Icebox: 99, Pearl: 95, Summit: 88 },
  Harbor:    { Abyss: 83, Corrode: 86, Fracture: 79, Icebox: 91, Pearl: 93, Summit: 83 },
  Cypher:    { Abyss: 95, Corrode: 95, Fracture: 94, Icebox: 82, Pearl: 93, Summit: 94 },
  Killjoy:   { Abyss: 84, Corrode: 89, Fracture: 93, Icebox: 97, Pearl: 94, Summit: 89 },
  Vyse:      { Abyss: 92, Corrode: 92, Fracture: 90, Icebox: 86, Pearl: 94, Summit: 91 },
  Veto:      { Abyss: 91, Corrode: 94, Fracture: 91, Icebox: 93, Pearl: 92, Summit: 93 },
  Chamber:   { Abyss: 89, Corrode: 84, Fracture: 89, Icebox: 87, Pearl: 87, Summit: 86 },
  Deadlock:  { Abyss: 85, Corrode: 89, Fracture: 88, Icebox: 84, Pearl: 85, Summit: 87 },
  Sage:      { Abyss: 81, Corrode: 84, Fracture: 82, Icebox: 91, Pearl: 83, Summit: 84 }
};

export const AGENTS: Record<string, AgentConfig> = Object.fromEntries(
  Object.entries(BASE_AGENTS).map(([name, cfg]) => [
    name,
    {
      ...cfg,
      maps: { ...cfg.maps, ...EXTRA_MAP_FITS[name] }
    }
  ])
);

export const HUSH_MASTERY: Record<string, number> = {
  spike: 1.0,
  spikezin: 1.0,
  OXY: 1.0,
  zekken: 1.0,
  Timotino: 1.0,
  tkzin: 1.0,
  primmie: 1.0,
  BuZz: 1.0,
  aspas: 0.55
};

export const PLAYER_AGENTS: Record<string, string[]> = {
  // Sentinels
  OXY: ["Hush", "Neon", "Yoru", "Jett", "Raze", "Chamber"],
  canezerra: ["Yoru", "Raze", "Phoenix", "Omen", "Iso", "Jett"],
  brawk: ["Fade", "Sova", "Tejo", "Vyse", "Skye", "Breach"],
  keiko: ["Omen", "Viper", "Chamber", "Brimstone", "Miks", "Clove"],
  johnqt: ["Cypher", "Viper", "Fade", "Omen", "Harbor", "Veto"],
  Zellsis: ["KAY/O", "Killjoy", "Viper", "Breach", "Deadlock", "Raze"],
  // NRG
  zekken: ["Hush", "Raze", "Neon", "Jett", "Yoru", "Sova"],
  mada: ["Neon", "Raze", "Jett", "Omen", "Chamber", "Phoenix"],
  skuba: ["Omen", "Cypher", "Viper", "Astra", "Brimstone", "Veto"],
  eeiu: ["Sova", "Fade", "Breach", "Tejo", "Skye", "Omen"],
  Ethan: ["KAY/O", "Omen", "Fade", "Breach", "Phoenix", "Skye"],
  // G2 Esports
  HYUNMIN: ["Waylay", "Jett", "Neon", "Raze", "Yoru"],
  Sato: ["Neon", "Jett", "Raze", "Yoru", "Phoenix", "KAY/O"],
  trent: ["Sova", "Fade", "Tejo", "Skye", "Viper"],
  kiNgg: ["Omen", "Viper", "Brimstone", "Harbor", "Miks", "Astra"],
  leaf: ["Viper", "Vyse", "Chamber", "Cypher", "Veto", "Astra"],
  // 100 Thieves
  Cryocells: ["Chamber", "Jett", "Brimstone", "Cypher", "Viper", "Yoru"],
  Asuna: ["Raze", "KAY/O", "Phoenix", "Omen", "Neon", "Gekko"],
  Timotino: ["Hush", "Neon", "Jett", "Waylay", "Raze", "Yoru"],
  bang: ["Omen", "Viper", "Harbor", "Astra", "Miks", "Brimstone"],
  vora: ["Fade", "Sova", "Skye", "Tejo", "Omen", "Breach"],
  // Leviatán
  Neon: ["Neon", "Yoru", "Jett", "Raze", "Chamber"],
  spike: ["Hush", "Neon", "Raze", "Gekko", "KAY/O", "Yoru"],
  blowz: ["Fade", "Sova", "Skye", "Tejo", "Gekko"],
  erde: ["Omen", "Astra", "Viper", "Breach", "Sage", "Miks"],
  lukxo: ["Chamber", "Cypher", "Viper", "Veto", "Yoru", "Killjoy"],
  // LOUD
  tkzin: ["Hush", "Neon", "Waylay", "Jett", "Raze", "Yoru"],
  DaviH: ["Sova", "Fade", "Tejo", "Omen", "Sage"],
  artzin: ["Viper", "Cypher", "Astra", "Chamber", "Fade", "Sage"],
  basic: ["Omen", "Harbor", "Viper", "Miks", "Breach", "KAY/O"],
  cortezia: ["Chamber", "Viper", "Cypher", "Veto", "Killjoy", "Omen"],
  // MIBR
  dgzin: ["Jett", "Neon", "Raze", "Chamber", "Yoru"],
  turkish: ["Chamber", "Vyse", "Veto", "Viper", "Cypher"],
  Kring: ["Fade", "Sova", "Raze", "Sage", "Tejo"],
  phc: ["Omen", "Harbor", "Brimstone", "Clove", "Viper", "Miks"],
  Mazino: ["Omen", "KAY/O", "Breach", "Harbor", "Sage", "Viper"],
  // KRÜ Esports
  raised: ["Neon", "Raze", "Waylay", "Jett", "Yoru"],
  Darker: ["Omen", "Viper", "Vyse", "Cypher", "Veto"],
  David: ["Omen", "Astra", "Brimstone", "Cypher", "Miks"],
  Shyy: ["Killjoy", "Cypher", "Viper", "Vyse", "Veto", "Skye"],
  benG: ["Cypher", "Omen", "Astra", "Viper", "KAY/O", "Fade"],
  // Fnatic
  kaajak: ["Waylay", "Neon", "Jett", "Yoru", "Raze"],
  marteen: ["Chamber", "Jett", "Phoenix", "Yoru", "Raze", "Iso"],
  Cloud: ["Sova", "Fade", "Skye", "Breach", "Tejo"],
  valyn: ["Omen", "Harbor", "Brimstone", "Astra", "Viper", "Miks"],
  Minny: ["Viper", "Cypher", "Astra", "Killjoy", "Veto", "Sage"],
  // FUT Esports
  aspas: ["Jett", "Raze", "Neon", "Waylay", "Hush", "Reyna"],
  Wo0t: ["Raze", "Neon", "Waylay", "Chamber", "Yoru", "KAY/O"],
  batujnax: ["Sova", "Fade", "Skye", "Harbor", "KAY/O", "Tejo"],
  hezacoil: ["Omen", "Astra", "Cypher", "Harbor", "Brimstone", "Miks"],
  yetujey: ["Cypher", "Viper", "Killjoy", "Chamber", "Veto", "Astra"],
  // Gentle Mates
  kozzy: ["Raze", "Jett", "Phoenix", "Waylay", "Neon"],
  Alfajer: ["Killjoy", "Cypher", "Raze", "Chamber", "Viper", "Veto"],
  Boaster: ["Omen", "Astra", "Brimstone", "Miks", "Breach", "Viper"],
  Ruxic: ["Omen", "Viper", "Astra", "KAY/O", "Breach", "Miks"],
  MAGNUM: ["Killjoy", "Cypher", "Viper", "Sova", "Skye", "Tejo"],
  // Karmine Corp
  LewN: ["Neon", "Waylay", "Jett", "Raze", "Yoru"],
  N4RRATE: ["Fade", "Yoru", "Gekko", "Chamber", "Phoenix", "Sova"],
  avez: ["Fade", "Sova", "Viper", "Omen", "Raze", "Miks"],
  dos9: ["Omen", "Brimstone", "Astra", "Viper", "Killjoy"],
  SUYGETSU: ["Viper", "Cypher", "Killjoy", "Omen", "Veto", "Astra"],
  Chaza: ["Chamber", "Viper", "Cypher", "Yoru", "Omen"],
  sheydos: ["Fade", "Sova", "Cypher", "Killjoy", "Sage"],
  // Team Vitality
  jawgemo: ["Neon", "Raze", "Yoru", "Jett", "Omen"],
  Jamppi: ["Fade", "Yoru", "KAY/O", "Breach", "Phoenix", "Tejo"],
  Sayonara: ["Sova", "Fade", "Chamber", "Viper", "Yoru"],
  PROFEK: ["Omen", "Astra", "Harbor", "Brimstone", "Miks", "Viper"],
  Chronicle: ["Viper", "Cypher", "Chamber", "Harbor", "Breach", "Veto"],
  // Team Heretics
  Jamelinho213: ["Neon", "Waylay", "Raze", "Jett", "Yoru"],
  hiro: ["Cypher", "Viper", "Killjoy", "Raze", "Veto", "Fade"],
  RieNs: ["Sova", "Breach", "Fade", "Skye", "Tejo"],
  chloric: ["Omen", "Sova", "KAY/O", "Fade", "Viper", "Miks"],
  benjyfishy: ["Cypher", "Killjoy", "Viper", "Vyse", "Veto"],
  // Team Liquid
  kamo: ["Raze", "Waylay", "Phoenix", "Jett", "Yoru"],
  GSR: ["Yoru", "KAY/O", "Breach", "Jett", "Sage"],
  Kachoww: ["Yoru", "Neon", "Jett", "Omen", "Raze"],
  Kicks: ["Omen", "Harbor", "Brimstone", "Astra", "Viper", "Miks"],
  nAts: ["Cypher", "Viper", "Killjoy", "Vyse", "Veto"],
  // BBL Esports
  ComeBack: ["Neon", "Jett", "Raze", "Chamber", "Yoru"],
  Lar0k: ["Waylay", "Phoenix", "Raze", "Breach", "KAY/O"],
  Loita: ["Omen", "Harbor", "Astra", "Viper", "Brimstone", "Miks"],
  oroni: ["Cypher", "Chamber", "Vyse", "Viper", "Veto"],
  "Rosé": ["Sova", "Fade", "Breach", "Skye", "Omen", "Tejo"],
  // T1
  BuZz: ["Hush", "Neon", "Waylay", "Jett", "Raze", "Chamber"],
  iZu: ["Fade", "Sova", "Yoru", "Viper", "Omen", "Cypher"],
  TenZ: ["Omen", "Chamber", "Phoenix", "Jett", "KAY/O", "Miks"],
  crashies: ["Sova", "Fade", "Skye", "Tejo", "KAY/O"],
  stax: ["Omen", "Harbor", "Brimstone", "Viper", "Breach", "Cypher"],
  // Paper Rex
  something: ["Yoru", "Jett", "Chamber", "Neon", "Reyna", "Gekko"],
  primmie: ["Hush", "Jett", "Yoru", "Waylay", "Deadlock", "Phoenix"],
  f0rsakeN: ["Omen", "Astra", "Miks", "Yoru", "Harbor", "Skye"],
  invy: ["Fade", "Sova", "Breach", "KAY/O", "Skye", "Tejo"],
  PatMen: ["Omen", "Viper", "Fade", "Chamber", "Astra", "Killjoy"],
  // Gen.G
  t3xture: ["Jett", "Chamber", "Yoru", "Raze", "Neon"],
  Dambi: ["Neon", "Waylay", "Raze", "Jett", "Phoenix"],
  Ray: ["Omen", "Harbor", "Waylay", "Astra", "Brimstone", "Miks"],
  Karon: ["Sova", "Fade", "Omen", "Viper", "Astra", "Miks"],
  MaKo: ["Omen", "Astra", "Viper", "Killjoy", "Vyse", "Sage"],
  Xiesta: ["Neon", "Jett", "Phoenix", "Waylay", "Yoru"],
  // Rex Regum Qeon
  Jemkin: ["Jett", "Yoru", "Raze", "Waylay", "Chamber"],
  Monyet: ["Omen", "Neon", "Jett", "Raze", "Astra", "Viper"],
  autumn: ["Yoru", "Chamber", "Veto", "Cypher", "Jett", "Viper"],
  xffero: ["Viper", "Cypher", "Killjoy", "Astra", "Breach", "Veto"],
  xavi8k: ["Sova", "Omen", "Astra", "Breach", "Sage", "Cypher"],
  // ZETA DIVISION
  Absol: ["Neon", "Waylay", "Jett", "Yoru", "Raze"],
  SyouTa: ["Omen", "Brimstone", "Astra", "Viper", "Miks"],
  eKo: ["Fade", "Skye", "Sova", "Neon", "Tejo"],
  yatsuka: ["Chamber", "Viper", "Veto", "Killjoy", "Vyse", "Sova"],
  KEN: ["Sage", "Iso", "Neon", "Jett", "Raze", "Viper"],
  // FULL SENSE
  ara: ["Jett", "Raze", "Neon", "Chamber", "Waylay", "Yoru"],
  Killua: ["Jett", "Sova", "Fade", "Skye", "Killjoy", "Breach"],
  JitBoyS: ["Cypher", "Killjoy", "Viper", "Omen", "Astra", "Veto"],
  Leviathan: ["Omen", "Astra", "Viper", "Brimstone", "Vyse", "Miks"],
  Kr1stal: ["Fade", "Sova", "Tejo", "Killjoy", "Chamber"],
  seph1roth: ["Omen", "Viper", "Jett", "Cypher", "Astra"],
  // Crazy Raccoon
  Meiy: ["Jett", "Raze", "Neon", "Yoru", "Reyna"],
  Akame: ["Sova", "KAY/O", "Fade", "Raze", "Jett", "Harbor"],
  Aace: ["Cypher", "Viper", "Yoru", "Omen", "Raze", "Veto"],
  SugarZ3ro: ["Omen", "Astra", "Viper", "Brimstone", "Harbor", "Miks"],
  CLZ: ["Viper", "KAY/O", "Breach", "Astra", "Jett", "Raze"],
  // Xi Lai Gaming
  ZmjjKK: ["Neon", "Chamber", "Waylay", "Jett", "Raze", "Yoru"],
  Zeus: ["Neon", "Jett", "Raze", "Yoru", "Waylay"],
  d4v41: ["Chamber", "Viper", "Vyse", "Sage", "Skye", "Veto"],
  happywei: ["Cypher", "Viper", "Killjoy", "Harbor", "Omen", "Sage"],
  WsLeo: ["Fade", "Sova", "Skye", "Killjoy", "Astra", "Tejo"],
  // EDward Gaming
  stew: ["Neon", "Waylay", "Raze", "Jett", "Yoru", "KAY/O"],
  Jieni7: ["Phoenix", "Chamber", "KAY/O", "Omen", "Neon", "Breach"],
  Rossy: ["Sova", "Fade", "Viper", "Astra", "Breach", "KAY/O"],
  iamgrq: ["Brimstone", "Omen", "Miks", "Astra", "Viper"],
  yosemite: ["Cypher", "Viper", "Killjoy", "Astra", "Vyse", "Veto"],
  zjc: ["Sova", "Fade", "Skye", "Killjoy", "Cypher"],
  // Bilibili Gaming
  whzy: ["Neon", "Chamber", "Jett", "Raze", "Yoru"],
  alvinboy: ["Cypher", "Vyse", "Killjoy", "Omen", "Viper", "Veto"],
  nephh: ["Omen", "Harbor", "Skye", "KAY/O", "Breach", "Viper"],
  Smoggy: ["Omen", "Phoenix", "Waylay", "Neon", "Brimstone", "Miks"],
  Knight: ["Fade", "Sova", "Breach", "KAY/O", "Brimstone", "Tejo"],
  // Weibo Gaming
  babybay: ["Chamber", "Vyse", "Waylay", "Jett", "Neon", "Raze"],
  Yoyo: ["Raze", "Jett", "Fade", "Chamber", "Killjoy"],
  heybay: ["Breach", "KAY/O", "Viper", "Killjoy", "Sova"],
  Lysoar: ["Omen", "Astra", "Cypher", "Killjoy", "Viper", "Vyse"],
  Erv: ["Omen", "Cypher", "Breach", "KAY/O", "Veto"],
  Satoshi: ["Omen", "Raze", "Neon", "Waylay", "Chamber", "Cypher"],
  Razziss: ["Jett", "Yoru", "Raze", "Waylay", "Neon"],
  // TYLOO
  splash: ["Neon", "Raze", "Phoenix", "Jett", "Waylay"],
  slowly: ["Chamber", "Jett", "Waylay", "Yoru", "Sova", "Omen"],
  SiuFatBB: ["Fade", "Skye", "Sova", "Tejo", "Breach"],
  sunfloweR: ["Omen", "Brimstone", "Viper", "Cypher", "Chamber", "Miks"],
  Sharks: ["Cypher", "Chamber", "Yoru", "Jett", "Omen", "Veto"],
  xihe: ["Omen", "KAY/O", "Breach", "Yoru", "Phoenix", "Miks"],
  hfmi0dzjc9z7: ["Cypher", "Killjoy", "Veto", "Vyse", "Chamber"],
  // Trace Esports
  Kai: ["Chamber", "Neon", "Jett", "Yoru", "Killjoy"],
  nobody: ["Sova", "Fade", "Tejo", "Skye", "Cypher"],
  Nicc: ["Omen", "Fade", "Skye", "Sova", "Breach", "Miks"],
  CHICHOO: ["Cypher", "Viper", "Sage", "Chamber", "Killjoy", "Veto"],
  FengF: ["Raze", "Cypher", "Killjoy", "Sova", "Breach"],
  Abo: ["Viper", "Killjoy", "Chamber", "Jett", "Deadlock"],
  // JD Gaming
  glacier: ["Jett", "Yoru", "Neon", "Waylay", "Raze"],
  zhe: ["Yoru", "Neon", "Chamber", "Viper", "Phoenix"],
  BerLIN: ["Fade", "Sova", "Skye", "Harbor", "Omen", "Astra"],
  jkuro: ["Omen", "Brimstone", "Astra", "Waylay", "Raze", "Miks"],
  Yuicaw: ["Cypher", "Viper", "Vyse", "Chamber", "Killjoy", "Veto"],
  crownfisher: ["Omen", "Harbor", "Waylay", "Jett", "Raze"],
  // All Gamers
  Jinggg: ["Raze", "Phoenix", "Sage", "Neon", "Reyna"],
  f4ngeer: ["Neon", "Waylay", "Chamber", "Jett", "Yoru"],
  Shr1mp: ["Fade", "Sova", "Skye", "Breach", "KAY/O"],
  K1ra: ["Omen", "Harbor", "Brimstone", "Viper", "Astra", "Miks"],
  Spring: ["Cypher", "Viper", "Astra", "Phoenix", "Raze", "Veto"]
};

export const ROLE_DEFAULT_AGENTS: Record<RoleName, string[]> = {
  Duelista: ["Jett", "Raze", "Neon", "Yoru", "Waylay", "Iso", "Phoenix", "Reyna"],
  Iniciador: ["Sova", "Fade", "Tejo", "Breach", "KAY/O", "Skye", "Gekko"],
  Controlador: ["Omen", "Viper", "Miks", "Brimstone", "Astra", "Clove", "Harbor"],
  Centinela: ["Cypher", "Killjoy", "Veto", "Chamber", "Vyse", "Deadlock", "Sage"],
  Flex: ["Yoru", "KAY/O", "Viper", "Fade", "Breach", "Gekko", "Raze", "Miks"]
};

export function parsePlayerRoles(roleStr?: string): {
  primary: RoleName;
  secondary: RoleName | null;
} {
  const parts = (roleStr || "").split("/").map((s) => s.trim().toLowerCase());
  const mapToken = (t: string): RoleName | null => {
    if (t.includes("duelista")) return "Duelista";
    if (t.includes("iniciador")) return "Iniciador";
    if (t.includes("controlador")) return "Controlador";
    if (t.includes("centinela")) return "Centinela";
    if (t.includes("flex")) return "Flex";
    return null;
  };
  const parsed = parts.map(mapToken).filter((r): r is RoleName => r !== null);
  const primary: RoleName = parsed[0] || "Flex";
  const secondary: RoleName | null = parsed.find((x) => x !== primary) || null;
  return { primary, secondary };
}

export function getPrimaryRoleFromStr(roleStr?: string): RoleName {
  return parsePlayerRoles(roleStr).primary;
}

export function getPlayerAgents(player: Pick<Player, "n" | "r" | "_agentPool">): string[] {
  const rawSig = Array.isArray(player._agentPool) ? player._agentPool : PLAYER_AGENTS[player.n] || [];
  const sig = rawSig.filter((a) => Boolean(AGENTS[a]));
  const primary = getPrimaryRoleFromStr(player.r);
  const base = ROLE_DEFAULT_AGENTS[primary] || ROLE_DEFAULT_AGENTS.Flex;
  const merged = [...sig];
  for (const a of base) {
    if (!merged.includes(a)) merged.push(a);
  }
  return merged;
}

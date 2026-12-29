import {
  PLAYER_AGENTS,
  getPrimaryRoleFromStr,
  type Player,
  type Region,
  type TeamMeta
} from "../../core/index.ts";
import { OPEN_CIRCUIT_CLUBS } from "../legend/constants.ts";
import { DIFFICULTY_CFG } from "./constants.ts";
import { DEFAULT_CLUB_FACILITIES } from "./economyRules.ts";
import {
  calcPlayerOvr,
  calcPlayerSalary,
  calcRosterOvr,
  clamp,
  enrichPlayer,
  type StageStandingRow
} from "./managerHelpers.ts";
import type {
  ChallengersSchedule,
  ChallengersSplitSchedule,
  DifficultyId,
  ManagerCareerState,
  ManagerClub,
  ManagerCoach,
  ManagerMatch,
  ManagerPlayer
} from "./types.ts";

/* ============================================================================
 * 1. CLUBES CHALLENGERS REGIONALES (REUTILIZA OPEN QUALIFIERS DEL MODO LEYENDA)
 * ========================================================================== */

export interface ChallengersRivalSeed {
  name: string;
  code: string;
  color: string;
  logo?: string;
  reg: Region;
  baseOvr: number;
  coachName: string;
  desc: string;
  fromLegendOpen: boolean;
}

const EXTRA_CHALLENGERS_SEEDS: Record<Region, ChallengersRivalSeed[]> = {
  AMERICAS: [
    {
      name: "OXG Challengers",
      code: "OXG",
      color: "#38BDF8",
      reg: "AMERICAS",
      baseOvr: 77,
      coachName: "bonkar",
      desc: "Proyecto norteamericano disciplinado con base joven buscando su cupo a Ascension.",
      fromLegendOpen: false
    }
  ],
  EMEA: [
    {
      name: "MOUZ Challengers",
      code: "MOUZ",
      color: "#EF4444",
      reg: "EMEA",
      baseOvr: 78,
      coachName: "Juv3nile",
      desc: "Organización europea de DACH con gran estructura de scrims y disciplina táctica.",
      fromLegendOpen: false
    }
  ],
  PACIFIC: [
    {
      name: "FENNEL",
      code: "FL",
      color: "#F8FAFC",
      reg: "PACIFIC",
      baseOvr: 78,
      coachName: "Euler",
      desc: "Referente de Challengers Japón con fuerte disciplina en ejecuciones y retakes.",
      fromLegendOpen: false
    }
  ],
  CHINA: [
    {
      name: "Attacking Soul",
      code: "ASE",
      color: "#F97316",
      reg: "CHINA",
      baseOvr: 78,
      coachName: "Kenshin",
      desc: "Escuadra china agresiva con experiencia en clasificatorios nacionales.",
      fromLegendOpen: false
    },
    {
      name: "Four Angry Men",
      code: "4AM",
      color: "#EAB308",
      reg: "CHINA",
      baseOvr: 77,
      coachName: "Biu",
      desc: "Club tradicional chino apostando por jóvenes aimers del circuito nacional.",
      fromLegendOpen: false
    },
    {
      name: "Monarch Effect",
      code: "ME",
      color: "#38BDF8",
      reg: "CHINA",
      baseOvr: 76,
      coachName: "Zhe",
      desc: "Proyecto revelación del circuito abierto CN enfocado en ritmo rápido.",
      fromLegendOpen: false
    },
    {
      name: "NTER Gaming",
      code: "NTR",
      color: "#EC4899",
      reg: "CHINA",
      baseOvr: 76,
      coachName: "Luo",
      desc: "Plantilla joven surgida de academias chinas buscando dar el salto a Ascension.",
      fromLegendOpen: false
    }
  ]
};

export function getChallengersRivalsForRegion(reg: Region): ChallengersRivalSeed[] {
  const fromLegend: ChallengersRivalSeed[] = OPEN_CIRCUIT_CLUBS.filter(
    (c) => c.territory === reg
  ).map((c) => ({
    name: c.name,
    code: c.code,
    color: c.color,
    logo: c.logo,
    reg: c.territory,
    baseOvr: clamp(c.baseOvr - 2, 74, 79),
    coachName: c.coachName,
    desc: c.desc,
    fromLegendOpen: true
  }));

  const extras = EXTRA_CHALLENGERS_SEEDS[reg] || [];
  return [...fromLegend, ...extras].slice(0, 7);
}

const REG_HANDLES: Record<Region, string[]> = {
  AMERICAS: [
    "Kaze", "Vexen", "Noxx", "Sora", "Zylos", "Taro", "Riven", "Mako",
    "Luko", "Kael", "Brax", "Fenix", "Dante", "Niko", "RazeX", "Valk",
    "Jettz", "CryoN", "Santi", "MateoV", "Caua", "GabiX", "Tico", "Luan",
    "Ares", "KuroN", "Zek", "Paco", "Biel", "Renzo", "Vini", "Jota",
    "Haze", "Slick", "Milo", "Dusk", "Onyx", "Velo", "Kova", "Nyx",
    "Trey", "Cade", "Jax", "Koi", "Lio", "Remo", "Zane", "Beto"
  ],
  EMEA: [
    "Kova", "Zeyn", "Miro", "Sven", "Aksel", "Nils", "Enzo", "Luka",
    "Arda", "Emir", "Kaan", "Kerem", "Sasha", "Dima", "Ilya", "Rayan",
    "Tariq", "Youssef", "Omer", "Toby", "Bram", "Mads", "Elias", "Viktor",
    "Theo", "Hugo", "Jules", "Matej", "Piotr", "Oskar", "Kuba", "Mert",
    "Alper", "Yigit", "Gleb", "Vova", "Nader", "Rami", "Ziad", "Kian",
    "Fynn", "Lukas", "Noa", "Sami", "Rico", "Timo", "Batu", "Eren"
  ],
  PACIFIC: [
    "Haru", "Ren", "Sora", "Kaito", "Yuki", "Riku", "Minho", "Jihoon",
    "Seojun", "Hyun", "Tae", "Jin", "Kenshin", "Ryo", "Shun", "Daiki",
    "Arief", "Bima", "Rafi", "Zaki", "Natt", "Beam", "Koi", "Phat",
    "Tuan", "Linh", "Aryan", "Rohan", "Dev", "Lachlan", "TobyOZ", "Jae",
    "Woon", "Sion", "Haneul", "Yuma", "Toma", "Kuro", "Fuma", "Nori",
    "Akira", "Zed", "Mika", "Kieran", "Gavin", "Surya", "Fajar", "Huy"
  ],
  CHINA: [
    "Wei", "Lin", "Chen", "Hao", "Yu", "Zhe", "Ming", "Kai",
    "Feng", "Bo", "Jian", "Rui", "Xiao", "Long", "Tian", "Qi",
    "Jun", "Yao", "Shen", "Zhi", "Ning", "Tao", "Cheng", "Peng",
    "Kun", "Shuai", "Fei", "Lei", "Bin", "Yang", "Hui", "Chao",
    "Sen", "Ran", "Yue", "Mo", "Hang", "Zhen", "Kuan", "Luo",
    "Bai", "Dong", "Fan", "Gao", "Han", "Jing", "Ke", "Lang"
  ]
};

const ROLE_TEMPLATES: Array<{ r: Player["r"]; agents: string[] }> = [
  { r: "Duelista", agents: ["Jett", "Raze", "Neon", "Iso"] },
  { r: "Iniciador", agents: ["Sova", "Fade", "Skye", "Gekko"] },
  { r: "Controlador", agents: ["Omen", "Brimstone", "Viper", "Clove"] },
  { r: "Centinela", agents: ["Cypher", "Killjoy", "Vyse", "Chamber"] },
  { r: "Flex", agents: ["KAY/O", "Breach", "Omen", "Viper"] }
];

function seededHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function makeSeededRng(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildRoleStats(
  role: Player["r"],
  targetOvr: number,
  rng: () => number,
  isIgl = false
): Pick<Player, "aim" | "fd" | "clutch" | "entry" | "util" | "igl" | "conf" | "cons"> {
  const jitter = () => Math.round((rng() - 0.5) * 6);
  const base = clamp(targetOvr, 66, 84);
  const primary = getPrimaryRoleFromStr(role);

  const aim = clamp(base + (primary === "Duelista" ? 3 : 0) + jitter(), 64, 88);
  const fd = clamp(base + (primary === "Duelista" ? 3 : -1) + jitter(), 62, 87);
  const clutch = clamp(base + (primary === "Centinela" || primary === "Controlador" ? 2 : 0) + jitter(), 62, 87);
  const entry = clamp(base + (primary === "Duelista" ? 4 : primary === "Centinela" ? -5 : -1) + jitter(), 58, 88);
  const util = clamp(base + (primary === "Iniciador" || primary === "Controlador" ? 3 : -2) + jitter(), 62, 88);
  const igl = clamp((isIgl ? base + 5 : base - 6) + jitter(), 55, 86);
  const conf = clamp(base + jitter(), 64, 86);
  const cons = clamp(base + jitter(), 64, 86);

  return { aim, fd, clutch, entry, util, igl, conf, cons };
}

export function buildChallengersRivalClubs(
  reg: Region,
  usedNames: Set<string>
): Record<string, ManagerClub> {
  const seeds = getChallengersRivalsForRegion(reg);
  const handles = REG_HANDLES[reg] || REG_HANDLES.AMERICAS;
  const clubs: Record<string, ManagerClub> = {};
  let handleIdx = 0;

  seeds.forEach((seed, clubIdx) => {
    const rng = makeSeededRng(seededHash(`${seed.name}:${reg}:${clubIdx}`));
    const players: ManagerPlayer[] = [];

    for (let i = 0; i < 5; i++) {
      const tpl = ROLE_TEMPLATES[i];
      let name = `${handles[(handleIdx++) % handles.length]}`;
      let suffix = 1;
      while (usedNames.has(name.toLowerCase())) {
        name = `${handles[(handleIdx++) % handles.length]}${suffix}`;
        suffix++;
      }
      usedNames.add(name.toLowerCase());

      const isIgl = i === 2 || i === 1;
      const pOvr = clamp(seed.baseOvr + Math.round((rng() - 0.5) * 4), 71, 81);
      const pot = clamp(pOvr + Math.round(3 + rng() * 7), pOvr + 2, 89);
      const stats = buildRoleStats(tpl.r, pOvr, rng, isIgl && i === 2);

      const rawP: Player = {
        n: name,
        r: tpl.r,
        ...stats,
        pot,
        sub: 0
      };
      PLAYER_AGENTS[name] = tpl.agents.slice(0, 3);
      const mp = enrichPlayer(rawP, false);
      mp.age = 18 + Math.floor(rng() * 6);
      mp.salary = Math.max(1800, Math.round((calcPlayerSalary(mp) * 0.72) / 100) * 100);
      mp.contractYears = 1 + Math.floor(rng() * 2);
      players.push(mp);
    }

    const cBase = clamp(seed.baseOvr - 1, 74, 80);
    const coach: ManagerCoach = {
      n: seed.coachName,
      macro: clamp(cBase + Math.round((rng() - 0.5) * 4), 72, 83),
      micro: clamp(cBase + Math.round((rng() - 0.5) * 4), 72, 83),
      adapt: clamp(cBase + Math.round((rng() - 0.5) * 4), 72, 83),
      dev: clamp(cBase + 2 + Math.round((rng() - 0.5) * 4), 74, 85),
      disc: clamp(cBase + Math.round((rng() - 0.5) * 4), 72, 83),
      pot: clamp(cBase + 6, 80, 90),
      exp: 2 + Math.floor(rng() * 4),
      tier: "prospect"
    };

    clubs[seed.name] = {
      name: seed.name,
      reg: seed.reg,
      color: seed.color,
      code: seed.code,
      players,
      coach,
      budget: 145000 + Math.round(rng() * 55000),
      sponsorWeekly: 10500,
      activeSponsors: [],
      facilities: { ...DEFAULT_CLUB_FACILITIES },
      isChallengersClub: true,
      logoFile: seed.logo
    };
  });

  return clubs;
}

/* ============================================================================
 * 2. DRAFT INICIAL: DESCARTES DE ACADEMIAS VCT RIVALES Y AGENTES LIBRES
 * ========================================================================== */

export interface InitialDraftCandidate {
  id: string;
  player: ManagerPlayer;
  signingFee: number;
  category: "academy_discard" | "bench_unplayed" | "free_agent";
  originClub: string;
  originReason: string;
  potMin: number;
  potMax: number;
}

export function getCustomClubStartingBudget(difficulty: DifficultyId): number {
  const diffCfg = DIFFICULTY_CFG[difficulty] || DIFFICULTY_CFG.normal;
  return Math.round((145000 * diffCfg.budgetMult) / 5000) * 5000;
}

export function getInitialChallengersCoaches(reg: Region): ManagerCoach[] {
  const pools: Record<Region, Array<{ n: string; macro: number; micro: number; adapt: number; dev: number; disc: number; fee: number }>> = {
    AMERICAS: [
      { n: "MiloTactics", macro: 76, micro: 74, adapt: 75, dev: 82, disc: 76, fee: 14000 },
      { n: "VexCoach", macro: 79, micro: 75, adapt: 78, dev: 76, disc: 79, fee: 18000 },
      { n: "KazeAim", macro: 73, micro: 81, adapt: 76, dev: 79, disc: 74, fee: 15000 }
    ],
    EMEA: [
      { n: "LukasDev", macro: 77, micro: 74, adapt: 76, dev: 82, disc: 78, fee: 14000 },
      { n: "BramMacro", macro: 80, micro: 75, adapt: 78, dev: 75, disc: 80, fee: 18000 },
      { n: "EmirMicro", macro: 74, micro: 80, adapt: 77, dev: 78, disc: 74, fee: 15000 }
    ],
    PACIFIC: [
      { n: "SoraCoach", macro: 76, micro: 75, adapt: 76, dev: 83, disc: 77, fee: 14000 },
      { n: "MinhoStrats", macro: 80, micro: 76, adapt: 77, dev: 76, disc: 81, fee: 18000 },
      { n: "RikuTempo", macro: 74, micro: 81, adapt: 78, dev: 78, disc: 75, fee: 15000 }
    ],
    CHINA: [
      { n: "CoachMing", macro: 76, micro: 75, adapt: 76, dev: 82, disc: 77, fee: 14000 },
      { n: "ZheMacro", macro: 80, micro: 75, adapt: 78, dev: 76, disc: 80, fee: 18000 },
      { n: "HaoEntry", macro: 74, micro: 81, adapt: 77, dev: 79, disc: 74, fee: 15000 }
    ]
  };

  return (pools[reg] || pools.AMERICAS).map((c) => ({
    n: c.n,
    macro: c.macro,
    micro: c.micro,
    adapt: c.adapt,
    dev: c.dev,
    disc: c.disc,
    pot: clamp(Math.round((c.macro + c.micro + c.adapt + c.dev + c.disc) / 5) + 8, 84, 92),
    exp: 2,
    tier: "prospect",
    fee: c.fee
  }));
}

export function generateInitialCastoffDraftPool(
  reg: Region,
  dbTeams: Record<string, Player[]>,
  dbTeamMeta: Record<string, TeamMeta>,
  difficulty: DifficultyId,
  seedSalt = 1
): InitialDraftCandidate[] {
  const rng = makeSeededRng(seededHash(`draft:${reg}:${seedSalt}:${difficulty}`));
  const regionalVctClubs = Object.keys(dbTeams).filter((t) => dbTeamMeta[t]?.reg === reg);
  const allVctClubs = regionalVctClubs.length >= 4 ? regionalVctClubs : Object.keys(dbTeams);
  const usedNames = new Set<string>();
  Object.values(dbTeams).forEach((roster) => roster.forEach((p) => usedNames.add(p.n.toLowerCase())));

  const handles = REG_HANDLES[reg] || REG_HANDLES.AMERICAS;
  const diffMult = (DIFFICULTY_CFG[difficulty] || DIFFICULTY_CFG.normal).costMult;
  const rolesCycle: Player["r"][] = [
    "Duelista", "Duelista", "Duelista", "Duelista", "Duelista",
    "Iniciador", "Iniciador", "Iniciador", "Iniciador", "Iniciador",
    "Controlador", "Controlador", "Controlador", "Controlador", "Controlador",
    "Centinela", "Centinela", "Centinela", "Centinela", "Centinela",
    "Flex", "Flex"
  ];

  const academyReasons = [
    "Sin espacio en el primer equipo",
    "Bloqueado por veteranos en Tier-1",
    "Descarte de cantera · Busca titularidad",
    "Sin debut oficial en VCT"
  ];
  const benchReasons = [
    "Suplente sin mapas en el último split",
    "Contrato por vencer · Quiere minutos",
    "Sexto hombre relegado al banco"
  ];
  const freeReasons = [
    `Agente libre · Circuito Challengers ${reg}`,
    `Destacado en Open Qualifiers ${reg}`,
    "Veterano T2 buscando proyecto serio"
  ];

  const candidates: InitialDraftCandidate[] = [];

  rolesCycle.forEach((role, idx) => {
    const tpl = ROLE_TEMPLATES.find((t) => t.r === role) || ROLE_TEMPLATES[0];
    let name = handles[(idx * 3 + Math.floor(rng() * 7)) % handles.length];
    let suffix = 1;
    while (usedNames.has(name.toLowerCase())) {
      name = `${handles[(idx + suffix * 5) % handles.length]}${suffix > 2 ? suffix : ""}`;
      if (usedNames.has(name.toLowerCase())) {
        name = `${name}Jr`;
      }
      suffix++;
    }
    usedNames.add(name.toLowerCase());

    const roll = idx % 11;
    const category: InitialDraftCandidate["category"] =
      roll < 5 ? "academy_discard" : roll < 8 ? "bench_unplayed" : "free_agent";

    const vctClub = allVctClubs[idx % allVctClubs.length] || "VCT Club";
    const originClub =
      category === "academy_discard"
        ? `Academia ${vctClub}`
        : category === "bench_unplayed"
          ? vctClub
          : `Libre (${reg})`;
    const originReason =
      category === "academy_discard"
        ? academyReasons[idx % academyReasons.length]
        : category === "bench_unplayed"
          ? benchReasons[idx % benchReasons.length]
          : freeReasons[idx % freeReasons.length];

    const age =
      category === "academy_discard"
        ? 17 + Math.floor(rng() * 3) // 17-19
        : category === "bench_unplayed"
          ? 19 + Math.floor(rng() * 3) // 19-21
          : 20 + Math.floor(rng() * 5); // 20-24

    const targetOvr =
      category === "academy_discard"
        ? 69 + Math.floor(rng() * 6) // 69-74
        : category === "bench_unplayed"
          ? 72 + Math.floor(rng() * 6) // 72-77
          : 71 + Math.floor(rng() * 6); // 71-76

    const truePot =
      category === "academy_discard"
        ? clamp(targetOvr + 9 + Math.floor(rng() * 9), 80, 91)
        : category === "bench_unplayed"
          ? clamp(targetOvr + 6 + Math.floor(rng() * 7), 79, 88)
          : clamp(targetOvr + 3 + Math.floor(rng() * 6), 76, 85);

    const spreadLow = Math.floor(rng() * 4) + 2;
    const spreadHigh = Math.floor(rng() * 4) + 2;
    const potMin = clamp(truePot - spreadLow, Math.max(targetOvr + 1, 74), 88);
    const potMax = clamp(truePot + spreadHigh, potMin + 3, 93);

    const isIgl = (role === "Controlador" || role === "Iniciador") && idx % 2 === 0;
    const stats = buildRoleStats(role, targetOvr, rng, isIgl);

    const rawPlayer: Player = {
      n: name,
      r: role,
      ...stats,
      pot: truePot,
      sub: 0
    };

    PLAYER_AGENTS[name] = tpl.agents.slice(0, 3);
    const mp = enrichPlayer(rawPlayer, false);
    mp.age = age;
    mp.isAcademy = category === "academy_discard";
    mp.potRevealed = category === "free_agent";
    mp.potEstMin = potMin;
    mp.potEstMax = potMax;
    mp.potScoutTag =
      potMax >= 88
        ? "PROYECCIÓN ÉLITE?"
        : potMax >= 84
          ? "TALENTO BRUTO?"
          : "PERFIL SÓLIDO";
    mp.potRevealMapsTarget = 6;
    mp.originClub = originClub;
    mp.originReason = originReason;
    mp.contractYears = 2;
    mp.promisedRole = "starter";
    mp.salary = clamp(
      Math.round((1500 + Math.max(0, calcPlayerOvr(mp) - 68) * 180) / 100) * 100,
      1500,
      3200
    );

    const baseFee =
      category === "free_agent"
        ? 8000 + Math.max(0, calcPlayerOvr(mp) - 70) * 1800
        : category === "academy_discard"
          ? 11000 + Math.max(0, potMax - 80) * 1400
          : 13000 + Math.max(0, calcPlayerOvr(mp) - 71) * 2000;
    const signingFee = clamp(Math.round((baseFee * diffMult) / 1000) * 1000, 7000, 26000);

    candidates.push({
      id: `draft-${reg}-${idx}-${name}`,
      player: mp,
      signingFee,
      category,
      originClub,
      originReason,
      potMin,
      potMax
    });
  });

  return candidates;
}

/* ============================================================================
 * 3. CALENDARIO CHALLENGERS (8 EQUIPOS · SPLIT 1 + SPLIT 2 + VCT ASCENSION)
 * ========================================================================== */

function generateRoundRobin8(teams8: string[]): Array<Array<[string, string]>> {
  const list = teams8.slice(0, 8);
  const fixed = list[0];
  const rot = list.slice(1);
  const weeks: Array<Array<[string, string]>> = [];
  for (let w = 0; w < 7; w++) {
    weeks.push([
      [fixed, rot[0]],
      [rot[1], rot[6]],
      [rot[2], rot[5]],
      [rot[3], rot[4]]
    ]);
    const last = rot.pop();
    if (last !== undefined) rot.unshift(last);
  }
  return weeks;
}

function buildChallengersSplit(
  reg: Region,
  teams8: string[],
  season: number,
  splitNum: 1 | 2,
  startWeek: number
): ChallengersSplitSchedule {
  const leagueName = `Challengers ${reg} · Split ${splitNum}`;
  const shuffled = teams8.slice().sort((a, b) => seededHash(`${a}:${season}:${splitNum}`) - seededHash(`${b}:${season}:${splitNum}`));
  const rrWeeks = generateRoundRobin8(shuffled);
  const matches: ManagerMatch[] = [];

  rrWeeks.forEach((pairs, idx) => {
    pairs.forEach(([a, b], mIdx) => {
      matches.push({
        id: `S${season}-CHAL${splitNum}-W${startWeek + idx}-M${mIdx + 1}`,
        week: startWeek + idx,
        stage: splitNum === 1 ? "challengers1_league" : "challengers2_league",
        label: `${leagueName} · J${idx + 1}/7`,
        teamA: a,
        teamB: b,
        fmt: 3,
        played: false,
        scoreA: 0,
        scoreB: 0,
        winner: null,
        mapsLine: ""
      });
    });
  });

  const poWeek = startWeek + 7; // Split 1: W9 & W10, Split 2: W22 & W23
  const playoffs: ManagerMatch[] = [
    {
      id: `S${season}-CHAL${splitNum}-SF1`,
      week: poWeek,
      stage: splitNum === 1 ? "challengers1_po" : "challengers2_po",
      roundKey: "SF",
      label: `${leagueName} Playoffs · Semifinal 1 (1° vs 4°)`,
      teamA: null,
      teamB: null,
      fmt: 3,
      played: false,
      scoreA: 0,
      scoreB: 0,
      winner: null,
      mapsLine: "",
      nextId: `S${season}-CHAL${splitNum}-GF`,
      nextSlot: 0
    },
    {
      id: `S${season}-CHAL${splitNum}-SF2`,
      week: poWeek,
      stage: splitNum === 1 ? "challengers1_po" : "challengers2_po",
      roundKey: "SF",
      label: `${leagueName} Playoffs · Semifinal 2 (2° vs 3°)`,
      teamA: null,
      teamB: null,
      fmt: 3,
      played: false,
      scoreA: 0,
      scoreB: 0,
      winner: null,
      mapsLine: "",
      nextId: `S${season}-CHAL${splitNum}-GF`,
      nextSlot: 1
    },
    {
      id: `S${season}-CHAL${splitNum}-GF`,
      week: poWeek + 1,
      stage: splitNum === 1 ? "challengers1_po" : "challengers2_po",
      roundKey: "GF",
      label: `${leagueName} · Gran Final (Bo5)`,
      teamA: null,
      teamB: null,
      fmt: 5,
      played: false,
      scoreA: 0,
      scoreB: 0,
      winner: null,
      mapsLine: "",
      nextId: null,
      nextSlot: null
    }
  ];

  return {
    leagueName,
    leagueTeams: teams8.slice(0, 8),
    matches,
    playoffs,
    poSeeded: false,
    splitChamp: null
  };
}

export function buildChallengersSchedule(
  reg: Region,
  userTeam: string,
  challengersRivals: string[],
  season: number
): ChallengersSchedule {
  const teams8 = [userTeam, ...challengersRivals.filter((t) => t !== userTeam)].slice(0, 8);
  const ascensionPoints: Record<string, number> = {};
  teams8.forEach((t) => {
    ascensionPoints[t] = 0;
  });

  const split1 = buildChallengersSplit(reg, teams8, season, 1, 2); // W2-W8 league, W9-W10 PO
  const split2 = buildChallengersSplit(reg, teams8, season, 2, 15); // W15-W21 league, W22-W23 PO

  const ascension: ManagerMatch[] = [
    {
      id: `S${season}-ASC-SF1`,
      week: 28,
      stage: "ascension",
      roundKey: "SF",
      label: `VCT Ascension ${reg} · Semifinal 1`,
      teamA: null,
      teamB: null,
      fmt: 3,
      played: false,
      scoreA: 0,
      scoreB: 0,
      winner: null,
      mapsLine: "",
      nextId: `S${season}-ASC-GF`,
      nextSlot: 0
    },
    {
      id: `S${season}-ASC-SF2`,
      week: 28,
      stage: "ascension",
      roundKey: "SF",
      label: `VCT Ascension ${reg} · Semifinal 2`,
      teamA: null,
      teamB: null,
      fmt: 3,
      played: false,
      scoreA: 0,
      scoreB: 0,
      winner: null,
      mapsLine: "",
      nextId: `S${season}-ASC-GF`,
      nextSlot: 1
    },
    {
      id: `S${season}-ASC-GF`,
      week: 30,
      stage: "ascension",
      roundKey: "GF",
      label: `VCT Ascension ${reg} · Gran Final por el Ascenso (Bo5)`,
      teamA: null,
      teamB: null,
      fmt: 5,
      played: false,
      scoreA: 0,
      scoreB: 0,
      winner: null,
      mapsLine: "",
      nextId: null,
      nextSlot: null
    }
  ];

  return {
    region: reg,
    split1,
    split2,
    ascensionPoints,
    ascension,
    ascensionSeeded: false,
    ascensionChamp: null
  };
}

export function computeChallengersStandings(
  split: ChallengersSplitSchedule,
  clubs: Record<string, ManagerClub>
): StageStandingRow[] {
  const tbl: Record<string, StageStandingRow> = {};
  split.leagueTeams.forEach((t) => {
    tbl[t] = { team: t, pj: 0, g: 0, p: 0, mw: 0, ml: 0, pts: 0, winPct: 0, mapDiff: 0 };
  });
  split.matches
    .filter((m) => m.played && m.teamA && m.teamB)
    .forEach((m) => {
      const a = tbl[m.teamA!];
      const b = tbl[m.teamB!];
      if (!a || !b) return;
      a.pj++;
      b.pj++;
      a.mw += m.scoreA;
      a.ml += m.scoreB;
      b.mw += m.scoreB;
      b.ml += m.scoreA;
      if (m.winner === m.teamA) {
        a.g++;
        a.pts += 3;
        b.p++;
      } else {
        b.g++;
        b.pts += 3;
        a.p++;
      }
    });

  const rows = Object.values(tbl);
  rows.forEach((r) => {
    r.winPct = r.pj > 0 ? r.g / r.pj : 0;
    r.mapDiff = r.mw - r.ml;
  });

  return rows.sort((x, y) => {
    if (y.pts !== x.pts) return y.pts - x.pts;
    if (y.mapDiff !== x.mapDiff) return y.mapDiff - x.mapDiff;
    const ovrY = clubs[y.team] ? calcRosterOvr(clubs[y.team].players, clubs[y.team].coach) : 75;
    const ovrX = clubs[x.team] ? calcRosterOvr(clubs[x.team].players, clubs[x.team].coach) : 75;
    return ovrY - ovrX;
  });
}

/* ============================================================================
 * 4. MERCADO REALISTA: OPORTUNIDADES DE ACADEMIA / SIN MINUTOS Y FILTRO T2
 * ========================================================================== */

export interface MarketOpportunityInfo {
  isOpportunity: boolean;
  opportunityTag: string | null;
  discountMult: number; // e.g., 0.65 = 35% discount
  blockedByChallengersPrestige: boolean;
  blockReason: string | null;
  interestLabel: "ALTO" | "MEDIO" | "BAJO" | "RECHAZA";
}

export function evaluateMarketOpportunity(
  M: ManagerCareerState,
  sellerClubName: string | null,
  player: ManagerPlayer,
  userRep: number
): MarketOpportunityInfo {
  const isChallengers = M.customClub?.isCustomClub && M.customClub.division === "challengers";
  const sellerClub = sellerClubName ? M.clubs[sellerClubName] : null;
  const sellerIsVct = Boolean(sellerClub && !sellerClub.isChallengersClub);
  const ovr = calcPlayerOvr(player);

  const isSub = Boolean(player.sub);
  const isAcademy = Boolean(player.isAcademy);
  const lowMaps = M.week >= 5 && (player.seasonMaps || 0) <= 2;
  const expiringYoung = (player.contractYears || 2) <= 1 && (player.age || 22) <= 22;
  const unhappy = (player.unhappyWeeks || 0) > 0 || Boolean(player.transferRequested);

  const isOpportunity = Boolean(
    sellerClubName && (isSub || isAcademy || lowMaps || expiringYoung || unhappy)
  );

  let opportunityTag: string | null = null;
  if (isSub && isAcademy) opportunityTag = "Academia en banco · Sin minutos";
  else if (isSub) opportunityTag = "Suplente sin minutos · Busca titularidad";
  else if (isAcademy) opportunityTag = "Canterano joven · Proyección";
  else if (unhappy) opportunityTag = "Inconforme en su club · Pide salida";
  else if (lowMaps) opportunityTag = `Solo ${player.seasonMaps || 0} mapas · Sin protagonismo`;
  else if (expiringYoung) opportunityTag = "Joven en último año de contrato";

  let discountMult = 1.0;
  if (isSub || isAcademy) discountMult -= 0.25;
  if (unhappy) discountMult -= 0.12;
  if (expiringYoung) discountMult -= 0.1;
  discountMult = clamp(Number(discountMult.toFixed(2)), 0.58, 1.0);

  // Realistic prestige filter: established Tier-1 VCT starters refuse dropping to Challengers
  if (isChallengers) {
    if (sellerIsVct && !isOpportunity && ovr >= 82 && userRep < 78) {
      return {
        isOpportunity: false,
        opportunityTag: null,
        discountMult: 1.0,
        blockedByChallengersPrestige: true,
        blockReason: "Titular consolidado en VCT: rechaza bajar a Challengers sin ascenso.",
        interestLabel: "RECHAZA"
      };
    }
    if (!sellerClubName && ovr >= 85 && userRep < 68) {
      return {
        isOpportunity: false,
        opportunityTag: null,
        discountMult: 1.0,
        blockedByChallengersPrestige: true,
        blockReason: "Estrella Tier-1: exige un club de liga VCT o reputación >= 68.",
        interestLabel: "RECHAZA"
      };
    }
  }

  const interestLabel: MarketOpportunityInfo["interestLabel"] = isOpportunity
    ? "ALTO"
    : !isChallengers || !sellerIsVct || ovr <= 79
      ? "MEDIO"
      : "BAJO";

  return {
    isOpportunity,
    opportunityTag,
    discountMult,
    blockedByChallengersPrestige: false,
    blockReason: null,
    interestLabel
  };
}

/* ============================================================================
 * 5. PROCESADOR CLIENTE DE LOGO PNG (TRANSPARENCIA + COMPRESIÓN <= 60 KB)
 * ========================================================================== */

export type ProcessedLogoResult =
  | { ok: true; dataUrl: string; bytes: number; width: number; height: number }
  | { ok: false; error: string };

const MAX_RAW_FILE_BYTES = 4 * 1024 * 1024; // 4 MB input cap
const MAX_STORED_DATAURL_BYTES = 64 * 1024; // ~64 KB safe for localStorage & JSON save

export async function processClubLogoFile(file: File): Promise<ProcessedLogoResult> {
  if (!file) return { ok: false, error: "No se seleccionó ningún archivo." };
  if (!/^image\/(png|webp|jpeg|jpg)$/i.test(file.type)) {
    return { ok: false, error: "Formato no compatible. Sube una imagen PNG, WEBP o JPG." };
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    return { ok: false, error: "El archivo supera los 4 MB. Usa una imagen más ligera." };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("No se pudo decodificar la imagen."));
      el.src = objectUrl;
    });

    const renderToSize = (dim: number, mime: "image/webp" | "image/png", quality?: number): string => {
      const canvas = document.createElement("canvas");
      canvas.width = dim;
      canvas.height = dim;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas no disponible en este navegador.");
      ctx.clearRect(0, 0, dim, dim);

      const scale = Math.min(dim / Math.max(1, img.width), dim / Math.max(1, img.height));
      const drawW = Math.max(1, Math.round(img.width * scale));
      const drawH = Math.max(1, Math.round(img.height * scale));
      const dx = Math.floor((dim - drawW) / 2);
      const dy = Math.floor((dim - drawH) / 2);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, dx, dy, drawW, drawH);

      return canvas.toDataURL(mime, quality);
    };

    // Try high-quality 160x160 preserving alpha transparency first, stepping down cleanly if > 64KB
    const attempts: Array<{ dim: number; mime: "image/webp" | "image/png"; q?: number }> = [
      { dim: 160, mime: "image/webp", q: 0.9 },
      { dim: 160, mime: "image/png" },
      { dim: 128, mime: "image/webp", q: 0.85 },
      { dim: 128, mime: "image/png" },
      { dim: 96, mime: "image/webp", q: 0.8 }
    ];

    let bestUrl = "";
    let bestDim = 160;
    for (const att of attempts) {
      const url = renderToSize(att.dim, att.mime, att.q);
      // Verify browser actually encoded webp if requested (Safari older fallbacks return png)
      if (!bestUrl || url.length < bestUrl.length) {
        bestUrl = url;
        bestDim = att.dim;
      }
      if (url.length <= MAX_STORED_DATAURL_BYTES) {
        return { ok: true, dataUrl: url, bytes: url.length, width: att.dim, height: att.dim };
      }
    }

    return { ok: true, dataUrl: bestUrl, bytes: bestUrl.length, width: bestDim, height: bestDim };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error procesando el logo."
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/* ============================================================================
 * 6. EDICIÓN POST-CREACIÓN ATÓMICA (NOMBRE, TAG, COLOR Y LOGO PNG)
 * ========================================================================== */

export interface ClubIdentityUpdateInput {
  name: string;
  code: string;
  color: string;
  logoDataUrl?: string | null; // undefined = keep current, null = remove custom PNG
}

export function renameUserClubInCareer(
  M: ManagerCareerState,
  input: ClubIdentityUpdateInput
): { ok: true } | { ok: false; err: string } {
  const oldName = M.userTeam;
  const club = M.clubs[oldName];
  if (!club) return { ok: false, err: "Club activo no encontrado." };

  const newName = input.name.trim().replace(/\s+/g, " ").slice(0, 28);
  const newCode = input.code
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 4);
  const newColor = /^#[0-9A-Fa-f]{6}$/.test(input.color.trim())
    ? input.color.trim().toUpperCase()
    : club.color;

  if (newName.length < 2) {
    return { ok: false, err: "El nombre del club debe tener al menos 2 caracteres." };
  }
  if (newCode.length < 2) {
    return { ok: false, err: "El tag del club debe tener entre 2 y 4 caracteres." };
  }

  const nameChanged = newName !== oldName;
  if (nameChanged) {
    const collision = Object.keys(M.clubs).some(
      (k) => k !== oldName && k.toLowerCase() === newName.toLowerCase()
    );
    if (collision) {
      return { ok: false, err: `Ya existe un club llamado "${newName}" en la liga.` };
    }
  }

  // Apply identity fields
  club.name = newName;
  club.code = newCode;
  club.color = newColor;

  if (M.customClub) {
    if (input.logoDataUrl === null) {
      M.customClub.logoDataUrl = undefined;
    } else if (typeof input.logoDataUrl === "string" && input.logoDataUrl.startsWith("data:image/")) {
      M.customClub.logoDataUrl = input.logoDataUrl;
    }
  }

  if (!nameChanged) return { ok: true };

  // Atomic key migration across all career references
  const swap = (val: string | null | undefined): string | null =>
    val === oldName ? newName : val ?? null;

  M.clubs[newName] = club;
  delete M.clubs[oldName];
  M.userTeam = newName;

  const renameMatches = (list: ManagerMatch[] | undefined) => {
    if (!list) return;
    list.forEach((m) => {
      if (m.teamA === oldName) m.teamA = newName;
      if (m.teamB === oldName) m.teamB = newName;
      if (m.winner === oldName) m.winner = newName;
    });
  };

  const renameStage = (st: ManagerCareerState["schedule"]["stage1"]) => {
    st.leagueTeams = st.leagueTeams.map((t) => (t === oldName ? newName : t));
    if (st.byesByWeek) {
      for (const wk of Object.keys(st.byesByWeek)) {
        const weekNum = Number(wk);
        if (st.byesByWeek[weekNum] === oldName) {
          st.byesByWeek[weekNum] = newName;
        }
      }
    }
    renameMatches(st.matches);
    renameMatches(st.playoffs);
    renameMatches(st.masters);
    st.regChamp = swap(st.regChamp);
    st.mastersChamp = swap(st.mastersChamp);
  };

  renameStage(M.schedule.stage1);
  renameStage(M.schedule.stage2);
  renameMatches(M.schedule.champions);
  M.schedule.championsChamp = swap(M.schedule.championsChamp);

  if (oldName in M.schedule.vctPoints) {
    M.schedule.vctPoints[newName] = M.schedule.vctPoints[oldName];
    delete M.schedule.vctPoints[oldName];
  }

  if (M.schedule.challengers) {
    const ch = M.schedule.challengers;
    ch.split1.leagueTeams = ch.split1.leagueTeams.map((t) => (t === oldName ? newName : t));
    renameMatches(ch.split1.matches);
    renameMatches(ch.split1.playoffs);
    ch.split1.splitChamp = swap(ch.split1.splitChamp);

    ch.split2.leagueTeams = ch.split2.leagueTeams.map((t) => (t === oldName ? newName : t));
    renameMatches(ch.split2.matches);
    renameMatches(ch.split2.playoffs);
    ch.split2.splitChamp = swap(ch.split2.splitChamp);

    renameMatches(ch.ascension);
    ch.ascensionChamp = swap(ch.ascensionChamp);

    if (oldName in ch.ascensionPoints) {
      ch.ascensionPoints[newName] = ch.ascensionPoints[oldName];
      delete ch.ascensionPoints[oldName];
    }
  }

  M.career.clubsManaged = M.career.clubsManaged.map((c) => (c === oldName ? newName : c));
  M.trophies.forEach((t) => {
    if (t.club === oldName) t.club = newName;
  });
  M.seasonHistory.forEach((h) => {
    if (h.club === oldName) h.club = newName;
    if (h.m1 === oldName) h.m1 = newName;
    if (h.m2 === oldName) h.m2 = newName;
    if (h.champions === oldName) h.champions = newName;
  });
  M.transferLog.forEach((tr) => {
    if (tr.from === oldName) tr.from = newName;
    if (tr.to === oldName) tr.to = newName;
  });
  M.news.forEach((n) => {
    n.teams = n.teams.map((t) => (t === oldName ? newName : t));
  });
  M.achievements.forEach((a) => {
    if (a.club === oldName) a.club = newName;
  });
  M.hallOfFame.forEach((h) => {
    if (h.club === oldName) h.club = newName;
  });
  Object.values(M.careerPlayerStats).forEach((st) => {
    if (st.club === oldName) st.club = newName;
  });
  if (M.lastPlayedMatch) {
    if (M.lastPlayedMatch.teamA === oldName) M.lastPlayedMatch.teamA = newName;
    if (M.lastPlayedMatch.teamB === oldName) M.lastPlayedMatch.teamB = newName;
  }
  if (M.pendingSeasonRecap && M.pendingSeasonRecap.userTeam === oldName) {
    M.pendingSeasonRecap.userTeam = newName;
  }
  // Update sell-on clauses referencing old club name
  Object.values(M.clubs).forEach((c) => {
    c.players.forEach((p) => {
      if (p.sellOn && p.sellOn.club === oldName) p.sellOn.club = newName;
    });
  });

  return { ok: true };
}

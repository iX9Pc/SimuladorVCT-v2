import {
  AGENTS,
  PLAYER_AGENTS,
  ROLE_DEFAULT_AGENTS,
  getPrimaryRoleFromStr
} from "../../core/index.ts";
import type {
  Coach,
  MatchResult,
  Player,
  Region,
  RoleName,
  SeriesFormat,
  TacticalDirective,
  TeamInput,
  TeamMeta
} from "../../core/index.ts";
import type { BroadcastMatchMeta } from "../broadcast/broadcastMeta.ts";
import {
  LEGEND_ROLES,
  OPEN_CIRCUIT_CLUBS,
  PARTNER_MIN_SALARY,
  SUBREGIONS,
  VCT_2027_PHASES
} from "./constants.ts";
import type {
  LegendCareerState,
  LegendClubState,
  LegendClubTier,
  LegendContractOffer,
  LegendDecisionOption,
  LegendDecisionPrompt,
  LegendMatchFixture,
  LegendMatchFocusId,
  LegendPhaseId,
  LegendPhaseOutcome,
  LegendPlayerState,
  LegendStatKey,
  LegendTeammate,
  OpenClubSeed,
  SubregionId
} from "./types.ts";

export const clamp = (v: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, v));

export const fmtMoney = (n: number): string =>
  `${n < 0 ? "-$" : "$"}${Math.abs(Math.round(n)).toLocaleString("en-US")}`;

export function calcLegendOvr(
  p: Pick<LegendPlayerState, "aim" | "fd" | "clutch" | "entry" | "util">
): number {
  return Math.round(p.aim * 0.35 + p.fd * 0.18 + p.clutch * 0.15 + p.entry * 0.15 + p.util * 0.17);
}

export function calcClubAvgOvr(players: Player[], coach?: Coach | null): number {
  const active = players.slice(0, 5);
  if (!active.length) return 75;
  const avg =
    active.reduce(
      (s, p) => s + (p.aim * 0.35 + p.fd * 0.18 + p.clutch * 0.15 + p.entry * 0.15 + p.util * 0.17),
      0
    ) / active.length;
  const cb = coach ? ((coach.macro + coach.micro + coach.disc) / 3 - 80) * 0.16 : 0;
  return Number((avg + cb).toFixed(1));
}

export function calcStatUpgradeCost(currentVal: number): number {
  if (currentVal >= 93) return 4;
  if (currentVal >= 88) return 3;
  if (currentVal >= 82) return 2;
  return 1;
}

export function getPhaseMeta(phase: LegendPhaseId) {
  return VCT_2027_PHASES.find((p) => p.id === phase) || VCT_2027_PHASES[0];
}

export function buildPlayerRoleString(role: RoleName, secondary: RoleName | "IGL" | null): string {
  if (!secondary || secondary === role) return role;
  return `${role}/${secondary}`;
}

export function computeInitialLegendStats(
  role: RoleName,
  subregionId: SubregionId,
  age: number
): {
  stats: Record<LegendStatKey, number>;
  ovr: number;
  pot: number;
  initialRankLabel: string;
  agentPool: string[];
} {
  const roleCfg = LEGEND_ROLES.find((r) => r.role === role) || LEGEND_ROLES[0];
  const subCfg = SUBREGIONS[subregionId] || SUBREGIONS.latam;
  const safeAge = clamp(Math.round(age), 17, 22);

  // Edad 17-18: ligeramente más crudo pero mayor techo de potencial; 20-22: más temple y consistencia inicial
  const agePolish = safeAge - 17; // 0..5
  const stats: Record<LegendStatKey, number> = {
    aim: roleCfg.baseStats.aim + (agePolish >= 3 ? 1 : 0),
    fd: roleCfg.baseStats.fd,
    clutch: roleCfg.baseStats.clutch + (agePolish >= 2 ? 1 : 0),
    entry: roleCfg.baseStats.entry,
    util: roleCfg.baseStats.util + (agePolish >= 2 ? 1 : 0),
    igl: roleCfg.baseStats.igl + Math.floor(agePolish * 0.8),
    conf: roleCfg.baseStats.conf + Math.floor(agePolish * 0.7),
    cons: roleCfg.baseStats.cons + Math.floor(agePolish * 0.7)
  };

  for (const k of Object.keys(subCfg.modifiers) as LegendStatKey[]) {
    const delta = subCfg.modifiers[k] || 0;
    stats[k] = clamp(stats[k] + delta, 52, 92);
  }

  const ovr = calcLegendOvr(stats);
  // Jóvenes de 17-18 tienen techo generacional (92-95); mayores 21-22 arrancan con más base pero techo ~89-91
  const pot = clamp(95 - Math.floor(agePolish * 0.9), 89, 96);

  const radiantSeed = Math.max(
    18,
    Math.min(480, 390 - (ovr - 72) * 28 - (stats.aim - 74) * 9 - (stats.fd - 72) * 5)
  );
  const initialRankLabel =
    ovr >= 75 || stats.aim >= 79
      ? `Radiante #${radiantSeed} · Elegible OQ`
      : `Inmortal 3 · ${380 + (ovr - 70) * 18} RR · Elegible OQ`;

  const agentPool = (ROLE_DEFAULT_AGENTS[role] || ROLE_DEFAULT_AGENTS.Flex).slice(0, 4);

  return { stats, ovr, pot, initialRankLabel, agentPool };
}

export function checkResidencyCompliance(
  playerTerritory: Region,
  clubTerritory: Region,
  existingImportsOnClub: number
): { ok: boolean; isImport: boolean; note: string } {
  const isImport = playerTerritory !== clubTerritory;
  if (!isImport) {
    return {
      ok: true,
      isImport: false,
      note: `Residente ${clubTerritory} (cumple regla 3/5)`
    };
  }
  const totalImports = existingImportsOnClub + 1;
  if (totalImports <= 2) {
    return {
      ok: true,
      isImport: true,
      note: `Plaza importado ${totalImports}/2 (cumple regla 3/5)`
    };
  }
  return {
    ok: false,
    isImport: true,
    note: `Bloqueado por regla 3/5 (el club ya usa 2 importados)`
  };
}

const TEAMMATE_NICKS: Record<Region, string[]> = {
  AMERICAS: [
    "Koda", "Vexen", "NikoZ", "RafaFPS", "TacoV", "LukaX", "Milo", "Santi",
    "Dante", "Breno", "Zark", "Kairo", "Nox", "Vitor", "Caleb", "Remo"
  ],
  EMEA: [
    "Soren", "Kamil", "Emre", "Aymen", "Hakan", "Nils", "Artyom", "Youssef",
    "Theo", "Bastian", "Ozan", "Kuba", "Marek", "Sami", "Lukas", "Ilya"
  ],
  PACIFIC: [
    "Hyun", "Renji", "Haru", "Budi", "Tae", "Kenz", "Aarav", "JettK",
    "Sora", "Dinh", "Minho", "Riku", "Zane", "Kavi", "Jin", "Fajar"
  ],
  CHINA: [
    "Lian", "Zhen", "Qiu", "Wei", "Hao", "Jie", "Feng", "Rui",
    "Chen", "Ming", "Bo", "Yue", "Jun", "Tian", "Kuan", "Shuo"
  ]
};

const COMPLEMENT_ROLES: Record<RoleName, RoleName[]> = {
  Duelista: ["Iniciador", "Controlador", "Centinela", "Flex"],
  Iniciador: ["Duelista", "Controlador", "Centinela", "Flex"],
  Controlador: ["Duelista", "Iniciador", "Centinela", "Flex"],
  Centinela: ["Duelista", "Iniciador", "Controlador", "Flex"],
  Flex: ["Duelista", "Iniciador", "Controlador", "Centinela"]
};

export function generateOpenSquadTeammates(
  clubSeed: OpenClubSeed,
  userRole: RoleName,
  userName: string
): LegendTeammate[] {
  const roles = COMPLEMENT_ROLES[userRole] || COMPLEMENT_ROLES.Flex;
  const poolNicks = [...(TEAMMATE_NICKS[clubSeed.territory] || TEAMMATE_NICKS.AMERICAS)]
    .filter((n) => n.toLowerCase() !== userName.toLowerCase())
    .sort(() => Math.random() - 0.5);

  const iglIdx = roles.findIndex((r) => r === "Controlador" || r === "Iniciador");
  const actualIglIdx = iglIdx >= 0 ? iglIdx : 1;

  return roles.map((r, idx) => {
    const nick = poolNicks[idx] || `Mate${idx + 1}`;
    const isIgl = idx === actualIglIdx;
    const base = clubSeed.baseOvr + (idx === 0 ? 1 : idx === 3 ? -1 : 0);
    const jitter = () => Math.floor(Math.random() * 5) - 2;
    const isDuel = r === "Duelista";
    const isSup = r === "Iniciador" || r === "Controlador";
    const isSent = r === "Centinela";

    return {
      n: nick,
      r: isIgl ? `${r}/IGL` : r,
      aim: clamp(base + (isDuel ? 3 : 0) + jitter(), 68, 88),
      fd: clamp(base + (isDuel ? 4 : -1) + jitter(), 66, 87),
      clutch: clamp(base + (isSent ? 4 : 0) + jitter(), 68, 88),
      entry: clamp(base + (isDuel ? 4 : -2) + jitter(), 65, 88),
      util: clamp(base + (isSup ? 4 : -2) + jitter(), 66, 88),
      igl: clamp(isIgl ? base + 4 : base - 10 + jitter(), 58, 88),
      conf: clamp(base - 1 + jitter(), 66, 86),
      cons: clamp(base + jitter(), 68, 86),
      pot: clamp(base + 4, 78, 90),
      sub: 0,
      age: 18 + Math.floor(Math.random() * 5),
      isResident: idx >= clubSeed.baseImports,
      _agentPool: (ROLE_DEFAULT_AGENTS[r] || ROLE_DEFAULT_AGENTS.Flex).slice(0, 4)
    };
  });
}

export function cloneDbRosterIsolated(
  rawPlayers: Player[],
  clubTerritory: Region,
  excludeName?: string
): LegendTeammate[] {
  return rawPlayers
    .filter((p) => !excludeName || p.n.toLowerCase() !== excludeName.toLowerCase())
    .map((p, idx) => {
      const prim = getPrimaryRoleFromStr(p.r);
      const sig = Array.isArray(p._agentPool) && p._agentPool.length
        ? [...p._agentPool]
        : PLAYER_AGENTS[p.n]?.length
          ? [...PLAYER_AGENTS[p.n]]
          : (ROLE_DEFAULT_AGENTS[prim] || ROLE_DEFAULT_AGENTS.Flex).slice(0, 4);
      return {
        ...p,
        _agentPool: sig,
        age: 20 + (idx % 6),
        isResident: idx < 4 || clubTerritory === "CHINA"
      };
    });
}

export function buildUserTeamInputForEngine(
  career: LegendCareerState,
  overrideAgent?: string | null
): TeamInput {
  const { player, club, preMatchFocus } = career;

  // Focus modifiers (in-match temporary tactical posture)
  const focusAim = preMatchFocus === "carry" ? 3 : 0;
  const focusFd = preMatchFocus === "carry" ? 3 : 0;
  const focusEnt = preMatchFocus === "carry" ? 3 : 0;
  const focusUti = preMatchFocus === "support" ? 3 : 0;
  const focusIgl = preMatchFocus === "support" ? 3 : 0;
  const focusCns = preMatchFocus === "support" ? 2 : 0;
  const focusClu = preMatchFocus === "clutch" ? 4 : 0;
  const focusCnf = preMatchFocus === "clutch" ? 3 : 0;

  // Setup investment gives +1 effective consistency per level
  const setupCons = player.investments.setup || 0;

  const moraleMod = ((player.morale - 75) / 100) * 0.08;
  const fatiguePen = player.fatigue > 55 ? -((player.fatigue - 55) / 45) * 0.055 : 0;
  const userMgrMod = clamp(moraleMod + fatiguePen, -0.075, 0.055);

  const userPlayerForMatch: Player = {
    n: player.username,
    r: buildPlayerRoleString(player.role, player.secondaryRole),
    aim: clamp(player.aim + focusAim, 50, 99),
    fd: clamp(player.fd + focusFd, 50, 99),
    clutch: clamp(player.clutch + focusClu, 50, 99),
    entry: clamp(player.entry + focusEnt, 50, 99),
    util: clamp(player.util + focusUti, 50, 99),
    igl: clamp(player.igl + focusIgl, 50, 99),
    conf: clamp(player.conf + focusCnf, 50, 99),
    cons: clamp(player.cons + focusCns + setupCons, 50, 99),
    pot: player.pot,
    sub: 0,
    _mgrMod: userMgrMod,
    _hushMastery: player._hushMastery,
    _agentPool: [...player._agentPool]
  };

  const fourMates: Player[] = club.teammates.slice(0, 4).map((m) => ({
    ...m,
    sub: 0,
    _agentPool: Array.isArray(m._agentPool)
      ? [...m._agentPool]
      : (ROLE_DEFAULT_AGENTS[getPrimaryRoleFromStr(m.r)] || ROLE_DEFAULT_AGENTS.Flex).slice(0, 4)
  }));

  const chosenAgent = overrideAgent ?? career.preMatchAgent;
  const customComp =
    chosenAgent && AGENTS[chosenAgent]
      ? { DEFAULT: { [player.username]: chosenAgent } }
      : undefined;

  return {
    name: club.name,
    players: [userPlayerForMatch, ...fourMates],
    coach: { ...club.coach },
    customComp
  };
}

export function buildOpponentFixture(
  career: LegendCareerState,
  dbTeams: Record<string, Player[]>,
  dbCoaches: Record<string, Coach>,
  dbMeta: Record<string, TeamMeta>
): LegendMatchFixture | null {
  const { phase, phaseMatchIndex, club, player } = career;
  if (phase === "OFFSEASON" || career.eliminatedCurrentSplit) return null;

  const isGlobal = phase === "MASTERS_1" || phase === "MASTERS_2" || phase === "CHAMPIONS";
  const allDbNames = Object.keys(dbTeams).filter((t) => t !== club.name);
  const regionPartners = allDbNames.filter((t) => dbMeta[t]?.reg === club.territory);
  const poolPartners = isGlobal
    ? allDbNames
    : regionPartners.length
      ? regionPartners
      : allDbNames;

  const regionOpenClubs = OPEN_CIRCUIT_CLUBS.filter(
    (c) => c.territory === club.territory && c.name !== club.name
  );
  const anyOpenClubs = OPEN_CIRCUIT_CLUBS.filter((c) => c.name !== club.name);
  const openPool = regionOpenClubs.length ? regionOpenClubs : anyOpenClubs;

  const pickOpenOpp = (boost = 0) => {
    const seed = openPool[Math.floor(Math.random() * openPool.length)];
    const mates = generateOpenSquadTeammates(
      { ...seed, baseOvr: clamp(seed.baseOvr + boost, 74, 85) },
      "Flex",
      player.username
    );
    const fifthRole: RoleName = "Duelista";
    const starFifth: Player = {
      n: `${seed.code}Star`,
      r: fifthRole,
      aim: clamp(seed.baseOvr + 2 + boost, 72, 88),
      fd: clamp(seed.baseOvr + 2 + boost, 72, 88),
      clutch: clamp(seed.baseOvr + boost, 70, 86),
      entry: clamp(seed.baseOvr + 2 + boost, 72, 88),
      util: clamp(seed.baseOvr - 2 + boost, 68, 84),
      igl: 68,
      conf: clamp(seed.baseOvr + boost, 70, 86),
      cons: clamp(seed.baseOvr + boost, 70, 86),
      pot: 86,
      sub: 0,
      _agentPool: ROLE_DEFAULT_AGENTS[fifthRole].slice(0, 4)
    };
    return {
      name: seed.name,
      code: seed.code,
      color: seed.color,
      tier: seed.tier as LegendClubTier,
      territory: seed.territory,
      players: [starFifth, ...mates],
      coach: {
        n: seed.coachName,
        macro: clamp(78 + boost, 74, 88),
        micro: clamp(79 + boost, 74, 88),
        adapt: clamp(78 + boost, 74, 88),
        dev: 80,
        disc: 80
      }
    };
  };

  const pickPartnerOpp = () => {
    const name = poolPartners[Math.floor(Math.random() * poolPartners.length)] || allDbNames[0];
    const meta = dbMeta[name] || {
      reg: club.territory,
      color: "#38BDF8",
      code: name.slice(0, 3).toUpperCase(),
      logo: "",
      logoCls: ""
    };
    const players = cloneDbRosterIsolated(dbTeams[name] || [], meta.reg, player.username)
      .filter((p) => !p.sub)
      .slice(0, 5);
    const coach = dbCoaches[name]
      ? { ...dbCoaches[name] }
      : { n: "Partner DT", macro: 86, micro: 85, adapt: 85, dev: 84, disc: 85 };
    return {
      name,
      code: meta.code,
      color: meta.color,
      tier: "PARTNER" as LegendClubTier,
      territory: meta.reg,
      players,
      coach
    };
  };

  let opp = pickOpenOpp(0);
  let stageLabel = "Ronda Suiza";
  let stakesLabel = "Avance en llave";
  let format: SeriesFormat = 3;
  let isElimination = false;
  let isQualificationMatch = false;
  let isFinal = false;

  if (phase === "OQ1" || phase === "OQ2") {
    const tag = phase === "OQ1" ? "Open Qualifier #1" : "Open Qualifier #2";
    opp = pickOpenOpp(phaseMatchIndex);
    format = phaseMatchIndex === 0 ? 1 : 3;
    if (phaseMatchIndex === 0) {
      stageLabel = `${tag} · Ronda Suiza`;
      stakesLabel = "Victoria acerca a la Final Subregional";
    } else {
      stageLabel = `${tag} · Final Subregional`;
      stakesLabel = "Ganar clasifica a Qualifier Playoffs";
      isQualificationMatch = true;
      isElimination = phase === "OQ2";
    }
  } else if (phase === "QUAL_PLAYOFFS") {
    opp = club.territory === "CHINA" && phaseMatchIndex === 1 ? pickOpenOpp(3) : pickOpenOpp(2);
    format = 3;
    if (phaseMatchIndex === 0) {
      stageLabel = "Qualifier Playoffs · Semifinal";
      stakesLabel = "A 1 victoria del boleto a Kickoff LAN";
    } else {
      stageLabel = "Qualifier Playoffs · Final por Cupo LAN";
      stakesLabel = "Boleto directo a Kickoff LAN + Pago fijo $100,000 USD";
      isQualificationMatch = true;
      isElimination = true;
      isFinal = true;
    }
  } else if (phase === "PLAYINS_C1" || phase === "PLAYINS_C2") {
    const cupName = phase === "PLAYINS_C1" ? "Cup 1" : "Cup 2";
    // Partners vs Open teams clash in Play-Ins!
    opp = club.tier === "PARTNER" ? pickOpenOpp(2) : Math.random() < 0.65 ? pickPartnerOpp() : pickOpenOpp(3);
    format = 3;
    if (phaseMatchIndex === 0) {
      stageLabel = `Play-Ins ${cupName} · Ronda 1`;
      stakesLabel =
        club.tier === "PARTNER"
          ? "Partner en peligro: defiende tu lugar en la LAN Cup"
          : `Vence para acercarte a la LAN ${cupName} ($100k)`;
    } else {
      stageLabel = `Play-Ins ${cupName} · Decider por Cupo LAN`;
      stakesLabel =
        club.tier === "PARTNER"
          ? "VIDA O MUERTE: si pierdes, quedas fuera de la LAN Cup"
          : `Boleto directo a ${cupName} LAN + Pago fijo $100,000 USD`;
      isQualificationMatch = true;
      isElimination = true;
    }
  } else if (phase === "KICKOFF" || phase === "CUP_1" || phase === "CUP_2") {
    const tName =
      phase === "KICKOFF"
        ? `VCT ${club.territory} Kickoff`
        : phase === "CUP_1"
          ? `VCT ${club.territory} Cup 1`
          : `VCT ${club.territory} Cup 2`;
    opp = Math.random() < 0.78 ? pickPartnerOpp() : pickOpenOpp(3);
    if (phaseMatchIndex === 0) {
      stageLabel = `${tName} · Fase Principal`;
      stakesLabel = "Victoria asegura llave alta rumbo a playoffs";
      format = 3;
    } else if (phaseMatchIndex === 1) {
      stageLabel = `${tName} · Semifinal (Cupo Internacional)`;
      stakesLabel =
        phase === "KICKOFF"
          ? "Ganar clasifica a Masters Seúl · Perder te manda a Play-Ins de Cup 1"
          : phase === "CUP_1"
            ? "Ganar clasifica a Masters Valencia · Perder te manda a Play-Ins de Cup 2"
            : "Ganar clasifica a VALORANT Champions Austin";
      format = 3;
      isQualificationMatch = true;
    } else {
      stageLabel = `${tName} · Gran Final Regional`;
      stakesLabel = "Título Regional + Máximos Championship Points";
      format = 5;
      isFinal = true;
    }
  } else if (phase === "MASTERS_1" || phase === "MASTERS_2") {
    const city = phase === "MASTERS_1" ? "Seúl" : "Valencia";
    opp = pickPartnerOpp();
    if (phaseMatchIndex === 0) {
      stageLabel = `VCT Masters ${city} · Playoffs`;
      stakesLabel = "Top 4 Internacional + Championship Points";
      format = 3;
    } else if (phaseMatchIndex === 1) {
      stageLabel = `VCT Masters ${city} · Semifinal`;
      stakesLabel = "Pase a la Gran Final Internacional";
      format = 3;
    } else {
      stageLabel = `VCT Masters ${city} · Gran Final`;
      stakesLabel = "Trofeo VCT Masters + Bono de Campeón";
      format = 5;
      isFinal = true;
    }
  } else if (phase === "CHAMPIONS") {
    opp = pickPartnerOpp();
    if (phaseMatchIndex === 0) {
      stageLabel = "VALORANT Champions Austin · Cuartos de Final";
      stakesLabel = "Eliminatoria mundial hacia el Top 4";
      format = 3;
      isElimination = true;
    } else if (phaseMatchIndex === 1) {
      stageLabel = "VALORANT Champions Austin · Semifinal Mundial";
      stakesLabel = "Pase a la Gran Final de Champions";
      format = 3;
      isElimination = true;
    } else {
      stageLabel = "VALORANT Champions Austin · Gran Final Mundial";
      stakesLabel = "Campeonato Mundial de VALORANT 2027";
      format = 5;
      isElimination = true;
      isFinal = true;
    }
  }

  return {
    id: `LM-${career.season}-${phase}-${phaseMatchIndex}-${Date.now().toString(36)}`,
    phase,
    stageLabel,
    opponentName: opp.name,
    opponentCode: opp.code,
    opponentColor: opp.color,
    opponentTier: opp.tier,
    opponentTerritory: opp.territory,
    opponentPlayers: opp.players,
    opponentCoach: opp.coach,
    format,
    stakesLabel,
    isElimination,
    isQualificationMatch,
    isFinal
  };
}

export function buildLegendMatchMeta(
  fixture: LegendMatchFixture,
  clubName: string,
  season: number
): BroadcastMatchMeta {
  const isMasters = fixture.phase === "MASTERS_1" || fixture.phase === "MASTERS_2";
  const isChampions = fixture.phase === "CHAMPIONS";
  const isFinal = fixture.isFinal;

  let tier: BroadcastMatchMeta["tier"] = "regular";
  let accentColor = "#EF231A";
  let accentSecondary = "#38BDF8";

  if (isChampions) {
    tier = "champions";
    accentColor = "#FACC15";
    accentSecondary = "#F59E0B";
  } else if (isMasters) {
    tier = "masters";
    accentColor = "#A855F7";
    accentSecondary = "#38BDF8";
  } else if (isFinal || fixture.isQualificationMatch || fixture.isElimination) {
    tier = "playoffs";
    accentColor = "#F97316";
    accentSecondary = "#FB923C";
  }

  const phaseMeta = getPhaseMeta(fixture.phase);
  const fmtLabel = fixture.format === 5 ? "BO5" : fixture.format === 3 ? "BO3" : "BO1";
  const isTitle =
    isFinal &&
    (fixture.phase === "KICKOFF" ||
      fixture.phase === "CUP_1" ||
      fixture.phase === "CUP_2" ||
      isMasters ||
      isChampions);

  return {
    tier,
    tournamentName: `${phaseMeta.label} ${season}`,
    phaseName: fixture.stageLabel,
    formatLabel: fmtLabel,
    accentColor,
    accentSecondary,
    isMajorStage: isMasters || isChampions || isFinal,
    isChampionshipMatch: isTitle,
    stage: phaseMeta.short,
    roundKey: isFinal ? "GF" : fixture.isQualificationMatch ? "SF" : "QF",
    season,
    userTeam: clubName
  };
}

export function generateLivePlayerDecision(
  match: MatchResult,
  mapIndex: number,
  roundNumber: number,
  player: LegendPlayerState,
  userTeamIdx: 0 | 1,
  scoreUser: number,
  scoreOpp: number
): LegendDecisionPrompt {
  const isHalfPivot = roundNumber >= 10 && roundNumber <= 14;
  const isCrunch = scoreUser >= 10 || scoreOpp >= 10;

  let title = "Ronda Bisagra · Momento Leyenda";
  let situation = `Marcador ${scoreUser}-${scoreOpp} en ${match.mapName}. El rival prepara una ejecución pesada hacia tu zona y el equipo espera tu lectura.`;
  if (isCrunch) {
    title = "Climax de Mapa · Presión Máxima";
    situation = `Ronda crítica ${scoreUser}-${scoreOpp} en ${match.mapName}. Una jugada tuya puede quebrar la economía rival o cerrar el mapa.`;
  } else if (isHalfPivot) {
    title = "Ajuste de Mitad · Cambio de Ritmo";
    situation = `Ronda ${roundNumber} (${scoreUser}-${scoreOpp}) en ${match.mapName}. El rival empezó a leer el plan inicial y tienes margen para marcar el ritmo.`;
  }

  const chanceFrom = (statVal: number, baseOffset: number) =>
    clamp(Math.round(36 + (statVal - 68) * 1.9 + baseOffset), 32, 92);

  const options: LegendDecisionOption[] = [
    {
      id: "aggro_duel",
      label: "Buscar duelo de apertura agresivo",
      description: "Rompe la formación rival con un timing adelantado para abrir el mapa.",
      statKey: player.aim >= player.fd ? "aim" : "fd",
      statValue: Math.max(player.aim, player.fd),
      successChance: chanceFrom(Math.max(player.aim, player.fd), -4),
      riskLabel: "ALTO RIESGO"
    },
    {
      id: "smart_util_clutch",
      label: "Aguantar con utilidad y jugar al clutch",
      description: "Retrasa la ejecución con habilidades y maximiza tu supervivencia tardía.",
      statKey: player.clutch >= player.util ? "clutch" : "util",
      statValue: Math.max(player.clutch, player.util),
      successChance: chanceFrom(Math.max(player.clutch, player.util), 6),
      riskLabel: "SEGURO"
    },
    {
      id: "midround_call",
      label: "Llamar fake y rotación rápida (Mid-Round)",
      description: "Toma la voz en comms para descolocar la defensa rival con un fake limpio.",
      statKey: player.igl >= player.conf ? "igl" : "conf",
      statValue: Math.max(player.igl, player.conf),
      successChance: chanceFrom(Math.max(player.igl, player.conf), 1),
      riskLabel: "EQUILIBRADO"
    }
  ];

  return {
    id: `DEC-${mapIndex}-${roundNumber}-${Date.now().toString(36)}`,
    mapIndex,
    roundNumber,
    scoreUser,
    scoreOpp,
    title,
    situation,
    options
  };
}

export function resolveLivePlayerDecision(
  prompt: LegendDecisionPrompt,
  optionId: string,
  player: LegendPlayerState
): {
  success: boolean;
  optionLabel: string;
  directive: TacticalDirective;
  narrative: string;
  ratingBonus: number;
  coachTrustDelta: number;
  hypeDelta: number;
} {
  const chosen = prompt.options.find((o) => o.id === optionId) || prompt.options[1];
  const roll = Math.random() * 100;
  const success = roll <= chosen.successChance;

  if (success) {
    const isAggro = chosen.id === "aggro_duel";
    const isCall = chosen.id === "midround_call";
    const isClutch = chosen.id === "smart_util_clutch";
    const directive: TacticalDirective = {
      id: `legend_ok_${chosen.id}`,
      title: `Jugada Leyenda de ${player.username}: ${chosen.label}`,
      shortTag: isAggro ? "ENTRY" : isCall ? "MID-ROUND" : "CLUTCH",
      statGate: isCall ? "MAC" : isAggro ? "MIC" : "ADP",
      statValue: chosen.statValue,
      tierRequired: "tactical",
      risk: isAggro ? "alto" : isCall ? "medio" : "bajo",
      durationRounds: isAggro ? 3 : 4,
      summary: `Ejecución exitosa (${chosen.statKey.toUpperCase()} ${chosen.statValue}) que dispara el momentum del equipo.`,
      radarHint: isAggro ? "fast_exec" : isCall ? "slow_control" : "stack_retake",
      modifiers: {
        openingMult: isAggro ? 1.1 : 1.03,
        midRoundMult: isCall ? 1.08 : 1.04,
        clutchBonus: isClutch ? 0.14 : 0.04,
        suppressEnemyMvp: isCall ? 0.08 : 0
      }
    };
    return {
      success: true,
      optionLabel: chosen.label,
      directive,
      narrative: `¡Ejecución brillante de ${player.username}! "${chosen.label}" rompió la lectura rival y encendió al equipo.`,
      ratingBonus: 0.08,
      coachTrustDelta: isCall ? 4 : 2,
      hypeDelta: isAggro ? 5 : 2
    };
  }

  const directive: TacticalDirective = {
    id: `legend_fail_${chosen.id}`,
    title: `Lectura interceptada (${player.username})`,
    shortTag: "CONTRARRESTADO",
    statGate: "DISC",
    statValue: chosen.statValue,
    tierRequired: "basic",
    risk: "medio",
    durationRounds: 2,
    summary: `El rival anticipó "${chosen.label}" y castigó la rotación durante 2 rondas.`,
    radarHint: "default",
    modifiers: {
      openingMult: 0.95,
      midRoundMult: 0.96,
      clutchBonus: -0.04
    }
  };
  return {
    success: false,
    optionLabel: chosen.label,
    directive,
    narrative: `El rival leyó el timing de ${player.username} en "${chosen.label}". Toca reajustar el ritmo.`,
    ratingBonus: -0.04,
    coachTrustDelta: -1,
    hypeDelta: 0
  };
}

export function generateLegendOffers(
  career: LegendCareerState,
  dbTeams: Record<string, Player[]>,
  dbCoaches: Record<string, Coach>,
  dbMeta: Record<string, TeamMeta>,
  isEmergency = false
): LegendContractOffer[] {
  const { player, club } = career;
  const ovr = calcLegendOvr(player);
  const offers: LegendContractOffer[] = [];
  const brandMult = 1 + (player.investments.brandAgent || 0) * 0.12;

  // 1. Partner VCT offers when OVR/Hype/Rep are ready (or emergency showcase!)
  const partnerThreshold = isEmergency ? 77 : 79;
  if (ovr >= partnerThreshold || player.hype >= 58 || player.reputation >= 55) {
    const allPartners = Object.keys(dbTeams).filter((t) => t !== club.name);
    const sameRegion = allPartners.filter((t) => dbMeta[t]?.reg === player.territory);
    const foreign = allPartners.filter((t) => dbMeta[t]?.reg !== player.territory);

    const candidates = [
      ...sameRegion.sort(() => Math.random() - 0.5).slice(0, isEmergency ? 2 : 2),
      ...(ovr >= 82 || player.hype >= 65
        ? foreign.sort(() => Math.random() - 0.5).slice(0, 1)
        : [])
    ];

    candidates.forEach((cName, idx) => {
      const meta = dbMeta[cName];
      if (!meta) return;
      const cOvr = calcClubAvgOvr(dbTeams[cName] || [], dbCoaches[cName]);
      const existingImports = meta.reg === "CHINA" ? 1 : idx % 2; // realistic 0 or 1 import on club
      const res = checkResidencyCompliance(player.territory, meta.reg, existingImports);
      const rosterRole =
        ovr >= cOvr + 1 ? "STAR" : ovr >= cOvr - 4 ? "STARTER" : "SIXTH_MAN";
      const rawSal =
        PARTNER_MIN_SALARY +
        Math.max(0, ovr - 78) * 14500 +
        Math.max(0, player.hype - 40) * 650 +
        (rosterRole === "STAR" ? 28000 : rosterRole === "STARTER" ? 10000 : 0);
      const annualSalary = Math.max(
        PARTNER_MIN_SALARY,
        Math.round((rawSal * brandMult) / 1000) * 1000
      );

      offers.push({
        id: `OFF-P-${cName}-${Date.now().toString(36)}-${idx}`,
        clubName: cName,
        clubCode: meta.code,
        clubColor: meta.color,
        territory: meta.reg,
        tier: "PARTNER",
        clubOvr: cOvr,
        annualSalary,
        contractType: "PARTNER_PROTECTED",
        contractYears: 2,
        rosterRole,
        isEmergency,
        residencyOk: res.ok,
        residencyNote: res.note,
        reason: isEmergency
          ? `Oferta de emergencia tras tu escaparate: buscan refuerzo inmediato antes del próximo Roster Lock.`
          : rosterRole === "SIXTH_MAN"
            ? `Proyecto Partner: salario mínimo protegido VCT y opción de pelear titularidad.`
            : `Interés directo de franquicia Partner tras tu rendimiento (OVR ${ovr} · Hype ${player.hype}).`,
        expiresInSteps: 3
      });
    });
  }

  // 2. Open / Visitor / GC offers (especially strong alternatives if still in Open or looking for a fresh roster)
  const openCandidates = OPEN_CIRCUIT_CLUBS.filter(
    (c) => c.name !== club.name && (c.territory === player.territory || ovr >= 78)
  )
    .sort(() => Math.random() - 0.5)
    .slice(0, isEmergency ? 2 : 1);

  openCandidates.forEach((seed, idx) => {
    const res = checkResidencyCompliance(player.territory, seed.territory, seed.baseImports);
    const isVisitor = seed.tier === "VISITOR_CN";
    offers.push({
      id: `OFF-O-${seed.code}-${Date.now().toString(36)}-${idx}`,
      clubName: seed.name,
      clubCode: seed.code,
      clubColor: seed.color,
      territory: seed.territory,
      subregionId: seed.subregionId,
      tier: seed.tier,
      clubOvr: seed.baseOvr,
      annualSalary: isVisitor ? Math.round(28000 * brandMult) : 0,
      contractType: isVisitor ? "VISITOR" : "OPEN_SPLIT",
      contractYears: 1,
      rosterRole: ovr >= seed.baseOvr ? "STAR" : "STARTER",
      isEmergency,
      residencyOk: res.ok,
      residencyNote: res.note,
      reason: isVisitor
        ? "Plaza Visitor de VCT China con estipendio base y acceso directo a Kickoff/Cups CN."
        : "Proyecto ambicioso del circuito abierto: reparto equitativo de bonos LAN ($100k/$200k/$400k).",
      expiresInSteps: 3
    });
  });

  return offers;
}

export function createInitialPhaseLog(
  startingTier: LegendClubTier
): Record<LegendPhaseId, LegendPhaseOutcome> {
  const isPartnerOrVisitor = startingTier === "PARTNER" || startingTier === "VISITOR_CN";
  return {
    OQ1: {
      phase: "OQ1",
      status: isPartnerOrVisitor ? "SKIPPED" : "ACTIVE",
      note: isPartnerOrVisitor ? "Pase directo al Kickoff LAN" : "En juego · Clasificatorio #1"
    },
    OQ2: {
      phase: "OQ2",
      status: isPartnerOrVisitor ? "SKIPPED" : "PENDING",
      note: isPartnerOrVisitor ? "No requerido" : "Segunda oportunidad pre-temporada"
    },
    QUAL_PLAYOFFS: {
      phase: "QUAL_PLAYOFFS",
      status: isPartnerOrVisitor ? "SKIPPED" : "PENDING",
      note: isPartnerOrVisitor ? "No requerido" : "Llave final por cupo LAN ($100k)"
    },
    KICKOFF: {
      phase: "KICKOFF",
      status: isPartnerOrVisitor ? "ACTIVE" : "PENDING",
      note: isPartnerOrVisitor ? "Invitado directo a Kickoff LAN" : "Requiere clasificar vía OQ"
    },
    MASTERS_1: { phase: "MASTERS_1", status: "PENDING", note: "Top 3 Kickoff clasifica a Seúl" },
    PLAYINS_C1: {
      phase: "PLAYINS_C1",
      status: "PENDING",
      note: "Partners sin Masters + ganadores Open"
    },
    CUP_1: { phase: "CUP_1", status: "PENDING", note: "Torneo LAN Regional · Top 3 a Valencia" },
    MASTERS_2: { phase: "MASTERS_2", status: "PENDING", note: "Top 3 Cup 1 clasifica a Valencia" },
    PLAYINS_C2: {
      phase: "PLAYINS_C2",
      status: "PENDING",
      note: "Partners sin Masters 2 + retadores Open"
    },
    CUP_2: { phase: "CUP_2", status: "PENDING", note: "Top 2 + Championship Points a Champions" },
    CHAMPIONS: { phase: "CHAMPIONS", status: "PENDING", note: "Mundial VCT 2027 en Austin" },
    OFFSEASON: { phase: "OFFSEASON", status: "PENDING", note: "Cierre de año y Roster Mania" }
  };
}

export function evaluateLegendAchievements(career: LegendCareerState): string[] {
  const unlocked = new Set(career.achievements || []);
  const newlyUnlocked: string[] = [];
  const add = (id: string) => {
    if (!unlocked.has(id)) {
      unlocked.add(id);
      newlyUnlocked.push(id);
    }
  };

  const ovr = calcLegendOvr(career.player);
  if (career.phaseLog.OQ1.status === "QUALIFIED" || career.phaseLog.OQ2.status === "QUALIFIED" || career.player.careerWins >= 1) {
    add("first_oq_win");
  }
  if (career.openPayoutsEarned.kickoffOrCup) add("hundred_k_club");
  if (career.club.tier === "PARTNER") add("partner_contract");
  if (
    career.phaseLog.PLAYINS_C1.status === "QUALIFIED" ||
    career.phaseLog.PLAYINS_C2.status === "QUALIFIED"
  ) {
    add("playin_survivor");
  }
  if (
    career.phase === "MASTERS_1" ||
    career.phase === "MASTERS_2" ||
    career.phaseLog.MASTERS_1.status === "CHAMPION" ||
    career.phaseLog.MASTERS_1.status === "ELIMINATED" ||
    career.phaseLog.MASTERS_2.status === "CHAMPION" ||
    career.phaseLog.MASTERS_2.status === "ELIMINATED"
  ) {
    add("masters_debut");
  }
  if (career.trophies.some((t) => t.tier === "MASTERS")) add("masters_champ");
  if (career.trophies.some((t) => t.tier === "CHAMPIONS")) add("world_champ");
  if (career.player.careerMvps >= 5) add("mvp_collector");
  if (ovr >= 90) add("ovr_90_club");
  if (career.player._hushMastery >= 1.0) add("hush_master");

  career.achievements = Array.from(unlocked);
  return newlyUnlocked;
}

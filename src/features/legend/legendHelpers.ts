import {
  AGENTS,
  PLAYER_AGENTS,
  ROLE_DEFAULT_AGENTS,
  filterOutExcludedPlayer,
  formatRegionalVenueTag,
  formatTournamentVenueBanner,
  getDeterministicPlayerAge,
  getPrimaryRoleFromStr,
  getRegionalVenue,
  getSeasonVenues,
  getStablePlayerId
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

export function getPhaseMeta(
  phase: LegendPhaseId,
  season?: number,
  territory?: Region
) {
  const base = VCT_2027_PHASES.find((p) => p.id === phase) || VCT_2027_PHASES[0];
  if (!season) {
    return { ...base, venueLabel: undefined as string | undefined };
  }
  const venues = getSeasonVenues(season);
  const regStudio = territory ? getRegionalVenue(territory) : null;

  if (phase === "MASTERS_1") {
    const v = venues.masters1;
    return {
      ...base,
      label: `VCT Masters ${v.city}`,
      desc: `Primer gran LAN internacional en ${v.arena} (${v.city}, ${v.country}). $200,000 garantizados para equipos Open.`,
      venueLabel: formatTournamentVenueBanner("MASTERS_1", season)
    };
  }
  if (phase === "MASTERS_2") {
    const v = venues.masters2;
    return {
      ...base,
      label: `VCT Masters ${v.city}`,
      desc: `Segundo Masters internacional en ${v.arena} (${v.city}, ${v.country}) con puntos decisivos hacia Champions.`,
      venueLabel: formatTournamentVenueBanner("MASTERS_2", season)
    };
  }
  if (phase === "CHAMPIONS") {
    const v = venues.champions;
    return {
      ...base,
      label: `VALORANT Champions ${v.city}`,
      desc: `Campeonato Mundial ${season} en ${v.arena} (${v.city}, ${v.country}). $400,000 garantizados para equipos Open.`,
      venueLabel: formatTournamentVenueBanner("CHAMPIONS", season)
    };
  }
  if (phase === "KICKOFF" && regStudio && territory) {
    return {
      ...base,
      desc: `12 equipos en ${regStudio.arena} (${regStudio.city}). Top 3 a Masters ${venues.masters1.city}; el resto cae a Play-Ins.`,
      venueLabel: formatRegionalVenueTag(territory)
    };
  }
  if (phase === "CUP_1" && regStudio && territory) {
    return {
      ...base,
      desc: `Torneo LAN regional en ${regStudio.arena} (${regStudio.city}). Top 3 clasifica a Masters ${venues.masters2.city}.`,
      venueLabel: formatRegionalVenueTag(territory)
    };
  }
  if (phase === "CUP_2" && regStudio && territory) {
    return {
      ...base,
      desc: `Torneo final regional en ${regStudio.arena} (${regStudio.city}): Top 2 + líderes de CP clasifican a Champions ${venues.champions.city}.`,
      venueLabel: formatRegionalVenueTag(territory)
    };
  }
  return { ...base, venueLabel: territory ? formatRegionalVenueTag(territory) : undefined };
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
  excludeName?: string,
  excludeId?: string | null
): LegendTeammate[] {
  const filtered = filterOutExcludedPlayer(rawPlayers, excludeId, excludeName);
  const mapped: LegendTeammate[] = filtered.map((p, idx) => {
    const prim = getPrimaryRoleFromStr(p.r);
    const sig = Array.isArray(p._agentPool) && p._agentPool.length
      ? [...p._agentPool]
      : PLAYER_AGENTS[p.n]?.length
        ? [...PLAYER_AGENTS[p.n]]
        : (ROLE_DEFAULT_AGENTS[prim] || ROLE_DEFAULT_AGENTS.Flex).slice(0, 4);
    return {
      ...p,
      id: getStablePlayerId(p, false),
      _agentPool: sig,
      age: getDeterministicPlayerAge(p),
      isResident: idx < 4 || clubTerritory === "CHINA"
    };
  });
  // Sort starters first, keeping 6th/7th men cleanly at the end of the roster
  return mapped.sort((a, b) => (a.sub ? 1 : 0) - (b.sub ? 1 : 0));
}

/**
 * When signing onto a Partner club (e.g. from Free Agency or a transfer),
 * excludes the user by stable playerId/name and moves the displaced starter
 * (matching primary role or lowest OVR) to 6th man (sub: 1) so no player vanishes
 * and there are never duplicate starters.
 */
export function assignPartnerClubTeammatesForTransfer(
  rawPlayers: Player[],
  clubTerritory: Region,
  userRole: RoleName,
  excludeName?: string,
  excludeId?: string | null
): LegendTeammate[] {
  const mates = cloneDbRosterIsolated(rawPlayers, clubTerritory, excludeName, excludeId);
  const activeStarters = mates.filter((m) => !m.sub);
  if (activeStarters.length > 4) {
    // Displace the weakest same-role starter first, otherwise the weakest overall starter
    const sameRole = activeStarters.filter((m) => getPrimaryRoleFromStr(m.r) === userRole);
    const pool = sameRole.length > 0 ? sameRole : activeStarters;
    const displaced = [...pool].sort((a, b) => calcLegendOvr(a) - calcLegendOvr(b))[0];
    if (displaced) {
      displaced.sub = 1;
    }
  }
  return mates.sort((a, b) => (a.sub ? 1 : 0) - (b.sub ? 1 : 0));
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

  // Investments give subtle, real in-match performance boosts
  const setupCons = player.investments.setup || 0;
  const physioCons = player.investments.physiotherapist || 0;
  const lifestyleConf = player.investments.lifestyle || 0;
  const rankedFormBuff = career.streaming?.rankedFormBuff || 0;

  const moraleMod = ((player.morale - 75) / 100) * 0.08;
  const fatiguePen = player.fatigue > 55 ? -((player.fatigue - 55) / 45) * 0.055 : 0;
  const userMgrMod = clamp(moraleMod + fatiguePen, -0.075, 0.055);

  const userPlayerForMatch: Player = {
    id: player.id || career.realPlayerId,
    n: player.username,
    r: buildPlayerRoleString(player.role, player.secondaryRole),
    aim: clamp(player.aim + focusAim + rankedFormBuff, 50, 99),
    fd: clamp(player.fd + focusFd, 50, 99),
    clutch: clamp(player.clutch + focusClu, 50, 99),
    entry: clamp(player.entry + focusEnt, 50, 99),
    util: clamp(player.util + focusUti, 50, 99),
    igl: clamp(player.igl + focusIgl, 50, 99),
    conf: clamp(player.conf + focusCnf + lifestyleConf + rankedFormBuff, 50, 99),
    cons: clamp(player.cons + focusCns + setupCons + physioCons, 50, 99),
    pot: player.pot,
    sub: 0,
    _mgrMod: userMgrMod,
    _hushMastery: player._hushMastery,
    _agentPool: [...player._agentPool]
  };

  // Prefer non-sub starters first; top up with 6th man only if fewer than 4 non-sub teammates exist
  const startersFirst = [
    ...club.teammates.filter((m) => !m.sub),
    ...club.teammates.filter((m) => m.sub)
  ];
  const fourMates: Player[] = startersFirst.slice(0, 4).map((m) => ({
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
    const excludedId = career.realPlayerId || player.id;
    const isolated = cloneDbRosterIsolated(dbTeams[name] || [], meta.reg, player.username, excludedId);
    const active = [
      ...isolated.filter((p) => !p.sub),
      ...isolated.filter((p) => p.sub)
    ].slice(0, 5);
    // If removing the user (e.g. if user transferred away from their original 5-man club)
    // leaves 4 players, promote a deterministic academy fill-in so every match is 5v5 with 0 clones.
    while (active.length < 5) {
      const idx = active.length;
      const fillRole: RoleName = (["Flex", "Iniciador", "Controlador", "Centinela", "Duelista"] as RoleName[])[idx % 5];
      active.push({
        id: `fill_${meta.code.toLowerCase()}_${idx}`,
        n: `${meta.code}Sub${idx + 1}`,
        r: fillRole,
        aim: 80,
        fd: 79,
        clutch: 80,
        entry: 79,
        util: 81,
        igl: 70,
        conf: 79,
        cons: 80,
        pot: 84,
        sub: 0,
        age: 19,
        isResident: true,
        _agentPool: (ROLE_DEFAULT_AGENTS[fillRole] || ROLE_DEFAULT_AGENTS.Flex).slice(0, 4)
      });
    }
    const players: Player[] = active.map((p) => ({ ...p, sub: 0 }));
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
    const venues = getSeasonVenues(career.season);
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
          ? `Ganar clasifica a Masters ${venues.masters1.city} · Perder te manda a Play-Ins de Cup 1`
          : phase === "CUP_1"
            ? `Ganar clasifica a Masters ${venues.masters2.city} · Perder te manda a Play-Ins de Cup 2`
            : `Ganar clasifica a VALORANT Champions ${venues.champions.city}`;
      format = 3;
      isQualificationMatch = true;
    } else {
      stageLabel = `${tName} · Gran Final Regional`;
      stakesLabel = "Título Regional + Máximos Championship Points";
      format = 5;
      isFinal = true;
    }
  } else if (phase === "MASTERS_1" || phase === "MASTERS_2") {
    const venues = getSeasonVenues(career.season);
    const mv = phase === "MASTERS_1" ? venues.masters1 : venues.masters2;
    const city = mv.city;
    opp = pickPartnerOpp();
    if (phaseMatchIndex === 0) {
      stageLabel = `VCT Masters ${city} · Playoffs`;
      stakesLabel = `Top 4 Internacional en ${mv.arena} + Championship Points`;
      format = 3;
    } else if (phaseMatchIndex === 1) {
      stageLabel = `VCT Masters ${city} · Semifinal`;
      stakesLabel = `Pase a la Gran Final en ${mv.arena}`;
      format = 3;
    } else {
      stageLabel = `VCT Masters ${city} · Gran Final`;
      stakesLabel = `Trofeo VCT Masters ${city} + Bono de Campeón`;
      format = 5;
      isFinal = true;
    }
  } else if (phase === "CHAMPIONS") {
    const cv = getSeasonVenues(career.season).champions;
    opp = pickPartnerOpp();
    if (phaseMatchIndex === 0) {
      stageLabel = `VALORANT Champions ${cv.city} · Cuartos de Final`;
      stakesLabel = `Eliminatoria mundial en ${cv.arena} hacia el Top 4`;
      format = 3;
      isElimination = true;
    } else if (phaseMatchIndex === 1) {
      stageLabel = `VALORANT Champions ${cv.city} · Semifinal Mundial`;
      stakesLabel = `Pase a la Gran Final en ${cv.arena}`;
      format = 3;
      isElimination = true;
    } else {
      stageLabel = `VALORANT Champions ${cv.city} · Gran Final Mundial`;
      stakesLabel = `Campeonato Mundial de VALORANT ${career.season} · ${cv.arena}`;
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
  season: number,
  clubTerritory?: Region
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

  const phaseMeta = getPhaseMeta(fixture.phase, season, clubTerritory || fixture.opponentTerritory);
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
    venueLabel: phaseMeta.venueLabel,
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

interface LivePlayBlueprint {
  id: string;
  label: string;
  description: string;
  statKey: LegendStatKey;
  baseOffset: number;
  riskLabel: "SEGURO" | "EQUILIBRADO" | "ALTO RIESGO";
  shortTag: string;
  statGate: TacticalDirective["statGate"];
  radarHint: TacticalDirective["radarHint"];
  modifiers: TacticalDirective["modifiers"];
  hypeOnWin: number;
  trustOnWin: number;
  successLines: (name: string, map: string, score: string) => string[];
  failLines: (name: string, map: string, score: string) => string[];
}

const LIVE_PLAY_CATALOG: LivePlayBlueprint[] = [
  {
    id: "aggro_duel",
    label: "Buscar duelo de apertura agresivo",
    description: "Adelántate en el primer segundo para cazar al rival y abrir ventaja numérica 5v4.",
    statKey: "fd",
    baseOffset: -4,
    riskLabel: "ALTO RIESGO",
    shortTag: "FIRST BLOOD",
    statGate: "MIC",
    radarHint: "fast_exec",
    modifiers: { openingMult: 1.11, midRoundMult: 1.03, clutchBonus: 0.04 },
    hypeOnWin: 5,
    trustOnWin: 2,
    successLines: (n, m, sc) => [
      `¡Cabeza limpia de ${n}! Su duelo de apertura en ${m} (${sc}) dejó al rival sin control del mapa desde el segundo 5.`,
      `${n} salió sin miedo a buscar la primera sangre en ${m} y encendió la cabina con un 5v4 inmediato.`,
      `Disparo quirúrgico de ${n} en la apertura de ${m}: rompió el setup rival y arrastró al equipo hacia el control total.`
    ],
    failLines: (n, m) => [
      `El rival esperaba el peek adelantado de ${n} en ${m} con fuego cruzado y castigó la salida.`,
      `${n} forzó el duelo inicial en ${m}, pero un flash defensivo perfecto frenó su avance.`
    ]
  },
  {
    id: "op_off_angle",
    label: "Mantener off-angle quirúrgico con mira fría",
    description: "Espera en una posición inesperada para castigar el primer asomo y retirarte ileso.",
    statKey: "aim",
    baseOffset: -2,
    riskLabel: "ALTO RIESGO",
    shortTag: "AIM CLINIC",
    statGate: "MIC",
    radarHint: "default",
    modifiers: { openingMult: 1.09, midRoundMult: 1.04, clutchBonus: 0.05 },
    hypeOnWin: 4,
    trustOnWin: 2,
    successLines: (n, m, sc) => [
      `¡Qué reflejos de ${n}! Desde un off-angle imposible en ${m} (${sc}), borró a dos rivales antes de que pudieran tradear.`,
      `${n} congeló el ángulo clave en ${m} y dio una lección de crosshair placement que obligó al rival a rotar.`,
      `Doble baja limpia desde el off-angle: ${n} convirtió su zona de ${m} en un muro infranqueable.`
    ],
    failLines: (n, m) => [
      `Un dron de reconocimiento delató el off-angle de ${n} en ${m} y le obligó a ceder posición bajo presión.`,
      `El rival limpió el ángulo exacto de ${n} en ${m} con utilidad milimétrica.`
    ]
  },
  {
    id: "fast_exec_entry",
    label: "Liderar entrada explosiva al site (Fast Exec)",
    description: "Rompe la defensa con velocidad máxima detrás de los flashes para plantar rápido.",
    statKey: "entry",
    baseOffset: -3,
    riskLabel: "ALTO RIESGO",
    shortTag: "FAST EXEC",
    statGate: "MIC",
    radarHint: "fast_exec",
    modifiers: { openingMult: 1.1, midRoundMult: 1.04, clutchBonus: 0.03 },
    hypeOnWin: 5,
    trustOnWin: 3,
    successLines: (n, m, sc) => [
      `¡Explosión total en ${m} (${sc})! ${n} voló dentro del site, atrajo todas las miras y dejó la spike plantada en 25 segundos.`,
      `${n} destrozó la primera línea defensiva en ${m} con una entrada feroz que desarmó las rotaciones rivales.`,
      `Ritmo imparable de ${n}: tomó espacio al fondo del site en ${m} y habilitó el trade perfecto para todo su quinteto.`
    ],
    failLines: (n, m) => [
      `Los humos y molotovs defensivos cortaron la entrada rápida de ${n} en ${m}, dejando aislado al equipo.`,
      `La defensa acumuló tres jugadores justo en el site elegido por ${n} en ${m} y frenó el exec.`
    ]
  },
  {
    id: "smart_util_clutch",
    label: "Aguantar con utilidad y jugar al clutch",
    description: "Frena la ejecución con habilidades escalonadas y guarda recursos para cerrar la ronda.",
    statKey: "clutch",
    baseOffset: 6,
    riskLabel: "SEGURO",
    shortTag: "CLUTCH",
    statGate: "ADP",
    radarHint: "stack_retake",
    modifiers: { openingMult: 1.02, midRoundMult: 1.05, clutchBonus: 0.14 },
    hypeOnWin: 3,
    trustOnWin: 3,
    successLines: (n, m, sc) => [
      `Sangre helada de ${n} en ${m} (${sc}): quemó el reloj con utilidad perfecta y sentenció el cierre sin despeinarse.`,
      `¡Clutch de manual! ${n} aisló cada 1v1 en el post-plant de ${m} y silenció la jugada rival.`,
      `${n} dosificó cada habilidad en ${m} hasta dejar al rival sin tiempo para desactivar.`
    ],
    failLines: (n, m) => [
      `El rival presionó en pareja sobre ${n} en ${m} antes de que pudiera resetear su utilidad.`,
      `Faltó un segundo en el timing de cierre de ${n} en ${m}; el rival forzó el defuse a medias y salió vivo.`
    ]
  },
  {
    id: "util_stall_anchor",
    label: "Bloquear el site con combo de utilidad defensiva",
    description: "Corta la visión rival con humos, stuns y zonas de daño para dar tiempo a tus rotaciones.",
    statKey: "util",
    baseOffset: 6,
    riskLabel: "SEGURO",
    shortTag: "LOCKDOWN",
    statGate: "DISC",
    radarHint: "stack_retake",
    modifiers: { openingMult: 1.03, midRoundMult: 1.06, clutchBonus: 0.08 },
    hypeOnWin: 2,
    trustOnWin: 4,
    successLines: (n, m, sc) => [
      `Cerrojo táctico de ${n} en ${m} (${sc}): su secuencia de utilidad ahogó el ataque y regaló un retake comodísimo.`,
      `Protocolo de escuela de ${n}: frenó en seco a cinco rivales en la entrada de ${m} hasta que llegaron los refuerzos.`,
      `El coach aplaude desde atrás: ${n} ejecutó un combo de utilidad limpio que neutralizó todo el push en ${m}.`
    ],
    failLines: (n, m) => [
      `El ataque rival baiteó la utilidad temprana de ${n} en ${m} y volvió a golpear 20 segundos después sin recursos.`,
      `Una contra-flash perfecta rompió el anclaje de ${n} en ${m} antes de que llegaran las rotaciones.`
    ]
  },
  {
    id: "midround_call",
    label: "Llamar fake y rotación rápida (Mid-Round)",
    description: "Toma el micrófono en comms para vender ruido en un extremo y golpear el site vacío.",
    statKey: "igl",
    baseOffset: 1,
    riskLabel: "EQUILIBRADO",
    shortTag: "MID-ROUND",
    statGate: "MAC",
    radarHint: "slow_control",
    modifiers: { openingMult: 1.03, midRoundMult: 1.09, clutchBonus: 0.05, suppressEnemyMvp: 0.08 },
    hypeOnWin: 3,
    trustOnWin: 5,
    successLines: (n, m, sc) => [
      `¡Lectura de genio de ${n}! El fake en ${m} (${sc}) movió a toda la defensa y dejó el otro site completamente regalado.`,
      `${n} tomó la voz en comms y bailó al IGL rival en ${m}: rotación limpia y spike plantada sin perder un solo jugador.`,
      `Llamada magistral de ${n}: detectó el stack rival en ${m} y giró a todo el equipo en el segundo exacto.`
    ],
    failLines: (n, m) => [
      `El ancla rival no compró el fake de ${n} en ${m} y mantuvo la guardia firme en el site opuesto.`,
      `La rotación tardía llamada por ${n} en ${m} se topó con un lurker enemigo cortando el medio.`
    ]
  },
  {
    id: "lurk_flank_timing",
    label: "Cortar rotaciones con lurk silencioso",
    description: "Despréndete del grupo para castigar la espalda rival cuando intenten rotar rápido.",
    statKey: "cons",
    baseOffset: 2,
    riskLabel: "EQUILIBRADO",
    shortTag: "LURK",
    statGate: "ADP",
    radarHint: "slow_control",
    modifiers: { openingMult: 1.02, midRoundMult: 1.08, clutchBonus: 0.07 },
    hypeOnWin: 4,
    trustOnWin: 3,
    successLines: (n, m, sc) => [
      `¡Timing letal de ${n} en ${m} (${sc})! Apareció por la espalda en medio de la rotación y cazó dos bajas gratuitas.`,
      `Invisible en el minimapa: el lurk paciente de ${n} sembró paranoia total en las líneas rivales de ${m}.`,
      `${n} esperó el segundo exacto en ${m}, cortó al soporte enemigo y dejó abierto el camino al site.`
    ],
    failLines: (n, m) => [
      `Un cable trampa o centinela reveló el lurk de ${n} en ${m} y le dejó sin salida.`,
      `El equipo rival no rotó como esperaba ${n} en ${m}, dejando al quinteto en desventaja en el site principal.`
    ]
  },
  {
    id: "double_swing_trade",
    label: "Coordinar double-swing y trade disciplinado",
    description: "Pégate a tu compañero para asegurar el intercambio instantáneo y no regalar bajas gratis.",
    statKey: "cons",
    baseOffset: 5,
    riskLabel: "SEGURO",
    shortTag: "TRADE",
    statGate: "DISC",
    radarHint: "default",
    modifiers: { openingMult: 1.05, midRoundMult: 1.06, clutchBonus: 0.05 },
    hypeOnWin: 2,
    trustOnWin: 4,
    successLines: (n, m, sc) => [
      `Sincronía perfecta de ${n} en ${m} (${sc}): cada contacto tuvo trade inmediato y el equipo cerró la ronda sin fisuras.`,
      `${n} impuso disciplina de manual en ${m}, coordinando un double-swing limpio que desactivó a la estrella rival.`,
      `Valorant colectivo puro: ${n} jugó pegado a su dupla en ${m} y no concedió ni un solo duelo aislado.`
    ],
    failLines: (n, m) => [
      `Un spray transfer brutal del rival castigó el double-swing coordinado por ${n} en ${m}.`,
      `Un humo oportuno separó la dupla de ${n} en ${m} y rompió el timing del trade.`
    ]
  },
  {
    id: "anti_strat_read",
    label: "Aplicar anti-strat contra la estrella rival",
    description: "Usa lo estudiado en VODs para anular la jugada favorita del mejor jugador enemigo.",
    statKey: "igl",
    baseOffset: 2,
    riskLabel: "EQUILIBRADO",
    shortTag: "ANTI-STRAT",
    statGate: "MAC",
    radarHint: "stack_retake",
    modifiers: { openingMult: 1.04, midRoundMult: 1.07, suppressEnemyMvp: 0.14 },
    hypeOnWin: 3,
    trustOnWin: 5,
    successLines: (n, m, sc) => [
      `¡Les leyó la libreta! El anti-strat de ${n} en ${m} (${sc}) secó por completo a la estrella rival durante varias rondas.`,
      `Horas de VOD pagadas con creces: ${n} anticipó la rutina enemiga en ${m} y les desarmó el ataque antes del plant.`,
      `${n} cantó la jugada exacta del rival en ${m}; emboscada limpia y golpe psicológico directo.`
    ],
    failLines: (n, m) => [
      `El rival cambió su libreta justo en esa ronda de ${m} y sorprendió la lectura de ${n}.`,
      `La estrella rival improvisó fuera de guion en ${m} y rompió el anti-strat preparado por ${n}.`
    ]
  },
  {
    id: "lan_momentum_rally",
    label: "Encender la cabina y pedir la jugada decisiva",
    description: "Sube la voz en comms, contagia confianza al quinteto y asume el protagonismo bajo presión.",
    statKey: "conf",
    baseOffset: 1,
    riskLabel: "EQUILIBRADO",
    shortTag: "MOMENTUM",
    statGate: "ADP",
    radarHint: "fast_exec",
    modifiers: { openingMult: 1.06, midRoundMult: 1.06, clutchBonus: 0.08 },
    hypeOnWin: 5,
    trustOnWin: 3,
    successLines: (n, m, sc) => [
      `¡Aura de superestrella! ${n} levantó al equipo en ${m} (${sc}), rugió en la cabina y el rival sintió el peso del escenario.`,
      `La confianza de ${n} contagió a todo el roster en ${m}: jugaron sueltos, agresivos y arrollaron las siguientes rondas.`,
      `${n} pidió responsabilidad en el momento más tenso de ${m} y respondió con temple de campeón.`
    ],
    failLines: (n, m) => [
      `El exceso de ímpetu pasó factura: el rival enfrió el impulso de ${n} en ${m} con rondas lentas y pacientes.`,
      `Pese a la energía de ${n} en ${m}, un par de duelos cerrados cayeron del lado rival.`
    ]
  },
  {
    id: "postplant_lineup",
    label: "Preparar post-plant con lineups y control de tiempo",
    description: "Asegura una posición retrasada segura para denegar el defuse sin regalar duelos.",
    statKey: "util",
    baseOffset: 5,
    riskLabel: "SEGURO",
    shortTag: "POST-PLANT",
    statGate: "DISC",
    radarHint: "slow_control",
    modifiers: { openingMult: 1.02, midRoundMult: 1.06, clutchBonus: 0.11 },
    hypeOnWin: 2,
    trustOnWin: 4,
    successLines: (n, m, sc) => [
      `Lineup milimétrico de ${n} en ${m} (${sc}): obligó al rival a soltar la spike y aseguró la ronda sin arriesgar un rifle.`,
      `Post-plant de relojero: ${n} jugó con el cronómetro en ${m} y frustró el retake enemigo de principio a fin.`,
      `Cero errores de ${n} tras plantar en ${m}: utilidad exacta sobre la bomba y punto al bolsillo.`
    ],
    failLines: (n, m) => [
      `Un defensor flanqueó la posición de lineup de ${n} en ${m} y lo cazó con la habilidad en la mano.`,
      `El rival asumió el daño y pegó el defuse a la mitad frente al setup de ${n} en ${m}.`
    ]
  },
  {
    id: "thrifty_ambush",
    label: "Preparar emboscada a corta distancia (Stack Sorpresa)",
    description: "Rompe la economía rival escondiendo armas de corto alcance en un ángulo cerrado.",
    statKey: "conf",
    baseOffset: -3,
    riskLabel: "ALTO RIESGO",
    shortTag: "EMBOSCADA",
    statGate: "MIC",
    radarHint: "stack_retake",
    modifiers: { openingMult: 1.1, midRoundMult: 1.03, clutchBonus: 0.06 },
    hypeOnWin: 6,
    trustOnWin: 2,
    successLines: (n, m, sc) => [
      `¡CAOS TOTAL EN ${m.toUpperCase()} (${sc})! La emboscada ideada por ${n} robó dos rifles y destrozó la economía rival.`,
      `${n} tendió una trampa letal a corta distancia en ${m}: el estadio explotó con una ronda robada de película.`,
      `Lectura valiente de ${n} en ${m}: la emboscada rompió el ritmo rival y cambió por completo la inercia del mapa.`
    ],
    failLines: (n, m) => [
      `El rival limpió la esquina con granada antes de entrar y desactivó la emboscada de ${n} en ${m}.`,
      `El ataque eligió el site opuesto al stack de ${n} en ${m}, dejando un retake muy cuesta arriba.`
    ]
  }
];

export function generateLivePlayerDecision(
  match: MatchResult,
  mapIndex: number,
  roundNumber: number,
  player: LegendPlayerState,
  _userTeamIdx: 0 | 1,
  scoreUser: number,
  scoreOpp: number
): LegendDecisionPrompt {
  const isHalfPivot = roundNumber >= 9 && roundNumber <= 13;
  const isCrunch = scoreUser >= 10 || scoreOpp >= 10;
  const isTrailing = scoreOpp - scoreUser >= 2;
  const isLeading = scoreUser - scoreOpp >= 2;

  const titlesAndSituations = isCrunch
    ? [
        {
          title: "Clímax de Mapa · Presión Máxima",
          situation: `Ronda crítica ${scoreUser}-${scoreOpp} en ${match.mapName}. Una lectura tuya puede quebrar la economía rival o cerrar el mapa.`
        },
        {
          title: "Rondas de Cierre · Momento Decisivo",
          situation: `Marcador al límite (${scoreUser}-${scoreOpp}) en ${match.mapName}. El rival duda en el veto de utilidades y tu equipo te busca en comms.`
        }
      ]
    : isHalfPivot
      ? [
          {
            title: "Ajuste de Mitad · Cambio de Ritmo",
            situation: `Ronda ${roundNumber} (${scoreUser}-${scoreOpp}) en ${match.mapName}. El rival empezó a leer el plan inicial y tienes margen para sorprender.`
          },
          {
            title: "Pausa Táctica · Lectura de Servidor",
            situation: `Tramo clave en ${match.mapName} (${scoreUser}-${scoreOpp}). El coach abre el micrófono para que propongas el ajuste de las próximas rondas.`
          }
        ]
      : isTrailing
        ? [
            {
              title: "Operación Remontada · Cortar la Racha",
              situation: `Abajo ${scoreUser}-${scoreOpp} en ${match.mapName}. Necesitas una chispa táctica o mecánica para frenar el impulso rival.`
            }
          ]
        : isLeading
          ? [
              {
                title: "Asegurar Ventaja · Golpe Psicológico",
                situation: `Arriba ${scoreUser}-${scoreOpp} en ${match.mapName}. Si aciertas esta lectura puedes sentenciar la mitad y vaciar su economía.`
              }
            ]
          : [
              {
                title: "Ronda Bisagra · Momento Leyenda",
                situation: `Marcador ${scoreUser}-${scoreOpp} en ${match.mapName}. El rival prepara una ejecución pesada hacia tu zona y el equipo espera tu respuesta.`
              }
            ];

  const header = titlesAndSituations[Math.floor(Math.random() * titlesAndSituations.length)];

  const chanceFrom = (statVal: number, baseOffset: number) =>
    clamp(Math.round(37 + (statVal - 68) * 1.85 + baseOffset), 32, 92);

  // Pick 4 distinct plays balancing risk profiles: 1 ALTO RIESGO, 1 SEGURO, 1 EQUILIBRADO + 1 contextual wildcard!
  const shuffle = <T,>(arr: T[]): T[] => [...arr].sort(() => Math.random() - 0.5);
  const highRiskPool = shuffle(LIVE_PLAY_CATALOG.filter((b) => b.riskLabel === "ALTO RIESGO"));
  const safePool = shuffle(LIVE_PLAY_CATALOG.filter((b) => b.riskLabel === "SEGURO"));
  const balancedPool = shuffle(LIVE_PLAY_CATALOG.filter((b) => b.riskLabel === "EQUILIBRADO"));

  const selectedBlueprints: LivePlayBlueprint[] = [
    highRiskPool[0],
    safePool[0],
    balancedPool[0]
  ];
  const remainingPool = shuffle(
    LIVE_PLAY_CATALOG.filter((b) => !selectedBlueprints.some((s) => s.id === b.id))
  );
  if (remainingPool[0]) selectedBlueprints.push(remainingPool[0]);

  const options: LegendDecisionOption[] = shuffle(selectedBlueprints).map((bp) => {
    const statValue = player[bp.statKey];
    return {
      id: bp.id,
      label: bp.label,
      description: bp.description,
      statKey: bp.statKey,
      statValue,
      successChance: chanceFrom(statValue, bp.baseOffset),
      riskLabel: bp.riskLabel
    };
  });

  return {
    id: `DEC-${mapIndex}-${roundNumber}-${Date.now().toString(36)}`,
    mapIndex,
    mapName: match.mapName,
    roundNumber,
    scoreUser,
    scoreOpp,
    title: header.title,
    situation: header.situation,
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
  const chosen = prompt.options.find((o) => o.id === optionId) || prompt.options[0];
  const bp = LIVE_PLAY_CATALOG.find((b) => b.id === chosen.id) || LIVE_PLAY_CATALOG[0];
  const roll = Math.random() * 100;
  const success = roll <= chosen.successChance;
  const mapLabel = prompt.mapName || `Mapa ${prompt.mapIndex + 1}`;
  const scoreLabel = `${prompt.scoreUser}-${prompt.scoreOpp}`;

  if (success) {
    const lines = bp.successLines(player.username, mapLabel, scoreLabel);
    const narrative = lines[Math.floor(Math.random() * lines.length)];
    const riskLevel: TacticalDirective["risk"] =
      bp.riskLabel === "ALTO RIESGO" ? "alto" : bp.riskLabel === "EQUILIBRADO" ? "medio" : "bajo";

    const directive: TacticalDirective = {
      id: `legend_ok_${chosen.id}`,
      title: `Jugada Leyenda de ${player.username}: ${chosen.label}`,
      shortTag: bp.shortTag,
      statGate: bp.statGate,
      statValue: chosen.statValue,
      tierRequired: "tactical",
      risk: riskLevel,
      durationRounds: bp.riskLabel === "ALTO RIESGO" ? 3 : 4,
      summary: `Ejecución exitosa (${chosen.statKey.toUpperCase()} ${chosen.statValue}) que dispara el momentum del equipo.`,
      radarHint: bp.radarHint,
      modifiers: { ...bp.modifiers }
    };
    return {
      success: true,
      optionLabel: chosen.label,
      directive,
      narrative,
      ratingBonus: bp.riskLabel === "ALTO RIESGO" ? 0.1 : 0.07,
      coachTrustDelta: bp.trustOnWin,
      hypeDelta: bp.hypeOnWin
    };
  }

  const failLines = bp.failLines(player.username, mapLabel, scoreLabel);
  const narrative = failLines[Math.floor(Math.random() * failLines.length)];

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
    narrative,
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

/**
 * Generates 3–5 immediate calibrated pre-Kickoff offers for a real Free Agent
 * starting a Legend Mode career (prioritizing same-region Partners, international
 * Partner contenders if OVR >= 85, and a top Open/Visitor project).
 */
export function generateInitialRealFreeAgentOffers(
  career: LegendCareerState,
  dbTeams: Record<string, Player[]>,
  dbCoaches: Record<string, Coach>,
  dbMeta: Record<string, TeamMeta>
): LegendContractOffer[] {
  const { player } = career;
  const ovr = calcLegendOvr(player);
  const offers: LegendContractOffer[] = [];
  const usedClubs = new Set<string>();

  const allPartners = Object.keys(dbTeams);
  const scoreClubFit = (cName: string): number => {
    const cOvr = calcClubAvgOvr(dbTeams[cName] || [], dbCoaches[cName]);
    // Clubs whose OVR is close to player's level (or contenders for elite FAs) rank higher
    return 100 - Math.abs(cOvr - (ovr - 1));
  };

  const sameRegionPartners = allPartners
    .filter((t) => dbMeta[t]?.reg === player.territory)
    .sort((a, b) => scoreClubFit(b) - scoreClubFit(a));

  const foreignPartners = allPartners
    .filter((t) => dbMeta[t]?.reg !== player.territory)
    .sort((a, b) => scoreClubFit(b) - scoreClubFit(a));

  const addPartnerOffer = (cName: string, idx: number, isIntl: boolean) => {
    if (usedClubs.has(cName)) return;
    const meta = dbMeta[cName];
    if (!meta) return;
    const cOvr = calcClubAvgOvr(dbTeams[cName] || [], dbCoaches[cName]);
    const existingImports = isIntl ? 1 : 0;
    const res = checkResidencyCompliance(player.territory, meta.reg, existingImports);
    if (!res.ok) return;

    const rosterRole =
      ovr >= cOvr + 1 ? "STAR" : ovr >= cOvr - 4 ? "STARTER" : "SIXTH_MAN";
    const rawSal =
      PARTNER_MIN_SALARY +
      Math.max(0, ovr - 78) * 15000 +
      Math.max(0, player.hype - 40) * 700 +
      (rosterRole === "STAR" ? 32000 : rosterRole === "STARTER" ? 12000 : 0);
    const annualSalary = Math.max(PARTNER_MIN_SALARY, Math.round(rawSal / 1000) * 1000);

    usedClubs.add(cName);
    offers.push({
      id: `OFF-INIT-P-${meta.code}-${idx}`,
      clubName: cName,
      clubCode: meta.code,
      clubColor: meta.color,
      territory: meta.reg,
      tier: "PARTNER",
      clubOvr: cOvr,
      annualSalary,
      contractType: "PARTNER_PROTECTED",
      contractYears: player.age <= 24 ? 2 : 1,
      rosterRole,
      isEmergency: false,
      residencyOk: true,
      residencyNote: res.note,
      reason: isIntl
        ? `Oferta internacional Partner para reforzar su quinteto antes de Kickoff LAN (${rosterRole}).`
        : `Franquicia Partner de ${meta.reg} interesada en tu fichaje inmediato para debutar en VCT Kickoff LAN.`,
      expiresInSteps: 6
    });
  };

  // Pick 2-3 same-region Partner clubs
  const localPartnerQuota = ovr >= 86 ? 3 : 2;
  for (let i = 0; i < Math.min(localPartnerQuota, sameRegionPartners.length); i++) {
    addPartnerOffer(sameRegionPartners[i], i, false);
  }

  // Pick 1 international Partner club for high-profile Free Agents (OVR >= 85)
  if (ovr >= 85 && foreignPartners.length > 0) {
    addPartnerOffer(foreignPartners[0], 10, true);
  }

  // Add 1 strong Open/Visitor option in player's territory so player always has 3-5 varied options
  const openInRegion = OPEN_CIRCUIT_CLUBS.filter((c) => c.territory === player.territory).sort(
    (a, b) => b.baseOvr - a.baseOvr
  );
  const openPick = openInRegion[0] || OPEN_CIRCUIT_CLUBS[0];
  if (openPick && !usedClubs.has(openPick.name)) {
    const res = checkResidencyCompliance(player.territory, openPick.territory, openPick.baseImports);
    const isVisitor = openPick.tier === "VISITOR_CN";
    offers.push({
      id: `OFF-INIT-O-${openPick.code}`,
      clubName: openPick.name,
      clubCode: openPick.code,
      clubColor: openPick.color,
      territory: openPick.territory,
      subregionId: openPick.subregionId,
      tier: openPick.tier,
      clubOvr: openPick.baseOvr,
      annualSalary: isVisitor ? 36000 : 0,
      contractType: isVisitor ? "VISITOR" : "OPEN_SPLIT",
      contractYears: 1,
      rosterRole: "STAR",
      isEmergency: false,
      residencyOk: res.ok,
      residencyNote: res.note,
      reason: isVisitor
        ? "Proyecto Visitor CN con liderazgo total y acceso directo a Kickoff CN."
        : "Proyecto ambicioso del Circuito Abierto: sé la superestrella desde Open Qualifier #1.",
      expiresInSteps: 6
    });
  }

  // Guarantee at least 3 offers even in tiny regions
  for (const extra of sameRegionPartners.slice(localPartnerQuota)) {
    if (offers.length >= 3) break;
    addPartnerOffer(extra, 20 + offers.length, false);
  }

  return offers.slice(0, 5);
}

export function createInitialPhaseLog(
  startingTier: LegendClubTier,
  season = 2027
): Record<LegendPhaseId, LegendPhaseOutcome> {
  const isPartnerOrVisitor = startingTier === "PARTNER" || startingTier === "VISITOR_CN";
  const venues = getSeasonVenues(season);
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
    MASTERS_1: { phase: "MASTERS_1", status: "PENDING", note: `Top 3 Kickoff clasifica a ${venues.masters1.city}` },
    PLAYINS_C1: {
      phase: "PLAYINS_C1",
      status: "PENDING",
      note: "Partners sin Masters + ganadores Open"
    },
    CUP_1: { phase: "CUP_1", status: "PENDING", note: `Torneo LAN Regional · Top 3 a ${venues.masters2.city}` },
    MASTERS_2: { phase: "MASTERS_2", status: "PENDING", note: `Top 3 Cup 1 clasifica a ${venues.masters2.city}` },
    PLAYINS_C2: {
      phase: "PLAYINS_C2",
      status: "PENDING",
      note: "Partners sin Masters 2 + retadores Open"
    },
    CUP_2: { phase: "CUP_2", status: "PENDING", note: `Top 2 + Championship Points a ${venues.champions.city}` },
    CHAMPIONS: { phase: "CHAMPIONS", status: "PENDING", note: `Mundial VCT ${season} en ${venues.champions.city}` },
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
  if ((career.player.investments.residence || 0) >= 1) add("real_estate_owner");
  if ((career.mvpInterviewsCompleted || 0) >= 3) add("media_darling");
  if ((career.seasonRecaps || []).some((r) => r.userWonAwards.length > 0)) {
    add("season_mvp_award");
  }
  if (career.streaming?.creatorBrand) add("creator_tier1");
  if (
    (career.player.investments.ownAcademy || 0) >= 1 ||
    (career.player.investments.openClubStake || 0) >= 1 ||
    (career.player.investments.peripheralBrand || 0) >= 1
  ) {
    add("empire_builder");
  }

  career.achievements = Array.from(unlocked);
  return newlyUnlocked;
}

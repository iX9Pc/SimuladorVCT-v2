import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type { Region } from "../src/core/types.ts";
import {
  buildFullYearSchedule,
  calcRosterOvr,
  computeStageStandings,
  generateBergerSchedule,
  getMatchesForWeek,
  getUserByeInfoForWeek,
  selectBalancedChampionsSeedings,
  selectBalancedMastersSeedings
} from "../src/features/manager/managerHelpers.ts";
import type {
  ManagerClub,
  ManagerCoach,
  ManagerMatch,
  ManagerPlayer,
  StageSchedule
} from "../src/features/manager/types.ts";

function makePlayer(name: string, baseStat: number): ManagerPlayer {
  return {
    n: name,
    r: "Duelista",
    aim: baseStat,
    cons: baseStat,
    clutch: baseStat,
    util: baseStat,
    fd: baseStat,
    igl: baseStat - 4,
    entry: baseStat,
    conf: baseStat,
    sub: 0,
    age: 21,
    pot: Math.min(95, baseStat + 3),
    isAcademy: false,
    matchesPlayed: 0,
    salary: 9000,
    releaseClause: 90000,
    contractYears: 2,
    fatigue: 15,
    morale: 80,
    injuredWeeks: 0,
    injuryType: "",
    xp: 0,
    _hushMastery: 0,
    hushProgress: 0,
    deltas: { aim: 0, fd: 0, clutch: 0, entry: 0, util: 0, igl: 0, conf: 0, cons: 0 },
    seasonMaps: 0,
    seasonRatingSum: 0,
    forSale: false,
    askingPrice: 50000,
    weeksOnMarket: 0,
    plan: "balanced",
    learning: null,
    learnedAgents: [],
    learnedRoles: [],
    promisedRole: "starter",
    winBonus: 500,
    unhappyWeeks: 0,
    transferRequested: false,
    sellOn: null
  };
}

function makeClub(name: string, reg: Region, baseStat: number): ManagerClub {
  const coach: ManagerCoach = {
    n: `Coach_${name}`,
    macro: baseStat,
    micro: baseStat,
    adapt: baseStat,
    dev: baseStat,
    disc: baseStat,
    pot: Math.min(95, baseStat + 3),
    exp: 5,
    tier: "established"
  };
  return {
    name,
    reg,
    color: "#ffffff",
    code: name.slice(0, 4).toUpperCase(),
    budget: 300000,
    sponsorWeekly: 45000,
    activeSponsors: [],
    coach,
    facilities: { gamingHouse: 1, academyLab: 1, analyticsDept: 1 },
    players: [1, 2, 3, 4, 5].map((idx) => makePlayer(`${name}_P${idx}`, baseStat))
  };
}

function build31ClubFixture(): Record<string, ManagerClub> {
  const clubs: Record<string, ManagerClub> = {};
  const counts: Record<Region, number> = {
    AMERICAS: 8,
    EMEA: 8,
    PACIFIC: 7,
    CHINA: 8
  };
  let offset = 0;
  for (const reg of ["AMERICAS", "EMEA", "PACIFIC", "CHINA"] as Region[]) {
    for (let i = 1; i <= counts[reg]; i++) {
      const name = `${reg}_CLUB_${i}`;
      const stat = 88 - ((i + offset) % 8);
      clubs[name] = makeClub(name, reg, stat);
    }
    offset++;
  }
  return clubs;
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}||${b}` : `${b}||${a}`;
}

function playMatchDeterministic(
  m: ManagerMatch,
  clubs: Record<string, ManagerClub>,
  vctPoints?: Record<string, number>,
  seedBias = 0
): void {
  assert.ok(m.teamA && m.teamB, `Match ${m.id} has missing teamA/teamB`);
  assert.notEqual(m.teamA, m.teamB, `Match ${m.id} pits club against itself: ${m.teamA}`);
  const ovrA = calcRosterOvr(clubs[m.teamA].players, clubs[m.teamA].coach);
  const ovrB = calcRosterOvr(clubs[m.teamB].players, clubs[m.teamB].coach);
  const winMaps = m.fmt === 5 ? 3 : 2;
  const aWins = ovrA + seedBias >= ovrB;
  m.scoreA = aWins ? winMaps : 1;
  m.scoreB = aWins ? 1 : winMaps;
  m.winner = aWins ? m.teamA : m.teamB;
  m.played = true;
  m.mapsLine = `${m.scoreA}-${m.scoreB}`;
  if (vctPoints && m.stage.startsWith("stage")) {
    vctPoints[m.winner] = (vctPoints[m.winner] || 0) + 1;
  }
}

function advanceBracket(matches: ManagerMatch[], m: ManagerMatch): void {
  if (!m.nextId || m.nextSlot === null || !m.winner) return;
  const nxt = matches.find((x) => x.id === m.nextId);
  if (!nxt) return;
  if (m.nextSlot === 0) nxt.teamA = m.winner;
  else nxt.teamB = m.winner;
}

function testBergerSchedules(): void {
  for (const teamCount of [6, 7, 8]) {
    const teams = Array.from({ length: teamCount }, (_, i) => `T${i + 1}`);
    const rounds = generateBergerSchedule(teams, 5);
    assert.equal(rounds.length, 5, `Expected 5 rounds for ${teamCount} teams`);

    const seenPairs = new Set<string>();
    const byeCounts: Record<string, number> = {};
    const expectedMatchesPerRound = Math.floor(teamCount / 2);

    for (const r of rounds) {
      assert.equal(
        r.pairs.length,
        expectedMatchesPerRound,
        `Expected ${expectedMatchesPerRound} pairs/round for ${teamCount} teams`
      );
      const activeInRound = new Set<string>();
      for (const [a, b] of r.pairs) {
        assert.notEqual(a, b, "Self match generated");
        assert.ok(!activeInRound.has(a) && !activeInRound.has(b), "Club plays twice in same round");
        activeInRound.add(a);
        activeInRound.add(b);
        const key = pairKey(a, b);
        assert.ok(!seenPairs.has(key), `Duplicate matchup ${key} in ${teamCount}-team Berger schedule`);
        seenPairs.add(key);
      }
      if (teamCount % 2 === 1) {
        assert.ok(r.byeTeam, "Odd team count must produce a byeTeam every round");
        assert.ok(!activeInRound.has(r.byeTeam), "Bye team also scheduled to play");
        byeCounts[r.byeTeam] = (byeCounts[r.byeTeam] || 0) + 1;
      } else {
        assert.equal(r.byeTeam, null, "Even team count must not produce BYEs");
      }
    }

    if (teamCount === 7) {
      const counts = Object.values(byeCounts);
      assert.equal(counts.length, 5, "Exactly 5 distinct teams should have 1 BYE across 5 rounds");
      assert.ok(counts.every((c) => c === 1), "No team may have >1 BYE in a 5-round stage");
    }
  }
  console.log("  [PASS] Berger round-robin invariants (6, 7, 8 teams)");
}

function testTiebreakerStandings(): void {
  const clubs: Record<string, ManagerClub> = {
    Alpha: makeClub("Alpha", "PACIFIC", 85),
    Beta: makeClub("Beta", "PACIFIC", 88),
    Gamma: makeClub("Gamma", "PACIFIC", 86),
    Delta: makeClub("Delta", "PACIFIC", 84),
    Epsilon: makeClub("Epsilon", "PACIFIC", 82),
    Zeta: makeClub("Zeta", "PACIFIC", 81),
    Eta: makeClub("Eta", "PACIFIC", 80)
  };

  const makeMatch = (
    id: string,
    week: number,
    teamA: string,
    teamB: string,
    scoreA: number,
    scoreB: number
  ): ManagerMatch => ({
    id,
    week,
    stage: "stage1",
    label: id,
    teamA,
    teamB,
    fmt: 3,
    played: true,
    scoreA,
    scoreB,
    winner: scoreA > scoreB ? teamA : teamB,
    mapsLine: `${scoreA}-${scoreB}`,
    nextId: null,
    nextSlot: null
  });

  // Case 1: 3-1 (75%) must outrank 3-2 (60%) despite same 3 wins / 9 points
  // Case 2: Two 3-1 teams (Alpha & Beta) where Alpha beat Beta H2H even though Beta has higher OVR & MapDiff
  const stageA: StageSchedule = {
    leagueName: "VCT PACIFIC",
    leagueTeams: ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta"],
    matches: [
      // Alpha (3-1, MD +2): beats Beta 2-1, Gamma 2-1, Delta 2-1; loses to Epsilon 1-2
      makeMatch("M1", 2, "Alpha", "Beta", 2, 1),
      makeMatch("M2", 3, "Alpha", "Gamma", 2, 1),
      makeMatch("M3", 4, "Alpha", "Delta", 2, 1),
      makeMatch("M4", 5, "Alpha", "Epsilon", 1, 2),
      // Beta (3-1, MD +5): lost to Alpha 1-2; beats Gamma 2-0, Delta 2-0, Zeta 2-0
      makeMatch("M5", 3, "Beta", "Gamma", 2, 0),
      makeMatch("M6", 4, "Beta", "Delta", 2, 0),
      makeMatch("M7", 5, "Beta", "Zeta", 2, 0),
      // Gamma (3-2, MD +2): lost to Alpha, Beta; beats Delta 2-0, Epsilon 2-0, Eta 2-0
      makeMatch("M8", 4, "Gamma", "Delta", 2, 0),
      makeMatch("M9", 5, "Gamma", "Epsilon", 2, 0),
      makeMatch("M10", 6, "Gamma", "Eta", 2, 0)
    ],
    playoffs: [],
    masters: [],
    poSeeded: false,
    mastersSeeded: false,
    regChamp: null,
    mastersChamp: null,
    byesByWeek: { 2: "Eta", 6: "Alpha" }
  };

  const stA = computeStageStandings(stageA, clubs);
  assert.equal(stA[0].team, "Alpha", "Alpha (3-1, H2H winner vs Beta) must be #1 over Beta");
  assert.equal(stA[1].team, "Beta", "Beta (3-1) must be #2");
  assert.equal(stA[2].team, "Gamma", "Gamma (3-2, 60% W%) must rank below both 3-1 (75% W%) clubs");
  assert.equal(stA[0].winPct, 0.75);
  assert.equal(stA[2].winPct, 0.6);

  // Case 3: Exact 3-way tie at 2-2 (50% W%) resolved by H2H mini-table
  // Alpha (4-0), Beta (3-1), Delta/Epsilon/Zeta (all 2-2), Gamma (0-4), Eta (0-2)
  // Inside Delta/Epsilon/Zeta mini-table: Delta beat Epsilon & Zeta (2-0), Epsilon beat Zeta (1-1), Zeta (0-2)
  const stageB: StageSchedule = {
    leagueName: "VCT PACIFIC",
    leagueTeams: ["Alpha", "Beta", "Delta", "Epsilon", "Zeta", "Gamma", "Eta"],
    matches: [
      // Mutual matches among the 3-way tied group (Delta > Epsilon > Zeta)
      makeMatch("B1", 2, "Delta", "Epsilon", 2, 1),
      makeMatch("B2", 3, "Delta", "Zeta", 2, 1),
      makeMatch("B3", 4, "Epsilon", "Zeta", 2, 0),
      // Delta loses to Alpha & Beta (0-2 each) -> Delta 2-2, global MD -2
      makeMatch("B4", 5, "Alpha", "Delta", 2, 0),
      makeMatch("B5", 6, "Beta", "Delta", 2, 0),
      // Epsilon beats Gamma 2-0, loses to Alpha 1-2 -> Epsilon 2-2, global MD +2
      makeMatch("B6", 5, "Epsilon", "Gamma", 2, 0),
      makeMatch("B7", 6, "Alpha", "Epsilon", 2, 1),
      // Zeta beats Gamma 2-0 & Eta 2-0 -> Zeta 2-2, global MD +1
      makeMatch("B8", 5, "Zeta", "Gamma", 2, 0),
      makeMatch("B9", 6, "Zeta", "Eta", 2, 0),
      // Alpha (4-0) & Beta (3-1) finish strictly above 50%
      makeMatch("B10", 2, "Alpha", "Beta", 2, 0),
      makeMatch("B11", 3, "Alpha", "Gamma", 2, 0),
      makeMatch("B12", 4, "Beta", "Gamma", 2, 0),
      makeMatch("B13", 3, "Beta", "Eta", 2, 0)
    ],
    playoffs: [],
    masters: [],
    poSeeded: false,
    mastersSeeded: false,
    regChamp: null,
    mastersChamp: null
  };

  const stB = computeStageStandings(stageB, clubs);
  const tiedOrder = stB
    .filter((r) => ["Delta", "Epsilon", "Zeta"].includes(r.team))
    .map((r) => r.team);
  assert.deepEqual(
    tiedOrder,
    ["Delta", "Epsilon", "Zeta"],
    "3-way H2H mini-table must rank Delta (2-0) > Epsilon (1-1) > Zeta (0-2)"
  );

  // Case 4: Round 1 BYE club (0-0) ranks above 0-1 and below 1-0
  const stageR1: StageSchedule = {
    leagueName: "VCT PACIFIC",
    leagueTeams: ["Alpha", "Beta", "Gamma"],
    matches: [makeMatch("R1", 2, "Alpha", "Beta", 2, 0)],
    playoffs: [],
    masters: [],
    poSeeded: false,
    mastersSeeded: false,
    regChamp: null,
    mastersChamp: null,
    byesByWeek: { 2: "Gamma" }
  };
  const stR1 = computeStageStandings(stageR1, clubs);
  assert.deepEqual(
    stR1.map((r) => r.team),
    ["Alpha", "Gamma", "Beta"],
    "0-0 BYE club must sit between 1-0 and 0-1 after Round 1"
  );

  console.log("  [PASS] Standings tiebreakers (W%, 2-way H2H, 3-way H2H mini-table, R1 BYE neutral)");
}

function simulateFullSeason(
  clubs: Record<string, ManagerClub>,
  userTeam: string,
  strictRegionalQuotas: boolean
): void {
  const sc = buildFullYearSchedule(clubs, userTeam, 2027);
  const userReg = clubs[userTeam].reg;
  const isVctEligible = (t: string) => !clubs[t]?.isChallengersClub;

  // Verify Stage 1 & Stage 2 structure
  if (strictRegionalQuotas) {
    const expectedTeams = userReg === "PACIFIC" ? 7 : 8;
    const expectedMatches = userReg === "PACIFIC" ? 15 : 20;
    assert.equal(sc.stage1.leagueTeams.length, expectedTeams, `${userReg} Stage 1 club count`);
    assert.equal(sc.stage2.leagueTeams.length, expectedTeams, `${userReg} Stage 2 club count`);
    assert.equal(sc.stage1.matches.length, expectedMatches, `${userReg} Stage 1 match count`);
    assert.equal(sc.stage2.matches.length, expectedMatches, `${userReg} Stage 2 match count`);

    if (userReg === "PACIFIC") {
      assert.equal(sc.stage1.leagueName, "Stage 1 · VCT PACIFIC");
      assert.ok(sc.stage1.byesByWeek && Object.keys(sc.stage1.byesByWeek).length === 5);
      assert.ok(sc.stage2.byesByWeek && Object.keys(sc.stage2.byesByWeek).length === 5);

      const st1Byes = new Set(Object.values(sc.stage1.byesByWeek));
      const st2Byes = new Set(Object.values(sc.stage2.byesByWeek));
      const nonByeSt1 = sc.stage1.leagueTeams.filter((t) => !st1Byes.has(t));
      assert.equal(nonByeSt1.length, 2, "Exactly 2 Pacific clubs have no BYE in Stage 1");
      for (const t of nonByeSt1) {
        assert.ok(st2Byes.has(t), `Pacific club ${t} without Stage 1 BYE should receive Stage 2 BYE`);
      }

      // Check getUserByeInfoForWeek triggers on exact BYE week
      for (const [wkStr, clubName] of Object.entries(sc.stage1.byesByWeek)) {
        const wk = Number(wkStr);
        const info = getUserByeInfoForWeek(sc, clubName, wk);
        assert.ok(info && info.stageNum === 1 && info.weekMatchesCount === 3);
      }
    } else {
      assert.equal(sc.stage1.byesByWeek, undefined, `${userReg} 8-team league must have no BYEs`);
      const st1Pairs = new Set(sc.stage1.matches.map((m) => pairKey(m.teamA!, m.teamB!)));
      const st2Pairs = new Set(sc.stage2.matches.map((m) => pairKey(m.teamA!, m.teamB!)));
      assert.equal(st1Pairs.size, 20, `${userReg} Stage 1 has 0 duplicate matchups`);
      assert.equal(st2Pairs.size, 20, `${userReg} Stage 2 has 0 duplicate matchups`);
      let unseenInSt2 = 0;
      for (const p of st2Pairs) {
        if (!st1Pairs.has(p)) unseenInSt2++;
      }
      assert.ok(
        unseenInSt2 >= 6,
        `${userReg} Stage 2 should maximize unseen matchups (found ${unseenInSt2}/8 unseen pairs)`
      );
    }
  }

  const runStage = (stageNum: 1 | 2) => {
    const st = stageNum === 1 ? sc.stage1 : sc.stage2;
    const startWeek = stageNum === 1 ? 2 : 15;

    for (let w = startWeek; w <= startWeek + 4; w++) {
      const wkMatches = getMatchesForWeek(sc, w);
      for (const m of wkMatches) {
        playMatchDeterministic(m, clubs, sc.vctPoints, stageNum === 2 ? 0.5 : 0);
      }
    }

    // Seed Playoffs
    const standings = computeStageStandings(st, clubs);
    assert.ok(standings.length >= 4, "Need >=4 clubs for Playoffs");
    st.playoffs[0].teamA = standings[0].team;
    st.playoffs[0].teamB = standings[3].team;
    st.playoffs[1].teamA = standings[1].team;
    st.playoffs[1].teamB = standings[2].team;
    st.poSeeded = true;

    for (let w = startWeek + 5; w <= startWeek + 6; w++) {
      const wkMatches = getMatchesForWeek(sc, w);
      for (const m of wkMatches) {
        playMatchDeterministic(m, clubs, sc.vctPoints);
        advanceBracket(st.playoffs, m);
      }
    }

    const gfReg = st.playoffs[2];
    assert.ok(gfReg.played && gfReg.winner && gfReg.teamA && gfReg.teamB);
    st.regChamp = gfReg.winner;
    const runnerUp = gfReg.winner === gfReg.teamA ? gfReg.teamB : gfReg.teamA;
    sc.vctPoints[st.regChamp] = (sc.vctPoints[st.regChamp] || 0) + 5;
    sc.vctPoints[runnerUp] = (sc.vctPoints[runnerUp] || 0) + 3;

    // Seed Masters (Balanced 2 per region)
    const { qualifiers, qfPairs } = selectBalancedMastersSeedings(
      clubs,
      sc.vctPoints,
      clubs[st.regChamp].reg,
      st.regChamp,
      runnerUp,
      isVctEligible,
      0
    );
    assert.equal(new Set(qualifiers).size, 8, "Masters must have 8 unique clubs");
    assert.equal(qfPairs.length, 4, "Masters must have 4 QF matches");

    if (strictRegionalQuotas) {
      const regCounts: Record<string, number> = {};
      for (const q of qualifiers) {
        regCounts[clubs[q].reg] = (regCounts[clubs[q].reg] || 0) + 1;
      }
      for (const reg of ["AMERICAS", "EMEA", "PACIFIC", "CHINA"] as Region[]) {
        assert.equal(regCounts[reg], 2, `Masters Stage ${stageNum} must have 2 ${reg} clubs`);
      }
      for (const [a, b] of qfPairs) {
        assert.notEqual(
          clubs[a].reg,
          clubs[b].reg,
          `Masters QF civil war detected: ${a} vs ${b} (${clubs[a].reg})`
        );
      }
    }

    qfPairs.forEach(([a, b], idx) => {
      st.masters[idx].teamA = a;
      st.masters[idx].teamB = b;
    });
    st.mastersSeeded = true;

    for (let w = startWeek + 9; w <= startWeek + 11; w++) {
      const wkMatches = getMatchesForWeek(sc, w);
      for (const m of wkMatches) {
        playMatchDeterministic(m, clubs);
        advanceBracket(st.masters, m);
      }
    }
    const gfMs = st.masters[6];
    assert.ok(gfMs.played && gfMs.winner);
    st.mastersChamp = gfMs.winner;
    sc.vctPoints[st.mastersChamp] = (sc.vctPoints[st.mastersChamp] || 0) + 7;
  };

  runStage(1);
  runStage(2);

  // Seed Champions (Balanced 4 per region)
  const guaranteed = Array.from(
    new Set(
      [
        sc.stage1.regChamp,
        sc.stage1.mastersChamp,
        sc.stage2.regChamp,
        sc.stage2.mastersChamp
      ].filter((x): x is string => Boolean(x))
    )
  );
  const { qualifiers: chQualifiers, r16Pairs } = selectBalancedChampionsSeedings(
    clubs,
    sc.vctPoints,
    guaranteed,
    isVctEligible
  );
  assert.equal(new Set(chQualifiers).size, 16, "Champions must have 16 unique clubs");
  assert.equal(r16Pairs.length, 8, "Champions must have 8 R16 matches");
  for (const g of guaranteed) {
    assert.ok(chQualifiers.includes(g), `Guaranteed champ ${g} missing from Champions`);
  }

  if (strictRegionalQuotas) {
    const regCounts: Record<string, number> = {};
    for (const q of chQualifiers) {
      regCounts[clubs[q].reg] = (regCounts[clubs[q].reg] || 0) + 1;
    }
    for (const reg of ["AMERICAS", "EMEA", "PACIFIC", "CHINA"] as Region[]) {
      assert.equal(regCounts[reg], 4, `Champions must have 4 ${reg} clubs`);
    }
    for (const [a, b] of r16Pairs) {
      assert.notEqual(
        clubs[a].reg,
        clubs[b].reg,
        `Champions R16 civil war detected: ${a} vs ${b} (${clubs[a].reg})`
      );
    }
  }

  r16Pairs.forEach(([a, b], idx) => {
    sc.champions[idx].teamA = a;
    sc.champions[idx].teamB = b;
  });
  sc.championsSeeded = true;

  for (let w = 29; w <= 32; w++) {
    const wkMatches = getMatchesForWeek(sc, w);
    for (const m of wkMatches) {
      playMatchDeterministic(m, clubs);
      advanceBracket(sc.champions, m);
    }
  }
  const chFinal = sc.champions[sc.champions.length - 1];
  assert.ok(chFinal.played && chFinal.winner, "Champions Grand Final must complete");
}

function test31ClubFullSimulation(): void {
  const fixture = build31ClubFixture();
  const sampleUsers = ["AMERICAS_CLUB_1", "EMEA_CLUB_1", "PACIFIC_CLUB_1", "CHINA_CLUB_1"];
  for (const userTeam of sampleUsers) {
    simulateFullSeason(fixture, userTeam, true);
  }
  console.log("  [PASS] 31-club 33-week full simulation across all 4 regions (0 civil wars, exact quotas)");
}

function testCurrent21ClubBackwardCompat(): void {
  const teamsPath = path.resolve("data/teams.json");
  const coachesPath = path.resolve("data/coaches.json");
  const teamsFile = JSON.parse(fs.readFileSync(teamsPath, "utf8"));
  const coachesFile = JSON.parse(fs.readFileSync(coachesPath, "utf8"));
  const teamsMap = teamsFile.teams || teamsFile;
  const coachesMap = coachesFile.coaches || coachesFile;

  const clubs: Record<string, ManagerClub> = {};
  for (const [teamName, rawTeam] of Object.entries<any>(teamsMap)) {
    const rawCoach = coachesMap[teamName] || {
      n: `Coach_${teamName}`,
      macro: 82,
      micro: 82,
      adapt: 82,
      dev: 82,
      disc: 82
    };
    clubs[teamName] = {
      name: teamName,
      reg: rawTeam.reg as Region,
      color: rawTeam.color || "#ffffff",
      code: rawTeam.code || teamName.slice(0, 4).toUpperCase(),
      budget: 300000,
      sponsorWeekly: 45000,
      activeSponsors: [],
      coach: {
        ...rawCoach,
        pot: 88,
        exp: 5,
        tier: "established"
      },
      facilities: { gamingHouse: 1, academyLab: 1, analyticsDept: 1 },
      players: (rawTeam.players || []).map((p: any) => ({
        ...makePlayer(p.n, p.aim || 80),
        ...p
      }))
    };
  }

  assert.ok(Object.keys(clubs).length >= 21, "Official DB must have at least 21 clubs");
  const amerCount = Object.values(clubs).filter((c) => c.reg === "AMERICAS").length;
  if (amerCount === 8) {
    const amerSc = buildFullYearSchedule(clubs, "MIBR", 2027);
    assert.equal(amerSc.stage1.leagueTeams.length, 8, "Real AMERICAS must have 8 clubs");
    assert.equal(amerSc.stage1.matches.length, 20, "Real AMERICAS Stage 1 must have 20 matches");
    assert.equal(amerSc.stage1.byesByWeek, undefined, "Real 8-club AMERICAS must have 0 BYEs");
  }
  const emeaCount = Object.values(clubs).filter((c) => c.reg === "EMEA").length;
  if (emeaCount === 8) {
    const emeaSc = buildFullYearSchedule(clubs, "Team Liquid", 2027);
    assert.equal(emeaSc.stage1.leagueTeams.length, 8, "Real EMEA must have 8 clubs");
    assert.equal(emeaSc.stage1.matches.length, 20, "Real EMEA Stage 1 must have 20 matches");
    assert.equal(emeaSc.stage1.byesByWeek, undefined, "Real 8-club EMEA must have 0 BYEs");
  }
  const pacCount = Object.values(clubs).filter((c) => c.reg === "PACIFIC").length;
  if (pacCount === 7) {
    const pacSc = buildFullYearSchedule(clubs, "Rex Regum Qeon", 2027);
    assert.equal(pacSc.stage1.leagueTeams.length, 7, "Real PACIFIC must have 7 clubs");
    assert.equal(pacSc.stage1.matches.length, 15, "Real PACIFIC Stage 1 must have 15 matches");
    assert.equal(pacSc.stage2.matches.length, 15, "Real PACIFIC Stage 2 must have 15 matches");
    assert.ok(pacSc.stage1.byesByWeek && Object.keys(pacSc.stage1.byesByWeek).length === 5, "Real 7-club PACIFIC Stage 1 must have 5 BYEs");
    assert.ok(pacSc.stage2.byesByWeek && Object.keys(pacSc.stage2.byesByWeek).length === 5, "Real 7-club PACIFIC Stage 2 must have 5 BYEs");
    const st1Byes = new Set(Object.values(pacSc.stage1.byesByWeek));
    const st2Byes = new Set(Object.values(pacSc.stage2.byesByWeek));
    for (const clubName of pacSc.stage1.leagueTeams) {
      if (!st1Byes.has(clubName)) {
        assert.ok(st2Byes.has(clubName), `Real PACIFIC club ${clubName} without Stage 1 BYE must receive Stage 2 BYE`);
      }
    }
    for (const [wkStr, clubName] of Object.entries(pacSc.stage1.byesByWeek)) {
      const info = getUserByeInfoForWeek(pacSc, clubName, Number(wkStr));
      assert.ok(info && info.stageNum === 1 && info.weekMatchesCount === 3);
    }
  }
  const chinaCount = Object.values(clubs).filter((c) => c.reg === "CHINA").length;
  if (chinaCount === 8) {
    const cnSc = buildFullYearSchedule(clubs, "All Gamers", 2027);
    assert.equal(cnSc.stage1.leagueTeams.length, 8, "Real CHINA must have 8 clubs");
    assert.equal(cnSc.stage1.matches.length, 20, "Real CHINA Stage 1 must have 20 matches");
    assert.equal(cnSc.stage1.byesByWeek, undefined, "Real 8-club CHINA must have 0 BYEs");
  }
  const full31Ready = amerCount === 8 && emeaCount === 8 && pacCount === 7 && chinaCount === 8;
  for (const team of [
    "Sentinels",
    "MIBR",
    "KRÜ Esports",
    "Fnatic",
    "Team Liquid",
    "BBL Esports",
    "Paper Rex",
    "Rex Regum Qeon",
    "ZETA DIVISION",
    "FULL SENSE",
    "Crazy Raccoon",
    "EDward Gaming",
    "JD Gaming",
    "All Gamers",
    "Xi Lai Gaming"
  ]) {
    if (clubs[team]) {
      simulateFullSeason(clubs, team, full31Ready);
    }
  }
  console.log(
    `  [PASS] Real data/teams.json compatibility (${Object.keys(clubs).length} clubs active${
      full31Ready ? ", strict 31-club quotas & 0 civil wars verified" : ""
    })`
  );
}

console.log("=== VCT 2027 Phase 2 League Engine Verification ===");
testBergerSchedules();
testTiebreakerStandings();
test31ClubFullSimulation();
testCurrent21ClubBackwardCompat();
console.log("=== ALL ENGINE TESTS PASSED ===");

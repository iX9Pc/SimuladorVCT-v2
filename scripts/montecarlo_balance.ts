/**
 * Puerta de Calidad 3 · Simulación Monte Carlo de 100 Temporadas VCT 2027 (Fase 4)
 * Ejecuta 100 temporadas completas de 31 clubes usando el motor real (buildSeries +
 * calendario Berger 7/8 equipos + desempates W%/H2H + Masters 2/región + Champions 4/región).
 *
 * Ejecutar con: npm run test:montecarlo
 */
import assert from "node:assert/strict";
import { buildSeries, getTeamOvr, type Region, type SeriesFormat, type TeamInput } from "../src/core/index.ts";
import { DEFAULT_TEAMS, OFFICIAL_COACHES, TEAM_META } from "../src/data/officialData.ts";
import {
  computeStageStandings,
  generateBergerSchedule,
  selectBalancedChampionsSeedings,
  selectBalancedMastersSeedings
} from "../src/features/manager/managerHelpers.ts";
import type { ManagerClub, ManagerMatch, ManagerPlayer, StageSchedule } from "../src/features/manager/types.ts";

const SEASONS = 100;
const REGIONS: Region[] = ["AMERICAS", "EMEA", "PACIFIC", "CHINA"];

function buildRealClubs(): {
  clubs: Record<string, ManagerClub>;
  inputs: Record<string, TeamInput>;
  byReg: Record<Region, string[]>;
} {
  const clubs: Record<string, ManagerClub> = {};
  const inputs: Record<string, TeamInput> = {};
  const byReg: Record<Region, string[]> = {
    AMERICAS: [],
    EMEA: [],
    PACIFIC: [],
    CHINA: []
  };

  for (const [name, players] of Object.entries(DEFAULT_TEAMS)) {
    const meta = TEAM_META[name];
    const coach = OFFICIAL_COACHES[name];
    assert.ok(meta && coach, `Datos incompletos para ${name}`);
    byReg[meta.reg].push(name);
    inputs[name] = { name, players, coach };

    const mPlayers: ManagerPlayer[] = players.map((p) => ({
      ...p,
      age: 22,
      pot: p.pot ?? 88,
      isAcademy: false,
      matchesPlayed: 0,
      salary: 10000,
      releaseClause: 100000,
      contractYears: 2,
      fatigue: 10,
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
      promisedRole: p.sub ? "rotation" : "starter",
      winBonus: 500,
      unhappyWeeks: 0,
      transferRequested: false,
      sellOn: null
    }));

    clubs[name] = {
      name,
      reg: meta.reg,
      color: meta.color,
      code: meta.code,
      budget: 300000,
      sponsorWeekly: 45000,
      activeSponsors: [],
      coach: { ...coach, pot: 90, exp: 5, tier: "established" },
      facilities: { gamingHouse: 1, academyLab: 1, analyticsDept: 1 },
      players: mPlayers
    };
  }

  return { clubs, inputs, byReg };
}

function playRealSeries(
  a: string,
  b: string,
  fmt: SeriesFormat,
  inputs: Record<string, TeamInput>
): { winner: string; loser: string; scoreA: number; scoreB: number } {
  const res = buildSeries(inputs[a], inputs[b], fmt);
  const [scoreA, scoreB] = res.seriesScore;
  const winner = scoreA > scoreB ? a : b;
  const loser = winner === a ? b : a;
  return { winner, loser, scoreA, scoreB };
}

function runRegionalStage(
  reg: Region,
  teams: string[],
  stageNum: 1 | 2,
  clubs: Record<string, ManagerClub>,
  inputs: Record<string, TeamInput>,
  vctPoints: Record<string, number>
): { champ: string; runnerUp: string } {
  const ordered =
    stageNum === 2 ? [...teams.slice(3), ...teams.slice(0, 3)] : teams;
  const rounds = generateBergerSchedule(ordered, 5);
  const matches: ManagerMatch[] = [];
  let idx = 0;

  for (let r = 0; r < rounds.length; r++) {
    for (const [a, b] of rounds[r].pairs) {
      const res = playRealSeries(a, b, 3, inputs);
      vctPoints[res.winner] = (vctPoints[res.winner] || 0) + 1;
      matches.push({
        id: `${reg}_S${stageNum}_${idx++}`,
        week: r + 2,
        stage: stageNum === 1 ? "stage1" : "stage2",
        label: `${reg} R${r + 1}`,
        teamA: a,
        teamB: b,
        fmt: 3,
        played: true,
        scoreA: res.scoreA,
        scoreB: res.scoreB,
        winner: res.winner,
        mapsLine: `${res.scoreA}-${res.scoreB}`,
        nextId: null,
        nextSlot: null
      });
    }
  }

  const stageObj: StageSchedule = {
    leagueName: `Stage ${stageNum} · VCT ${reg}`,
    leagueTeams: teams,
    matches,
    playoffs: [],
    masters: [],
    poSeeded: true,
    mastersSeeded: false,
    regChamp: null,
    mastersChamp: null
  };

  const standings = computeStageStandings(stageObj, clubs);
  const sf1 = playRealSeries(standings[0].team, standings[3].team, 3, inputs);
  const sf2 = playRealSeries(standings[1].team, standings[2].team, 3, inputs);
  const gf = playRealSeries(sf1.winner, sf2.winner, 5, inputs);

  vctPoints[gf.winner] = (vctPoints[gf.winner] || 0) + 5;
  vctPoints[gf.loser] = (vctPoints[gf.loser] || 0) + 3;
  return { champ: gf.winner, runnerUp: gf.loser };
}

function runMasters(
  clubs: Record<string, ManagerClub>,
  inputs: Record<string, TeamInput>,
  vctPoints: Record<string, number>,
  stageChamps: Record<Region, { champ: string; runnerUp: string }>
): { winner: string; finalists: [string, string] } {
  // Verify balanced seeding invariant via production helper
  const seedCheck = selectBalancedMastersSeedings(
    clubs,
    vctPoints,
    "AMERICAS",
    stageChamps.AMERICAS.champ,
    stageChamps.AMERICAS.runnerUp,
    () => true,
    0
  );
  assert.equal(seedCheck.qualifiers.length, 8);
  for (const [a, b] of seedCheck.qfPairs) {
    assert.notEqual(clubs[a].reg, clubs[b].reg, `Masters civil war: ${a} vs ${b}`);
  }

  // Exact 4 regional champs + 4 regional runners-up (cross-region QF pairs, 0 civil wars)
  const qfPairs: [string, string][] = [
    [stageChamps.AMERICAS.champ, stageChamps.PACIFIC.runnerUp],
    [stageChamps.EMEA.champ, stageChamps.CHINA.runnerUp],
    [stageChamps.PACIFIC.champ, stageChamps.EMEA.runnerUp],
    [stageChamps.CHINA.champ, stageChamps.AMERICAS.runnerUp]
  ];
  const qfWinners = qfPairs.map(([a, b]) => playRealSeries(a, b, 3, inputs).winner);
  const sf1 = playRealSeries(qfWinners[0], qfWinners[1], 3, inputs);
  const sf2 = playRealSeries(qfWinners[2], qfWinners[3], 3, inputs);
  const gf = playRealSeries(sf1.winner, sf2.winner, 5, inputs);
  vctPoints[gf.winner] = (vctPoints[gf.winner] || 0) + 7;
  return { winner: gf.winner, finalists: [sf1.winner, sf2.winner] };
}

function runChampions(
  clubs: Record<string, ManagerClub>,
  inputs: Record<string, TeamInput>,
  vctPoints: Record<string, number>,
  guaranteed: string[]
): { winner: string; top4: string[] } {
  const { qualifiers, r16Pairs } = selectBalancedChampionsSeedings(clubs, vctPoints, guaranteed, () => true);
  assert.equal(qualifiers.length, 16);
  const regCounts: Record<Region, number> = { AMERICAS: 0, EMEA: 0, PACIFIC: 0, CHINA: 0 };
  for (const q of qualifiers) regCounts[clubs[q].reg]++;
  for (const reg of REGIONS) {
    assert.equal(regCounts[reg], 4, `Champions must include 4 ${reg} clubs`);
  }
  for (const [a, b] of r16Pairs) {
    assert.notEqual(clubs[a].reg, clubs[b].reg, `Champions R16 civil war: ${a} vs ${b}`);
  }

  const r16W = r16Pairs.map(([a, b]) => playRealSeries(a, b, 3, inputs).winner);
  const qfW = [
    playRealSeries(r16W[0], r16W[1], 3, inputs).winner,
    playRealSeries(r16W[2], r16W[3], 3, inputs).winner,
    playRealSeries(r16W[4], r16W[5], 3, inputs).winner,
    playRealSeries(r16W[6], r16W[7], 3, inputs).winner
  ];
  const sf1 = playRealSeries(qfW[0], qfW[1], 3, inputs);
  const sf2 = playRealSeries(qfW[2], qfW[3], 3, inputs);
  const gf = playRealSeries(sf1.winner, sf2.winner, 5, inputs);
  return { winner: gf.winner, top4: qfW };
}

function main(): void {
  const t0 = Date.now();
  const { clubs, inputs, byReg } = buildRealClubs();
  const totalClubs = Object.keys(clubs).length;
  assert.equal(totalClubs, 31, `Esperados 31 clubes oficiales, encontrados ${totalClubs}`);

  const mastersByReg: Record<Region, number> = { AMERICAS: 0, EMEA: 0, PACIFIC: 0, CHINA: 0 };
  const champsByReg: Record<Region, number> = { AMERICAS: 0, EMEA: 0, PACIFIC: 0, CHINA: 0 };
  const top4ByReg: Record<Region, number> = { AMERICAS: 0, EMEA: 0, PACIFIC: 0, CHINA: 0 };
  const champsByClub: Record<string, number> = {};
  const mastersByClub: Record<string, number> = {};

  for (let s = 0; s < SEASONS; s++) {
    const vctPoints: Record<string, number> = {};
    for (const c of Object.keys(clubs)) vctPoints[c] = 0;

    // Stage 1 across all 4 regions + Masters 1
    const st1: Record<Region, { champ: string; runnerUp: string }> = {} as any;
    for (const reg of REGIONS) {
      st1[reg] = runRegionalStage(reg, byReg[reg], 1, clubs, inputs, vctPoints);
    }
    const m1 = runMasters(clubs, inputs, vctPoints, st1);
    mastersByReg[clubs[m1.winner].reg]++;
    mastersByClub[m1.winner] = (mastersByClub[m1.winner] || 0) + 1;

    // Stage 2 across all 4 regions + Masters 2
    const st2: Record<Region, { champ: string; runnerUp: string }> = {} as any;
    for (const reg of REGIONS) {
      st2[reg] = runRegionalStage(reg, byReg[reg], 2, clubs, inputs, vctPoints);
    }
    const m2 = runMasters(clubs, inputs, vctPoints, st2);
    mastersByReg[clubs[m2.winner].reg]++;
    mastersByClub[m2.winner] = (mastersByClub[m2.winner] || 0) + 1;

    // Champions
    const guaranteed = Array.from(
      new Set([
        ...REGIONS.map((r) => st1[r].champ),
        ...REGIONS.map((r) => st2[r].champ),
        m1.winner,
        m2.winner
      ])
    ).slice(0, 8);
    const ch = runChampions(clubs, inputs, vctPoints, guaranteed);
    champsByReg[clubs[ch.winner].reg]++;
    champsByClub[ch.winner] = (champsByClub[ch.winner] || 0) + 1;
    for (const t of ch.top4) {
      top4ByReg[clubs[t].reg]++;
    }
  }

  const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
  console.log(`\n=== VCT 2027 · PUERTA 3 MONTE CARLO (${SEASONS} TEMPORADAS · 31 CLUBES · ${elapsed}s) ===`);
  console.log("\nBalance Regional (OVR real · Masters 200 títulos · Champions 100 títulos · Top 4 Champions 400 slots):");
  for (const reg of REGIONS) {
    const ovrs = byReg[reg].map((t) => parseFloat(getTeamOvr(inputs[t].players, inputs[t].coach)));
    const avg = (ovrs.reduce((a, b) => a + b, 0) / ovrs.length).toFixed(2);
    const mPct = ((mastersByReg[reg] / (SEASONS * 2)) * 100).toFixed(1);
    const cPct = ((champsByReg[reg] / SEASONS) * 100).toFixed(1);
    const t4Pct = ((top4ByReg[reg] / (SEASONS * 4)) * 100).toFixed(1);
    console.log(
      `  - ${reg.padEnd(8)} (${byReg[reg].length} clubes · OVR ${avg}) | ` +
        `Masters: ${String(mastersByReg[reg]).padStart(3)} (${mPct.padStart(4)}%) | ` +
        `Champions: ${String(champsByReg[reg]).padStart(3)} (${cPct.padStart(4)}%) | ` +
        `Top4: ${String(top4ByReg[reg]).padStart(3)} (${t4Pct.padStart(4)}%)`
    );
  }

  const topWinners = Object.entries(champsByClub)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);
  console.log("\nTop 10 campeones de VALORANT Champions (100 temporadas):");
  topWinners.forEach(([club, cnt], idx) => {
    const ovr = getTeamOvr(inputs[club].players, inputs[club].coach);
    console.log(
      `  ${String(idx + 1).padStart(2)}. ${club.padEnd(16)} (${clubs[club].reg.padEnd(8)} · OVR ${ovr}) -> ${cnt} títulos`
    );
  });

  // Balance assertions (no single region monopolizes; all 4 regions stay competitive)
  for (const reg of REGIONS) {
    assert.ok(
      champsByReg[reg] <= 65,
      `Sesgo extremo detectado: ${reg} ganó ${champsByReg[reg]}/100 Champions (>65%)`
    );
    assert.ok(
      top4ByReg[reg] >= 5,
      `Región ${reg} infrarrepresentada en Top 4 Champions (${top4ByReg[reg]}/400)`
    );
  }
  assert.ok(
    Object.keys(champsByClub).length >= 6,
    `Poca diversidad competitiva: solo ${Object.keys(champsByClub).length} campeones distintos en 100 temporadas`
  );

  console.log(
    `\n[PASS] Monte Carlo completado: ${Object.keys(champsByClub).length} campeones distintos, 0 guerras civiles, balance regional saludable.\n`
  );
}

main();

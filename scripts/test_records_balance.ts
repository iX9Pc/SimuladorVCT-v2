/**
 * Fase 1 · Tests Unitarios + Simulación Headless de Balance (100 Temporadas VCT)
 * Verifica la semilla temporal (getSeedAt), idempotencia, empates, rachas, near-miss,
 * "a tiro" sin spoilers y mide las tasas reales de ruptura por categoría en 100 temporadas.
 */
import assert from "node:assert/strict";
import {
  buildRecordNewsDrafts,
  buildSeries,
  computeLegendRecordBonuses,
  computeLiveRecordChase,
  computeManagerRecordBonuses,
  computeMapMetrics,
  createInitialVctRecordBook,
  evaluateClubIntlTitlesRecord,
  evaluateClubSeriesOutcome,
  evaluateSeriesForRecords,
  getSeedAt,
  getWorldThresholdsSnapshot,
  RECORD_ORDER,
  type RecordId,
  type SeriesFormat,
  type SeriesResult,
  type TeamInput
} from "../src/core/index.ts";
import { DEFAULT_TEAMS, OFFICIAL_COACHES, TEAM_META } from "../src/data/officialData.ts";
import { generateBergerSchedule } from "../src/features/manager/managerHelpers.ts";

function runUnitTests(): void {
  // 1. Temporal seed filter getSeedAt
  const seed2026Jan = getSeedAt("2026-01-01");
  const bo5_2026Jan = seed2026Jan.find((r) => r.id === "bo5_kills")!;
  assert.equal(bo5_2026Jan.mark?.value, 111, "En enero 2026 el récord Bo5 debe ser cNed (111), no marteen (feb 2026)");
  assert.equal(bo5_2026Jan.mark?.holders[0]?.name, "cNed");

  const acs_2026Jan = seed2026Jan.find((r) => r.id === "map_acs")!;
  assert.equal(acs_2026Jan.mark?.value, 509, "En enero 2026 el récord ACS debe ser Meiy (509), no PatMen (feb 2026)");

  const titles_2026Jan = seed2026Jan.find((r) => r.id === "club_intl_titles")!;
  assert.equal(
    titles_2026Jan.mark?.holders.map((h) => h.name).join(","),
    "Fnatic,Sentinels",
    "En enero 2026 LOUD (2026-10) todavía no debe figurar como co-poseedor"
  );

  const seed2027 = getSeedAt("2027-01-01");
  const bo5_2027 = seed2027.find((r) => r.id === "bo5_kills")!;
  assert.equal(bo5_2027.mark?.value, 126, "En 2027 el récord Bo5 debe ser marteen (126)");
  assert.equal(bo5_2027.previous.length, 1, "cNed (111) debe quedar en previousHolders");
  const titles_2027 = seed2027.find((r) => r.id === "club_intl_titles")!;
  assert.equal(titles_2027.mark?.holders.length, 3, "En 2027 Fnatic, Sentinels y LOUD son co-poseedores");

  // 2. Streak anti-spam: 1 Bombazo at 22, silent 23..26, milestone at 27, streak_ended when beaten
  const bookStreak = createInitialVctRecordBook("2027-01-01", 2027);
  let breakCount = 0;
  let milestoneCount = 0;
  for (let i = 1; i <= 27; i++) {
    const evs = evaluateClubSeriesOutcome(bookStreak, {
      matchId: `m_${i}`,
      winnerClub: "KRÜ Esports",
      loserClub: "Leviatán",
      tournament: "VCT Americas",
      season: 2027,
      week: i
    });
    for (const e of evs) {
      if (e.kind === "broken") breakCount++;
      if (e.kind === "streak_milestone") milestoneCount++;
    }
  }
  assert.equal(breakCount, 1, "Solo 1 Bombazo al romper la racha de 21 en 22");
  assert.equal(milestoneCount, 1, "Un hito (+5) al llegar a 27");
  assert.equal(bookStreak.worldRecords.club_win_streak.current?.value, 27);

  // Break the streak!
  const endEvs = evaluateClubSeriesOutcome(bookStreak, {
    matchId: "m_28",
    winnerClub: "Sentinels",
    loserClub: "KRÜ Esports",
    tournament: "Masters",
    season: 2027,
    week: 28
  });
  assert.equal(endEvs.length, 1);
  assert.equal(endEvs[0].kind, "streak_ended");
  assert.equal(endEvs[0].streakBreakerClub, "Sentinels");
  const endDrafts = buildRecordNewsDrafts(endEvs);
  assert.ok(endDrafts[0].title.includes("Sentinels"), "El protagonista al cortar la racha es quien la corta");

  // 3. International titles tie & break
  const bookTitles = createInitialVctRecordBook("2027-01-01", 2027);
  const tieEv = evaluateClubIntlTitlesRecord(bookTitles, {
    matchId: "masters1",
    clubName: "Paper Rex",
    totalIntlTitles: 2,
    tournament: "Masters 1",
    season: 2027,
    week: 12
  });
  assert.equal(tieEv[0]?.kind, "tied");
  assert.equal(bookTitles.worldRecords.club_intl_titles.current?.holders.length, 4);

  const breakTitleEv = evaluateClubIntlTitlesRecord(bookTitles, {
    matchId: "champs1",
    clubName: "Fnatic",
    totalIntlTitles: 3,
    tournament: "Champions",
    season: 2027,
    week: 32
  });
  assert.equal(breakTitleEv[0]?.kind, "broken");
  assert.equal(bookTitles.worldRecords.club_intl_titles.current?.value, 3);
  assert.equal(bookTitles.worldRecords.club_intl_titles.previousHolders.length, 1);

  // 4. Idempotency + Bonus cap + Spoiler-free chase
  const bookIdem = createInitialVctRecordBook("2027-01-01", 2027);
  const teams = Object.keys(DEFAULT_TEAMS);
  const tA: TeamInput = { name: teams[0], players: DEFAULT_TEAMS[teams[0]], coach: OFFICIAL_COACHES[teams[0]] };
  const tB: TeamInput = { name: teams[1], players: DEFAULT_TEAMS[teams[1]], coach: OFFICIAL_COACHES[teams[1]] };
  const sampleSeries = buildSeries(tA, tB, 3);
  // Lower map_kills threshold artificially only inside this unit test to force break & verify idempotency
  bookIdem.worldRecords.map_kills.current!.value = 5;
  bookIdem.worldRecords.map_acs.current!.value = 120;
  const r1 = evaluateSeriesForRecords(bookIdem, sampleSeries, {
    matchId: "idem_test_1",
    tournament: "Stage 1",
    season: 2027,
    week: 3,
    regionA: "AMERICAS",
    regionB: "AMERICAS",
    userClub: tA.name
  });
  assert.ok(r1.events.length > 0, "Debe detectar ruptura en test unitario");
  const r2 = evaluateSeriesForRecords(bookIdem, sampleSeries, {
    matchId: "idem_test_1",
    tournament: "Stage 1",
    season: 2027,
    week: 3,
    regionA: "AMERICAS",
    regionB: "AMERICAS",
    userClub: tA.name
  });
  assert.equal(r2.events.length, 0, "Re-evaluar el mismo matchId no debe duplicar eventos ni bonos");

  // Multi-record consolidation & cap check
  const drafts = buildRecordNewsDrafts(r1.events);
  const worldBombazos = drafts.filter((d) => d.cat === "RECORD" && d.tier === "world" && !d.isNearMiss);
  assert.ok(worldBombazos.length <= 1, "Múltiples récords mundiales en una serie se consolidan en 1 noticia Bombazo");
  const mgrBon = computeManagerRecordBonuses(r1.events, tA.name);
  assert.ok(mgrBon.boardDelta <= 8 && mgrBon.cashBonus <= 35000, "Los bonos por serie respetan el tope");
  const legBon = computeLegendRecordBonuses(r1.events, tA.players[0].n, tA.name);
  assert.ok(legBon.hypeDelta <= 16 && legBon.moraleDelta <= 12, "Bonos Leyenda respetan tope");

  // Spoiler-free live chase check: passing shownRounds=1 must never report stats from round 20
  const thresholds = getWorldThresholdsSnapshot(createInitialVctRecordBook("2027-01-01", 2027));
  const chaseR1 = computeLiveRecordChase(sampleSeries, 0, 1, thresholds, false);
  assert.equal(chaseR1, null, "En ronda 1 no puede haber aviso 'a tiro' usando rondas futuras");

  console.log("[PASS] Todos los tests unitarios de records.ts superados.");
}

function run100SeasonBalance(): void {
  const SEASONS = 100;
  const t0 = Date.now();
  const clubs = Object.keys(DEFAULT_TEAMS);
  const inputs: Record<string, TeamInput> = {};
  const byReg: Record<string, string[]> = { AMERICAS: [], EMEA: [], PACIFIC: [], CHINA: [] };
  for (const name of clubs) {
    inputs[name] = { name, players: DEFAULT_TEAMS[name], coach: OFFICIAL_COACHES[name] };
    byReg[TEAM_META[name].reg].push(name);
  }

  const maxObserved: Record<RecordId, number> = {
    map_kills: 0,
    bo3_kills: 0,
    bo5_kills: 0,
    map_acs: 0,
    map_rating: 0,
    map_fb: 0,
    map_clutches: 0,
    map_rounds: 0,
    club_win_streak: 0,
    club_intl_titles: 0
  };

  // Count how many times each category beats the INITIAL real seed across 100 fresh seasons
  const freshBreaksTotal: Record<RecordId, number> = {
    map_kills: 0,
    bo3_kills: 0,
    bo5_kills: 0,
    map_acs: 0,
    map_rating: 0,
    map_fb: 0,
    map_clutches: 0,
    map_rounds: 0,
    club_win_streak: 0,
    club_intl_titles: 0
  };
  const freshNearMissTotal: Record<RecordId, number> = { ...freshBreaksTotal };
  const freshTiesTotal: Record<RecordId, number> = { ...freshBreaksTotal };

  // Also track continuous 100-season career breaks
  const continuousBook = createInitialVctRecordBook("2027-01-01", 2027);
  const continuousBreaks: Record<RecordId, number> = { ...freshBreaksTotal };
  let totalMaps = 0;
  let totalSeries = 0;
  let ot40PlusMaps = 0;

  const inspectSeries = (
    seasonBook: ReturnType<typeof createInitialVctRecordBook>,
    series: SeriesResult,
    matchId: string,
    tournament: string,
    season: number,
    week: number,
    regA: string,
    regB: string
  ) => {
    totalSeries++;
    const seriesKills: Record<string, number> = {};
    for (const map of series.maps) {
      totalMaps++;
      if (map.rounds.length > 40) ot40PlusMaps++;
      if (map.rounds.length > maxObserved.map_rounds) maxObserved.map_rounds = map.rounds.length;
      const metrics = computeMapMetrics(map);
      for (const m of metrics) {
        if (m.k > maxObserved.map_kills) maxObserved.map_kills = m.k;
        if (m.acs > maxObserved.map_acs) maxObserved.map_acs = m.acs;
        if (m.rating > maxObserved.map_rating) maxObserved.map_rating = m.rating;
        if (m.fb > maxObserved.map_fb) maxObserved.map_fb = m.fb;
        if (m.cl > maxObserved.map_clutches) maxObserved.map_clutches = m.cl;
        const key = `${m.clubName}::${m.playerName}`;
        seriesKills[key] = (seriesKills[key] || 0) + m.k;
      }
    }
    const maxSK = Math.max(0, ...Object.values(seriesKills));
    if (series.format === 3 && maxSK > maxObserved.bo3_kills) maxObserved.bo3_kills = maxSK;
    if (series.format === 5 && maxSK > maxObserved.bo5_kills) maxObserved.bo5_kills = maxSK;

    const ctx = { matchId, tournament, season, week, regionA: regA, regionB: regB, isOfficialVct: true };
    const resFresh = evaluateSeriesForRecords(seasonBook, series, ctx);
    for (const e of resFresh.events) {
      if (e.tier !== "world") continue;
      if (e.kind === "broken") freshBreaksTotal[e.recordId]++;
      else if (e.kind === "tied") freshTiesTotal[e.recordId]++;
      else if (e.kind === "near_miss") freshNearMissTotal[e.recordId]++;
    }
    const winClub =
      series.seriesScore[0] >= series.seriesScore[1]
        ? series.maps[0].teams[0].name
        : series.maps[0].teams[1].name;
    const loseClub =
      series.maps[0].teams[0].name === winClub
        ? series.maps[0].teams[1].name
        : series.maps[0].teams[0].name;
    const streakFresh = evaluateClubSeriesOutcome(seasonBook, {
      matchId,
      winnerClub: winClub,
      loserClub: loseClub,
      tournament,
      season,
      week
    });
    for (const e of streakFresh) {
      if (e.kind === "broken") freshBreaksTotal[e.recordId]++;
    }
    const curWStreak = seasonBook.streakTracker[winClub]?.current || 0;
    if (curWStreak > maxObserved.club_win_streak) maxObserved.club_win_streak = curWStreak;

    // Continuous career check
    const resCont = evaluateSeriesForRecords(continuousBook, series, ctx);
    for (const e of resCont.events) {
      if (e.tier === "world" && e.kind === "broken") continuousBreaks[e.recordId]++;
    }
    const streakCont = evaluateClubSeriesOutcome(continuousBook, {
      matchId,
      winnerClub: winClub,
      loserClub: loseClub,
      tournament,
      season,
      week
    });
    for (const e of streakCont) {
      if (e.kind === "broken") continuousBreaks[e.recordId]++;
    }
  };

  for (let s = 0; s < SEASONS; s++) {
    const seasonYear = 2027 + s;
    const seasonBook = createInitialVctRecordBook("2027-01-01", 2027);
    let mIdx = 0;

    // 2 stages across 4 regions (regular + playoffs) + 2 Masters + 1 Champions (~185 official series/season)
    const runMatch = (a: string, b: string, fmt: SeriesFormat, tour: string, wk: number) => {
      const ser = buildSeries(inputs[a], inputs[b], fmt);
      inspectSeries(seasonBook, ser, `S${seasonYear}_${mIdx++}`, tour, seasonYear, wk, TEAM_META[a].reg, TEAM_META[b].reg);
      return ser.seriesScore[0] >= ser.seriesScore[1] ? a : b;
    };

    for (const stageNum of [1, 2] as const) {
      const regWinners: string[] = [];
      const regRunners: string[] = [];
      for (const reg of ["AMERICAS", "EMEA", "PACIFIC", "CHINA"]) {
        const teams = byReg[reg];
        const rounds = generateBergerSchedule(teams, 5);
        const wins: Record<string, number> = {};
        teams.forEach((t) => (wins[t] = 0));
        rounds.forEach((r, ri) => {
          for (const [a, b] of r.pairs) {
            const w = runMatch(a, b, 3, `Stage ${stageNum} ${reg}`, ri + 2);
            wins[w]++;
          }
        });
        const top4 = [...teams].sort((a, b) => wins[b] - wins[a]).slice(0, 4);
        const sf1 = runMatch(top4[0], top4[3], 3, `Playoffs S${stageNum} ${reg}`, 8);
        const sf2 = runMatch(top4[1], top4[2], 3, `Playoffs S${stageNum} ${reg}`, 8);
        const champ = runMatch(sf1, sf2, 5, `Final S${stageNum} ${reg}`, 9);
        regWinners.push(champ);
        regRunners.push(champ === sf1 ? sf2 : sf1);
      }
      // Masters (8 teams -> 7 series)
      const qf = [
        runMatch(regWinners[0], regRunners[2], 3, `Masters ${stageNum}`, 11),
        runMatch(regWinners[1], regRunners[3], 3, `Masters ${stageNum}`, 11),
        runMatch(regWinners[2], regRunners[1], 3, `Masters ${stageNum}`, 11),
        runMatch(regWinners[3], regRunners[0], 3, `Masters ${stageNum}`, 11)
      ];
      const msf1 = runMatch(qf[0], qf[1], 3, `Masters ${stageNum}`, 12);
      const msf2 = runMatch(qf[2], qf[3], 3, `Masters ${stageNum}`, 12);
      runMatch(msf1, msf2, 5, `Masters ${stageNum} Final`, 13);
    }

    // Champions (16 teams -> 15 series)
    const chTeams = [
      ...byReg.AMERICAS.slice(0, 4),
      ...byReg.EMEA.slice(0, 4),
      ...byReg.PACIFIC.slice(0, 4),
      ...byReg.CHINA.slice(0, 4)
    ];
    const r16: string[] = [];
    for (let i = 0; i < 8; i++) {
      r16.push(runMatch(chTeams[i], chTeams[15 - i], 3, "Champions", 29));
    }
    const cqf: string[] = [];
    for (let i = 0; i < 4; i++) {
      cqf.push(runMatch(r16[i * 2], r16[i * 2 + 1], 3, "Champions", 30));
    }
    const csf1 = runMatch(cqf[0], cqf[1], 3, "Champions", 31);
    const csf2 = runMatch(cqf[2], cqf[3], 3, "Champions", 31);
    runMatch(csf1, csf2, 5, "Champions Final", 32);
  }

  const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
  const seed2027 = createInitialVctRecordBook("2027-01-01", 2027);
  console.log(`\n=== SIMULACIÓN HEADLESS DE BALANCE · ${SEASONS} TEMPORADAS (${totalSeries} series, ${totalMaps} mapas · ${elapsed}s) ===`);
  console.log(`Mapas con >40 rondas (habilitados por nuevo techo 100R): ${ot40PlusMaps}`);
  console.log("\nCategoría          | Semilla | Máx Sim | Rotos/100T (fresh) | Empates | Casi(-1) | Rotos 100T cont.");
  console.log("-------------------+---------+---------+--------------------+---------+----------+-----------------");
  let sumFreshPerSeason = 0;
  for (const id of RECORD_ORDER) {
    if (id === "club_intl_titles") continue;
    const seedVal = seed2027.worldRecords[id].current?.value ?? 0;
    const maxVal = id === "map_rating" ? maxObserved[id].toFixed(2) : String(maxObserved[id]);
    const rate = (freshBreaksTotal[id] / SEASONS).toFixed(2);
    sumFreshPerSeason += freshBreaksTotal[id] / SEASONS;
    console.log(
      `${id.padEnd(18)} | ${String(seedVal).padStart(7)} | ${maxVal.padStart(7)} | ${String(freshBreaksTotal[id]).padStart(6)} (${rate}/temp)   | ${String(freshTiesTotal[id]).padStart(7)} | ${String(freshNearMissTotal[id]).padStart(8)} | ${String(continuousBreaks[id]).padStart(10)}`
    );
  }
  console.log(`\nMedia total de récords mundiales rotos por temporada (frente a semilla inicial): ${sumFreshPerSeason.toFixed(2)} / temporada\n`);
}

runUnitTests();
run100SeasonBalance();

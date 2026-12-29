/**
 * Suite de pruebas unitarias + calibración Monte Carlo (300 carreras de 3 temporadas = 900 temporadas por estrategia)
 * para:
 *  1) Modo Leyenda con Jugadores Reales (183 pros: 165 Partner + 18 Agentes Libres, 0 clones, 6º hombre, ofertas)
 *  2) Modo Manager: Adaptación Individual Variable + Choque Continuo de Experiencia + Anti-exploits + Migración
 *
 * Ejecutar con: npx tsx scripts/test_adaptation_and_real_legend.ts
 */
import assert from "node:assert/strict";
import {
  buildRealProCatalog,
  getPlayerActiveWorldRecords,
  simMatch,
  type MapName,
  type Player,
  type TeamInput
} from "../src/core/index.ts";
import { DEFAULT_TEAMS, OFFICIAL_COACHES, TEAM_META } from "../src/data/officialData.ts";
import {
  assignPartnerClubTeammatesForTransfer,
  buildOpponentFixture,
  buildUserTeamInputForEngine
} from "../src/features/legend/legendHelpers.ts";
import { createRealProLegendCareer } from "../src/features/legend/realProCareer.ts";
import {
  ADAPTATION_CONFIG,
  advanceWeeklyPlayerAdaptation,
  ensurePlayerAdaptationSpeed,
  evaluateLineupAdaptation,
  getAdaptationGrowthFactor,
  getPlayerAdaptationPct,
  initializePlayerAdaptationForClub,
  markPlayerFullyAdapted,
  recordPlayerOfficialMatchForAdaptation,
  type AdaptationSpeed
} from "../src/features/manager/adaptationEngine.ts";
import {
  calcPlayerOvr,
  clamp,
  enrichPlayer
} from "../src/features/manager/managerHelpers.ts";
import { hydrateManagerCareer } from "../src/features/manager/managerMigrations.ts";
import type { DeltaStatKey, ManagerCareerState, ManagerClub, ManagerPlayer } from "../src/features/manager/types.ts";

// ---------------------------------------------------------------------------
// Deterministic PRNG for reproducible Monte Carlo calibration
// ---------------------------------------------------------------------------
function makeMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// PART 1: Legend Mode Real Pro Unit Tests
// ---------------------------------------------------------------------------
function runLegendRealProTests(): void {
  const catalog = buildRealProCatalog(DEFAULT_TEAMS, TEAM_META);
  const partnerPros = catalog.filter((p) => p.source === "partner");
  const freeAgentPros = catalog.filter((p) => p.source === "free_agent");

  assert.equal(catalog.length, 183, `Se esperaban 183 pros reales, encontrados: ${catalog.length}`);
  assert.equal(partnerPros.length, 165, `Se esperaban 165 pros Partner, encontrados: ${partnerPros.length}`);
  assert.equal(freeAgentPros.length, 18, `Se esperaban 18 Agentes Libres reales, encontrados: ${freeAgentPros.length}`);

  const uniqueIds = new Set(catalog.map((p) => p.playerId));
  assert.equal(uniqueIds.size, catalog.length, "Hay IDs duplicados en el catálogo de pros reales");

  // 1A. Partner pro starts: aspas, oxy (6-man club), marteen, zellsis (6th man)
  const partnerTests = [
    { id: "aspas", expectedRecord: "bo3_kills" },
    { id: "oxy", expectedRecord: null },
    { id: "marteen", expectedRecord: "bo5_kills" },
    { id: "zellsis", expectedRecord: null }
  ] as const;

  const allClubNames = Object.keys(DEFAULT_TEAMS);

  for (const tc of partnerTests) {
    const entry = catalog.find((p) => p.playerId === tc.id);
    assert.ok(entry && entry.clubName, `No se encontró a ${tc.id} en el catálogo`);
    const career = createRealProLegendCareer(tc.id, DEFAULT_TEAMS, OFFICIAL_COACHES, TEAM_META);
    assert.ok(career, `No se pudo crear carrera real para ${tc.id}`);
    assert.equal(career.originMode, "real_pro", `${tc.id} debe iniciar como real_pro`);
    assert.equal(career.club.name, entry.clubName, `${tc.id} debe iniciar en su club real ${entry.clubName}`);
    assert.equal(career.isFreeAgent, false, `${tc.id} no debe iniciar como agente libre`);
    assert.equal(career.phase, "KICKOFF", `${tc.id} debe debutar en KICKOFF`);
    assert.equal(career.phaseLog.OQ1.status, "SKIPPED");
    assert.equal(career.phaseLog.OQ2.status, "SKIPPED");
    assert.equal(career.phaseLog.QUAL_PLAYOFFS.status, "SKIPPED");
    assert.ok(career.nextMatch !== null, `${tc.id} debe tener partido de Kickoff programado`);

    // Self must never be in teammates
    const selfInTeammates = career.club.teammates.some(
      (t) =>
        (t.id && t.id === career.realPlayerId) ||
        t.n.trim().toLowerCase() === career.player.username.trim().toLowerCase()
    );
    assert.equal(selfInTeammates, false, `Clon detectado en compañeros de ${tc.id}`);

    // 6-man roster preservation check (OXY's club has 6 players including Zellsis as 6th man)
    if (tc.id === "oxy") {
      const dbCount = DEFAULT_TEAMS[entry.clubName].length;
      assert.equal(
        career.club.teammates.length,
        dbCount - 1,
        `${entry.clubName} con oxy debe conservar a sus ${dbCount - 1} compañeros reales (incl. 6º hombre)`
      );
      assert.ok(
        career.club.teammates.some((t) => t.n.toLowerCase() === "zellsis" && t.sub === 1),
        `Zellsis debe permanecer como 6º hombre real en ${entry.clubName}`
      );
    }

    // Engine lineup has exactly 5 unique players (user + 4 teammates)
    const userEngine = buildUserTeamInputForEngine(career);
    assert.equal(userEngine.players.length, 5, `Quinteto de motor de ${tc.id} debe tener 5 jugadores`);
    const engineTags = new Set(userEngine.players.map((p) => p.n.toLowerCase()));
    assert.equal(engineTags.size, 5, `Quinteto de ${tc.id} no debe tener duplicados`);

    // 20 generated opponents (including after switching away from original club): 0 clones & always 5 players
    const simulatedTransferredCareer = {
      ...career,
      club: { ...career.club, name: "SyntheticTransferClub" }
    };
    for (let i = 0; i < 20; i++) {
      const opp = buildOpponentFixture(
        i < 10 ? career : simulatedTransferredCareer,
        DEFAULT_TEAMS,
        OFFICIAL_COACHES,
        TEAM_META
      );
      assert.ok(opp, "Debe generarse un fixture válido en KICKOFF");
      assert.equal(opp.opponentPlayers.length, 5, `Rival ${opp.opponentName} debe tener exactamente 5 jugadores`);
      const cloneInOpp = opp.opponentPlayers.some(
        (p) =>
          (p.id && p.id === career.realPlayerId) ||
          p.n.trim().toLowerCase() === career.player.username.trim().toLowerCase()
      );
      assert.equal(cloneInOpp, false, `Clon de ${tc.id} detectado en rival ${opp.opponentName}`);
    }

    // Real VCT record badge check
    if (tc.expectedRecord && career.recordBook) {
      const recs = getPlayerActiveWorldRecords(career.recordBook, career.player.username);
      assert.ok(
        recs.some((r) => r.id === tc.expectedRecord),
        `${tc.id} debe poseer el récord histórico real ${tc.expectedRecord}`
      );
    }
  }

  // 1B. Real Free Agent starts: Demon1, Less, reduxx
  for (const faId of ["fa_demon1", "fa_less", "fa_reduxx"]) {
    const career = createRealProLegendCareer(faId, DEFAULT_TEAMS, OFFICIAL_COACHES, TEAM_META);
    assert.ok(career, `No se pudo crear carrera FA para ${faId}`);
    assert.equal(career.originMode, "real_pro", `${faId} debe ser real_pro`);
    assert.equal(career.isFreeAgent, true, `${faId} debe arrancar como agente libre`);
    assert.equal(career.nextMatch, null, `${faId} no debe tener partido hasta firmar`);
    assert.ok(
      career.offers.length >= 3 && career.offers.length <= 5,
      `${faId} debe recibir entre 3 y 5 ofertas inmediatas (recibidas: ${career.offers.length})`
    );

    // Signing a Partner club offer displaces 1 starter to 6th man without cloning user
    const partnerOffer = career.offers.find((o) => o.tier === "PARTNER");
    if (partnerOffer && DEFAULT_TEAMS[partnerOffer.clubName]) {
      const mates = assignPartnerClubTeammatesForTransfer(
        DEFAULT_TEAMS[partnerOffer.clubName],
        partnerOffer.territory,
        career.player.role,
        career.player.username,
        career.realPlayerId
      );
      assert.ok(mates.length >= 5, "Al fichar por club Partner, el titular desplazado debe mantenerse como suplente");
      assert.equal(
        mates.filter((m) => !m.sub).length,
        4,
        "Deben quedar exactamente 4 compañeros titulares (más el usuario = 5)"
      );
      assert.equal(
        mates.some((m) => m.n.toLowerCase() === career.player.username.toLowerCase()),
        false,
        "Sin clones al transferir agente libre real"
      );
    }
  }

  console.log("✓ [Legend Real Pros] 183 pros, 0 clones, 6º hombre, ofertas FA y récords VCT verificados.");
}

// ---------------------------------------------------------------------------
// PART 2: Manager Adaptation & Anti-Exploit Unit Tests
// ---------------------------------------------------------------------------
function makeTestPlayer(overrides: Partial<ManagerPlayer> = {}): ManagerPlayer {
  const base = enrichPlayer(
    {
      id: overrides.id || "test_p",
      n: overrides.n || "TestKid",
      r: overrides.r || "Duelista",
      aim: overrides.aim ?? 78,
      fd: overrides.fd ?? 76,
      clutch: overrides.clutch ?? 75,
      entry: overrides.entry ?? 78,
      util: overrides.util ?? 75,
      igl: overrides.igl ?? 66,
      conf: overrides.conf ?? 75,
      cons: overrides.cons ?? 75,
      age: overrides.age ?? 18,
      pot: overrides.pot ?? 95,
      isAcademy: overrides.isAcademy ?? true
    },
    false
  );
  return { ...base, ...overrides };
}

function runManagerAntiExploitTests(): void {
  const saveId = "test-save-anti-exploit";

  // 2A. Deterministic speed survives reload & never re-rolls on signing
  const p1 = makeTestPlayer({ id: "kid_alpha", n: "Alpha", adaptationSpeed: undefined });
  const s1 = ensurePlayerAdaptationSpeed(p1, saveId);
  const p1Reloaded = JSON.parse(JSON.stringify(p1)) as ManagerPlayer;
  initializePlayerAdaptationForClub(p1Reloaded, "Sentinels", "academy", saveId);
  assert.equal(p1Reloaded.adaptationSpeed, s1, "adaptationSpeed no debe cambiar al fichar ni tras guardar/cargar");

  // 2B. Release & re-sign preserves clubAdaptationHistory (no reset/inflation)
  const p2 = makeTestPlayer({ id: "kid_beta", n: "Beta", adaptationSpeed: "normal" });
  initializePlayerAdaptationForClub(p2, "MIBR", "academy", saveId);
  assert.equal(p2.adaptationPct, 15);
  p2.adaptationPct = 52;
  p2.clubAdaptationHistory = { MIBR: 52 };
  // Release and re-sign at MIBR
  initializePlayerAdaptationForClub(p2, "MIBR", "free_agent", saveId);
  assert.equal(p2.adaptationPct, 52, "Rescindir y refichar en el mismo club debe restaurar el 52% previo");
  // Transfer to a brand new club starts fresh at transfer origin
  initializePlayerAdaptationForClub(p2, "Fnatic", "transfer_import", saveId);
  assert.equal(
    p2.adaptationPct,
    ADAPTATION_CONFIG.origins.transfer_import.initPct,
    "Llegar a un club distinto inicia en el % de su origen"
  );

  // 2C. Bench cap holds strictly at 75% without 4 official maps, unlocks once >= 4 maps
  const benchClub: ManagerClub = {
    name: "TestClub",
    reg: "AMERICAS",
    color: "#ffffff",
    code: "TST",
    players: [],
    coach: { n: "Coach", macro: 82, micro: 82, adapt: 82, dev: 85, disc: 82, pot: 88, exp: 5, tier: "established" },
    budget: 500000,
    sponsorWeekly: 25000,
    activeSponsors: []
  };
  const benchKid = makeTestPlayer({
    id: "kid_bench",
    n: "BenchKid",
    adaptationSpeed: "prodigy",
    sub: 1,
    morale: 90
  });
  initializePlayerAdaptationForClub(benchKid, benchClub.name, "academy", saveId);
  const vets = [0, 1, 2, 3, 4].map((i) => {
    const v = makeTestPlayer({ id: `v_${i}`, n: `Vet${i}`, isAcademy: false, age: 24, igl: 85, sub: 0 });
    markPlayerFullyAdapted(v, benchClub.name, saveId);
    return v;
  });
  benchClub.players = [...vets, benchKid];
  const lineupEval = evaluateLineupAdaptation(vets);

  let hitCapCount = 0;
  for (let w = 0; w < 30; w++) {
    const res = advanceWeeklyPlayerAdaptation(benchKid, {
      club: benchClub,
      starters: vets,
      lineupEval,
      training: "comms_team",
      hasOfficialMatchThisWeek: true,
      isOffseason: false,
      saveId
    });
    if (res.hitBenchCap) hitCapCount++;
  }
  assert.equal(benchKid.adaptationPct, 75, "Jugador en banca sin 4 mapas oficiales no puede superar el 75%");
  assert.ok(hitCapCount > 0, "Debe registrarse el tope de banca");

  // Unlock after 4 official maps (2 Bo3s)
  benchKid.sub = 0;
  recordPlayerOfficialMatchForAdaptation(benchKid, 2);
  recordPlayerOfficialMatchForAdaptation(benchKid, 2);
  assert.equal(benchKid.adaptationMapsInClub, 4);
  for (let w = 0; w < 8; w++) {
    advanceWeeklyPlayerAdaptation(benchKid, {
      club: benchClub,
      starters: [...vets.slice(0, 4), benchKid],
      lineupEval: evaluateLineupAdaptation([...vets.slice(0, 4), benchKid]),
      training: "balanced",
      hasOfficialMatchThisWeek: true,
      isOffseason: false,
      saveId
    });
  }
  assert.equal(benchKid.adaptationPct, 100, "Al jugar >= 4 mapas oficiales debe desbloquear y llegar a 100%");

  // 2D. Organic reveal after 3 matches OR 4 weeks
  const revMatchKid = makeTestPlayer({ id: "rev_m", n: "RevM", adaptationRevealed: false });
  initializePlayerAdaptationForClub(revMatchKid, "TestClub", "academy", saveId);
  assert.equal(revMatchKid.adaptationRevealed, false);
  assert.equal(recordPlayerOfficialMatchForAdaptation(revMatchKid, 2), false);
  assert.equal(recordPlayerOfficialMatchForAdaptation(revMatchKid, 2), false);
  assert.equal(recordPlayerOfficialMatchForAdaptation(revMatchKid, 2), true);
  assert.equal(revMatchKid.adaptationRevealed, true);

  // 2E. Legacy save migration marks existing club rosters at 100%
  const legacyPlayer = makeTestPlayer({ id: "leg_1", n: "LegacyPro", isAcademy: false });
  delete legacyPlayer.adaptationPct;
  delete legacyPlayer.adaptationSpeed;
  const legacyAcademy = makeTestPlayer({ id: "leg_ac", n: "LegacyKid", isAcademy: true });
  delete legacyAcademy.adaptationPct;
  delete legacyAcademy.adaptationSpeed;

  const fakeCareer = {
    userTeam: "TestClub",
    season: 2027,
    week: 5,
    clubs: {
      TestClub: { ...benchClub, players: [legacyPlayer] }
    },
    academy: [legacyAcademy],
    freeAgents: [],
    scoutedPool: [],
    rookieDraft: null
  } as unknown as ManagerCareerState;

  const hydrated = hydrateManagerCareer(fakeCareer);
  assert.equal(hydrated.clubs.TestClub.players[0].adaptationPct, 100, "Save antiguo debe migrar titulares a 100%");
  assert.ok(hydrated.academy[0].adaptationSpeed, "Prospecto migrado debe recibir adaptationSpeed determinista");

  console.log("✓ [Manager Anti-Exploits] Determinismo, historial por club, tope 75% en banca, revelación orgánica y migración OK.");
}

// ---------------------------------------------------------------------------
// PART 3: Headless Monte Carlo Balance Simulation (300 x 3 seasons per strategy)
// ---------------------------------------------------------------------------
type StrategyId = "A" | "B" | "C" | "C-exploit";

const ROLES_5 = ["Duelista", "Iniciador", "Controlador", "Centinela", "Flex"] as const;
const MAPS_POOL: MapName[] = ["Ascent", "Bind", "Haven", "Lotus", "Split", "Sunset", "Pearl"];

function buildVeteranRoster(prefix: string, avgStat: number, clubName: string): ManagerPlayer[] {
  return ROLES_5.map((role, i) => {
    const p = makeTestPlayer({
      id: `${prefix}_vet_${i}`,
      n: `${prefix}Vet${i}`,
      r: role,
      aim: avgStat + (i === 0 ? 3 : 0),
      fd: avgStat + (i === 0 ? 2 : -1),
      clutch: avgStat + (i === 3 ? 3 : 0),
      entry: avgStat + (i === 0 ? 3 : -2),
      util: avgStat + (i === 1 || i === 2 ? 3 : -1),
      igl: i === 1 ? Math.max(85, avgStat) : avgStat - 12,
      conf: avgStat,
      cons: avgStat,
      age: 24 + (i % 3),
      pot: Math.max(88, avgStat + 1),
      isAcademy: false,
      morale: 82,
      fatigue: 12,
      sub: 0
    });
    markPlayerFullyAdapted(p, clubName, "mc-sim");
    return p;
  });
}

function buildAcademyJewel(
  id: string,
  role: string,
  pot: number,
  clubName: string,
  forcedSpeed?: AdaptationSpeed
): ManagerPlayer {
  // Matches generateAcademyProspect output for a top-club POT 93-97 jewel (OVR ~79-80)
  const isDuel = role === "Duelista";
  const isInit = role === "Iniciador";
  const isCtrl = role === "Controlador";
  const isSent = role === "Centinela";
  const base = 78;
  const p = makeTestPlayer({
    id,
    n: id,
    r: role,
    aim: base + (isDuel ? 4 : isSent ? 2 : 1),
    fd: base + (isDuel ? 4 : 0),
    clutch: base + (isSent ? 4 : isCtrl ? 2 : 0),
    entry: base + (isDuel ? 5 : -1),
    util: base + (isInit || isCtrl ? 5 : isDuel ? -2 : 2),
    igl: isInit ? 76 : 66,
    conf: 74,
    cons: 77,
    age: 18,
    pot,
    isAcademy: true,
    morale: 84,
    fatigue: 10,
    sub: 0,
    adaptationSpeed: forcedSpeed
  });
  initializePlayerAdaptationForClub(p, clubName, "academy", id);
  return p;
}

function applyProgressionLikeStore(
  p: ManagerPlayer,
  coachDev: number,
  rawXp: number,
  preferredKeys: DeltaStatKey[],
  fromMatch: boolean
): void {
  const ovr = calcPlayerOvr(p);
  p.pot = Math.max(p.pot || ovr, ovr);
  const potGap = p.pot - ovr;
  if (potGap <= 0 && p.age >= 25) return;

  const devMult = 0.76 + (coachDev - 70) * 0.022;
  const ageMult = p.age <= 19 ? 1.65 : p.age <= 21 ? 1.35 : p.age <= 24 ? 1.0 : 0.5;
  const gapMult = potGap > 0 ? 0.8 + Math.min(1.8, potGap * 0.16) : 0.15;
  const moraleMult = p.morale >= 80 ? 1.15 : p.morale <= 45 ? 0.7 : 1.0;
  const academyMatchMult =
    p.isAcademy && fromMatch
      ? ADAPTATION_CONFIG.progression.academyMatchMult
      : p.isAcademy
        ? 1.25
        : 1.0;
  const adaptGrowthFactor =
    getPlayerAdaptationPct(p) < 100 ? getAdaptationGrowthFactor(p) : 1.0;

  p.xp =
    (p.xp || 0) +
    rawXp * devMult * ageMult * gapMult * moraleMult * academyMatchMult * adaptGrowthFactor;

  while (p.xp >= 100) {
    p.xp -= 100;
    const curOvr = calcPlayerOvr(p);
    if (curOvr >= p.pot) break;
    const valid = preferredKeys.filter(
      (k) => typeof p[k] === "number" && p[k] < Math.min(97, p.pot + 2)
    );
    if (!valid.length) break;
    const chosen = valid[Math.floor(Math.random() * valid.length)];
    p[chosen] = Math.min(97, p[chosen] + 1);
    const updatedOvr = calcPlayerOvr(p);
    if (p.pot < updatedOvr) p.pot = updatedOvr;
  }
}

function makeTeamInputFromClub(club: ManagerClub): TeamInput {
  const starters = club.players.filter((p) => !p.sub).slice(0, 5);
  const adaptEval = evaluateLineupAdaptation(starters);
  return {
    name: club.name,
    coach: { ...club.coach },
    players: starters.map((p) => {
      const moraleMod = ((p.morale - 75) / 100) * 0.1;
      const fatiguePen = p.fatigue > 55 ? -((p.fatigue - 55) / 45) * 0.06 : 0;
      const adaptMod = (adaptEval.indivPenalties[p.n] || 0) + adaptEval.collectivePenalty;
      return {
        ...p,
        _mgrMod: clamp(
          moraleMod + fatiguePen + adaptMod,
          ADAPTATION_CONFIG.playerModFloor,
          ADAPTATION_CONFIG.playerModCeil
        )
      };
    })
  };
}

function simBo3Fast(teamA: TeamInput, teamB: TeamInput): { wonA: boolean; mapsPlayed: number } {
  let wA = 0;
  let wB = 0;
  let mapsPlayed = 0;
  for (let i = 0; i < 3; i++) {
    const mapName = MAPS_POOL[Math.floor(Math.random() * MAPS_POOL.length)];
    const m = simMatch(teamA, teamB, mapName);
    mapsPlayed++;
    if (m.sc[0] > m.sc[1]) wA++;
    else wB++;
    if (wA === 2 || wB === 2) break;
  }
  return { wonA: wA > wB, mapsPlayed };
}

function runHeadlessBalanceCalibration(): void {
  const CAREERS_PER_STRAT = 300;
  const origRandom = Math.random;
  Math.random = makeMulberry32(20270415);

  const t0 = Date.now();
  const coachBase = {
    n: "Coach",
    macro: 84,
    micro: 84,
    adapt: 84,
    dev: 84,
    disc: 84,
    pot: 90,
    exp: 5,
    tier: "established" as const
  };

  // Build 8 realistic VCT Tier-1 rival clubs (fully adapted, OVR 84-87, matching DEFAULT_TEAMS spread)
  const rivalClubs: ManagerClub[] = [84, 84, 85, 85, 86, 86, 87, 87].map((stat, idx) => ({
    name: `Rival_${idx}`,
    reg: "AMERICAS",
    color: "#888888",
    code: `R${idx}`,
    players: buildVeteranRoster(`R${idx}`, stat, `Rival_${idx}`),
    coach: { ...coachBase },
    budget: 500000,
    sponsorWeekly: 25000,
    activeSponsors: []
  }));
  const rivalInputs = rivalClubs.map(makeTeamInputFromClub);

  // Measure median adaptation weeks per speed profile under standard starter conditions (Table 2)
  const weeksBySpeed: Record<AdaptationSpeed, number[]> = {
    prodigy: [],
    normal: [],
    slow: [],
    project: []
  };
  for (const speed of ["prodigy", "normal", "slow", "project"] as AdaptationSpeed[]) {
    for (let trial = 0; trial < 40; trial++) {
      const club: ManagerClub = {
        name: "MedianClub",
        reg: "AMERICAS",
        color: "#fff",
        code: "MED",
        players: [],
        coach: { n: "Coach", macro: 82, micro: 82, adapt: 82, dev: 80, disc: 82, pot: 88, exp: 5, tier: "established" }, // neutral coach dev=80
        budget: 500000,
        sponsorWeekly: 25000,
        activeSponsors: []
      };
      // Neutral context: 2 adapted vets + 1 rookie + 2 vets without leader mentorship? No, test standard 1 rookie with average 80% match weeks, neutral morale 75, balanced training, no mentorship
      const neutralVets = buildVeteranRoster("NV", 85, club.name).slice(0, 4);
      neutralVets.forEach((v) => {
        v.igl = 75;
        v.age = 22;
      });
      const kid = buildAcademyJewel(`med_${speed}_${trial}`, "Duelista", 94, club.name, speed);
      kid.morale = 75;
      club.players = [...neutralVets, kid];

      let weeks = 0;
      while (getPlayerAdaptationPct(kid) < 100 && weeks < 40) {
        weeks++;
        const hasMatch = weeks % 5 !== 0; // ~80% match weeks, 20% bye weeks
        if (hasMatch) {
          recordPlayerOfficialMatchForAdaptation(kid, 2);
        }
        const starters = club.players.slice(0, 5);
        advanceWeeklyPlayerAdaptation(kid, {
          club,
          starters,
          lineupEval: evaluateLineupAdaptation(starters),
          training: "balanced",
          hasOfficialMatchThisWeek: hasMatch,
          isOffseason: false,
          saveId: "median-test"
        });
      }
      weeksBySpeed[speed].push(weeks);
    }
  }

  const median = (arr: number[]) => {
    const s = arr.slice().sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };

  // Run 300 3-season careers per strategy
  const strategies: StrategyId[] = ["A", "B", "C", "C-exploit"];
  const stats: Record<
    StrategyId,
    {
      wins: [number, number, number];
      matches: [number, number, number];
      titles: [number, number, number];
      projectEndOvrs: number[];
    }
  > = {
    A: { wins: [0, 0, 0], matches: [0, 0, 0], titles: [0, 0, 0], projectEndOvrs: [] },
    B: { wins: [0, 0, 0], matches: [0, 0, 0], titles: [0, 0, 0], projectEndOvrs: [] },
    C: { wins: [0, 0, 0], matches: [0, 0, 0], titles: [0, 0, 0], projectEndOvrs: [] },
    "C-exploit": { wins: [0, 0, 0], matches: [0, 0, 0], titles: [0, 0, 0], projectEndOvrs: [] }
  };

  const OFFICIAL_MATCH_WEEKS = new Set([2, 3, 5, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26]);

  for (const strat of strategies) {
    for (let c = 0; c < CAREERS_PER_STRAT; c++) {
      const clubName = `User_${strat}_${c}`;
      let players: ManagerPlayer[] = [];

      if (strat === "A") {
        players = buildVeteranRoster(`A_${c}`, 86, clubName);
      } else if (strat === "B") {
        const vets = buildVeteranRoster(`B_${c}`, 86, clubName);
        const numJewels = c % 2 === 0 ? 1 : 2;
        const jewels: ManagerPlayer[] = [];
        for (let j = 0; j < numJewels; j++) {
          const pot = 93 + Math.floor(Math.random() * 5); // 93-97
          // Guarantee enough Proyecto Largo samples with POT 94+ to measure T3 OVR
          const forcedSpeed = j === 0 && c < 40 ? "project" : undefined;
          const jewelPot = forcedSpeed === "project" ? Math.max(94, pot) : pot;
          jewels.push(buildAcademyJewel(`B_${c}_kid_${j}`, ROLES_5[j], jewelPot, clubName, forcedSpeed));
        }
        players = [...jewels, ...vets.slice(numJewels)];
      } else if (strat === "C") {
        players = ROLES_5.map((r, idx) =>
          buildAcademyJewel(`C_${c}_kid_${idx}`, r, 93 + Math.floor(Math.random() * 5), clubName)
        );
      } else {
        // C-exploit: 5 academy jewels + 6th academy bench rotation + comms_team every week
        players = ROLES_5.map((r, idx) =>
          buildAcademyJewel(`CE_${c}_kid_${idx}`, r, 93 + Math.floor(Math.random() * 5), clubName)
        );
        const sixth = buildAcademyJewel(`CE_${c}_kid_5`, "Flex", 95, clubName);
        sixth.sub = 1;
        players.push(sixth);
      }

      const club: ManagerClub = {
        name: clubName,
        reg: "AMERICAS",
        color: "#10b981",
        code: "USR",
        players,
        coach: { ...coachBase },
        budget: 500000,
        sponsorWeekly: 25000,
        activeSponsors: []
      };

      for (let seasonIdx = 0; seasonIdx < 3; seasonIdx++) {
        let seasonWins = 0;
        let seasonMatches = 0;

        for (let w = 1; w <= 28; w++) {
          // C-exploit tries rotating bench player every 2 weeks + comms_team weekly
          if (strat === "C-exploit" && w % 2 === 0 && club.players.length >= 6) {
            const subIdx = club.players.findIndex((p) => p.sub === 1);
            const swapOutIdx = (w / 2) % 5;
            if (subIdx >= 0 && subIdx !== swapOutIdx) {
              club.players[subIdx].sub = 0;
              club.players[swapOutIdx].sub = 1;
            }
          }

          const hasMatch = OFFICIAL_MATCH_WEEKS.has(w);
          const starters = club.players.filter((p) => !p.sub).slice(0, 5);
          const training = strat === "C-exploit" ? "comms_team" : "balanced";

          if (hasMatch) {
            const userInput = makeTeamInputFromClub(club);
            const oppInput = rivalInputs[(c + w + seasonIdx) % rivalInputs.length];
            const res = simBo3Fast(userInput, oppInput);
            seasonMatches++;
            stats[strat].matches[seasonIdx]++;
            if (res.wonA) {
              seasonWins++;
              stats[strat].wins[seasonIdx]++;
            }

            // Post-match progression & adaptation map tracking
            for (const p of starters) {
              p.matchesPlayed = (p.matchesPlayed || 0) + 1;
              p.morale = clamp(p.morale + (res.wonA ? 3 : -3), 30, 96);
              const matchXp = (res.wonA ? 18 : 12) + (res.wonA ? 4 : 0);
              applyProgressionLikeStore(p, club.coach.dev, matchXp, ["aim", "clutch", "cons", "fd"], true);
              if (p.isAcademy && p.matchesPlayed % 2 === 0 && calcPlayerOvr(p) < p.pot) {
                applyProgressionLikeStore(p, club.coach.dev, 55, ["aim", "util", "cons"], true);
              }
              recordPlayerOfficialMatchForAdaptation(p, res.mapsPlayed);
            }
          }

          // Weekly adaptation + training progression tick
          const lineupEval = evaluateLineupAdaptation(starters);
          for (const p of club.players) {
            advanceWeeklyPlayerAdaptation(p, {
              club,
              starters,
              lineupEval,
              training,
              hasOfficialMatchThisWeek: hasMatch,
              isOffseason: false,
              saveId: clubName
            });
            const weeklyXp = training === "comms_team" ? 13 : 17;
            applyProgressionLikeStore(
              p,
              club.coach.dev,
              weeklyXp * (p.sub ? 0.65 : 1.0),
              ["aim", "util", "cons", "clutch", "fd", "entry"],
              false
            );
          }
        }

        // End-of-season playoffs: top-half record (>= 7 wins of 14) qualifies for 3-round Bo3 championship run
        if (seasonWins >= 7) {
          let champ = true;
          for (let round = 0; round < 3; round++) {
            const userInput = makeTeamInputFromClub(club);
            const oppInput = rivalInputs[5 + (round % 3)]; // Top-3 playoff rivals (OVR 87-88)
            const res = simBo3Fast(userInput, oppInput);
            if (!res.wonA) {
              champ = false;
              break;
            }
          }
          if (champ) stats[strat].titles[seasonIdx]++;
        }

        // Age players at end of season
        for (const p of club.players) {
          p.age = (p.age || 18) + 1;
        }
      }

      if (strat === "B") {
        for (const p of club.players) {
          if (p.isAcademy && p.adaptationSpeed === "project" && p.pot >= 94) {
            stats.B.projectEndOvrs.push(calcPlayerOvr(p));
          }
        }
      }
    }
  }

  Math.random = origRandom;
  const elapsedSec = ((Date.now() - t0) / 1000).toFixed(2);

  console.log(`\n=== Calibración Monte Carlo (${CAREERS_PER_STRAT} carreras × 3 temporadas = ${CAREERS_PER_STRAT * 3} temp/estrategia, ${elapsedSec}s) ===`);
  console.log("Medianas de semanas de adaptación (objetivo ±1 sem: Prodigio 6, Estándar 10, Lento 14.5, Proyecto 19.5):");
  const medProdigy = median(weeksBySpeed.prodigy);
  const medNormal = median(weeksBySpeed.normal);
  const medSlow = median(weeksBySpeed.slow);
  const medProject = median(weeksBySpeed.project);
  console.log(`  Prodigio: ${medProdigy} sem · Estándar: ${medNormal} sem · Lento: ${medSlow} sem · Proyecto Largo: ${medProject} sem`);

  for (const s of strategies) {
    const wr1 = ((stats[s].wins[0] / stats[s].matches[0]) * 100).toFixed(1);
    const wr2 = ((stats[s].wins[1] / stats[s].matches[1]) * 100).toFixed(1);
    const wr3 = ((stats[s].wins[2] / stats[s].matches[2]) * 100).toFixed(1);
    const t1 = stats[s].titles[0];
    const t2 = stats[s].titles[1];
    const t3 = stats[s].titles[2];
    console.log(
      `  Estrategia ${s.padEnd(9)} | WR T1: ${wr1}%  T2: ${wr2}%  T3: ${wr3}% | Títulos T1: ${String(t1).padStart(3)}  T2: ${String(t2).padStart(3)}  T3: ${String(t3).padStart(3)}`
    );
  }

  const avgProjectOvr =
    stats.B.projectEndOvrs.reduce((s, v) => s + v, 0) / Math.max(1, stats.B.projectEndOvrs.length);
  console.log(`  Proyecto Largo (POT 94+) en Estrategia B al final de T3: OVR promedio = ${avgProjectOvr.toFixed(2)} (n=${stats.B.projectEndOvrs.length})`);

  // Verify ALL Plan v3 pass criteria!
  const aT1 = Math.max(1, stats.A.titles[0]);
  const aT3 = Math.max(1, stats.A.titles[2]);

  const ratioBT1 = stats.B.titles[0] / aT1;
  const ratioBT3 = stats.B.titles[2] / aT3;
  const ratioCT1 = stats.C.titles[0] / aT1;
  const ratioCT3 = stats.C.titles[2] / aT3;
  const ratioCET1 = stats["C-exploit"].titles[0] / aT1;
  const ratioCET3 = stats["C-exploit"].titles[2] / aT3;

  console.log("\nRatios de títulos vs Estrategia A (Base Veteranos):");
  console.log(`  B T1/A: ${ratioBT1.toFixed(2)}x (>= 0.80) | B T3/A: ${ratioBT3.toFixed(2)}x (>= 1.00)`);
  console.log(`  C T1/A: ${ratioCT1.toFixed(2)}x (<= 0.35) | C T3/A: ${ratioCT3.toFixed(2)}x (>= 0.75)`);
  console.log(`  C-exploit T1/A: ${ratioCET1.toFixed(2)}x (<= 0.45) | C-exploit T3/A: ${ratioCET3.toFixed(2)}x (>= 0.75)`);

  assert.ok(Math.abs(medProdigy - 6) <= 1.5, `Mediana Prodigio fuera de rango: ${medProdigy}`);
  assert.ok(Math.abs(medNormal - 10) <= 1.5, `Mediana Estándar fuera de rango: ${medNormal}`);
  assert.ok(Math.abs(medSlow - 14.5) <= 1.5, `Mediana Lento fuera de rango: ${medSlow}`);
  assert.ok(Math.abs(medProject - 19.5) <= 1.5, `Mediana Proyecto Largo fuera de rango: ${medProject}`);

  assert.ok(ratioBT1 >= 0.8, `Fallo B T1/A: ${ratioBT1.toFixed(2)} < 0.80`);
  assert.ok(ratioBT3 >= 1.0, `Fallo B T3/A: ${ratioBT3.toFixed(2)} < 1.00`);
  assert.ok(ratioCT1 <= 0.35, `Fallo C T1/A: ${ratioCT1.toFixed(2)} > 0.35`);
  assert.ok(ratioCT3 >= 0.75, `Fallo C T3/A: ${ratioCT3.toFixed(2)} < 0.75`);
  assert.ok(ratioCET1 <= 0.45, `Fallo C-exploit T1/A: ${ratioCET1.toFixed(2)} > 0.45`);
  assert.ok(ratioCET3 >= 0.75, `Fallo C-exploit T3/A: ${ratioCET3.toFixed(2)} < 0.75`);
  assert.ok(avgProjectOvr >= 90, `Fallo Proyecto Largo T3 OVR: ${avgProjectOvr.toFixed(2)} < 90`);

  console.log("\n✓ TODOS LOS CRITERIOS DE CALIBRACIÓN Y PRUEBAS UNITARIAS SUPERADOS.");
}

runLegendRealProTests();
runManagerAntiExploitTests();
runHeadlessBalanceCalibration();

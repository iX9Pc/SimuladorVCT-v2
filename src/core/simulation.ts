import { draftTeamComp } from "./composition.ts";
import { DEFAULT_EXP } from "./constants.ts";
import { getMapConfig } from "./maps.ts";
import { runCoachVeto } from "./veto.ts";
import type {
  AxisRecord,
  ClutchInfo,
  Coach,
  CoachTier,
  EconType,
  HighlightEvent,
  KillEvent,
  LiveTimeoutPrompt,
  MapConfig,
  MapName,
  MatchResult,
  MatchTeamState,
  MatchUnit,
  Player,
  ReviveEvent,
  RoundResult,
  ScheduledMap,
  SeriesFormat,
  SeriesOptions,
  SeriesResult,
  SimOptions,
  TacticalDirective,
  TeamInput,
  TimeoutEvent
} from "./types.ts";

const SAGE_ULT_COST = 8;
const CLOVE_ULT_COST = 7;

interface ClovePendingUlt {
  ti: 0 | 1;
  unit: MatchUnit;
  id: string;
  duelsLeft: number;
  reviveIdx: number;
}

function createUltTracker(teams: [MatchTeamState, MatchTeamState]): Record<string, number> {
  const pts: Record<string, number> = {};
  for (const ti of [0, 1] as const) {
    teams[ti].units.forEach((_, idx) => {
      pts[`${ti}-${idx}`] = 0;
    });
  }
  return pts;
}

function resetUltTracker(pts: Record<string, number>): void {
  for (const k of Object.keys(pts)) pts[k] = 0;
}

function addUltPoint(pts: Record<string, number>, id: string, amount = 1): void {
  pts[id] = Math.min(8, (pts[id] || 0) + amount);
}

function runCombatLoop(params: {
  teams: [MatchTeamState, MatchTeamState];
  mapMod: MapConfig;
  ultPts: Record<string, number>;
  evalStrengths: (
    a: MatchUnit,
    b: MatchUnit,
    first: boolean,
    al: [MatchUnit[], MatchUnit[]],
    idOf: (ti: 0 | 1, u: MatchUnit) => string
  ) => [number, number];
}): {
  ev: KillEvent[];
  revives: ReviveEvent[];
  al: [MatchUnit[], MatchUnit[]];
  cs: [Omit<ClutchInfo, "won"> | null, Omit<ClutchInfo, "won"> | null];
} {
  const { teams, mapMod, ultPts, evalStrengths } = params;
  const al: [MatchUnit[], MatchUnit[]] = [teams[0].units.slice(), teams[1].units.slice()];
  const ev: KillEvent[] = [];
  const revives: ReviveEvent[] = [];
  const cs: [Omit<ClutchInfo, "won"> | null, Omit<ClutchInfo, "won"> | null] = [null, null];
  const idOf = (ti: 0 | 1, u: MatchUnit) => `${ti}-${teams[ti].units.indexOf(u)}`;

  const deadSet = new Set<string>();
  const revivedOnce = new Set<string>();
  let clovePending: ClovePendingUlt | null = null;
  let last: { kt: 0 | 1; k: MatchUnit; v: MatchUnit } | null = null;
  let first = true;
  let safetyCounter = 0;

  while (al[0].length > 0 && al[1].length > 0 && safetyCounter < 20) {
    safetyCounter++;
    const pickUnit = (ti: 0 | 1): MatchUnit => {
      if (first) return wpick(al[ti], mapMod);
      // If Clove just self-revived, she aggressively seeks a duel to secure her kill/assist
      if (clovePending && clovePending.ti === ti && al[ti].includes(clovePending.unit) && Math.random() < 0.65) {
        return clovePending.unit;
      }
      return rnd(al[ti]);
    };

    const a = pickUnit(0);
    const b = pickUnit(1);
    const [s0, s1] = evalStrengths(a, b, first, al, idOf);

    const kt: 0 | 1 = Math.random() < s0 / (s0 + s1) ? 0 : 1;
    const vt: 0 | 1 = kt === 0 ? 1 : 0;
    const k = kt ? b : a;
    const v = kt ? a : b;
    const kId = idOf(kt, k);
    const vId = idOf(vt, v);
    const mates = al[kt].filter((u) => u !== k);
    const assistId = mates.length && Math.random() < 0.45 ? idOf(kt, rnd(mates)) : null;

    ev.push({
      k: kId,
      v: vId,
      fb: first,
      tr: Boolean(last && last.kt !== kt && v === last.k),
      as: assistId
    });

    // Award ult orbs for kill & death (only if not currently in active Clove self-revive state)
    if (!clovePending || clovePending.id !== kId) addUltPoint(ultPts, kId, 1);
    if (!clovePending || clovePending.id !== vId) addUltPoint(ultPts, vId, 1);

    last = { kt, k, v };
    first = false;
    al[vt] = al[vt].filter((u) => u !== v);
    deadSet.add(vId);

    // Resolve active Clove "No Me Muero" ult window
    if (clovePending) {
      if (vId === clovePending.id) {
        // Clove was killed before securing a kill/assist
        revives[clovePending.reviveIdx].succeeded = false;
        clovePending = null;
      } else if (kId === clovePending.id || assistId === clovePending.id) {
        // Clove secured a kill or assist -> permanent revive confirmed!
        revives[clovePending.reviveIdx].succeeded = true;
        clovePending = null;
      } else {
        clovePending.duelsLeft--;
        if (clovePending.duelsLeft <= 0) {
          // Clove ult timer expired without kill or assist -> Clove dies back
          revives[clovePending.reviveIdx].succeeded = false;
          al[clovePending.ti] = al[clovePending.ti].filter((u) => u !== clovePending!.unit);
          deadSet.add(clovePending.id);
          clovePending = null;
        }
      }
    }

    // Check Clove Ultimate (No Me Muero): Clove can self-revive upon dying if 7 orbs ready & enemies remain
    if (
      !clovePending &&
      v.agent === "Clove" &&
      (ultPts[vId] || 0) >= CLOVE_ULT_COST &&
      !revivedOnce.has(vId) &&
      al[kt].length > 0 &&
      Math.random() < 0.78
    ) {
      ultPts[vId] = 0;
      revivedOnce.add(vId);
      deadSet.delete(vId);
      al[vt].push(v);
      const reviveIdx = revives.length;
      revives.push({
        type: "CLOVE_ULT",
        agent: "Clove",
        casterId: vId,
        targetId: vId,
        afterEventIdx: ev.length,
        succeeded: false
      });
      clovePending = { ti: vt, unit: v, id: vId, duelsLeft: 2, reviveIdx };
    }

    // Check Sage Ultimate (Resurrección): alive Sage with 8 orbs can revive a dead teammate while round is active
    if (al[0].length > 0 && al[1].length > 0) {
      for (const ti of [0, 1] as const) {
        const sageUnit = al[ti].find((u) => u.agent === "Sage");
        if (!sageUnit) continue;
        const sageId = idOf(ti, sageUnit);
        if ((ultPts[sageId] || 0) < SAGE_ULT_COST) continue;
        const revivableDead = teams[ti].units.filter((u) => {
          const uid = idOf(ti, u);
          return deadSet.has(uid) && !revivedOnce.has(uid);
        });
        if (revivableDead.length === 0) continue;
        const shouldCast = al[ti].length <= al[1 - ti].length ? Math.random() < 0.85 : Math.random() < 0.45;
        if (!shouldCast) continue;

        // Revive highest-impact fallen teammate
        revivableDead.sort((u1, u2) => u2.p.aim + u2.p.clutch - (u1.p.aim + u1.p.clutch));
        const target = revivableDead[0];
        const targetId = idOf(ti, target);
        ultPts[sageId] = 0;
        revivedOnce.add(targetId);
        deadSet.delete(targetId);
        al[ti].push(target);
        revives.push({
          type: "SAGE_RES",
          agent: "Sage",
          casterId: sageId,
          targetId,
          afterEventIdx: ev.length,
          succeeded: true
        });
        break;
      }
    }

    for (const i of [0, 1] as const) {
      if (al[i].length === 1 && al[1 - i].length >= 2 && !cs[i]) {
        cs[i] = { id: idOf(i, al[i][0]), x: al[1 - i].length };
      }
    }
  }

  // If round ended while Clove ult was still pending without kill/assist, expire Clove cleanly
  if (clovePending) {
    revives[clovePending.reviveIdx].succeeded = false;
    al[clovePending.ti] = al[clovePending.ti].filter((u) => u !== clovePending!.unit);
    clovePending = null;
  }

  // Round-end passive +1 ult orb for all players
  for (const ti of [0, 1] as const) {
    teams[ti].units.forEach((_, idx) => addUltPoint(ultPts, `${ti}-${idx}`, 1));
  }

  return { ev, revives, al, cs };
}

const gauss = () =>
  Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

const rnd = <T,>(a: readonly T[]): T => a[(Math.random() * a.length) | 0];

function wpick(a: MatchUnit[], mapMod: MapConfig): MatchUnit {
  const w = a.map((u) => {
    const opW = u.isOpBoost ? 1.12 : u.hushMastery >= 0.9 ? 1.1 : 1.0;
    return Math.pow((u.p.entry * (mapMod ? mapMod.entry : 1) * opW) / 100, 3);
  });
  const t = w.reduce((x, y) => x + y, 0);
  let r = Math.random() * t;
  for (let i = 0; i < a.length; i++) {
    r -= w[i];
    if (r <= 0) return a[i];
  }
  return a[0];
}

function calcStrength(
  u: MatchUnit,
  open: boolean,
  clu: boolean,
  econ: number,
  igm: number,
  mapMod: MapConfig,
  roundType: EconType,
  isAtkNow: boolean,
  compBonuses: AxisRecord,
  eqBonus: number,
  exp: number
): number {
  const p = u.p;
  let effEcon = econ;
  if (u.ecoBoost > 1 && (roundType === "Eco" || roundType === "Force")) {
    effEcon = Math.min(1.0, econ * u.ecoBoost);
  }

  const agentMult = 1 + ((u.agentFit || 86) - 86) / 380 + (u.comfort ? 0.008 : -0.012);
  const opMult = u.isOpBoost && roundType === "Full" ? (open ? 1.05 : 1.025) : 1.0;
  const hushMult = u.hushMastery >= 0.9 ? (open ? 1.035 : 1.02) : u.hushMastery > 0 ? 1.012 : 1.0;

  const b = compBonuses;
  const phaseMult =
    1 +
    (eqBonus || 0) +
    b.macro * 0.45 +
    (open ? b.entrada * 0.7 : b.util * 0.55) +
    (isAtkNow ? b.entrada * 0.35 : b.defensa * 0.65) +
    (clu ? b.defensa * 0.5 : 0);

  const aim = p.aim * mapMod.aim;
  const fd = p.fd * mapMod.fd;
  const ent = p.entry * mapMod.entry;
  const util = p.util * mapMod.util;

  let s = open
    ? aim * 0.5 + fd * 0.3 + ent * 0.2
    : aim * 0.6 + util * 0.15 + ent * 0.1 + fd * 0.15;
  s = s * u.form * effEcon * igm * agentMult * opMult * hushMult * phaseMult;
  if (clu) s += (p.clutch * mapMod.clu - 80) * 0.4;
  return Math.pow(Math.max(s, 1) / 100, exp);
}

export function simMatch(
  tLeft: TeamInput,
  tRight: TeamInput,
  mapSpec: MapName | ScheduledMap,
  options: SimOptions = {}
): MatchResult {
  const exp = options.exp ?? DEFAULT_EXP;
  const mapName: MapName = typeof mapSpec === "string" ? mapSpec : mapSpec.mapName;
  const mapMod = getMapConfig(mapName);
  const leftStartsAtk =
    typeof mapSpec === "object" && mapSpec.atkTeamName ? mapSpec.atkTeamName === tLeft.name : true;

  const comps = [
    draftTeamComp(tLeft, mapName, options.metaPatch),
    draftTeamComp(tRight, mapName, options.metaPatch)
  ] as [
    ReturnType<typeof draftTeamComp>,
    ReturnType<typeof draftTeamComp>
  ];

  const teams = ([tLeft, tRight] as const).map((t, ti): MatchTeamState => ({
    name: t.name,
    coach: t.coach,
    comp: comps[ti],
    units: t.players
      .filter((p) => !p.sub)
      .slice(0, 5)
      .map((p, idx): MatchUnit => {
        const ag = comps[ti].assignments[idx];
        const mgrMod = typeof p._mgrMod === "number" ? p._mgrMod : 0;
        const persistentBonus =
          typeof p._mgrMod !== "number" && options.getPersistentFormBonus
            ? options.getPersistentFormBonus(p.n)
            : 0;
        return {
          p,
          agent: ag.agent,
          agentRole: ag.role,
          agentFit: ag.mapFit,
          comfort: ag.comfort,
          isOpBoost: ag.isOpBoost,
          hushMastery: ag.hushMastery,
          ecoBoost: ag.ecoBoost,
          form:
            1 +
            mgrMod +
            persistentBonus +
            gauss() *
              ((0.015 +
                (100 - p.cons) / 1250 +
                ((100 - p.conf) / 1250) * (1 - (t.coach.dev - 70) / 150)) *
                (1 - (t.coach.disc - 70) / 250))
        };
      })
  })) as [MatchTeamState, MatchTeamState];

  const igm = teams.map((t, idx) => {
    const rawT = idx === 0 ? tLeft : tRight;
    const prepBonus = rawT.mapPrep?.[mapName] ?? 0;
    return (
      1 +
      prepBonus +
      (Math.max(...t.units.map((u) => u.p.igl)) * mapMod.igl - 80) / 800 +
      (t.coach.macro * mapMod.igl - 80) / 1000
    );
  });

  const sc: [number, number] = [0, 0];
  let cr: [number, number] = [800, 800];
  let ls: [number, number] = [0, 0];
  const timeoutsLeft: [number, number] = [2, 2];
  const timeoutActive: [number, number] = [0, 0];
  const ultPts = createUltTracker(teams);
  const rounds: RoundResult[] = [];
  let n = 0;

  while (true) {
    n++;
    if (n === 13 || n === 25) {
      if (n === 13) {
        cr = [800, 800];
        ls = [0, 0];
      }
      resetUltTracker(ultPts);
    }
    const ot = n > 24;
    const pist = n === 1 || n === 13;

    const leftIsAtkNow =
      n <= 12 ? leftStartsAtk : !ot ? !leftStartsAtk : n % 2 === 1 ? leftStartsAtk : !leftStartsAtk;
    const sideBias0 = leftIsAtkNow ? mapMod.atkBias : mapMod.defBias;
    const sideBias1 = leftIsAtkNow ? mapMod.defBias : mapMod.atkBias;

    const tp = ([0, 1] as const).map((i): [EconType, number, number] =>
      pist
        ? ["Pistol", 1, 800]
        : ot
          ? ["Full", 1, 0]
          : cr[i] >= 3900
            ? ["Full", 1, 3900]
            : cr[i] >= 2400
              ? ["Force", 0.9, 2400]
              : ["Eco", 0.72, 0]
    );

    const calledTimeouts: TimeoutEvent[] = [];
    for (const i of [0, 1] as const) {
      if (!pist && timeoutsLeft[i] > 0 && (ls[i] === 3 || (n >= 10 && ls[i] === 2 && sc[1 - i] >= 11))) {
        timeoutsLeft[i]--;
        timeoutActive[i] = 2;
        calledTimeouts.push({
          ti: i,
          coach: teams[i].coach.n,
          team: teams[i].name,
          scoreCtx: `[${sc[0]}-${sc[1]}]`
        });
      }
    }

    const adp = ([0, 1] as const).map((i) => {
      const flexBoost = 1 + Math.max(0, teams[i].comp.bonuses.flex) * 0.5;
      let base = !pist && ls[i] >= 2 ? 1 + ((teams[i].coach.adapt - 75) / 600) * flexBoost : 1;
      if (timeoutActive[i] > 0) base *= 1 + ((teams[i].coach.adapt - 68) / 380) * flexBoost;
      return base;
    });

    const roundSwing = ([0, 1] as const).map(
      (i) => 1 + gauss() * (0.012 + teams[i].comp.varianceBoost)
    );

    const idOf = (ti: 0 | 1, u: MatchUnit) => `${ti}-${teams[ti].units.indexOf(u)}`;
    const { ev, revives, al, cs } = runCombatLoop({
      teams,
      mapMod,
      ultPts,
      evalStrengths: (a, b, first, alive) => {
        const s0 = calcStrength(
          a,
          first,
          alive[0].length === 1 && alive[1].length >= 2,
          tp[0][1],
          igm[0] * adp[0] * sideBias0 * roundSwing[0] * (first ? 1 + (teams[0].coach.micro - 80) / 800 : 1),
          mapMod,
          tp[0][0],
          leftIsAtkNow,
          teams[0].comp.bonuses,
          teams[0].comp.eqBonus,
          exp
        );
        const s1 = calcStrength(
          b,
          first,
          alive[1].length === 1 && alive[0].length >= 2,
          tp[1][1],
          igm[1] * adp[1] * sideBias1 * roundSwing[1] * (first ? 1 + (teams[1].coach.micro - 80) / 800 : 1),
          mapMod,
          tp[1][0],
          !leftIsAtkNow,
          teams[1].comp.bonuses,
          teams[1].comp.eqBonus,
          exp
        );
        return [s0, s1];
      }
    });

    const win: 0 | 1 = al[0].length ? 0 : 1;
    const before: [number, number] = [sc[0], sc[1]];
    const cl: ClutchInfo | null = cs[win] ? { ...cs[win]!, won: true } : null;

    const nm = (id: string) => {
      const [t, i] = id.split("-").map(Number);
      return teams[t].units[i].p.n;
    };
    const agOf = (id: string) => {
      const [t, i] = id.split("-").map(Number);
      return teams[t].units[i].agent;
    };

    const cnt: Record<string, number> = {};
    ev.forEach((e) => {
      cnt[e.k] = (cnt[e.k] || 0) + 1;
    });

    const ctx = `[${before[0]}-${before[1]}]`;
    const tn = teams[win].name;
    const hl: HighlightEvent[] = [];
    const end =
      before[win] === 12
        ? " Con esa ronda cierra el mapa."
        : before[1 - win] === 12
          ? " Evita el match point rival."
          : "";

    calledTimeouts.forEach((to) => {
      hl.push({
        r: n,
        t: "to",
        x: `TIMEOUT TÁCTICO: DT ${to.coach} (${to.team}) pide pausa en ${to.scoreCtx} para ajustar lecturas (+Adaptación ${teams[to.ti].coach.adapt}).`
      });
    });

    const isDecisiveRound = n === 12 || n >= 22 || (tp[win][0] === "Eco" && tp[1 - win][0] === "Full");
    for (const id in cnt) {
      const c = cnt[id];
      const name = nm(id);
      const ag = agOf(id);
      if (c === 5) {
        hl.push({
          r: n,
          t: "ace",
          x:
            rnd([
              `ACE de ${name} (${ag}): limpia a los cinco rivales en R${n} ${ctx}.`,
              `R${n} ${ctx}: ${name} con ${ag} borra al equipo rival completo (ACE).`,
              `${name} (${ag}) firma un ACE monumental en R${n} ${ctx}.`
            ]) + end
        });
      } else if (c === 4) {
        hl.push({ r: n, t: "mk", x: `${name} (${ag}) conecta un 4K decisivo en R${n} ${ctx}.${end}` });
      } else if (c === 3 && isDecisiveRound) {
        hl.push({ r: n, t: "mk", x: `Triple kill clave de ${name} (${ag}) en ronda crítica (R${n} ${ctx}).${end}` });
      }
    }

    if (cl && cl.x >= 2) {
      hl.unshift({
        r: n,
        t: cl.x >= 3 ? "ace" : "cl",
        x:
          rnd([
            `R${n} ${ctx}: CLUTCH 1v${cl.x} de ${nm(cl.id)} (${agOf(cl.id)}) para ${tn}.`,
            `${nm(cl.id)} (${agOf(cl.id)}) resuelve un 1v${cl.x} en R${n} ${ctx}.`,
            `1v${cl.x} imposible: ${nm(cl.id)} (${agOf(cl.id)}) salva R${n} ${ctx} para ${tn}.`
          ]) + end
      });
    }

    if (tp[win][0] === "Eco" && tp[1 - win][0] === "Full") {
      hl.push({
        r: n,
        t: "up",
        x: `Batacazo eco (Thrifty): ${tn} gana R${n} ${ctx} contra un full buy.`
      });
    }

    for (const i of [0, 1] as const) {
      const w = i === win;
      cr[i] =
        Math.min(9000, Math.max(0, cr[i] - tp[i][2] * (w ? 0.5 : 1))) +
        (w ? 3000 : 1900 + 500 * Math.min(ls[i], 2));
      ls[i] = w ? 0 : ls[i] + 1;
      if (timeoutActive[i] > 0) timeoutActive[i]--;
    }

    if (ot) cr = [5000, 5000];
    sc[win]++;

    const survivors = Array.from(
      new Set([...al[0].map((u) => idOf(0, u)), ...al[1].map((u) => idOf(1, u))])
    );
    rounds.push({
      n,
      before,
      win,
      econ: [tp[0][0], tp[1][0]],
      ev,
      revives: revives.length > 0 ? revives : undefined,
      cl,
      hl,
      timeouts: calledTimeouts,
      survivors,
      score: [sc[0], sc[1]]
    });

    if (((sc[0] >= 13 || sc[1] >= 13) && Math.abs(sc[0] - sc[1]) >= 2) || n >= 100) break;
  }

  return {
    teams,
    comps,
    rounds,
    sc,
    mapName,
    leftStartsAtk,
    pickedBy: typeof mapSpec === "object" ? mapSpec.pickedBy : "VCT",
    sideChooser: typeof mapSpec === "object" ? mapSpec.sideChooser : tLeft.name,
    sideChosen: typeof mapSpec === "object" ? mapSpec.sideChosen : "ATK"
  };
}

export function calcCoachOvr(coach: Coach): number {
  return Math.round(
    coach.macro * 0.28 +
      coach.micro * 0.22 +
      coach.adapt * 0.26 +
      coach.disc * 0.14 +
      coach.dev * 0.1
  );
}

export function getCoachTier(coach: Coach): CoachTier {
  const ovr = calcCoachOvr(coach);
  if (ovr >= 87) return "mastermind";
  if (ovr >= 78) return "tactical";
  return "basic";
}

interface PlayedTelemetry {
  sc: [number, number];
  ls: [number, number];
  cr: [number, number];
  timeoutsLeft: [number, number];
  lastUserTimeoutRound: number;
  fbMy: number;
  fbTotal: number;
  myFbPct: number;
  myManAdvThrown: number;
  enemyClutchesWon: number;
  enemyMvpId: string | null;
  enemyMvpName: string | null;
  enemyMvpKills: number;
  myHotName: string | null;
  myHotKills: number;
  myEcoLosses: number;
  nextRoundIsAtk: boolean;
  nextRoundEcon: EconType;
}

function analyzePlayedTelemetry(
  map: MatchResult,
  shownRounds: number,
  teamIdx: 0 | 1
): PlayedTelemetry {
  const oppIdx: 0 | 1 = teamIdx === 0 ? 1 : 0;
  const sc: [number, number] = [0, 0];
  let cr: [number, number] = [800, 800];
  let ls: [number, number] = [0, 0];
  const timeoutsLeft: [number, number] = [2, 2];
  let lastUserTimeoutRound = -10;
  let fbMy = 0;
  let fbTotal = 0;
  let myManAdvThrown = 0;
  let enemyClutchesWon = 0;
  let myEcoLosses = 0;
  const enemyKills: Record<string, number> = {};
  const myKills: Record<string, number> = {};

  const played = map.rounds.slice(0, shownRounds);
  for (const r of played) {
    if (r.n === 13) {
      cr = [800, 800];
      ls = [0, 0];
    }
    for (const to of r.timeouts) {
      if (timeoutsLeft[to.ti] > 0) timeoutsLeft[to.ti]--;
      if (to.ti === teamIdx) lastUserTimeoutRound = r.n;
    }
    const fbEv = r.ev.find((e) => e.fb);
    if (fbEv) {
      fbTotal++;
      const fbTeam = Number(fbEv.k.split("-")[0]);
      if (fbTeam === teamIdx) {
        fbMy++;
        if (r.win === oppIdx) myManAdvThrown++;
      }
    }
    if (r.win === oppIdx && r.cl && r.cl.won) {
      enemyClutchesWon++;
    }
    for (const ev of r.ev) {
      const kTeam = Number(ev.k.split("-")[0]);
      if (kTeam === oppIdx) {
        enemyKills[ev.k] = (enemyKills[ev.k] || 0) + 1;
      } else if (kTeam === teamIdx) {
        myKills[ev.k] = (myKills[ev.k] || 0) + 1;
      }
    }
    if (r.win !== teamIdx && (r.econ[teamIdx] === "Eco" || r.econ[teamIdx] === "Force")) {
      myEcoLosses++;
    }

    const spend = (t: EconType) => (t === "Pistol" ? 800 : t === "Full" ? 3900 : t === "Force" ? 2400 : 0);
    const ot = r.n > 24;
    for (const i of [0, 1] as const) {
      const w = i === r.win;
      cr[i] =
        Math.min(9000, Math.max(0, cr[i] - (ot ? 0 : spend(r.econ[i]) * (w ? 0.5 : 1)))) +
        (w ? 3000 : 1900 + 500 * Math.min(ls[i], 2));
      ls[i] = w ? 0 : ls[i] + 1;
    }
    if (ot) cr = [5000, 5000];
    sc[r.win]++;
  }

  let enemyMvpId: string | null = null;
  let enemyMvpKills = 0;
  for (const [id, k] of Object.entries(enemyKills)) {
    if (k > enemyMvpKills) {
      enemyMvpKills = k;
      enemyMvpId = id;
    }
  }
  const enemyMvpName = enemyMvpId
    ? map.teams[oppIdx].units[Number(enemyMvpId.split("-")[1])]?.p.n ?? null
    : null;

  let myHotId: string | null = null;
  let myHotKills = 0;
  for (const [id, k] of Object.entries(myKills)) {
    if (k > myHotKills) {
      myHotKills = k;
      myHotId = id;
    }
  }
  const myHotName = myHotId
    ? map.teams[teamIdx].units[Number(myHotId.split("-")[1])]?.p.n ?? null
    : null;

  const nextRoundNum = shownRounds + 1;
  const nextOt = nextRoundNum > 24;
  const nextPist = nextRoundNum === 1 || nextRoundNum === 13;
  const leftIsAtkNext =
    nextRoundNum <= 12
      ? map.leftStartsAtk
      : !nextOt
        ? !map.leftStartsAtk
        : nextRoundNum % 2 === 1
          ? map.leftStartsAtk
          : !map.leftStartsAtk;
  const nextRoundIsAtk = teamIdx === 0 ? leftIsAtkNext : !leftIsAtkNext;
  const nextRoundEcon: EconType = nextPist
    ? "Pistol"
    : nextOt
      ? "Full"
      : cr[teamIdx] >= 3900
        ? "Full"
        : cr[teamIdx] >= 2400
          ? "Force"
          : "Eco";

  return {
    sc,
    ls,
    cr,
    timeoutsLeft,
    lastUserTimeoutRound,
    fbMy,
    fbTotal,
    myFbPct: fbTotal > 0 ? Math.round((fbMy / fbTotal) * 100) : 50,
    myManAdvThrown,
    enemyClutchesWon,
    enemyMvpId,
    enemyMvpName,
    enemyMvpKills,
    myHotName,
    myHotKills,
    myEcoLosses,
    nextRoundIsAtk,
    nextRoundEcon
  };
}

export function shouldCoachCallLiveTimeout(
  map: MatchResult,
  shownRounds: number,
  userTeamIdx: 0 | 1,
  userTimeoutsCalledThisMap: number,
  lastPromptedRound: number
): { trigger: boolean; reason: string } {
  if (shownRounds < 3 || shownRounds >= map.rounds.length) {
    return { trigger: false, reason: "" };
  }
  if (userTimeoutsCalledThisMap >= 2) return { trigger: false, reason: "" };
  const nextRoundNum = shownRounds + 1;
  if (nextRoundNum === 13) return { trigger: false, reason: "" }; // Pistol cambio de lado
  if (shownRounds - lastPromptedRound < 3) return { trigger: false, reason: "" };

  const tel = analyzePlayedTelemetry(map, shownRounds, userTeamIdx);
  const oppIdx: 0 | 1 = userTeamIdx === 0 ? 1 : 0;
  const coach = map.teams[userTeamIdx].coach;
  const tier = getCoachTier(coach);
  const myLs = tel.ls[userTeamIdx];
  const deficit = tel.sc[oppIdx] - tel.sc[userTeamIdx];
  const myLead = -deficit;

  // Nunca interrumpir con pausa técnica si acabamos de ganar una ronda o dominamos cómodamente sin racha rival
  if (myLs <= 0) return { trigger: false, reason: "" };
  if (myLead >= 4 && myLs < 3) return { trigger: false, reason: "" };

  if (nextRoundNum >= 25 && myLs >= 1) {
    return { trigger: true, reason: `Prórroga al límite (${tel.sc[0]}-${tel.sc[1]}): lectura decisiva` };
  }
  if (tel.sc[oppIdx] >= 12 && myLs >= 1) {
    return { trigger: true, reason: `Match point rival (${tel.sc[0]}-${tel.sc[1]}): último ajuste clave` };
  }
  if (myLs >= 3) {
    return { trigger: true, reason: `Racha rival de ${myLs} rondas seguidas (${tel.sc[0]}-${tel.sc[1]})` };
  }
  if (tier === "mastermind" && myLs >= 2 && (deficit >= 3 || tel.sc[oppIdx] >= 10)) {
    return {
      trigger: true,
      reason: `Lectura temprana de DT ${coach.n}: frenar momentum rival (${tel.sc[0]}-${tel.sc[1]})`
    };
  }
  if (tier === "tactical" && myLs >= 2 && tel.sc[oppIdx] >= 10) {
    return { trigger: true, reason: `Zona crítica de cierre (${tel.sc[0]}-${tel.sc[1]})` };
  }
  if (shownRounds >= 7 && deficit >= 5 && myLs >= 2) {
    return { trigger: true, reason: `Desventaja crítica de ${deficit} rondas en ${map.mapName}` };
  }
  return { trigger: false, reason: "" };
}

type TimeoutSituation =
  | "overtime"
  | "matchpoint_defense"
  | "threw_man_adv"
  | "opening_bleed"
  | "enemy_carry"
  | "enemy_clutches"
  | "econ_spiral"
  | "side_stall_atk"
  | "side_stall_def";

interface SituationalDirective extends TacticalDirective {
  situations: Array<TimeoutSituation | "any">;
  side: "atk" | "def" | "both";
  avoidWhenHighFb?: boolean;
}

function classifyTimeoutSituation(
  tel: PlayedTelemetry,
  shownRounds: number,
  userTeamIdx: 0 | 1
): TimeoutSituation {
  const oppIdx: 0 | 1 = userTeamIdx === 0 ? 1 : 0;
  const nextRoundNum = shownRounds + 1;

  if (nextRoundNum >= 25) return "overtime";
  if (tel.sc[oppIdx] >= 12) return "matchpoint_defense";
  // Si ganamos bien las aperturas (>= 55%) pero perdimos varias rondas con ventaja numérica, el problema es el cierre/post-plant, NO los duelos iniciales
  if (tel.fbTotal >= 3 && tel.myFbPct >= 55 && tel.myManAdvThrown >= 2) return "threw_man_adv";
  if (tel.fbTotal >= 4 && tel.myFbPct <= 42) return "opening_bleed";
  if (tel.enemyMvpName && tel.enemyMvpKills >= Math.max(7, Math.round(shownRounds * 0.92))) {
    return "enemy_carry";
  }
  if (tel.enemyClutchesWon >= 2) return "enemy_clutches";
  if (tel.myEcoLosses >= 2 || tel.nextRoundEcon === "Eco" || tel.nextRoundEcon === "Force") {
    return "econ_spiral";
  }
  return tel.nextRoundIsAtk ? "side_stall_atk" : "side_stall_def";
}

function buildSituationalDiagnosis(
  situation: TimeoutSituation,
  tier: CoachTier,
  coachName: string,
  coachOvr: number,
  mapName: string,
  oppName: string,
  tel: PlayedTelemetry,
  userTeamIdx: 0 | 1
): string {
  const oppIdx: 0 | 1 = userTeamIdx === 0 ? 1 : 0;
  const mySc = tel.sc[userTeamIdx];
  const oppSc = tel.sc[oppIdx];
  const sideLabel = tel.nextRoundIsAtk ? "ataque" : "defensa";
  const prefix =
    tier === "mastermind"
      ? `Diagnóstico Mastermind (OVR ${coachOvr})`
      : tier === "tactical"
        ? `Lectura táctica de DT ${coachName} (OVR ${coachOvr})`
        : `Pausa de DT ${coachName} (OVR ${coachOvr})`;

  const variants: Record<TimeoutSituation, string[]> = {
    overtime: [
      `${prefix}: prórroga ${mySc}-${oppSc} en ${mapName}. Cada ronda de ${sideLabel} vale el mapa entero; necesitamos máxima disciplina en trades y cero peeks regalados.`,
      `${prefix}: tiempo extra al límite (${mySc}-${oppSc}) ante ${oppName}. ${tel.myHotName ? `${tel.myHotName} viene encendido (${tel.myHotKills}K); ` : ""}ajustemos el plan de ${sideLabel} para quebrar su guion.`
    ],
    matchpoint_defense: [
      `${prefix}: ${oppName} está en match point (${mySc}-${oppSc}). No podemos jugar en piloto automático en ${sideLabel}; hay que sorprender su lectura y forzar errores.`,
      `${prefix}: margen cero en ${mapName} (${mySc}-${oppSc}). Toca enfriar la cabeza, proteger la utilidad clave y pelear cada metro en ${sideLabel}.`
    ],
    threw_man_adv: [
      `${prefix}: estamos ganando el ${tel.myFbPct}% de las aperturas, pero regalamos ${tel.myManAdvThrown} rondas con ventaja numérica por desorden en mid-round y post-plant. El problema no es el primer duelo: hay que cerrar en bloque.`,
      `${prefix}: buen trabajo inicial (${tel.myFbPct}% en primeras bajas), pero ${oppName} nos remonta los 5v4 (${tel.myManAdvThrown} ventajas desperdiciadas). Bajemos revoluciones tras la primera baja y aseguremos crossfires.`
    ],
    opening_bleed: [
      `${prefix}: nos están castigando el inicio de ronda en ${mapName} (solo ${tel.myFbPct}% de primeras bajas). Urge cambiar timings y respaldar con utilidad cada contacto en ${sideLabel}.`,
      `${prefix}: ${oppName} domina los duelos de apertura (${tel.myFbPct}% a nuestro favor). Si no cortamos esas bajas tempranas, llegaremos siempre en desventaja al mid-round.`
    ],
    enemy_carry: [
      `${prefix}: ${tel.enemyMvpName || "el carry rival"} lleva ${tel.enemyMvpKills} bajas y está inclinando ${mapName} para ${oppName}. Hay que aislarlo con doble utilidad y negarle duelos 1v1 cómodos.`,
      `${prefix}: ${tel.enemyMvpName || "la estrella rival"} (${tel.enemyMvpKills}K) nos está rompiendo el esquema en ${sideLabel}. Prioricemos información temprana y trades inmediatos sobre su zona.`
    ],
    enemy_clutches: [
      `${prefix}: ${oppName} ya nos robó ${tel.enemyClutchesWon} rondas en situaciones de clutch. Hay que compactar el cierre de ronda, jugar al reloj y evitar duelos escalonados 1v1.`,
      `${prefix}: estamos cediendo el cierre de las rondas (${tel.enemyClutchesWon} clutches rivales). Reseteemos la calma en los últimos 25 segundos y coordinemos los contactos dobles.`
    ],
    econ_spiral: [
      `${prefix}: economía comprometida (${tel.nextRoundEcon} en la siguiente ronda de ${sideLabel}) tras ${tel.myEcoLosses} rondas económicas perdidas. Necesitamos una llamada inteligente para dañar sus armas o forzar un thrifty.`,
      `${prefix}: ${oppName} está controlando el ritmo económico en ${mapName}. Un ajuste de alto impacto ahora puede fracturar su bonificación y devolvernos rifles completos.`
    ],
    side_stall_atk: [
      `${prefix}: nuestro ataque en ${mapName} (${mySc}-${oppSc}) se volvió predecible para ${oppName}. ${tel.myFbPct >= 55 ? `Aunque respondemos bien en apertura (${tel.myFbPct}%), ` : ""}necesitamos variar el ritmo de ejecuciones, fakes y control de mapa.`,
      `${prefix}: ${oppName} está leyendo nuestras entradas en ataque (${mySc}-${oppSc}). Conviene castigar sus rotaciones rápidas con defaults largos o un split inesperado.`
    ],
    side_stall_def: [
      `${prefix}: la defensa en ${mapName} (${mySc}-${oppSc}) está cediendo demasiado terreno ante ${oppName}. ${tel.myFbPct >= 55 ? `Pese a un sólido ${tel.myFbPct}% en aperturas, ` : ""}toca ajustar posicionamientos, retakes o presión por información.`,
      `${prefix}: ${oppName} nos está moviendo las rotaciones en defensa (${mySc}-${oppSc}). Necesitamos recuperar iniciativa con un plan claro para las próximas rondas.`
    ]
  };

  const pool = variants[situation];
  const pick = pool[Math.floor(Math.random() * pool.length)];
  if (tier === "basic") {
    return `${pick} (Mejora o ficha un Head Coach Táctico/Mastermind para ampliar el repertorio de jugadas.)`;
  }
  return pick;
}

function pickWeightedDirectives(
  pool: SituationalDirective[],
  count: number,
  situation: TimeoutSituation,
  tel: PlayedTelemetry,
  recentIds: Set<string>,
  veryRecentIds: Set<string>,
  alreadyPicked: TacticalDirective[]
): TacticalDirective[] {
  const picked: TacticalDirective[] = [...alreadyPicked];
  const usedIds = new Set(picked.map((p) => p.id));
  const usedTags = new Set(picked.map((p) => p.shortTag));
  const curSide: "atk" | "def" = tel.nextRoundIsAtk ? "atk" : "def";

  const scored = pool
    .filter((d) => !usedIds.has(d.id))
    .filter((d) => d.side === "both" || d.side === curSide)
    .filter((d) => !(d.avoidWhenHighFb && tel.myFbPct >= 58))
    .map((d) => {
      let score = 50;
      if (d.situations.includes(situation)) score += 34;
      else if (d.situations.includes("any")) score += 8;
      if (d.side === curSide) score += 14;
      score += (d.statValue - 75) * 0.45;
      if (veryRecentIds.has(d.id)) score -= 68;
      else if (recentIds.has(d.id)) score -= 34;
      score += Math.random() * 28;
      return { d, score };
    })
    .sort((a, b) => b.score - a.score);

  for (const item of scored) {
    if (picked.length >= count) break;
    if (usedTags.has(item.d.shortTag) && scored.length > count + 2) continue;
    picked.push(item.d);
    usedIds.add(item.d.id);
    usedTags.add(item.d.shortTag);
  }

  // Fallback si el filtro de tags fue demasiado estricto
  if (picked.length < count) {
    for (const item of scored) {
      if (picked.length >= count) break;
      if (usedIds.has(item.d.id)) continue;
      picked.push(item.d);
      usedIds.add(item.d.id);
    }
  }

  return picked;
}

export function generateCoachTimeoutPrompt(
  map: MatchResult,
  mapIdx: number,
  shownRounds: number,
  userTeamIdx: 0 | 1,
  reason: string,
  userTimeoutsCalledThisMap: number,
  recentDirectiveIds: string[] = []
): LiveTimeoutPrompt {
  const coach = map.teams[userTeamIdx].coach;
  const coachOvr = calcCoachOvr(coach);
  const tier = getCoachTier(coach);
  const tel = analyzePlayedTelemetry(map, shownRounds, userTeamIdx);
  const oppIdx: 0 | 1 = userTeamIdx === 0 ? 1 : 0;
  const oppName = map.teams[oppIdx].name;
  const situation = classifyTimeoutSituation(tel, shownRounds, userTeamIdx);

  const baseScale = tier === "mastermind" ? 1.25 : tier === "tactical" ? 1.0 : 0.72;
  const recentSet = new Set(recentDirectiveIds);
  const veryRecentSet = new Set(recentDirectiveIds.slice(0, 6));
  const mvpName = tel.enemyMvpName || "el carry rival";
  const hotName = tel.myHotName || "nuestro duelista";

  const basicPool: SituationalDirective[] = [
    {
      id: "stabilize_default",
      title: "Estabilizar Default & Control",
      shortTag: "CONTROL",
      statGate: "OVR",
      statValue: coachOvr,
      tierRequired: "basic",
      risk: "bajo",
      durationRounds: 2,
      summary: "Reduce errores en mid-round, calma el ritmo y asegura intercambios limpios (+Estabilidad 2 rondas).",
      radarHint: "slow_control",
      situations: ["side_stall_atk", "side_stall_def", "any"],
      side: "both",
      modifiers: { midRoundMult: 1 + 0.032 * baseScale, varianceDelta: -0.008 }
    },
    {
      id: "aggressive_duels",
      title: "Presión Agresiva en Aperturas",
      shortTag: "AGRESIVO",
      statGate: "OVR",
      statValue: coachOvr,
      tierRequired: "basic",
      risk: "alto",
      durationRounds: 2,
      summary: "Busca primeras bajas rápidas para romper el ritmo rival (+Duelos iniciales, mayor varianza).",
      radarHint: "fast_exec",
      situations: ["opening_bleed", "econ_spiral"],
      side: "both",
      avoidWhenHighFb: true,
      modifiers: { openingMult: 1 + 0.055 * baseScale, varianceDelta: 0.01 }
    },
    {
      id: "buddy_system_trades",
      title: "Parejas de Trade Obligatorias",
      shortTag: "TRADES",
      statGate: "DISC",
      statValue: coach.disc,
      tierRequired: "basic",
      risk: "bajo",
      durationRounds: 2,
      summary: "Nadie asoma solo: disciplina de doble contacto para no regalar ventajas numéricas.",
      radarHint: "slow_control",
      situations: ["threw_man_adv", "enemy_clutches", "enemy_carry"],
      side: "both",
      modifiers: { midRoundMult: 1 + 0.034 * baseScale, clutchBonus: 3, varianceDelta: -0.009 }
    },
    {
      id: "fast_rush_hit",
      title: "Golpe Rápido al Sitio Débil",
      shortTag: "EXPLOSIÓN",
      statGate: "MIC",
      statValue: coach.micro,
      tierRequired: "basic",
      risk: "alto",
      durationRounds: 2,
      summary: `Acelera la entrada en ${map.mapName} antes de que ${oppName} complete sus rotaciones.`,
      radarHint: "fast_exec",
      situations: ["side_stall_atk", "econ_spiral", "opening_bleed"],
      side: "atk",
      modifiers: { openingMult: 1 + 0.048 * baseScale, ecoBoost: 0.06, varianceDelta: 0.007 }
    },
    {
      id: "compact_site_anchor",
      title: "Anclaje Compacto de Sitio",
      shortTag: "ANCLA",
      statGate: "MAC",
      statValue: coach.macro,
      tierRequired: "basic",
      risk: "bajo",
      durationRounds: 2,
      summary: "Prioriza supervivencia de anclas y ángulos cruzados en sitio antes de ceder terreno.",
      radarHint: "stack_retake",
      situations: ["side_stall_def", "threw_man_adv", "matchpoint_defense"],
      side: "def",
      modifiers: { midRoundMult: 1 + 0.036 * baseScale, varianceDelta: -0.007 }
    },
    {
      id: "calm_comms_reset",
      title: "Limpieza de Comms & Calma",
      shortTag: "TEMPLE",
      statGate: "DISC",
      statValue: coach.disc,
      tierRequired: "basic",
      risk: "bajo",
      durationRounds: 2,
      summary: "Corta el ruido en voz y ordena prioridades en los últimos 30 segundos de ronda.",
      radarHint: "slow_control",
      situations: ["matchpoint_defense", "overtime", "enemy_clutches"],
      side: "both",
      modifiers: { clutchBonus: 5, midRoundMult: 1 + 0.028 * baseScale, varianceDelta: -0.01 }
    }
  ];

  const tacticalPool: SituationalDirective[] = [
    {
      id: "anti_strat_macro",
      title: "Anti-Strat Macro & Rotaciones",
      shortTag: "MACRO",
      statGate: "MAC",
      statValue: coach.macro,
      tierRequired: "tactical",
      risk: "bajo",
      durationRounds: 3,
      summary: `Reorganiza defaults y timings contra ${oppName} (+Macro y control de mapa durante 3 rondas).`,
      radarHint: "stack_retake",
      situations: ["side_stall_atk", "side_stall_def", "any"],
      side: "both",
      modifiers: {
        midRoundMult: 1 + (0.038 + Math.max(0, coach.macro - 78) * 0.0022),
        openingMult: 1 + 0.018
      }
    },
    {
      id: "utility_setplay",
      title: "Set-Plays de Utilidad & Flashes",
      shortTag: "MICRO",
      statGate: "MIC",
      statValue: coach.micro,
      tierRequired: "tactical",
      risk: "medio",
      durationRounds: 3,
      summary: "Ejecuciones coordinadas de flashes y trades garantizados (+Aperturas y ventaja en forzadas).",
      radarHint: "fast_exec",
      situations: ["opening_bleed", "side_stall_atk", "econ_spiral"],
      side: "both",
      avoidWhenHighFb: true,
      modifiers: {
        openingMult: 1 + (0.045 + Math.max(0, coach.micro - 78) * 0.0024),
        ecoBoost: 0.08
      }
    },
    {
      id: "mental_reset",
      title: "Reset Mental & Protocolo Clutch",
      shortTag: "MENTAL",
      statGate: "DISC",
      statValue: coach.disc,
      tierRequired: "tactical",
      risk: "bajo",
      durationRounds: 3,
      summary: "Corta el tilt tras la racha rival: máxima sangre fría en situaciones 1vX y cierres ajustados.",
      radarHint: "slow_control",
      situations: ["enemy_clutches", "matchpoint_defense", "overtime"],
      side: "both",
      modifiers: {
        clutchBonus: 6 + Math.round(Math.max(0, coach.disc - 75) * 0.35),
        midRoundMult: 1 + 0.03,
        varianceDelta: -0.012
      }
    },
    {
      id: "adapt_tempo",
      title: "Cambio Radical de Tempo",
      shortTag: "ADAPT",
      statGate: "ADP",
      statValue: coach.adapt,
      tierRequired: "tactical",
      risk: "medio",
      durationRounds: 3,
      summary: "Alterna pausas lentas con aceleraciones tardías para descolocar las lecturas del IGL rival.",
      radarHint: "fast_exec",
      situations: ["side_stall_atk", "side_stall_def", "overtime", "any"],
      side: "both",
      modifiers: {
        openingMult: 1 + 0.032,
        midRoundMult: 1 + (0.036 + Math.max(0, coach.adapt - 78) * 0.0024)
      }
    },
    {
      id: "postplant_lockdown",
      title: "Disciplina de Post-Plant & Crossfire",
      shortTag: "POST-PLANT",
      statGate: "DISC",
      statValue: coach.disc,
      tierRequired: "tactical",
      risk: "bajo",
      durationRounds: 3,
      summary: "Cero peeks innecesarios tras plantar o ganar ventaja: ángulos cruzados y juego al tiempo.",
      radarHint: "slow_control",
      situations: ["threw_man_adv", "enemy_clutches", "matchpoint_defense"],
      side: "both",
      modifiers: {
        midRoundMult: 1 + (0.044 + Math.max(0, coach.disc - 78) * 0.002),
        clutchBonus: 5,
        varianceDelta: -0.011
      }
    },
    {
      id: "man_adv_conversion",
      title: "Cierre Clínico de Ventajas 5v4",
      shortTag: "CIERRE",
      statGate: "MAC",
      statValue: coach.macro,
      tierRequired: "tactical",
      risk: "bajo",
      durationRounds: 3,
      summary: "Capitaliza el buen inicio reagrupando el quinteto tras la primera baja sin regalar duelos aislados.",
      radarHint: "slow_control",
      situations: ["threw_man_adv", "overtime"],
      side: "both",
      modifiers: {
        midRoundMult: 1 + (0.046 + Math.max(0, coach.macro - 78) * 0.0022),
        varianceDelta: -0.01
      }
    },
    {
      id: "mid_control_default",
      title: "Toma Metódica de Medio",
      shortTag: "MEDIO",
      statGate: "MAC",
      statValue: coach.macro,
      tierRequired: "tactical",
      risk: "medio",
      durationRounds: 3,
      summary: `Rompe la estructura defensiva de ${oppName} asegurando el centro de ${map.mapName} antes de dividir sitios.`,
      radarHint: "slow_control",
      situations: ["side_stall_atk", "opening_bleed", "any"],
      side: "atk",
      modifiers: {
        midRoundMult: 1 + (0.04 + Math.max(0, coach.macro - 78) * 0.002),
        openingMult: 1 + 0.025
      }
    },
    {
      id: "double_fake_split",
      title: "Doble Fake & Split Tardío",
      shortTag: "FAKE SPLIT",
      statGate: "ADP",
      statValue: coach.adapt,
      tierRequired: "tactical",
      risk: "medio",
      durationRounds: 3,
      summary: "Fuerza rotaciones prematuras con ruido en un extremo y ejecuta el split sobre el sitio vacío.",
      radarHint: "fast_exec",
      situations: ["side_stall_atk", "matchpoint_defense", "overtime"],
      side: "atk",
      modifiers: {
        midRoundMult: 1 + (0.042 + Math.max(0, coach.adapt - 78) * 0.0025),
        openingMult: 1 + 0.022
      }
    },
    {
      id: "silent_lurk_punish",
      title: "Lurk Silencioso a Rotaciones",
      shortTag: "LURK",
      statGate: "ADP",
      statValue: coach.adapt,
      tierRequired: "tactical",
      risk: "medio",
      durationRounds: 3,
      summary: `Castiga las rotaciones agresivas de ${oppName} cortando espaldas en los segundos clave del mid-round.`,
      radarHint: "slow_control",
      situations: ["side_stall_atk", "threw_man_adv", "enemy_carry"],
      side: "atk",
      modifiers: {
        midRoundMult: 1 + (0.041 + Math.max(0, coach.adapt - 78) * 0.0022),
        clutchBonus: 4
      }
    },
    {
      id: "calculated_site_stack",
      title: "Stack Calculado & Lectura de Sitio",
      shortTag: "STACK",
      statGate: "MAC",
      statValue: coach.macro,
      tierRequired: "tactical",
      risk: "alto",
      durationRounds: 2,
      summary: `Sobrecarga el sitio favorito de ${oppName} en ${map.mapName} para destrozar su ejecución y romper su economía.`,
      radarHint: "stack_retake",
      situations: ["side_stall_def", "econ_spiral", "matchpoint_defense"],
      side: "def",
      modifiers: {
        midRoundMult: 1 + (0.048 + Math.max(0, coach.macro - 78) * 0.0024),
        ecoBoost: 0.1,
        varianceDelta: 0.008
      }
    },
    {
      id: "full_util_retake",
      title: "Retake Coordinado con Utilidad Full",
      shortTag: "RETAKE",
      statGate: "MIC",
      statValue: coach.micro,
      tierRequired: "tactical",
      risk: "bajo",
      durationRounds: 3,
      summary: "Cede el contacto inicial para retomar 5v5 sincronizando humos, flashes y mollys sobre el spike.",
      radarHint: "stack_retake",
      situations: ["side_stall_def", "enemy_clutches", "threw_man_adv"],
      side: "def",
      modifiers: {
        midRoundMult: 1 + (0.043 + Math.max(0, coach.micro - 78) * 0.0021),
        clutchBonus: 4,
        varianceDelta: -0.008
      }
    },
    {
      id: "info_aggro_defense",
      title: "Info-Play Agresivo en Defensa",
      shortTag: "INFO-PLAY",
      statGate: "MIC",
      statValue: coach.micro,
      tierRequired: "tactical",
      risk: "alto",
      durationRounds: 2,
      summary: "Pelea un extremo al segundo cero con flash de soporte para ganar mapa e información gratis.",
      radarHint: "fast_exec",
      situations: ["opening_bleed", "side_stall_def", "overtime"],
      side: "def",
      avoidWhenHighFb: true,
      modifiers: {
        openingMult: 1 + (0.052 + Math.max(0, coach.micro - 78) * 0.0024),
        midRoundMult: 1.02,
        varianceDelta: 0.008
      }
    },
    {
      id: "thrifty_trap_econ",
      title: "Trampa de Corta Distancia (Thrifty)",
      shortTag: "ECON",
      statGate: "ADP",
      statValue: coach.adapt,
      tierRequired: "tactical",
      risk: "alto",
      durationRounds: 2,
      summary: "Emboscadas en ángulos cerrados y compra inteligente para robar armas y quebrar la economía rival.",
      radarHint: "stack_retake",
      situations: ["econ_spiral"],
      side: "both",
      modifiers: {
        ecoBoost: 0.14,
        openingMult: 1.03,
        midRoundMult: 1.032,
        varianceDelta: 0.009
      }
    },
    {
      id: "anti_carry_util",
      title: `Utilidad de Aislamiento a ${mvpName}`,
      shortTag: "ANTI-CARRY",
      statGate: "ADP",
      statValue: coach.adapt,
      tierRequired: "tactical",
      risk: "medio",
      durationRounds: 3,
      summary: `Ciega y desplaza de sus ángulos cómodos a ${mvpName}${tel.enemyMvpKills >= 6 ? ` (${tel.enemyMvpKills}K)` : ""} para neutralizar su impacto.`,
      radarHint: "stack_retake",
      situations: ["enemy_carry", "opening_bleed"],
      side: "both",
      modifiers: {
        suppressEnemyMvp: 0.1,
        midRoundMult: 1.032,
        openingMult: 1.02
      }
    },
    {
      id: "play_around_hot_hand",
      title: `Plan Alrededor de ${hotName}`,
      shortTag: "ESTRELLA",
      statGate: "MIC",
      statValue: coach.micro,
      tierRequired: "tactical",
      risk: "medio",
      durationRounds: 3,
      summary: `Vuelca utilidad de soporte y re-peeks para potenciar a ${hotName}${tel.myHotKills >= 5 ? ` (${tel.myHotKills}K)` : ""} en los duelos decisivos.`,
      radarHint: "fast_exec",
      situations: ["matchpoint_defense", "overtime", "side_stall_atk", "any"],
      side: "both",
      modifiers: {
        openingMult: 1 + (0.04 + Math.max(0, coach.micro - 78) * 0.002),
        clutchBonus: 4,
        midRoundMult: 1.028
      }
    }
  ];

  const masterPool: SituationalDirective[] = [
    {
      id: "mastermind_antimvp",
      title: `Jugada Maestra: Aislamiento Total a ${mvpName}`,
      shortTag: "MASTERMIND",
      statGate: "ADP",
      statValue: coach.adapt,
      tierRequired: "mastermind",
      risk: "medio",
      durationRounds: 3,
      summary: `Protocolo de doble utilidad y re-peek coordinado para anular a ${mvpName}${tel.enemyMvpKills >= 6 ? ` (${tel.enemyMvpKills}K)` : ""} + bono macro global.`,
      radarHint: "stack_retake",
      situations: ["enemy_carry", "opening_bleed"],
      side: "both",
      modifiers: {
        suppressEnemyMvp: 0.15,
        midRoundMult: 1.056,
        openingMult: 1.04
      }
    },
    {
      id: "mastermind_econ_fake",
      title: "Jugada Maestra: Trampa Económica & Contragolpe",
      shortTag: "MASTERMIND",
      statGate: "MAC",
      statValue: coach.macro,
      tierRequired: "mastermind",
      risk: "bajo",
      durationRounds: 3,
      summary: "Lectura exacta de economía y rotaciones rivales: doble bonificación en mid-round y rondas de bajo presupuesto.",
      radarHint: "slow_control",
      situations: ["econ_spiral", "side_stall_def", "any"],
      side: "both",
      modifiers: {
        openingMult: 1.048,
        midRoundMult: 1.058,
        clutchBonus: 6,
        ecoBoost: 0.14,
        varianceDelta: -0.01
      }
    },
    {
      id: "mastermind_postplant_choke",
      title: "Jugada Maestra: Estrangulamiento 5v4 & Post-Plant",
      shortTag: "MASTERMIND",
      statGate: "DISC",
      statValue: coach.disc,
      tierRequired: "mastermind",
      risk: "bajo",
      durationRounds: 3,
      summary: "Cierra cada ventaja numérica con timing milimétrico de utilidad y crossfires imposibles de romper.",
      radarHint: "slow_control",
      situations: ["threw_man_adv", "enemy_clutches"],
      side: "both",
      modifiers: {
        midRoundMult: 1.066,
        clutchBonus: 8,
        varianceDelta: -0.013
      }
    },
    {
      id: "mastermind_tempo_overload",
      title: `Jugada Maestra: Sobrecarga de Rotaciones en ${map.mapName}`,
      shortTag: "MASTERMIND",
      statGate: "ADP",
      statValue: coach.adapt,
      tierRequired: "mastermind",
      risk: "medio",
      durationRounds: 3,
      summary: `Desarma la defensa/ataque de ${oppName} combinando presión simultánea en dos carriles y ejecución perfecta.`,
      radarHint: "fast_exec",
      situations: ["side_stall_atk", "side_stall_def", "opening_bleed"],
      side: "both",
      modifiers: {
        openingMult: 1.055,
        midRoundMult: 1.058,
        ecoBoost: 0.08
      }
    },
    {
      id: "mastermind_clutch_protocol",
      title: "Jugada Maestra: Protocolo de Cierre & Sangre Fría",
      shortTag: "MASTERMIND",
      statGate: "DISC",
      statValue: coach.disc,
      tierRequired: "mastermind",
      risk: "bajo",
      durationRounds: 3,
      summary: "Máximo rendimiento bajo presión extrema en match point/OT: control total del tempo y precisión en clutches.",
      radarHint: "slow_control",
      situations: ["matchpoint_defense", "overtime"],
      side: "both",
      modifiers: {
        midRoundMult: 1.06,
        openingMult: 1.045,
        clutchBonus: 9,
        varianceDelta: -0.012
      }
    }
  ];

  let options: TacticalDirective[] = [];
  if (tier === "basic") {
    options = pickWeightedDirectives(basicPool, 2, situation, tel, recentSet, veryRecentSet, []);
  } else if (tier === "tactical") {
    const tacPicks = pickWeightedDirectives(tacticalPool, 3, situation, tel, recentSet, veryRecentSet, []);
    options = tacPicks;
  } else {
    const masterPick = pickWeightedDirectives(masterPool, 1, situation, tel, recentSet, veryRecentSet, []);
    options = pickWeightedDirectives(tacticalPool, 4, situation, tel, recentSet, veryRecentSet, masterPick);
  }

  const diagnosis = buildSituationalDiagnosis(
    situation,
    tier,
    coach.n,
    coachOvr,
    map.mapName,
    oppName,
    tel,
    userTeamIdx
  );

  return {
    mapIdx,
    mapName: map.mapName,
    roundNum: shownRounds + 1,
    teamIdx: userTeamIdx,
    coachName: coach.n,
    coachOvr,
    coachTier: tier,
    reason,
    diagnosis,
    score: [tel.sc[0], tel.sc[1]],
    timeoutsRemaining: Math.max(0, 2 - userTimeoutsCalledThisMap),
    options
  };
}

export function resimulateMapFromCheckpoint(
  map: MatchResult,
  afterRoundCount: number,
  teamIdx: 0 | 1,
  directive: TacticalDirective,
  exp = DEFAULT_EXP
): MatchResult {
  const mapMod = getMapConfig(map.mapName);
  const keptRounds = map.rounds.slice(0, afterRoundCount);
  const tel = analyzePlayedTelemetry(map, afterRoundCount, teamIdx);
  const oppIdx: 0 | 1 = teamIdx === 0 ? 1 : 0;

  const teams = map.teams;
  const igm = teams.map(
    (t) =>
      1 +
      (Math.max(...t.units.map((u) => u.p.igl)) * mapMod.igl - 80) / 800 +
      (t.coach.macro * mapMod.igl - 80) / 1000
  );

  const sc: [number, number] = [tel.sc[0], tel.sc[1]];
  let cr: [number, number] = [tel.cr[0], tel.cr[1]];
  let ls: [number, number] = [tel.ls[0], tel.ls[1]];
  const timeoutsLeft: [number, number] = [tel.timeoutsLeft[0], tel.timeoutsLeft[1]];
  const timeoutActive: [number, number] = [0, 0];

  // Consume user timeout and arm the active tactical directive
  timeoutsLeft[teamIdx] = Math.max(0, timeoutsLeft[teamIdx] - 1);
  timeoutActive[teamIdx] = Math.max(2, directive.durationRounds);
  let directiveLeft = Math.max(2, directive.durationRounds);
  let firstDirectiveRound = true;

  const rounds: RoundResult[] = keptRounds.slice();
  let n = keptRounds.length;

  // Rebuild ult orb tracker from kept rounds so Sage/Clove ult cadence stays accurate
  const ultPts = createUltTracker(teams);
  for (const kr of keptRounds) {
    if (kr.n === 13 || kr.n === 25) resetUltTracker(ultPts);
    for (const ke of kr.ev) {
      addUltPoint(ultPts, ke.k, 1);
      addUltPoint(ultPts, ke.v, 1);
    }
    for (const rv of kr.revives || []) {
      ultPts[rv.casterId] = 0;
    }
    for (const ti of [0, 1] as const) {
      teams[ti].units.forEach((_, idx) => addUltPoint(ultPts, `${ti}-${idx}`, 1));
    }
  }

  while (true) {
    if (((sc[0] >= 13 || sc[1] >= 13) && Math.abs(sc[0] - sc[1]) >= 2) || n >= 100) break;
    n++;
    if (n === 13 || n === 25) {
      if (n === 13) {
        cr = [800, 800];
        ls = [0, 0];
      }
      resetUltTracker(ultPts);
    }
    const ot = n > 24;
    const pist = n === 1 || n === 13;

    const leftIsAtkNow =
      n <= 12 ? map.leftStartsAtk : !ot ? !map.leftStartsAtk : n % 2 === 1 ? map.leftStartsAtk : !map.leftStartsAtk;
    const sideBias0 = leftIsAtkNow ? mapMod.atkBias : mapMod.defBias;
    const sideBias1 = leftIsAtkNow ? mapMod.defBias : mapMod.atkBias;

    const tp = ([0, 1] as const).map((i): [EconType, number, number] =>
      pist
        ? ["Pistol", 1, 800]
        : ot
          ? ["Full", 1, 0]
          : cr[i] >= 3900
            ? ["Full", 1, 3900]
            : cr[i] >= 2400
              ? ["Force", 0.9, 2400]
              : ["Eco", 0.72, 0]
    );

    const calledTimeouts: TimeoutEvent[] = [];
    if (firstDirectiveRound) {
      firstDirectiveRound = false;
      calledTimeouts.push({
        ti: teamIdx,
        coach: teams[teamIdx].coach.n,
        team: teams[teamIdx].name,
        scoreCtx: `[${sc[0]}-${sc[1]}]`,
        directiveTitle: directive.title,
        coachTier: getCoachTier(teams[teamIdx].coach)
      });
    }

    // Rival AI coach can still call its own timeouts normally
    if (!pist && timeoutsLeft[oppIdx] > 0 && (ls[oppIdx] === 3 || (n >= 10 && ls[oppIdx] === 2 && sc[teamIdx] >= 11))) {
      timeoutsLeft[oppIdx]--;
      timeoutActive[oppIdx] = 2;
      calledTimeouts.push({
        ti: oppIdx,
        coach: teams[oppIdx].coach.n,
        team: teams[oppIdx].name,
        scoreCtx: `[${sc[0]}-${sc[1]}]`
      });
    }

    const dirActiveNow = directiveLeft > 0;
    const mods = dirActiveNow ? directive.modifiers : {};

    const adp = ([0, 1] as const).map((i) => {
      const flexBoost = 1 + Math.max(0, teams[i].comp.bonuses.flex) * 0.5;
      let base = !pist && ls[i] >= 2 ? 1 + ((teams[i].coach.adapt - 75) / 600) * flexBoost : 1;
      if (timeoutActive[i] > 0) base *= 1 + ((teams[i].coach.adapt - 68) / 380) * flexBoost;
      if (i === teamIdx && dirActiveNow && mods.midRoundMult) {
        base *= mods.midRoundMult;
      }
      return base;
    });

    const roundSwing = ([0, 1] as const).map((i) => {
      const extraVar = i === teamIdx && dirActiveNow ? mods.varianceDelta || 0 : 0;
      const sigma = Math.max(0.004, 0.012 + teams[i].comp.varianceBoost + extraVar);
      return 1 + gauss() * sigma;
    });

    const idOf = (ti: 0 | 1, u: MatchUnit) => `${ti}-${teams[ti].units.indexOf(u)}`;
    const { ev, revives, al, cs } = runCombatLoop({
      teams,
      mapMod,
      ultPts,
      evalStrengths: (a, b, first, alive, getUnitId) => {
        const dirOpen0 = teamIdx === 0 && dirActiveNow && first && mods.openingMult ? mods.openingMult : 1;
        const dirOpen1 = teamIdx === 1 && dirActiveNow && first && mods.openingMult ? mods.openingMult : 1;
        const ecoMod0 =
          teamIdx === 0 && dirActiveNow && mods.ecoBoost && (tp[0][0] === "Eco" || tp[0][0] === "Force")
            ? Math.min(1, tp[0][1] + mods.ecoBoost)
            : tp[0][1];
        const ecoMod1 =
          teamIdx === 1 && dirActiveNow && mods.ecoBoost && (tp[1][0] === "Eco" || tp[1][0] === "Force")
            ? Math.min(1, tp[1][1] + mods.ecoBoost)
            : tp[1][1];

        const suppress0 =
          teamIdx === 1 && dirActiveNow && mods.suppressEnemyMvp && tel.enemyMvpId === getUnitId(0, a)
            ? 1 - mods.suppressEnemyMvp
            : 1;
        const suppress1 =
          teamIdx === 0 && dirActiveNow && mods.suppressEnemyMvp && tel.enemyMvpId === getUnitId(1, b)
            ? 1 - mods.suppressEnemyMvp
            : 1;

        const cluBonus0 =
          teamIdx === 0 && dirActiveNow && mods.clutchBonus && alive[0].length === 1 && alive[1].length >= 2
            ? 1 + mods.clutchBonus * 0.012
            : 1;
        const cluBonus1 =
          teamIdx === 1 && dirActiveNow && mods.clutchBonus && alive[1].length === 1 && alive[0].length >= 2
            ? 1 + mods.clutchBonus * 0.012
            : 1;

        const s0 =
          calcStrength(
            a,
            first,
            alive[0].length === 1 && alive[1].length >= 2,
            ecoMod0,
            igm[0] * adp[0] * sideBias0 * roundSwing[0] * dirOpen0 * (first ? 1 + (teams[0].coach.micro - 80) / 800 : 1),
            mapMod,
            tp[0][0],
            leftIsAtkNow,
            teams[0].comp.bonuses,
            teams[0].comp.eqBonus,
            exp
          ) *
          suppress0 *
          cluBonus0;

        const s1 =
          calcStrength(
            b,
            first,
            alive[1].length === 1 && alive[0].length >= 2,
            ecoMod1,
            igm[1] * adp[1] * sideBias1 * roundSwing[1] * dirOpen1 * (first ? 1 + (teams[1].coach.micro - 80) / 800 : 1),
            mapMod,
            tp[1][0],
            !leftIsAtkNow,
            teams[1].comp.bonuses,
            teams[1].comp.eqBonus,
            exp
          ) *
          suppress1 *
          cluBonus1;

        return [s0, s1];
      }
    });

    const win: 0 | 1 = al[0].length ? 0 : 1;
    const before: [number, number] = [sc[0], sc[1]];
    const cl: ClutchInfo | null = cs[win] ? { ...cs[win]!, won: true } : null;

    const nm = (id: string) => {
      const [t, i] = id.split("-").map(Number);
      return teams[t].units[i].p.n;
    };
    const agOf = (id: string) => {
      const [t, i] = id.split("-").map(Number);
      return teams[t].units[i].agent;
    };

    const cnt: Record<string, number> = {};
    ev.forEach((e) => {
      cnt[e.k] = (cnt[e.k] || 0) + 1;
    });

    const ctx = `[${before[0]}-${before[1]}]`;
    const tn = teams[win].name;
    const hl: HighlightEvent[] = [];
    const end =
      before[win] === 12
        ? " Con esa ronda cierra el mapa."
        : before[1 - win] === 12
          ? " Evita el match point rival."
          : "";

    calledTimeouts.forEach((to) => {
      hl.push({
        r: n,
        t: "to",
        x: to.directiveTitle
          ? `PAUSA TÁCTICA (${to.team}): DT ${to.coach} ejecuta "${to.directiveTitle}" en ${to.scoreCtx} (${directive.durationRounds} rondas).`
          : `TIMEOUT TÁCTICO: DT ${to.coach} (${to.team}) pide pausa en ${to.scoreCtx} para ajustar lecturas (+Adaptación ${teams[to.ti].coach.adapt}).`
      });
    });

    const isDecisiveRound = n === 12 || n >= 22 || (tp[win][0] === "Eco" && tp[1 - win][0] === "Full");
    for (const id in cnt) {
      const c = cnt[id];
      const name = nm(id);
      const ag = agOf(id);
      if (c === 5) {
        hl.push({ r: n, t: "ace", x: `ACE de ${name} (${ag}): limpia a los cinco rivales en R${n} ${ctx}.${end}` });
      } else if (c === 4) {
        hl.push({ r: n, t: "mk", x: `${name} (${ag}) conecta un 4K decisivo en R${n} ${ctx}.${end}` });
      } else if (c === 3 && isDecisiveRound) {
        hl.push({ r: n, t: "mk", x: `Triple kill clave de ${name} (${ag}) en ronda crítica (R${n} ${ctx}).${end}` });
      }
    }

    if (cl && cl.x >= 2) {
      hl.unshift({
        r: n,
        t: cl.x >= 3 ? "ace" : "cl",
        x: `R${n} ${ctx}: CLUTCH 1v${cl.x} de ${nm(cl.id)} (${agOf(cl.id)}) para ${tn}.${end}`
      });
    }

    if (tp[win][0] === "Eco" && tp[1 - win][0] === "Full") {
      hl.push({ r: n, t: "up", x: `Batacazo eco (Thrifty): ${tn} gana R${n} ${ctx} contra un full buy.` });
    }

    for (const i of [0, 1] as const) {
      const w = i === win;
      cr[i] =
        Math.min(9000, Math.max(0, cr[i] - tp[i][2] * (w ? 0.5 : 1))) +
        (w ? 3000 : 1900 + 500 * Math.min(ls[i], 2));
      ls[i] = w ? 0 : ls[i] + 1;
      if (timeoutActive[i] > 0) timeoutActive[i]--;
    }

    if (ot) cr = [5000, 5000];
    sc[win]++;

    const survivors = Array.from(
      new Set([...al[0].map((u) => idOf(0, u)), ...al[1].map((u) => idOf(1, u))])
    );
    rounds.push({
      n,
      before,
      win,
      econ: [tp[0][0], tp[1][0]],
      ev,
      revives: revives.length > 0 ? revives : undefined,
      cl,
      hl,
      timeouts: calledTimeouts,
      survivors,
      score: [sc[0], sc[1]],
      radarHint: dirActiveNow ? directive.radarHint : undefined,
      activeDirectiveLabel: dirActiveNow ? `${directive.title} (${directiveLeft}R)` : undefined
    });

    if (directiveLeft > 0) directiveLeft--;
    if (((sc[0] >= 13 || sc[1] >= 13) && Math.abs(sc[0] - sc[1]) >= 2) || n >= 100) break;
  }

  return {
    ...map,
    rounds,
    sc
  };
}

export function getTeamOvr(players: Player[], coach: Coach): string {
  const starters = players.filter((p) => !p.sub).slice(0, 5);
  const pAvg =
    starters.reduce(
      (acc, p) => acc + (p.aim * 0.35 + p.fd * 0.18 + p.clutch * 0.15 + p.entry * 0.15 + p.util * 0.17),
      0
    ) / Math.max(1, starters.length);
  const cBonus = ((coach.macro + coach.micro + coach.disc) / 3 - 80) * 0.18;
  return (pAvg + cBonus).toFixed(1);
}

export function buildSeries(
  tLeft: TeamInput,
  tRight: TeamInput,
  fmt: SeriesFormat,
  options: SeriesOptions = {}
): SeriesResult {
  const {
    startProgressive = false,
    forcedFirstMap = "AUTO",
    activeMaps,
    exp,
    getPersistentFormBonus,
    metaPatch
  } = options;
  const vetoData = runCoachVeto(tLeft, tRight, fmt, { forcedFirstMap, activeMaps, metaPatch });
  const needed = Math.ceil(fmt / 2);
  const maps: MatchResult[] = [];
  const finalSeriesScore: [number, number] = [0, 0];

  for (let i = 0; i < vetoData.scheduledMaps.length; i++) {
    if (finalSeriesScore[0] >= needed || finalSeriesScore[1] >= needed) break;
    const m = simMatch(tLeft, tRight, vetoData.scheduledMaps[i], {
      exp,
      getPersistentFormBonus,
      metaPatch
    });
    maps.push(m);
    if (m.sc[0] > m.sc[1]) finalSeriesScore[0]++;
    else finalSeriesScore[1]++;
  }

  return {
    format: fmt,
    vetoData,
    maps,
    seriesScore: finalSeriesScore,
    revealedMaps: startProgressive ? 1 : maps.length,
    activeTab: startProgressive ? 0 : fmt > 1 ? "SERIES" : 0
  };
}

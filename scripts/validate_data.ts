/**
 * Validador de integridad de datos oficiales VCT 2027 (Puerta de Calidad Fase 0+)
 * Ejecutar con: npm run validate:data
 */
import fs from "node:fs";
import path from "node:path";
import { AGENTS, PLAYER_AGENTS, getTeamOvr, type Region } from "../src/core/index.ts";
import {
  DATA_UPDATED,
  DATA_VERSION,
  DEFAULT_TEAMS,
  OFFICIAL_ACADEMIES,
  OFFICIAL_COACHES,
  TEAM_META,
  toPlayerSlug
} from "../src/data/officialData.ts";
import {
  FALLBACK_ACADEMIES,
  FREE_AGENTS_SEED,
  FREE_COACHES_SEED
} from "../src/features/manager/constants.ts";

const VALID_REGIONS: Region[] = ["AMERICAS", "EMEA", "PACIFIC", "CHINA"];
const LOGOS_DIR = path.resolve(process.cwd(), "public/logos");
const MANIFEST_PATH = path.resolve(process.cwd(), "data/roster_changes.json");

const errors: string[] = [];
const warnings: string[] = [];

function checkRange(label: string, val: number, min: number, max: number): void {
  if (!Number.isFinite(val) || val < min || val > max) {
    errors.push(`${label} fuera de rango [${min}, ${max}]: ${val}`);
  }
}

console.log(`\n=== VCT SIM 2027 · DATA INTEGRITY VALIDATOR ===`);
console.log(`dataVersion: ${DATA_VERSION} | updated: ${DATA_UPDATED}`);

// 1. Validate teams, players, IDs, coaches, academies, agents, logos
const teamNames = Object.keys(DEFAULT_TEAMS);
const seenPlayerIds = new Map<string, string>();
const seenPlayerNames = new Map<string, string>();
const byReg: Record<Region, { count: number; ovrs: number[] }> = {
  AMERICAS: { count: 0, ovrs: [] },
  EMEA: { count: 0, ovrs: [] },
  PACIFIC: { count: 0, ovrs: [] },
  CHINA: { count: 0, ovrs: [] }
};

for (const team of teamNames) {
  const meta = TEAM_META[team];
  const players = DEFAULT_TEAMS[team];
  const coach = OFFICIAL_COACHES[team];
  const acad = OFFICIAL_ACADEMIES.clubs[team];
  const fallbackAcad = FALLBACK_ACADEMIES.clubs[team];

  if (!meta) {
    errors.push(`[${team}] Falta metadata en teams.json`);
    continue;
  }
  if (!VALID_REGIONS.includes(meta.reg)) {
    errors.push(`[${team}] Región inválida: ${String(meta.reg)}`);
  }
  if (!/^#[0-9A-Fa-f]{6}$/.test(meta.color)) {
    errors.push(`[${team}] Color hexadecimal inválido: ${meta.color}`);
  }
  if (!meta.code || meta.code.length < 2 || meta.code.length > 5) {
    errors.push(`[${team}] Código de club inválido: ${meta.code}`);
  }

  // Logo file presence (warning only, since TeamLogo has monogram fallback)
  if (!meta.logo || !fs.existsSync(path.join(LOGOS_DIR, meta.logo))) {
    warnings.push(`[${team}] Logo faltante en public/logos/${meta.logo || "(vacío)"} (usará fallback de monograma)`);
  }

  // Coach
  if (!coach) {
    errors.push(`[${team}] Falta Head Coach en data/coaches.json`);
  } else {
    checkRange(`[${team} · Coach ${coach.n}] macro`, coach.macro, 65, 96);
    checkRange(`[${team} · Coach ${coach.n}] micro`, coach.micro, 65, 96);
    checkRange(`[${team} · Coach ${coach.n}] adapt`, coach.adapt, 65, 96);
    checkRange(`[${team} · Coach ${coach.n}] dev`, coach.dev, 65, 96);
    checkRange(`[${team} · Coach ${coach.n}] disc`, coach.disc, 65, 96);
    if (!coach.rubric?.reviewedAt || !coach.rubric?.rationale) {
      errors.push(`[${team} · Coach ${coach.n}] Falta rúbrica auditable (rubric.reviewedAt/rationale)`);
    }
  }

  // Academies
  if (!acad) {
    errors.push(`[${team}] Falta entrada en data/academies.json`);
  }
  if (!fallbackAcad) {
    warnings.push(`[${team}] Falta entrada sincronizada en FALLBACK_ACADEMIES`);
  }

  // Players & starters count
  const starters = players.filter((p) => !p.sub);
  if (starters.length !== 5) {
    errors.push(`[${team}] Debe tener exactamente 5 titulares (sub=0), tiene ${starters.length}`);
  }

  for (const p of players) {
    const pid = p.id || toPlayerSlug(p.n);
    const normName = p.n.trim().toLowerCase();
    if (seenPlayerIds.has(pid)) {
      errors.push(`ID de jugador duplicado "${pid}" (${p.n} en ${team} y ${seenPlayerIds.get(pid)})`);
    } else {
      seenPlayerIds.set(pid, `${team} (${p.n})`);
    }
    if (seenPlayerNames.has(normName)) {
      errors.push(`Nombre de jugador duplicado "${p.n}" en ${team} y ${seenPlayerNames.get(normName)}`);
    } else {
      seenPlayerNames.set(normName, team);
    }

    checkRange(`[${team} · ${p.n}] aim`, p.aim, 55, 99);
    checkRange(`[${team} · ${p.n}] fd`, p.fd, 55, 99);
    checkRange(`[${team} · ${p.n}] clutch`, p.clutch, 55, 99);
    checkRange(`[${team} · ${p.n}] entry`, p.entry, 55, 99);
    checkRange(`[${team} · ${p.n}] util`, p.util, 55, 99);
    checkRange(`[${team} · ${p.n}] igl`, p.igl, 50, 99);
    checkRange(`[${team} · ${p.n}] conf`, p.conf, 45, 99);
    checkRange(`[${team} · ${p.n}] cons`, p.cons, 50, 99);
    checkRange(`[${team} · ${p.n}] pot`, p.pot, 65, 99);

    const pool = PLAYER_AGENTS[p.n];
    if (!pool || pool.length === 0) {
      warnings.push(`[${team} · ${p.n}] Sin pool en PLAYER_AGENTS (usará agentes por rol)`);
    } else {
      for (const ag of pool) {
        if (!AGENTS[ag]) {
          errors.push(`[${team} · ${p.n}] Agente desconocido en PLAYER_AGENTS: "${ag}"`);
        }
      }
    }
  }

  if (coach && VALID_REGIONS.includes(meta.reg)) {
    const ovr = parseFloat(getTeamOvr(players, coach));
    byReg[meta.reg].count += 1;
    byReg[meta.reg].ovrs.push(ovr);
  }
}

// 2. Check Free Agents duplicates against active rosters
const seenFa = new Set<string>();
for (const fa of FREE_AGENTS_SEED) {
  const norm = fa.n.trim().toLowerCase();
  const slug = toPlayerSlug(fa.n);
  if (seenFa.has(norm)) {
    errors.push(`[FREE_AGENTS_SEED] Duplicado interno: ${fa.n}`);
  }
  seenFa.add(norm);
  if (seenPlayerNames.has(norm) || seenPlayerIds.has(slug)) {
    errors.push(
      `[FREE_AGENTS_SEED] "${fa.n}" ya pertenece a un club activo (${seenPlayerNames.get(norm) || seenPlayerIds.get(slug)})`
    );
  }
  for (const ag of fa.agents) {
    if (!AGENTS[ag]) {
      errors.push(`[FREE_AGENTS_SEED · ${fa.n}] Agente desconocido: "${ag}"`);
    }
  }
}

// 2b. Check Free Coaches duplicates against active club coaches
const activeCoachNames = new Map<string, string>();
for (const team of teamNames) {
  const c = OFFICIAL_COACHES[team];
  if (c) activeCoachNames.set(c.n.trim().toLowerCase(), team);
}
const seenFc = new Set<string>();
for (const fc of FREE_COACHES_SEED) {
  const norm = fc.n.trim().toLowerCase();
  if (seenFc.has(norm)) {
    errors.push(`[FREE_COACHES_SEED] Duplicado interno: ${fc.n}`);
  }
  seenFc.add(norm);
  if (activeCoachNames.has(norm)) {
    errors.push(`[FREE_COACHES_SEED] Coach "${fc.n}" ya dirige un club activo (${activeCoachNames.get(norm)})`);
  }
}

// 3. Validate declarative roster manifest JSON syntax if present
if (fs.existsSync(MANIFEST_PATH)) {
  try {
    const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
    const newCount = Object.keys(manifest.newClubs || {}).length;
    const updCount = Array.isArray(manifest.existingClubUpdates) ? manifest.existingClubUpdates.length : 0;
    console.log(
      `Manifiesto data/roster_changes.json OK · target=${manifest.targetDataVersion} · ${newCount} nuevos clubes · ${updCount} actualizaciones.`
    );
  } catch (err) {
    errors.push(`data/roster_changes.json inválido: ${err instanceof Error ? err.message : String(err)}`);
  }
} else {
  warnings.push("No se encontró data/roster_changes.json");
}

// 4. Print regional summary
console.log(`\nClubes activos: ${teamNames.length} | Jugadores en plantilla: ${seenPlayerNames.size} | Agentes Libres: ${FREE_AGENTS_SEED.length}`);
for (const reg of VALID_REGIONS) {
  const info = byReg[reg];
  const avg = info.ovrs.length
    ? (info.ovrs.reduce((a, b) => a + b, 0) / info.ovrs.length).toFixed(2)
    : "0.00";
  const min = info.ovrs.length ? Math.min(...info.ovrs).toFixed(1) : "-";
  const max = info.ovrs.length ? Math.max(...info.ovrs).toFixed(1) : "-";
  console.log(`  - ${reg.padEnd(8)} : ${String(info.count).padStart(2)} clubes | OVR prom ${avg} (min ${min} · max ${max})`);
}

if (warnings.length > 0) {
  console.log(`\n[WARN] ${warnings.length} advertencia(s):`);
  warnings.forEach((w) => console.log(`  ! ${w}`));
}

if (errors.length > 0) {
  console.error(`\n[FAIL] ${errors.length} error(es) crítico(s):`);
  errors.forEach((e) => console.error(`  x ${e}`));
  process.exit(1);
}

console.log("\n[PASS] Validación de integridad completada con 0 errores.\n");

/**
 * Ingesta declarativa por región (Fases 3A, 3B, 3C, 3D)
 * Lee data/roster_changes.json + scripts/vlr_sim_stats.json y actualiza:
 *  - data/teams.json (clubes nuevos + métricas/roles/IDs de la región objetivo)
 *  - data/coaches.json (coaches nuevos + cambios de coach de la región objetivo)
 *
 * Uso: npx tsx scripts/apply_region_phase.ts --phase 3A
 */
import fs from "node:fs";
import path from "node:path";

type PhaseId = "3A" | "3B" | "3C" | "3D";

const PHASE_REGION: Record<PhaseId, string> = {
  "3A": "AMERICAS",
  "3B": "EMEA",
  "3C": "PACIFIC",
  "3D": "CHINA"
};

const PHASE_VERSION: Record<PhaseId, string> = {
  "3A": "2027.2.0-3a",
  "3B": "2027.2.0-3b",
  "3C": "2027.2.0-3c",
  "3D": "2027.2.0"
};

function parsePhaseArg(): PhaseId {
  const idx = process.argv.indexOf("--phase");
  const raw = idx >= 0 ? process.argv[idx + 1] : "";
  if (raw === "3A" || raw === "3B" || raw === "3C" || raw === "3D") {
    return raw;
  }
  throw new Error(`Debes indicar --phase 3A|3B|3C|3D (recibido: "${raw}")`);
}

function buildPlayerRecord(simP: any) {
  const rec: Record<string, unknown> = {
    id: simP.id,
    n: simP.n,
    r: simP.r,
    aim: simP.AIM,
    fd: simP.FD,
    clutch: simP.CLU,
    entry: simP.ENT,
    util: simP.UTI,
    igl: simP.IGL,
    conf: simP.CONF,
    cons: simP.CONS,
    pot: simP.POT,
    sub: simP.sub ? 1 : 0
  };
  if (simP._meta?.vlr_id) {
    rec.vlrId = String(simP._meta.vlr_id);
  }
  return rec;
}

function main() {
  const phase = parsePhaseArg();
  const targetRegion = PHASE_REGION[phase];

  const teamsPath = path.resolve("data/teams.json");
  const coachesPath = path.resolve("data/coaches.json");
  const manifestPath = path.resolve("data/roster_changes.json");
  const simPath = path.resolve("scripts/vlr_sim_stats.json");

  const teamsFile = JSON.parse(fs.readFileSync(teamsPath, "utf8"));
  const coachesFile = JSON.parse(fs.readFileSync(coachesPath, "utf8"));
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const sim = JSON.parse(fs.readFileSync(simPath, "utf8"));

  const simPlayers: any[] = Object.values(sim.players || {});
  const byTeam = new Map<string, any[]>();
  for (const p of simPlayers) {
    if (p.reg !== targetRegion) continue;
    const list = byTeam.get(p.team) || [];
    list.push(p);
    byTeam.set(p.team, list);
  }

  // 1. Add new clubs declared for this phase in roster_changes.json
  const newClubs = manifest.newClubs || {};
  const addedClubs: string[] = [];
  for (const [clubName, spec] of Object.entries<any>(newClubs)) {
    if (spec.phase !== phase) continue;
    const roster = byTeam.get(clubName);
    if (!roster || roster.length < 5) {
      throw new Error(`No se encontró plantilla completa en vlr_sim_stats.json para ${clubName}`);
    }
    teamsFile.teams[clubName] = {
      reg: spec.reg,
      color: spec.color,
      logo: spec.logo,
      code: spec.code,
      logoCls: spec.logoCls || "",
      players: roster.map(buildPlayerRecord)
    };
    coachesFile[clubName] = spec.coach;
    addedClubs.push(clubName);
  }

  // 2. Refresh all existing clubs in targetRegion with calibrated VLR stats + stable IDs
  const updatedClubs: string[] = [];
  for (const [clubName, clubData] of Object.entries<any>(teamsFile.teams)) {
    if (clubData.reg !== targetRegion) continue;
    if (addedClubs.includes(clubName)) continue;
    const roster = byTeam.get(clubName);
    if (!roster || roster.length < 5) {
      throw new Error(`Falta plantilla en vlr_sim_stats.json para club existente ${clubName}`);
    }
    clubData.players = roster.map(buildPlayerRecord);
    updatedClubs.push(clubName);
  }

  // 3. Apply coach updates declared in existingClubUpdates for this phase
  const coachUpdates: string[] = [];
  for (const upd of manifest.existingClubUpdates || []) {
    if (upd.phase !== phase) continue;
    if ((upd.type === "coach_change" || upd.type === "coach_rename") && upd.in) {
      coachesFile[upd.club] = upd.in;
      coachUpdates.push(`${upd.club} -> ${upd.in.n}`);
    } else if (upd.type === "roster_and_coach_sync" && upd.coachChange?.in) {
      coachesFile[upd.club] = upd.coachChange.in;
      coachUpdates.push(`${upd.club} -> ${upd.coachChange.in.n}`);
    } else if (upd.type === "coach_rename" && upd.to && coachesFile[upd.club]) {
      coachesFile[upd.club].n = upd.to;
      coachUpdates.push(`${upd.club} -> ${upd.to}`);
    }
  }

  // 4. Update metadata header
  teamsFile.dataVersion = PHASE_VERSION[phase];
  teamsFile.updated = "2026-12-16";
  teamsFile.source = "vlr.gg (scraper_vlr_v2) + vct.today (2026-12-15)";

  fs.writeFileSync(teamsPath, JSON.stringify(teamsFile, null, 1) + "\n", "utf8");
  fs.writeFileSync(coachesPath, JSON.stringify(coachesFile, null, 1) + "\n", "utf8");

  console.log(`=== FASE ${phase} (${targetRegion}) APLICADA ===`);
  console.log(`  dataVersion  : ${teamsFile.dataVersion}`);
  console.log(`  Clubes nuevos: ${addedClubs.join(", ") || "(ninguno)"}`);
  console.log(`  Clubes recal.: ${updatedClubs.join(", ") || "(ninguno)"}`);
  console.log(`  Coaches upd. : ${coachUpdates.join(", ") || "(ninguno)"}`);
}

main();

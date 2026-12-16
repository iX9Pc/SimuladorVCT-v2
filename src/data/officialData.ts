import teamsRaw from "../../data/teams.json";
import coachesRaw from "../../data/coaches.json";
import academiesRaw from "../../data/academies.json";
import type { AcademiesJson, CoachesJson, Player, TeamMeta, TeamsJson } from "../core/index.ts";

export const OFFICIAL_TEAMS_JSON = teamsRaw as unknown as TeamsJson;
export const OFFICIAL_COACHES: CoachesJson = coachesRaw as unknown as CoachesJson;
export const OFFICIAL_ACADEMIES: AcademiesJson = academiesRaw as unknown as AcademiesJson;

export const DATA_VERSION: string = OFFICIAL_TEAMS_JSON.dataVersion || "2027.1.0";
export const DATA_UPDATED: string = OFFICIAL_TEAMS_JSON.updated;

export function toPlayerSlug(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const TEAM_META: Record<string, TeamMeta> = {};
export const DEFAULT_TEAMS: Record<string, Player[]> = {};

for (const teamName of Object.keys(OFFICIAL_TEAMS_JSON.teams)) {
  const { players, ...meta } = OFFICIAL_TEAMS_JSON.teams[teamName];
  TEAM_META[teamName] = meta;
  DEFAULT_TEAMS[teamName] = players.map((p) => ({
    ...p,
    id: p.id || toPlayerSlug(p.n)
  }));
}

export const TEAM_NAMES: string[] = Object.keys(DEFAULT_TEAMS);

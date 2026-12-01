import {
  getRegionalVenue,
  getSeasonVenues,
  type Region,
  type SeriesResult,
  type TeamMeta
} from "../../core/index.ts";
import { fmtMoney } from "../manager/managerHelpers.ts";

export type BroadcastTier =
  | "regular"
  | "playoffs"
  | "masters"
  | "champions"
  | "challenge"
  | "exhibition";

export interface BroadcastMatchMeta {
  tier: BroadcastTier;
  tournamentName: string;
  phaseName: string;
  venueLabel?: string;
  formatLabel: string;
  accentColor: string;
  accentSecondary?: string;
  isMajorStage: boolean;
  isChampionshipMatch: boolean;
  stage?: string;
  roundKey?: "R16" | "QF" | "SF" | "GF";
  leagueName?: string;
  season?: number;
  week?: number;
  userTeam?: string;
  prizeMult?: number;
  challengeTitle?: string;
  challengeGoal?: string;
}

export interface VictoryConsequence {
  headline: string;
  rewards: string[];
  isUserWin?: boolean;
  isTitleWin: boolean;
}

function inferRegionFromText(text: string): Region {
  const up = text.toUpperCase();
  if (up.includes("EMEA")) return "EMEA";
  if (up.includes("PACIFIC")) return "PACIFIC";
  if (up.includes("CHINA") || up.includes("CN")) return "CHINA";
  return "AMERICAS";
}

function getRegionalAccent(text: string): { color: string; secondary: string } {
  const up = text.toUpperCase();
  if (up.includes("AMERICAS")) return { color: "#FF6B2B", secondary: "#FB923C" };
  if (up.includes("EMEA")) return { color: "#A3E635", secondary: "#84CC16" };
  if (up.includes("PACIFIC")) return { color: "#22D3EE", secondary: "#38BDF8" };
  if (up.includes("CHINA") || up.includes("CN")) return { color: "#F43F5E", secondary: "#FB7185" };
  return { color: "#CBD5E1", secondary: "#94A3B8" };
}

function expandPhaseLabel(rawPhase: string, week?: number): string {
  let clean = rawPhase
    .replace(/\(\s*bo\d+\s*\)/gi, "")
    .replace(/\bbo\d+\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!clean) return "";

  // Expand short bracket labels into official broadcast phase names
  clean = clean
    .replace(/\bOctavos\s*\d*\b/i, "Octavos de Final")
    .replace(/\bCuartos\s*\d*\b/i, "Cuartos de Final")
    .replace(/\bSemifinal\s*\d*\s*(\([^)]*\))?/i, "Semifinal")
    .replace(/\bGran Final Regional\b/i, "Gran Final Regional")
    .replace(/\bGran Final\b/i, "Gran Final");

  // Replace J1..J7 with Semana X if week is known, else Jornada X
  if (/^J\d+$/i.test(clean)) {
    const jNum = clean.slice(1);
    clean = week ? `Semana ${week}` : `Jornada ${jNum}`;
  } else {
    clean = clean.replace(/\bJ(\d+)\b/i, (_m, n) => (week ? `Semana ${week}` : `Jornada ${n}`));
  }

  return clean.toUpperCase();
}

export function buildManagerMatchMeta(params: {
  stage: string;
  roundKey?: "R16" | "QF" | "SF" | "GF";
  label: string;
  fmt: 1 | 3 | 5;
  leagueName: string;
  season: number;
  week: number;
  userTeam: string;
  prizeMult: number;
}): BroadcastMatchMeta {
  const { stage, roundKey, label, fmt, leagueName, season, week, userTeam, prizeMult } = params;
  const formatLabel = `BO${fmt}`;
  const venues = getSeasonVenues(season);

  if (stage === "ascension") {
    const reg = inferRegionFromText(label || leagueName);
    const phase = roundKey === "GF" ? "GRAN FINAL POR EL ASCENSO" : "SEMIFINAL";
    return {
      tier: "playoffs",
      tournamentName: `VCT ASCENSION ${reg} ${season}`,
      venueLabel: getRegionalVenue(reg).city.toUpperCase(),
      phaseName: phase,
      formatLabel,
      accentColor: "#10B981",
      accentSecondary: "#34D399",
      isMajorStage: true,
      isChampionshipMatch: roundKey === "GF",
      stage,
      roundKey,
      leagueName,
      season,
      week,
      userTeam,
      prizeMult
    };
  }

  if (stage.startsWith("challengers")) {
    const reg = inferRegionFromText(label || leagueName);
    const isPo = stage.endsWith("_po");
    const splitNum = stage.includes("2") ? 2 : 1;
    const accent = getRegionalAccent(reg);
    const phase = isPo
      ? roundKey === "GF"
        ? "GRAN FINAL CHALLENGERS"
        : "PLAYOFFS · SEMIFINAL"
      : expandPhaseLabel(label.split("·").pop() || "", week);
    return {
      tier: isPo ? "playoffs" : "regular",
      tournamentName: `CHALLENGERS ${reg} · SPLIT ${splitNum}`,
      venueLabel: getRegionalVenue(reg).city.toUpperCase(),
      phaseName: phase,
      formatLabel,
      accentColor: accent.color,
      accentSecondary: accent.secondary,
      isMajorStage: isPo,
      isChampionshipMatch: isPo && roundKey === "GF",
      stage,
      roundKey,
      leagueName,
      season,
      week,
      userTeam,
      prizeMult
    };
  }

  if (stage === "champions") {
    const phase =
      roundKey === "GF"
        ? "GRAN FINAL"
        : roundKey === "SF"
          ? "SEMIFINAL"
          : roundKey === "QF"
            ? "CUARTOS DE FINAL"
            : "OCTAVOS DE FINAL";
    return {
      tier: "champions",
      tournamentName: `CHAMPIONS ${venues.champions.city.toUpperCase()} ${season}`,
      venueLabel: venues.champions.arena.toUpperCase(),
      phaseName: phase,
      formatLabel,
      accentColor: "#F5B731",
      accentSecondary: "#FDE047",
      isMajorStage: true,
      isChampionshipMatch: roundKey === "GF",
      stage,
      roundKey,
      leagueName,
      season,
      week,
      userTeam,
      prizeMult
    };
  }

  if (stage === "masters1" || stage === "masters2") {
    const v = stage === "masters1" ? venues.masters1 : venues.masters2;
    const phase =
      roundKey === "GF"
        ? "GRAN FINAL"
        : roundKey === "SF"
          ? "SEMIFINAL"
          : "CUARTOS DE FINAL";
    return {
      tier: "masters",
      tournamentName: `MASTERS ${v.city.toUpperCase()}`,
      venueLabel: v.arena.toUpperCase(),
      phaseName: phase,
      formatLabel,
      accentColor: "#7C5CFF",
      accentSecondary: "#38BDF8",
      isMajorStage: true,
      isChampionshipMatch: roundKey === "GF",
      stage,
      roundKey,
      leagueName,
      season,
      week,
      userTeam,
      prizeMult
    };
  }

  const regBase = leagueName.replace(/\s*Stage\s*\d+/i, "").trim().toUpperCase();
  const stageNum = stage.includes("2") ? 2 : 1;
  const regAccent = getRegionalAccent(regBase);
  const regVenue = getRegionalVenue(inferRegionFromText(regBase));
  const regVenueLabel = `${regVenue.city.toUpperCase()} · ${regVenue.arena.toUpperCase()}`;

  if (stage === "stage1_po" || stage === "stage2_po") {
    const isGF = roundKey === "GF" || /gran final/i.test(label);
    return {
      tier: "playoffs",
      tournamentName: regBase || "VCT REGIONAL",
      venueLabel: regVenueLabel,
      phaseName: isGF
        ? `STAGE ${stageNum} · GRAN FINAL REGIONAL`
        : `STAGE ${stageNum} · SEMIFINAL PLAYOFFS`,
      formatLabel,
      accentColor: isGF ? "#F5B731" : regAccent.color,
      accentSecondary: isGF ? "#FDE047" : regAccent.secondary,
      isMajorStage: isGF,
      isChampionshipMatch: isGF,
      stage,
      roundKey: isGF ? "GF" : "SF",
      leagueName,
      season,
      week,
      userTeam,
      prizeMult
    };
  }

  // Regular regional league week
  return {
    tier: "regular",
    tournamentName: regBase || "VCT REGIONAL",
    venueLabel: regVenueLabel,
    phaseName: `STAGE ${stageNum} · SEMANA ${week}`,
    formatLabel,
    accentColor: regAccent.color,
    accentSecondary: regAccent.secondary,
    isMajorStage: false,
    isChampionshipMatch: false,
    stage,
    leagueName,
    season,
    week,
    userTeam,
    prizeMult
  };
}

export function buildChallengeMatchMeta(params: {
  challengeTitle: string;
  challengeGoal: string;
  fmt: 1 | 3 | 5;
  userTeam: string;
}): BroadcastMatchMeta {
  return {
    tier: "challenge",
    tournamentName: "DESAFÍO VCT",
    phaseName: params.challengeTitle.toUpperCase(),
    formatLabel: `BO${params.fmt}`,
    accentColor: "#F43F5E",
    accentSecondary: "#F59E0B",
    isMajorStage: true,
    isChampionshipMatch: false,
    userTeam: params.userTeam,
    challengeTitle: params.challengeTitle,
    challengeGoal: params.challengeGoal
  };
}

export function resolveBroadcastMeta(
  contextLabel: string | null | undefined,
  series: SeriesResult,
  explicitMeta?: BroadcastMatchMeta | null
): BroadcastMatchMeta {
  if (explicitMeta) return explicitMeta;

  const formatLabel = `BO${series.format}`;
  if (!contextLabel || !contextLabel.trim()) {
    return {
      tier: "exhibition",
      tournamentName: "SERIE DE EXHIBICIÓN",
      phaseName: "SIMULACIÓN OFICIAL",
      formatLabel,
      accentColor: "#94A3B8",
      accentSecondary: "#CBD5E1",
      isMajorStage: false,
      isChampionshipMatch: false
    };
  }

  // Strip redundant boilerplate ("SERIE OFICIAL", "MODO MANAGER 2027", duplicate Bo3/Bo5)
  const stripped = contextLabel
    .replace(/SERIE OFICIAL\s*·\s*/gi, "")
    .replace(/MODO MANAGER\s*\d*\s*·\s*/gi, "")
    .replace(/(\(\s*bo\d+\s*\)\s*)+/gi, "")
    .trim();

  const parts = stripped
    .split("·")
    .map((p) => p.trim())
    .filter(Boolean);

  const up = stripped.toUpperCase();
  const isGF = /GRAN FINAL|\bFINAL\b/i.test(up) && !/SEMIFINAL|CUARTOS|OCTAVOS/i.test(up);

  if (up.includes("DESAFÍO") || up.includes("DESAFIO")) {
    return {
      tier: "challenge",
      tournamentName: "DESAFÍO VCT",
      phaseName: (parts.slice(1).join(" · ") || stripped).toUpperCase(),
      formatLabel,
      accentColor: "#F43F5E",
      accentSecondary: "#F59E0B",
      isMajorStage: true,
      isChampionshipMatch: false
    };
  }

  if (up.includes("CHAMPIONS")) {
    const yearMatch = up.match(/20\d{2}/);
    const tName = yearMatch ? `VALORANT CHAMPIONS ${yearMatch[0]}` : "VALORANT CHAMPIONS";
    const phaseRaw = parts.length > 1 ? parts.slice(1).join(" · ") : "PLAYOFFS";
    return {
      tier: "champions",
      tournamentName: tName,
      phaseName: expandPhaseLabel(phaseRaw),
      formatLabel,
      accentColor: "#F5B731",
      accentSecondary: "#FDE047",
      isMajorStage: true,
      isChampionshipMatch: isGF,
      stage: "champions",
      roundKey: isGF
        ? "GF"
        : /SEMI/i.test(up)
          ? "SF"
          : /CUARTOS/i.test(up)
            ? "QF"
            : "R16"
    };
  }

  if (up.includes("MASTERS")) {
    const tName = parts[0]?.toUpperCase() || "VCT MASTERS";
    const phaseRaw = parts.slice(1).join(" · ") || "PLAYOFFS";
    return {
      tier: "masters",
      tournamentName: tName,
      phaseName: expandPhaseLabel(phaseRaw),
      formatLabel,
      accentColor: "#7C5CFF",
      accentSecondary: "#38BDF8",
      isMajorStage: true,
      isChampionshipMatch: isGF,
      stage: up.includes("MASTERS 2") ? "masters2" : "masters1",
      roundKey: isGF ? "GF" : /SEMI/i.test(up) ? "SF" : "QF"
    };
  }

  if (up.includes("PLAYOFF") || up.includes("FINAL REGIONAL") || isGF) {
    const regAccent = getRegionalAccent(up);
    const tName = parts[0]?.toUpperCase() || "VCT REGIONAL";
    const phaseRaw = parts.slice(1).join(" · ") || "PLAYOFFS";
    return {
      tier: "playoffs",
      tournamentName: tName,
      phaseName: expandPhaseLabel(phaseRaw),
      formatLabel,
      accentColor: isGF ? "#F5B731" : regAccent.color,
      accentSecondary: isGF ? "#FDE047" : regAccent.secondary,
      isMajorStage: isGF,
      isChampionshipMatch: isGF,
      roundKey: isGF ? "GF" : "SF"
    };
  }

  // Regional league or generic tournament
  const regAccent = getRegionalAccent(up);
  const tName = parts[0]?.toUpperCase() || stripped.toUpperCase();
  const phaseRaw = parts.slice(1).join(" · ");
  return {
    tier: "regular",
    tournamentName: tName,
    phaseName: expandPhaseLabel(phaseRaw),
    formatLabel,
    accentColor: regAccent.color,
    accentSecondary: regAccent.secondary,
    isMajorStage: false,
    isChampionshipMatch: false
  };
}

export function buildVictoryConsequence(
  winnerName: string,
  loserName: string,
  series: SeriesResult,
  meta: BroadcastMatchMeta
): VictoryConsequence {
  const isUserWin = meta.userTeam ? winnerName === meta.userTeam : undefined;
  const prizeMult = meta.prizeMult ?? 1;
  const roundMatchPrize = (base: number) => Math.round((base * prizeMult) / 500) * 500;
  const rewards: string[] = [];

  if (meta.tier === "challenge") {
    if (isUserWin) {
      return {
        headline: `¡${winnerName} completa el escenario histórico!`,
        rewards: meta.challengeGoal ? [`Objetivo: ${meta.challengeGoal}`] : ["Medalla registrada"],
        isUserWin: true,
        isTitleWin: true
      };
    }
    return {
      headline: `${winnerName} frena el intento de ${loserName}`,
      rewards: ["Puedes reintentar el escenario desde Desafíos VCT"],
      isUserWin: false,
      isTitleWin: false
    };
  }

  if (meta.tier === "champions") {
    if (meta.roundKey === "GF" || meta.isChampionshipMatch) {
      if (isUserWin === true) {
        rewards.push(`+${fmtMoney(1000000 + roundMatchPrize(60000))} Premio Total`, "+50 Confianza Directiva");
      } else if (isUserWin === false) {
        rewards.push(`Subcampeón Mundial`, `+${fmtMoney(400000)} Premio`);
      } else {
        rewards.push("Campeón del Mundo VCT");
      }
      return {
        headline: `¡${winnerName} CAMPEÓN DE ${meta.tournamentName}!`,
        rewards,
        isUserWin,
        isTitleWin: true
      };
    }
    const nextRound =
      meta.roundKey === "R16"
        ? "Cuartos de Final"
        : meta.roundKey === "QF"
          ? "Semifinales"
          : "la Gran Final Mundial";
    if (isUserWin === true) {
      rewards.push(`+${fmtMoney(roundMatchPrize(60000))} Premio de serie`);
    } else if (isUserWin === false) {
      rewards.push(`${loserName} queda eliminado de Champions`);
    }
    return {
      headline: `${winnerName} avanza a ${nextRound}`,
      rewards,
      isUserWin,
      isTitleWin: false
    };
  }

  if (meta.tier === "masters") {
    if (meta.roundKey === "GF" || meta.isChampionshipMatch) {
      rewards.push("+7 Puntos VCT");
      if (isUserWin === true) {
        rewards.unshift(`+${fmtMoney(350000 + roundMatchPrize(40000))} Premio Total`);
      } else if (isUserWin === false) {
        rewards.length = 0;
        rewards.push(`Subcampeón Masters`, `+${fmtMoney(150000)} Premio`, "+4 Puntos VCT");
      }
      return {
        headline: `¡${winnerName} CAMPEÓN DE ${meta.tournamentName}!`,
        rewards,
        isUserWin,
        isTitleWin: true
      };
    }
    const nextRound = meta.roundKey === "QF" ? "Semifinales" : "la Gran Final";
    if (isUserWin === true) {
      rewards.push(`+${fmtMoney(roundMatchPrize(40000))} Premio de serie`);
    } else if (isUserWin === false) {
      rewards.push(`${loserName} queda eliminado de ${meta.tournamentName}`);
    }
    return {
      headline: `${winnerName} avanza a ${nextRound}`,
      rewards,
      isUserWin,
      isTitleWin: false
    };
  }

  if (meta.tier === "playoffs") {
    const stageNum = meta.stage?.includes("2") ? 2 : 1;
    if (meta.roundKey === "GF" || meta.isChampionshipMatch) {
      const titleLabel = meta.leagueName || `${meta.tournamentName} Stage ${stageNum}`;
      if (isUserWin === true) {
        rewards.push(
          `+${fmtMoney(100000 + roundMatchPrize(28000))} Premio`,
          "+5 Puntos VCT",
          `Clasificado a VCT Masters ${stageNum}`
        );
      } else if (isUserWin === false) {
        rewards.push(
          `+${fmtMoney(55000)} Subcampeón`,
          "+3 Puntos VCT",
          `Clasificado a VCT Masters ${stageNum}`
        );
      } else {
        rewards.push("+5 Puntos VCT", `Clasificado a VCT Masters ${stageNum}`);
      }
      return {
        headline: `¡${winnerName} CAMPEÓN DE ${titleLabel.toUpperCase()}!`,
        rewards,
        isUserWin,
        isTitleWin: true
      };
    }
    if (isUserWin === true) {
      rewards.push(`+${fmtMoney(roundMatchPrize(28000))} Premio de serie`, "Boleto asegurado al Masters");
    } else if (isUserWin === false) {
      rewards.push(`${loserName} queda eliminado en Semifinales`);
    } else {
      rewards.push("Clasifica a la Gran Final Regional");
    }
    return {
      headline: `${winnerName} avanza a la Gran Final Regional`,
      rewards,
      isUserWin,
      isTitleWin: false
    };
  }

  if (meta.tier === "regular") {
    if (isUserWin === true) {
      rewards.push(`+${fmtMoney(roundMatchPrize(18000))} Premio`, "+1 Punto VCT");
    } else if (isUserWin === false) {
      rewards.push(`${winnerName} suma +1 Punto VCT`);
    } else {
      rewards.push("+1 Punto VCT");
    }
    return {
      headline: `${winnerName} se lleva el triunfo en ${meta.leagueName || meta.tournamentName}`,
      rewards,
      isUserWin,
      isTitleWin: false
    };
  }

  return {
    headline: `${winnerName} gana la serie ${meta.formatLabel} ante ${loserName}`,
    rewards: series.maps.length > 1 ? [`${series.maps.length} mapas disputados`] : [],
    isUserWin,
    isTitleWin: false
  };
}

export function getSafeTeamGlowColor(teamMeta: Record<string, TeamMeta>, teamName: string): string {
  const raw = teamMeta[teamName]?.color || "#EF231A";
  if (!raw.startsWith("#") || raw.length < 7) return "#EF231A";
  const r = parseInt(raw.slice(1, 3), 16);
  const g = parseInt(raw.slice(3, 5), 16);
  const b = parseInt(raw.slice(5, 7), 16);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  if (lum < 48) return "#EF231A";
  return raw;
}

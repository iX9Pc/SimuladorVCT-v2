import type { AxisRecord, CoreRole, RoleName } from "./types.ts";

export type MetaPatchId =
  | "baseline_2027"
  | "recon_surge"
  | "double_duelist_dive"
  | "sentinel_fortress"
  | "flash_exec"
  | "flex_chaos"
  | "smoke_wall_control";

export interface SeasonMetaPatch {
  id: MetaPatchId;
  season: number;
  versionLabel: string;
  title: string;
  shortLabel: string;
  buffLabel: string;
  nerfLabel: string;
  tacticalHint: string;
  headlineQuote: string;
}

export interface MetaPatchTemplate {
  id: MetaPatchId;
  title: string;
  shortLabel: string;
  buffLabel: string;
  nerfLabel: string;
  tacticalHint: string;
  headlineQuote: string;
}

export interface MetaCompSnapshot {
  roleCounts: Record<RoleName, number>;
  pureSmokers: number;
  hybridDomeSmokers: number;
  hybridWallSmokers: number;
  diveDuelists: number;
  contactOnlyDuelists: number;
  reconInits: number;
  flashInits: number;
  pureSentinels: number;
  hybridSentinels: number;
  opCarriers: number;
  isBalanced: boolean;
}

export interface MetaPatchImpact {
  axisDelta: AxisRecord;
  synergies: string[];
  warnings: string[];
}

export const BASELINE_META_TEMPLATE: MetaPatchTemplate = {
  id: "baseline_2027",
  title: "Meta Base VCT · Equilibrio Estándar",
  shortLabel: "Meta Estándar",
  buffLabel: "Sin modificadores extraordinarios de parche",
  nerfLabel: "Todas las composiciones operan con reglas base",
  tacticalHint: "Temporada inaugural con equilibrio estándar entre Doble Controlador, Dive y 1-1-1-1-1.",
  headlineQuote:
    "El parche de inicio de ciclo prioriza estabilidad mientras los cuerpos técnicos leen el nuevo circuito."
};

export const SEASONAL_META_POOL: readonly MetaPatchTemplate[] = [
  {
    id: "recon_surge",
    title: "Nerf a Doble Controlador / Buff a Iniciadores de Recon",
    shortLabel: "Recon ↑ · Doble Ctrl ↓",
    buffLabel: "Iniciadores de Recon (Sova, Fade, Skye, Tejo): +3.2% Util/Entrada",
    nerfLabel: "Doble Controlador (2+ Smokers): -3.2% Macro/Defensa",
    tacticalHint:
      "Abandona los doble humo lentos y construye alrededor de información constante con Recon o Doble Iniciador.",
    headlineQuote:
      "Riot recorta la duración del doble humo y premia los setups agresivos de información con Recon."
  },
  {
    id: "double_duelist_dive",
    title: "Buff a Doble Duelista Dive / Nerf a Doble Centinela",
    shortLabel: "Doble Dive ↑ · Doble Centinela ↓",
    buffLabel: "Doble Duelista con Entry Dive (Jett, Raze, Neon, Waylay): +3.4% Entrada",
    nerfLabel: "Doble Centinela (2+ Centinelas): -3.0% Defensa/Flex",
    tacticalHint:
      "Acelera las ejecuciones con doble entrada explosiva; los setups pasivos de doble centinela pierden valor.",
    headlineQuote:
      "El nuevo parche dispara el ritmo de las ejecuciones y castiga las defensas ultra-estáticas de doble centinela."
  },
  {
    id: "sentinel_fortress",
    title: "Buff a Centinelas Puros / Nerf a Comps sin Control de Flanco",
    shortLabel: "Centinela Puro ↑ · Sin Centinela ↓",
    buffLabel: "Centinela Puro (Cypher, Killjoy, Vyse, Deadlock): +3.0% Defensa/Macro",
    nerfLabel: "Composiciones agresivas sin Centinela puro o con 2+ Duelistas: -2.8% Defensa",
    tacticalHint:
      "Refuerza tus anclajes de sitio y el control de mapa; los defaults disciplinados dominan el mid-round.",
    headlineQuote:
      "Las mejoras a trampas y anclajes devuelven el protagonismo al juego metódico y a los centinelas puros."
  },
  {
    id: "flash_exec",
    title: "Buff a Iniciadores de Flash / Nerf a Meta de Operator",
    shortLabel: "Flash ↑ · Operator ↓",
    buffLabel: "Iniciadores de Flash (KAY/O, Breach, Gekko, Skye): +3.2% Util/Entrada",
    nerfLabel: "Composiciones dependientes de Operator (Jett/Chamber OP): -2.4% Entrada/Defensa",
    tacticalHint:
      "Rompe líneas de tiro con flashes encadenadas y tradeos rápidos en vez de depender del francotirador.",
    headlineQuote:
      "Con ajustes a la movilidad del Operator, los combos de flash vuelven a mandar en el servidor."
  },
  {
    id: "flex_chaos",
    title: "Buff a Comps 1-1-1-1-1 Equilibradas / Nerf a Doble Iniciador",
    shortLabel: "Equilibrio 1-1-1-1-1 ↑ · Doble Init ↓",
    buffLabel: "Composición 1-1-1-1-1 Equilibrada: +2.8% Flex/Macro extra",
    nerfLabel: "Doble Iniciador (2+ Iniciadores): -2.8% Util/Macro",
    tacticalHint:
      "La versatilidad y el balance de los 4 roles puros rinde por encima de apilar utilidad repetida.",
    headlineQuote:
      "El ajuste de economía de habilidades premia los quintetos equilibrados sobre el spam de doble iniciador."
  },
  {
    id: "smoke_wall_control",
    title: "Buff a Muros de Humo (Viper/Harbor) / Nerf a Duelistas de Contacto",
    shortLabel: "Muros ↑ · Contacto ↓",
    buffLabel: "Smoker Puro + Muro (Viper/Harbor) o Doble Controlador con Muro: +3.2% Macro/Defensa",
    nerfLabel: "Duelistas de Contacto (Reyna, Iso, Phoenix) sin Dive: -3.0% Entrada",
    tacticalHint:
      "Divide los sites con muros de control y combina visión cortada con un entry dive real.",
    headlineQuote:
      "Los muros regresan a la cima táctica mientras los duelistas sin movilidad pierden espacio en Tier 1."
  }
] as const;

export function getMetaPatchTemplate(id: MetaPatchId): MetaPatchTemplate {
  if (id === "baseline_2027") return BASELINE_META_TEMPLATE;
  return SEASONAL_META_POOL.find((p) => p.id === id) || SEASONAL_META_POOL[0];
}

export function buildSeasonMetaPatch(season: number, id: MetaPatchId): SeasonMetaPatch {
  const tpl = getMetaPatchTemplate(id);
  const majorNum = Math.max(10, 10 + Math.max(0, season - 2027));
  return {
    ...tpl,
    season,
    versionLabel: `Parche ${season} · v${majorNum}.0`
  };
}

/**
 * Resolves the active meta patch for any season/save state (backwards-compatible with old saves).
 * Season 2027 uses the neutral baseline; 2028 defaults to recon_surge, and subsequent years cycle cleanly.
 */
export function resolveCareerMetaPatch(
  season: number,
  saved?: SeasonMetaPatch | MetaPatchId | null
): SeasonMetaPatch {
  if (saved && typeof saved === "object" && saved.id) {
    return {
      ...buildSeasonMetaPatch(season, saved.id),
      ...saved,
      season
    };
  }
  if (typeof saved === "string") {
    return buildSeasonMetaPatch(season, saved);
  }
  if (season <= 2027) {
    return buildSeasonMetaPatch(season, "baseline_2027");
  }
  const idx = (season - 2028) % SEASONAL_META_POOL.length;
  return buildSeasonMetaPatch(season, SEASONAL_META_POOL[idx].id);
}

/**
 * Picks the next annual meta patch on season rollover, never repeating the previous year's meta.
 * Moving from 2027 -> 2028 reliably launches "recon_surge" (Nerf Doble Controlador / Buff Recon),
 * and later seasons rotate deterministically + organically across all distinct patches.
 */
export function rollNextSeasonMetaPatch(
  nextSeason: number,
  prevPatchId?: MetaPatchId | null
): SeasonMetaPatch {
  if (nextSeason <= 2027) {
    return buildSeasonMetaPatch(nextSeason, "baseline_2027");
  }
  if (nextSeason === 2028 && (!prevPatchId || prevPatchId === "baseline_2027")) {
    return buildSeasonMetaPatch(2028, "recon_surge");
  }
  const candidates = SEASONAL_META_POOL.filter((p) => p.id !== prevPatchId);
  const idx = Math.abs(nextSeason - 2028) % candidates.length;
  return buildSeasonMetaPatch(nextSeason, candidates[idx].id);
}

/**
 * Evaluates how the active annual meta patch shifts composition axes, synergies, and warnings.
 */
export function evaluateMetaPatchImpact(
  patch: SeasonMetaPatch | null | undefined,
  snap: MetaCompSnapshot
): MetaPatchImpact {
  const axisDelta: AxisRecord = { macro: 0, util: 0, entrada: 0, defensa: 0, flex: 0 };
  const synergies: string[] = [];
  const warnings: string[] = [];

  if (!patch || patch.id === "baseline_2027") {
    return { axisDelta, synergies, warnings };
  }

  const tag = `Parche ${patch.season}`;

  switch (patch.id) {
    case "recon_surge": {
      if (snap.reconInits >= 1) {
        const boost = snap.reconInits >= 2 ? 0.032 : 0.022;
        axisDelta.util += boost;
        axisDelta.entrada += boost * 0.65;
        synergies.push(
          `${tag}: Buff Recon (+${(boost * 100).toFixed(1)}% Util${snap.reconInits >= 2 ? " · Doble Info" : ""})`
        );
      }
      if (snap.roleCounts.Controlador >= 2) {
        axisDelta.macro -= 0.032;
        axisDelta.defensa -= 0.024;
        warnings.push(`${tag}: Nerf Doble Controlador (-3.2% Macro/Def)`);
      }
      break;
    }

    case "double_duelist_dive": {
      if (snap.roleCounts.Duelista >= 2 && snap.diveDuelists >= 1) {
        axisDelta.entrada += 0.034;
        axisDelta.flex += 0.014;
        synergies.push(`${tag}: Buff Doble Duelista Dive (+3.4% Entrada)`);
      }
      if (snap.roleCounts.Centinela >= 2) {
        axisDelta.defensa -= 0.03;
        axisDelta.flex -= 0.018;
        warnings.push(`${tag}: Nerf Doble Centinela (-3.0% Def/Flex)`);
      }
      break;
    }

    case "sentinel_fortress": {
      if (snap.pureSentinels >= 1) {
        const boost = snap.pureSentinels >= 2 ? 0.032 : 0.022;
        axisDelta.defensa += boost;
        axisDelta.macro += boost * 0.7;
        synergies.push(`${tag}: Buff Centinela Puro (+${(boost * 100).toFixed(1)}% Def/Macro)`);
      }
      if (snap.pureSentinels === 0 || snap.roleCounts.Duelista >= 2) {
        axisDelta.defensa -= 0.028;
        warnings.push(
          `${tag}: ${snap.pureSentinels === 0 ? "Sin Centinela puro castigado" : "Nerf Doble Duelista"} (-2.8% Def)`
        );
      }
      break;
    }

    case "flash_exec": {
      if (snap.flashInits >= 1) {
        const boost = snap.flashInits >= 2 ? 0.032 : 0.02;
        axisDelta.util += boost;
        axisDelta.entrada += boost * 0.8;
        synergies.push(`${tag}: Buff Iniciador Flash (+${(boost * 100).toFixed(1)}% Util/Ent)`);
      }
      if (snap.opCarriers >= 1) {
        axisDelta.entrada -= 0.022;
        axisDelta.defensa -= 0.02;
        warnings.push(`${tag}: Nerf Operator (-2.2% Ent/Def)`);
      }
      break;
    }

    case "flex_chaos": {
      if (snap.isBalanced) {
        axisDelta.flex += 0.028;
        axisDelta.macro += 0.022;
        synergies.push(`${tag}: Buff 1-1-1-1-1 Equilibrio (+2.8% Flex/Macro)`);
      }
      if (snap.roleCounts.Iniciador >= 2) {
        axisDelta.util -= 0.028;
        axisDelta.macro -= 0.018;
        warnings.push(`${tag}: Nerf Doble Iniciador (-2.8% Util/Macro)`);
      }
      break;
    }

    case "smoke_wall_control": {
      if (snap.hybridWallSmokers >= 1 && snap.pureSmokers >= 1) {
        axisDelta.macro += 0.032;
        axisDelta.defensa += 0.026;
        synergies.push(`${tag}: Buff Muro + Smoker (+3.2% Macro/Def)`);
      } else if (snap.hybridWallSmokers >= 1) {
        axisDelta.macro += 0.016;
        synergies.push(`${tag}: Buff Agente de Muro (+1.6% Macro)`);
      }
      if (snap.contactOnlyDuelists >= 1 && snap.diveDuelists === 0) {
        axisDelta.entrada -= 0.03;
        warnings.push(`${tag}: Nerf Duelista de Contacto sin Dive (-3.0% Entrada)`);
      }
      break;
    }
  }

  return { axisDelta, synergies, warnings };
}

/**
 * Nudges AI auto-drafting so rival VCT coaches also adapt compositions to the active annual patch.
 */
export function getMetaPatchAgentDraftBonus(
  patch: SeasonMetaPatch | null | undefined,
  ag: {
    role: CoreRole;
    initType?: string;
    entryType?: string;
    sentinelType?: string;
    smokeType?: string;
    wall?: boolean;
    op?: boolean;
  },
  roleCount: Record<CoreRole, number>
): number {
  if (!patch || patch.id === "baseline_2027") return 0;

  switch (patch.id) {
    case "recon_surge": {
      let d = 0;
      if (ag.initType === "recon" || ag.initType === "hybrid") d += 5.0;
      if (ag.role === "Controlador" && roleCount.Controlador >= 1) d -= 6.5;
      return d;
    }
    case "double_duelist_dive": {
      let d = 0;
      if (ag.entryType === "dive" || ag.entryType === "hybrid") {
        d += roleCount.Duelista === 1 ? 5.5 : 3.0;
      }
      if (ag.role === "Centinela" && roleCount.Centinela >= 1) d -= 6.0;
      return d;
    }
    case "sentinel_fortress": {
      let d = 0;
      if (ag.sentinelType === "pure") d += 4.8;
      if (ag.role === "Duelista" && roleCount.Duelista >= 1) d -= 5.5;
      return d;
    }
    case "flash_exec": {
      let d = 0;
      if (ag.initType === "flash" || ag.initType === "hybrid") d += 5.0;
      if (ag.op) d -= 3.2;
      return d;
    }
    case "flex_chaos": {
      let d = 0;
      if (roleCount[ag.role] === 0) d += 3.2;
      if (ag.role === "Iniciador" && roleCount.Iniciador >= 1) d -= 6.0;
      return d;
    }
    case "smoke_wall_control": {
      let d = 0;
      if (ag.smokeType === "hybrid_wall" || ag.wall) d += 5.0;
      if (ag.entryType === "contact") d -= 4.5;
      return d;
    }
  }
}

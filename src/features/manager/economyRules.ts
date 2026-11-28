import { calcPlayerOvr, calcPlayerValue, calcRosterOvr, clamp } from "./managerHelpers.ts";
import type { DifficultyId, ManagerClub, ManagerPlayer } from "./types.ts";

/**
 * Escalado realista para Agentes Libres:
 * Evita armar un superequipo de estrellas (Leo, Less, Meteor, Demon1, Jinggg, nAts, s0m)
 * por $44k-$63k. Los jugadores élite OVR 87+ exigen prima de fichaje sustancial.
 */
export function calcFreeAgentSigningBonus(
  p: ManagerPlayer,
  costMult = 1.0
): number {
  const ovr = calcPlayerOvr(p);
  const baseVal = calcPlayerValue(p);

  // Multiplicador progresivo por tier de agente libre
  let mult = 0.42;
  let elitePremium = 0;
  if (ovr >= 91) {
    mult = 1.08;
    elitePremium = 85000;
  } else if (ovr >= 89) {
    mult = 0.92;
    elitePremium = 55000;
  } else if (ovr >= 87) {
    mult = 0.76;
    elitePremium = 30000;
  } else if (ovr >= 85) {
    mult = 0.58;
    elitePremium = 10000;
  }

  return Math.round(((baseVal * mult + elitePremium) * costMult) / 1000) * 1000;
}

/**
 * Reputación mínima del manager para convencer a un agente libre élite.
 */
export function calcFreeAgentRequiredRep(p: ManagerPlayer): number {
  const ovr = calcPlayerOvr(p);
  if (ovr >= 91) return 68;
  if (ovr >= 89) return 60;
  if (ovr >= 87) return 54;
  return 0;
}

/**
 * Salario semanal ajustado cuando se ficha una superestrella libre.
 */
export function calcFreeAgentDemandSalary(p: ManagerPlayer): number {
  const ovr = calcPlayerOvr(p);
  const base = p.salary || 2500;
  if (ovr >= 90) return Math.round((base * 1.45) / 100) * 100;
  if (ovr >= 88) return Math.round((base * 1.28) / 100) * 100;
  if (ovr >= 86) return Math.round((base * 1.12) / 100) * 100;
  return base;
}

/**
 * Tope salarial semanal del club (Salary Cap) basado en ingresos por sponsors,
 * prestigio deportivo del roster y dificultad.
 */
export function calcClubSalaryCap(
  club: ManagerClub,
  difficulty: DifficultyId = "normal"
): number {
  const ovr = calcRosterOvr(club.players, club.coach);
  const baseBySponsors = Math.round((club.sponsorWeekly * 0.88 + 9000) / 500) * 500;
  const prestigeAllowance = Math.max(0, Math.round((ovr - 82) * 1100));
  const diffMult = difficulty === "easy" ? 1.15 : difficulty === "hard" ? 0.88 : 1.0;
  return Math.round(((baseBySponsors + prestigeAllowance) * diffMult) / 500) * 500;
}

/**
 * Impuesto de lujo semanal cuando la nómina supera el Tope Salarial.
 */
export function calcWeeklyLuxuryTax(payroll: number, salaryCap: number): number {
  if (payroll <= salaryCap) return 0;
  const excess = payroll - salaryCap;
  return Math.round((excess * 1.4) / 100) * 100;
}

export interface RosterChemistrySummary {
  chemistry: number;
  adaptationWeeks: number;
  label: string;
  tone: "ok" | "warn" | "bad";
  matchMod: number;
}

export function getRosterChemistrySummary(
  chemistry: number,
  adaptationWeeks: number
): RosterChemistrySummary {
  const chem = clamp(Math.round(chemistry), 40, 100);
  const adaptPenalty = adaptationWeeks > 0 ? adaptationWeeks * 0.009 : 0;
  const chemDelta = (chem - 80) * 0.0012;
  const matchMod = Number(clamp(chemDelta - adaptPenalty, -0.045, 0.025).toFixed(4));

  if (adaptationWeeks > 0 || chem < 68) {
    return {
      chemistry: chem,
      adaptationWeeks,
      label: adaptationWeeks > 0 ? `EN ADAPTACIÓN (${adaptationWeeks}S)` : "TENSA",
      tone: chem < 62 ? "bad" : "warn",
      matchMod
    };
  }
  if (chem >= 86) {
    return {
      chemistry: chem,
      adaptationWeeks: 0,
      label: "ÉLITE",
      tone: "ok",
      matchMod
    };
  }
  return {
    chemistry: chem,
    adaptationWeeks: 0,
    label: "ESTABLE",
    tone: "ok",
    matchMod
  };
}

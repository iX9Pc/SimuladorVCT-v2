import { useState } from "react";
import { getRegionalVenue, getSeasonVenues } from "../../core/index.ts";
import { NewsCarousel, type CarouselNewsItem } from "../../components/NewsCarousel.tsx";
import { RecordBookPanel } from "../../components/RecordBookPanel.tsx";
import { RoleIcon } from "../../components/RoleIcon.tsx";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import { useDbStore } from "../../stores/useDbStore.ts";
import { useManagerStore } from "../../stores/useManagerStore.ts";
import {
  calcClubSalaryCap,
  calcFreeAgentDemandSalary,
  calcFreeAgentRequiredRep,
  calcFreeAgentSigningBonus,
  calcWeeklyLuxuryTax,
  getClubFacilities
} from "./economyRules.ts";
import {
  AchievementsPanel,
  HallOfFamePanel,
  RivalriesPanel,
  RookieDraftPanel,
  ScoutingNetworkPanel,
  SeasonAwardsPanel
} from "./ManagerExpansionPanels.tsx";
import { FinanceAndLegacyOverview, SalaryCapProgressBar } from "./FinancePanels.tsx";
import {
  calcAcademyPriceByPot,
  calcManagerReputation,
  calcPlayerOvr,
  calcPlayerValue,
  calcRosterOvr,
  computeStageStandings,
  fmtMoney,
  getClubAcademyInfo,
  getClubRequiredRep,
  getDiffCfg
} from "./managerHelpers.ts";
import {
  formatManagerDisplay,
  formatPlayerPotDisplay,
  getAcademyUncertaintyMargin,
  isPlayerPotHidden,
  normalizeManagerProfile
} from "./managerProfile.ts";
import {
  computeChallengersStandings,
  evaluateMarketOpportunity,
  type MarketOpportunityInfo
} from "./customClubEngine.ts";
import {
  ADAPTATION_CONFIG,
  formatAdaptationSpeedDisplay
} from "./adaptationEngine.ts";
import type {
  ChallengersSplitSchedule,
  ManagerMatch,
  NewsCategory,
  StageSchedule
} from "./types.ts";

export function AcademyTab() {
  const M = useManagerStore((s) => s.career);
  const hireAcademy = useManagerStore((s) => s.hireAcademy);
  const refineAcademyProspect = useManagerStore((s) => s.refineAcademyProspect);
  const scoutMoreAcademy = useManagerStore((s) => s.scoutMoreAcademy);
  const academies = useDbStore((s) => s.academies);
  const teamMeta = useDbStore((s) => s.teamMeta);
  const [subView, setSubView] = useState<"academy" | "scouting" | "draft">("academy");

  if (!M) return null;

  const club = M.clubs[M.userTeam];
  const acad = getClubAcademyInfo(M.userTeam, academies, teamMeta, M.clubs);
  const acadLabLvl = getClubFacilities(club).academyLab;
  const uncertaintyMargin = getAcademyUncertaintyMargin(acadLabLvl);
  const qCol =
    acad.quality >= 8.5 ? "var(--gold)" : acad.quality >= 6.5 ? "var(--ok)" : "var(--vct-cyan)";
  const draftOpen = Boolean(M.rookieDraft && !M.rookieDraft.completed);

  return (
    <>
      <div className="db-controls" style={{ marginBottom: "10px" }}>
        <div className="region-tabs">
          <button
            type="button"
            className={`tab-btn mono ${subView === "academy" ? "active" : ""}`}
            onClick={() => setSubView("academy")}
          >
            CANTERA ({M.academy.length})
          </button>
          <button
            type="button"
            className={`tab-btn mono ${subView === "scouting" ? "active" : ""}`}
            onClick={() => setSubView("scouting")}
          >
            RED DE OJEO ({(M.scoutedPool || []).length})
          </button>
          <button
            type="button"
            className={`tab-btn mono ${subView === "draft" ? "active" : ""}`}
            onClick={() => setSubView("draft")}
          >
            ROOKIE DRAFT{draftOpen ? " · ABIERTO" : ""}
          </button>
        </div>
        <span className="mono" style={{ fontSize: "11px", color: "var(--mut)" }}>
          CAJA DISPONIBLE: <b className="kd-pos">{fmtMoney(club.budget)}</b>
        </span>
      </div>

      {subView === "scouting" ? (
        <ScoutingNetworkPanel />
      ) : subView === "draft" ? (
        <RookieDraftPanel />
      ) : (
        <>
          <div className="mgr-panel" style={{ marginBottom: "10px" }}>
            <div className="t-group-head" style={{ flexWrap: "wrap", gap: "8px" }}>
              <div>
                <b className="mono">
                  CALIDAD DE CANTERA: <span style={{ color: qCol }}>{acad.quality.toFixed(1)} / 10</span>
                </b>
            <span className="igl-tag">{acad.tierLabel}</span>
            <span className="mono" style={{ fontSize: "11px", marginLeft: "6px", color: "var(--mut)" }}>
              {acad.source}
            </span>
          </div>
          <div className="mono" style={{ fontSize: "11px", color: "var(--mut)" }}>
            PRECISIÓN OJEO: <b style={{ color: "var(--vct-cyan)" }}>±{uncertaintyMargin} pts</b> (Cantera Nv.{acadLabLvl}/5) · MULT. TALENTO:{" "}
            <b style={{ color: qCol }}>{acad.jewelMult}x</b>
          </div>
        </div>
        <div className="mgr-learn-track">
          <i style={{ width: `${acad.quality * 10}%`, background: qCol }} />
        </div>
      </div>

      <div className="db-controls">
        <span className="mono" style={{ fontSize: "11.5px", color: "var(--mut)" }}>
          PROSPECTOS DE ACADEMIA ({M.academy.length}) · Potencial estimado con riesgo de sleeper/bust · El techo real se confirma tras 5–8 mapas oficiales
        </span>
        <button type="button" className="t-btn-sm mono" onClick={scoutMoreAcademy}>
          Nuevo Ojeo Juvenil ($10k)
        </button>
      </div>

      <div className="sc">
        <table>
          <thead>
            <tr>
              <th style={{ textAlign: "left" }}>Prospecto</th>
              <th style={{ textAlign: "left" }}>Rol</th>
              <th>EDAD</th>
              <th>OVR</th>
              <th>POT EST.</th>
              <th>ADAPT.</th>
              <th>AIM</th>
              <th>FD</th>
              <th>CLU</th>
              <th>UTI</th>
              <th>IGL</th>
              <th>Salario/Sem</th>
              <th>Coste Contrato</th>
              <th>Acción</th>
            </tr>
          </thead>
          <tbody>
            {M.academy.map((k, idx) => {
              const ovr = calcPlayerOvr(k);
              const cost = k.hireCost || calcAcademyPriceByPot(k.potEstMax || k.pot);
              const canAfford = club.budget >= cost;
              const hidden = isPlayerPotHidden(k);
              const scoutTag = k.potScoutTag || "PERFIL SÓLIDO";
              const tagColor =
                scoutTag === "PROYECCIÓN ÉLITE?"
                  ? "var(--gold)"
                  : scoutTag === "TALENTO BRUTO?"
                    ? "var(--vct-cyan)"
                    : "var(--mut)";
              const potDisplay = formatPlayerPotDisplay(k, ovr);
              const potHi = hidden ? (k.potEstMax || ovr) : Math.max(k.pot, ovr);
              const potCls = potHi >= 93 ? "stat-elite" : potHi >= 89 ? "stat-high" : "";

              return (
                <tr key={`${k.n}-${idx}`}>
                  <td style={{ textAlign: "left" }}>
                    <b>{k.n}</b>{" "}
                    <span
                      className="igl-tag"
                      style={{ color: tagColor, borderColor: tagColor }}
                      title="Proyección basada en informes de ojeo (~70% dentro del rango, ~15% sleeper, ~15% bust)"
                    >
                      {scoutTag}
                    </span>
                  </td>
                  <td style={{ textAlign: "left" }}>
                    <RoleIcon roleStr={k.r} /> {k.r}
                  </td>
                  <td className="mono" style={{ color: "var(--mut)" }}>
                    {k.age}
                  </td>
                  <td className="mono">
                    <b>{ovr}</b>
                  </td>
                  <td
                    className={`mono ${potCls}`}
                    style={!potCls ? { color: "var(--mut)" } : undefined}
                    title={
                      hidden
                        ? "Rango estimado de potencial (~70% dentro del rango · ~15% sleeper · ~15% bust). Afina el informe ($5k) o pruébalo en 5–8 mapas oficiales."
                        : "Potencial confirmado"
                    }
                  >
                    <b>
                      {potDisplay}
                      {k.potIndivScouted && hidden ? " ✓" : ""}
                    </b>
                  </td>
                  <td className="mono" style={{ fontSize: "10.5px" }}>
                    {(() => {
                      const ad = formatAdaptationSpeedDisplay(k, "academy");
                      if (!ad.revealed) {
                        return <span style={{ color: "var(--mut)" }}>Sin evaluar</span>;
                      }
                      const adCol =
                        ad.tone === "ok"
                          ? "var(--ok)"
                          : ad.tone === "bad"
                            ? "var(--vct-red)"
                            : ad.tone === "warn"
                              ? "var(--gold)"
                              : "var(--mut)";
                      return (
                        <span style={{ color: adCol }} title={`${ad.label} (${ad.estWeeksText})`}>
                          <b>{ad.shortLabel}</b>
                          <small style={{ display: "block", fontSize: "9.5px", color: "var(--mut)" }}>
                            {ad.estWeeksText}
                          </small>
                        </span>
                      );
                    })()}
                  </td>
                  <td className="mono">{k.aim}</td>
                  <td className="mono">{k.fd}</td>
                  <td className="mono">{k.clutch}</td>
                  <td className="mono">{k.util}</td>
                  <td className="mono">{k.igl}</td>
                  <td className="mono kd-pos">{fmtMoney(k.salary)}</td>
                  <td className={`mono ${canAfford ? "" : "kd-neg"}`}>
                    <b>{fmtMoney(cost)}</b>
                  </td>
                  <td>
                    <div className="btn-group" style={{ justifyContent: "flex-end" }}>
                      {((hidden && !k.potIndivScouted) || !k.adaptationRevealed) && (
                        <button
                          type="button"
                          className="t-btn-sm mono"
                          disabled={club.budget < ADAPTATION_CONFIG.scoutingCosts.academyReport}
                          title="Pagar informe individual ($5,000) para estrechar el rango de POT y revelar su ritmo de adaptación"
                          onClick={() => refineAcademyProspect(idx)}
                        >
                          Informe $5k
                        </button>
                      )}
                      <button
                        type="button"
                        className="t-btn-sm mono t-btn-live"
                        disabled={!canAfford}
                        onClick={() => hireAcademy(idx)}
                      >
                        Contratar
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
        </>
      )}
    </>
  );
}

export function MarketTab() {
  const M = useManagerStore((s) => s.career);
  const marketFilter = useManagerStore((s) => s.marketFilter);
  const setMarketFilter = useManagerStore((s) => s.setMarketFilter);
  const signFreeAgent = useManagerStore((s) => s.signFreeAgent);
  const scoutMarketPlayerAdaptation = useManagerStore((s) => s.scoutMarketPlayerAdaptation);
  const hireCoach = useManagerStore((s) => s.hireCoach);
  const openBuyNeg = useManagerStore((s) => s.openBuyNeg);

  if (!M) return null;

  const club = M.clubs[M.userTeam];
  const costMult = getDiffCfg(M).costMult;

  if (marketFilter.view === "coaches") {
    return (
      <>
        <div className="db-controls">
          <div className="region-tabs">
            <button
              type="button"
              className="tab-btn mono"
              onClick={() => setMarketFilter("view", "players")}
            >
              JUGADORES
            </button>
            <button
              type="button"
              className="tab-btn mono active"
              onClick={() => setMarketFilter("view", "coaches")}
            >
              HEAD COACHES ({M.freeCoaches.length})
            </button>
          </div>
          <span className="mono" style={{ fontSize: "11px", color: "var(--mut)" }}>
            DT ACTUAL: <b style={{ color: "var(--fg)" }}>{club.coach.n}</b> (MAC {club.coach.macro}{" "}
            · ADP {club.coach.adapt} · DEV {club.coach.dev})
          </span>
        </div>

        <div className="sc">
          <table>
            <thead>
              <tr>
                <th style={{ textAlign: "left" }}>Head Coach</th>
                <th style={{ textAlign: "left" }}>Perfil</th>
                <th>EXP</th>
                <th>POT</th>
                <th>MAC</th>
                <th>MIC</th>
                <th>ADP</th>
                <th>DEV</th>
                <th>DISC</th>
                <th>Coste</th>
                <th>Acción</th>
              </tr>
            </thead>
            <tbody>
              {M.freeCoaches.map((c, idx) => {
                const isProsp = c.tier === "prospect" || (c.exp || 5) <= 2;
                const effFee = Math.round(((c.fee || 45000) * costMult) / 1000) * 1000;
                return (
                  <tr key={`${c.n}-${idx}`}>
                    <td style={{ textAlign: "left" }}>
                      <b>{c.n}</b>
                    </td>
                    <td style={{ textAlign: "left" }}>
                      <span
                        className="igl-tag"
                        style={{
                          margin: 0,
                          color: isProsp ? "var(--ok)" : "var(--mut)",
                          borderColor: isProsp ? "var(--ok)" : "var(--bd-hi)"
                        }}
                      >
                        {isProsp ? "PROMESA" : "CONSAGRADO"}
                      </span>
                    </td>
                    <td className="mono" style={{ color: "var(--mut)" }}>
                      {c.exp || 5}a
                    </td>
                    <td className={`mono ${(c.pot || 90) >= 93 ? "stat-elite" : ""}`}>
                      <b>{c.pot || 90}</b>
                    </td>
                    <td className="mono">{c.macro}</td>
                    <td className="mono">{c.micro}</td>
                    <td className="mono">{c.adapt}</td>
                    <td className="mono kd-pos">
                      <b>{c.dev}</b>
                    </td>
                    <td className="mono">{c.disc}</td>
                    <td className={`mono ${club.budget >= effFee ? "" : "kd-neg"}`}>
                      <b>{fmtMoney(effFee)}</b>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="t-btn-sm mono t-btn-live"
                        disabled={club.budget < effFee}
                        onClick={() => hireCoach(idx)}
                      >
                        Contratar
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </>
    );
  }

  const q = marketFilter.query.trim().toLowerCase();
  const myRep = calcManagerReputation(M);
  const payroll = club.players.reduce((s, p) => s + (p.salary || 2500), 0);
  const salaryCap = calcClubSalaryCap(club, M.settings.difficulty);
  const luxuryTax = calcWeeklyLuxuryTax(payroll, salaryCap);
  const capPct = Math.min(100, Math.round((payroll / Math.max(1, salaryCap)) * 100));

  const list: Array<{
    p: (typeof M.freeAgents)[number];
    source: string;
    isFree: boolean;
    faIdx?: number;
    fee: number;
    demandSalary: number;
    reqRep: number;
    opp: MarketOpportunityInfo;
  }> = [];

  if (marketFilter.source === "ALL" || marketFilter.source === "FREE") {
    M.freeAgents.forEach((p, idx) =>
      list.push({
        p,
        source: "Agente Libre",
        isFree: true,
        faIdx: idx,
        fee: calcFreeAgentSigningBonus(p, costMult),
        demandSalary: calcFreeAgentDemandSalary(p),
        reqRep: calcFreeAgentRequiredRep(p),
        opp: evaluateMarketOpportunity(M, null, p, myRep)
      })
    );
  }
  if (
    marketFilter.source === "ALL" ||
    marketFilter.source === "CLUBS" ||
    marketFilter.source === "OPPORTUNITIES"
  ) {
    for (const cName of Object.keys(M.clubs)) {
      if (cName === M.userTeam) continue;
      M.clubs[cName].players.forEach((p) => {
        const opp = evaluateMarketOpportunity(M, cName, p, myRep);
        if (marketFilter.source === "OPPORTUNITIES" && !opp.isOpportunity) return;
        list.push({
          p,
          source: cName,
          isFree: false,
          fee: Math.round((calcPlayerValue(p) * 1.15 * opp.discountMult) / 1000) * 1000,
          demandSalary: p.salary,
          reqRep: 0,
          opp
        });
      });
    }
  }

  const filtered = list
    .filter((item) => {
      if (
        marketFilter.role !== "ALL" &&
        !item.p.r.toLowerCase().includes(marketFilter.role.toLowerCase())
      ) {
        return false;
      }
      if (
        q &&
        !item.p.n.toLowerCase().includes(q) &&
        !item.source.toLowerCase().includes(q) &&
        !item.p.r.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (marketFilter.source === "OPPORTUNITIES") {
        return Math.max(b.p.pot, calcPlayerOvr(b.p)) - Math.max(a.p.pot, calcPlayerOvr(a.p));
      }
      return a.isFree !== b.isFree && marketFilter.source === "ALL"
        ? a.isFree
          ? -1
          : 1
        : calcPlayerOvr(b.p) - calcPlayerOvr(a.p);
    })
    .slice(0, 48);

  return (
    <>
      <div className="db-controls">
        <div className="region-tabs">
          <button
            type="button"
            className="tab-btn mono active"
            onClick={() => setMarketFilter("view", "players")}
          >
            JUGADORES
          </button>
          <button
            type="button"
            className="tab-btn mono"
            onClick={() => setMarketFilter("view", "coaches")}
          >
            HEAD COACHES ({M.freeCoaches.length})
          </button>

          <select
            className="cb-mini-sel mono"
            value={marketFilter.source}
            onChange={(e) =>
              setMarketFilter(
                "source",
                e.target.value as "ALL" | "FREE" | "OPPORTUNITIES" | "CLUBS"
              )
            }
          >
            <option value="ALL">Origen: Todos</option>
            <option value="OPPORTUNITIES">Sin Minutos / Academias</option>
            <option value="FREE">Agentes Libres ({M.freeAgents.length})</option>
            <option value="CLUBS">Clubes Rivales</option>
          </select>

          <select
            className="cb-mini-sel mono"
            value={marketFilter.role}
            onChange={(e) => setMarketFilter("role", e.target.value)}
          >
            <option value="ALL">Rol: Todos</option>
            {["Duelista", "Iniciador", "Controlador", "Centinela", "Flex"].map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <input
          type="search"
          className="search-input"
          value={marketFilter.query}
          placeholder="Buscar jugador o club..."
          onChange={(e) => setMarketFilter("query", e.target.value)}
        />
      </div>

      <div className="mgr-panel" style={{ marginBottom: "10px" }}>
        <div className="t-group-head" style={{ flexWrap: "wrap", gap: "8px" }}>
          <b className="mono">
            TOPE SALARIAL SEMANAL:{" "}
            <span className={payroll > salaryCap ? "kd-neg" : "kd-pos"}>
              {fmtMoney(payroll)} / {fmtMoney(salaryCap)}
            </span>
          </b>
          <span className="mono" style={{ fontSize: "11px", color: "var(--mut)" }}>
            {luxuryTax > 0 ? (
              <b className="kd-neg">IMPUESTO DE LUJO ACTIVO: -{fmtMoney(luxuryTax)}/SEM</b>
            ) : (
              <>
                MARGEN SALARIAL: <b className="kd-pos">{fmtMoney(salaryCap - payroll)}/SEM</b> · TU REP:{" "}
                <b style={{ color: "var(--vct-cyan)" }}>{myRep}/99</b>
              </>
            )}
          </span>
        </div>
        <div className="mgr-learn-track">
          <i
            style={{
              width: `${capPct}%`,
              background:
                payroll > salaryCap
                  ? "var(--vct-red)"
                  : capPct >= 85
                    ? "var(--gold)"
                    : "var(--ok)"
            }}
          />
        </div>
      </div>

      <div className="sc">
        <table>
          <thead>
            <tr>
              <th style={{ textAlign: "left" }}>Jugador</th>
              <th style={{ textAlign: "left" }}>Club Actual</th>
              <th>EDAD</th>
              <th>OVR</th>
              <th>POT</th>
              <th>ADAPT.</th>
              <th>AIM</th>
              <th>CLU</th>
              <th>UTI</th>
              <th>IGL</th>
              <th>Sueldo/Sem</th>
              <th>Prima / Coste</th>
              <th>Acción</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((item, idx) => {
              const p = item.p;
              const ovr = calcPlayerOvr(p);
              const canAfford = club.budget >= item.fee;
              const repLocked = item.isFree && item.reqRep > 0 && myRep < item.reqRep;
              const chalBlocked = item.opp.blockedByChallengersPrestige;
              return (
                <tr key={`${item.source}-${p.n}-${idx}`}>
                  <td style={{ textAlign: "left" }}>
                    <b>{p.n}</b>{" "}
                    <small style={{ color: "var(--mut)" }}>
                      <RoleIcon roleStr={p.r} /> {p.r}
                    </small>
                    {item.opp.opportunityTag && (
                      <small
                        className="mono"
                        style={{ display: "block", fontSize: "9.5px", color: "var(--ok)" }}
                      >
                        {item.opp.opportunityTag}
                        {item.opp.discountMult < 1
                          ? ` · -${Math.round((1 - item.opp.discountMult) * 100)}% dto`
                          : ""}
                      </small>
                    )}
                    {chalBlocked && item.opp.blockReason && (
                      <small
                        className="mono"
                        style={{ display: "block", fontSize: "9.5px", color: "var(--vct-red)" }}
                      >
                        {item.opp.blockReason}
                      </small>
                    )}
                  </td>
                  <td
                    style={{
                      textAlign: "left",
                      fontSize: "11px",
                      color: item.isFree ? undefined : "var(--mut)"
                    }}
                    className={`mono ${item.isFree ? "kd-pos" : ""}`}
                  >
                    {item.source}
                    {item.isFree && item.reqRep > 0 && (
                      <small
                        style={{
                          display: "block",
                          fontSize: "9.5px",
                          color: repLocked ? "var(--vct-red)" : "var(--mut)"
                        }}
                      >
                        REQ REP {item.reqRep}+
                      </small>
                    )}
                  </td>
                  <td className="mono" style={{ color: "var(--mut)" }}>
                    {p.age}
                  </td>
                  <td className="mono">
                    <b>{ovr}</b>
                  </td>
                  <td className={`mono ${Math.max(p.pot, ovr) >= 92 ? "stat-elite" : ""}`}>
                    {Math.max(p.pot, ovr)}
                  </td>
                  <td className="mono" style={{ fontSize: "10.5px" }}>
                    {(() => {
                      const origin = item.isFree
                        ? "free_agent"
                        : M.clubs[item.source]?.reg === club.reg
                          ? "transfer_same_reg"
                          : "transfer_import";
                      const ad = formatAdaptationSpeedDisplay(p, origin);
                      if (!ad.revealed) {
                        return <span style={{ color: "var(--mut)" }}>Sin evaluar</span>;
                      }
                      const adCol =
                        ad.tone === "ok"
                          ? "var(--ok)"
                          : ad.tone === "bad"
                            ? "var(--vct-red)"
                            : ad.tone === "warn"
                              ? "var(--gold)"
                              : "var(--mut)";
                      return (
                        <span style={{ color: adCol }} title={`${ad.label} (${ad.estWeeksText})`}>
                          <b>{ad.shortLabel}</b>
                          <small style={{ display: "block", fontSize: "9.5px", color: "var(--mut)" }}>
                            {ad.estWeeksText}
                          </small>
                        </span>
                      );
                    })()}
                  </td>
                  <td className="mono">{p.aim}</td>
                  <td className="mono">{p.clutch}</td>
                  <td className="mono">{p.util}</td>
                  <td className="mono">{p.igl}</td>
                  <td className="mono" style={{ color: "var(--mut)" }}>
                    {fmtMoney(item.demandSalary)}
                  </td>
                  <td className={`mono ${canAfford ? "" : "kd-neg"}`}>
                    <b>{fmtMoney(item.fee)}</b>
                  </td>
                  <td>
                    <div className="btn-group" style={{ justifyContent: "flex-end" }}>
                      {!p.adaptationRevealed && !chalBlocked && (
                        <button
                          type="button"
                          className="t-btn-sm mono"
                          disabled={club.budget < ADAPTATION_CONFIG.scoutingCosts.marketLockerRoom}
                          title="Informe de Vestuario ($5,000): revela el ritmo de adaptación al fichar"
                          onClick={() =>
                            scoutMarketPlayerAdaptation(item.isFree ? null : item.source, p.n)
                          }
                        >
                          Informe $5k
                        </button>
                      )}
                      {item.isFree && item.faIdx !== undefined ? (
                        <button
                          type="button"
                          className="t-btn-sm mono t-btn-live"
                          disabled={!canAfford || repLocked || chalBlocked}
                          title={
                            chalBlocked
                              ? item.opp.blockReason || undefined
                              : repLocked
                                ? `Exige Reputación de Manager ≥ ${item.reqRep} (actual: ${myRep})`
                                : undefined
                          }
                          onClick={() => signFreeAgent(item.faIdx!)}
                        >
                          {chalBlocked ? "Solo VCT" : repLocked ? `Rep ${item.reqRep}+` : "Fichar"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="t-btn-sm mono"
                          disabled={chalBlocked}
                          title={chalBlocked ? item.opp.blockReason || undefined : undefined}
                          style={{
                            borderColor: chalBlocked ? "var(--bd)" : "var(--vct-cyan)",
                            color: chalBlocked ? "var(--mut)" : "var(--vct-cyan)"
                          }}
                          onClick={() => openBuyNeg(item.source, p.n)}
                        >
                          {chalBlocked ? "Rechaza T2" : "Negociar"}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function CalendarTab() {
  const M = useManagerStore((s) => s.career);
  const [calView, setCalView] = useState<"challengers" | "vct">("challengers");
  if (!M) return null;

  const sc = M.schedule;
  const isChallengers = Boolean(
    M.customClub?.isCustomClub && M.customClub.division === "challengers" && sc.challengers
  );
  const ch = sc.challengers;

  const renderChallengersTable = (split: ChallengersSplitSchedule, title: string) => {
    const st = computeChallengersStandings(split, M.clubs);
    return (
      <div className="t-group-card">
        <div className="t-group-head">
          <b className="mono">{title}</b>
          <span className="mono" style={{ color: "var(--mut)" }}>
            TOP 4 PLAYOFFS
          </span>
        </div>
        <div className="sc">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th style={{ textAlign: "left" }}>Club</th>
                <th>PJ</th>
                <th>G-P</th>
                <th>MAP</th>
                <th>PTS</th>
              </tr>
            </thead>
            <tbody>
              {st.map((r, i) => (
                <tr key={r.team} className={r.team === M.userTeam ? "t-friend-row" : ""}>
                  <td
                    className={`mono ${i < 4 ? "kd-pos" : ""}`}
                    style={i >= 4 ? { color: "var(--mut)" } : undefined}
                  >
                    <b>{i + 1}</b>
                  </td>
                  <td style={{ textAlign: "left" }}>
                    <span className="t-team-cell">
                      <TeamLogo teamName={r.team} className="mini-team-logo" />
                      <b>{r.team}</b>
                    </span>
                  </td>
                  <td className="mono">{r.pj}</td>
                  <td className="mono">
                    <b>
                      {r.g}-{r.p}
                    </b>
                  </td>
                  <td className="mono" style={{ color: "var(--mut)" }}>
                    {r.mw}-{r.ml}
                  </td>
                  <td className="mono">
                    <b>{r.pts}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const renderStageTable = (stageObj: StageSchedule, title: string) => {
    const st = computeStageStandings(stageObj, M.clubs);
    const isOddLeague = stageObj.leagueTeams.length % 2 === 1;
    const byeClubThisWeek = stageObj.byesByWeek?.[M.week] || null;
    return (
      <div className="t-group-card">
        <div className="t-group-head" style={{ flexWrap: "wrap", gap: "6px" }}>
          <b className="mono">{title}</b>
          <span className="mono" style={{ color: "var(--mut)" }}>
            {isOddLeague
              ? `${stageObj.leagueTeams.length} CLUBES · W% → H2H → DIF · TOP 4 PO`
              : "TOP 4 PLAYOFFS"}
          </span>
        </div>
        <div className="sc">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th style={{ textAlign: "left" }}>Club</th>
                <th>PJ</th>
                <th>G-P</th>
                <th>W%</th>
                <th>MAP</th>
                <th>PTS</th>
              </tr>
            </thead>
            <tbody>
              {st.map((r, i) => (
                <tr key={r.team} className={r.team === M.userTeam ? "t-friend-row" : ""}>
                  <td
                    className={`mono ${i < 4 ? "kd-pos" : ""}`}
                    style={i >= 4 ? { color: "var(--mut)" } : undefined}
                  >
                    <b>{i + 1}</b>
                  </td>
                  <td style={{ textAlign: "left" }}>
                    <span className="t-team-cell">
                      <TeamLogo teamName={r.team} className="mini-team-logo" />
                      <b>{r.team}</b>
                      {byeClubThisWeek === r.team && (
                        <span
                          className="mono"
                          style={{
                            fontSize: "9px",
                            padding: "1px 4px",
                            borderRadius: "4px",
                            border: "1px solid var(--vct-cyan)",
                            color: "var(--vct-cyan)"
                          }}
                        >
                          BYE
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="mono">{r.pj}</td>
                  <td className="mono">
                    <b>
                      {r.g}-{r.p}
                    </b>
                  </td>
                  <td className="mono" style={{ color: "var(--mut)" }}>
                    {r.pj > 0 ? `${Math.round(r.winPct * 100)}%` : "—"}
                  </td>
                  <td className="mono" style={{ color: "var(--mut)" }}>
                    {r.mw}-{r.ml}
                  </td>
                  <td className="mono">
                    <b>{r.pts}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const renderListCard = (title: string, list: ManagerMatch[]) => (
    <div className="t-group-card">
      <div className="t-group-head">
        <b className="mono">{title}</b>
      </div>
      <div className="mgr-bracket-list" style={{ maxHeight: "260px", overflowY: "auto" }}>
        {list.map((m) => (
          <div
            key={m.id}
            className={`mgr-b-row ${
              m.teamA === M.userTeam || m.teamB === M.userTeam ? "t-friend-border" : ""
            }`}
          >
            <span className="mono" style={{ fontSize: "10px", color: "var(--mut)" }}>
              S{m.week} · {m.label}
            </span>
            <div className="mono" style={{ display: "flex", justifyContent: "space-between", fontSize: "12px" }}>
              <b className={m.played && m.winner === m.teamA ? "kd-pos" : ""}>{m.teamA || "TBD"}</b>
              <span>{m.played ? `${m.scoreA} : ${m.scoreB}` : `BO${m.fmt}`}</span>
              <b className={m.played && m.winner === m.teamB ? "kd-pos" : ""}>{m.teamB || "TBD"}</b>
            </div>
            {m.mapsLine && (
              <small className="mono" style={{ fontSize: "10px", color: "var(--mut)" }}>
                {m.mapsLine}
              </small>
            )}
          </div>
        ))}
      </div>
    </div>
  );

  const vctRanking = Object.keys(M.clubs)
    .filter((c) => !M.clubs[c].isChallengersClub && !(isChallengers && c === M.userTeam))
    .map((c) => ({
      team: c,
      pts: sc.vctPoints[c] || 0,
      reg: M.clubs[c].reg,
      ovr: calcRosterOvr(M.clubs[c].players, M.clubs[c].coach)
    }))
    .sort((a, b) => b.pts - a.pts || b.ovr - a.ovr);

  const venues = getSeasonVenues(M.season);
  const clubReg = M.clubs[M.userTeam]?.reg || "AMERICAS";
  const regVenue = getRegionalVenue(clubReg);

  if (isChallengers && ch && calView === "challengers") {
    const ascRanking = ch.split1.leagueTeams
      .map((t) => ({
        team: t,
        pts: ch.ascensionPoints[t] || 0,
        ovr: M.clubs[t] ? calcRosterOvr(M.clubs[t].players, M.clubs[t].coach) : 75
      }))
      .sort((a, b) => b.pts - a.pts || b.ovr - a.ovr);

    return (
      <>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cyan-tac/40 bg-surface px-4 py-2.5">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-tac">
              CIRCUITO CHALLENGERS {ch.region} · T{M.season}
            </div>
            <div className="font-display-vct text-base font-bold uppercase text-ink">
              Split 1 (S2–10) · Split 2 (S15–23) · VCT Ascension (S28–30)
            </div>
          </div>
          <div className="region-tabs">
            <button
              type="button"
              className="tab-btn mono active"
              onClick={() => setCalView("challengers")}
            >
              MI LIGA CHALLENGERS
            </button>
            <button
              type="button"
              className="tab-btn mono"
              onClick={() => setCalView("vct")}
            >
              ESPIAR LIGA VCT TIER-1
            </button>
          </div>
        </div>

        <div className="t-groups-grid">
          {renderChallengersTable(ch.split1, `CHALLENGERS ${ch.region} · SPLIT 1 (S2–8)`)}
          {renderListCard(`SPLIT 1 PLAYOFFS (S9–10) · TOP 4`, ch.split1.playoffs)}
        </div>

        <div className="t-groups-grid" style={{ marginTop: "10px" }}>
          {renderChallengersTable(ch.split2, `CHALLENGERS ${ch.region} · SPLIT 2 (S15–21)`)}
          {renderListCard(`SPLIT 2 PLAYOFFS (S22–23) · TOP 4`, ch.split2.playoffs)}
        </div>

        <div className="t-groups-grid" style={{ marginTop: "10px" }}>
          {renderListCard(
            `VCT ASCENSION ${ch.region} ${M.season} (S28–30 · CAMPEÓN ASCIENDE A VCT)`,
            ch.ascension
          )}
          <div className="t-group-card">
            <div className="t-group-head">
              <b className="mono">PUNTOS ASCENSION {ch.region} (TOP 4 AL BRACKET FINAL)</b>
            </div>
            <div className="sc">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th style={{ textAlign: "left" }}>Club</th>
                    <th>OVR</th>
                    <th>PTS ASC</th>
                  </tr>
                </thead>
                <tbody>
                  {ascRanking.map((r, i) => (
                    <tr key={r.team} className={r.team === M.userTeam ? "t-friend-row" : ""}>
                      <td className={`mono ${i < 4 ? "kd-pos" : ""}`}>
                        <b>{i + 1}</b>
                      </td>
                      <td style={{ textAlign: "left" }}>
                        <span className="t-team-cell">
                          <TeamLogo teamName={r.team} className="mini-team-logo" />
                          <b>{r.team}</b>
                        </span>
                      </td>
                      <td className="mono">{r.ovr}</td>
                      <td className="mono">
                        <b>{r.pts}</b>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      {isChallengers && ch && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface px-4 py-2.5">
          <span className="font-mono text-xs text-ink-muted">
            Viendo en paralelo la liga <b className="text-ink">VCT Tier-1 {clubReg}</b> y torneos internacionales.
          </span>
          <button
            type="button"
            className="tab-btn mono active"
            onClick={() => setCalView("challengers")}
          >
            ← Volver a mi Liga Challengers {ch.region}
          </button>
        </div>
      )}
      <div className="mb-3 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
        <div className="rounded-lg border border-line bg-surface px-3.5 py-2.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
            SEDE REGIONAL · {clubReg}
          </div>
          <div className="font-display-vct text-base font-bold uppercase text-ink leading-tight mt-0.5">
            {regVenue.city} • {regVenue.arena}
          </div>
        </div>
        <div className="rounded-lg border border-cyan-tac/35 bg-surface px-3.5 py-2.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-tac">
            MASTERS 1 · {venues.masters1.region}
          </div>
          <div className="font-display-vct text-base font-bold uppercase text-ink leading-tight mt-0.5">
            MASTERS {venues.masters1.city} • {venues.masters1.arena}
          </div>
        </div>
        <div className="rounded-lg border border-purple-tac/35 bg-surface px-3.5 py-2.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-purple-tac">
            MASTERS 2 · {venues.masters2.region}
          </div>
          <div className="font-display-vct text-base font-bold uppercase text-ink leading-tight mt-0.5">
            MASTERS {venues.masters2.city} • {venues.masters2.arena}
          </div>
        </div>
        <div className="rounded-lg border border-warn/45 bg-surface px-3.5 py-2.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-warn">
            CHAMPIONS {M.season} · {venues.champions.region}
          </div>
          <div className="font-display-vct text-base font-bold uppercase text-ink leading-tight mt-0.5">
            CHAMPIONS {venues.champions.city} • {venues.champions.arena}
          </div>
        </div>
      </div>

      <div className="t-groups-grid">
        {renderStageTable(
          sc.stage1,
          `${sc.stage1.leagueName.toUpperCase()} · ${regVenue.city.toUpperCase()} (${regVenue.arena.toUpperCase()})`
        )}
        {renderListCard(
          `STAGE 1 PO (S7-8) · MASTERS ${venues.masters1.city.toUpperCase()} • ${venues.masters1.arena.toUpperCase()} (S11-13)`,
          [...sc.stage1.playoffs, ...sc.stage1.masters]
        )}
      </div>

      <div className="t-groups-grid" style={{ marginTop: "10px" }}>
        {renderStageTable(
          sc.stage2,
          `${sc.stage2.leagueName.toUpperCase()} · ${regVenue.city.toUpperCase()} (${regVenue.arena.toUpperCase()})`
        )}
        {renderListCard(
          `STAGE 2 PO (S20-21) · MASTERS ${venues.masters2.city.toUpperCase()} • ${venues.masters2.arena.toUpperCase()} (S24-26)`,
          [...sc.stage2.playoffs, ...sc.stage2.masters]
        )}
      </div>

      <div className="t-groups-grid" style={{ marginTop: "10px" }}>
        {renderListCard(
          `CHAMPIONS ${venues.champions.city.toUpperCase()} • ${venues.champions.arena.toUpperCase()} ${M.season} (S29-32)`,
          sc.champions
        )}
        <div className="t-group-card">
          <div className="t-group-head">
            <b className="mono">TABLA GLOBAL PUNTOS VCT (4 CUPOS/REGIÓN A CHAMPIONS)</b>
          </div>
          <div className="sc" style={{ maxHeight: "260px", overflowY: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th style={{ textAlign: "left" }}>Equipo</th>
                  <th>REG</th>
                  <th>OVR</th>
                  <th>PTS VCT</th>
                </tr>
              </thead>
              <tbody>
                {vctRanking.map((r, i) => (
                  <tr key={r.team} className={r.team === M.userTeam ? "t-friend-row" : ""}>
                    <td
                      className={`mono ${i < 16 ? "kd-pos" : ""}`}
                      style={i >= 16 ? { color: "var(--mut)" } : undefined}
                    >
                      <b>{i + 1}</b>
                    </td>
                    <td style={{ textAlign: "left" }}>
                      <span className="t-team-cell">
                        <TeamLogo teamName={r.team} className="mini-team-logo" />
                        <b>{r.team}</b>
                      </span>
                    </td>
                    <td className="mono" style={{ color: "var(--mut)" }}>
                      {r.reg}
                    </td>
                    <td className="mono">{r.ovr}</td>
                    <td className="mono">
                      <b>{r.pts}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}

export function ClubsTab() {
  const M = useManagerStore((s) => s.career);
  const clubsFilter = useManagerStore((s) => s.clubsFilter);
  const setClubsFilter = useManagerStore((s) => s.setClubsFilter);
  const applyForClub = useManagerStore((s) => s.applyForClub);
  const openBuyNeg = useManagerStore((s) => s.openBuyNeg);
  const academies = useDbStore((s) => s.academies);
  const teamMeta = useDbStore((s) => s.teamMeta);

  if (!M) return null;

  const clubList = Object.keys(M.clubs)
    .filter((c) => clubsFilter.reg === "ALL" || M.clubs[c].reg === clubsFilter.reg)
    .sort(
      (a, b) =>
        calcRosterOvr(M.clubs[b].players, M.clubs[b].coach) -
        calcRosterOvr(M.clubs[a].players, M.clubs[a].coach)
    );

  const selName =
    clubsFilter.selectedClub && M.clubs[clubsFilter.selectedClub]
      ? clubsFilter.selectedClub
      : clubList.find((c) => c !== M.userTeam) || clubList[0];
  const selClub = M.clubs[selName];

  const myRep = calcManagerReputation(M);
  const reqRep = getClubRequiredRep(selClub);
  const nowTick = M.season * 100 + M.week;
  const cd = M.career.applyCooldown[selClub.name] || 0;
  const onCooldown = nowTick < cd;
  const repDiff = myRep - reqRep;
  const chanceLabel = repDiff >= 2 ? "ALTA" : repDiff >= -5 ? "MEDIA" : "BAJA";
  const chanceCls = repDiff >= 2 ? "kd-pos" : repDiff >= -5 ? "stat-elite" : "kd-neg";
  const selAcad = getClubAcademyInfo(selClub.name, academies, teamMeta, M.clubs);
  const mgrProf = normalizeManagerProfile(M.managerProfile);
  const totalSeries = M.career.wins + M.career.losses;
  const wrPct = totalSeries ? Math.round((M.career.wins / totalSeries) * 100) : 0;

  return (
    <>
      <div className="mgr-panel" style={{ marginBottom: "10px" }}>
        <div className="t-group-head" style={{ flexWrap: "wrap", gap: "8px", marginBottom: 0 }}>
          <div className="mono" style={{ fontSize: "12px" }}>
            <span style={{ color: "var(--mut)" }}>CURRÍCULUM DE MANAGER: </span>
            <b>{formatManagerDisplay(mgrProf)}</b>{" "}
            <span style={{ color: "var(--mut)" }}>({mgrProf.countryName})</span>
          </div>
          <div className="mono" style={{ fontSize: "11px", color: "var(--mut)" }}>
            REP <b style={{ color: "var(--vct-cyan)" }}>{myRep}/99</b> · RÉCORD{" "}
            <b style={{ color: "var(--fg)" }}>
              {M.career.wins}W-{M.career.losses}L ({wrPct}%)
            </b>{" "}
            · TÍTULOS <b style={{ color: "var(--gold)" }}>{M.trophies.length}</b> · CLUBES:{" "}
            <b style={{ color: "var(--fg)" }}>
              {(M.career.clubsManaged || [M.userTeam]).join(" → ")}
            </b>
          </div>
        </div>
      </div>

      <div className="db-controls">
        <div className="region-tabs">
          {["ALL", "AMERICAS", "EMEA", "PACIFIC", "CHINA"].map((r) => (
            <button
              key={r}
              type="button"
              className={`tab-btn mono ${clubsFilter.reg === r ? "active" : ""}`}
              onClick={() => setClubsFilter("reg", r)}
            >
              {r === "ALL" ? `TODOS (${Object.keys(M.clubs).length})` : r}
            </button>
          ))}
        </div>
        <span className="mono" style={{ fontSize: "11px", color: "var(--mut)" }}>
          Haz clic en una franquicia para inspeccionar su roster o enviar tu currículum
        </span>
      </div>

      <div className="mgr-clubs-layout">
        <div className="t-group-card">
          <div className="t-group-head">
            <b className="mono">FRANQUICIAS VCT ({clubList.length})</b>
          </div>
          <div className="sc" style={{ maxHeight: "430px", overflowY: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th style={{ textAlign: "left" }}>Club</th>
                  <th>REG</th>
                  <th>OVR</th>
                  <th>REQ REP</th>
                  <th>PTS</th>
                </tr>
              </thead>
              <tbody>
                {clubList.map((cName) => {
                  const cl = M.clubs[cName];
                  const isSel = cName === selClub.name;
                  const rReq = getClubRequiredRep(cl);
                  return (
                    <tr
                      key={cName}
                      style={{ cursor: "pointer", background: isSel ? "var(--bg3)" : undefined }}
                      onClick={() => setClubsFilter("selectedClub", cName)}
                    >
                      <td style={{ textAlign: "left" }}>
                        <span className="t-team-cell">
                          <TeamLogo teamName={cName} className="mini-team-logo" />
                          <b>{cName}</b>
                          {cName === M.userTeam && <span className="igl-tag">TÚ</span>}
                        </span>
                      </td>
                      <td className="mono" style={{ color: "var(--mut)" }}>
                        {cl.reg.slice(0, 3)}
                      </td>
                      <td className="mono">
                        <b>{calcRosterOvr(cl.players, cl.coach)}</b>
                      </td>
                      <td
                        className={`mono ${myRep >= rReq ? "kd-pos" : ""}`}
                        style={myRep < rReq ? { color: "var(--mut)" } : undefined}
                      >
                        {cName === M.userTeam ? "-" : rReq}
                      </td>
                      <td className="mono">{M.schedule.vctPoints[cName] || 0}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="t-group-card">
          <div className="t-group-head" style={{ flexWrap: "wrap", gap: "8px" }}>
            <span className="t-team-cell">
              <TeamLogo teamName={selClub.name} className="mini-team-logo" />
              <b style={{ color: selClub.color, fontSize: "15px" }}>{selClub.name}</b>
              <span className="mono" style={{ color: "var(--mut)" }}>
                DT {selClub.coach.n} · CAJA {fmtMoney(selClub.budget)} · ACAD{" "}
                {selAcad.quality.toFixed(1)}/10 ({selAcad.source})
              </span>
            </span>

            <div className="btn-group">
              {selClub.name !== M.userTeam ? (
                <>
                  <span
                    className="mono"
                    style={{ fontSize: "10.5px", alignSelf: "center", color: "var(--mut)" }}
                  >
                    REQ REP {reqRep} (<b className={chanceCls}>{chanceLabel}</b>)
                  </span>
                  <button
                    type="button"
                    className="t-btn-sm mono t-btn-live"
                    disabled={onCooldown}
                    onClick={() => applyForClub(selClub.name)}
                  >
                    {onCooldown ? `Espera ${cd - nowTick}S` : "Postular como Manager"}
                  </button>
                </>
              ) : (
                <span className="igl-tag">TU CLUB ACTUAL</span>
              )}
            </div>
          </div>

          <div className="sc">
            <table>
              <thead>
                <tr>
                  <th style={{ textAlign: "left" }}>Jugador</th>
                  <th>ESTADO</th>
                  <th>EDAD</th>
                  <th>OVR / POT</th>
                  <th>AIM</th>
                  <th>FD</th>
                  <th>CLU</th>
                  <th>UTI</th>
                  <th>IGL</th>
                  <th>Cláusula</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {selClub.players.map((p) => {
                  const ovr = calcPlayerOvr(p);
                  const buyout = Math.round((calcPlayerValue(p) * 1.15) / 1000) * 1000;
                  const stTxt = p.injuredWeeks > 0 ? `LES ${p.injuredWeeks}S` : p.sub ? "SUB" : "TIT";
                  return (
                    <tr key={p.n}>
                      <td style={{ textAlign: "left" }}>
                        <b>{p.n}</b>{" "}
                        <small style={{ color: "var(--mut)" }}>
                          <RoleIcon roleStr={p.r} /> {p.r}
                        </small>
                      </td>
                      <td
                        className={`mono ${p.injuredWeeks > 0 ? "kd-neg" : p.sub ? "" : "kd-pos"}`}
                        style={p.sub && p.injuredWeeks <= 0 ? { color: "var(--mut)" } : undefined}
                      >
                        {stTxt}
                      </td>
                      <td className="mono" style={{ color: "var(--mut)" }}>
                        {p.age}
                      </td>
                      <td className="mono">
                        <b>{ovr}</b>{" "}
                        <span style={{ color: "var(--mut)" }}>/ {Math.max(p.pot, ovr)}</span>
                      </td>
                      <td className="mono">{p.aim}</td>
                      <td className="mono">{p.fd}</td>
                      <td className="mono">{p.clutch}</td>
                      <td className="mono">{p.util}</td>
                      <td className="mono">{p.igl}</td>
                      <td className="mono" style={{ color: "var(--mut)" }}>
                        {selClub.name === M.userTeam ? "-" : fmtMoney(buyout)}
                      </td>
                      <td>
                        {selClub.name === M.userTeam ? (
                          <span className="mono" style={{ fontSize: "10px", color: "var(--mut)" }}>
                            TU CLUB
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="t-btn-sm mono"
                            style={{ borderColor: "var(--vct-cyan)", color: "var(--vct-cyan)" }}
                            onClick={() => openBuyNeg(selClub.name, p.n)}
                          >
                            Negociar
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <RivalriesPanel />
    </>
  );
}

export function NewsTab() {
  const M = useManagerStore((s) => s.career);
  const newsFilter = useManagerStore((s) => s.newsFilter);
  const setNewsFilter = useManagerStore((s) => s.setNewsFilter);

  if (!M) return null;

  const list = M.news.filter((n) => newsFilter === "ALL" || n.cat === newsFilter);
  const recordNewsCount = M.news.filter((n) => n.cat === "RECORD").length;
  const cats: ReadonlyArray<["ALL" | NewsCategory, string]> = [
    ["ALL", `TODOS (${M.news.length})`],
    ["RECORD", recordNewsCount > 0 ? `RÉCORDS (${recordNewsCount})` : "RÉCORDS"],
    ["RUMOR", "RUMORES"],
    ["UPSET", "UPSETS"],
    ["DRAMA", "DRAMA"],
    ["OFICIAL", "OFICIAL"]
  ];

  return (
    <>
      <div className="db-controls">
        <div className="region-tabs">
          {cats.map(([id, lab]) => (
            <button
              key={id}
              type="button"
              className={`tab-btn mono ${newsFilter === id ? "active" : ""}`}
              onClick={() => setNewsFilter(id)}
            >
              {lab}
            </button>
          ))}
        </div>
        <span className="mono" style={{ fontSize: "11px", color: "var(--mut)" }}>
          MAP POOL ACTIVO ({M.season}):{" "}
          <b style={{ color: "var(--fg)" }}>{M.activeMapPool.join(" · ")}</b>
        </span>
      </div>

      <div className="mb-3">
        <NewsCarousel
          variant="featured"
          sectionTitle="Titulares Destacados VCT"
          items={list.map(
            (n): CarouselNewsItem => ({
              id: n.id,
              cat: n.cat,
              headline: n.headline,
              body: n.body,
              quote: n.quote,
              source: n.source,
              dateLabel: `T${n.s} · S${n.w}`,
              teams: n.teams.filter((t) => Boolean(M.clubs[t])),
              hot: n.hot,
              recordComparison: n.recordComparison
            })
          )}
          emptyTitle="Sin titulares en esta categoría"
          emptyBody="Aún no hay noticias registradas bajo este filtro. Avanza semanas o selecciona otra categoría para explorar la cobertura del circuito."
        />
      </div>

      <div className="news-grid">
        {list.length > 0 ? (
          list.map((n) => (
            <article
              key={n.id}
              className={`news-card news-card-full ${n.cat === "RECORD" ? "is-record" : n.hot ? "is-hot" : ""}`}
            >
              <div className="news-head mono">
                <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                  <span className={`news-tag cat-${n.cat.toLowerCase()}`}>
                    {n.cat === "RECORD" ? "RÉCORD" : n.cat}
                  </span>
                  {n.source && <span className="news-source">{n.source}</span>}
                </div>
                <span style={{ color: "var(--mut)" }}>
                  T{n.s} · S{n.w}
                </span>
              </div>
              <h3>{n.headline}</h3>
              {n.recordComparison && (
                <div className="news-record-compare">
                  <span>
                    Antes: <b>{n.recordComparison.before}</b>
                  </span>
                  <span>
                    Nueva marca: <b className="val-new">{n.recordComparison.after}</b>
                  </span>
                  {n.recordComparison.dethroned && (
                    <span>
                      Destronado: <b>{n.recordComparison.dethroned}</b>
                    </span>
                  )}
                </div>
              )}
              <p>{n.body}</p>
              {n.quote && <blockquote className="news-quote">{n.quote}</blockquote>}
              {n.teams.length > 0 && (
                <div className="news-teams mono">
                  {n.teams
                    .filter((t) => Boolean(M.clubs[t]))
                    .map((t) => (
                      <span key={t} className="news-team-pill">
                        <TeamLogo teamName={t} className="news-team-logo" />
                        {t}
                      </span>
                    ))}
                </div>
              )}
            </article>
          ))
        ) : (
          <p className="mono" style={{ fontSize: "12px", color: "var(--mut)" }}>
            No hay titulares registrados en esta categoría todavía.
          </p>
        )}
      </div>
    </>
  );
}

export function FinanceTab() {
  const M = useManagerStore((s) => s.career);
  const [subView, setSubView] = useState<"finance" | "records" | "hof" | "awards" | "achievements">("finance");
  if (!M) return null;

  const club = M.clubs[M.userTeam];
  const payroll = club.players.reduce((s, p) => s + (p.salary || 2500), 0);
  const salaryCap = calcClubSalaryCap(club, M.settings.difficulty);
  const luxuryTax = calcWeeklyLuxuryTax(payroll, salaryCap);
  const brokenRecordsCount = M.recordBook
    ? Object.values(M.recordBook.worldRecords).filter((e) => e.current?.isOriginalSeed === false).length
    : 0;

  return (
    <>
      <div className="db-controls" style={{ marginBottom: "10px" }}>
        <div className="region-tabs">
          <button
            type="button"
            className={`tab-btn mono ${subView === "finance" ? "active" : ""}`}
            onClick={() => setSubView("finance")}
          >
            FINANZAS &amp; PALMARÉS
          </button>
          <button
            type="button"
            className={`tab-btn mono ${subView === "records" ? "active" : ""}`}
            onClick={() => setSubView("records")}
          >
            LIBRO DE RÉCORDS{brokenRecordsCount > 0 ? ` (${brokenRecordsCount})` : ""}
          </button>
          <button
            type="button"
            className={`tab-btn mono ${subView === "hof" ? "active" : ""}`}
            onClick={() => setSubView("hof")}
          >
            SALÓN DE LA FAMA ({(M.hallOfFame || []).length})
          </button>
          <button
            type="button"
            className={`tab-btn mono ${subView === "awards" ? "active" : ""}`}
            onClick={() => setSubView("awards")}
          >
            PREMIOS TEMPORADA ({(M.seasonAwards || []).length})
          </button>
          <button
            type="button"
            className={`tab-btn mono ${subView === "achievements" ? "active" : ""}`}
            onClick={() => setSubView("achievements")}
          >
            LOGROS ({(M.achievements || []).length}/16)
          </button>
        </div>
        <SalaryCapProgressBar
          payroll={payroll}
          salaryCap={salaryCap}
          luxuryTax={luxuryTax}
        />
      </div>

      {subView === "records" && M.recordBook ? (
        <RecordBookPanel
          recordBook={M.recordBook}
          season={M.season}
          userClub={M.userTeam}
          userRegion={club.reg}
        />
      ) : subView === "hof" ? (
        <HallOfFamePanel />
      ) : subView === "awards" ? (
        <SeasonAwardsPanel />
      ) : subView === "achievements" ? (
        <AchievementsPanel />
      ) : (
        <FinanceAndLegacyOverview />
      )}
    </>
  );
}

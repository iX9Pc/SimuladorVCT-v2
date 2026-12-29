import {
  Award,
  Binoculars,
  Crown,
  Flame,
  Lock,
  Medal,
  Play,
  Sparkles,
  Swords,
  Trophy,
  UserPlus
} from "lucide-react";
import { useState } from "react";
import { RoleIcon } from "../../components/RoleIcon.tsx";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import { useManagerStore } from "../../stores/useManagerStore.ts";
import { getRivalryTierLabel, isClasicoHeat } from "./dilemmasAndRivalries.ts";
import {
  ACHIEVEMENTS_CATALOG,
  VCT_CHALLENGES_CATALOG,
  getHallOfFameCandidates
} from "./legacyAndChallenges.ts";
import { calcAcademyPriceByPot, calcPlayerOvr, fmtMoney } from "./managerHelpers.ts";
import {
  ADAPTATION_CONFIG,
  formatAdaptationSpeedDisplay
} from "./adaptationEngine.ts";
import { SCOUT_REGIONS } from "./scoutingAndDraft.ts";
import type { ChallengeMedal } from "./types.ts";

/* ═══════════════════════════════════════════════════════════════
   FASE 3A — RED DE OJEO REGIONAL CON NIEBLA DE GUERRA
═══════════════════════════════════════════════════════════════ */
export function ScoutingNetworkPanel() {
  const M = useManagerStore((s) => s.career);
  const launchScoutMission = useManagerStore((s) => s.launchScoutMission);
  const deepScoutProspect = useManagerStore((s) => s.deepScoutProspect);
  const signScoutedProspect = useManagerStore((s) => s.signScoutedProspect);

  if (!M) return null;
  const club = M.clubs[M.userTeam];
  const missions = M.scoutMissions || [];
  const pool = M.scoutedPool || [];

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line">
          <div className="flex items-center gap-2">
            <Binoculars className="h-4 w-4 text-accent-cyan" />
            <h3 className="font-display-vct text-base font-bold uppercase tracking-wide text-ink">
              Red de Ojeo Internacional
            </h3>
          </div>
          <span className="font-mono text-[11px] text-ink-muted tabular-nums">
            MISIONES ACTIVAS: <b className="text-ink">{missions.length}/2</b> · PROSPECTOS EN CARPETA:{" "}
            <b className="text-ink">{pool.length}</b>
          </span>
        </div>

        {missions.length > 0 && (
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {missions.map((ms) => {
              const cfg = SCOUT_REGIONS.find((r) => r.id === ms.region);
              return (
                <div
                  key={ms.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-accent-cyan/35 bg-accent-cyan/5 px-3 py-2"
                >
                  <div>
                    <div className="font-mono text-xs font-bold text-ink">
                      {cfg?.label || ms.region}
                    </div>
                    <div className="font-mono text-[10.5px] text-ink-muted">
                      Ojeadores desplegados en torneos Tier 2
                    </div>
                  </div>
                  <span className="font-mono text-xs font-bold text-accent-cyan tabular-nums whitespace-nowrap">
                    {ms.weeksLeft} SEM RESTANTE{ms.weeksLeft === 1 ? "" : "S"}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-2.5">
          {SCOUT_REGIONS.map((reg) => {
            const canAfford = club.budget >= reg.cost && missions.length < 2;
            return (
              <div
                key={reg.id}
                className="flex flex-col justify-between gap-3 rounded-md border border-line bg-elevated/60 p-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-display-vct text-sm font-bold uppercase text-ink leading-tight">
                      {reg.label}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-accent-cyan tabular-nums shrink-0">
                      {fmtMoney(reg.cost)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11.5px] text-ink-muted leading-snug">{reg.desc}</p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-line/70">
                  <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                    {reg.weeks} SEM
                  </span>
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => launchScoutMission(reg.id)}
                    className="t-btn-sm mono t-btn-live"
                  >
                    Enviar Ojeador
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-lg border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line">
          <b className="font-mono text-xs uppercase text-ink">
            Carpeta de Prospectos Descubiertos ({pool.length})
          </b>
          <span className="font-mono text-[11px] text-ink-muted">
            Informe Profundo ($6,000) afina POT, revela rasgo y ritmo de adaptación, y aplica 15% de descuento
          </span>
        </div>

        {pool.length === 0 ? (
          <p className="mt-3 font-mono text-xs text-ink-muted">
            Aún no hay informes en carpeta. Lanza una misión regional arriba y avanza la semana para recibir reportes.
          </p>
        ) : (
          <div className="sc mt-3">
            <table>
              <thead>
                <tr>
                  <th style={{ textAlign: "left" }}>Prospecto</th>
                  <th style={{ textAlign: "left" }}>Región</th>
                  <th>EDAD</th>
                  <th>OVR</th>
                  <th>POT</th>
                  <th style={{ textAlign: "left" }}>Rasgo Oculto</th>
                  <th>ADAPT.</th>
                  <th>Sueldo/Sem</th>
                  <th>Coste</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {pool.map((sp) => {
                  const p = sp.player;
                  const ovr = calcPlayerOvr(p);
                  const cost = p.hireCost || calcAcademyPriceByPot(p.pot);
                  const isDeep = sp.scoutedLevel >= 2;
                  const canAfford = club.budget >= cost;
                  return (
                    <tr key={sp.id}>
                      <td style={{ textAlign: "left" }}>
                        <b>{p.n}</b>{" "}
                        <small style={{ color: "var(--mut)" }}>
                          <RoleIcon roleStr={p.r} /> {p.r}
                        </small>
                      </td>
                      <td className="mono" style={{ textAlign: "left", color: "var(--mut)", fontSize: "11px" }}>
                        {sp.region}
                      </td>
                      <td className="mono" style={{ color: "var(--mut)" }}>
                        {p.age}
                      </td>
                      <td className="mono">
                        <b>{ovr}</b>
                      </td>
                      <td className={`mono ${sp.potMax >= 92 ? "stat-elite" : ""}`}>
                        <b>
                          {sp.potMin}–{sp.potMax}?{isDeep ? " ✓" : ""}
                        </b>
                      </td>
                      <td style={{ textAlign: "left", fontSize: "11.5px" }}>
                        {isDeep ? (
                          <span className="text-accent-cyan">{sp.trait}</span>
                        ) : (
                          <span className="font-mono text-[11px] text-ink-muted">Sin verificar</span>
                        )}
                      </td>
                      <td className="mono" style={{ fontSize: "10.5px" }}>
                        {(() => {
                          const ad = formatAdaptationSpeedDisplay(p, "scouted_t2");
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
                      <td className="mono kd-pos">{fmtMoney(p.salary)}</td>
                      <td className={`mono ${canAfford ? "" : "kd-neg"}`}>
                        <b>{fmtMoney(cost)}</b>
                      </td>
                      <td>
                        <div className="btn-group" style={{ justifyContent: "flex-end" }}>
                          {!isDeep && (
                            <button
                              type="button"
                              className="t-btn-sm mono"
                              disabled={club.budget < 6000}
                              onClick={() => deepScoutProspect(sp.id)}
                            >
                              Informe $6k
                            </button>
                          )}
                          <button
                            type="button"
                            className="t-btn-sm mono t-btn-live"
                            disabled={!canAfford}
                            onClick={() => signScoutedProspect(sp.id)}
                          >
                            Fichar
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   FASE 3B — ROOKIE DRAFT ANUAL (COMBINE VCT)
═══════════════════════════════════════════════════════════════ */
export function RookieDraftPanel() {
  const M = useManagerStore((s) => s.career);
  const pickRookieDraftProspect = useManagerStore((s) => s.pickRookieDraftProspect);
  const interviewDraftProspect = useManagerStore((s) => s.interviewDraftProspect);
  const skipRookieDraft = useManagerStore((s) => s.skipRookieDraft);

  if (!M) return null;
  const club = M.clubs[M.userTeam];
  const draft = M.rookieDraft;

  if (!draft) {
    return (
      <div className="rounded-lg border border-line bg-surface p-5">
        <h3 className="font-display-vct text-base font-bold uppercase text-ink">
          Rookie Draft Anual VCT
        </h3>
        <p className="mt-1.5 text-sm text-ink-muted">
          La próxima clase del Combine se abrirá al cierre de temporada (Semana 33) con contratos
          Rookie Scale de $1,200/sem.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-line bg-surface p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-line">
        <div>
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-accent-gold" />
            <h3 className="font-display-vct text-base font-bold uppercase tracking-wide text-ink">
              Rookie Draft VCT · Clase {draft.season}
            </h3>
          </div>
          <p className="mt-1 font-mono text-[11px] text-ink-muted">
            Tu turno: <b className="text-accent-gold">PICK #{draft.userPickNumber}</b> · Contrato
            Rookie Scale: <b className="text-accent-ok">$1,200/sem × 3 Temporadas</b> ($0 traspaso)
          </p>
        </div>
        {!draft.completed ? (
          <button type="button" className="t-btn-sm mono" onClick={skipRookieDraft}>
            Pasar Turno
          </button>
        ) : (
          <span className="font-mono text-xs font-bold text-accent-ok">
            {draft.userDraftedPlayer
              ? `ELEGIDO: ${draft.userDraftedPlayer} (PICK #${draft.userPickNumber})`
              : "DRAFT FINALIZADO"}
          </span>
        )}
      </div>

      <div className="sc">
        <table>
          <thead>
            <tr>
              <th>RANK</th>
              <th style={{ textAlign: "left" }}>Prospecto</th>
              <th style={{ textAlign: "left" }}>Rol</th>
              <th>EDAD</th>
              <th>OVR</th>
              <th>POT EST.</th>
              <th style={{ textAlign: "left" }}>Perfil Combine</th>
              <th>ADAPT.</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {draft.prospects.map((pr) => {
              const p = pr.player;
              const ovr = calcPlayerOvr(p);
              const taken = Boolean(pr.draftedBy);
              const isMine = pr.draftedBy === M.userTeam;
              return (
                <tr key={pr.id} className={isMine ? "t-friend-row" : ""}>
                  <td className="mono">
                    <b>#{pr.combineRank}</b>
                  </td>
                  <td style={{ textAlign: "left" }}>
                    <b>{p.n}</b>
                  </td>
                  <td style={{ textAlign: "left" }}>
                    <RoleIcon roleStr={p.r} /> {p.r}
                  </td>
                  <td className="mono" style={{ color: "var(--mut)" }}>
                    {p.age}
                  </td>
                  <td className="mono">
                    <b>{ovr}</b>
                  </td>
                  <td className={`mono ${pr.potMax >= 94 ? "stat-elite" : ""}`}>
                    <b>
                      {p.potRevealed ? `${Math.max(p.pot, ovr)} ✓` : `${pr.potMin}–${pr.potMax}?`}
                    </b>
                  </td>
                  <td style={{ textAlign: "left", fontSize: "11.5px", color: "var(--mut)" }}>
                    {pr.trait}
                  </td>
                  <td className="mono" style={{ fontSize: "10.5px" }}>
                    {(() => {
                      const ad = formatAdaptationSpeedDisplay(p, "rookie_draft");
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
                  <td>
                    {taken ? (
                      <span
                        className={`font-mono text-[11px] font-semibold ${
                          isMine ? "text-accent-ok" : "text-ink-muted"
                        }`}
                      >
                        Pick #{pr.pickNumber} · {pr.draftedBy}
                      </span>
                    ) : !draft.completed ? (
                      <div className="btn-group" style={{ justifyContent: "flex-end" }}>
                        {!p.adaptationRevealed && (
                          <button
                            type="button"
                            className="t-btn-sm mono"
                            disabled={club.budget < ADAPTATION_CONFIG.scoutingCosts.draftCombine}
                            title="Entrevista Combine ($3,000): revela el ritmo de adaptación antes de draftear"
                            onClick={() => interviewDraftProspect(pr.id)}
                          >
                            Combine $3k
                          </button>
                        )}
                        <button
                          type="button"
                          className="t-btn-sm mono t-btn-live"
                          onClick={() => pickRookieDraftProspect(pr.id)}
                        >
                          Draftear #{draft.userPickNumber}
                        </button>
                      </div>
                    ) : (
                      <span className="font-mono text-[11px] text-ink-muted">No elegido</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   FASE 2B — RIVALIDADES H2H & CLÁSICOS VCT
═══════════════════════════════════════════════════════════════ */
export function RivalriesPanel() {
  const M = useManagerStore((s) => s.career);
  if (!M) return null;

  const list = Object.values(M.rivalries || {}).sort((a, b) => b.heat - a.heat);

  return (
    <div className="rounded-lg border border-line bg-surface p-4 mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line">
        <div className="flex items-center gap-2">
          <Flame className="h-4 w-4 text-vct" />
          <h3 className="font-display-vct text-base font-bold uppercase tracking-wide text-ink">
            Rivalidades H2H &amp; Clásicos VCT ({list.length})
          </h3>
        </div>
        <span className="font-mono text-[11px] text-ink-muted">
          Calor ≥ 60 activa Clásico VCT (+Moral y +Directiva extra al ganar)
        </span>
      </div>

      {list.length === 0 ? (
        <p className="mt-3 font-mono text-xs text-ink-muted">
          Todavía no hay historial de enfrentamientos oficiales esta carrera. Juega series de Liga, Playoffs o internacionales para forjar rivalidades.
        </p>
      ) : (
        <div className="mt-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {list.map((r) => {
            const isClasico = isClasicoHeat(r.heat);
            const tierLabel = getRivalryTierLabel(r.heat);
            const streak = r.streak || 0;
            const history = Array.isArray(r.history) ? r.history.slice(0, 5) : [];
            return (
              <div
                key={r.opponent}
                className={`rounded-md border p-3.5 space-y-2 ${
                  isClasico
                    ? "border-vct/60 bg-vct/5"
                    : "border-line bg-elevated/50"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <TeamLogo teamName={r.opponent} className="h-6 w-6 shrink-0" />
                    <b className="text-sm text-ink truncate">{r.opponent}</b>
                  </div>
                  <span
                    className={`font-mono text-[10.5px] font-bold uppercase tracking-wider whitespace-nowrap ${
                      isClasico ? "text-vct" : "text-ink-secondary"
                    }`}
                  >
                    {tierLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between font-mono text-xs tabular-nums">
                  <span className="text-ink-secondary">
                    H2H: <b className="text-ink">{r.wins}G - {r.losses}P</b>
                    {streak !== 0 && (
                      <span
                        className={`ml-2 text-[10.5px] font-semibold ${
                          streak > 0 ? "text-win" : "text-loss"
                        }`}
                      >
                        {streak > 0 ? `Racha +${streak}W` : `Racha ${Math.abs(streak)}L`}
                      </span>
                    )}
                  </span>
                  <span className={isClasico ? "text-vct font-bold" : "text-ink-secondary"}>
                    {r.heat}/100
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-surface overflow-hidden">
                  <div
                    className={isClasico ? "h-full bg-vct" : "h-full bg-accent-gold"}
                    style={{ width: `${r.heat}%` }}
                  />
                </div>
                <p className="text-[11px] text-ink-secondary leading-snug">{r.reason}</p>
                {history.length > 0 && (
                  <div className="border-t border-line pt-2 space-y-1">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                      Últimos {history.length} cruces
                    </div>
                    <div className="flex flex-wrap gap-1.5 font-mono text-[10.5px] tabular-nums">
                      {history.map((h, i) => (
                        <span
                          key={`${r.opponent}-h-${i}`}
                          title={`T${h.season} · ${h.stage}`}
                          className={`rounded border px-1.5 py-0.5 ${
                            h.won
                              ? "border-win/40 bg-win/10 text-win"
                              : "border-loss/40 bg-loss/10 text-loss"
                          }`}
                        >
                          {h.won ? "W" : "L"} {h.score} · T{h.season}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   FASE 4A — PREMIOS DE TEMPORADA (GALA VCT)
═══════════════════════════════════════════════════════════════ */
export function SeasonAwardsPanel() {
  const M = useManagerStore((s) => s.career);
  if (!M) return null;

  const list = M.seasonAwards || [];

  if (list.length === 0) {
    return (
      <div className="rounded-lg border border-line bg-surface p-5">
        <div className="flex items-center gap-2">
          <Award className="h-4 w-4 text-accent-gold" />
          <h3 className="font-display-vct text-base font-bold uppercase text-ink">
            Gala de Premios de Temporada VCT
          </h3>
        </div>
        <p className="mt-2 text-sm text-ink-muted">
          Los galardones oficiales (MVP de Temporada, Novato del Año, Mejor Head Coach, Rey del
          Clutch y Quinteto All-VCT) se entregan al cerrar cada temporada en la Semana 33.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {list.map((aw) => (
        <div key={aw.season} className="rounded-lg border border-line bg-surface p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-line pb-2.5">
            <div className="flex items-center gap-2">
              <Crown className="h-4 w-4 text-accent-gold" />
              <h3 className="font-display-vct text-base font-bold uppercase tracking-wide text-ink">
                Gala VCT · Temporada {aw.season}
              </h3>
            </div>
            <span className="font-mono text-[11px] text-ink-muted">PREMIOS OFICIALES</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            <div className="rounded-md border border-accent-gold/40 bg-accent-gold/5 p-3">
              <div className="font-mono text-[10px] uppercase tracking-wider text-accent-gold">
                MVP de la Temporada
              </div>
              <div className="mt-1 font-display-vct text-lg font-bold text-ink">{aw.mvp.name}</div>
              <div className="font-mono text-[11px] text-ink-muted tabular-nums">
                {aw.mvp.club} · Rating <b className="text-ink">{aw.mvp.rating}</b> · {aw.mvp.acs} ACS
              </div>
            </div>

            <div className="rounded-md border border-line bg-elevated/60 p-3">
              <div className="font-mono text-[10px] uppercase tracking-wider text-accent-cyan">
                Novato del Año (ROY)
              </div>
              <div className="mt-1 font-display-vct text-lg font-bold text-ink">
                {aw.rookieOfYear.name}
              </div>
              <div className="font-mono text-[11px] text-ink-muted tabular-nums">
                {aw.rookieOfYear.club} · {aw.rookieOfYear.age}a · Rating{" "}
                <b className="text-ink">{aw.rookieOfYear.rating}</b>
              </div>
            </div>

            <div className="rounded-md border border-line bg-elevated/60 p-3">
              <div className="font-mono text-[10px] uppercase tracking-wider text-accent-ok">
                Mejor Head Coach
              </div>
              <div className="mt-1 font-display-vct text-lg font-bold text-ink">
                {aw.coachOfYear.name}
              </div>
              <div className="font-mono text-[11px] text-ink-muted tabular-nums">
                {aw.coachOfYear.club} · OVR <b className="text-ink">{aw.coachOfYear.ovr}</b> ·{" "}
                {aw.coachOfYear.titles} título(s)
              </div>
            </div>

            <div className="rounded-md border border-line bg-elevated/60 p-3">
              <div className="font-mono text-[10px] uppercase tracking-wider text-vct">
                Rey del Clutch
              </div>
              <div className="mt-1 font-display-vct text-lg font-bold text-ink">
                {aw.clutchKing.name}
              </div>
              <div className="font-mono text-[11px] text-ink-muted tabular-nums">
                {aw.clutchKing.club} · CLU <b className="text-ink">{aw.clutchKing.clutch}</b> ·{" "}
                Rating {aw.clutchKing.rating}
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-line/70">
            <div className="font-mono text-[10.5px] uppercase tracking-wider text-ink-muted mb-2">
              Quinteto Ideal All-VCT First Team
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {aw.allVctTeam.map((m) => (
                <div
                  key={`${aw.season}-${m.slot}-${m.name}`}
                  className="rounded-md border border-line bg-elevated/40 px-2.5 py-2"
                >
                  <div className="font-mono text-[9.5px] uppercase text-ink-muted">{m.slot}</div>
                  <div className="font-semibold text-xs text-ink truncate">{m.name}</div>
                  <div className="font-mono text-[10.5px] text-accent-cyan tabular-nums">
                    {m.club} · {m.rating}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   FASE 4B — SALÓN DE LA FAMA DEL CLUB
═══════════════════════════════════════════════════════════════ */
export function HallOfFamePanel() {
  const M = useManagerStore((s) => s.career);
  const inductHallOfFame = useManagerStore((s) => s.inductHallOfFame);
  if (!M) return null;

  const inducted = M.hallOfFame || [];
  const candidates = getHallOfFameCandidates(M);

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-line bg-surface p-4">
        <div className="flex items-center justify-between pb-3 border-b border-line">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-accent-gold" />
            <h3 className="font-display-vct text-base font-bold uppercase tracking-wide text-ink">
              Salón de la Fama · Leyendas Inmortalizadas ({inducted.length})
            </h3>
          </div>
        </div>

        {inducted.length === 0 ? (
          <p className="mt-3 font-mono text-xs text-ink-muted">
            Aún no has inmortalizado ninguna leyenda. Selecciona una figura elegible de tu club abajo para inaugurar el Salón de la Fama.
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {inducted.map((h) => (
              <div
                key={h.id}
                className="rounded-md border border-accent-gold/45 bg-accent-gold/5 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <b className="font-display-vct text-base uppercase text-ink">{h.name}</b>
                  <span className="font-mono text-[10px] font-bold text-accent-gold uppercase">
                    T{h.inductedSeason} ·{" "}
                    {h.kind === "manager"
                      ? "MANAGER LEYENDA"
                      : h.kind === "coach"
                        ? "HEAD COACH"
                        : h.role}
                  </span>
                </div>
                <div className="mt-1.5 font-mono text-[11px] text-ink-muted tabular-nums">
                  {h.club} · Pico OVR <b className="text-ink">{h.peakOvr}</b> · {h.titlesWon} títulos ·{" "}
                  {h.avgRating}
                </div>
                <p className="mt-1.5 text-xs text-ink-muted">{h.blurb}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-lg border border-line bg-surface p-4">
        <div className="flex items-center justify-between pb-3 border-b border-line">
          <b className="font-mono text-xs uppercase text-ink">
            Candidatos Elegibles en {M.userTeam} ({candidates.length})
          </b>
          <span className="font-mono text-[11px] text-ink-muted">
            Jugadores OVR 88+, 12+ mapas, campeones o Manager con 2+ títulos / Champions
          </span>
        </div>

        {candidates.length === 0 ? (
          <p className="mt-3 font-mono text-xs text-ink-muted">
            Sigue compitiendo o levantando trofeos para desbloquear candidatos elegibles.
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {candidates.map((cand) => (
              <div
                key={cand.id}
                className="flex items-center justify-between gap-3 rounded-md border border-line bg-elevated/60 p-3"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-ink truncate">
                    {cand.name}{" "}
                    <span className="font-mono text-[11px] text-ink-muted">· {cand.role}</span>
                  </div>
                  <div className="font-mono text-[11px] text-ink-muted tabular-nums">
                    Pico OVR {cand.peakOvr} · {cand.mapsPlayed} partidos · {cand.avgRating}
                  </div>
                </div>
                <button
                  type="button"
                  className="t-btn-sm mono t-btn-live shrink-0"
                  onClick={() => inductHallOfFame(cand)}
                >
                  Inmortalizar
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   FASE 4C — LOGROS DE CARRERA (16 HITOS)
═══════════════════════════════════════════════════════════════ */
export function AchievementsPanel() {
  const M = useManagerStore((s) => s.career);
  if (!M) return null;

  const unlockedMap = new Map((M.achievements || []).map((a) => [a.id, a]));
  const unlockedCount = unlockedMap.size;

  return (
    <div className="rounded-lg border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-accent-gold" />
          <h3 className="font-display-vct text-base font-bold uppercase tracking-wide text-ink">
            Logros de Carrera VCT ({unlockedCount}/{ACHIEVEMENTS_CATALOG.length})
          </h3>
        </div>
        <span className="font-mono text-[11px] text-ink-muted">
          Cada hito desbloqueado suma Reputación permanente de Manager
        </span>
      </div>

      <div className="mt-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2.5">
        {ACHIEVEMENTS_CATALOG.map((ach) => {
          const rec = unlockedMap.get(ach.id);
          return (
            <div
              key={ach.id}
              className={`rounded-md border p-3 transition-colors ${
                rec
                  ? "border-accent-gold/45 bg-accent-gold/5"
                  : "border-line bg-elevated/35 opacity-75"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  {rec ? (
                    <Trophy className="h-3.5 w-3.5 text-accent-gold shrink-0" />
                  ) : (
                    <Lock className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                  )}
                  <b className="text-xs text-ink leading-tight">{ach.title}</b>
                </div>
                <span className="font-mono text-[10px] font-bold text-accent-cyan shrink-0">
                  +{ach.repBonus} REP
                </span>
              </div>
              <p className="mt-1.5 text-[11.5px] text-ink-muted leading-snug">{ach.desc}</p>
              <div className="mt-2 font-mono text-[10px] text-ink-muted">
                {rec ? (
                  <span className="text-accent-gold">
                    Desbloqueado · T{rec.unlockedAtSeason} S{rec.unlockedAtWeek} ({rec.club})
                  </span>
                ) : (
                  <span>Pendiente</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   FASE 5 — MODO DESAFÍOS Y ESCENARIOS HISTÓRICOS VCT
═══════════════════════════════════════════════════════════════ */
const MEDAL_LABEL: Record<ChallengeMedal, { text: string; cls: string }> = {
  bronze: { text: "BRONCE", cls: "text-[#CD7F32] border-[#CD7F32]/50 bg-[#CD7F32]/10" },
  silver: { text: "PLATA", cls: "text-[#CBD5E1] border-[#CBD5E1]/50 bg-[#CBD5E1]/10" },
  gold: { text: "ORO", cls: "text-accent-gold border-accent-gold/50 bg-accent-gold/10" }
};

export function ChallengesTab() {
  const M = useManagerStore((s) => s.career);
  const medals = useManagerStore((s) => s.challengeMedals);
  const launchMatchChallenge = useManagerStore((s) => s.launchMatchChallenge);
  const launchCareerChallenge = useManagerStore((s) => s.launchCareerChallenge);
  const [filter, setFilter] = useState<"all" | "match" | "season">("all");

  const list = VCT_CHALLENGES_CATALOG.filter((c) => filter === "all" || c.kind === filter);
  const goldCnt = Object.values(medals).filter((m) => m === "gold").length;
  const silverCnt = Object.values(medals).filter((m) => m === "silver").length;
  const bronzeCnt = Object.values(medals).filter((m) => m === "bronze").length;

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-line bg-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Swords className="h-4 w-4 text-vct" />
            <h3 className="font-display-vct text-lg font-bold uppercase tracking-wide text-ink">
              Modo Desafíos &amp; Escenarios Históricos VCT
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-ink-muted">
            Pon a prueba tu coaching en vivo en series decisivas o inicia carreras bajo reglas extremas. Tus medallas se guardan de forma permanente.
          </p>
        </div>

        <div className="flex items-center gap-4 font-mono text-xs tabular-nums">
          <span className="text-accent-gold font-bold">ORO: {goldCnt}</span>
          <span className="text-ink">PLATA: {silverCnt}</span>
          <span className="text-[#CD7F32]">BRONCE: {bronzeCnt}</span>
        </div>
      </div>

      {M?.activeChallenge && (
        <div className="rounded-md border border-accent-gold/45 bg-accent-gold/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
          <span>
            <b className="text-accent-gold">RETO DE CARRERA ACTIVO:</b> {M.activeChallenge.title}
          </span>
          <span className="text-ink-muted">Meta Oro: {M.activeChallenge.goalSummary}</span>
        </div>
      )}

      <div className="region-tabs">
        {(
          [
            ["all", `TODOS (${VCT_CHALLENGES_CATALOG.length})`],
            ["match", "PARTIDOS EN VIVO (4)"],
            ["season", "RETOS DE CARRERA (4)"]
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`tab-btn mono ${filter === id ? "active" : ""}`}
            onClick={() => setFilter(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {list.map((ch) => {
          const medal = medals[ch.id];
          const mCfg = medal ? MEDAL_LABEL[medal] : null;
          return (
            <article
              key={ch.id}
              className="rounded-lg border border-line bg-surface p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-wider text-accent-cyan">
                      {ch.eraTag} · {ch.difficulty}
                    </div>
                    <h4 className="mt-0.5 font-display-vct text-lg font-bold uppercase text-ink leading-tight">
                      {ch.title}
                    </h4>
                  </div>
                  {mCfg ? (
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-bold shrink-0 ${mCfg.cls}`}
                    >
                      <Medal className="h-3 w-3" />
                      {mCfg.text}
                    </span>
                  ) : (
                    <span className="font-mono text-[10px] text-ink-muted uppercase shrink-0">
                      Sin medalla
                    </span>
                  )}
                </div>

                <p className="mt-2 text-xs text-ink-muted leading-relaxed">{ch.summary}</p>

                <div className="mt-3 space-y-1 rounded-md border border-line bg-elevated/50 p-2.5 font-mono text-[11px]">
                  <div className="text-[#CD7F32]">
                    <b>BRONCE:</b> <span className="text-ink-muted">{ch.bronzeGoal}</span>
                  </div>
                  <div className="text-ink">
                    <b>PLATA:</b> <span className="text-ink-muted">{ch.silverGoal}</span>
                  </div>
                  <div className="text-accent-gold">
                    <b>ORO:</b> <span className="text-ink-muted">{ch.goldGoal}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-line">
                <span className="font-mono text-[10.5px] text-ink-muted">
                  {ch.kind === "match"
                    ? "Incluye Coaching en Vivo del Head Coach"
                    : "Carrera completa con reglas del desafío"}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    ch.kind === "match"
                      ? launchMatchChallenge(ch.id)
                      : launchCareerChallenge(ch.id)
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-vct/60 bg-vct/15 px-3 py-1.5 font-mono text-xs font-semibold text-vct hover:bg-vct/25 transition-colors cursor-pointer shrink-0"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{ch.kind === "match" ? "Jugar en Vivo" : "Iniciar Reto"}</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

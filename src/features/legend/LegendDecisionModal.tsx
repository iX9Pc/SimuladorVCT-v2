import {
  AlertTriangle,
  Award,
  Copy,
  Crown,
  Download,
  Mic,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trophy,
  Upload,
  X,
  Zap
} from "lucide-react";
import { useState } from "react";
import { AgentIcon } from "../../components/AgentIcon.tsx";
import { RoleIcon } from "../../components/RoleIcon.tsx";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import { useLegendStore } from "../../stores/useLegendStore.ts";
import { useUiStore } from "../../stores/useUiStore.ts";
import { LEGEND_ACHIEVEMENTS_CATALOG, SUBREGIONS } from "./constants.ts";
import { calcLegendOvr, fmtMoney } from "./legendHelpers.ts";
import type {
  LegendDecisionPrompt,
  LegendMvpInterviewPrompt,
  LegendMvpInterviewTone,
  LegendSeasonRecap
} from "./types.ts";

export function LegendDecisionPanel({
  prompt,
  playerName,
  onChoose
}: {
  prompt: LegendDecisionPrompt;
  playerName: string;
  onChoose: (optionId: string) => void;
}) {
  return (
    <div
      role="dialog"
      aria-label="Decisión Clave del Jugador"
      className="rounded-lg border border-vct/50 bg-surface p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-mono text-xs text-vct font-semibold">
            <Zap className="h-3.5 w-3.5" />
            <span>
              PAUSA TÁCTICA · MAPA {prompt.mapIndex + 1}
              {prompt.mapName ? ` (${prompt.mapName.toUpperCase()})` : ""} · RONDA{" "}
              {prompt.roundNumber} · MARCADOR {prompt.scoreUser}-{prompt.scoreOpp}
            </span>
          </div>
          <h3 className="font-display-vct text-2xl font-bold text-ink">{prompt.title}</h3>
          <p className="text-sm text-ink-secondary">{prompt.situation}</p>
        </div>
        <span className="font-mono text-xs text-ink-muted whitespace-nowrap">
          Decisión de {playerName}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {prompt.options.map((opt) => {
          const riskColor =
            opt.riskLabel === "SEGURO"
              ? "text-win"
              : opt.riskLabel === "EQUILIBRADO"
                ? "text-cyan-tac"
                : "text-warn";
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChoose(opt.id)}
              className="flex flex-col justify-between gap-3 rounded-lg border border-line-strong bg-canvas p-4 text-left hover:border-vct hover:bg-elevated transition-colors cursor-pointer"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                  <span className={`font-semibold ${riskColor}`}>{opt.riskLabel}</span>
                  <span className="text-ink-muted tabular-nums">
                    {opt.statKey.toUpperCase()} {opt.statValue}
                  </span>
                </div>
                <div className="text-sm font-semibold text-ink">{opt.label}</div>
                <p className="text-xs leading-relaxed text-ink-secondary">{opt.description}</p>
              </div>

              <div className="flex items-center justify-between border-t border-line pt-2.5 font-mono text-xs tabular-nums">
                <span className="text-ink-muted">Prob. de éxito</span>
                <span className="font-bold text-ink">{opt.successChance}%</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function LegendSaveModal({
  open,
  onClose,
  onTriggerFileImport
}: {
  open: boolean;
  onClose: () => void;
  onTriggerFileImport: () => void;
}) {
  const getSaveJsonString = useLegendStore((s) => s.getSaveJsonString);
  const exportSave = useLegendStore((s) => s.exportSave);
  const importSave = useLegendStore((s) => s.importSave);
  const notify = useUiStore((s) => s.notify);

  const [pasteText, setPasteText] = useState("");
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    const raw = getSaveJsonString();
    if (!raw) return;
    try {
      await navigator.clipboard.writeText(raw);
      setCopied(true);
      notify("Respaldo de partida copiado al portapapeles.", "success");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      notify("No se pudo copiar automáticamente; usa Guardar Partida.", "warn");
    }
  };

  const handlePasteImport = () => {
    if (!pasteText.trim()) return;
    try {
      const parsed = JSON.parse(pasteText);
      const res = importSave(parsed);
      if (!res.ok) {
        notify(res.err, "error");
      } else {
        notify(res.summary, "success");
        setPasteText("");
        onClose();
      }
    } catch {
      notify("El texto pegado no es un JSON válido.", "error");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-lg rounded-lg border border-line-strong bg-surface p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <div>
            <h3 className="font-display-vct text-xl font-bold text-ink">
              Guardar / Cargar Partida
            </h3>
            <p className="text-xs text-ink-muted">
              Tu progreso se guarda automáticamente en el navegador y puedes respaldarlo o cargar otro archivo.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-ink-muted hover:text-ink cursor-pointer"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <button
            type="button"
            onClick={exportSave}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-vct px-3 py-2 text-xs font-semibold text-white hover:bg-vct-hover transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Guardar Partida</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-canvas px-3 py-2 text-xs font-medium text-ink hover:bg-elevated transition-colors cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>{copied ? "Copiado" : "Copiar Respaldo"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onTriggerFileImport();
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-canvas px-3 py-2 text-xs font-medium text-ink hover:bg-elevated transition-colors cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Cargar Partida</span>
          </button>
        </div>

        <div className="space-y-2 border-t border-line pt-3">
          <label className="block text-xs font-medium text-ink-secondary">
            O pega aquí el código de una partida guardada:
          </label>
          <textarea
            rows={4}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder='{"format": "vct-sim-legend-save", ...}'
            className="w-full rounded-lg border border-line-strong bg-canvas p-2.5 font-mono text-xs text-ink placeholder:text-ink-muted focus:border-vct focus:outline-none"
          />
          <button
            type="button"
            disabled={!pasteText.trim()}
            onClick={handlePasteImport}
            className="rounded-lg border border-line-strong bg-elevated px-3.5 py-2 text-xs font-semibold text-ink hover:border-vct disabled:opacity-40 cursor-pointer"
          >
            Cargar desde texto
          </button>
        </div>
      </div>
    </div>
  );
}

export function LegendRetiredScreen() {
  const career = useLegendStore((s) => s.career);
  const resetCareer = useLegendStore((s) => s.resetCareer);
  const exportSave = useLegendStore((s) => s.exportSave);

  if (!career) return null;
  const p = career.player;
  const ovr = calcLegendOvr(p);
  const avgRating = p.careerMaps > 0 ? (p.careerRatingSum / p.careerMaps).toFixed(2) : "0.00";
  const avgAcs = p.careerMaps > 0 ? Math.round(p.careerAcsSum / p.careerMaps) : 0;
  const kd = (p.careerKills / Math.max(1, p.careerDeaths)).toFixed(2);
  const sub = SUBREGIONS[p.subregionId];

  return (
    <div className="mx-auto max-w-4xl space-y-6 rounded-lg border border-line bg-surface p-6 sm:p-8">
      <div className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="font-mono text-xs text-warn font-semibold">
            Salón de la Fama · Carrera Retirada
          </div>
          <h1 className="font-display-vct text-4xl font-bold text-ink">
            {p.flag} {p.username}
          </h1>
          <p className="text-sm text-ink-secondary">
            {p.countryName} ({sub.label}) · {p.role} · Retirado a los {p.age} años en {career.club.name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportSave}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-canvas px-3.5 py-2 text-xs font-medium text-ink hover:bg-elevated cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Guardar Legado</span>
          </button>
          <button
            type="button"
            onClick={resetCareer}
            className="inline-flex items-center gap-1.5 rounded-lg bg-vct px-4 py-2 text-xs font-semibold text-white hover:bg-vct-hover cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Nueva Carrera</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono tabular-nums">
        <div className="rounded-md bg-canvas p-3.5">
          <div className="text-[11px] text-ink-muted">OVR Final / POT</div>
          <div className="text-xl font-bold text-ink mt-0.5">
            {ovr} / {p.pot}
          </div>
        </div>
        <div className="rounded-md bg-canvas p-3.5">
          <div className="text-[11px] text-ink-muted">Récord · Mapas</div>
          <div className="text-xl font-bold text-ink mt-0.5">
            {p.careerWins}W-{p.careerLosses}L · {p.careerMaps}M
          </div>
        </div>
        <div className="rounded-md bg-canvas p-3.5">
          <div className="text-[11px] text-ink-muted">Rating · ACS · K/D</div>
          <div className="text-xl font-bold text-win mt-0.5">
            {avgRating} · {avgAcs} · {kd}
          </div>
        </div>
        <div className="rounded-md bg-canvas p-3.5">
          <div className="text-[11px] text-ink-muted">Ganancias · MVPs</div>
          <div className="text-xl font-bold text-warn mt-0.5">
            {fmtMoney(p.careerEarnings)} · {p.careerMvps}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Trophy className="h-4 w-4 text-warn" />
            <span>Vitrina de Trofeos ({career.trophies.length})</span>
          </div>
          {career.trophies.length === 0 ? (
            <p className="text-xs text-ink-muted">Sin trofeos oficiales registrados.</p>
          ) : (
            <div className="divide-y divide-line rounded-md border border-line bg-canvas">
              {career.trophies.map((t) => (
                <div key={t.id} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                  <div>
                    <div className="font-semibold text-ink">{t.title}</div>
                    <div className="font-mono text-[11px] text-ink-muted">
                      {t.season} · {t.club} · {t.score} vs {t.opponent}
                    </div>
                  </div>
                  {t.wasMvp && <span className="font-mono font-bold text-warn">MVP</span>}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Award className="h-4 w-4 text-cyan-tac" />
            <span>
              Logros Desbloqueados ({career.achievements.length}/{LEGEND_ACHIEVEMENTS_CATALOG.length})
            </span>
          </div>
          <div className="divide-y divide-line rounded-md border border-line bg-canvas">
            {LEGEND_ACHIEVEMENTS_CATALOG.filter((a) => career.achievements.includes(a.id)).map(
              (a) => (
                <div key={a.id} className="px-3.5 py-2.5 text-xs">
                  <div className="font-semibold text-ink">{a.title}</div>
                  <div className="text-ink-muted">{a.desc}</div>
                </div>
              )
            )}
            {career.achievements.length === 0 && (
              <div className="px-3.5 py-3 text-xs text-ink-muted">
                Sin logros desbloqueados aún.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function toneMeta(tone: LegendMvpInterviewTone): { label: string; cls: string } {
  switch (tone) {
    case "HUMILDE":
      return { label: "HUMILDE · EQUIPO", cls: "text-win" };
    case "CONFIADO":
      return { label: "CONFIADO · PICANTE", cls: "text-vct" };
    case "TÁCTICO":
      return { label: "ANALÍTICO · TÁCTICO", cls: "text-cyan-tac" };
    case "FANS":
      return { label: "AFICIÓN · CARISMA", cls: "text-warn" };
    case "POLEMICO":
      return { label: "POLÉMICO · RIESGO PR", cls: "text-loss" };
    case "PR_ELITE":
      return { label: "PR ÉLITE · ASESOR MEDIA", cls: "text-warn" };
  }
}

export function LegendMvpInterviewModal({
  prompt,
  playerName,
  clubName,
  onAnswer,
  onSkip
}: {
  prompt: LegendMvpInterviewPrompt;
  playerName: string;
  clubName: string;
  onAnswer: (optionId: string) => void;
  onSkip: () => void;
}) {
  const hasAdvisor = prompt.mediaAdvisorLevel > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Entrevista Post-Partido MVP"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto"
    >
      <div className="my-auto w-full max-w-3xl rounded-lg border border-warn/50 bg-surface shadow-2xl overflow-hidden">
        {/* Top Broadcast Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-canvas px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-warn/15 text-warn shrink-0">
              <Mic className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-warn">
                ENTREVISTA POST-PARTIDO · {prompt.contextBadge}
              </div>
              <h3 className="font-display-vct text-xl sm:text-2xl font-bold text-ink truncate">
                {playerName} — MVP de la Serie ({prompt.scoreStr} vs {prompt.opponentName})
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onSkip}
            title="Declinar entrevista"
            className="inline-flex items-center gap-1 rounded-md border border-line-strong bg-surface px-2.5 py-1.5 font-mono text-[11px] text-ink-muted hover:text-ink cursor-pointer"
          >
            <span>Omitir</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* MVP Telemetry Strip */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5 rounded-md border border-line bg-canvas p-3 font-mono text-xs tabular-nums">
            <div>
              <div className="text-[10px] text-ink-muted">CLUB</div>
              <div className="font-semibold text-ink truncate">{clubName}</div>
            </div>
            <div>
              <div className="text-[10px] text-ink-muted">AGENTE</div>
              <div className="inline-flex items-center gap-1.5 font-semibold text-ink mt-0.5">
                <AgentIcon agent={prompt.userAgent} size={18} />
                <span>{prompt.userAgent}</span>
              </div>
            </div>
            <div>
              <div className="text-[10px] text-ink-muted">RATING 2.0</div>
              <div className="font-bold text-win">{prompt.userRating.toFixed(2)} ★</div>
            </div>
            <div>
              <div className="text-[10px] text-ink-muted">ACS</div>
              <div className="font-bold text-ink">{prompt.userAcs}</div>
            </div>
            <div>
              <div className="text-[10px] text-ink-muted">K / D / A</div>
              <div className="font-semibold text-ink">
                {prompt.userKills}/{prompt.userDeaths}/{prompt.userAssists}
              </div>
            </div>
          </div>

          {/* Journalist Question */}
          <div className="rounded-lg border-l-2 border-vct bg-canvas/80 px-4 py-3.5 space-y-1.5">
            <div className="font-mono text-[11px] font-semibold text-vct uppercase tracking-wider">
              {prompt.reporterName} · {prompt.outlet}
            </div>
            <p className="text-sm sm:text-[15px] leading-relaxed font-medium text-ink">
              &ldquo;{prompt.question}&rdquo;
            </p>
          </div>

          {/* Media Advisor Briefing */}
          {prompt.advisorBriefing ? (
            <div className="flex items-start gap-2.5 rounded-md border border-cyan-tac/40 bg-cyan-tac/10 px-3.5 py-2.5 text-xs">
              <ShieldCheck className="h-4 w-4 text-cyan-tac shrink-0 mt-0.5" />
              <div className="text-ink">
                <span className="font-mono font-bold text-cyan-tac mr-1.5">
                  ASESOR DE MEDIA NV.{prompt.mediaAdvisorLevel}:
                </span>
                <span className="text-ink-secondary">{prompt.advisorBriefing}</span>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-md border border-line bg-canvas px-3.5 py-2 text-[11px] text-ink-muted font-mono">
              <span>
                Responde por instinto. Contrata un Asesor de Media en Inversiones para recibir guía
                PR y desbloquear respuestas de élite.
              </span>
            </div>
          )}

          {/* Answer Options */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {prompt.options.map((opt) => {
              const tm = toneMeta(opt.tone);
              const showRiskAlert = Boolean(hasAdvisor && opt.isRiskyTrap);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onAnswer(opt.id)}
                  className={`flex flex-col justify-between gap-2.5 rounded-lg border p-4 text-left transition-colors cursor-pointer ${
                    opt.isPrElite
                      ? "md:col-span-2 border-warn/60 bg-warn/10 hover:bg-warn/15"
                      : showRiskAlert
                        ? "border-loss/50 bg-loss/[0.06] hover:bg-loss/10"
                        : opt.isRecommended && hasAdvisor
                          ? "border-cyan-tac/60 bg-canvas hover:bg-elevated"
                          : "border-line-strong bg-canvas hover:border-vct hover:bg-elevated"
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 font-mono text-[10.5px]">
                      <span className={`font-bold ${tm.cls}`}>{tm.label}</span>
                      {opt.isPrElite ? (
                        <span className="inline-flex items-center gap-1 font-bold text-warn">
                          <Sparkles className="h-3 w-3" />
                          <span>DESBLOQUEADO PR</span>
                        </span>
                      ) : showRiskAlert ? (
                        <span className="inline-flex items-center gap-1 font-bold text-loss">
                          <AlertTriangle className="h-3 w-3" />
                          <span>RIESGO PR</span>
                        </span>
                      ) : opt.isRecommended && hasAdvisor ? (
                        <span className="font-bold text-cyan-tac">RECOMENDADO POR ASESOR</span>
                      ) : null}
                    </div>
                    <div className="text-sm font-semibold text-ink">{opt.label}</div>
                    <p className="text-xs italic leading-relaxed text-ink-secondary">
                      &ldquo;{opt.quote}&rdquo;
                    </p>
                  </div>

                  {showRiskAlert && opt.riskWarning ? (
                    <div className="border-t border-loss/25 pt-2 font-mono text-[11px] text-loss">
                      {opt.riskWarning}
                    </div>
                  ) : hasAdvisor && opt.advisorHint ? (
                    <div className="border-t border-line pt-2 font-mono text-[11px] text-cyan-tac">
                      {opt.advisorHint}
                    </div>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function LegendSeasonRecapModal({
  recap,
  playerName,
  onClose,
  onGoOffers
}: {
  recap: LegendSeasonRecap;
  playerName: string;
  onClose: () => void;
  onGoOffers: () => void;
}) {
  const globalChamps = recap.champions.filter((c) => c.tier !== "REGIONAL");
  const regionalChamps = recap.champions.filter((c) => c.tier === "REGIONAL");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Resumen y Premios de Temporada ${recap.season}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto"
    >
      <div className="my-auto w-full max-w-5xl rounded-lg border border-warn/50 bg-surface shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-canvas px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-warn/15 text-warn shrink-0">
              <Crown className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-warn">
                GALA ANUAL VCT · CIERRE DE TEMPORADA {recap.season}
              </div>
              <h2 className="font-display-vct text-2xl sm:text-3xl font-bold text-ink">
                Campeones del Año & Premios Individuales
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar Gala"
            className="rounded-md p-1.5 text-ink-muted hover:bg-elevated hover:text-ink cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-6 max-h-[80vh] overflow-y-auto">
          {/* User Highlight Banner if won awards */}
          {recap.userWonAwards.length > 0 && (
            <div className="flex flex-col gap-2 rounded-lg border border-warn/50 bg-warn/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5 text-xs">
                <Trophy className="h-4 w-4 text-warn shrink-0" />
                <div>
                  <span className="font-semibold text-ink">
                    ¡Noche de gala para {playerName}!
                  </span>{" "}
                  <span className="text-ink-secondary">
                    Premios obtenidos en T{recap.season}:{" "}
                    <strong className="text-warn">{recap.userWonAwards.join(" · ")}</strong>
                  </span>
                </div>
              </div>
              <span className="font-mono text-[11px] font-bold text-warn whitespace-nowrap">
                +8 REP · +10 HYPE
              </span>
            </div>
          )}

          {/* Section 1: Yearly Champions (Global + 4 Regions) */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 border-b border-line pb-2">
              <Trophy className="h-4 w-4 text-warn" />
              <h3 className="font-display-vct text-xl font-bold text-ink">
                Ganadores Oficiales del Año {recap.season}
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {globalChamps.map((c) => (
                <div
                  key={c.id}
                  className={`rounded-lg border p-3.5 space-y-2 ${
                    c.isUserClub
                      ? "border-warn bg-warn/10"
                      : c.tier === "CHAMPIONS"
                        ? "border-line-strong bg-canvas"
                        : "border-line bg-canvas"
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[10.5px]">
                    <span className={c.tier === "CHAMPIONS" ? "font-bold text-warn" : "text-cyan-tac font-semibold"}>
                      {c.tier === "CHAMPIONS" ? "MUNDIAL" : "MASTERS GLOBAL"}
                    </span>
                    {c.isUserClub && <span className="font-bold text-warn">TU CLUB ★</span>}
                  </div>
                  <div className="text-xs font-medium text-ink-secondary">{c.title}</div>
                  {c.venueLabel && (
                    <div className="font-mono text-[10px] text-ink-muted truncate">
                      {c.venueLabel}
                    </div>
                  )}
                  <div className="flex items-center gap-2.5 pt-1">
                    <TeamLogo teamName={c.winnerClub} className="h-8 w-8" />
                    <div className="min-w-0">
                      <div className="font-display-vct text-lg font-bold text-ink truncate">
                        {c.winnerClub}
                      </div>
                      {c.runnerUpClub && (
                        <div className="font-mono text-[10.5px] text-ink-muted truncate">
                          Final vs {c.runnerUpClub}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              {regionalChamps.map((c) => (
                <div
                  key={c.id}
                  className={`flex items-center gap-2.5 rounded-md border px-3 py-2.5 ${
                    c.isUserClub ? "border-warn/60 bg-warn/10" : "border-line bg-canvas"
                  }`}
                >
                  <TeamLogo teamName={c.winnerClub} className="h-7 w-7" />
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] text-ink-muted truncate">
                      {c.title.replace("Campeón Regional · ", "")}
                    </div>
                    <div className="text-xs font-bold text-ink truncate">
                      {c.winnerClub} {c.isUserClub ? "★" : ""}
                    </div>
                    {c.venueLabel && (
                      <div className="font-mono text-[9.5px] text-ink-muted truncate">
                        {c.venueLabel}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Section 2: Individual Awards */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 border-b border-line pb-2">
              <Award className="h-4 w-4 text-cyan-tac" />
              <h3 className="font-display-vct text-xl font-bold text-ink">
                Premios Individuales VCT {recap.season}
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {recap.awards.map((aw) => (
                <div
                  key={aw.id}
                  className={`rounded-lg border p-3.5 space-y-2 ${
                    aw.isUser
                      ? "border-vct bg-vct/10"
                      : aw.id === "player_of_year"
                        ? "border-warn/50 bg-canvas"
                        : "border-line bg-canvas"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[10.5px]">
                    <span className={aw.isUser ? "font-bold text-vct" : "font-semibold text-warn"}>
                      {aw.title}
                    </span>
                    {aw.isUser && <span className="font-bold text-vct">TÚ ★</span>}
                  </div>
                  <div className="flex items-center gap-2.5">
                    <TeamLogo teamName={aw.clubName} className="h-7 w-7" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-ink truncate">{aw.winnerName}</div>
                      <div className="font-mono text-[11px] text-ink-muted truncate">
                        {aw.clubName} · {aw.roleStr}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-t border-line pt-2 font-mono text-[11px] tabular-nums">
                    <span className="text-ink-muted truncate">{aw.subtitle}</span>
                    <span className="font-semibold text-win whitespace-nowrap ml-2">
                      {aw.statLine}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Section 3: All-Pro First Team + Personal Season Summary */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-2.5">
              <div className="font-mono text-xs font-bold uppercase tracking-wider text-ink-secondary">
                Quinteto Ideal del Año · VCT All-Pro {recap.season}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                {recap.allPro.map((m) => (
                  <div
                    key={`${m.role}-${m.playerName}`}
                    className={`rounded-md border p-2.5 space-y-1.5 ${
                      m.isUser ? "border-vct bg-vct/10" : "border-line bg-canvas"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <RoleIcon roleStr={m.role} className="h-3.5 w-3.5" />
                      <span className="font-mono text-[10px] font-bold text-win tabular-nums">
                        {m.rating}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-ink truncate">
                      {m.playerName} {m.isUser ? "★" : ""}
                    </div>
                    <div className="font-mono text-[10px] text-ink-muted truncate">
                      {m.clubName}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 rounded-lg border border-line bg-canvas p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-ink-secondary">
                  Tu Balance T{recap.season}
                </span>
                <span className="font-mono text-[11px] text-cyan-tac font-semibold">
                  {recap.userSummary.bestPhase}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                <div>
                  <div className="text-[10px] text-ink-muted">CLUB / OVR</div>
                  <div className="font-bold text-ink truncate">
                    {recap.userSummary.clubName} ({recap.userSummary.ovrEnd})
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-ink-muted">RATING / ACS</div>
                  <div className="font-bold text-win">
                    {recap.userSummary.avgRating.toFixed(2)} · {recap.userSummary.avgAcs}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-ink-muted">K/D · MVPS</div>
                  <div className="font-bold text-warn">
                    {recap.userSummary.kd.toFixed(2)} · {recap.userSummary.mvps}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line bg-canvas px-5 py-3.5">
          <button
            type="button"
            onClick={onGoOffers}
            className="rounded-lg border border-line-strong bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-elevated transition-colors cursor-pointer"
          >
            Ir al Mercado Off-Season
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-vct px-5 py-2 text-xs font-semibold text-white hover:bg-vct-hover transition-colors cursor-pointer"
          >
            Continuar Carrera
          </button>
        </div>
      </div>
    </div>
  );
}

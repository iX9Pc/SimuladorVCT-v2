import { Award, Copy, Download, RotateCcw, Trophy, Upload, X, Zap } from "lucide-react";
import { useState } from "react";
import { useLegendStore } from "../../stores/useLegendStore.ts";
import { useUiStore } from "../../stores/useUiStore.ts";
import { LEGEND_ACHIEVEMENTS_CATALOG, SUBREGIONS } from "./constants.ts";
import { calcLegendOvr, fmtMoney } from "./legendHelpers.ts";
import type { LegendDecisionPrompt } from "./types.ts";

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
              PAUSA TÁCTICA · MAPA {prompt.mapIndex + 1} · RONDA {prompt.roundNumber} · MARCADOR{" "}
              {prompt.scoreUser}-{prompt.scoreOpp}
            </span>
          </div>
          <h3 className="font-display-vct text-2xl font-bold text-ink">{prompt.title}</h3>
          <p className="text-sm text-ink-secondary">{prompt.situation}</p>
        </div>
        <span className="font-mono text-xs text-ink-muted whitespace-nowrap">
          Decisión de {playerName}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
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
      notify("JSON de Modo Leyenda copiado al portapapeles.", "success");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      notify("No se pudo copiar automáticamente; usa Descargar JSON.", "warn");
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
              Guardar / Importar Carrera Leyenda
            </h3>
            <p className="text-xs text-ink-muted">
              Tu partida se guarda automáticamente en el navegador y puedes respaldarla en JSON.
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
            <span>Descargar JSON</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-canvas px-3 py-2 text-xs font-medium text-ink hover:bg-elevated transition-colors cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>{copied ? "Copiado" : "Copiar JSON"}</span>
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
            <span>Cargar Archivo</span>
          </button>
        </div>

        <div className="space-y-2 border-t border-line pt-3">
          <label className="block text-xs font-medium text-ink-secondary">
            O pega aquí un JSON guardado de Modo Leyenda:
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
            Importar desde texto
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
            <span>Exportar Legado</span>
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

import {
  ArrowRight,
  Award,
  Check,
  Copy,
  Crown,
  Download,
  FileJson,
  Globe2,
  Image as ImageIcon,
  Map as MapIcon,
  Share2,
  Sparkles,
  Trophy,
  Upload,
  UserCheck,
  UserMinus,
  X
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { getSeasonVenues } from "../../core/index.ts";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import { useDbStore } from "../../stores/useDbStore.ts";
import { useManagerStore } from "../../stores/useManagerStore.ts";
import { useUiStore } from "../../stores/useUiStore.ts";
import { getSafeTeamGlowColor } from "../broadcast/broadcastMeta.ts";
import { formatCleanTrophyTitle } from "./economyRules.ts";
import {
  calcCareerScore,
  calcManagerReputation,
  fmtMoney,
  getDiffCfg
} from "./managerHelpers.ts";
import {
  MANAGER_COUNTRIES,
  findCountryOption,
  formatManagerDisplay,
  normalizeManagerProfile
} from "./managerProfile.ts";
import type { ManagerCareerState, ManagerProfile, SeasonRecapData } from "./types.ts";

/* ═══════════════════════════════════════════════════════════════
   1. MODAL DE PERFIL DE MANAGER (CREAR / EDITAR)
═══════════════════════════════════════════════════════════════ */
export function ManagerProfileModal({
  mode,
  targetClubName,
  initialProfile,
  onConfirm,
  onQuickStart,
  onClose
}: {
  mode: "create" | "edit";
  targetClubName?: string;
  initialProfile: ManagerProfile;
  onConfirm: (profile: ManagerProfile) => void;
  onQuickStart?: () => void;
  onClose: () => void;
}) {
  const normInit = normalizeManagerProfile(initialProfile);
  const [name, setName] = useState(
    mode === "create" && normInit.name === "Manager" ? "" : normInit.name
  );
  const [countryCode, setCountryCode] = useState(normInit.countryCode);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const selectedCountry = findCountryOption(countryCode);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(
      normalizeManagerProfile({
        name: name.trim() || "Manager",
        countryCode: selectedCountry.code,
        countryName: selectedCountry.name,
        flag: selectedCountry.flag
      })
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Perfil de Manager"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[540px] rounded-2xl border border-line-strong bg-surface text-ink shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 w-full bg-gradient-to-r from-vct via-cyan-tac to-vct" />

        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-line">
          <div className="flex items-center gap-2.5 min-w-0">
            {targetClubName ? (
              <TeamLogo teamName={targetClubName} className="h-8 w-8 shrink-0" />
            ) : (
              <UserCheck className="h-5 w-5 text-vct shrink-0" />
            )}
            <div className="min-w-0">
              <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-vct">
                {mode === "create"
                  ? `CREDENCIAL OFICIAL VCT · ${targetClubName || "NUEVA CARRERA"}`
                  : "PERFIL DE MANAGER"}
              </div>
              <h3 className="m-0 font-display-vct text-xl font-bold uppercase tracking-wide text-ink leading-tight">
                {mode === "create" ? "Identidad del Manager" : "Editar Credencial de Manager"}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-canvas/70 text-ink-muted hover:text-ink transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="mgr-profile-tag"
              className="block font-mono text-[10.5px] font-bold uppercase tracking-wider text-ink-muted"
            >
              Username / Tag de Manager
            </label>
            <input
              id="mgr-profile-tag"
              type="text"
              maxLength={22}
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Víctor, V1k, CoachZ..."
              className="w-full rounded-lg border border-line-strong bg-canvas px-3.5 py-2.5 font-mono text-sm text-ink placeholder:text-ink-muted/70 focus:outline-none focus:border-vct"
            />
            <div className="font-mono text-[10.5px] text-ink-muted">
              Vista previa:{" "}
              <b className="text-ink">
                MGR: {selectedCountry.flag} {name.trim() || "Manager"}
              </b>{" "}
              ({selectedCountry.name})
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
                <Globe2 className="h-3.5 w-3.5 text-cyan-tac" />
                País / Nacionalidad
              </span>
              <span className="font-mono text-[10.5px] text-ink-secondary">
                {selectedCountry.flag} {selectedCountry.name}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 max-h-[210px] overflow-y-auto pr-1">
              {MANAGER_COUNTRIES.map((c) => {
                const active = c.code === countryCode;
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => setCountryCode(c.code)}
                    className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left font-mono text-[11px] transition-colors cursor-pointer ${
                      active
                        ? "border-vct bg-vct/15 text-ink font-bold"
                        : "border-line bg-canvas/60 text-ink-secondary hover:border-line-strong hover:text-ink"
                    }`}
                  >
                    <span className="text-sm leading-none shrink-0">{c.flag}</span>
                    <span className="truncate">{c.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-line flex flex-wrap items-center justify-end gap-2">
            {mode === "create" && onQuickStart ? (
              <button
                type="button"
                onClick={onQuickStart}
                className="rounded-lg border border-line-strong bg-elevated px-4 py-2 font-mono text-xs font-semibold text-ink-secondary hover:text-ink transition-colors cursor-pointer"
              >
                Inicio rápido
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-line-strong bg-elevated px-4 py-2 font-mono text-xs font-semibold text-ink-secondary hover:text-ink transition-colors cursor-pointer"
              >
                Cancelar
              </button>
            )}
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-vct px-5 py-2 font-mono text-xs font-bold text-white hover:bg-vct-hover transition-colors cursor-pointer"
            >
              <span>{mode === "create" ? "Firmar y Dirigir" : "Guardar Perfil"}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   2. MODAL EXPORTAR / IMPORTAR PARTIDA JSON (ARCHIVO + TEXTO)
═══════════════════════════════════════════════════════════════ */
export function SaveJsonModal({
  hasCareer,
  onClose,
  onTriggerFileImport
}: {
  hasCareer: boolean;
  onClose: () => void;
  onTriggerFileImport: () => void;
}) {
  const exportSave = useManagerStore((s) => s.exportSave);
  const getSaveJsonString = useManagerStore((s) => s.getSaveJsonString);
  const importSave = useManagerStore((s) => s.importSave);
  const notify = useUiStore((s) => s.notify);

  const [pasteText, setPasteText] = useState("");
  const [showPreview, setShowPreview] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const exportedJson = useMemo(() => {
    if (!hasCareer || !showPreview) return "";
    return getSaveJsonString() || "";
  }, [hasCareer, showPreview, getSaveJsonString]);

  const handleCopyJson = async () => {
    const raw = getSaveJsonString();
    if (!raw) {
      notify("No hay una partida activa para copiar.", "warn");
      return;
    }
    try {
      await navigator.clipboard.writeText(raw);
      setCopied(true);
      notify("JSON de la partida copiado al portapapeles.", "success");
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setShowPreview(true);
      notify("No se pudo copiar automáticamente. Usa el cuadro de vista previa para copiar.", "info");
    }
  };

  const handleImportFromText = () => {
    const trimmed = pasteText.trim();
    if (!trimmed) {
      notify("Pega primero el texto JSON de una partida guardada.", "warn");
      return;
    }
    try {
      const parsed = JSON.parse(trimmed);
      const res = importSave(parsed);
      if (!res.ok) {
        notify(res.err, "error");
        return;
      }
      notify(res.summary, "success");
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Formato JSON inválido";
      notify(`Error al leer JSON pegado: ${msg}`, "error");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Exportar o Importar partida en JSON"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[620px] max-h-[90vh] overflow-y-auto rounded-2xl border border-line-strong bg-surface text-ink shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 w-full bg-gradient-to-r from-cyan-tac via-vct to-cyan-tac" />

        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-line">
          <div className="flex items-center gap-2.5">
            <FileJson className="h-5 w-5 text-cyan-tac shrink-0" />
            <div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-cyan-tac">
                RESPALDO PORTABLE · FORMATO JSON
              </div>
              <h3 className="m-0 font-display-vct text-xl font-bold uppercase tracking-wide text-ink leading-tight">
                Exportar e Importar Partida
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-canvas/70 text-ink-muted hover:text-ink transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {hasCareer && (
            <section className="rounded-xl border border-line bg-canvas/60 p-4 space-y-3">
              <div>
                <b className="font-mono text-xs uppercase tracking-wider text-ink">
                  Exportar Carrera Actual
                </b>
                <p className="m-0 mt-0.5 text-xs text-ink-secondary">
                  Descarga tu carrera como archivo .json o copia el código JSON para moverla entre navegadores o compartirla.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    exportSave();
                    notify("Archivo .json descargado.", "success");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-vct px-3.5 py-2 font-mono text-xs font-bold text-white hover:bg-vct-hover transition-colors cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Descargar .json</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-tac/50 bg-cyan-tac/10 px-3.5 py-2 font-mono text-xs font-bold text-cyan-tac hover:bg-cyan-tac/20 transition-colors cursor-pointer"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? "¡Copiado!" : "Copiar JSON al portapapeles"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPreview((v) => !v)}
                  className="rounded-lg border border-line-strong bg-elevated px-3 py-2 font-mono text-[11px] text-ink-secondary hover:text-ink transition-colors cursor-pointer"
                >
                  {showPreview ? "Ocultar texto" : "Ver texto JSON"}
                </button>
              </div>
              {showPreview && (
                <textarea
                  readOnly
                  value={exportedJson}
                  onFocus={(e) => e.currentTarget.select()}
                  rows={4}
                  className="w-full rounded-lg border border-line bg-surface p-2.5 font-mono text-[10.5px] text-ink-secondary resize-none focus:outline-none"
                />
              )}
            </section>
          )}

          <section className="rounded-xl border border-line bg-canvas/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <b className="font-mono text-xs uppercase tracking-wider text-ink">
                  Importar Carrera Guardada
                </b>
                <p className="m-0 mt-0.5 text-xs text-ink-secondary">
                  Carga un archivo .json desde tu dispositivo o pega directamente el texto JSON aquí abajo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onTriggerFileImport();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-elevated px-3.5 py-2 font-mono text-xs font-semibold text-ink hover:border-vct/50 transition-colors cursor-pointer shrink-0"
              >
                <Upload className="h-3.5 w-3.5 text-vct" />
                <span>Subir archivo .json</span>
              </button>
            </div>

            <textarea
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              rows={5}
              placeholder='Pega aquí el JSON completo de tu partida ({"format":"vct-sim-manager-save", ...})'
              className="w-full rounded-lg border border-line-strong bg-surface p-3 font-mono text-[11px] text-ink placeholder:text-ink-muted/70 focus:outline-none focus:border-cyan-tac"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10.5px] text-ink-muted">
                Compatible con saves v3 y v4 · Migración automática incluida
              </span>
              <button
                type="button"
                disabled={!pasteText.trim()}
                onClick={handleImportFromText}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-tac px-4 py-2 font-mono text-xs font-bold text-slate-950 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <span>Importar desde texto JSON</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   3. MODAL TARJETA COMPARTIBLE DE PERFIL / CARRERA (PNG + TEXTO)
═══════════════════════════════════════════════════════════════ */
export function ShareCareerCardModal({
  career,
  onClose
}: {
  career: ManagerCareerState;
  onClose: () => void;
}) {
  const teamMeta = useDbStore((s) => s.teamMeta);
  const notify = useUiStore((s) => s.notify);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const profile = normalizeManagerProfile(career.managerProfile);
  const club = career.clubs[career.userTeam];
  const accent = getSafeTeamGlowColor(teamMeta, career.userTeam);
  const rep = calcManagerReputation(career);
  const { score, grade, verdict } = calcCareerScore(career);
  const diffCfg = getDiffCfg(career);
  const total = career.career.wins + career.career.losses;
  const wrPct = total ? ((career.career.wins / total) * 100).toFixed(1) : "0.0";
  const seasonsManaged = Math.max(1, (career.seasonHistory?.length || 0) + (career.ended ? 0 : 1));

  const bestLegend = useMemo(() => {
    if (career.hallOfFame && career.hallOfFame.length > 0) {
      const h = career.hallOfFame[0];
      return {
        name: h.name,
        subtitle: `${h.role} · ${h.club} · ${h.avgRating}`,
        badge: "SALÓN DE LA FAMA"
      };
    }
    const topStat = Object.values(career.careerPlayerStats || {})
      .filter((p) => p.maps >= 1)
      .sort((a, b) => b.ratingSum / b.maps - a.ratingSum / a.maps)[0];
    if (topStat) {
      return {
        name: topStat.name,
        subtitle: `${topStat.role} · Rating ${(topStat.ratingSum / topStat.maps).toFixed(2)} (${topStat.maps} mapas)`,
        badge: "ESTRELLA DE LA ERA"
      };
    }
    return null;
  }, [career.hallOfFame, career.careerPlayerStats]);

  const recentTrophies = useMemo(
    () =>
      career.trophies
        .slice(-3)
        .reverse()
        .map((t) => `${t.season} ${formatCleanTrophyTitle(t.season, t.title)}`),
    [career.trophies]
  );

  const buildShareText = () => {
    const trophyLine =
      career.trophies.length > 0
        ? `🏆 ${career.trophies.length} Títulos (CH:${career.career.championsTitles} · M:${career.career.mastersTitles} · Reg:${career.career.regionalTitles})`
        : "🏆 0 Títulos (en búsqueda de la primera copa)";
    const legendLine = bestLegend ? `⭐ Leyenda: ${bestLegend.name} (${bestLegend.subtitle})` : "";
    return [
      `🎮 VCT SIM 2027 · TARJETA DE MANAGER`,
      `👤 ${profile.flag} ${profile.name} (${profile.countryName}) · ${career.userTeam} (${diffCfg.label})`,
      `📊 Récord: ${career.career.wins}W-${career.career.losses}L (${wrPct}% WR) · ${seasonsManaged} Temp. · Rep ${rep}/99`,
      `🏅 Nota de Carrera: ${grade} (${score}/100) — ${verdict}`,
      trophyLine,
      legendLine
    ]
      .filter(Boolean)
      .join("\n");
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(buildShareText());
      setCopied(true);
      notify("Resumen de carrera copiado al portapapeles.", "success");
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      notify("No se pudo copiar al portapapeles en este navegador.", "warn");
    }
  };

  const handleDownloadPng = () => {
    try {
      const W = 1200;
      const H = 630;
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Dark broadcast background
      const bgGrad = ctx.createLinearGradient(0, 0, W, H);
      bgGrad.addColorStop(0, "#090D16");
      bgGrad.addColorStop(0.55, "#111827");
      bgGrad.addColorStop(1, "#0B1120");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Club ambient glow
      const glow = ctx.createRadialGradient(220, 150, 20, 220, 150, 380);
      glow.addColorStop(0, `${accent}44`);
      glow.addColorStop(1, "transparent");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      // Top accent bar
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, W, 8);

      // Frame border
      ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 24, W - 48, H - 48);

      // Header Eyebrow
      ctx.fillStyle = "#38BDF8";
      ctx.font = "700 18px 'JetBrains Mono', monospace";
      ctx.fillText(
        `VCT SIM 2027 · TARJETA OFICIAL DE CARRERA · ${diffCfg.label.toUpperCase()}`,
        56,
        74
      );

      // Manager Name & Country
      ctx.fillStyle = "#F8FAFC";
      ctx.font = "700 54px 'Barlow Condensed', system-ui, sans-serif";
      ctx.fillText(`${profile.flag}  ${profile.name.toUpperCase()}`, 56, 138);

      ctx.fillStyle = accent;
      ctx.font = "700 28px 'Barlow Condensed', system-ui, sans-serif";
      ctx.fillText(
        `${career.userTeam.toUpperCase()} · ${club?.reg || "VCT"} · TEMPORADA ${career.season}`,
        56,
        178
      );

      ctx.fillStyle = "#94A3B8";
      ctx.font = "500 17px 'JetBrains Mono', monospace";
      ctx.fillText(`${verdict}  ·  ${profile.countryName}`, 56, 212);

      // Grade box on top right
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.strokeStyle = "#F5B731";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(W - 224, 56, 168, 152, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#94A3B8";
      ctx.font = "700 14px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText("NOTA CARRERA", W - 140, 86);

      ctx.fillStyle = "#F5B731";
      ctx.font = "800 72px 'Barlow Condensed', system-ui, sans-serif";
      ctx.fillText(grade, W - 140, 162);

      ctx.fillStyle = "#E2E8F0";
      ctx.font = "600 15px 'JetBrains Mono', monospace";
      ctx.fillText(`${score} / 100 PTS`, W - 140, 192);
      ctx.textAlign = "left";

      // KPI grid (4 boxes)
      const kpis = [
        { label: "RÉCORD GLOBAL", value: `${career.career.wins}W - ${career.career.losses}L`, sub: `${wrPct}% WIN RATE`, color: "#F8FAFC" },
        { label: "TEMPORADAS", value: `${seasonsManaged}`, sub: `CLUBES: ${(career.career.clubsManaged || [career.userTeam]).length}`, color: "#38BDF8" },
        { label: "REPUTACIÓN", value: `${rep} / 99`, sub: `RACHA MÁX: ${career.bestStreak || 0}W`, color: "#22D3EE" },
        { label: "TÍTULOS VCT", value: `${career.trophies.length}`, sub: `CH:${career.career.championsTitles} · M:${career.career.mastersTitles} · R:${career.career.regionalTitles}`, color: "#F5B731" }
      ];

      const boxW = 256;
      const boxGap = 21;
      const startY = 254;
      kpis.forEach((k, idx) => {
        const bx = 56 + idx * (boxW + boxGap);
        ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
        ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(bx, startY, boxW, 134, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#94A3B8";
        ctx.font = "700 14px 'JetBrains Mono', monospace";
        ctx.fillText(k.label, bx + 20, startY + 32);

        ctx.fillStyle = k.color;
        ctx.font = "700 44px 'Barlow Condensed', system-ui, sans-serif";
        ctx.fillText(k.value, bx + 20, startY + 86);

        ctx.fillStyle = "#CBD5E1";
        ctx.font = "500 14px 'JetBrains Mono', monospace";
        ctx.fillText(k.sub, bx + 20, startY + 114);
      });

      // Bottom left: Recent trophies
      ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
      ctx.strokeStyle = "rgba(245, 183, 49, 0.35)";
      ctx.beginPath();
      ctx.roundRect(56, 414, 534, 152, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#F5B731";
      ctx.font = "700 15px 'JetBrains Mono', monospace";
      ctx.fillText("PALMARÉS DESTACADO", 78, 446);

      ctx.fillStyle = "#F1F5F9";
      ctx.font = "600 18px 'JetBrains Mono', monospace";
      if (recentTrophies.length > 0) {
        recentTrophies.forEach((line, idx) => {
          ctx.fillText(`🏆  ${line.slice(0, 42)}`, 78, 482 + idx * 28);
        });
      } else {
        ctx.fillStyle = "#94A3B8";
        ctx.fillText("Proyecto en construcción — sin copas aún", 78, 492);
      }

      // Bottom right: Legend / Best Player
      ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
      ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
      ctx.beginPath();
      ctx.roundRect(612, 414, 532, 152, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#38BDF8";
      ctx.font = "700 15px 'JetBrains Mono', monospace";
      ctx.fillText(bestLegend?.badge || "LEYENDA DEL CLUB", 634, 446);

      if (bestLegend) {
        ctx.fillStyle = "#F8FAFC";
        ctx.font = "700 36px 'Barlow Condensed', system-ui, sans-serif";
        ctx.fillText(bestLegend.name, 634, 494);
        ctx.fillStyle = "#CBD5E1";
        ctx.font = "500 16px 'JetBrains Mono', monospace";
        ctx.fillText(bestLegend.subtitle.slice(0, 46), 634, 530);
      } else {
        ctx.fillStyle = "#94A3B8";
        ctx.font = "500 16px 'JetBrains Mono', monospace";
        ctx.fillText("Aún no se inmortalizó ninguna leyenda.", 634, 496);
      }

      // Footer
      ctx.fillStyle = "#64748B";
      ctx.font = "500 13px 'JetBrains Mono', monospace";
      ctx.fillText(
        `CAJA ACTUAL: ${fmtMoney(club?.budget || 0)}  ·  CLUBES: ${(career.career.clubsManaged || [career.userTeam]).join(" → ").slice(0, 65)}`,
        56,
        594
      );

      const dataUrl = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `VCT_Career_${profile.name.replace(/\s+/g, "_")}_${career.userTeam.replace(/\s+/g, "_")}_T${career.season}.png`;
      a.click();
      notify("Tarjeta PNG descargada correctamente.", "success");
    } catch {
      notify("Error al generar la imagen PNG.", "error");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tarjeta compartible de carrera"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[660px] rounded-2xl border border-line-strong bg-surface text-ink shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="h-1.5 w-full"
          style={{ background: `linear-gradient(90deg, ${accent}, #38BDF8, #F5B731)` }}
        />

        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-line">
          <div className="flex items-center gap-2">
            <Share2 className="h-4 w-4 text-cyan-tac" />
            <b className="font-mono text-xs uppercase tracking-[0.12em] text-ink">
              Tarjeta de Carrera · VCT Sim 2027
            </b>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar tarjeta"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-canvas/70 text-ink-muted hover:text-ink transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Preview broadcast card */}
          <div
            className="relative overflow-hidden rounded-xl border border-line-strong bg-canvas p-5 space-y-4"
            style={{
              boxShadow: `0 0 38px -14px color-mix(in srgb, ${accent} 45%, transparent)`
            }}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className="flex h-16 w-16 items-center justify-center rounded-xl bg-surface p-2 shrink-0"
                  style={{ border: `1.5px solid color-mix(in srgb, ${accent} 55%, var(--line))` }}
                >
                  <TeamLogo teamName={career.userTeam} className="h-full w-full" />
                </div>
                <div className="min-w-0">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-cyan-tac">
                    {diffCfg.label.toUpperCase()} · {club?.reg || "VCT"} · T{career.season}
                  </div>
                  <div className="font-display-vct text-3xl font-bold uppercase tracking-wide text-ink leading-none mt-1 truncate">
                    {formatManagerDisplay(profile)}
                  </div>
                  <div className="font-mono text-xs mt-1" style={{ color: accent }}>
                    <b>{career.userTeam}</b>{" "}
                    <span className="text-ink-muted">· {verdict}</span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-warn/50 bg-warn/10 px-4 py-2 text-center font-mono shrink-0">
                <div className="text-[9.5px] uppercase tracking-wider text-ink-muted">NOTA</div>
                <div className="font-display-vct text-4xl font-bold text-warn leading-none">
                  {grade}
                </div>
                <div className="text-[10.5px] text-ink-secondary mt-0.5 tabular-nums">
                  {score}/100
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums">
              <div className="rounded-lg border border-line bg-surface/80 p-2.5">
                <div className="text-[9.5px] uppercase text-ink-muted">Récord</div>
                <div className="text-sm font-bold text-ink mt-0.5">
                  {career.career.wins}W-{career.career.losses}L
                </div>
                <div className="text-[10px] text-win">{wrPct}% WR</div>
              </div>
              <div className="rounded-lg border border-line bg-surface/80 p-2.5">
                <div className="text-[9.5px] uppercase text-ink-muted">Temporadas</div>
                <div className="text-sm font-bold text-ink mt-0.5">{seasonsManaged}</div>
                <div className="text-[10px] text-ink-muted">
                  {(career.career.clubsManaged || [career.userTeam]).length} club(es)
                </div>
              </div>
              <div className="rounded-lg border border-line bg-surface/80 p-2.5">
                <div className="text-[9.5px] uppercase text-ink-muted">Reputación</div>
                <div className="text-sm font-bold text-cyan-tac mt-0.5">{rep}/99</div>
                <div className="text-[10px] text-ink-muted">Racha {career.bestStreak || 0}W</div>
              </div>
              <div className="rounded-lg border border-line bg-surface/80 p-2.5">
                <div className="text-[9.5px] uppercase text-ink-muted">Trofeos</div>
                <div className="text-sm font-bold text-warn mt-0.5">{career.trophies.length}</div>
                <div className="text-[10px] text-ink-muted">
                  CH:{career.career.championsTitles} M:{career.career.mastersTitles} R:
                  {career.career.regionalTitles}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rounded-lg border border-line bg-surface/70 p-3">
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-warn">
                  <Trophy className="h-3.5 w-3.5" />
                  <span>Últimos Títulos</span>
                </div>
                {recentTrophies.length > 0 ? (
                  <ul className="mt-1.5 mb-0 pl-0 list-none space-y-1 font-mono text-[11px] text-ink">
                    {recentTrophies.map((t, i) => (
                      <li key={i} className="truncate">
                        · {t}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 mb-0 font-mono text-[11px] text-ink-muted">
                    Sin títulos levantados todavía.
                  </p>
                )}
              </div>

              <div className="rounded-lg border border-line bg-surface/70 p-3">
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-cyan-tac">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{bestLegend?.badge || "Leyenda Inmortalizada"}</span>
                </div>
                {bestLegend ? (
                  <div className="mt-1.5">
                    <div className="font-display-vct text-lg font-bold text-ink leading-tight">
                      {bestLegend.name}
                    </div>
                    <div className="font-mono text-[10.5px] text-ink-secondary truncate">
                      {bestLegend.subtitle}
                    </div>
                  </div>
                ) : (
                  <p className="mt-1.5 mb-0 font-mono text-[11px] text-ink-muted">
                    Inmortaliza figuras en el Salón de la Fama para destacarlas aquí.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleCopyText}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-elevated px-4 py-2 font-mono text-xs font-semibold text-ink hover:border-cyan-tac/60 transition-colors cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-win" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? "Resumen Copiado" : "Copiar Resumen (Texto)"}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 rounded-lg bg-vct px-4 py-2 font-mono text-xs font-bold text-white hover:bg-vct-hover transition-colors cursor-pointer"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span>Descargar Tarjeta PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   4. MODAL CIERRE DE TEMPORADA & PRETEMPORADA / ROSTER MANIA
═══════════════════════════════════════════════════════════════ */
export function SeasonRecapModal({
  recap,
  career,
  onClose,
  onGoToDraft,
  onStartNextSeason
}: {
  recap: SeasonRecapData;
  career: ManagerCareerState;
  onClose: () => void;
  onGoToDraft: () => void;
  onStartNextSeason: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const aw = recap.awards;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Cierre de Temporada ${recap.season}`}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[780px] max-h-[90vh] overflow-y-auto rounded-2xl border border-warn/50 bg-surface text-ink shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1.5 w-full bg-gradient-to-r from-warn via-vct to-cyan-tac" />

        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-line">
          <div className="flex items-center gap-3">
            <Crown className="h-6 w-6 text-warn shrink-0" />
            <div>
              <div className="font-mono text-[10.5px] font-bold uppercase tracking-[0.16em] text-warn">
                CIERRE DE TEMPORADA {recap.season} · PRETEMPORADA &amp; ROSTER MANIA
              </div>
              <h3 className="m-0 font-display-vct text-2xl font-bold uppercase tracking-wide text-ink leading-tight">
                Gala VCT {recap.season} &amp; Rumbo a {recap.season + 1}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar resumen de temporada"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-canvas/70 text-ink-muted hover:text-ink transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* 1. Campeones Internacionales */}
          {(() => {
            const sv = getSeasonVenues(recap.season);
            return (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    label: `MASTERS ${sv.masters1.city.toUpperCase()}`,
                    arena: sv.masters1.arena,
                    winner: recap.masters1Champ,
                    tone: "text-cyan-tac"
                  },
                  {
                    label: `MASTERS ${sv.masters2.city.toUpperCase()}`,
                    arena: sv.masters2.arena,
                    winner: recap.masters2Champ,
                    tone: "text-cyan-tac"
                  },
                  {
                    label: `CHAMPIONS ${sv.champions.city.toUpperCase()} ${recap.season}`,
                    arena: sv.champions.arena,
                    winner: recap.championsChamp,
                    tone: "text-warn"
                  }
                ].map((ev) => (
                  <div
                    key={ev.label}
                    className="rounded-xl border border-line bg-canvas/75 p-3.5 flex items-center gap-3"
                  >
                    {career.clubs[ev.winner] ? (
                      <TeamLogo teamName={ev.winner} className="h-10 w-10 shrink-0" />
                    ) : (
                      <Trophy className={`h-7 w-7 shrink-0 ${ev.tone}`} />
                    )}
                    <div className="min-w-0">
                      <div className={`font-mono text-[10px] font-bold uppercase ${ev.tone}`}>
                        {ev.label}
                      </div>
                      <div className="font-mono text-[9.5px] text-ink-muted truncate">
                        {ev.arena}
                      </div>
                      <div className="font-display-vct text-xl font-bold text-ink truncate leading-tight mt-0.5">
                        {ev.winner}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}

          {/* 2. Gala de Premios */}
          <div className="rounded-xl border border-line bg-canvas/60 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-warn" />
              <b className="font-mono text-xs uppercase tracking-wider text-ink">
                Premios Individuales de la Gala {recap.season}
              </b>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 font-mono">
              <div className="rounded-lg border border-warn/40 bg-warn/5 p-2.5">
                <div className="text-[9.5px] uppercase text-warn">MVP Temporada</div>
                <div className="font-display-vct text-lg font-bold text-ink leading-tight mt-0.5">
                  {aw.mvp.name}
                </div>
                <div className="text-[10.5px] text-ink-muted">
                  {aw.mvp.club} · R2.0 {aw.mvp.rating}
                </div>
              </div>
              <div className="rounded-lg border border-line bg-surface/80 p-2.5">
                <div className="text-[9.5px] uppercase text-cyan-tac">Novato del Año</div>
                <div className="font-display-vct text-lg font-bold text-ink leading-tight mt-0.5">
                  {aw.rookieOfYear.name}
                </div>
                <div className="text-[10.5px] text-ink-muted">
                  {aw.rookieOfYear.club} · {aw.rookieOfYear.age}a
                </div>
              </div>
              <div className="rounded-lg border border-line bg-surface/80 p-2.5">
                <div className="text-[9.5px] uppercase text-win">Head Coach del Año</div>
                <div className="font-display-vct text-lg font-bold text-ink leading-tight mt-0.5">
                  {aw.coachOfYear.name}
                </div>
                <div className="text-[10.5px] text-ink-muted">
                  {aw.coachOfYear.club} · OVR {aw.coachOfYear.ovr}
                </div>
              </div>
              <div className="rounded-lg border border-line bg-surface/80 p-2.5">
                <div className="text-[9.5px] uppercase text-vct">Rey del Clutch</div>
                <div className="font-display-vct text-lg font-bold text-ink leading-tight mt-0.5">
                  {aw.clutchKing.name}
                </div>
                <div className="text-[10.5px] text-ink-muted">
                  {aw.clutchKing.club} · CLU {aw.clutchKing.clutch}
                </div>
              </div>
            </div>
          </div>

          {/* 3. Retiros de Veteranos & Roster Mania */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="rounded-xl border border-line bg-canvas/60 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase text-ink">
                  <UserMinus className="h-4 w-4 text-vct" />
                  Retiros de Veteranos ({recap.retiredPlayers.length})
                </span>
              </div>
              {recap.retiredPlayers.length > 0 ? (
                <div className="space-y-1.5 max-h-[150px] overflow-y-auto pr-1">
                  {recap.retiredPlayers.map((rp) => (
                    <div
                      key={`${rp.name}-${rp.club}`}
                      className="flex items-center justify-between gap-2 rounded-md border border-line/70 bg-surface/75 px-2.5 py-1.5 font-mono text-[11px]"
                    >
                      <span className="truncate">
                        <b className="text-ink">{rp.name}</b>{" "}
                        <span className="text-ink-muted">({rp.club})</span>
                      </span>
                      <span className="text-ink-secondary shrink-0 tabular-nums">
                        {rp.age}a · OVR {rp.finalOvr}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="m-0 font-mono text-[11px] text-ink-muted">
                  Ningún veterano anunció su retiro al final de la temporada {recap.season}.
                </p>
              )}
            </div>

            <div className="rounded-xl border border-line bg-canvas/60 p-4 space-y-2.5">
              <b className="font-mono text-xs uppercase text-ink block">
                Roster Mania &amp; Contratos Expirados
              </b>
              <div className="font-mono text-[11.5px] text-ink-secondary space-y-1.5">
                <div>
                  Agentes libres nuevos en la liga:{" "}
                  <b className="text-cyan-tac">{recap.totalExpiredLeague}</b> jugador(es)
                </div>
                {recap.expiredUserPlayers.length > 0 ? (
                  <div className="text-loss">
                    Salieron de {recap.userTeam} por fin de contrato:{" "}
                    <b>{recap.expiredUserPlayers.join(", ")}</b>
                  </div>
                ) : (
                  <div className="text-win">
                    Todos los contratos clave de {recap.userTeam} siguen vigentes.
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-line/70 space-y-1.5">
                <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-bold uppercase text-ink-muted">
                  <MapIcon className="h-3.5 w-3.5 text-cyan-tac" />
                  <span>Rotación Map Pool {recap.season + 1}</span>
                </div>
                <div className="flex flex-wrap gap-2 font-mono text-[11px]">
                  {recap.nextMapsOut.map((m) => (
                    <span key={`out-${m}`} className="text-loss">
                      − {m}
                    </span>
                  ))}
                  {recap.nextMapsIn.map((m) => (
                    <span key={`in-${m}`} className="text-win font-bold">
                      + {m}
                    </span>
                  ))}
                </div>
                <div className="font-mono text-[10px] text-ink-muted">
                  Pool {recap.season + 1}: {recap.nextActivePool.join(" · ")}
                </div>
              </div>

              {recap.nextMetaPatch && (
                <div className="pt-2 border-t border-line/70 space-y-1">
                  <div className="font-mono text-[10.5px] font-bold uppercase text-warn">
                    Cambio de Meta · {recap.nextMetaPatch.versionLabel}
                  </div>
                  <div className="font-mono text-[11px] font-semibold text-ink">
                    {recap.nextMetaPatch.title}
                  </div>
                  <div className="font-mono text-[10px] text-win">
                    ▲ {recap.nextMetaPatch.buffLabel}
                  </div>
                  <div className="font-mono text-[10px] text-loss">
                    ▼ {recap.nextMetaPatch.nerfLabel}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 4. Acciones de Pretemporada */}
          <div className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-line-strong bg-elevated px-4 py-2 font-mono text-xs font-semibold text-ink-secondary hover:text-ink transition-colors cursor-pointer"
            >
              Explorar Pretemporada
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onGoToDraft}
                className="rounded-lg border border-warn/60 bg-warn/10 px-4 py-2 font-mono text-xs font-bold text-warn hover:bg-warn/20 transition-colors cursor-pointer"
              >
                Ir al Rookie Draft
              </button>
              <button
                type="button"
                onClick={onStartNextSeason}
                className="inline-flex items-center gap-1.5 rounded-lg bg-vct px-5 py-2 font-mono text-xs font-bold text-white hover:bg-vct-hover transition-colors cursor-pointer"
              >
                <span>Iniciar Temporada {recap.season + 1}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

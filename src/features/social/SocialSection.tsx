import { Download, Flame, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import { useSocialStore } from "../../stores/useSocialStore.ts";
import { useUiStore } from "../../stores/useUiStore.ts";
import { copyShareLink, exportSnapshotPNG } from "./shareUtils.ts";

export function SocialSection() {
  const history = useSocialStore((s) => s.history);
  const formData = useSocialStore((s) => s.formData);
  const formEnabled = useSocialStore((s) => s.formEnabled);
  const toggleFormEnabled = useSocialStore((s) => s.toggleFormEnabled);
  const resetForm = useSocialStore((s) => s.resetForm);
  const clearHistory = useSocialStore((s) => s.clearHistory);
  const notify = useUiStore((s) => s.notify);
  const openConfirm = useUiStore((s) => s.openConfirm);

  const [subTab, setSubTab] = useState<"history" | "form">("history");

  const playerEntries = Object.entries(formData.players).sort((a, b) => b[1].bonus - a[1].bonus);
  const teamEntries = Object.entries(formData.teams).sort(
    (a, b) => b[1].w - b[1].l - (a[1].w - a[1].l)
  );

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3.5">
        <div className="inline-flex rounded-lg border border-line bg-canvas p-0.5">
          <button
            type="button"
            onClick={() => setSubTab("history")}
            className={`rounded-md px-3.5 py-1.5 font-mono text-xs font-semibold transition-colors cursor-pointer ${
              subTab === "history" ? "bg-elevated text-ink" : "text-ink-muted hover:text-ink"
            }`}
          >
            Historial ({history.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("form")}
            className={`rounded-md px-3.5 py-1.5 font-mono text-xs font-semibold transition-colors cursor-pointer ${
              subTab === "form" ? "bg-elevated text-ink" : "text-ink-muted hover:text-ink"
            }`}
          >
            Forma y Rachas ({playerEntries.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleFormEnabled}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-mono text-[11px] font-medium transition-colors cursor-pointer ${
              formEnabled
                ? "border-win/40 bg-win/10 text-win"
                : "border-line bg-elevated text-ink-muted"
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            <span>Forma Persistente: {formEnabled ? "ON" : "OFF"}</span>
          </button>

          {subTab === "form" && (
            <button
              type="button"
              onClick={() =>
                openConfirm({
                  title: "Reiniciar forma persistente",
                  message: "Se restablecerán todas las rachas de equipos y bonificadores de jugadores a 0.",
                  confirmLabel: "Reiniciar",
                  onConfirm: () => {
                    resetForm();
                    notify("Forma persistente reiniciada.", "info");
                  }
                })
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-elevated px-3 py-1.5 font-mono text-[11px] text-ink-secondary hover:text-ink transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Forma</span>
            </button>
          )}

          {subTab === "history" && history.length > 0 && (
            <button
              type="button"
              onClick={() =>
                openConfirm({
                  title: "Vaciar historial de series",
                  message: "Se eliminarán todos los resultados guardados localmente.",
                  confirmLabel: "Vaciar",
                  onConfirm: () => {
                    clearHistory();
                    notify("Historial eliminado.", "info");
                  }
                })
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-elevated px-3 py-1.5 font-mono text-[11px] text-ink-secondary hover:text-loss transition-colors cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Limpiar</span>
            </button>
          )}
        </div>
      </div>

      {subTab === "history" ? (
        history.length === 0 ? (
          <div className="rounded-xl border border-line bg-surface p-10 text-center">
            <p className="text-sm font-medium text-ink">Aún no hay series registradas</p>
            <p className="mt-1 text-xs text-ink-muted">
              Simula una serie en el Dashboard principal para registrar marcadores, MVPs y exportar tarjetas PNG.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {history.map((snap) => (
              <div
                key={snap.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-surface px-4 py-3.5"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <TeamLogo teamName={snap.a} className="h-7 w-7" />
                    <span className="font-semibold text-sm text-ink">{snap.a}</span>
                  </div>

                  <span className="font-mono text-base font-bold text-ink px-2">
                    <span style={{ color: snap.ca }}>{snap.sa}</span>
                    <span className="text-ink-muted mx-1">:</span>
                    <span style={{ color: snap.cb }}>{snap.sb}</span>
                  </span>

                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-ink">{snap.b}</span>
                    <TeamLogo teamName={snap.b} className="h-7 w-7" />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-ink-secondary">
                  <span>BO{snap.f}</span>
                  <span>{snap.maps.map((m) => `${m[0]} ${m[1]}-${m[2]}`).join(" · ")}</span>
                  <span>
                    MVP <strong className="text-warn">{snap.mvp[0]}</strong> ({snap.mvp[2]})
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const msg = await copyShareLink(snap);
                      notify(msg, "success");
                    }}
                    className="rounded-md border border-line bg-elevated px-2.5 py-1 font-mono text-[11px] text-ink-secondary hover:text-ink transition-colors cursor-pointer"
                  >
                    Enlace
                  </button>
                  <button
                    type="button"
                    onClick={() => exportSnapshotPNG(snap)}
                    className="inline-flex items-center gap-1 rounded-md border border-line bg-elevated px-2.5 py-1 font-mono text-[11px] text-ink-secondary hover:text-ink transition-colors cursor-pointer"
                  >
                    <Download className="h-3 w-3" />
                    <span>PNG</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {/* Team Streaks */}
          <div className="vct-table-wrap">
            <div className="px-4 py-3 border-b border-line font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Rachas por Equipo
            </div>
            {teamEntries.length === 0 ? (
              <div className="p-6 text-center text-xs text-ink-muted">Sin equipos registrados.</div>
            ) : (
              <table className="vct-table">
                <thead>
                  <tr>
                    <th style={{ textAlign: "left" }}>Equipo</th>
                    <th>W</th>
                    <th>L</th>
                    <th style={{ textAlign: "right" }}>Últimos 5</th>
                  </tr>
                </thead>
                <tbody>
                  {teamEntries.map(([name, rec]) => (
                    <tr key={name}>
                      <td style={{ textAlign: "left" }}>
                        <div className="flex items-center gap-2">
                          <TeamLogo teamName={name} className="h-5 w-5" />
                          <span className="font-semibold">{name}</span>
                        </div>
                      </td>
                      <td className="mono kd-pos font-semibold">{rec.w}</td>
                      <td className="mono kd-neg">{rec.l}</td>
                      <td style={{ textAlign: "right" }}>
                        <div className="inline-flex gap-1">
                          {rec.streak.map((res, idx) => (
                            <span
                              key={idx}
                              className={`inline-flex h-5 w-5 items-center justify-center rounded font-mono text-[10px] font-bold ${
                                res === "W"
                                  ? "bg-win/15 text-win"
                                  : "bg-loss/15 text-loss"
                              }`}
                            >
                              {res}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Player Form Modifiers */}
          <div className="vct-table-wrap">
            <div className="px-4 py-3 border-b border-line font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Modificador de Forma de Jugadores
            </div>
            {playerEntries.length === 0 ? (
              <div className="p-6 text-center text-xs text-ink-muted">Sin jugadores registrados.</div>
            ) : (
              <table className="vct-table">
                <thead>
                  <tr>
                    <th style={{ textAlign: "left" }}>Jugador</th>
                    <th style={{ textAlign: "left" }}>Equipo</th>
                    <th>Series</th>
                    <th>R2.0 Prom</th>
                    <th>Bono</th>
                  </tr>
                </thead>
                <tbody>
                  {playerEntries.slice(0, 30).map(([pName, rec]) => {
                    const pct = (rec.bonus * 100).toFixed(1);
                    return (
                      <tr key={pName}>
                        <td style={{ textAlign: "left" }} className="font-semibold">
                          {pName}
                        </td>
                        <td style={{ textAlign: "left" }} className="text-ink-secondary">
                          {rec.team}
                        </td>
                        <td className="mono text-ink-secondary">{rec.matches}</td>
                        <td className="mono">{rec.avgRating.toFixed(2)}</td>
                        <td
                          className={`mono font-semibold ${
                            rec.bonus > 0.002 ? "kd-pos" : rec.bonus < -0.002 ? "kd-neg" : "text-ink-muted"
                          }`}
                        >
                          {rec.bonus > 0 ? `+${pct}%` : `${pct}%`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

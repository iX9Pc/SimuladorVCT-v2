import { Download, RotateCcw, Upload } from "lucide-react";
import { useRef } from "react";
import { useDbStore } from "../../stores/useDbStore.ts";
import { useMatchStore } from "../../stores/useMatchStore.ts";
import { useUiStore } from "../../stores/useUiStore.ts";

export function DataPackBar() {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const activePackMeta = useDbStore((s) => s.activePackMeta);
  const packDraftMeta = useDbStore((s) => s.packDraftMeta);
  const setPackDraftField = useDbStore((s) => s.setPackDraftField);
  const importDataPack = useDbStore((s) => s.importDataPack);
  const exportDataPack = useDbStore((s) => s.exportDataPack);
  const restoreOfficialData = useDbStore((s) => s.restoreOfficialData);
  const ensureValidSelection = useMatchStore((s) => s.ensureValidSelection);
  const notify = useUiStore((s) => s.notify);
  const openConfirm = useUiStore((s) => s.openConfirm);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        const res = importDataPack(parsed);
        if (res.ok) {
          ensureValidSelection();
          notify(`DataPack cargado: ${res.meta.name} (${res.meta.teamsCount} equipos).`, "success");
        } else {
          notify(res.err, "error");
        }
      } catch {
        notify("El archivo JSON no pudo leerse.", "error");
      } finally {
        if (fileRef.current) fileRef.current.value = "";
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="rounded-xl border border-line bg-surface p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
            DataPacks Comunitarios (.json)
          </div>
          <div className="mt-0.5 text-xs text-ink-secondary">
            Activo:{" "}
            <strong className="text-ink">
              {activePackMeta
                ? `${activePackMeta.name} (${activePackMeta.season} · ${activePackMeta.author})`
                : "Base Oficial VCT 2027"}
            </strong>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleFileChange}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-elevated px-3 py-1.5 font-mono text-[11px] font-medium text-ink hover:bg-canvas transition-colors cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Importar JSON</span>
          </button>

          <button
            type="button"
            onClick={() => {
              exportDataPack();
              notify("DataPack JSON exportado.", "success");
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-vct px-3 py-1.5 font-mono text-[11px] font-semibold text-white hover:bg-vct-hover transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exportar Pack</span>
          </button>

          {activePackMeta && (
            <button
              type="button"
              onClick={() =>
                openConfirm({
                  title: "Restaurar Base Oficial VCT 2027",
                  message: "Se descartará el DataPack activo y se restaurarán los equipos oficiales.",
                  confirmLabel: "Restaurar",
                  onConfirm: () => {
                    restoreOfficialData();
                    ensureValidSelection();
                    notify("Base Oficial VCT 2027 restaurada.", "info");
                  }
                })
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-elevated px-3 py-1.5 font-mono text-[11px] text-ink-secondary hover:text-ink transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Oficial</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-line">
        <input
          type="text"
          value={packDraftMeta.name}
          onChange={(e) => setPackDraftField("name", e.target.value)}
          placeholder="Nombre del pack"
          className="rounded-md border border-line bg-canvas px-3 py-1.5 text-xs text-ink placeholder:text-ink-muted"
        />
        <input
          type="text"
          value={packDraftMeta.season}
          onChange={(e) => setPackDraftField("season", e.target.value)}
          placeholder="Temporada (ej. 2027)"
          className="rounded-md border border-line bg-canvas px-3 py-1.5 font-mono text-xs text-ink placeholder:text-ink-muted"
        />
        <input
          type="text"
          value={packDraftMeta.author}
          onChange={(e) => setPackDraftField("author", e.target.value)}
          placeholder="Autor"
          className="rounded-md border border-line bg-canvas px-3 py-1.5 text-xs text-ink placeholder:text-ink-muted"
        />
      </div>
    </div>
  );
}

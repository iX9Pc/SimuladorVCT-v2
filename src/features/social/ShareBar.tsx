import { Check, Download, Link2 } from "lucide-react";
import { useState } from "react";
import type { SeriesResult } from "../../core/index.ts";
import { useDbStore } from "../../stores/useDbStore.ts";
import { useUiStore } from "../../stores/useUiStore.ts";
import { buildCompactSnapshot, copyShareLink, exportSnapshotPNG } from "./shareUtils.ts";

interface ShareBarProps {
  series: SeriesResult;
}

export function ShareBar({ series }: ShareBarProps) {
  const teamMeta = useDbStore((s) => s.teamMeta);
  const notify = useUiStore((s) => s.notify);
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);

  const handleCopy = async () => {
    const snap = buildCompactSnapshot(series, teamMeta);
    const msg = await copyShareLink(snap);
    setCopied(true);
    notify(msg, "success");
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handlePng = async () => {
    setExporting(true);
    try {
      const snap = buildCompactSnapshot(series, teamMeta);
      await exportSnapshotPNG(snap);
      notify("Tarjeta PNG descargada.", "success");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3">
      <span className="font-mono text-[11px] text-ink-secondary">
        Compartir resultado oficial de la serie
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-elevated px-3 py-1.5 font-mono text-[11px] font-medium text-ink hover:bg-canvas transition-colors cursor-pointer"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-win" /> : <Link2 className="h-3.5 w-3.5" />}
          <span>{copied ? "Copiado" : "Copiar Enlace"}</span>
        </button>

        <button
          type="button"
          disabled={exporting}
          onClick={handlePng}
          className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-elevated px-3 py-1.5 font-mono text-[11px] font-medium text-ink hover:bg-canvas transition-colors disabled:opacity-50 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{exporting ? "Generando..." : "Exportar PNG"}</span>
        </button>
      </div>
    </div>
  );
}

import { Download, X } from "lucide-react";
import { useSocialStore } from "../../stores/useSocialStore.ts";
import { exportSnapshotPNG } from "./shareUtils.ts";

export function SharedResultCard() {
  const snap = useSocialStore((s) => s.sharedSnap);
  const closeSharedSnap = useSocialStore((s) => s.closeSharedSnap);

  if (!snap) return null;

  return (
    <div className="rounded-xl border border-line-strong bg-surface p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div>
          <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-vct">
            Resultado Compartido · BO{snap.f} · {snap.d}
          </div>
          <div className="mt-1 font-display-vct text-2xl font-bold tracking-wide text-ink">
            <span style={{ color: snap.ca }}>{snap.a}</span>{" "}
            <span className="font-mono text-xl mx-2">
              {snap.sa} : {snap.sb}
            </span>{" "}
            <span style={{ color: snap.cb }}>{snap.b}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => exportSnapshotPNG(snap)}
            className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-elevated px-3 py-1.5 font-mono text-[11px] text-ink hover:bg-canvas transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>PNG</span>
          </button>
          <button
            type="button"
            onClick={closeSharedSnap}
            className="rounded-md border border-line bg-elevated p-1.5 text-ink-secondary hover:text-ink transition-colors cursor-pointer"
            aria-label="Cerrar resultado compartido"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-ink-secondary">
        <span>
          Mapas: {snap.maps.map((m) => `${m[0]} ${m[1]}-${m[2]}`).join(" · ")}
        </span>
        <span>
          MVP: <strong className="text-warn">{snap.mvp[0]}</strong> ({snap.mvp[1]}) · R2.0{" "}
          {snap.mvp[2]} · ACS {snap.mvp[3]}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[
          { name: snap.a, color: snap.ca, rows: snap.p0 },
          { name: snap.b, color: snap.cb, rows: snap.p1 }
        ].map((side) => (
          <div key={side.name} className="vct-table-wrap">
            <div
              className="px-3 py-2 font-display-vct text-sm font-bold tracking-wider uppercase border-b border-line"
              style={{ color: side.color }}
            >
              {side.name}
            </div>
            <table className="vct-table">
              <thead>
                <tr>
                  <th style={{ textAlign: "left" }}>Jugador</th>
                  <th style={{ textAlign: "left" }}>Agente</th>
                  <th>R2.0</th>
                  <th>ACS</th>
                  <th>K/D/A</th>
                  <th>KAST</th>
                </tr>
              </thead>
              <tbody>
                {side.rows.map((row) => (
                  <tr key={row[0]}>
                    <td style={{ textAlign: "left" }} className="font-semibold">
                      {row[0]}
                    </td>
                    <td style={{ textAlign: "left" }} className="text-ink-secondary">
                      {row[1]}
                    </td>
                    <td className="mono font-semibold">{row[2]}</td>
                    <td className="mono">{row[3]}</td>
                    <td className="mono text-ink-secondary">
                      {row[4]}/{row[5]}/{row[6]}
                    </td>
                    <td className="mono text-ink-secondary">{row[7]}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </div>
  );
}

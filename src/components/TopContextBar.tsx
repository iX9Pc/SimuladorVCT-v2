import { Menu, MessageSquare, Play } from "lucide-react";
import { BgmControls } from "./BgmControls.tsx";
import { useDbStore } from "../stores/useDbStore.ts";
import { useMatchStore } from "../stores/useMatchStore.ts";
import { useUiStore } from "../stores/useUiStore.ts";
import type { AppSectionId } from "../stores/useUiStore.ts";

const SECTION_META: Record<AppSectionId, { num: string; title: string }> = {
  sim: { num: "01", title: "Simulador Táctico" },
  torneo: { num: "02", title: "Torneos VCT" },
  social: { num: "03", title: "Historial y Forma" },
  database: { num: "04", title: "Base de Datos y Packs" },
  manager: { num: "05", title: "Modo Manager 2027" },
  leyenda: { num: "06", title: "Modo Leyenda 2027" }
};

export function TopContextBar() {
  const activeSection = useUiStore((s) => s.activeSection);
  const setActiveSection = useUiStore((s) => s.setActiveSection);
  const setMobileNavOpen = useUiStore((s) => s.setMobileNavOpen);
  const openFeedbackDrawer = useUiStore((s) => s.openFeedbackDrawer);
  const activeMapPool = useDbStore((s) => s.activeMapPool);
  const simulateFull = useMatchStore((s) => s.simulateFull);
  const isAutoPlaying = useMatchStore((s) => s.isAutoPlaying);

  const current = SECTION_META[activeSection];

  const handlePrimaryAction = () => {
    if (activeSection !== "sim") {
      setActiveSection("sim");
    }
    simulateFull(true);
  };

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-line bg-canvas/90 px-4 sm:px-6 backdrop-blur-md">
      {/* Zone 1: Mobile trigger + Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          className="lg:hidden rounded-md border border-line bg-surface p-1.5 text-ink-secondary hover:text-ink transition-colors cursor-pointer"
          aria-label="Abrir navegación"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-xs font-semibold text-ink-muted">{current.num}</span>
          <span className="text-ink-muted">/</span>
          <h1 className="truncate text-sm font-semibold text-ink tracking-tight">
            {current.title}
          </h1>
          {isAutoPlaying && activeSection === "sim" && (
            <span className="ml-1 inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-vct">
              <span className="h-1.5 w-1.5 rounded-full bg-vct animate-pulse" />
              En Vivo
            </span>
          )}
        </div>
      </div>

      {/* Zone 2: Clean unboxed Map Pool metadata */}
      <div className="hidden xl:flex items-center gap-2 text-[11px] text-ink-muted font-mono truncate">
        <span className="text-ink-secondary">Pool Activo</span>
        <span>·</span>
        <span className="truncate">{activeMapPool.join(" · ")}</span>
      </div>

      {/* Zone 3: BGM Controls + Feedback Trigger + Primary Action */}
      <div className="flex items-center gap-2 shrink-0">
        <BgmControls compact />

        <button
          type="button"
          onClick={() => openFeedbackDrawer("sim")}
          className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-elevated px-3 py-1.5 font-mono text-[11px] font-semibold text-ink hover:border-vct/50 transition-colors cursor-pointer"
        >
          <MessageSquare className="h-3.5 w-3.5 text-vct" />
          <span className="hidden sm:inline">Sugerencias</span>
        </button>

        <button
          type="button"
          onClick={handlePrimaryAction}
          className="inline-flex items-center gap-1.5 rounded-md bg-vct px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-vct-hover transition-colors cursor-pointer"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>Simular Serie</span>
        </button>
      </div>
    </header>
  );
}

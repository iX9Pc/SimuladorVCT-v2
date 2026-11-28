import {
  ArrowUpRight,
  Award,
  Briefcase,
  Crosshair,
  Database,
  History,
  Moon,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
  X
} from "lucide-react";
import { useDbStore } from "../stores/useDbStore.ts";
import { useUiStore } from "../stores/useUiStore.ts";
import type { AppSectionId } from "../stores/useUiStore.ts";

interface NavItem {
  id: AppSectionId;
  index: string;
  label: string;
  sublabel: string;
  icon: typeof Crosshair;
  separateRoute?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: "sim", index: "01", label: "Simulador", sublabel: "Broadcast y Radar 2D", icon: Crosshair },
  { id: "torneo", index: "02", label: "Torneos", sublabel: "Grupos y Playoffs", icon: Trophy },
  { id: "social", index: "03", label: "Historial y Forma", sublabel: "Rachas y Rating", icon: History },
  { id: "database", index: "04", label: "Base de Datos", sublabel: "Rosters y DataPacks", icon: Database },
  {
    id: "manager",
    index: "05",
    label: "Modo Manager",
    sublabel: "Ruta dedicada /manager",
    icon: Briefcase,
    separateRoute: true
  },
  {
    id: "leyenda",
    index: "06",
    label: "Modo Leyenda",
    sublabel: "Carrera jugador /leyenda",
    icon: Award,
    separateRoute: true
  }
];

export function Sidebar() {
  const activeSection = useUiStore((s) => s.activeSection);
  const setActiveSection = useUiStore((s) => s.setActiveSection);
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const sfxEnabled = useUiStore((s) => s.sfxEnabled);
  const toggleSfx = useUiStore((s) => s.toggleSfx);
  const mobileNavOpen = useUiStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useUiStore((s) => s.setMobileNavOpen);
  const activePackMeta = useDbStore((s) => s.activePackMeta);
  const teamsCount = useDbStore((s) => Object.keys(s.teams).length);

  const sidebarBody = (
    <div className="flex h-full flex-col bg-sidebar text-ink border-r border-line select-none">
      {/* Brand header */}
      <div className="flex h-14 items-center justify-between px-5 border-b border-line">
        <button
          type="button"
          onClick={() => setActiveSection("sim")}
          className="flex items-center gap-2.5 text-left group cursor-pointer"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-vct text-white font-display-vct text-sm font-bold tracking-wider">
            V
          </span>
          <div className="leading-none">
            <div className="font-display-vct text-lg font-bold tracking-[0.06em] text-ink">
              VCT SIM <span className="text-vct">2027</span>
            </div>
            <div className="mt-0.5 text-[10px] font-medium tracking-[0.08em] uppercase text-ink-muted">
              Motor Táctico
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden rounded-md p-1 text-ink-muted hover:text-ink transition-colors cursor-pointer"
          aria-label="Cerrar menú"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation items */}
      <nav className="flex-1 overflow-y-auto px-3 py-5" aria-label="Navegación principal">
        <div className="px-2.5 pb-2.5 text-[10px] font-mono font-semibold tracking-[0.12em] uppercase text-ink-muted">
          Plataforma
        </div>
        <ul className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={`group flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-left transition-colors cursor-pointer ${
                    isActive
                      ? "bg-elevated text-ink"
                      : item.separateRoute
                        ? `${item.id === "manager" ? "mt-3" : "mt-1.5"} border border-line bg-surface/70 text-ink hover:border-vct/50 hover:bg-elevated`
                        : "text-ink-secondary hover:bg-surface hover:text-ink"
                  }`}
                >
                  <span
                    className={`font-mono text-[11px] font-semibold w-5 shrink-0 ${
                      isActive || item.separateRoute
                        ? "text-vct"
                        : "text-ink-muted group-hover:text-ink-secondary"
                    }`}
                  >
                    {item.index}
                  </span>
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive || item.separateRoute
                        ? "text-ink"
                        : "text-ink-muted group-hover:text-ink-secondary"
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-medium leading-tight">
                      {item.label}
                    </div>
                    <div className="truncate text-[11px] text-ink-muted leading-tight mt-0.5">
                      {item.sublabel}
                    </div>
                  </div>
                  {item.separateRoute && (
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-ink-muted group-hover:text-vct transition-colors" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Compact Utility Footer */}
      <div className="border-t border-line px-4 py-3.5 space-y-3">
        <div className="text-[11px] text-ink-muted leading-snug">
          <div className="truncate font-medium text-ink-secondary">
            {activePackMeta ? activePackMeta.name : "Base Oficial VCT 2027"}
          </div>
          <div className="font-mono text-[10px] text-ink-muted mt-0.5">
            {teamsCount} equipos · 30 agentes
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={toggleTheme}
            className="flex items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:border-line-strong hover:text-ink transition-colors"
            title={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
          >
            {theme === "dark" ? (
              <>
                <Sun className="h-3.5 w-3.5" />
                <span>Claro</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5" />
                <span>Oscuro</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={toggleSfx}
            className="flex items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:border-line-strong hover:text-ink transition-colors"
            title="Activar o silenciar efectos de sonido"
          >
            {sfxEnabled ? (
              <>
                <Volume2 className="h-3.5 w-3.5 text-ink" />
                <span>SFX On</span>
              </>
            ) : (
              <>
                <VolumeX className="h-3.5 w-3.5 text-ink-muted" />
                <span>Mute</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 z-30 w-[248px]">
        {sidebarBody}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-[264px] max-w-[82vw] h-full shadow-2xl">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
}

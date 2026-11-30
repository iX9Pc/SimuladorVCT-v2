import { create } from "zustand";
import { STORAGE_KEYS } from "../core/index.ts";
import { VCTSound } from "../lib/sound.ts";

export type AppSectionId = "sim" | "torneo" | "social" | "database" | "manager" | "leyenda";
export type ThemeMode = "dark" | "light";

export interface UiToast {
  id: string;
  message: string;
  tone: "info" | "success" | "warn" | "error";
}

export interface UiConfirmDialog {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
}

function readInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.THEME);
    return saved === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

function applyThemeToDom(theme: ThemeMode): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme", theme);
  document.documentElement.classList.toggle("dark", theme === "dark");
}

function readInitialSfx(): boolean {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.SFX);
    return saved !== "0";
  } catch {
    return true;
  }
}

function readInitialSection(): AppSectionId {
  if (typeof window === "undefined") return "sim";
  const path = window.location.pathname.replace(/\/+$/, "");
  if (path === "/manager" || path.endsWith("/manager")) return "manager";
  if (path === "/leyenda" || path.endsWith("/leyenda")) return "leyenda";
  return "sim";
}

function syncUrlForSection(section: AppSectionId): void {
  if (typeof window === "undefined") return;
  try {
    const currentPath = window.location.pathname.replace(/\/+$/, "") || "/";
    const isManagerPath = currentPath === "/manager" || currentPath.endsWith("/manager");
    const isLegendPath = currentPath === "/leyenda" || currentPath.endsWith("/leyenda");
    if (section === "manager" && !isManagerPath) {
      window.history.pushState({ section: "manager" }, "", "/manager");
    } else if (section === "leyenda" && !isLegendPath) {
      window.history.pushState({ section: "leyenda" }, "", "/leyenda");
    } else if (section !== "manager" && section !== "leyenda" && (isManagerPath || isLegendPath)) {
      window.history.pushState({ section }, "", `/${window.location.hash || ""}`);
    }
  } catch {
    // noop in restricted iframe environments
  }
}

const initialTheme = readInitialTheme();
applyThemeToDom(initialTheme);
const initialSfx = readInitialSfx();
VCTSound.setEnabled(initialSfx);
const initialSection = readInitialSection();

interface UiState {
  theme: ThemeMode;
  sfxEnabled: boolean;
  activeSection: AppSectionId;
  mobileNavOpen: boolean;
  feedbackDrawerOpen: boolean;
  feedbackDefaultSection: "sim" | "manager" | "legend";
  toasts: UiToast[];
  confirmDialog: UiConfirmDialog | null;

  toggleTheme: () => void;
  toggleSfx: () => void;
  setActiveSection: (section: AppSectionId) => void;
  syncFromLocation: () => void;
  setMobileNavOpen: (open: boolean) => void;
  openFeedbackDrawer: (section?: "sim" | "manager" | "legend") => void;
  closeFeedbackDrawer: () => void;
  notify: (message: string, tone?: UiToast["tone"]) => void;
  dismissToast: (id: string) => void;
  openConfirm: (dialog: UiConfirmDialog) => void;
  closeConfirm: () => void;
}

export const useUiStore = create<UiState>((set, get) => ({
  theme: initialTheme,
  sfxEnabled: initialSfx,
  activeSection: initialSection,
  mobileNavOpen: false,
  feedbackDrawerOpen: false,
  feedbackDefaultSection: "sim",
  toasts: [],
  confirmDialog: null,

  toggleTheme: () => {
    const next: ThemeMode = get().theme === "dark" ? "light" : "dark";
    applyThemeToDom(next);
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, next);
    } catch {
      // noop
    }
    set({ theme: next });
  },

  toggleSfx: () => {
    const next = !get().sfxEnabled;
    VCTSound.setEnabled(next);
    try {
      localStorage.setItem(STORAGE_KEYS.SFX, next ? "1" : "0");
    } catch {
      // noop
    }
    set({ sfxEnabled: next });
  },

  setActiveSection: (section) => {
    syncUrlForSection(section);
    set({ activeSection: section, mobileNavOpen: false });
  },

  syncFromLocation: () => {
    const next = readInitialSection();
    if (next === "manager" || next === "leyenda") {
      set({ activeSection: next, mobileNavOpen: false });
    } else if (get().activeSection === "manager" || get().activeSection === "leyenda") {
      set({ activeSection: "sim", mobileNavOpen: false });
    }
  },

  setMobileNavOpen: (open) => set({ mobileNavOpen: open }),
  openFeedbackDrawer: (section) =>
    set((s) => ({
      feedbackDrawerOpen: true,
      feedbackDefaultSection:
        section ??
        (s.activeSection === "manager"
          ? "manager"
          : s.activeSection === "leyenda"
            ? "legend"
            : "sim")
    })),
  closeFeedbackDrawer: () => set({ feedbackDrawerOpen: false }),

  notify: (message, tone = "info") => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, message, tone }] }));
    if (typeof window !== "undefined") {
      window.setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, 4200);
    }
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  openConfirm: (dialog) => set({ confirmDialog: dialog }),
  closeConfirm: () => set({ confirmDialog: null })
}));

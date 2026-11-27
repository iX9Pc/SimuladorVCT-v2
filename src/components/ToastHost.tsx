import { X } from "lucide-react";
import { useUiStore } from "../stores/useUiStore.ts";

export function ToastHost() {
  const toasts = useUiStore((s) => s.toasts);
  const dismissToast = useUiStore((s) => s.dismissToast);
  const confirmDialog = useUiStore((s) => s.confirmDialog);
  const closeConfirm = useUiStore((s) => s.closeConfirm);

  return (
    <>
      {toasts.length > 0 && (
        <div
          className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
          role="status"
          aria-live="polite"
        >
          {toasts.map((t) => {
            const borderTone =
              t.tone === "error"
                ? "border-loss/50 text-ink"
                : t.tone === "success"
                  ? "border-win/50 text-ink"
                  : t.tone === "warn"
                    ? "border-warn/50 text-ink"
                    : "border-line-strong text-ink";
            const indicator =
              t.tone === "error"
                ? "bg-loss"
                : t.tone === "success"
                  ? "bg-win"
                  : t.tone === "warn"
                    ? "bg-warn"
                    : "bg-cyan-tac";
            return (
              <div
                key={t.id}
                className={`pointer-events-auto flex items-start gap-3 rounded-lg border bg-surface px-3.5 py-2.5 text-xs shadow-lg ${borderTone}`}
              >
                <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${indicator}`} />
                <span className="flex-1 leading-relaxed text-ink">{t.message}</span>
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  className="text-ink-muted hover:text-ink transition-colors"
                  aria-label="Cerrar notificación"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {confirmDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-line-strong bg-surface p-5 shadow-2xl">
            <h3 className="text-sm font-semibold text-ink">{confirmDialog.title}</h3>
            <p className="mt-2 text-xs leading-relaxed text-ink-secondary">{confirmDialog.message}</p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeConfirm}
                className="rounded-md border border-line-strong bg-elevated px-3.5 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink transition-colors"
              >
                {confirmDialog.cancelLabel || "Cancelar"}
              </button>
              <button
                type="button"
                onClick={() => {
                  const fn = confirmDialog.onConfirm;
                  closeConfirm();
                  fn();
                }}
                className="rounded-md bg-vct px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-vct-hover transition-colors"
              >
                {confirmDialog.confirmLabel || "Confirmar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

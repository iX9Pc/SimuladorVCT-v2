import { RefreshCw, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

const POLL_INTERVAL_MS = 60_000;
const CURRENT_VERSION =
  typeof __APP_VERSION__ === "string" && __APP_VERSION__.trim() ? __APP_VERSION__.trim() : "dev";

interface VersionManifest {
  version?: unknown;
}

export function VersionUpdateBanner() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [updating, setUpdating] = useState(false);
  const checkingRef = useRef(false);

  const checkForUpdate = useCallback(async () => {
    if (checkingRef.current) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;

    checkingRef.current = true;
    try {
      const response = await fetch("/version.json", {
        cache: "no-store",
        headers: {
          "Cache-Control": "no-cache"
        }
      });
      if (!response.ok) return;

      const contentType = response.headers.get("content-type") || "";
      if (!contentType.toLowerCase().includes("application/json")) return;

      const data = (await response.json()) as VersionManifest;
      const remoteVersion = typeof data?.version === "string" ? data.version.trim() : "";
      if (!remoteVersion) return;

      if (remoteVersion !== CURRENT_VERSION) {
        setUpdateAvailable(true);
        setDismissed(false);
      }
    } catch {
      // Fail silently on offline/network/parse errors to avoid false positives or noise
    } finally {
      checkingRef.current = false;
    }
  }, []);

  useEffect(() => {
    void checkForUpdate();

    const intervalId = window.setInterval(() => {
      void checkForUpdate();
    }, POLL_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void checkForUpdate();
      }
    };

    const onOnline = () => {
      void checkForUpdate();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("online", onOnline);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("online", onOnline);
    };
  }, [checkForUpdate]);

  const handleUpdate = async () => {
    if (updating) return;
    setUpdating(true);

    try {
      if ("serviceWorker" in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.allSettled(registrations.map((reg) => reg.unregister()));
      }
    } catch {
      // Ignore service worker cleanup errors
    }

    try {
      if ("caches" in window) {
        const cacheKeys = await window.caches.keys();
        await Promise.allSettled(cacheKeys.map((key) => window.caches.delete(key)));
      }
    } catch {
      // Ignore cache API cleanup errors
    }

    window.location.reload();
  };

  if (!updateAvailable || dismissed) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-[60] max-w-xs sm:max-w-sm rounded-xl border border-vct/45 bg-surface/95 p-3 shadow-2xl backdrop-blur-md"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-3">
        <span className="h-2 w-2 shrink-0 rounded-full bg-vct animate-pulse" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-ink leading-tight">
            Nueva versión disponible
          </p>
          <p className="mt-0.5 text-[11px] text-ink-muted leading-snug">
            Hay una actualización lista para cargar.
          </p>
        </div>

        <button
          type="button"
          onClick={handleUpdate}
          disabled={updating}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-vct px-2.5 py-1.5 font-mono text-[11px] font-semibold text-white hover:bg-vct-hover disabled:opacity-60 transition-colors cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${updating ? "animate-spin" : ""}`} />
          <span>{updating ? "Cargando..." : "Actualizar"}</span>
        </button>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="shrink-0 text-ink-muted hover:text-ink transition-colors cursor-pointer"
          aria-label="Cerrar aviso de actualización"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

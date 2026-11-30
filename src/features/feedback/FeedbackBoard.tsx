import { onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import type { User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where
} from "firebase/firestore";
import type { Timestamp } from "firebase/firestore";
import {
  AlertCircle,
  Bug,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Lightbulb,
  LogIn,
  LogOut,
  MessageSquare,
  Send,
  Trash2,
  X
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  ADMIN_EMAIL,
  FEEDBACK_LIMITS,
  OperationType,
  auth,
  browserPopupRedirectResolver,
  db,
  googleProvider,
  handleFirestoreError,
  inMemoryPersistence,
  setPersistence
} from "../../lib/firebase.ts";
import { useUiStore } from "../../stores/useUiStore.ts";

export type FeedbackSection = "sim" | "manager" | "legend";
export type FeedbackCategory = "sugerencia" | "comentario" | "bug";
export type FeedbackStatus = "open" | "reviewed" | "resolved";

const SECTION_META: Record<FeedbackSection, { label: string; shortLabel: string }> = {
  sim: { label: "Simulador", shortLabel: "Simulador" },
  manager: { label: "Modo Manager", shortLabel: "Manager" },
  legend: { label: "Modo Leyenda", shortLabel: "Leyenda" }
};

function parseFeedbackSection(raw: unknown): FeedbackSection {
  if (raw === "manager") return "manager";
  if (raw === "legend") return "legend";
  return "sim";
}

interface FeedbackDoc {
  id: string;
  authorUid: string;
  authorName: string;
  section: FeedbackSection;
  category: FeedbackCategory;
  message: string;
  visibility: "public";
  status: FeedbackStatus;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

const CATEGORY_META: Record<
  FeedbackCategory,
  { label: string; badgeCls: string; icon: typeof Lightbulb }
> = {
  sugerencia: {
    label: "Sugerencia",
    badgeCls: "border-cyan-tac/40 bg-cyan-tac/10 text-cyan-tac",
    icon: Lightbulb
  },
  comentario: {
    label: "Comentario",
    badgeCls: "border-line-strong bg-elevated text-ink-secondary",
    icon: MessageSquare
  },
  bug: {
    label: "Error / Bug",
    badgeCls: "border-vct/45 bg-vct/10 text-vct",
    icon: Bug
  }
};

const STATUS_META: Record<FeedbackStatus, { label: string; cls: string }> = {
  open: { label: "Abierta", cls: "border-line-strong bg-elevated text-ink-muted" },
  reviewed: { label: "En revisión", cls: "border-warn/45 bg-warn/10 text-warn" },
  resolved: { label: "Implementada", cls: "border-win/45 bg-win/10 text-win" }
};

function formatDate(ts: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== "function") return "Ahora";
  try {
    return ts.toDate().toLocaleDateString("es-ES", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch {
    return "Reciente";
  }
}

function makeFeedbackId(): string {
  const rand = Math.random().toString(36).replace(/[^a-z0-9]/g, "").slice(0, 8);
  return `fb_${Date.now()}_${rand || "item"}`;
}

interface FeedbackBoardProps {
  mode: "panel" | "drawer";
  defaultSection?: FeedbackSection;
}

export function FeedbackBoard({ mode, defaultSection = "sim" }: FeedbackBoardProps) {
  const drawerOpen = useUiStore((s) => s.feedbackDrawerOpen);
  const drawerDefaultSection = useUiStore((s) => s.feedbackDefaultSection);
  const closeDrawer = useUiStore((s) => s.closeFeedbackDrawer);
  const notify = useUiStore((s) => s.notify);

  const effectiveDefaultSection: FeedbackSection =
    mode === "drawer" ? drawerDefaultSection : defaultSection;

  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<{ code: string; detail: string } | null>(null);
  const [items, setItems] = useState<FeedbackDoc[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [filterSection, setFilterSection] = useState<"all" | FeedbackSection>("all");
  const [category, setCategory] = useState<FeedbackCategory>("sugerencia");
  const [postSection, setPostSection] = useState<FeedbackSection>(effectiveDefaultSection);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [editCategory, setEditCategory] = useState<FeedbackCategory>("sugerencia");
  const [editSection, setEditSection] = useState<FeedbackSection>("sim");

  useEffect(() => {
    setPostSection(effectiveDefaultSection);
  }, [effectiveDefaultSection]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
    });
    return () => unsub();
  }, []);

  const shouldSubscribe = mode === "panel" || drawerOpen;

  useEffect(() => {
    if (!shouldSubscribe) return;
    setLoadingList(true);
    const q = query(
      collection(db, "feedback"),
      where("visibility", "==", "public"),
      limit(60)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: FeedbackDoc[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            authorUid: String(data.authorUid || ""),
            authorName: String(data.authorName || "Usuario VCT"),
            section: parseFeedbackSection(data.section),
            category:
              data.category === "bug" || data.category === "comentario"
                ? data.category
                : "sugerencia",
            message: String(data.message || ""),
            visibility: "public",
            status:
              data.status === "reviewed" || data.status === "resolved" ? data.status : "open",
            createdAt: (data.createdAt as Timestamp | null) ?? null,
            updatedAt: (data.updatedAt as Timestamp | null) ?? null
          };
        });
        list.sort((a, b) => {
          const msA = a.createdAt?.toMillis?.() ?? Date.now();
          const msB = b.createdAt?.toMillis?.() ?? Date.now();
          return msB - msA;
        });
        setItems(list);
        setLoadingList(false);
      },
      (err) => {
        setLoadingList(false);
        try {
          handleFirestoreError(err, OperationType.LIST, "feedback");
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
    return () => unsub();
  }, [shouldSubscribe]);

  if (fatalError) {
    throw fatalError;
  }

  const isAdmin = Boolean(user && user.emailVerified && user.email === ADMIN_EMAIL);

  const visibleItems = useMemo(() => {
    if (filterSection === "all") return items;
    return items.filter((item) => item.section === filterSection);
  }, [items, filterSection]);

  const describeAuthError = (code: string): { code: string; detail: string } => {
    switch (code) {
      case "auth/popup-blocked":
        return {
          code,
          detail:
            "Tu navegador bloqueó la ventana emergente de Google. Permite ventanas emergentes o abre la app en una pestaña nueva."
        };
      case "auth/unauthorized-domain":
        return {
          code,
          detail: `El dominio "${typeof window !== "undefined" ? window.location.hostname : ""}" debe agregarse en Firebase Console → Authentication → Settings → Authorized domains (proyecto geometric-eye-d4cnq).`
        };
      case "auth/operation-not-allowed":
        return {
          code,
          detail:
            "El proveedor de Google no está habilitado en Firebase Authentication para este proyecto."
        };
      case "auth/web-storage-unsupported":
      case "auth/internal-error":
        return {
          code,
          detail:
            "El navegador bloqueó el almacenamiento de terceros o la ventana de Google (muy común con Brave Shields en vista embebida). Desactiva el escudo para este sitio o abre la app en una pestaña nueva."
        };
      case "auth/network-request-failed":
        return {
          code,
          detail:
            "Error de red o bloqueo por bloqueador de anuncios/escudos al contactar con Google Auth."
        };
      case "auth/cancelled-popup-request":
        return {
          code,
          detail: "Se canceló la solicitud de ventana emergente. Vuelve a intentarlo."
        };
      default:
        return {
          code: code || "auth/unknown",
          detail:
            "No se pudo completar el acceso con Google. Si usas Brave o vista embebida, prueba abriendo la app en una pestaña nueva o desactivando el escudo."
        };
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
      notify("Sesión iniciada correctamente.", "success");
    } catch (err) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: unknown }).code || "")
          : "";
      console.error("Google Sign-In error:", code, err);

      // Retry once with inMemoryPersistence if Brave/iframe blocks third-party storage
      if (
        code === "auth/web-storage-unsupported" ||
        code === "auth/internal-error"
      ) {
        try {
          await setPersistence(auth, inMemoryPersistence);
          await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
          notify("Sesión iniciada correctamente.", "success");
          return;
        } catch (retryErr) {
          const retryCode =
            typeof retryErr === "object" && retryErr !== null && "code" in retryErr
              ? String((retryErr as { code?: unknown }).code || "")
              : code;
          console.error("Google Sign-In retry error:", retryCode, retryErr);
          if (retryCode !== "auth/popup-closed-by-user") {
            const info = describeAuthError(retryCode);
            setAuthError(info);
            notify(`${info.detail} (${info.code})`, "error");
          }
          return;
        }
      }

      if (code !== "auth/popup-closed-by-user") {
        const info = describeAuthError(code);
        setAuthError(info);
        notify(`${info.detail} (${info.code})`, "error");
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      notify("Sesión cerrada.", "info");
    } catch {
      notify("Error al cerrar sesión.", "error");
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      notify("Inicia sesión con Google para publicar un comentario o sugerencia.", "warn");
      return;
    }
    const trimmed = message.trim().slice(0, FEEDBACK_LIMITS.messageMax);
    if (trimmed.length < FEEDBACK_LIMITS.messageMin) {
      notify(`Escribe al menos ${FEEDBACK_LIMITS.messageMin} caracteres.`, "warn");
      return;
    }

    const rawName = (user.displayName || "Manager VCT").trim();
    const authorName =
      rawName.slice(0, FEEDBACK_LIMITS.authorNameMax) || "Manager VCT";
    const id = makeFeedbackId();
    const path = `feedback/${id}`;

    setSubmitting(true);
    try {
      await setDoc(doc(db, "feedback", id), {
        authorUid: user.uid,
        authorName,
        section: postSection,
        category,
        message: trimmed,
        visibility: "public",
        status: "open",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      setMessage("");
      notify("Publicación enviada. ¡Gracias por tu aporte!", "success");
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, path);
      } catch (wrapped) {
        notify("No se pudo guardar tu sugerencia. Revisa tu conexión o sesión.", "error");
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (item: FeedbackDoc) => {
    setEditingId(item.id);
    setEditText(item.message);
    setEditCategory(item.category);
    setEditSection(item.section);
  };

  const handleSaveEdit = async (item: FeedbackDoc) => {
    const trimmed = editText.trim().slice(0, FEEDBACK_LIMITS.messageMax);
    if (trimmed.length < FEEDBACK_LIMITS.messageMin) {
      notify(`El mensaje debe tener al menos ${FEEDBACK_LIMITS.messageMin} caracteres.`, "warn");
      return;
    }
    const path = `feedback/${item.id}`;
    try {
      await updateDoc(doc(db, "feedback", item.id), {
        message: trimmed,
        category: editCategory,
        section: editSection,
        updatedAt: serverTimestamp()
      });
      setEditingId(null);
      notify("Comentario actualizado.", "success");
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, path);
      } catch (wrapped) {
        notify("No se pudo actualizar el comentario.", "error");
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  };

  const handleStatusChange = async (item: FeedbackDoc, status: FeedbackStatus) => {
    const path = `feedback/${item.id}`;
    try {
      await updateDoc(doc(db, "feedback", item.id), {
        status,
        updatedAt: serverTimestamp()
      });
      notify(`Estado cambiado a "${STATUS_META[status].label}".`, "success");
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, path);
      } catch (wrapped) {
        notify("No se pudo actualizar el estado.", "error");
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  };

  const handleDelete = async (item: FeedbackDoc) => {
    const path = `feedback/${item.id}`;
    try {
      await deleteDoc(doc(db, "feedback", item.id));
      notify("Publicación eliminada.", "info");
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, path);
      } catch (wrapped) {
        notify("No se pudo eliminar la publicación.", "error");
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  };

  if (mode === "drawer" && !drawerOpen) return null;

  const content = (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-vct shrink-0" />
            <h2 className="m-0 font-display-vct text-xl font-bold uppercase tracking-wide text-ink">
              Sugerencias y Comentarios
            </h2>
            <span className="rounded border border-line bg-elevated px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-secondary">
              {items.length}
            </span>
          </div>
          <p className="m-0 mt-0.5 text-xs text-ink-muted">
            Comparte ideas, reportes de balance o comentarios sobre el Simulador, el Modo Manager y el Modo Leyenda.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {user && (
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline font-mono text-[11px] text-ink-secondary">
                {user.displayName || "Usuario VCT"}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1 rounded-md border border-line bg-elevated px-2.5 py-1.5 font-mono text-[11px] text-ink-secondary hover:text-ink transition-colors cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Salir</span>
              </button>
            </div>
          )}

          {mode === "drawer" && (
            <button
              type="button"
              onClick={closeDrawer}
              aria-label="Cerrar sugerencias"
              className="rounded-md border border-line bg-elevated p-1.5 text-ink-secondary hover:text-ink transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Composer Form */}
      {user ? (
        <form
          onSubmit={handleCreate}
          className="rounded-lg border border-line bg-canvas/70 p-3.5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(["sugerencia", "comentario", "bug"] as FeedbackCategory[]).map((cat) => {
                const Icon = CATEGORY_META[cat].icon;
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-mono text-[10.5px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? "border-vct bg-vct/15 text-ink"
                        : "border-line bg-elevated text-ink-muted hover:text-ink"
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    <span>{CATEGORY_META[cat].label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-md border border-line bg-elevated p-0.5 font-mono text-[10.5px]">
              {(["sim", "manager", "legend"] as FeedbackSection[]).map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setPostSection(sec)}
                  className={`rounded px-2 py-0.5 font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    postSection === sec
                      ? "bg-surface text-ink"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {SECTION_META[sec].label}
                </button>
              ))}
            </div>
          </div>

          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value.slice(0, FEEDBACK_LIMITS.messageMax))}
            rows={3}
            maxLength={FEEDBACK_LIMITS.messageMax}
            placeholder="Escribe tu sugerencia, comentario o reporte aquí..."
            className="w-full resize-none rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:border-vct/60 focus:outline-none"
          />

          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] text-ink-muted">
              {message.trim().length} / {FEEDBACK_LIMITS.messageMax} caracteres
            </span>
            <button
              type="submit"
              disabled={submitting || message.trim().length < FEEDBACK_LIMITS.messageMin}
              className="inline-flex items-center gap-1.5 rounded-md bg-vct px-3.5 py-1.5 font-mono text-[11px] font-semibold text-white hover:bg-vct-hover transition-colors cursor-pointer disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{submitting ? "Publicando..." : "Publicar"}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="rounded-lg border border-line bg-canvas/70 px-3.5 py-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-ink-secondary">
              Inicia sesión con Google para enviar sugerencias o comentar. Puedes leer todos los aportes libremente.
            </span>
            <button
              type="button"
              disabled={authLoading}
              onClick={handleGoogleSignIn}
              className="inline-flex items-center gap-1.5 rounded-md bg-vct px-3 py-1.5 font-mono text-[11px] font-semibold text-white hover:bg-vct-hover transition-colors cursor-pointer disabled:opacity-50"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>{authLoading ? "Conectando..." : "Entrar con Google"}</span>
            </button>
          </div>

          {authError && (
            <div className="rounded-md border border-loss/40 bg-loss/10 px-3 py-2 text-[11.5px] text-ink space-y-1.5">
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 text-loss shrink-0 mt-0.5" />
                <div className="min-w-0 space-y-0.5">
                  <div className="font-mono text-[10px] font-bold uppercase text-loss">
                    Error de acceso ({authError.code})
                  </div>
                  <p className="m-0 text-xs text-ink-secondary leading-snug">{authError.detail}</p>
                </div>
              </div>
              {typeof window !== "undefined" && window.self !== window.top && (
                <div className="pl-6">
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-[10.5px] font-semibold text-cyan-tac hover:underline"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Abrir la app en una pestaña nueva para iniciar sesión</span>
                  </a>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10.5px]">
          {(
            [
              { id: "all", label: "Todos" },
              { id: "sim", label: "Simulador" },
              { id: "manager", label: "Modo Manager" },
              { id: "legend", label: "Modo Leyenda" }
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterSection(f.id)}
              className={`rounded-md border px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
                filterSection === f.id
                  ? "border-line-strong bg-elevated text-ink"
                  : "border-transparent text-ink-muted hover:text-ink"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <span className="font-mono text-[10px] text-ink-muted">
          Mostrando {visibleItems.length} de {items.length}
        </span>
      </div>

      {/* Feedback Feed */}
      <div
        className={`space-y-2.5 ${
          mode === "drawer" ? "flex-1 overflow-y-auto pr-1" : "max-h-[420px] overflow-y-auto pr-1"
        }`}
      >
        {loadingList ? (
          <div className="rounded-lg border border-line bg-canvas/50 p-6 text-center font-mono text-xs text-ink-muted">
            Cargando comentarios...
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="rounded-lg border border-line bg-canvas/50 p-6 text-center font-mono text-xs text-ink-muted">
            Aún no hay sugerencias en esta sección. ¡Sé el primero en aportar una idea!
          </div>
        ) : (
          visibleItems.map((item) => {
            const cat = CATEGORY_META[item.category];
            const st = STATUS_META[item.status];
            const CatIcon = cat.icon;
            const isOwner = Boolean(user && user.uid === item.authorUid);
            const canEdit = isOwner && item.status !== "resolved";
            const canDelete = isOwner || isAdmin;
            const isEditing = editingId === item.id;

            return (
              <article
                key={item.id}
                className="rounded-lg border border-line bg-canvas/65 p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase ${cat.badgeCls}`}
                    >
                      <CatIcon className="h-3 w-3" />
                      {cat.label}
                    </span>
                    <span className="rounded border border-line bg-elevated px-1.5 py-0.5 font-mono text-[9.5px] uppercase text-ink-secondary">
                      {SECTION_META[item.section].shortLabel}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold uppercase ${st.cls}`}
                    >
                      {st.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 font-mono text-[10px] text-ink-muted">
                    <span className="font-semibold text-ink-secondary">{item.authorName}</span>
                    <span>·</span>
                    <span>{formatDate(item.createdAt)}</span>
                  </div>
                </div>

                {isEditing ? (
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(["sugerencia", "comentario", "bug"] as FeedbackCategory[]).map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setEditCategory(c)}
                          className={`rounded border px-2 py-0.5 font-mono text-[10px] cursor-pointer ${
                            editCategory === c
                              ? "border-vct bg-vct/15 text-ink"
                              : "border-line bg-elevated text-ink-muted"
                          }`}
                        >
                          {CATEGORY_META[c].label}
                        </button>
                      ))}
                      <select
                        value={editSection}
                        onChange={(e) => setEditSection(parseFeedbackSection(e.target.value))}
                        className="rounded border border-line bg-elevated px-2 py-0.5 font-mono text-[10px] text-ink"
                      >
                        <option value="sim">Simulador</option>
                        <option value="manager">Modo Manager</option>
                        <option value="legend">Modo Leyenda</option>
                      </select>
                    </div>
                    <textarea
                      value={editText}
                      onChange={(e) =>
                        setEditText(e.target.value.slice(0, FEEDBACK_LIMITS.messageMax))
                      }
                      rows={3}
                      maxLength={FEEDBACK_LIMITS.messageMax}
                      className="w-full resize-none rounded-md border border-line bg-surface px-2.5 py-2 text-xs text-ink"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded border border-line bg-elevated px-2.5 py-1 font-mono text-[10.5px] text-ink-secondary cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(item)}
                        className="rounded bg-vct px-2.5 py-1 font-mono text-[10.5px] font-semibold text-white cursor-pointer"
                      >
                        Guardar
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="m-0 text-xs text-ink leading-relaxed whitespace-pre-wrap break-words">
                    {item.message}
                  </p>
                )}

                {(canEdit || canDelete || isAdmin) && !isEditing && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-line/70">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isAdmin &&
                        (["open", "reviewed", "resolved"] as FeedbackStatus[]).map((nextSt) => (
                          <button
                            key={nextSt}
                            type="button"
                            disabled={item.status === nextSt}
                            onClick={() => handleStatusChange(item, nextSt)}
                            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[9.5px] transition-colors cursor-pointer disabled:opacity-40 ${
                              item.status === nextSt
                                ? "border-line-strong bg-elevated text-ink font-semibold"
                                : "border-line bg-surface text-ink-muted hover:text-ink"
                            }`}
                          >
                            {nextSt === "resolved" && <CheckCircle2 className="h-3 w-3 text-win" />}
                            <span>{STATUS_META[nextSt].label}</span>
                          </button>
                        ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          className="inline-flex items-center gap-1 rounded border border-line bg-elevated px-2 py-0.5 font-mono text-[10px] text-ink-secondary hover:text-ink transition-colors cursor-pointer"
                        >
                          <Edit3 className="h-3 w-3" />
                          <span>Editar</span>
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          className="inline-flex items-center gap-1 rounded border border-loss/35 bg-loss/10 px-2 py-0.5 font-mono text-[10px] text-loss hover:bg-loss/20 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Borrar</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );

  if (mode === "drawer") {
    return (
      <div className="fixed inset-0 z-50 flex justify-end">
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-xs"
          onClick={closeDrawer}
        />
        <aside className="relative z-10 flex h-full w-full max-w-[520px] flex-col border-l border-line-strong bg-surface p-5 shadow-2xl overflow-hidden">
          {content}
        </aside>
      </div>
    );
  }

  return (
    <section
      aria-label="Sugerencias y Comentarios"
      className="rounded-xl border border-line bg-surface p-4 sm:p-5"
    >
      {content}
    </section>
  );
}

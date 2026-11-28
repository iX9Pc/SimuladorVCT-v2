import { Component } from "react";
import type { ErrorInfo, ReactNode } from "react";

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  errorMsg: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMsg: ""
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMsg: error?.message || "Error inesperado en este módulo."
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("ErrorBoundary caught:", error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-xl border border-loss/40 bg-surface p-4 text-left space-y-2">
          <div className="font-mono text-xs font-semibold uppercase tracking-wider text-loss">
            {this.props.fallbackTitle || "Error en módulo de comentarios"}
          </div>
          <p className="m-0 text-xs text-ink-secondary leading-relaxed">
            No se pudo conectar o completar la operación en este momento. Intenta recargar o volver a intentarlo.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, errorMsg: "" })}
            className="rounded-md border border-line-strong bg-elevated px-3 py-1.5 font-mono text-[11px] font-semibold text-ink hover:border-vct/50 transition-colors cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

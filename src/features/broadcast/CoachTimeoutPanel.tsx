import { Brain, ShieldAlert, Sparkles, Zap } from "lucide-react";
import type { CoachTier, EconType, LiveTimeoutPrompt, TacticalDirective } from "../../core/index.ts";
import { MapBackdrop } from "../../components/MapBackdrop.tsx";

interface CoachTimeoutPanelProps {
  prompt: LiveTimeoutPrompt;
  onChooseDirective: (directive: TacticalDirective) => void;
  onAutoDecide: () => void;
  mapName?: string;
  teamAName?: string;
  teamBName?: string;
  teamACode?: string;
  teamBCode?: string;
  currentEcon?: [EconType, EconType] | null;
  previousEcon?: [EconType, EconType] | null;
}

const TIER_META: Record<
  CoachTier,
  { label: string; accentCls: string; borderCls: string }
> = {
  basic: {
    label: "DT BÁSICO · 2 OPCIONES",
    accentCls: "text-ink-secondary",
    borderCls: "border-line-strong"
  },
  tactical: {
    label: "DT TÁCTICO · 3 OPCIONES",
    accentCls: "text-cyan-tac",
    borderCls: "border-cyan-tac/50"
  },
  mastermind: {
    label: "DT MASTERMIND · 4 OPCIONES",
    accentCls: "text-warn",
    borderCls: "border-warn/55"
  }
};

const RISK_META: Record<
  TacticalDirective["risk"],
  { label: string; cls: string }
> = {
  bajo: { label: "RIESGO BAJO", cls: "text-win" },
  medio: { label: "RIESGO MEDIO", cls: "text-warn" },
  alto: { label: "RIESGO ALTO", cls: "text-loss" }
};

const ECON_META: Record<
  EconType,
  { label: string; textCls: string; barCls: string; level: number }
> = {
  Full: { label: "Full", textCls: "text-win", barCls: "bg-win", level: 4 },
  Force: { label: "Force", textCls: "text-warn", barCls: "bg-warn", level: 3 },
  Eco: { label: "Eco", textCls: "text-loss", barCls: "bg-loss", level: 2 },
  Pistol: { label: "Pistol", textCls: "text-cyan-tac", barCls: "bg-cyan-tac", level: 1 }
};

function EconReadoutSide({
  teamLabel,
  teamColorVar,
  econ,
  align = "left"
}: {
  teamLabel: string;
  teamColorVar: string;
  econ: EconType;
  align?: "left" | "right";
}) {
  const meta = ECON_META[econ] || ECON_META.Full;
  const segments = [1, 2, 3, 4];

  return (
    <div
      className={`inline-flex items-center gap-2 min-w-0 font-mono text-[11px] tabular-nums ${
        align === "right" ? "flex-row-reverse text-right" : ""
      }`}
    >
      <span
        className="font-bold uppercase tracking-wide truncate max-w-[96px]"
        style={{ color: teamColorVar }}
      >
        {teamLabel}
      </span>
      <span className={`font-bold ${meta.textCls}`}>{meta.label}</span>
      <span
        className="inline-flex items-center gap-0.5 shrink-0"
        aria-hidden="true"
        title={`Economía: ${meta.label}`}
      >
        {segments.map((step) => (
          <span
            key={step}
            className={`h-2 w-1.5 rounded-[1px] ${
              step <= meta.level ? meta.barCls : "bg-line-strong/70"
            }`}
          />
        ))}
      </span>
    </div>
  );
}

export function CoachTimeoutPanel({
  prompt,
  onChooseDirective,
  onAutoDecide,
  mapName,
  teamAName,
  teamBName,
  teamACode,
  teamBCode,
  currentEcon,
  previousEcon
}: CoachTimeoutPanelProps) {
  const tierMeta = TIER_META[prompt.coachTier];
  const resolvedMapName = prompt.mapName || mapName;
  const labelA = teamACode || (teamAName ? teamAName.slice(0, 3).toUpperCase() : "EQ A");
  const labelB = teamBCode || (teamBName ? teamBName.slice(0, 3).toUpperCase() : "EQ B");

  return (
    <section
      aria-label="Pausa Táctica del Head Coach"
      className={`relative rounded-xl border ${tierMeta.borderCls} bg-surface overflow-hidden`}
    >
      <MapBackdrop mapName={resolvedMapName} intensity="timeout" />

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-elevated/65 px-4 py-3 backdrop-blur-[1px]">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded border border-purple-tac/50 bg-purple-tac/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-purple-tac shrink-0">
            <Brain className="h-3 w-3" />
            PAUSA TÁCTICA · M{prompt.mapIdx + 1}
            {resolvedMapName ? ` ${resolvedMapName}` : ""} · R{prompt.roundNum}
          </span>
          <span className="font-display-vct text-lg font-bold uppercase tracking-wide text-ink">
            DT {prompt.coachName}
          </span>
          <span className={`font-mono text-[10.5px] font-bold uppercase tracking-wider ${tierMeta.accentCls}`}>
            · OVR {prompt.coachOvr} · {tierMeta.label}
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="font-mono text-[10.5px] text-ink-muted tabular-nums">
            Pausas restantes: <b className="text-ink">{prompt.timeoutsRemaining}/2</b>
          </span>
          <button
            type="button"
            onClick={onAutoDecide}
            className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-canvas/90 px-2.5 py-1.5 font-mono text-[10.5px] font-semibold text-ink-secondary hover:text-ink hover:border-ink-muted transition-colors cursor-pointer whitespace-nowrap"
          >
            <Zap className="h-3 w-3 text-warn" />
            <span>Dejar decidir al Coach</span>
          </button>
        </div>
      </div>

      <div className="relative z-10 p-4 space-y-3.5">
        <div className="rounded-lg border border-line bg-canvas/80 px-3.5 py-2.5 space-y-2 backdrop-blur-[1px]">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px]">
            <span className="font-semibold uppercase tracking-wider text-purple-tac">
              MOTIVO: {prompt.reason}
            </span>
            <span className="text-ink-muted tabular-nums">
              MARCADOR ACTUAL: <b className="text-ink">{prompt.score[0]}-{prompt.score[1]}</b>
            </span>
          </div>

          {currentEcon && (
            <div
              aria-label="Economía de la ronda"
              className="flex flex-wrap items-center justify-between gap-2 border-t border-b border-line/70 py-1.5"
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  Economía R{prompt.roundNum}:
                </span>
                <EconReadoutSide
                  teamLabel={labelA}
                  teamColorVar="var(--team-a)"
                  econ={currentEcon[0]}
                />
                <span className="font-mono text-[10px] text-ink-muted" aria-hidden="true">
                  vs
                </span>
                <EconReadoutSide
                  teamLabel={labelB}
                  teamColorVar="var(--team-b)"
                  econ={currentEcon[1]}
                  align="right"
                />
              </div>

              {previousEcon && (
                <span className="font-mono text-[10px] text-ink-muted tabular-nums whitespace-nowrap">
                  Ronda ant.: {previousEcon[0]} vs {previousEcon[1]}
                </span>
              )}
            </div>
          )}

          <p className="m-0 text-xs leading-relaxed text-ink-secondary">
            {prompt.diagnosis}
          </p>
        </div>

        <div
          className={`grid grid-cols-1 gap-2.5 ${
            prompt.options.length >= 4
              ? "md:grid-cols-2 xl:grid-cols-4"
              : prompt.options.length === 3
                ? "md:grid-cols-3"
                : "md:grid-cols-2"
          }`}
        >
          {prompt.options.map((opt) => {
            const isMaster = opt.tierRequired === "mastermind";
            const risk = RISK_META[opt.risk];

            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChooseDirective(opt)}
                className={`group flex flex-col justify-between gap-2.5 rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
                  isMaster
                    ? "border-warn/50 bg-warn/5 hover:bg-warn/10 hover:border-warn"
                    : "border-line bg-elevated/50 hover:bg-elevated hover:border-line-strong"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                    <span
                      className={`inline-flex items-center gap-1 font-bold uppercase tracking-wider ${
                        isMaster ? "text-warn" : "text-cyan-tac"
                      }`}
                    >
                      {isMaster && <Sparkles className="h-3 w-3" />}
                      {opt.shortTag} · {opt.statGate} {opt.statValue}
                    </span>
                    <span className="text-ink-muted tabular-nums shrink-0">
                      {opt.durationRounds}R
                    </span>
                  </div>

                  <div className="font-display-vct text-base font-bold uppercase tracking-wide text-ink leading-snug group-hover:text-vct transition-colors">
                    {opt.title}
                  </div>

                  <p className="m-0 text-[11.5px] leading-snug text-ink-secondary">
                    {opt.summary}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-line font-mono text-[10px]">
                  <span className={`inline-flex items-center gap-1 font-semibold ${risk.cls}`}>
                    <ShieldAlert className="h-3 w-3" />
                    {risk.label}
                  </span>
                  <span className="font-bold text-ink group-hover:text-vct transition-colors">
                    APLICAR →
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

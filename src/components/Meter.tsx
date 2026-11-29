import { memo } from "react";

export type MeterTone =
  | "win"
  | "cyan"
  | "warn"
  | "loss"
  | "neutral"
  | "club"
  | "ok"
  | "info"
  | "danger"
  | "accent";

export interface MeterProps {
  variant: "ring" | "bar";
  label: string;
  value: number;
  min?: number;
  max?: number;
  displayValue?: string;
  statusLabel: string;
  tone?: MeterTone;
  size?: number;
  thresholdPct?: number;
  helperText?: string;
  className?: string;
}

const TONE_STROKE: Record<MeterTone, string> = {
  win: "var(--status-win)",
  ok: "var(--status-win)",
  cyan: "var(--accent-cyan)",
  info: "var(--accent-cyan)",
  warn: "var(--status-warn)",
  loss: "var(--status-loss)",
  danger: "var(--status-loss)",
  neutral: "var(--text-secondary)",
  club: "var(--club-accent, var(--accent-vct))",
  accent: "var(--club-accent, var(--accent-vct))"
};

const TONE_TEXT_CLASS: Record<MeterTone, string> = {
  win: "text-win",
  ok: "text-win",
  cyan: "text-cyan-tac",
  info: "text-cyan-tac",
  warn: "text-warn",
  loss: "text-loss",
  danger: "text-loss",
  neutral: "text-ink-secondary",
  club: "text-ink",
  accent: "text-ink"
};

export const Meter = memo(function Meter({
  variant,
  label,
  value,
  min = 0,
  max = 100,
  displayValue,
  statusLabel,
  tone = "cyan",
  size = 54,
  thresholdPct,
  helperText,
  className = ""
}: MeterProps) {
  const range = Math.max(1, max - min);
  const clamped = Math.max(min, Math.min(max, value));
  const pct = Math.round(((clamped - min) / range) * 100);
  const shown = displayValue ?? String(Math.round(value));
  const strokeColor = TONE_STROKE[tone];
  const textCls = TONE_TEXT_CLASS[tone];

  if (variant === "ring") {
    const strokeWidth = 4.5;
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference * (1 - pct / 100);

    return (
      <div
        role="meter"
        aria-label={`${label}: ${shown} (${statusLabel})`}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Math.round(clamped)}
        aria-valuetext={`${shown} · ${statusLabel}`}
        className={`flex items-center gap-2.5 ${className}`.trim()}
      >
        <div
          className="relative inline-flex items-center justify-center shrink-0"
          style={{ width: size, height: size }}
        >
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            className="-rotate-90"
            aria-hidden="true"
          >
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="var(--bg-elevated)"
              strokeWidth={strokeWidth}
            />
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={strokeColor}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-[stroke-dashoffset] duration-300 ease-out motion-reduce:transition-none"
            />
          </svg>
          <span className="absolute font-mono text-[11px] font-bold tabular-nums text-ink leading-none">
            {shown}
          </span>
        </div>

        <div className="min-w-0 leading-tight">
          <div className="font-mono text-[10px] uppercase tracking-wider text-ink-muted truncate">
            {label}
          </div>
          <div className={`font-mono text-[11px] font-semibold truncate mt-0.5 ${textCls}`}>
            {statusLabel}
          </div>
          {helperText && (
            <div className="text-[10px] text-ink-muted truncate mt-0.5">{helperText}</div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      role="meter"
      aria-label={`${label}: ${shown} (${statusLabel})`}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Math.round(clamped)}
      aria-valuetext={`${shown} · ${statusLabel}`}
      className={`space-y-1 ${className}`.trim()}
    >
      <div className="flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
        <span className="text-ink-secondary truncate">{label}</span>
        <span className="flex items-center gap-1.5 shrink-0">
          <span className={`text-[10px] font-semibold uppercase ${textCls}`}>{statusLabel}</span>
          <span className="font-bold text-ink">{shown}</span>
        </span>
      </div>
      <div className="relative h-1.5 w-full rounded-full bg-canvas overflow-hidden">
        <div
          className="h-full rounded-full transition-[width] duration-300 ease-out motion-reduce:transition-none"
          style={{ width: `${pct}%`, backgroundColor: strokeColor }}
        />
        {typeof thresholdPct === "number" && thresholdPct > 0 && thresholdPct < 100 && (
          <span
            aria-hidden="true"
            className="absolute top-0 bottom-0 w-[1.5px] bg-ink/60"
            style={{ left: `${thresholdPct}%` }}
          />
        )}
      </div>
      {helperText && <div className="text-[10.5px] text-ink-muted">{helperText}</div>}
    </div>
  );
});

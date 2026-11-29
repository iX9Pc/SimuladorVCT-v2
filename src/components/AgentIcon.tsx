import { useEffect, useState } from "react";

const AGENT_FILE_OVERRIDES: Record<string, string> = {
  "KAY/O": "KAYO_icon.png",
  KAYO: "KAYO_icon.png"
};

export function getAgentIconSrc(agentName: string): string {
  const clean = (agentName || "").trim();
  if (!clean) return "";
  const override = AGENT_FILE_OVERRIDES[clean];
  if (override) return `/agents/${override}`;
  const safe = clean.replace(/[^a-zA-Z0-9]/g, "");
  return `/agents/${safe}_icon.png`;
}

interface AgentIconProps {
  agent: string;
  className?: string;
  size?: number;
  rounded?: "sm" | "md" | "full";
}

export function AgentIcon({
  agent,
  className = "h-5 w-5",
  size,
  rounded = "sm"
}: AgentIconProps) {
  const src = getAgentIconSrc(agent);
  const [failed, setFailed] = useState(!src);

  useEffect(() => {
    setFailed(!src);
  }, [src]);

  const radiusCls =
    rounded === "full" ? "rounded-full" : rounded === "md" ? "rounded-md" : "rounded";

  if (!failed && src) {
    return (
      <img
        src={src}
        alt={agent}
        title={agent}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className={`shrink-0 object-cover border border-line bg-elevated select-none ${radiusCls} ${className}`.trim()}
      />
    );
  }

  const abbr = (agent || "AG").replace(/[^a-zA-Z]/g, "").slice(0, 2).toUpperCase() || "AG";
  return (
    <span
      title={agent}
      aria-label={agent}
      style={size ? { width: size, height: size } : undefined}
      className={`inline-flex shrink-0 items-center justify-center border border-line bg-elevated font-mono text-[9px] font-bold text-ink-secondary select-none ${radiusCls} ${className}`.trim()}
    >
      {abbr}
    </span>
  );
}

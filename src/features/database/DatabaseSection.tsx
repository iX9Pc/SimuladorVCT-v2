import { Plus, RotateCcw, Search, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { ALL_MAP_NAMES, getPlayerAgents, getTeamOvr } from "../../core/index.ts";
import type { MapName, Player, Region } from "../../core/index.ts";
import { AgentIcon } from "../../components/AgentIcon.tsx";
import { RoleIcon } from "../../components/RoleIcon.tsx";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import { useDbStore } from "../../stores/useDbStore.ts";
import type { EditableStatKey } from "../../stores/useDbStore.ts";
import { useMatchStore } from "../../stores/useMatchStore.ts";
import { useUiStore } from "../../stores/useUiStore.ts";
import { DataPackBar } from "./DataPackBar.tsx";

const STAT_COLS: Array<{ key: EditableStatKey; label: string }> = [
  { key: "aim", label: "AIM" },
  { key: "fd", label: "FD" },
  { key: "clutch", label: "CLU" },
  { key: "entry", label: "ENT" },
  { key: "util", label: "UTI" },
  { key: "igl", label: "IGL" },
  { key: "conf", label: "CNF" },
  { key: "cons", label: "CNS" }
];

const DEFAULT_ROLES = ["Duelista", "Iniciador", "Controlador", "Centinela", "Flex"];

export function DatabaseSection() {
  const teams = useDbStore((s) => s.teams);
  const teamMeta = useDbStore((s) => s.teamMeta);
  const coaches = useDbStore((s) => s.coaches);
  const customTeams = useDbStore((s) => s.customTeams);
  const activeMapPool = useDbStore((s) => s.activeMapPool);
  const updatePlayerStat = useDbStore((s) => s.updatePlayerStat);
  const toggleSubStatus = useDbStore((s) => s.toggleSubStatus);
  const resetRosters = useDbStore((s) => s.resetRosters);
  const setActiveMapPool = useDbStore((s) => s.setActiveMapPool);
  const upsertCustomTeam = useDbStore((s) => s.upsertCustomTeam);
  const deleteCustomTeam = useDbStore((s) => s.deleteCustomTeam);
  const ensureValidSelection = useMatchStore((s) => s.ensureValidSelection);
  const notify = useUiStore((s) => s.notify);
  const openConfirm = useUiStore((s) => s.openConfirm);

  const [regionFilter, setRegionFilter] = useState<"ALL" | Region>("ALL");
  const [search, setSearch] = useState("");
  const [selectedTeam, setSelectedTeam] = useState<string>(() => Object.keys(teams)[0] || "");
  const [creatorOpen, setCreatorOpen] = useState(false);

  // Custom team form state
  const [newName, setNewName] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newReg, setNewReg] = useState<Region>("AMERICAS");
  const [newColor, setNewColor] = useState("#10B981");
  const [newCoach, setNewCoach] = useState("CustomDT");
  const [newPlayers, setNewPlayers] = useState<Array<{ n: string; r: string; ovr: number }>>(() =>
    DEFAULT_ROLES.map((r, i) => ({ n: `Player${i + 1}`, r, ovr: 84 }))
  );

  const filteredTeams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.keys(teams)
      .filter((name) => {
        if (regionFilter !== "ALL" && teamMeta[name]?.reg !== regionFilter) return false;
        if (!q) return true;
        if (name.toLowerCase().includes(q)) return true;
        return teams[name].some((p) => p.n.toLowerCase().includes(q));
      })
      .sort((a, b) => {
        const oA = parseFloat(getTeamOvr(teams[a], coaches[a]));
        const oB = parseFloat(getTeamOvr(teams[b], coaches[b]));
        return oB - oA;
      });
  }, [teams, teamMeta, coaches, regionFilter, search]);

  const currentTeam = teams[selectedTeam] ? selectedTeam : filteredTeams[0] || Object.keys(teams)[0];
  const roster = currentTeam ? teams[currentTeam] || [] : [];
  const coach = currentTeam ? coaches[currentTeam] : null;
  const meta = currentTeam ? teamMeta[currentTeam] : null;
  const isCustom = Boolean(currentTeam && customTeams[currentTeam]);

  const toggleMapInGlobalPool = (m: MapName) => {
    if (activeMapPool.includes(m)) {
      notify("El Map Pool oficial requiere exactamente 7 mapas. Haz clic en un mapa inactivo para rotarlo.", "info");
      return;
    }
    const next = [...activeMapPool.slice(1), m];
    setActiveMapPool(next);
    notify(`${m} ingresado al Map Pool activo.`, "success");
  };

  const handleCreateCustomTeam = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    if (!cleanName) {
      notify("Ingresa un nombre de club válido.", "error");
      return;
    }
    const players: Player[] = newPlayers.map((np, i) => {
      const b = Math.max(60, Math.min(97, Number(np.ovr) || 84));
      return {
        n: np.n.trim() || `Player${i + 1}`,
        r: np.r,
        aim: b,
        fd: b,
        clutch: b,
        entry: b,
        util: b,
        igl: i === 1 ? Math.min(95, b + 2) : Math.max(70, b - 4),
        conf: b,
        cons: b,
        pot: Math.min(96, b + 3),
        sub: 0
      };
    });

    upsertCustomTeam(cleanName, {
      reg: newReg,
      color: newColor,
      code: (newCode.trim() || cleanName.slice(0, 3)).toUpperCase(),
      coach: { n: newCoach.trim() || "HeadCoach", macro: 85, micro: 85, adapt: 85, dev: 85, disc: 86 },
      players
    });
    setSelectedTeam(cleanName);
    setCreatorOpen(false);
    setNewName("");
    setNewCode("");
    notify(`Equipo personalizado "${cleanName}" guardado.`, "success");
  };

  return (
    <div className="space-y-5">
      <DataPackBar />

      {/* Active Map Pool 7/13 Editor */}
      <div className="rounded-xl border border-line bg-surface p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
            Map Pool Competitivo Activo ({activeMapPool.length} / {ALL_MAP_NAMES.length})
          </span>
          <span className="font-mono text-[10.5px] text-ink-muted">
            Haz clic en un mapa en reserva para rotarlo al pool activo
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ALL_MAP_NAMES.map((m) => {
            const active = activeMapPool.includes(m);
            return (
              <button
                key={m}
                type="button"
                onClick={() => toggleMapInGlobalPool(m)}
                className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-elevated border border-line-strong text-ink"
                    : "bg-canvas border border-line text-ink-muted hover:text-ink"
                }`}
              >
                {active ? m : `+ ${m}`}
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter & Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-line bg-surface p-0.5">
            {(["ALL", "AMERICAS", "EMEA", "PACIFIC", "CHINA"] as const).map((reg) => (
              <button
                key={reg}
                type="button"
                onClick={() => setRegionFilter(reg)}
                className={`rounded-md px-3 py-1 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                  regionFilter === reg
                    ? "bg-elevated text-ink"
                    : "text-ink-muted hover:text-ink-secondary"
                }`}
              >
                {reg === "ALL" ? "Todas" : reg}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar club o jugador..."
              className="rounded-lg border border-line bg-surface pl-8 pr-3 py-1.5 text-xs text-ink placeholder:text-ink-muted w-56"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCreatorOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md bg-vct px-3 py-1.5 text-xs font-semibold text-white hover:bg-vct-hover transition-colors cursor-pointer"
          >
            {creatorOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            <span>{creatorOpen ? "Cerrar Creador" : "Crear Equipo"}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              openConfirm({
                title: "Restablecer rosters editados",
                message: "Se restaurarán los stats originales de todos los equipos del DataPack activo.",
                confirmLabel: "Restablecer",
                onConfirm: () => {
                  resetRosters();
                  notify("Rosters restablecidos.", "info");
                }
              })
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-elevated px-3 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Stats</span>
          </button>
        </div>
      </div>

      {/* Custom Team Creator Drawer */}
      {creatorOpen && (
        <form
          onSubmit={handleCreateCustomTeam}
          className="rounded-xl border border-line-strong bg-surface p-5 space-y-4"
        >
          <div className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
            Nuevo Equipo Personalizado
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nombre del equipo"
              className="rounded-md border border-line bg-canvas px-3 py-1.5 text-xs text-ink"
            />
            <input
              type="text"
              maxLength={4}
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              placeholder="TAG (3-4 letras)"
              className="rounded-md border border-line bg-canvas px-3 py-1.5 font-mono text-xs text-ink uppercase"
            />
            <select
              value={newReg}
              onChange={(e) => setNewReg(e.target.value as Region)}
              className="rounded-md border border-line bg-canvas px-3 py-1.5 font-mono text-xs text-ink"
            >
              <option value="AMERICAS">AMERICAS</option>
              <option value="EMEA">EMEA</option>
              <option value="PACIFIC">PACIFIC</option>
              <option value="CHINA">CHINA</option>
            </select>
            <input
              type="text"
              value={newCoach}
              onChange={(e) => setNewCoach(e.target.value)}
              placeholder="Nombre Head Coach"
              className="rounded-md border border-line bg-canvas px-3 py-1.5 text-xs text-ink"
            />
            <div className="flex items-center gap-2 rounded-md border border-line bg-canvas px-3 py-1">
              <span className="font-mono text-[11px] text-ink-muted">Color</span>
              <input
                type="color"
                value={newColor}
                onChange={(e) => setNewColor(e.target.value)}
                className="h-5 w-8 cursor-pointer bg-transparent border-0"
              />
              <span className="font-mono text-[11px] text-ink-secondary">{newColor}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
            {newPlayers.map((np, i) => (
              <div key={i} className="rounded-lg border border-line bg-canvas p-2.5 space-y-2">
                <input
                  type="text"
                  value={np.n}
                  onChange={(e) =>
                    setNewPlayers((prev) =>
                      prev.map((x, idx) => (idx === i ? { ...x, n: e.target.value } : x))
                    )
                  }
                  className="w-full rounded border border-line bg-surface px-2 py-1 text-xs font-semibold text-ink"
                />
                <div className="flex items-center gap-1.5">
                  <select
                    value={np.r}
                    onChange={(e) =>
                      setNewPlayers((prev) =>
                        prev.map((x, idx) => (idx === i ? { ...x, r: e.target.value } : x))
                      )
                    }
                    className="flex-1 rounded border border-line bg-surface px-1.5 py-1 font-mono text-[10px] text-ink-secondary"
                  >
                    {DEFAULT_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={60}
                    max={97}
                    value={np.ovr}
                    onChange={(e) =>
                      setNewPlayers((prev) =>
                        prev.map((x, idx) => (idx === i ? { ...x, ovr: Number(e.target.value) } : x))
                      )
                    }
                    className="w-12 rounded border border-line bg-surface px-1.5 py-1 font-mono text-[11px] text-ink text-right"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-md bg-vct px-4 py-1.5 text-xs font-semibold text-white hover:bg-vct-hover transition-colors cursor-pointer"
            >
              Guardar Club
            </button>
          </div>
        </form>
      )}

      {/* Master-Detail Database Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-5 items-start">
        {/* Club List */}
        <div className="rounded-xl border border-line bg-surface overflow-hidden">
          <div className="border-b border-line px-3.5 py-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
            Equipos ({filteredTeams.length})
          </div>
          <div className="max-h-[540px] overflow-y-auto divide-y divide-line">
            {filteredTeams.map((name) => {
              const isSel = name === currentTeam;
              const ovr = getTeamOvr(teams[name], coaches[name]);
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => setSelectedTeam(name)}
                  className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    isSel ? "bg-elevated text-ink" : "hover:bg-elevated/40 text-ink-secondary"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <TeamLogo teamName={name} className="h-6 w-6" />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-ink">{name}</div>
                      <div className="font-mono text-[10px] text-ink-muted">
                        {teamMeta[name]?.reg || "VCT"}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-bold text-ink shrink-0">{ovr}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Team Editor */}
        {currentTeam && (
          <div className="space-y-4 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3.5">
              <div className="flex items-center gap-3">
                <TeamLogo teamName={currentTeam} className="h-10 w-10" />
                <div>
                  <div className="font-display-vct text-2xl font-bold uppercase tracking-wide text-ink leading-none">
                    {currentTeam}
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-ink-secondary">
                    {meta?.reg || "VCT"} · DT {coach?.n || "Coach"} · OVR{" "}
                    <strong className="text-ink">
                      {coach ? getTeamOvr(roster, coach) : "—"}
                    </strong>
                  </div>
                </div>
              </div>

              {isCustom && (
                <button
                  type="button"
                  onClick={() =>
                    openConfirm({
                      title: `Eliminar ${currentTeam}`,
                      message: "Se eliminará este equipo personalizado de tu almacenamiento local.",
                      confirmLabel: "Eliminar",
                      onConfirm: () => {
                        deleteCustomTeam(currentTeam);
                        ensureValidSelection();
                        notify(`Equipo "${currentTeam}" eliminado.`, "info");
                      }
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-loss/40 bg-loss/10 px-3 py-1.5 font-mono text-[11px] text-loss hover:bg-loss/20 transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Eliminar Custom</span>
                </button>
              )}
            </div>

            <div className="vct-table-wrap">
              <table className="vct-table">
                <thead>
                  <tr>
                    <th style={{ textAlign: "left" }}>Jugador</th>
                    <th style={{ textAlign: "left" }}>Agentes</th>
                    <th style={{ textAlign: "left" }}>Estado</th>
                    {STAT_COLS.map((sc) => (
                      <th key={sc.key}>{sc.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {roster.map((p, idx) => {
                    const sigAgents = getPlayerAgents(p).slice(0, 4);
                    return (
                    <tr key={`${p.n}-${idx}`}>
                      <td style={{ textAlign: "left" }}>
                        <div className="flex items-center gap-1.5">
                          <RoleIcon roleStr={p.r} className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                          <div>
                            <div className="font-semibold text-ink">{p.n}</div>
                            <div className="font-mono text-[10px] text-ink-muted">{p.r}</div>
                          </div>
                        </div>
                      </td>
                      <td style={{ textAlign: "left" }}>
                        <div className="flex items-center gap-1">
                          {sigAgents.map((ag) => (
                            <AgentIcon key={ag} agent={ag} className="h-5 w-5" />
                          ))}
                        </div>
                      </td>
                      <td style={{ textAlign: "left" }}>
                        <button
                          type="button"
                          onClick={() => toggleSubStatus(currentTeam, idx)}
                          className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors cursor-pointer ${
                            p.sub
                              ? "border-line bg-canvas text-ink-muted hover:text-ink"
                              : "border-win/40 bg-win/10 text-win"
                          }`}
                        >
                          {p.sub ? "6TH SUB" : "TITULAR"}
                        </button>
                      </td>
                      {STAT_COLS.map((sc) => (
                        <td key={sc.key}>
                          <input
                            type="number"
                            min={40}
                            max={99}
                            value={p[sc.key] ?? 75}
                            onChange={(e) =>
                              updatePlayerStat(currentTeam, idx, sc.key, Number(e.target.value))
                            }
                            className="w-12 rounded border border-line bg-canvas px-1.5 py-1 text-right font-mono text-xs text-ink focus:border-vct"
                          />
                        </td>
                      ))}
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

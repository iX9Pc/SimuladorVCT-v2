import {
  ArrowRight,
  Check,
  FileJson,
  RotateCcw,
  Search,
  ShieldCheck,
  Upload,
  UserPlus,
  Users
} from "lucide-react";
import { useMemo, useState } from "react";
import { AgentIcon } from "../../components/AgentIcon.tsx";
import { RoleIcon } from "../../components/RoleIcon.tsx";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import { buildRealProCatalog } from "../../core/index.ts";
import type { Region, RoleName } from "../../core/index.ts";
import { useDbStore } from "../../stores/useDbStore.ts";
import { useLegendStore } from "../../stores/useLegendStore.ts";
import {
  LEGEND_COUNTRIES,
  LEGEND_ROLES,
  LEGEND_STAT_META,
  OPEN_CIRCUIT_CLUBS,
  SCOUTING_ORIGINS,
  SUBREGIONS,
  TERRITORY_LABELS
} from "./constants.ts";
import {
  calcLegendOvr,
  checkResidencyCompliance,
  cloneDbRosterIsolated,
  computeInitialLegendStats
} from "./legendHelpers.ts";
import { computeInitialPotRange } from "./legendPot.ts";
import type { LegendClubTier, ScoutingOriginId } from "./types.ts";

interface LegendCreatorProps {
  onTriggerImport: () => void;
}

type CreatorMode = "custom" | "real_pro";
type RealScopeFilter = "ALL" | Region | "FREE_AGENT";
type RealRoleFilter = "ALL" | RoleName;
type RealSortKey = "ovr" | "pot" | "age" | "name";

const REGIONS_ORDER: Region[] = ["AMERICAS", "EMEA", "PACIFIC", "CHINA"];
const AGES = [17, 18, 19, 20, 21, 22] as const;

function tierLabel(tier: LegendClubTier): string {
  if (tier === "GAME_CHANGERS") return "Game Changers";
  if (tier === "VISITOR_CN") return "Visitor VCT CN";
  if (tier === "PARTNER") return "Partner VCT";
  return "Circuito Abierto";
}

export function LegendCreator({ onTriggerImport }: LegendCreatorProps) {
  const startCareer = useLegendStore((s) => s.startCareer);
  const startRealPlayerCareer = useLegendStore((s) => s.startRealPlayerCareer);
  const dbTeams = useDbStore((s) => s.teams);
  const dbCoaches = useDbStore((s) => s.coaches);
  const dbMeta = useDbStore((s) => s.teamMeta);

  const [creatorMode, setCreatorMode] = useState<CreatorMode>("custom");

  // Custom career state
  const [step, setStep] = useState<1 | 2>(1);
  const [username, setUsername] = useState("Valkor");
  const [countryCode, setCountryCode] = useState("PE");
  const [age, setAge] = useState<number>(17);
  const [role, setRole] = useState<RoleName>("Duelista");
  const [scoutingOrigin, setScoutingOrigin] = useState<ScoutingOriginId>("viral_radiant");
  const [clubRegionFilter, setClubRegionFilter] = useState<Region | "MY_REGION" | "ALL">(
    "MY_REGION"
  );
  const [selectedClub, setSelectedClub] = useState<string>("");

  // Real pro explorer state
  const [realQuery, setRealQuery] = useState("");
  const [realScope, setRealScope] = useState<RealScopeFilter>("ALL");
  const [realRole, setRealRole] = useState<RealRoleFilter>("ALL");
  const [realSort, setRealSort] = useState<RealSortKey>("ovr");
  const [selectedRealId, setSelectedRealId] = useState<string>("");

  const country = useMemo(
    () => LEGEND_COUNTRIES.find((c) => c.code === countryCode) || LEGEND_COUNTRIES[0],
    [countryCode]
  );
  const subregion = SUBREGIONS[country.subregionId];

  const preview = useMemo(
    () => computeInitialLegendStats(role, country.subregionId, age),
    [role, country.subregionId, age]
  );

  const potPreview = useMemo(
    () =>
      computeInitialPotRange({
        potTrue: preview.pot,
        ovr: preview.ovr,
        age,
        seasonsPlayed: 0,
        privateCoachLevel: 0,
        seedKey: `${username.trim() || "Leyenda"}|${country.code}|${preview.pot}`
      }),
    [preview.pot, preview.ovr, age, username, country.code]
  );

  const filteredClubs = useMemo(() => {
    const sorted = [...OPEN_CIRCUIT_CLUBS].sort((a, b) => {
      const aSameSub =
        a.subregionId === country.subregionId ? 2 : a.territory === country.territory ? 1 : 0;
      const bSameSub =
        b.subregionId === country.subregionId ? 2 : b.territory === country.territory ? 1 : 0;
      if (aSameSub !== bSameSub) return bSameSub - aSameSub;
      return b.trainingQuality - a.trainingQuality;
    });

    if (clubRegionFilter === "MY_REGION") {
      return sorted.filter((c) => c.territory === country.territory);
    }
    if (clubRegionFilter === "ALL") return sorted;
    return sorted.filter((c) => c.territory === clubRegionFilter);
  }, [clubRegionFilter, country.subregionId, country.territory]);

  const effectiveSelectedClub = useMemo(() => {
    const exists = filteredClubs.find((c) => c.name === selectedClub);
    if (exists) return exists;
    const anyMatch = OPEN_CIRCUIT_CLUBS.find((c) => c.name === selectedClub);
    if (anyMatch) return anyMatch;
    return filteredClubs[0] || OPEN_CIRCUIT_CLUBS[0];
  }, [filteredClubs, selectedClub]);

  const trimmedName = username.trim();
  const isNameValid = trimmedName.length >= 2 && trimmedName.length <= 16;

  const selectedResidency = useMemo(
    () =>
      checkResidencyCompliance(
        country.territory,
        effectiveSelectedClub.territory,
        effectiveSelectedClub.baseImports
      ),
    [country.territory, effectiveSelectedClub.territory, effectiveSelectedClub.baseImports]
  );

  // Real pro catalog
  const realCatalog = useMemo(
    () => buildRealProCatalog(dbTeams, dbMeta),
    [dbTeams, dbMeta]
  );

  const freeAgentCount = useMemo(
    () => realCatalog.filter((p) => p.source === "free_agent").length,
    [realCatalog]
  );

  const filteredRealPros = useMemo(() => {
    const q = realQuery.trim().toLowerCase();
    const list = realCatalog.filter((p) => {
      if (realScope === "FREE_AGENT" && p.source !== "free_agent") return false;
      if (realScope !== "ALL" && realScope !== "FREE_AGENT") {
        const clubReg = p.clubName ? dbMeta[p.clubName]?.reg : p.territory;
        if (clubReg !== realScope && p.territory !== realScope) return false;
      }
      if (realRole !== "ALL" && p.primaryRole !== realRole) return false;
      if (q) {
        const inName = p.n.toLowerCase().includes(q);
        const inClub = (p.clubName || "agente libre").toLowerCase().includes(q);
        const inRole = p.r.toLowerCase().includes(q);
        if (!inName && !inClub && !inRole) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (realSort === "pot") return b.pot - a.pot || b.ovr - a.ovr || a.n.localeCompare(b.n);
      if (realSort === "age") return a.age - b.age || b.ovr - a.ovr;
      if (realSort === "name") return a.n.localeCompare(b.n);
      return b.ovr - a.ovr || b.pot - a.pot || a.n.localeCompare(b.n);
    });
  }, [realCatalog, realScope, realRole, realQuery, realSort, dbMeta]);

  const selectedRealPro = useMemo(() => {
    if (!filteredRealPros.length) return null;
    return (
      filteredRealPros.find((p) => p.playerId === selectedRealId) ||
      realCatalog.find((p) => p.playerId === selectedRealId) ||
      filteredRealPros[0]
    );
  }, [filteredRealPros, realCatalog, selectedRealId]);

  const selectedRealCountry = useMemo(() => {
    if (!selectedRealPro) return LEGEND_COUNTRIES[0];
    return (
      LEGEND_COUNTRIES.find((c) => c.code === selectedRealPro.countryCode) ||
      LEGEND_COUNTRIES.find((c) => c.territory === selectedRealPro.territory) ||
      LEGEND_COUNTRIES[0]
    );
  }, [selectedRealPro]);

  const selectedRealTeammates = useMemo(() => {
    if (!selectedRealPro || selectedRealPro.source !== "partner" || !selectedRealPro.clubName) {
      return [];
    }
    const raw = dbTeams[selectedRealPro.clubName] || [];
    const clubReg = dbMeta[selectedRealPro.clubName]?.reg || selectedRealPro.territory;
    return cloneDbRosterIsolated(raw, clubReg, selectedRealPro.n, selectedRealPro.playerId);
  }, [selectedRealPro, dbTeams, dbMeta]);

  const selectedRealPotPreview = useMemo(() => {
    if (!selectedRealPro) return null;
    const reveal = selectedRealPro.age >= 21 || selectedRealPro.ovr >= 86;
    return computeInitialPotRange({
      potTrue: selectedRealPro.pot,
      ovr: selectedRealPro.ovr,
      age: selectedRealPro.age,
      seasonsPlayed: reveal ? 1 : 0,
      privateCoachLevel: 0,
      seedKey: `${selectedRealPro.playerId}|${selectedRealPro.countryCode}|${selectedRealPro.pot}`,
      forceReveal: reveal
    });
  }, [selectedRealPro]);

  const handleLaunchCustom = () => {
    if (!isNameValid || !selectedResidency.ok) return;
    startCareer({
      username: trimmedName,
      countryCode: country.code,
      age,
      role,
      scoutingOrigin,
      startingClubName: effectiveSelectedClub.name
    });
  };

  const handleLaunchRealPro = () => {
    if (!selectedRealPro) return;
    startRealPlayerCareer(selectedRealPro.playerId);
  };

  const resetRealFilters = () => {
    setRealQuery("");
    setRealScope("ALL");
    setRealRole("ALL");
    setRealSort("ovr");
  };

  return (
    <div className="space-y-6">
      {/* Header & Top Dual-Mode Switcher */}
      <div className="flex flex-col gap-4 border-b border-line pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5">
          <p className="font-mono text-xs text-ink-muted">
            Modo Leyenda · Temporada VCT 2027 ·{" "}
            {creatorMode === "custom"
              ? "Camino Ranked → Open Qualifiers → Masters → Champions"
              : "Carrera Oficial con Jugadores Reales VCT & Agentes Libres"}
          </p>
          <h1 className="font-display-vct text-3xl sm:text-4xl font-bold tracking-wide text-ink text-balance">
            {creatorMode === "custom"
              ? "Crea tu Carrera Profesional"
              : "Toma el Control de un Pro Real"}
          </h1>
          <p className="max-w-2xl text-sm text-ink-secondary">
            {creatorMode === "custom"
              ? "Define tu identidad competitiva, el ADN estadístico de tu subregión y elige el proyecto independiente con el que darás el salto desde Ranked al ecosistema abierto 2027."
              : "Elige entre los profesionales oficiales de las 4 ligas Partner o los agentes libres del mercado. Mantiene sus stats, edad, compañeros y debuta directamente en Kickoff LAN."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center rounded-lg border border-line bg-surface p-1">
            <button
              type="button"
              onClick={() => setCreatorMode("custom")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                creatorMode === "custom"
                  ? "bg-elevated text-ink"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Crear Mi Propio Jugador</span>
            </button>
            <button
              type="button"
              onClick={() => setCreatorMode("real_pro")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                creatorMode === "real_pro"
                  ? "bg-elevated text-ink"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Empezar con Jugador Real ({realCatalog.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onTriggerImport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-elevated transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5 text-ink-secondary" />
            <span>Cargar Partida</span>
          </button>
        </div>
      </div>

      {creatorMode === "real_pro" ? (
        /* REAL PRO EXPLORER (7-col list + 5-col dossier) */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Left 7 cols: Search, Filters & High-Density Table */}
          <div className="lg:col-span-7 space-y-3">
            {/* Search & Filters Toolbar */}
            <div className="rounded-lg border border-line bg-surface p-3.5 space-y-3">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                <div className="relative sm:col-span-6">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                  <input
                    type="text"
                    value={realQuery}
                    onChange={(e) => setRealQuery(e.target.value)}
                    placeholder="Buscar por tag o club (ej. aspas, OXY, Demon1...)"
                    className="w-full rounded-lg border border-line-strong bg-canvas pl-8.5 pr-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:border-vct focus:outline-none"
                  />
                </div>

                <select
                  value={realRole}
                  onChange={(e) => setRealRole(e.target.value as RealRoleFilter)}
                  aria-label="Filtrar por rol"
                  className="sm:col-span-3 rounded-lg border border-line-strong bg-canvas px-2.5 py-2 text-xs font-medium text-ink focus:border-vct focus:outline-none cursor-pointer"
                >
                  <option value="ALL">Todos los roles</option>
                  <option value="Duelista">Duelista</option>
                  <option value="Iniciador">Iniciador</option>
                  <option value="Controlador">Controlador</option>
                  <option value="Centinela">Centinela</option>
                  <option value="Flex">Flex</option>
                </select>

                <select
                  value={realSort}
                  onChange={(e) => setRealSort(e.target.value as RealSortKey)}
                  aria-label="Ordenar jugadores"
                  className="sm:col-span-3 rounded-lg border border-line-strong bg-canvas px-2.5 py-2 text-xs font-medium text-ink focus:border-vct focus:outline-none cursor-pointer"
                >
                  <option value="ovr">Orden: OVR ↓</option>
                  <option value="pot">Orden: POT ↓</option>
                  <option value="age">Orden: Edad ↑</option>
                  <option value="name">Orden: A–Z</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      { id: "ALL", label: `Todos (${realCatalog.length})` },
                      { id: "AMERICAS", label: "Americas" },
                      { id: "EMEA", label: "EMEA" },
                      { id: "PACIFIC", label: "Pacific" },
                      { id: "CHINA", label: "China" },
                      { id: "FREE_AGENT", label: `Agentes Libres (${freeAgentCount})` }
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setRealScope(f.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        realScope === f.id
                          ? "bg-elevated text-ink"
                          : "text-ink-muted hover:text-ink"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                  {filteredRealPros.length} resultado{filteredRealPros.length === 1 ? "" : "s"}
                </span>
              </div>
            </div>

            {/* Table */}
            <div className="rounded-lg border border-line bg-surface overflow-hidden">
              {filteredRealPros.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
                  <p className="text-sm font-medium text-ink">
                    Ningún profesional coincide con estos filtros.
                  </p>
                  <button
                    type="button"
                    onClick={resetRealFilters}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:bg-elevated transition-colors cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Restablecer filtros</span>
                  </button>
                </div>
              ) : (
                <div className="max-h-[560px] overflow-y-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 z-10 border-b border-line bg-canvas text-[11px] font-mono uppercase text-ink-muted">
                      <tr>
                        <th className="py-2.5 pl-4 pr-2 font-medium">Jugador</th>
                        <th className="px-2 py-2.5 font-medium">Club / Estado</th>
                        <th className="px-2 py-2.5 font-medium">Rol</th>
                        <th className="px-2 py-2.5 text-right font-medium">Edad</th>
                        <th className="px-2 py-2.5 text-right font-medium">OVR</th>
                        <th className="py-2.5 pl-2 pr-4 text-right font-medium">POT</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line text-xs">
                      {filteredRealPros.map((pro) => {
                        const active = selectedRealPro?.playerId === pro.playerId;
                        const cObj = LEGEND_COUNTRIES.find((c) => c.code === pro.countryCode);
                        const potReveal = pro.age >= 21 || pro.ovr >= 86;
                        return (
                          <tr
                            key={pro.playerId}
                            onClick={() => setSelectedRealId(pro.playerId)}
                            className={`transition-colors cursor-pointer ${
                              active ? "bg-elevated" : "hover:bg-elevated/45"
                            }`}
                          >
                            <td className="py-2.5 pl-4 pr-2 font-medium text-ink">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-sm leading-none shrink-0">
                                  {cObj?.flag || "🌐"}
                                </span>
                                <span className="font-semibold truncate">{pro.n}</span>
                                {pro.isSixthMan && (
                                  <span className="font-mono text-[10px] text-ink-muted whitespace-nowrap">
                                    · 6º
                                  </span>
                                )}
                                {active && <Check className="h-3.5 w-3.5 text-vct shrink-0" />}
                              </div>
                            </td>
                            <td className="px-2 py-2.5">
                              {pro.source === "partner" && pro.clubName ? (
                                <div className="flex items-center gap-2 min-w-0">
                                  <TeamLogo teamName={pro.clubName} className="h-5 w-5 shrink-0" />
                                  <span className="truncate text-ink-secondary">{pro.clubName}</span>
                                </div>
                              ) : (
                                <span className="font-mono text-[11px] text-cyan-tac">
                                  Agente Libre · {TERRITORY_LABELS[pro.territory]}
                                </span>
                              )}
                            </td>
                            <td className="px-2 py-2.5 text-ink-secondary">
                              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                                <RoleIcon roleStr={pro.r} className="h-3.5 w-3.5" />
                                <span>{pro.primaryRole}</span>
                              </span>
                            </td>
                            <td className="px-2 py-2.5 text-right font-mono tabular-nums text-ink-secondary">
                              {pro.age}
                            </td>
                            <td className="px-2 py-2.5 text-right font-mono tabular-nums font-bold text-ink">
                              {pro.ovr}
                            </td>
                            <td className="py-2.5 pl-2 pr-4 text-right font-mono tabular-nums text-cyan-tac">
                              {potReveal ? pro.pot : `${Math.max(pro.ovr, pro.pot - 3)}–${Math.min(99, pro.pot + 2)}?`}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Right 5 cols: Live Pro Dossier */}
          <div className="lg:col-span-5 space-y-5 rounded-lg border border-line bg-surface p-5 sm:p-6">
            {selectedRealPro && selectedRealPotPreview ? (
              <>
                <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
                  <div className="space-y-1 min-w-0">
                    <div className="font-mono text-[11px] text-ink-muted">
                      {selectedRealPro.source === "partner"
                        ? `Pro Partner VCT · ${selectedRealPro.clubName}`
                        : "Agente Libre VCT · Disponible"}
                    </div>
                    <div className="flex items-center gap-2.5">
                      {selectedRealPro.clubName ? (
                        <TeamLogo
                          teamName={selectedRealPro.clubName}
                          className="h-8 w-8 shrink-0"
                        />
                      ) : (
                        <RoleIcon roleStr={selectedRealPro.r} className="h-6 w-6 shrink-0" />
                      )}
                      <h2 className="font-display-vct text-3xl font-bold tracking-wide text-ink truncate">
                        {selectedRealPro.n}
                      </h2>
                    </div>
                    <div className="font-mono text-xs text-ink-secondary">
                      {selectedRealCountry.flag} {selectedRealCountry.name} · {selectedRealPro.r} ·{" "}
                      {selectedRealPro.age} años
                      {selectedRealPro.isSixthMan ? " · 6º Hombre" : ""}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-right font-mono tabular-nums shrink-0">
                    <div>
                      <div className="text-[10px] text-ink-muted">OVR</div>
                      <div className="text-2xl font-bold text-ink">{selectedRealPro.ovr}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-ink-muted">
                        {selectedRealPotPreview.potRevealed ? "POT" : "POT (EST.)"}
                      </div>
                      <div className="text-2xl font-bold text-cyan-tac">
                        {selectedRealPotPreview.potRevealed
                          ? selectedRealPro.pot
                          : `${selectedRealPotPreview.potEstMin}–${selectedRealPotPreview.potEstMax}?`}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Debut Context Strip */}
                <div className="flex items-center justify-between gap-3 rounded-md bg-canvas px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2 text-ink min-w-0">
                    <ShieldCheck className="h-4 w-4 text-win shrink-0" />
                    <span className="font-mono font-semibold truncate">
                      {selectedRealPro.source === "partner"
                        ? `Debut directo: VCT ${TERRITORY_LABELS[dbMeta[selectedRealPro.clubName!]?.reg || selectedRealPro.territory]} Kickoff LAN`
                        : "Pre-Kickoff: 3–5 ofertas inmediatas sobre la mesa"}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-ink-muted whitespace-nowrap shrink-0">
                    {selectedRealPro.source === "partner" ? "OQ omitidos" : "Elige destino"}
                  </span>
                </div>

                {/* 8 Attributes */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-ink-muted">
                    <span>Atributos reales VCT 2027</span>
                    <span className="font-mono">Base</span>
                  </div>
                  <div className="space-y-1.5">
                    {LEGEND_STAT_META.map((stat) => {
                      const val = selectedRealPro[stat.key];
                      const pct = Math.min(100, Math.max(20, Math.round(((val - 45) / 55) * 100)));
                      return (
                        <div key={stat.key} className="grid grid-cols-12 items-center gap-2 text-xs">
                          <div className="col-span-4 flex items-center gap-1.5 min-w-0">
                            <span className="font-mono font-bold text-ink w-8 shrink-0">
                              {stat.short}
                            </span>
                            <span className="truncate text-ink-secondary">{stat.label}</span>
                          </div>
                          <div className="col-span-6">
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-canvas">
                              <div
                                className={`h-full rounded-full ${
                                  val >= 88
                                    ? "bg-win"
                                    : val >= 78
                                      ? "bg-cyan-tac"
                                      : "bg-ink-muted"
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                          <div className="col-span-2 text-right font-mono tabular-nums font-bold text-ink">
                            {val}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Agents */}
                <div className="border-t border-line pt-3.5 text-xs">
                  <div className="text-ink-muted mb-1.5">Pool de agentes de confort:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedRealPro.agentPool.slice(0, 6).map((ag) => (
                      <span
                        key={ag}
                        className="inline-flex items-center gap-1.5 rounded-md border border-line bg-canvas px-2 py-1 font-mono text-[11px] text-ink-secondary"
                      >
                        <AgentIcon agent={ag} size={18} />
                        <span>{ag}</span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Real Teammates or Free Agent summary */}
                <div className="border-t border-line pt-3.5 text-xs space-y-2">
                  {selectedRealPro.source === "partner" && selectedRealPro.clubName ? (
                    <>
                      <div className="flex items-center justify-between text-ink-muted">
                        <span>Compañeros reales en {selectedRealPro.clubName}</span>
                        <span className="font-mono text-[11px]">
                          DT {dbCoaches[selectedRealPro.clubName]?.n || "Head Coach"}
                        </span>
                      </div>
                      <div className="divide-y divide-line rounded-md border border-line bg-canvas">
                        {selectedRealTeammates.map((tm) => (
                          <div
                            key={tm.id || tm.n}
                            className="flex items-center justify-between px-3 py-1.5"
                          >
                            <span className="font-medium text-ink">
                              {tm.n}
                              {tm.sub === 1 && (
                                <span className="ml-1.5 font-mono text-[10px] text-ink-muted">
                                  · 6º Hombre
                                </span>
                              )}
                            </span>
                            <span className="font-mono text-[11px] text-ink-secondary tabular-nums">
                              {tm.r} · OVR {calcLegendOvr(tm)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div className="rounded-md border border-line bg-canvas p-3 text-ink-secondary leading-relaxed">
                      Arrancarás sin club antes de Kickoff con{" "}
                      <strong className="text-ink">3 a 5 ofertas reales calibradas</strong> a tu
                      nivel. Si firmas con un club Partner debutarás directamente en{" "}
                      <strong className="text-ink">VCT Kickoff LAN</strong>; si eliges un proyecto
                      Open empezarás en <strong className="text-ink">Open Qualifier #1</strong>.
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleLaunchRealPro}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-vct px-4 py-3 text-sm font-semibold text-white hover:bg-vct-hover transition-colors cursor-pointer"
                >
                  <span>Comenzar Carrera con {selectedRealPro.n}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <div className="flex items-center gap-2 pt-1 text-[11px] text-ink-muted border-t border-line">
                  <FileJson className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Sin clones en la liga · Progresión orgánica hasta tu techo POT · Récords VCT activos.
                  </span>
                </div>
              </>
            ) : (
              <p className="text-xs text-ink-muted">Selecciona un profesional de la lista.</p>
            )}
          </div>
        </div>
      ) : (
        /* CUSTOM PLAYER CREATION FLOW (Existing 2-step flow preserved cleanly) */
        <div className="space-y-5">
          <div className="flex justify-end">
            <div className="inline-flex items-center rounded-lg border border-line bg-surface p-1">
              <button
                type="button"
                onClick={() => setStep(1)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  step === 1
                    ? "bg-elevated text-ink"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                1. Identidad y Ranked
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isNameValid) setStep(2);
                }}
                disabled={!isNameValid}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer disabled:opacity-40 ${
                  step === 2
                    ? "bg-elevated text-ink"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                2. Proyecto Inicial
              </button>
            </div>
          </div>

          {step === 1 ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              {/* Left Column: Identity Inputs */}
              <div className="lg:col-span-7 space-y-6 rounded-lg border border-line bg-surface p-5 sm:p-6">
                {/* Username & Age */}
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-12">
                  <div className="sm:col-span-7 space-y-2">
                    <label
                      htmlFor="legend-username"
                      className="block text-xs font-medium text-ink-secondary"
                    >
                      Username / Tag competitivo (2–16 caracteres)
                    </label>
                    <input
                      id="legend-username"
                      type="text"
                      maxLength={16}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Ej. Valkor, Kiro, Nexa..."
                      className="w-full rounded-lg border border-line-strong bg-canvas px-3.5 py-2.5 font-mono text-sm font-semibold text-ink placeholder:text-ink-muted focus:border-vct focus:outline-none"
                    />
                    {!isNameValid && (
                      <p className="text-xs text-loss">
                        Ingresa entre 2 y 16 caracteres para registrar tu ficha VCT.
                      </p>
                    )}
                  </div>

                  <div className="sm:col-span-5 space-y-2">
                    <span className="block text-xs font-medium text-ink-secondary">
                      Edad de debut (mín. 17 años VCT 2027)
                    </span>
                    <div className="grid grid-cols-6 gap-1 rounded-lg border border-line bg-canvas p-1">
                      {AGES.map((a) => (
                        <button
                          key={a}
                          type="button"
                          onClick={() => setAge(a)}
                          className={`rounded-md py-2 font-mono text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                            age === a
                              ? "bg-vct text-white"
                              : "text-ink-secondary hover:bg-elevated hover:text-ink"
                          }`}
                        >
                          {a}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-ink-muted">
                      {age <= 18
                        ? "17–18 años: mayor techo de potencial (POT) y progresión acelerada."
                        : "19–22 años: mayor temple, lectura e inicio más pulido."}
                    </p>
                  </div>
                </div>

                <hr className="border-line" />

                {/* Country & Subregion DNA */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <label
                      htmlFor="legend-country"
                      className="text-xs font-medium text-ink-secondary"
                    >
                      País y Subregión (define tus modificadores +4/+2 y -3/-3)
                    </label>
                    <span className="font-mono text-xs text-ink-muted">
                      {TERRITORY_LABELS[country.territory]} · {subregion.label}
                    </span>
                  </div>

                  <select
                    id="legend-country"
                    value={countryCode}
                    onChange={(e) => {
                      setCountryCode(e.target.value);
                      setSelectedClub("");
                    }}
                    className="w-full rounded-lg border border-line-strong bg-canvas px-3.5 py-2.5 text-sm font-medium text-ink focus:border-vct focus:outline-none cursor-pointer"
                  >
                    {REGIONS_ORDER.map((reg) => {
                      const list = LEGEND_COUNTRIES.filter((c) => c.territory === reg);
                      return (
                        <optgroup key={reg} label={`── ${TERRITORY_LABELS[reg]} ──`}>
                          {list.map((c) => {
                            const sub = SUBREGIONS[c.subregionId];
                            return (
                              <option key={c.code} value={c.code}>
                                {c.flag} {c.name} — {sub.label}
                              </option>
                            );
                          })}
                        </optgroup>
                      );
                    })}
                  </select>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                    <span className="text-ink-secondary">{subregion.tagline}</span>
                    <span className="font-mono tabular-nums text-ink-muted">
                      {LEGEND_STAT_META.filter((m) => (subregion.modifiers[m.key] || 0) !== 0)
                        .sort(
                          (a, b) =>
                            (subregion.modifiers[b.key] || 0) - (subregion.modifiers[a.key] || 0)
                        )
                        .map((m) => {
                          const v = subregion.modifiers[m.key] || 0;
                          return (
                            <span
                              key={m.key}
                              className={`mr-2.5 font-semibold ${v > 0 ? "text-win" : "text-loss"}`}
                            >
                              {v > 0 ? `+${v}` : v} {m.short}
                            </span>
                          );
                        })}
                    </span>
                  </div>
                </div>

                <hr className="border-line" />

                {/* Primary Role */}
                <div className="space-y-3">
                  <span className="block text-xs font-medium text-ink-secondary">
                    Rol Principal
                  </span>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                    {LEGEND_ROLES.map((r) => {
                      const active = role === r.role;
                      return (
                        <button
                          key={r.role}
                          type="button"
                          onClick={() => setRole(r.role)}
                          className={`flex flex-col items-start gap-1.5 rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                            active
                              ? "border-vct bg-vct/10 text-ink"
                              : "border-line bg-canvas text-ink-secondary hover:border-line-strong hover:text-ink"
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <RoleIcon roleStr={r.role} className="h-3.5 w-3.5" />
                            <span className="text-xs font-semibold whitespace-nowrap">{r.role}</span>
                          </div>
                          <span className="text-[11px] leading-snug text-ink-muted line-clamp-2">
                            {r.tagline}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <hr className="border-line" />

                {/* Mini-Evento de Scouting en Ranked */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-ink-secondary">
                      Mini-Evento de Scouting en Ranked (¿Cómo llamaste la atención antes del OQ #1?)
                    </span>
                    <span className="font-mono text-[11px] text-win">
                      Vanguard Check OK · Ascendente 1+ Verificado
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {SCOUTING_ORIGINS.map((origin) => {
                      const active = scoutingOrigin === origin.id;
                      return (
                        <button
                          key={origin.id}
                          type="button"
                          onClick={() => setScoutingOrigin(origin.id)}
                          className={`flex flex-col justify-between gap-2 rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
                            active
                              ? "border-vct bg-vct/10 text-ink"
                              : "border-line bg-canvas text-ink-secondary hover:border-line-strong"
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="text-xs font-semibold text-ink">{origin.title}</div>
                            <p className="text-[11px] leading-relaxed text-ink-muted">
                              {origin.subtitle}
                            </p>
                          </div>
                          <div className="font-mono text-[11px] font-medium text-cyan-tac">
                            {origin.bonusText}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right Column: Live Player Dossier Preview */}
              <div className="lg:col-span-5 space-y-5 rounded-lg border border-line bg-surface p-5 sm:p-6">
                <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
                  <div className="space-y-1 min-w-0">
                    <div className="font-mono text-[11px] text-ink-muted">
                      Ficha Competitiva · {country.flag} {country.name} · {subregion.label}
                    </div>
                    <div className="flex items-center gap-2">
                      <RoleIcon roleStr={role} className="h-5 w-5" />
                      <h2 className="font-display-vct text-3xl font-bold tracking-wide text-ink truncate">
                        {trimmedName || "TuTag"}
                      </h2>
                    </div>
                    <div className="font-mono text-xs text-ink-secondary">
                      {role} · {age} años · Territorio {TERRITORY_LABELS[country.territory]}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-right font-mono tabular-nums shrink-0">
                    <div>
                      <div className="text-[10px] text-ink-muted">OVR</div>
                      <div className="text-2xl font-bold text-ink">{preview.ovr}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-ink-muted">POT (EST.)</div>
                      <div className="text-2xl font-bold text-cyan-tac">
                        {potPreview.potEstMin}–{potPreview.potEstMax}?
                      </div>
                    </div>
                  </div>
                </div>

                {/* Ranked Eligibility Strip */}
                <div className="flex items-center justify-between gap-3 rounded-md bg-canvas px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2 text-ink">
                    <ShieldCheck className="h-4 w-4 text-win shrink-0" />
                    <span className="font-mono font-semibold">{preview.initialRankLabel}</span>
                  </div>
                  <span className="font-mono text-[11px] text-ink-muted whitespace-nowrap">
                    Edad {age}+ OK
                  </span>
                </div>

                {/* Live 8 Attributes Table */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-ink-muted">
                    <span>Atributos iniciales (Rol + Edad + Subregión)</span>
                    <span className="font-mono">Base + Mod</span>
                  </div>
                  <div className="space-y-2">
                    {LEGEND_STAT_META.map((stat) => {
                      const val = preview.stats[stat.key];
                      const mod = subregion.modifiers[stat.key] || 0;
                      const pct = Math.min(100, Math.max(20, Math.round(((val - 45) / 55) * 100)));
                      return (
                        <div key={stat.key} className="grid grid-cols-12 items-center gap-2 text-xs">
                          <div className="col-span-4 flex items-center gap-1.5 min-w-0">
                            <span className="font-mono font-bold text-ink w-8 shrink-0">
                              {stat.short}
                            </span>
                            <span className="truncate text-ink-secondary">{stat.label}</span>
                          </div>
                          <div className="col-span-5">
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-canvas">
                              <div
                                className={`h-full rounded-full ${
                                  val >= 82
                                    ? "bg-win"
                                    : val >= 74
                                      ? "bg-cyan-tac"
                                      : "bg-ink-muted"
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                          <div className="col-span-3 flex items-center justify-end gap-1.5 font-mono tabular-nums">
                            {mod !== 0 && (
                              <span
                                className={`text-[11px] font-semibold ${
                                  mod > 0 ? "text-win" : "text-loss"
                                }`}
                              >
                                {mod > 0 ? `+${mod}` : mod}
                              </span>
                            )}
                            <span className="font-bold text-ink w-6 text-right">{val}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Starting Comfort Agents */}
                <div className="border-t border-line pt-3.5 text-xs">
                  <div className="text-ink-muted mb-1.5">Pool inicial de agentes (confort):</div>
                  <div className="flex flex-wrap gap-1.5">
                    {preview.agentPool.map((ag) => (
                      <span
                        key={ag}
                        className="inline-flex items-center gap-1.5 rounded-md border border-line bg-canvas px-2 py-1 font-mono text-[11px] text-ink-secondary"
                      >
                        <AgentIcon agent={ag} size={18} />
                        <span>{ag}</span>
                      </span>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!isNameValid}
                  onClick={() => setStep(2)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-vct px-4 py-3 text-sm font-semibold text-white hover:bg-vct-hover transition-colors disabled:opacity-40 cursor-pointer"
                >
                  <span>Elegir Proyecto Inicial del Circuito Abierto</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : (
            /* STEP 2: STARTING OPEN CIRCUIT CLUB */
            <div className="space-y-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-0.5">
                  <h2 className="font-display-vct text-2xl font-bold text-ink">
                    Paso 2 · Elige tu Equipo del Circuito Abierto VCT 2027
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    En 2027 las academias oficiales de Partners están prohibidas en Open Qualifiers.
                    Empieza en un proyecto independiente, Game Changers o Visitor CN y cumple la regla
                    de residencia 3/5.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1 rounded-lg border border-line bg-surface p-1">
                  {(
                    [
                      { id: "MY_REGION", label: `Tu Región (${TERRITORY_LABELS[country.territory]})` },
                      { id: "ALL", label: "Todos" },
                      { id: "AMERICAS", label: "Americas" },
                      { id: "EMEA", label: "EMEA" },
                      { id: "PACIFIC", label: "Pacific" },
                      { id: "CHINA", label: "China" }
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setClubRegionFilter(f.id)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        clubRegionFilter === f.id
                          ? "bg-elevated text-ink"
                          : "text-ink-muted hover:text-ink"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
                {/* Club Selection List */}
                <div className="lg:col-span-8 rounded-lg border border-line bg-surface overflow-hidden">
                  <div className="divide-y divide-line">
                    {filteredClubs.map((club) => {
                      const isSelected = effectiveSelectedClub.name === club.name;
                      const res = checkResidencyCompliance(
                        country.territory,
                        club.territory,
                        club.baseImports
                      );
                      const sub = SUBREGIONS[club.subregionId];
                      return (
                        <button
                          key={club.name}
                          type="button"
                          onClick={() => setSelectedClub(club.name)}
                          className={`flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left transition-colors cursor-pointer ${
                            isSelected ? "bg-elevated" : "hover:bg-elevated/50"
                          }`}
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <TeamLogo teamName={club.name} className="h-10 w-10" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-sm text-ink truncate">
                                  {club.name}
                                </span>
                                {isSelected && <Check className="h-3.5 w-3.5 text-vct shrink-0" />}
                              </div>
                              <div className="font-mono text-[11px] text-ink-muted truncate">
                                {tierLabel(club.tier)} · {TERRITORY_LABELS[club.territory]} ({sub.label})
                                {" · "}DT {club.coachName}
                              </div>
                              <div className="text-xs text-ink-secondary line-clamp-1 mt-0.5">
                                {club.desc}
                              </div>
                            </div>
                          </div>

                          <div className="text-right font-mono tabular-nums shrink-0 space-y-0.5">
                            <div className="text-xs font-semibold text-ink">
                              OVR {club.baseOvr} · Entr. {club.trainingQuality.toFixed(1)}/10
                            </div>
                            <div
                              className={`text-[11px] ${
                                !res.ok
                                  ? "text-loss"
                                  : res.isImport
                                    ? "text-warn"
                                    : "text-win"
                              }`}
                            >
                              {res.note}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Confirmation Sidebar */}
                <div className="lg:col-span-4 space-y-4 rounded-lg border border-line bg-surface p-5">
                  <div className="space-y-1 border-b border-line pb-3.5">
                    <div className="font-mono text-[11px] text-ink-muted">Contrato de Debut</div>
                    <div className="flex items-center gap-2.5">
                      <TeamLogo teamName={effectiveSelectedClub.name} className="h-9 w-9" />
                      <div>
                        <div className="font-display-vct text-xl font-bold text-ink">
                          {effectiveSelectedClub.name}
                        </div>
                        <div className="font-mono text-[11px] text-ink-muted">
                          {tierLabel(effectiveSelectedClub.tier)} ·{" "}
                          {TERRITORY_LABELS[effectiveSelectedClub.territory]}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-ink-muted">Jugador</span>
                      <span className="font-mono font-semibold text-ink">
                        {country.flag} {trimmedName} ({age}a · {role})
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-ink-muted">Valoración inicial</span>
                      <span className="font-mono tabular-nums font-semibold text-ink">
                        OVR {preview.ovr} / POT{" "}
                        <span className="text-cyan-tac">
                          {potPreview.potEstMin}–{potPreview.potEstMax}?
                        </span>
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-ink-muted">Inicio de calendario</span>
                      <span className="font-mono font-semibold text-cyan-tac">
                        {effectiveSelectedClub.tier === "VISITOR_CN"
                          ? "VCT Kickoff CN (Visitor)"
                          : "Open Qualifier #1"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-ink-muted">Modelo económico</span>
                      <span className="font-mono text-ink-secondary">
                        {effectiveSelectedClub.tier === "VISITOR_CN"
                          ? "$28,000/año + premios"
                          : "Reparto $100k/$200k/$400k"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-ink-muted">Regla 3/5</span>
                      <span
                        className={`font-mono font-semibold ${
                          selectedResidency.ok ? "text-win" : "text-loss"
                        }`}
                      >
                        {selectedResidency.ok ? "Habilitado" : "Bloqueado"}
                      </span>
                    </div>
                  </div>

                  {!selectedResidency.ok && (
                    <p className="rounded-md bg-loss/10 px-3 py-2 text-xs text-loss">
                      {selectedResidency.note}. Elige un equipo de tu región o con plaza de importado disponible.
                    </p>
                  )}

                  <div className="space-y-2 pt-2">
                    <button
                      type="button"
                      disabled={!isNameValid || !selectedResidency.ok}
                      onClick={handleLaunchCustom}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-vct px-4 py-3 text-sm font-semibold text-white hover:bg-vct-hover transition-colors disabled:opacity-40 cursor-pointer"
                    >
                      <span>Comenzar Carrera Leyenda</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="w-full rounded-lg border border-line bg-canvas px-4 py-2 text-xs font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
                    >
                      Volver a editar jugador
                    </button>
                  </div>

                  <div className="flex items-center gap-2 pt-2 text-[11px] text-ink-muted border-t border-line">
                    <FileJson className="h-3.5 w-3.5 shrink-0" />
                    <span>Partida 100% aislada de la Base de Datos principal y del Modo Manager.</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

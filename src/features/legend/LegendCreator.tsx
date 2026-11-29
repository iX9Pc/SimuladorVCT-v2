import { ArrowRight, Check, FileJson, ShieldCheck, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import { AgentIcon } from "../../components/AgentIcon.tsx";
import { RoleIcon } from "../../components/RoleIcon.tsx";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import type { Region, RoleName } from "../../core/index.ts";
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
import { checkResidencyCompliance, computeInitialLegendStats } from "./legendHelpers.ts";
import { computeInitialPotRange } from "./legendPot.ts";
import type { LegendClubTier, ScoutingOriginId } from "./types.ts";

interface LegendCreatorProps {
  onTriggerImport: () => void;
}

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
      const aSameSub = a.subregionId === country.subregionId ? 2 : a.territory === country.territory ? 1 : 0;
      const bSameSub = b.subregionId === country.subregionId ? 2 : b.territory === country.territory ? 1 : 0;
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

  const handleLaunch = () => {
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

  return (
    <div className="space-y-6">
      {/* Header & Stepper */}
      <div className="flex flex-col gap-4 border-b border-line pb-5 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <p className="font-mono text-xs text-ink-muted">
            Modo Leyenda · Temporada VCT 2027 · Camino Ranked → Open Qualifiers → Masters → Champions
          </p>
          <h1 className="font-display-vct text-3xl sm:text-4xl font-bold tracking-wide text-ink text-balance">
            Crea tu Carrera Profesional
          </h1>
          <p className="max-w-2xl text-sm text-ink-secondary">
            Define tu identidad competitiva, el ADN estadístico de tu subregión y elige el proyecto
            independiente con el que darás el salto desde Ranked al ecosistema abierto 2027.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                  placeholder="Ej. TenZ, aspas, Keznit..."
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
                        isSelected
                          ? "bg-elevated"
                          : "hover:bg-elevated/50"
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
                      {tierLabel(effectiveSelectedClub.tier)} · {TERRITORY_LABELS[effectiveSelectedClub.territory]}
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
                  onClick={handleLaunch}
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
  );
}

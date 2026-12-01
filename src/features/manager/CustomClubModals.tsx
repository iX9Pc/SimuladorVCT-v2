import {
  ArrowLeft,
  ArrowRight,
  Check,
  ImagePlus,
  RefreshCw,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  X
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
import { RoleIcon } from "../../components/RoleIcon.tsx";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import { getPrimaryRoleFromStr, type Region } from "../../core/index.ts";
import { useDbStore } from "../../stores/useDbStore.ts";
import { useManagerStore } from "../../stores/useManagerStore.ts";
import { useUiStore } from "../../stores/useUiStore.ts";
import { DIFFICULTY_CFG, MARKET_PACE_CFG } from "./constants.ts";
import {
  generateInitialCastoffDraftPool,
  getChallengersRivalsForRegion,
  getCustomClubStartingBudget,
  getInitialChallengersCoaches,
  processClubLogoFile,
  type InitialDraftCandidate
} from "./customClubEngine.ts";
import { calcPlayerOvr, fmtMoney } from "./managerHelpers.ts";
import { MANAGER_COUNTRIES, normalizeManagerProfile } from "./managerProfile.ts";

const PRESET_COLORS = [
  "#10B981",
  "#38BDF8",
  "#F97316",
  "#EF4444",
  "#A855F7",
  "#EAB308",
  "#EC4899",
  "#22D3EE"
];

const REGIONS: Array<{ id: Region; label: string; sub: string }> = [
  { id: "AMERICAS", label: "AMERICAS", sub: "NA · LATAM · Brasil" },
  { id: "EMEA", label: "EMEA", sub: "Europa · Turquía · MENA" },
  { id: "PACIFIC", label: "PACIFIC", sub: "Corea · Japón · SEA · OCE" },
  { id: "CHINA", label: "CHINA", sub: "Circuito CN · Visitors" }
];

function LogoBadgePreview({
  logoDataUrl,
  code,
  color,
  sizeClass = "h-12 w-12"
}: {
  logoDataUrl?: string;
  code: string;
  color: string;
  sizeClass?: string;
}) {
  if (logoDataUrl) {
    return (
      <img
        src={logoDataUrl}
        alt={code}
        className={`${sizeClass} shrink-0 object-contain rounded`}
      />
    );
  }
  return (
    <span
      style={{ borderColor: color }}
      className={`inline-flex ${sizeClass} shrink-0 items-center justify-center rounded-md border-2 bg-elevated font-display-vct text-sm font-bold tracking-wider text-ink select-none`}
    >
      {(code || "CLB").slice(0, 4)}
    </span>
  );
}

/* ============================================================================
 * 1. ASISTENTE DE FUNDACIÓN DE CLUB PROPIO (3 PASOS)
 * ========================================================================== */

interface CustomClubWizardModalProps {
  onClose: () => void;
}

export function CustomClubWizardModal({ onClose }: CustomClubWizardModalProps) {
  const dbTeams = useDbStore((s) => s.teams);
  const dbTeamMeta = useDbStore((s) => s.teamMeta);
  const setupSettings = useManagerStore((s) => s.setupSettings);
  const setupProfile = useManagerStore((s) => s.setupProfile);
  const startCustomClubCareer = useManagerStore((s) => s.startCustomClubCareer);
  const notify = useUiStore((s) => s.notify);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Identity & Region & PNG Logo
  const [clubName, setClubName] = useState("Valkyrie Esports");
  const [clubCode, setClubCode] = useState("VLK");
  const [clubColor, setClubColor] = useState("#10B981");
  const [region, setRegion] = useState<Region>("AMERICAS");
  const [logoDataUrl, setLogoDataUrl] = useState<string | undefined>(undefined);
  const [logoMetaText, setLogoMetaText] = useState<string>("");
  const [logoError, setLogoError] = useState<string>("");
  const [dragActive, setDragActive] = useState(false);

  // Step 2: Initial Castoff Draft
  const [draftSeedSalt, setDraftSeedSalt] = useState(1);
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [originFilter, setOriginFilter] = useState<
    "ALL" | "academy_discard" | "bench_unplayed" | "free_agent"
  >("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Step 3: Coach & Manager Profile
  const [coachIdx, setCoachIdx] = useState(0);
  const normInitProfile = normalizeManagerProfile(setupProfile);
  const [mgrName, setMgrName] = useState(normInitProfile.name);
  const [mgrCountry, setMgrCountry] = useState(normInitProfile.countryCode);
  const [submitErr, setSubmitErr] = useState("");

  const startBudget = getCustomClubStartingBudget(setupSettings.difficulty);
  const diffCfg = DIFFICULTY_CFG[setupSettings.difficulty] || DIFFICULTY_CFG.normal;
  const mktCfg = MARKET_PACE_CFG[setupSettings.marketPace] || MARKET_PACE_CFG.normal;

  const regionalRivals = useMemo(() => getChallengersRivalsForRegion(region), [region]);
  const regionalVctClubs = useMemo(
    () => Object.keys(dbTeams).filter((t) => dbTeamMeta[t]?.reg === region).slice(0, 6),
    [dbTeams, dbTeamMeta, region]
  );

  const draftPool = useMemo(
    () =>
      generateInitialCastoffDraftPool(
        region,
        dbTeams,
        dbTeamMeta,
        setupSettings.difficulty,
        draftSeedSalt
      ),
    [region, dbTeams, dbTeamMeta, setupSettings.difficulty, draftSeedSalt]
  );

  const coaches = useMemo(() => getInitialChallengersCoaches(region), [region]);
  const chosenCoach = coaches[coachIdx] || coaches[0];

  const selectedCandidates = useMemo(
    () =>
      selectedIds
        .map((id) => draftPool.find((c) => c.id === id))
        .filter((c): c is InitialDraftCandidate => Boolean(c)),
    [selectedIds, draftPool]
  );

  const playersSpend = selectedCandidates.reduce((s, c) => s + c.signingFee, 0);
  const coachFee = chosenCoach?.fee || 14000;
  const totalSpend = playersSpend + coachFee;
  const remainingCash = startBudget - totalSpend;
  const weeklyPayroll = selectedCandidates.reduce((s, c) => s + (c.player.salary || 2000), 0);
  const challengersCap = 17500;

  const roleCoverage = useMemo(() => {
    const roles = new Set(selectedCandidates.map((c) => getPrimaryRoleFromStr(c.player.r)));
    return {
      Duelista: roles.has("Duelista"),
      Iniciador: roles.has("Iniciador"),
      Controlador: roles.has("Controlador"),
      Centinela: roles.has("Centinela")
    };
  }, [selectedCandidates]);

  const handleRegionChange = (nextReg: Region) => {
    setRegion(nextReg);
    setSelectedIds([]);
    setCoachIdx(0);
  };

  const handleLogoFile = async (file: File | undefined) => {
    if (!file) return;
    setLogoError("");
    const res = await processClubLogoFile(file);
    if (!res.ok) {
      setLogoError(res.error);
      return;
    }
    setLogoDataUrl(res.dataUrl);
    setLogoMetaText(`${res.width}×${res.height}px · ${(res.bytes / 1024).toFixed(1)} KB`);
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    void handleLogoFile(f);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const f = e.dataTransfer.files?.[0];
    void handleLogoFile(f);
  };

  const toggleDraftCandidate = (cand: InitialDraftCandidate) => {
    if (selectedIds.includes(cand.id)) {
      setSelectedIds((prev) => prev.filter((id) => id !== cand.id));
      return;
    }
    if (selectedIds.length >= 6) {
      notify("Máximo 6 jugadores en el Draft inicial (5 titulares + 1 suplente).", "warn");
      return;
    }
    if (startBudget - (playersSpend + cand.signingFee + coachFee) < 15000) {
      notify("Reserva al menos $15,000 en caja para arrancar la temporada con estabilidad.", "warn");
      return;
    }
    setSelectedIds((prev) => [...prev, cand.id]);
  };

  const autoFillBalancedFive = () => {
    const needed: Array<"Duelista" | "Iniciador" | "Controlador" | "Centinela"> = [
      "Duelista",
      "Iniciador",
      "Controlador",
      "Centinela"
    ];
    const picked: InitialDraftCandidate[] = [];
    let spent = 0;

    for (const role of needed) {
      const best = draftPool
        .filter(
          (c) =>
            !picked.some((p) => p.id === c.id) &&
            getPrimaryRoleFromStr(c.player.r) === role &&
            startBudget - (spent + c.signingFee + coachFee) >= 25000
        )
        .sort((a, b) => b.potMax + calcPlayerOvr(b.player) - (a.potMax + calcPlayerOvr(a.player)))[0];
      if (best) {
        picked.push(best);
        spent += best.signingFee;
      }
    }

    // 5th slot: Flex or second Initiator/Duelist
    const fifth = draftPool
      .filter(
        (c) =>
          !picked.some((p) => p.id === c.id) &&
          startBudget - (spent + c.signingFee + coachFee) >= 25000
      )
      .sort((a, b) => b.potMax + calcPlayerOvr(b.player) - (a.potMax + calcPlayerOvr(a.player)))[0];
    if (fifth) {
      picked.push(fifth);
    }

    setSelectedIds(picked.map((p) => p.id));
  };

  const filteredPool = useMemo(() => {
    return draftPool.filter((c) => {
      if (originFilter !== "ALL" && c.category !== originFilter) return false;
      if (roleFilter !== "ALL" && getPrimaryRoleFromStr(c.player.r) !== roleFilter) return false;
      return true;
    });
  }, [draftPool, originFilter, roleFilter]);

  const cleanCode = clubCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 4);

  const step1Valid = clubName.trim().length >= 2 && cleanCode.length >= 2;
  const step2Valid = selectedCandidates.length >= 5 && remainingCash >= 15000;

  const handleLaunchClub = () => {
    setSubmitErr("");
    try {
      const countryObj =
        MANAGER_COUNTRIES.find((c) => c.code === mgrCountry) || MANAGER_COUNTRIES[0];
      const res = startCustomClubCareer({
        name: clubName,
        code: cleanCode,
        color: clubColor,
        reg: region,
        logoDataUrl,
        players: selectedCandidates.map((c) => c.player),
        coach: chosenCoach,
        signingSpend: totalSpend,
        profileOverride: {
          name: mgrName.trim() || "Manager",
          countryCode: countryObj.code,
          countryName: countryObj.name,
          flag: countryObj.flag
        }
      });
      if (!res.ok) {
        setSubmitErr(res.err);
        notify(res.err, "error");
        return;
      }
      notify(`¡${clubName.trim()} fundado en Challengers ${region}!`, "success");
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Error inesperado al fundar el club.";
      setSubmitErr(msg);
      notify(msg, "error");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Fundar tu propio club en Modo Manager"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-line-strong bg-surface shadow-2xl">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-3 border-b border-line bg-sidebar px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <LogoBadgePreview
              logoDataUrl={logoDataUrl}
              code={cleanCode}
              color={clubColor}
              sizeClass="h-9 w-9"
            />
            <div className="min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                MODO CLUB PROPIO · PASO {step}/3 · CHALLENGERS {region}
              </div>
              <h2 className="font-display-vct text-lg font-bold uppercase tracking-wide text-ink truncate">
                {step === 1
                  ? "1. Identidad, Región y Logo PNG"
                  : step === 2
                    ? "2. Draft Inicial: Descartes de Academias y Libres"
                    : "3. Cuerpo Técnico T2 y Lanzamiento"}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center gap-1.5 font-mono text-[10.5px]">
              {[1, 2, 3].map((s) => (
                <span
                  key={s}
                  className={`px-2 py-0.5 rounded border ${
                    step === s
                      ? "border-vct bg-vct/15 text-vct font-bold"
                      : step > s
                        ? "border-win/40 bg-win/10 text-win"
                        : "border-line bg-elevated text-ink-muted"
                  }`}
                >
                  {s === 1 ? "Identidad" : s === 2 ? "Draft" : "Inicio"}
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-line bg-elevated text-ink-muted hover:text-ink cursor-pointer"
              aria-label="Cerrar asistente"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {step === 1 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Identity & Logo uploader */}
              <div className="lg:col-span-7 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-mono text-[10.5px] uppercase tracking-wider text-ink-muted mb-1">
                      Nombre del Club
                    </label>
                    <input
                      type="text"
                      maxLength={28}
                      value={clubName}
                      onChange={(e) => setClubName(e.target.value)}
                      placeholder="Ej. Nova Gaming, Kova Esports..."
                      className="w-full rounded-md border border-line-strong bg-elevated px-3 py-2 text-sm text-ink focus:border-vct focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10.5px] uppercase tracking-wider text-ink-muted mb-1">
                      Tag (2–4 letras)
                    </label>
                    <input
                      type="text"
                      maxLength={4}
                      value={clubCode}
                      onChange={(e) =>
                        setClubCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))
                      }
                      placeholder="VLK"
                      className="w-full rounded-md border border-line-strong bg-elevated px-3 py-2 font-mono text-sm uppercase tracking-wider text-ink focus:border-vct focus:outline-none"
                    />
                  </div>
                </div>

                {/* Color Picker */}
                <div>
                  <label className="block font-mono text-[10.5px] uppercase tracking-wider text-ink-muted mb-1.5">
                    Color Principal del Club
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {PRESET_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setClubColor(hex)}
                        style={{ backgroundColor: hex }}
                        className={`h-7 w-7 rounded-md border-2 transition-transform cursor-pointer ${
                          clubColor.toUpperCase() === hex.toUpperCase()
                            ? "border-white scale-110"
                            : "border-transparent opacity-80 hover:opacity-100"
                        }`}
                        title={hex}
                      />
                    ))}
                    <label className="inline-flex items-center gap-2 rounded-md border border-line-strong bg-elevated px-2.5 py-1 font-mono text-[11px] text-ink cursor-pointer">
                      <input
                        type="color"
                        value={clubColor}
                        onChange={(e) => setClubColor(e.target.value.toUpperCase())}
                        className="h-4 w-5 bg-transparent cursor-pointer"
                      />
                      <span>{clubColor}</span>
                    </label>
                  </div>
                </div>

                {/* PNG Logo Uploader */}
                <div className="rounded-lg border border-line bg-elevated/40 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink flex items-center gap-1.5">
                        <ImagePlus className="h-3.5 w-3.5 text-cyan-tac" />
                        <span>Logo Personalizado (PNG transparente)</span>
                      </div>
                      <p className="text-[11px] text-ink-muted mt-0.5">
                        Se optimiza automáticamente (≤ 60 KB, fondo transparente intacto) y se guarda dentro de tu carrera y archivos .json. Podrás cambiarlo después.
                      </p>
                    </div>
                    {logoDataUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setLogoDataUrl(undefined);
                          setLogoMetaText("");
                        }}
                        className="inline-flex items-center gap-1 rounded border border-line-strong bg-surface px-2.5 py-1 font-mono text-[10.5px] text-ink-muted hover:text-vct cursor-pointer shrink-0"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Quitar</span>
                      </button>
                    )}
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/webp,image/jpeg"
                    hidden
                    onChange={handleFileInput}
                  />

                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`flex items-center justify-between gap-4 rounded-lg border border-dashed p-3.5 transition-colors cursor-pointer ${
                      dragActive
                        ? "border-cyan-tac bg-cyan-tac/10"
                        : "border-line-strong bg-surface/60 hover:border-cyan-tac/60"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <LogoBadgePreview
                        logoDataUrl={logoDataUrl}
                        code={cleanCode}
                        color={clubColor}
                        sizeClass="h-14 w-14"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-ink">
                          {logoDataUrl
                            ? "Logo PNG cargado · Haz clic para reemplazar"
                            : "Arrastra un PNG aquí o haz clic para subir"}
                        </div>
                        <div className="font-mono text-[10.5px] text-ink-muted mt-0.5">
                          {logoMetaText || "PNG, WEBP o JPG · Máx. 4 MB · Opcional"}
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-elevated px-3 py-1.5 font-mono text-[11px] font-semibold text-ink shrink-0">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Subir PNG</span>
                    </span>
                  </div>

                  {logoError && (
                    <div className="font-mono text-[11px] text-vct">{logoError}</div>
                  )}

                  {/* Multi-context preview strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <div className="flex items-center gap-2.5 rounded border border-line bg-canvas px-3 py-2">
                      <LogoBadgePreview
                        logoDataUrl={logoDataUrl}
                        code={cleanCode}
                        color={clubColor}
                        sizeClass="h-7 w-7"
                      />
                      <div className="min-w-0">
                        <div className="font-mono text-[9.5px] uppercase text-ink-muted">
                          Vista en Tabla / Hub
                        </div>
                        <div
                          className="font-display-vct text-sm font-bold uppercase truncate"
                          style={{ color: clubColor }}
                        >
                          {clubName.trim() || "Tu Club"}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between rounded border border-line bg-canvas px-3 py-2 font-mono text-xs">
                      <div className="flex items-center gap-1.5">
                        <LogoBadgePreview
                          logoDataUrl={logoDataUrl}
                          code={cleanCode}
                          color={clubColor}
                          sizeClass="h-6 w-6"
                        />
                        <b style={{ color: clubColor }}>{cleanCode || "CLB"}</b>
                      </div>
                      <span className="text-ink-muted tabular-nums">13 : 9</span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-ink-muted">
                          {regionalRivals[0]?.code || "RIV"}
                        </span>
                        {regionalRivals[0] && (
                          <TeamLogo teamName={regionalRivals[0].name} className="h-6 w-6" />
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: Region selector + Live Open Qualifiers Rivals Preview */}
              <div className="lg:col-span-5 space-y-3">
                <div>
                  <label className="block font-mono text-[10.5px] uppercase tracking-wider text-ink-muted mb-1.5">
                    Elige tu Región de Inicio (Challengers → VCT)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {REGIONS.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => handleRegionChange(r.id)}
                        className={`rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                          region === r.id
                            ? "border-vct bg-vct/10"
                            : "border-line bg-elevated/50 hover:border-line-strong"
                        }`}
                      >
                        <div className="font-display-vct text-sm font-bold tracking-wide text-ink">
                          {r.label}
                        </div>
                        <div className="font-mono text-[10px] text-ink-muted">{r.sub}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live Challengers Rivals Preview (from Legend Mode Open Qualifiers) */}
                <div className="rounded-lg border border-line bg-elevated/40 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between border-b border-line pb-2">
                    <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-ink">
                      Rivales en Challengers {region} (7)
                    </span>
                    <span className="font-mono text-[10px] text-cyan-tac">
                      Open Qualifiers Leyenda
                    </span>
                  </div>
                  <div className="divide-y divide-line/60">
                    {regionalRivals.map((rv) => (
                      <div
                        key={rv.name}
                        className="flex items-center justify-between gap-2 py-1.5 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <TeamLogo teamName={rv.name} className="h-5 w-5" />
                          <span className="font-medium text-ink truncate">{rv.name}</span>
                          <span className="font-mono text-[10px] text-ink-muted">[{rv.code}]</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 font-mono text-[10.5px] tabular-nums">
                          <span className="text-ink-muted">DT {rv.coachName}</span>
                          <span className="font-semibold text-ink">OVR {rv.baseOvr}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="pt-1.5 border-t border-line font-mono text-[10px] text-ink-muted">
                    Academias VCT {region} en el Draft:{" "}
                    <span className="text-ink">{regionalVctClubs.join(" · ")}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              {/* Top Telemetry Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
                <div className="rounded-lg border border-line bg-elevated/50 px-3 py-2">
                  <div className="font-mono text-[9.5px] uppercase text-ink-muted">Plantilla Draft</div>
                  <div className="font-mono text-base font-bold tabular-nums text-ink">
                    {selectedCandidates.length}/5{" "}
                    <span className="text-[11px] font-normal text-ink-muted">
                      {selectedCandidates.length === 6 ? "(+1 Sup)" : "(máx. 6)"}
                    </span>
                  </div>
                </div>
                <div className="rounded-lg border border-line bg-elevated/50 px-3 py-2">
                  <div className="font-mono text-[9.5px] uppercase text-ink-muted">
                    Caja Restante (inc. DT)
                  </div>
                  <div
                    className={`font-mono text-base font-bold tabular-nums ${
                      remainingCash >= 25000
                        ? "text-win"
                        : remainingCash >= 15000
                          ? "text-warn"
                          : "text-vct"
                    }`}
                  >
                    {fmtMoney(remainingCash)}
                  </div>
                </div>
                <div className="rounded-lg border border-line bg-elevated/50 px-3 py-2">
                  <div className="font-mono text-[9.5px] uppercase text-ink-muted">
                    Nómina Semanal
                  </div>
                  <div
                    className={`font-mono text-base font-bold tabular-nums ${
                      weeklyPayroll <= challengersCap ? "text-ink" : "text-warn"
                    }`}
                  >
                    {fmtMoney(weeklyPayroll)}{" "}
                    <span className="text-[10px] text-ink-muted">/ {fmtMoney(challengersCap)}</span>
                  </div>
                </div>
                <div className="col-span-2 rounded-lg border border-line bg-elevated/50 px-3 py-2 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-mono text-[9.5px] uppercase text-ink-muted">
                      Cobertura de Roles
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mt-0.5 font-mono text-[10.5px]">
                      {(["Duelista", "Iniciador", "Controlador", "Centinela"] as const).map((rl) => (
                        <span
                          key={rl}
                          className={roleCoverage[rl] ? "text-win font-semibold" : "text-ink-muted"}
                        >
                          {roleCoverage[rl] ? "✓" : "·"} {rl.slice(0, 4).toUpperCase()}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={autoFillBalancedFive}
                      className="inline-flex items-center gap-1 rounded border border-cyan-tac/50 bg-cyan-tac/10 px-2.5 py-1.5 font-mono text-[10.5px] font-semibold text-cyan-tac hover:bg-cyan-tac/20 cursor-pointer"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>Auto 5</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedIds([]);
                        setDraftSeedSalt((s) => s + 1);
                      }}
                      title="Generar otra camada de descartes"
                      className="inline-flex items-center gap-1 rounded border border-line-strong bg-surface px-2 py-1.5 font-mono text-[10.5px] text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                  {[
                    { id: "ALL", label: "Todos" },
                    { id: "academy_discard", label: "Descartes Academia VCT" },
                    { id: "bench_unplayed", label: "Suplentes sin minutos" },
                    { id: "free_agent", label: "Agentes Libres" }
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setOriginFilter(f.id as typeof originFilter)}
                      className={`rounded border px-2.5 py-1 cursor-pointer transition-colors ${
                        originFilter === f.id
                          ? "border-vct bg-vct/15 text-vct font-semibold"
                          : "border-line bg-elevated/60 text-ink-muted hover:text-ink"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 font-mono text-[11px]">
                  {["ALL", "Duelista", "Iniciador", "Controlador", "Centinela"].map((rl) => (
                    <button
                      key={rl}
                      type="button"
                      onClick={() => setRoleFilter(rl)}
                      className={`rounded border px-2 py-1 cursor-pointer ${
                        roleFilter === rl
                          ? "border-cyan-tac bg-cyan-tac/15 text-cyan-tac font-semibold"
                          : "border-line bg-elevated/50 text-ink-muted hover:text-ink"
                      }`}
                    >
                      {rl === "ALL" ? "Todos roles" : rl.slice(0, 4).toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              {/* High-Density Draft Table */}
              <div className="overflow-x-auto rounded-lg border border-line">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-line bg-sidebar font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                    <tr>
                      <th className="px-3 py-2.5">Jugador</th>
                      <th className="px-2 py-2.5">Rol</th>
                      <th className="px-2 py-2.5">Origen y Situación</th>
                      <th className="px-2 py-2.5 text-right">Edad</th>
                      <th className="px-2 py-2.5 text-right">OVR</th>
                      <th className="px-2 py-2.5 text-right">POT Est.</th>
                      <th className="px-2 py-2.5 text-right">Salario</th>
                      <th className="px-2 py-2.5 text-right">Prima</th>
                      <th className="px-3 py-2.5 text-right">Draft</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/70">
                    {filteredPool.map((cand) => {
                      const pickedIdx = selectedIds.indexOf(cand.id);
                      const isPicked = pickedIdx >= 0;
                      const ovr = calcPlayerOvr(cand.player);
                      return (
                        <tr
                          key={cand.id}
                          className={`transition-colors ${
                            isPicked
                              ? "bg-win/10"
                              : "hover:bg-elevated/50"
                          }`}
                        >
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-1.5">
                              <b className="text-ink">{cand.player.n}</b>
                              {cand.player.igl >= 76 && (
                                <span className="font-mono text-[9.5px] font-bold text-cyan-tac">
                                  IGL
                                </span>
                              )}
                              {isPicked && (
                                <span className="font-mono text-[9.5px] font-bold text-win">
                                  · {pickedIdx < 5 ? `TIT #${pickedIdx + 1}` : "SUP"}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-2 py-2">
                            <span className="inline-flex items-center gap-1 text-[11px] text-ink">
                              <RoleIcon roleStr={cand.player.r} />
                              <span>{cand.player.r}</span>
                            </span>
                          </td>
                          <td className="px-2 py-2">
                            <div className="text-[11px] font-medium text-ink">{cand.originClub}</div>
                            <div className="text-[10.5px] text-ink-muted">{cand.originReason}</div>
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-ink-muted">
                            {cand.player.age}
                          </td>
                          <td className="px-2 py-2 text-right font-mono font-bold tabular-nums text-ink">
                            {ovr}
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-cyan-tac">
                            {cand.category === "free_agent"
                              ? `${cand.player.pot}`
                              : `${cand.potMin}–${cand.potMax}?`}
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-ink-muted">
                            {fmtMoney(cand.player.salary)}
                          </td>
                          <td className="px-2 py-2 text-right font-mono font-semibold tabular-nums text-ink">
                            {fmtMoney(cand.signingFee)}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => toggleDraftCandidate(cand)}
                              className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 font-mono text-[10.5px] font-semibold cursor-pointer ${
                                isPicked
                                  ? "border-win bg-win/20 text-win"
                                  : "border-line-strong bg-elevated text-ink hover:border-vct"
                              }`}
                            >
                              {isPicked ? (
                                <>
                                  <Check className="h-3 w-3" />
                                  <span>Elegido</span>
                                </>
                              ) : (
                                <span>Fichar</span>
                              )}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Tier-2 Coach selection + Manager profile */}
              <div className="lg:col-span-7 space-y-4">
                <div>
                  <div className="font-mono text-[10.5px] uppercase tracking-wider text-ink-muted mb-2">
                    Elige tu Head Coach Inicial (Circuito Challengers {region})
                  </div>
                  <div className="grid grid-cols-1 gap-2.5">
                    {coaches.map((c, idx) => (
                      <button
                        key={c.n}
                        type="button"
                        onClick={() => setCoachIdx(idx)}
                        className={`flex items-center justify-between gap-3 rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                          coachIdx === idx
                            ? "border-vct bg-vct/10"
                            : "border-line bg-elevated/50 hover:border-line-strong"
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <b className="text-sm text-ink">{c.n}</b>
                            <span className="font-mono text-[10px] text-cyan-tac">
                              {idx === 0
                                ? "Especialista en Desarrollo Juvenil"
                                : idx === 1
                                  ? "Disciplina y Macro Táctico"
                                  : "Micro y Ritmo Agresivo"}
                            </span>
                          </div>
                          <div className="mt-1 font-mono text-[11px] tabular-nums text-ink-muted">
                            MAC {c.macro} · MIC {c.micro} · ADP {c.adapt} ·{" "}
                            <span className="text-win font-semibold">DEV {c.dev}</span> · DISC {c.disc}
                          </div>
                        </div>
                        <div className="text-right font-mono tabular-nums shrink-0">
                          <div className="text-xs font-bold text-ink">{fmtMoney(c.fee || 14000)}</div>
                          <div className="text-[10px] text-ink-muted">POT {c.pot}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Manager Profile */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-line bg-elevated/40 p-3.5">
                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-ink-muted mb-1">
                      Nombre / Tag de Manager
                    </label>
                    <input
                      type="text"
                      maxLength={24}
                      value={mgrName}
                      onChange={(e) => setMgrName(e.target.value)}
                      className="w-full rounded-md border border-line-strong bg-surface px-3 py-1.5 text-sm text-ink focus:border-vct focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-ink-muted mb-1">
                      País
                    </label>
                    <select
                      value={mgrCountry}
                      onChange={(e) => setMgrCountry(e.target.value)}
                      className="w-full rounded-md border border-line-strong bg-surface px-3 py-1.5 text-sm text-ink focus:border-vct focus:outline-none"
                    >
                      {MANAGER_COUNTRIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.flag} {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Right: Summary Sheet */}
              <div className="lg:col-span-5 rounded-lg border border-line bg-elevated/40 p-4 space-y-3">
                <div className="flex items-center gap-3 border-b border-line pb-3">
                  <LogoBadgePreview
                    logoDataUrl={logoDataUrl}
                    code={cleanCode}
                    color={clubColor}
                    sizeClass="h-12 w-12"
                  />
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] uppercase text-ink-muted">
                      CHALLENGERS {region} · T2027
                    </div>
                    <div
                      className="font-display-vct text-xl font-bold uppercase truncate"
                      style={{ color: clubColor }}
                    >
                      {clubName.trim()} [{cleanCode}]
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 font-mono text-xs tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Presupuesto libre tras Draft</span>
                    <b className="text-win">{fmtMoney(Math.max(25000, remainingCash))}</b>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Instalaciones iniciales</span>
                    <b className="text-ink">Nv.1 (House · Cantera · Análisis)</b>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Sponsor base Challengers</span>
                    <b className="text-ink">$10,500/sem + contrato local</b>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Dificultad / Mercado</span>
                    <b className="text-ink">
                      {diffCfg.label} · {mktCfg.label}
                    </b>
                  </div>
                </div>

                <div className="border-t border-line pt-2.5">
                  <div className="font-mono text-[10px] uppercase text-ink-muted mb-1.5">
                    Plantilla Fundadora ({selectedCandidates.length})
                  </div>
                  <div className="space-y-1">
                    {selectedCandidates.map((c, idx) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between text-xs font-mono tabular-nums"
                      >
                        <span className="text-ink truncate">
                          {idx < 5 ? "TIT" : "SUP"} · <b>{c.player.n}</b> ({c.player.r})
                        </span>
                        <span className="text-ink-muted">OVR {calcPlayerOvr(c.player)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {submitErr && (
                  <div className="rounded border border-vct/50 bg-vct/10 px-3 py-2 font-mono text-[11px] text-vct">
                    {submitErr}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-3 border-t border-line bg-sidebar px-5 py-3">
          <button
            type="button"
            onClick={() => (step === 1 ? onClose() : setStep((s) => (s - 1) as 1 | 2))}
            className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-elevated px-3.5 py-2 font-mono text-xs font-semibold text-ink hover:bg-surface cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{step === 1 ? "Cancelar" : "Anterior"}</span>
          </button>

          {step < 3 ? (
            <button
              type="button"
              disabled={step === 1 ? !step1Valid : !step2Valid}
              onClick={() => setStep((s) => (s + 1) as 2 | 3)}
              className="inline-flex items-center gap-1.5 rounded-md bg-vct px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-vct/90 disabled:opacity-40 cursor-pointer"
            >
              <span>
                {step === 1
                  ? "Ir al Draft de Descartes"
                  : selectedCandidates.length < 5
                    ? `Elige ${5 - selectedCandidates.length} titular(es) más`
                    : "Siguiente: Coach y Lanzamiento"}
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <div className="flex items-center gap-3">
              {submitErr && (
                <span className="font-mono text-[11px] text-vct max-w-xs truncate" title={submitErr}>
                  {submitErr}
                </span>
              )}
              <button
                type="button"
                onClick={handleLaunchClub}
                className="inline-flex items-center gap-2 rounded-md bg-win px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-black shadow-md shadow-win/20 hover:brightness-110 transition-all cursor-pointer"
              >
                <Shield className="h-4 w-4" />
                <span>Fundar Club en Challengers {region}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. EDITOR POST-CREACIÓN DE IDENTIDAD Y LOGO PNG
 * ========================================================================== */

interface EditClubIdentityModalProps {
  onClose: () => void;
}

export function EditClubIdentityModal({ onClose }: EditClubIdentityModalProps) {
  const M = useManagerStore((s) => s.career);
  const updateCustomClubIdentity = useManagerStore((s) => s.updateCustomClubIdentity);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const club = M ? M.clubs[M.userTeam] : null;
  const [name, setName] = useState(M?.userTeam || "");
  const [code, setCode] = useState(club?.code || "CLB");
  const [color, setColor] = useState(club?.color || "#10B981");
  const [logoDataUrl, setLogoDataUrl] = useState<string | null | undefined>(
    M?.customClub?.logoDataUrl
  );
  const [logoMetaText, setLogoMetaText] = useState("");
  const [error, setError] = useState("");

  if (!M || !club) return null;

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setError("");
    const res = await processClubLogoFile(f);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setLogoDataUrl(res.dataUrl);
    setLogoMetaText(`${res.width}×${res.height}px · ${(res.bytes / 1024).toFixed(1)} KB`);
  };

  const handleSave = () => {
    setError("");
    const res = updateCustomClubIdentity({
      name,
      code,
      color,
      logoDataUrl
    });
    if (!res.ok) {
      setError(res.err);
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Editar identidad del club"
    >
      <div className="w-full max-w-lg rounded-xl border border-line-strong bg-surface shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-line bg-sidebar px-5 py-3.5">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
              IDENTIDAD DEL CLUB · REGIÓN {club.reg}
            </div>
            <h3 className="font-display-vct text-lg font-bold uppercase text-ink">
              Editar Nombre, Tag, Color y Logo PNG
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-line bg-elevated text-ink-muted hover:text-ink cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block font-mono text-[10px] uppercase text-ink-muted mb-1">
                Nombre del Club
              </label>
              <input
                type="text"
                maxLength={28}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-md border border-line-strong bg-elevated px-3 py-2 text-sm text-ink focus:border-vct focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-ink-muted mb-1">
                Tag (2–4)
              </label>
              <input
                type="text"
                maxLength={4}
                value={code}
                onChange={(e) =>
                  setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))
                }
                className="w-full rounded-md border border-line-strong bg-elevated px-3 py-2 font-mono text-sm uppercase text-ink focus:border-vct focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block font-mono text-[10px] uppercase text-ink-muted mb-1.5">
              Color Principal
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {PRESET_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  style={{ backgroundColor: hex }}
                  className={`h-7 w-7 rounded-md border-2 cursor-pointer ${
                    color.toUpperCase() === hex.toUpperCase()
                      ? "border-white scale-110"
                      : "border-transparent opacity-80 hover:opacity-100"
                  }`}
                />
              ))}
              <label className="inline-flex items-center gap-2 rounded-md border border-line-strong bg-elevated px-2.5 py-1 font-mono text-[11px] text-ink cursor-pointer">
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value.toUpperCase())}
                  className="h-4 w-5 bg-transparent cursor-pointer"
                />
                <span>{color}</span>
              </label>
            </div>
          </div>

          <div className="rounded-lg border border-line bg-elevated/40 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10.5px] font-bold uppercase text-ink">
                Logo PNG del Club
              </span>
              {logoDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setLogoDataUrl(null);
                    setLogoMetaText("");
                  }}
                  className="inline-flex items-center gap-1 font-mono text-[10.5px] text-ink-muted hover:text-vct cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Quitar PNG</span>
                </button>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/webp,image/jpeg"
              hidden
              onChange={handleFile}
            />
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <LogoBadgePreview
                  logoDataUrl={logoDataUrl || undefined}
                  code={code}
                  color={color}
                  sizeClass="h-12 w-12"
                />
                <div className="font-mono text-[10.5px] text-ink-muted">
                  {logoMetaText ||
                    (logoDataUrl
                      ? "Logo PNG activo"
                      : "Escudo tipográfico activo (sin PNG)")}
                </div>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3 py-1.5 font-mono text-[11px] font-semibold text-ink hover:border-cyan-tac cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{logoDataUrl ? "Cambiar PNG" : "Subir PNG"}</span>
              </button>
            </div>
          </div>

          <p className="font-mono text-[10px] text-ink-muted">
            Al guardar, el nuevo nombre, tag, color y escudo se actualizan en calendario, tabla, rivalidades H2H, trofeos y visor 2D. La región ({club.reg}) permanece fija.
          </p>

          {error && (
            <div className="rounded border border-vct/50 bg-vct/10 px-3 py-2 font-mono text-[11px] text-vct">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line bg-sidebar px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-line-strong bg-elevated px-3.5 py-1.5 font-mono text-xs text-ink cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="rounded-md bg-vct px-4 py-1.5 font-mono text-xs font-bold uppercase text-white hover:bg-vct/90 cursor-pointer"
          >
            Guardar Cambios
          </button>
        </div>
      </div>
    </div>
  );
}

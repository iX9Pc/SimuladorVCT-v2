import {
  ArrowLeft,
  FileJson,
  MessageSquare,
  Moon,
  Sun,
  Volume2,
  VolumeX
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, CSSProperties } from "react";
import { BgmControls } from "../../components/BgmControls.tsx";
import { ErrorBoundary } from "../../components/ErrorBoundary.tsx";
import { LegalFooter } from "../../components/LegalFooter.tsx";
import { RoleIcon } from "../../components/RoleIcon.tsx";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import { resolveClubAccent } from "../../core/index.ts";
import { BroadcastViewer } from "../broadcast/BroadcastViewer.tsx";
import { FeedbackBoard } from "../feedback/FeedbackBoard.tsx";
import { useDbStore } from "../../stores/useDbStore.ts";
import { useLegendStore } from "../../stores/useLegendStore.ts";
import { useUiStore } from "../../stores/useUiStore.ts";
import { SUBREGIONS } from "./constants.ts";
import { getContractEndSeason } from "./legendContracts.ts";
import { LegendCreator } from "./LegendCreator.tsx";
import {
  LegendDecisionPanel,
  LegendMvpInterviewModal,
  LegendRetiredScreen,
  LegendSaveModal,
  LegendSeasonRecapModal
} from "./LegendDecisionModal.tsx";
import {
  buildPlayerRoleString,
  calcLegendOvr,
  fmtMoney,
  getPhaseMeta
} from "./legendHelpers.ts";
import { LegendInstaValTab } from "./LegendInstaValTab.tsx";
import { formatLegendPotDisplay } from "./legendPot.ts";
import { getStreamAvailability } from "./legendStreamer.ts";
import { LegendStreamerTab } from "./LegendStreamerTab.tsx";
import { ProfileTab, WeekTab } from "./LegendTabsMain.tsx";
import { CircuitTab, LegacyTab, LegendNewsTab, OffersTab } from "./LegendTabsWorld.tsx";
import type { LegendTabId } from "./types.ts";

export function LegendPage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const viewerRef = useRef<HTMLDivElement | null>(null);

  const [saveModalOpen, setSaveModalOpen] = useState(false);

  const dbTeams = useDbStore((s) => s.teams);
  const career = useLegendStore((s) => s.career);
  const activeTab = useLegendStore((s) => s.activeTab);
  const setActiveTab = useLegendStore((s) => s.setActiveTab);
  const importSave = useLegendStore((s) => s.importSave);
  const retireCareer = useLegendStore((s) => s.retireCareer);
  const answerMvpInterview = useLegendStore((s) => s.answerMvpInterview);
  const dismissMvpInterview = useLegendStore((s) => s.dismissMvpInterview);
  const dismissSeasonRecap = useLegendStore((s) => s.dismissSeasonRecap);

  const viewerOpen = useLegendStore((s) => s.viewerOpen);
  const viewerPayload = useLegendStore((s) => s.viewerPayload);
  const viewerLiveFinished = useLegendStore((s) => s.viewerLiveFinished);
  const viewerLiveMapIdx = useLegendStore((s) => s.viewerLiveMapIdx);
  const viewerLiveShown = useLegendStore((s) => s.viewerLiveShown);
  const viewerRevealedMaps = useLegendStore((s) => s.viewerRevealedMaps);
  const viewerActiveTab = useLegendStore((s) => s.viewerActiveTab);
  const viewerAutoPlaying = useLegendStore((s) => s.viewerAutoPlaying);
  const viewerDecisionPrompt = useLegendStore((s) => s.viewerDecisionPrompt);
  const closeViewer = useLegendStore((s) => s.closeViewer);
  const stepViewerRound = useLegendStore((s) => s.stepViewerRound);
  const toggleViewerAutoPlay = useLegendStore((s) => s.toggleViewerAutoPlay);
  const stopViewerLive = useLegendStore((s) => s.stopViewerLive);
  const selectViewerTab = useLegendStore((s) => s.selectViewerTab);
  const chooseLiveDecision = useLegendStore((s) => s.chooseLiveDecision);

  const theme = useUiStore((s) => s.theme);
  const sfxEnabled = useUiStore((s) => s.sfxEnabled);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const toggleSfx = useUiStore((s) => s.toggleSfx);
  const setActiveSection = useUiStore((s) => s.setActiveSection);
  const openFeedbackDrawer = useUiStore((s) => s.openFeedbackDrawer);
  const notify = useUiStore((s) => s.notify);

  useEffect(() => () => stopViewerLive(), [stopViewerLive]);

  useEffect(() => {
    if (viewerOpen && viewerRef.current) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [viewerOpen, viewerPayload]);

  const triggerImport = () => fileInputRef.current?.click();

  const handleFileImport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const res = importSave(parsed);
        if (!res.ok) notify(res.err, "error");
        else notify(res.summary, "success");
      } catch (err) {
        const msg = err instanceof Error ? err.message : "JSON inválido";
        notify(`Error leyendo el archivo .json: ${msg}`, "error");
      }
    };
    reader.readAsText(file);
  };

  const streamAvail = career ? getStreamAvailability(career, Object.keys(dbTeams)) : null;

  const contractBadgeCount =
    (career?.offers.length || 0) + (career?.pendingRenewalOffer ? 1 : 0);

  const tabs: Array<{ id: LegendTabId; label: string; dot?: boolean }> = career
    ? [
        { id: "week", label: "Semana" },
        { id: "streaming", label: "Stream", dot: Boolean(streamAvail?.available) },
        {
          id: "instaval",
          label: `InstaVal${career.instaVal?.posts.length ? ` (${career.instaVal.posts.length})` : ""}`
        },
        {
          id: "profile",
          label: `Perfil${career.player.skillPoints > 0 ? ` (${career.player.skillPoints})` : ""}`
        },
        { id: "circuit", label: "Circuito" },
        {
          id: "offers",
          label: `Contratos${contractBadgeCount > 0 ? ` (${contractBadgeCount})` : ""}`,
          dot: Boolean(career.isFreeAgent || career.pendingRenewalOffer)
        },
        { id: "news", label: `Prensa (${career.news.length})` },
        { id: "legacy", label: "Legado" }
      ]
    : [];

  const renderActiveTab = () => {
    switch (activeTab) {
      case "week":
        return <WeekTab />;
      case "streaming":
        return career ? <LegendStreamerTab career={career} /> : null;
      case "instaval":
        return <LegendInstaValTab />;
      case "profile":
        return <ProfileTab />;
      case "circuit":
        return <CircuitTab />;
      case "offers":
        return <OffersTab />;
      case "news":
        return <LegendNewsTab />;
      case "legacy":
        return <LegacyTab />;
    }
  };

  const p = career?.player;
  const ovr = p ? calcLegendOvr(p) : 0;
  const potDisp = p ? formatLegendPotDisplay(p, ovr, career?.originMode === "real_pro") : null;
  const avgRating = p && p.careerMaps > 0 ? (p.careerRatingSum / p.careerMaps).toFixed(2) : "—";
  const phaseMeta = career
    ? getPhaseMeta(career.phase, career.season, career.club.territory)
    : null;
  const sub = p ? SUBREGIONS[p.subregionId] : null;
  const clubAccent = resolveClubAccent(
    career?.club.color,
    !career || Boolean(career.isFreeAgent),
    theme
  );
  const clubThemeStyle = {
    "--club-accent": clubAccent.accent,
    "--club-accent-contrast": clubAccent.contrast,
    "--club-accent-glow": clubAccent.glowSoft,
    "--club-accent-border": clubAccent.borderTint
  } as CSSProperties;
  const contractEndSeason =
    career && p
      ? p.contractEndSeason ?? getContractEndSeason(career.season, Math.max(1, p.contractSeasonsLeft))
      : 2027;

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={handleFileImport}
      />

      {/* Dedicated Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-line bg-sidebar/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1520px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <span className="h-5 w-1 rounded-full bg-vct shrink-0" />
            <span className="font-display-vct text-lg font-bold tracking-[0.06em] text-ink uppercase whitespace-nowrap shrink-0">
              VCT SIM 2027 · Modo Leyenda
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {viewerOpen && viewerPayload && (
              <button
                type="button"
                onClick={closeViewer}
                className="inline-flex items-center gap-1.5 rounded-md border border-vct/45 bg-vct/10 px-3 py-1.5 font-mono text-[11px] font-semibold text-vct hover:bg-vct/20 transition-colors whitespace-nowrap cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Volver a mi Carrera</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => openFeedbackDrawer("legend")}
              className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-elevated px-3 py-1.5 font-mono text-[11px] font-semibold text-ink hover:border-vct/50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <MessageSquare className="h-3.5 w-3.5 text-vct" />
              <span className="hidden sm:inline">Sugerencias</span>
            </button>

            <button
              type="button"
              onClick={() => {
                stopViewerLive();
                setActiveSection("sim");
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-elevated px-3 py-1.5 font-mono text-[11px] font-semibold text-ink hover:border-vct/50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Simulador Principal</span>
              <span className="sm:hidden">Simulador</span>
            </button>

            <BgmControls />

            <button
              type="button"
              onClick={toggleSfx}
              title={sfxEnabled ? "Desactivar SFX" : "Activar SFX"}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-mono text-[11px] transition-colors whitespace-nowrap cursor-pointer ${
                sfxEnabled
                  ? "border-line-strong bg-elevated text-ink"
                  : "border-line bg-surface text-ink-muted"
              }`}
            >
              {sfxEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span className="hidden md:inline">{sfxEnabled ? "SFX ON" : "MUTE"}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              title={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
              className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-elevated px-2.5 py-1.5 font-mono text-[11px] text-ink hover:bg-surface transition-colors whitespace-nowrap cursor-pointer"
            >
              {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span className="hidden md:inline">{theme === "dark" ? "Claro" : "Oscuro"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1520px] mx-auto px-4 sm:px-6 py-5">
        {viewerOpen && viewerPayload && career ? (
          <div ref={viewerRef} className="space-y-4">
            {viewerDecisionPrompt && (
              <LegendDecisionPanel
                prompt={viewerDecisionPrompt}
                playerName={career.player.username}
                onChoose={chooseLiveDecision}
              />
            )}

            <BroadcastViewer
              externalSeries={viewerPayload.series}
              externalLiveFinished={viewerLiveFinished}
              externalLiveMapIdx={viewerLiveMapIdx}
              externalLiveShown={viewerLiveShown}
              externalRevealedMaps={viewerRevealedMaps}
              externalActiveTab={viewerActiveTab}
              externalIsAutoPlaying={viewerAutoPlaying}
              externalContextLabel={viewerPayload.label}
              externalMatchMeta={viewerPayload.meta}
              externalRecordAlerts={viewerPayload.liveRecordAlerts}
              externalRecordThresholds={viewerPayload.preMatchRecordThresholds}
              onExternalSelectTab={selectViewerTab}
              onExternalStepRound={stepViewerRound}
              onExternalToggleAutoPlay={toggleViewerAutoPlay}
              onExternalClose={closeViewer}
              highlightPlayerName={career.player.username}
              showShareBar
            />
          </div>
        ) : !career ? (
          <LegendCreator onTriggerImport={triggerImport} />
        ) : career.retired ? (
          <LegendRetiredScreen />
        ) : (
          p &&
          phaseMeta &&
          sub && (
            <section
              aria-label="Consola de Carrera Modo Leyenda"
              className="space-y-5"
              style={clubThemeStyle}
            >
              {/* Player Career Header Bar */}
              <div className="club-themed-header flex flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-5 xl:flex-row xl:items-center xl:justify-between">
                <div className="flex items-center gap-3.5 min-w-0">
                  {career.isFreeAgent ? (
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-elevated font-mono text-xs font-bold text-ink-secondary">
                      LFT
                    </span>
                  ) : (
                    <TeamLogo teamName={career.club.name} className="h-12 w-12" />
                  )}

                  <div className="min-w-0 space-y-0.5">
                    <div className="font-mono text-[11px] text-ink-secondary truncate">
                      T{career.season} · {phaseMeta.label}
                      {phaseMeta.venueLabel ? ` (${phaseMeta.venueLabel})` : ""} ·{" "}
                      {career.isFreeAgent ? (
                        <b className="text-warn">AGENTE LIBRE (Sin Club)</b>
                      ) : (
                        <>
                          <b style={{ color: clubAccent.accent }}>{career.club.name}</b> (
                          {career.club.tier}) · Fin contrato: T{contractEndSeason}
                        </>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <RoleIcon roleStr={p.role} className="h-4 w-4" />
                      <h1 className="font-display-vct text-2xl sm:text-3xl font-bold tracking-wide text-ink">
                        {p.flag} {p.username}
                      </h1>
                      <span className="font-mono text-xs text-ink-secondary">
                        {p.age} años · {buildPlayerRoleString(p.role, p.secondaryRole)} ·{" "}
                        {sub.label}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Tabular KPIs & Actions */}
                <div className="flex flex-wrap items-center gap-3 xl:justify-end">
                  <div className="flex flex-wrap items-center divide-x divide-line rounded-md border border-line bg-canvas font-mono tabular-nums">
                    <div className="px-3 py-1.5" title={p.potScoutTag || undefined}>
                      <div className="text-[10px] text-ink-muted">OVR / POT</div>
                      <div className="text-sm font-bold text-ink">
                        {ovr}{" "}
                        <span className={potDisp?.revealed ? "text-warn" : "text-cyan-tac"}>
                          / {potDisp?.text}
                        </span>
                      </div>
                    </div>
                    <div className="px-3 py-1.5">
                      <div className="text-[10px] text-ink-muted">RATING</div>
                      <div className="text-sm font-bold text-win">{avgRating}</div>
                    </div>
                    <div className="px-3 py-1.5">
                      <div className="text-[10px] text-ink-muted">SP</div>
                      <div className="text-sm font-bold text-cyan-tac">{p.skillPoints}</div>
                    </div>
                    <div className="px-3 py-1.5">
                      <div className="text-[10px] text-ink-muted">PATRIMONIO</div>
                      <div
                        className={`text-sm font-bold ${
                          p.balance >= 0 ? "text-win" : "text-loss"
                        }`}
                      >
                        {fmtMoney(p.balance)}
                      </div>
                    </div>
                    <div className="px-3 py-1.5">
                      <div className="text-[10px] text-ink-muted">HYPE</div>
                      <div className="text-sm font-bold text-ink">{p.hype}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSaveModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-canvas px-3 py-2 font-mono text-xs font-medium text-ink hover:bg-elevated transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <FileJson className="h-3.5 w-3.5 text-ink-secondary" />
                      <span>Guardar / Cargar</span>
                    </button>
                    <button
                      type="button"
                      onClick={retireCareer}
                      className="rounded-md border border-line-strong bg-canvas px-3 py-2 font-mono text-xs font-medium text-ink-secondary hover:border-loss/60 hover:text-loss transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Retirarse
                    </button>
                  </div>
                </div>
              </div>

              {/* Compact 8 Single-Word Navigation Tabs (D4) */}
              <div
                role="tablist"
                aria-label="Secciones de Modo Leyenda"
                className="flex items-center gap-1 overflow-x-auto rounded-lg border border-line bg-surface p-1"
              >
                {tabs.map((t) => {
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(t.id)}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? "club-tab-active bg-elevated text-ink border border-line-strong"
                          : "text-ink-secondary hover:text-ink border border-transparent"
                      }`}
                    >
                      <span>{t.label}</span>
                      {t.dot && (
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-win shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Active Tab Panel */}
              <div>{renderActiveTab()}</div>

              <div className="pt-2">
                <ErrorBoundary>
                  <FeedbackBoard mode="panel" defaultSection="legend" />
                </ErrorBoundary>
              </div>
            </section>
          )
        )}
      </main>

      <LegalFooter />

      <LegendSaveModal
        open={saveModalOpen}
        onClose={() => setSaveModalOpen(false)}
        onTriggerFileImport={triggerImport}
      />

      {!viewerOpen && career && !career.retired && career.pendingMvpInterview && (
        <LegendMvpInterviewModal
          prompt={career.pendingMvpInterview}
          playerName={career.player.username}
          clubName={career.club.name}
          onAnswer={answerMvpInterview}
          onSkip={dismissMvpInterview}
        />
      )}

      {!viewerOpen &&
        career &&
        !career.retired &&
        !career.pendingMvpInterview &&
        career.pendingSeasonRecap && (
          <LegendSeasonRecapModal
            recap={career.pendingSeasonRecap}
            playerName={career.player.username}
            onClose={dismissSeasonRecap}
            onGoOffers={() => {
              dismissSeasonRecap();
              setActiveTab("offers");
            }}
          />
        )}
    </div>
  );
}

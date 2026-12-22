import { ArrowLeft, FileJson, MessageSquare, Moon, Pencil, Share2, Sun, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, CSSProperties } from "react";
import { BgmControls } from "../../components/BgmControls.tsx";
import { ErrorBoundary } from "../../components/ErrorBoundary.tsx";
import { LegalFooter } from "../../components/LegalFooter.tsx";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import { resolveClubAccent } from "../../core/index.ts";
import { BroadcastViewer } from "../broadcast/BroadcastViewer.tsx";
import { FeedbackBoard } from "../feedback/FeedbackBoard.tsx";
import { useDbStore } from "../../stores/useDbStore.ts";
import { useManagerStore } from "../../stores/useManagerStore.ts";
import { useUiStore } from "../../stores/useUiStore.ts";
import {
  calcManagerReputation,
  calcRosterOvr,
  fmtMoney,
  getWeekPhaseName
} from "./managerHelpers.ts";
import { EditClubIdentityModal } from "./CustomClubModals.tsx";
import {
  ManagerProfileModal,
  SaveJsonModal,
  SeasonRecapModal,
  ShareCareerCardModal
} from "./ManagerModals.tsx";
import { formatManagerDisplay, normalizeManagerProfile } from "./managerProfile.ts";
import {
  BoardMeetingScreen,
  CareerSummaryScreen,
  ClubSelectScreen,
  FiredScreen,
  NegotiationDrawer
} from "./ManagerScreens.tsx";
import { HubTab, SquadTab, TacticsTab } from "./ManagerTabsMain.tsx";
import { ChallengesTab } from "./ManagerExpansionPanels.tsx";
import {
  AcademyTab,
  CalendarTab,
  ClubsTab,
  FinanceTab,
  MarketTab,
  NewsTab
} from "./ManagerTabsWorld.tsx";
import type { ManagerTabId } from "./types.ts";

export function ManagerPage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const viewerRef = useRef<HTMLDivElement | null>(null);

  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [editClubModalOpen, setEditClubModalOpen] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);

  const M = useManagerStore((s) => s.career);
  const activeTab = useManagerStore((s) => s.activeTab);
  const setActiveTab = useManagerStore((s) => s.setActiveTab);
  const advanceWeek = useManagerStore((s) => s.advanceWeek);
  const importSave = useManagerStore((s) => s.importSave);
  const endCareer = useManagerStore((s) => s.endCareer);
  const updateManagerProfile = useManagerStore((s) => s.updateManagerProfile);
  const dismissSeasonRecap = useManagerStore((s) => s.dismissSeasonRecap);

  const viewerOpen = useManagerStore((s) => s.viewerOpen);
  const viewerPayload = useManagerStore((s) => s.viewerPayload);
  const viewerLiveFinished = useManagerStore((s) => s.viewerLiveFinished);
  const viewerLiveMapIdx = useManagerStore((s) => s.viewerLiveMapIdx);
  const viewerLiveShown = useManagerStore((s) => s.viewerLiveShown);
  const viewerRevealedMaps = useManagerStore((s) => s.viewerRevealedMaps);
  const viewerActiveTab = useManagerStore((s) => s.viewerActiveTab);
  const viewerAutoPlaying = useManagerStore((s) => s.viewerAutoPlaying);
  const viewerTimeoutPrompt = useManagerStore((s) => s.viewerTimeoutPrompt);
  const closeViewer = useManagerStore((s) => s.closeViewer);
  const stepViewerRound = useManagerStore((s) => s.stepViewerRound);
  const toggleViewerAutoPlay = useManagerStore((s) => s.toggleViewerAutoPlay);
  const stopViewerLive = useManagerStore((s) => s.stopViewerLive);
  const selectViewerTab = useManagerStore((s) => s.selectViewerTab);
  const chooseLiveTimeoutDirective = useManagerStore((s) => s.chooseLiveTimeoutDirective);
  const autoDecideLiveTimeout = useManagerStore((s) => s.autoDecideLiveTimeout);

  const teamsCount = useDbStore((s) => Object.keys(s.teams).length);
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

  const renderActiveTab = () => {
    if (!M) return null;
    if (M.fired) return <FiredScreen />;
    if (M.pendingBoardMeeting) return <BoardMeetingScreen />;
    switch (activeTab) {
      case "hub":
        return <HubTab />;
      case "squad":
        return <SquadTab />;
      case "tactics":
        return <TacticsTab />;
      case "academy":
        return <AcademyTab />;
      case "market":
        return <MarketTab />;
      case "calendar":
        return <CalendarTab />;
      case "clubs":
        return <ClubsTab />;
      case "news":
        return <NewsTab />;
      case "finance":
        return <FinanceTab />;
      case "challenges":
        return <ChallengesTab />;
    }
  };

  const club = M ? M.clubs[M.userTeam] : null;
  const ovr = club ? calcRosterOvr(club.players, club.coach) : 0;
  const rep = calcManagerReputation(M);
  const clubAccent = resolveClubAccent(club?.color, !club, theme);
  const clubThemeStyle = {
    "--club-accent": clubAccent.accent,
    "--club-accent-contrast": clubAccent.contrast,
    "--club-accent-glow": clubAccent.glowSoft,
    "--club-accent-border": clubAccent.borderTint
  } as CSSProperties;

  const tabs: Array<{ id: ManagerTabId; label: string }> =
    M && club
      ? [
          { id: "hub", label: "Resumen & Semana" },
          { id: "squad", label: `Plantilla (${club.players.length})` },
          { id: "tactics", label: "Táctica & Comps" },
          { id: "academy", label: `Academia (${M.academy.length})` },
          { id: "market", label: "Fichajes & Staff" },
          { id: "calendar", label: "Calendario (33S)" },
          { id: "clubs", label: "Postular & Clubes" },
          { id: "news", label: `Noticias (${M.news.length})` },
          { id: "finance", label: "Finanzas & Legado" },
          { id: "challenges", label: "Desafíos VCT" }
        ]
      : [];

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={handleFileImport}
      />

      {/* Standalone Manager OS Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-line bg-sidebar/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1560px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <span className="h-5 w-1 rounded-full bg-vct shrink-0" />
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="font-display-vct text-lg font-bold tracking-[0.06em] text-ink uppercase whitespace-nowrap">
                VCT SIM 2027
              </span>
              <span className="hidden sm:inline font-mono text-[10.5px] uppercase tracking-[0.12em] text-ink-muted truncate">
                · MANAGER OS · {teamsCount} CLUBES · 33 SEM
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {viewerOpen && viewerPayload && (
              <button
                type="button"
                onClick={closeViewer}
                className="inline-flex items-center gap-1.5 rounded-md border border-vct/45 bg-vct/10 px-3 py-1.5 font-mono text-[11px] font-semibold text-vct hover:bg-vct/20 transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Volver a mi Club</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => openFeedbackDrawer("manager")}
              className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-elevated px-3 py-1.5 font-mono text-[11px] font-semibold text-ink hover:border-vct/50 transition-colors cursor-pointer"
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
              className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-elevated px-3 py-1.5 font-mono text-[11px] font-semibold text-ink hover:border-vct/50 transition-colors cursor-pointer"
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
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-mono text-[11px] transition-colors cursor-pointer ${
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
              className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-elevated px-2.5 py-1.5 font-mono text-[11px] text-ink hover:bg-surface transition-colors cursor-pointer"
            >
              {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span className="hidden md:inline">{theme === "dark" ? "Claro" : "Oscuro"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1560px] mx-auto px-4 sm:px-6 py-5">
        {viewerOpen && viewerPayload ? (
          /* Pantalla dedicada de Transmisión & Telemetría del Partido */
          <div ref={viewerRef} className="space-y-4">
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
              externalTimeoutPrompt={viewerTimeoutPrompt}
              externalRecordAlerts={viewerPayload.liveRecordAlerts}
              externalRecordThresholds={viewerPayload.preMatchRecordThresholds}
              onExternalSelectTab={selectViewerTab}
              onExternalStepRound={stepViewerRound}
              onExternalToggleAutoPlay={toggleViewerAutoPlay}
              onExternalClose={closeViewer}
              onExternalChooseDirective={chooseLiveTimeoutDirective}
              onExternalAutoDirective={autoDecideLiveTimeout}
              showShareBar
            />
          </div>
        ) : (
          /* Consola principal del Modo Manager */
          <section
            aria-label="Modo Manager VCT 2027"
            className="space-y-4"
            style={clubThemeStyle}
          >
            {!M ? (
              <ClubSelectScreen
                onTriggerImport={triggerImport}
                onOpenSaveModal={() => setSaveModalOpen(true)}
              />
            ) : M.ended ? (
              <CareerSummaryScreen />
            ) : (
              club && (
                <>
                  <div className="mgr-header-bar">
                    <div className="mgr-brand-left">
                      <TeamLogo teamName={M.userTeam} className="h-11 w-11" />
                      <div>
                        <div className="mgr-eyebrow">
                          <span>
                            {M.customClub?.isCustomClub
                              ? M.customClub.division === "challengers"
                                ? `CHALLENGERS ${club.reg}`
                                : M.customClub.division === "vct_ascension"
                                  ? `VCT ASCENSION ${club.reg}`
                                  : `VCT PARTNER ${club.reg}`
                              : "VCT Manager"}{" "}
                            · T{M.season} · Sem {String(M.week).padStart(2, "0")}/33 ·{" "}
                            {getWeekPhaseName(
                              M.week,
                              M.season,
                              club.reg,
                              Boolean(M.customClub?.isCustomClub && M.customClub.division === "challengers")
                            )}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h2 className="mgr-club-headline" style={{ color: clubAccent.accent }}>
                            {M.userTeam}
                          </h2>
                          {M.customClub?.isCustomClub && (
                            <button
                              type="button"
                              onClick={() => setEditClubModalOpen(true)}
                              title="Editar Nombre, Tag, Color y Logo PNG del Club"
                              className="inline-flex items-center gap-1 rounded-md border border-line-strong bg-elevated/80 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-ink hover:border-vct/60 transition-colors cursor-pointer"
                            >
                              <Pencil className="h-3 w-3 text-cyan-tac" />
                              <span>Editar Club</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setProfileModalOpen(true)}
                            title="Editar perfil de Manager (Tag y País)"
                            className="inline-flex items-center gap-1 rounded-md border border-line-strong bg-elevated/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-ink hover:border-cyan-tac/60 transition-colors cursor-pointer"
                          >
                            <span className="text-ink-muted">MGR:</span>
                            <span>{formatManagerDisplay(M.managerProfile)}</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="mgr-header-kpis mono">
                      <div className="mgr-kpi-strip">
                        <div className="mgr-kpi-box">
                          <small>OVR</small>
                          <b>{ovr}</b>
                        </div>
                        <div className="mgr-kpi-box">
                          <small>PRESUPUESTO</small>
                          <b className={club.budget >= 0 ? "kd-pos" : "kd-neg"}>
                            {fmtMoney(club.budget)}
                          </b>
                        </div>
                        <div className="mgr-kpi-box">
                          <small>DIRECTIVA{M.graceWeeks > 0 ? ` · G:${M.graceWeeks}S` : ""}</small>
                          <b
                            className={
                              M.boardConfidence >= 35
                                ? "kd-pos"
                                : M.boardConfidence <= 0
                                  ? "kd-neg"
                                  : ""
                            }
                          >
                            {M.boardConfidence > 0 ? "+" : ""}
                            {M.boardConfidence}
                          </b>
                        </div>
                        <div className="mgr-kpi-box">
                          <small>REP</small>
                          <b style={{ color: "var(--vct-cyan)" }}>{rep}</b>
                        </div>
                        <div className="mgr-kpi-box">
                          <small>SAVE</small>
                          <b className="kd-pos">{M.lastSavedAt || "AUTO"}</b>
                        </div>
                      </div>

                      <div className="btn-group">
                        <button
                          type="button"
                          className="t-btn-sm mono t-btn-live inline-flex items-center gap-1"
                          onClick={() => setSaveModalOpen(true)}
                        >
                          <FileJson className="h-3 w-3" />
                          <span>Guardar / JSON</span>
                        </button>
                        <button
                          type="button"
                          className="t-btn-sm mono inline-flex items-center gap-1"
                          onClick={() => setShareModalOpen(true)}
                        >
                          <Share2 className="h-3 w-3" />
                          <span>Compartir</span>
                        </button>
                        <button
                          type="button"
                          className="t-btn-sm mono mgr-end-btn"
                          onClick={endCareer}
                        >
                          Terminar
                        </button>
                      </div>
                    </div>
                  </div>

                  {!M.fired && !M.pendingBoardMeeting && (
                    <div className="series-tabs">
                      {tabs.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          className={`series-tab ${activeTab === t.id ? "active" : ""}`}
                          onClick={() => setActiveTab(t.id)}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <NegotiationDrawer />
                  {renderActiveTab()}
                </>
              )
            )}

            <div className="pt-2">
              <ErrorBoundary>
                <FeedbackBoard mode="panel" defaultSection="manager" />
              </ErrorBoundary>
            </div>
          </section>
        )}
      </main>

      <LegalFooter />

      {profileModalOpen && M && (
        <ManagerProfileModal
          mode="edit"
          targetClubName={M.userTeam}
          initialProfile={normalizeManagerProfile(M.managerProfile)}
          onConfirm={(profile) => {
            updateManagerProfile(profile);
            setProfileModalOpen(false);
          }}
          onClose={() => setProfileModalOpen(false)}
        />
      )}

      {editClubModalOpen && M && (
        <EditClubIdentityModal onClose={() => setEditClubModalOpen(false)} />
      )}

      {saveModalOpen && (
        <SaveJsonModal
          hasCareer={Boolean(M)}
          onClose={() => setSaveModalOpen(false)}
          onTriggerFileImport={triggerImport}
        />
      )}

      {shareModalOpen && M && (
        <ShareCareerCardModal career={M} onClose={() => setShareModalOpen(false)} />
      )}

      {M &&
        M.week === 33 &&
        M.pendingSeasonRecap &&
        !M.fired &&
        !M.ended &&
        !M.pendingBoardMeeting &&
        !viewerOpen && (
          <SeasonRecapModal
            recap={M.pendingSeasonRecap}
            career={M}
            onClose={dismissSeasonRecap}
            onGoToDraft={() => {
              dismissSeasonRecap();
              setActiveTab("academy");
            }}
            onStartNextSeason={() => {
              dismissSeasonRecap();
              advanceWeek(false);
            }}
          />
        )}
    </div>
  );
}

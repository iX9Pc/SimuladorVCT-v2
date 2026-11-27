import { useEffect, useRef } from "react";
import type { ChangeEvent } from "react";
import { TeamLogo } from "../../components/TeamLogo.tsx";
import { BroadcastViewer } from "../broadcast/BroadcastViewer.tsx";
import { useManagerStore } from "../../stores/useManagerStore.ts";
import { useUiStore } from "../../stores/useUiStore.ts";
import {
  calcManagerReputation,
  calcRosterOvr,
  fmtMoney,
  getWeekPhaseName
} from "./managerHelpers.ts";
import {
  BoardMeetingScreen,
  CareerSummaryScreen,
  ClubSelectScreen,
  FiredScreen,
  NegotiationDrawer
} from "./ManagerScreens.tsx";
import { HubTab, SquadTab, TacticsTab } from "./ManagerTabsMain.tsx";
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

  const M = useManagerStore((s) => s.career);
  const activeTab = useManagerStore((s) => s.activeTab);
  const setActiveTab = useManagerStore((s) => s.setActiveTab);
  const exportSave = useManagerStore((s) => s.exportSave);
  const importSave = useManagerStore((s) => s.importSave);
  const endCareer = useManagerStore((s) => s.endCareer);

  const viewerOpen = useManagerStore((s) => s.viewerOpen);
  const viewerPayload = useManagerStore((s) => s.viewerPayload);
  const viewerLiveFinished = useManagerStore((s) => s.viewerLiveFinished);
  const viewerLiveMapIdx = useManagerStore((s) => s.viewerLiveMapIdx);
  const viewerLiveShown = useManagerStore((s) => s.viewerLiveShown);
  const viewerRevealedMaps = useManagerStore((s) => s.viewerRevealedMaps);
  const viewerActiveTab = useManagerStore((s) => s.viewerActiveTab);
  const viewerAutoPlaying = useManagerStore((s) => s.viewerAutoPlaying);
  const closeViewer = useManagerStore((s) => s.closeViewer);
  const stepViewerRound = useManagerStore((s) => s.stepViewerRound);
  const toggleViewerAutoPlay = useManagerStore((s) => s.toggleViewerAutoPlay);
  const stopViewerLive = useManagerStore((s) => s.stopViewerLive);
  const selectViewerTab = useManagerStore((s) => s.selectViewerTab);

  const notify = useUiStore((s) => s.notify);

  useEffect(() => () => stopViewerLive(), [stopViewerLive]);

  useEffect(() => {
    if (viewerOpen && viewerRef.current) {
      viewerRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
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
    }
  };

  const club = M ? M.clubs[M.userTeam] : null;
  const ovr = club ? calcRosterOvr(club.players, club.coach) : 0;
  const rep = calcManagerReputation(M);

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
          { id: "finance", label: "Finanzas & Legado" }
        ]
      : [];

  return (
    <div className="space-y-5">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={handleFileImport}
      />

      {/* Visor Broadcast + Radar 2D para partidos del Manager */}
      {viewerOpen && viewerPayload && (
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
            onExternalSelectTab={selectViewerTab}
            onExternalStepRound={stepViewerRound}
            onExternalToggleAutoPlay={toggleViewerAutoPlay}
            onExternalClose={closeViewer}
            showShareBar
          />
        </div>
      )}

      {/* Consola del Modo Manager */}
      <section aria-label="Modo Manager VCT 2027" className="space-y-4">
        {!M ? (
          <ClubSelectScreen onTriggerImport={triggerImport} />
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
                        VCT Manager · T{M.season} · Sem {String(M.week).padStart(2, "0")}/33 ·{" "}
                        {getWeekPhaseName(M.week)}
                      </span>
                    </div>
                    <h2 className="mgr-club-headline" style={{ color: club.color }}>
                      {M.userTeam}
                    </h2>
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
                      className="t-btn-sm mono t-btn-live"
                      onClick={() => {
                        exportSave();
                        notify("Partida exportada en formato JSON v3.", "success");
                      }}
                    >
                      Exportar .json
                    </button>
                    <button type="button" className="t-btn-sm mono" onClick={triggerImport}>
                      Importar .json
                    </button>
                    <button type="button" className="t-btn-sm mono mgr-end-btn" onClick={endCareer}>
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
      </section>
    </div>
  );
}

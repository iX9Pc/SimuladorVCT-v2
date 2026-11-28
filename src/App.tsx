import { useEffect } from "react";
import { ErrorBoundary } from "./components/ErrorBoundary.tsx";
import { GlobalAudioEngine } from "./components/GlobalAudioEngine.tsx";
import { LegalFooter } from "./components/LegalFooter.tsx";
import { Sidebar } from "./components/Sidebar.tsx";
import { ToastHost } from "./components/ToastHost.tsx";
import { TopContextBar } from "./components/TopContextBar.tsx";
import { VersionUpdateBanner } from "./components/VersionUpdateBanner.tsx";
import { BroadcastViewer } from "./features/broadcast/BroadcastViewer.tsx";
import { MatchPreview } from "./features/broadcast/MatchPreview.tsx";
import { DatabaseSection } from "./features/database/DatabaseSection.tsx";
import { FeedbackBoard } from "./features/feedback/FeedbackBoard.tsx";
import { LegendPage } from "./features/legend/LegendPage.tsx";
import { ManagerPage } from "./features/manager/ManagerPage.tsx";
import { QuickMatchConsole } from "./features/quickmatch/QuickMatchConsole.tsx";
import { SharedResultCard } from "./features/social/SharedResultCard.tsx";
import { SocialSection } from "./features/social/SocialSection.tsx";
import { TournamentSection } from "./features/tournaments/TournamentSection.tsx";
import { useMatchStore } from "./stores/useMatchStore.ts";
import { useSocialStore } from "./stores/useSocialStore.ts";
import { useUiStore } from "./stores/useUiStore.ts";

export default function App() {
  const activeSection = useUiStore((s) => s.activeSection);
  const syncFromLocation = useUiStore((s) => s.syncFromLocation);
  const series = useMatchStore((s) => s.series);
  const setHooks = useMatchStore((s) => s.setHooks);
  const simulateFull = useMatchStore((s) => s.simulateFull);
  const stopLive = useMatchStore((s) => s.stopLive);
  const syncSharedHash = useSocialStore((s) => s.syncSharedHash);

  useEffect(() => {
    setHooks({
      getPersistentFormBonus: (playerName) =>
        useSocialStore.getState().getPersistentFormBonus(playerName),
      onSeriesCompleted: (completed) =>
        useSocialStore.getState().recordCompletedSeries(completed)
    });

    if (!useMatchStore.getState().series) {
      simulateFull(false);
    }

    const onHash = () => syncSharedHash();
    const onPopState = () => syncFromLocation();
    window.addEventListener("hashchange", onHash);
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("popstate", onPopState);
      stopLive();
    };
  }, [setHooks, simulateFull, stopLive, syncSharedHash, syncFromLocation]);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <GlobalAudioEngine />
      {activeSection === "manager" ? (
        <ManagerPage />
      ) : activeSection === "leyenda" ? (
        <LegendPage />
      ) : (
        <>
          <Sidebar />

          <div className="lg:pl-[248px] flex min-h-screen flex-col">
            <TopContextBar />

            <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-5 space-y-5">
              <SharedResultCard />

              {activeSection === "sim" && (
                <>
                  <QuickMatchConsole />
                  {series && <BroadcastViewer />}
                  <MatchPreview />
                  <ErrorBoundary>
                    <FeedbackBoard mode="panel" defaultSection="sim" />
                  </ErrorBoundary>
                </>
              )}

              {activeSection === "torneo" && <TournamentSection />}
              {activeSection === "social" && <SocialSection />}
              {activeSection === "database" && <DatabaseSection />}
            </main>

            <LegalFooter />
          </div>
        </>
      )}

      <ErrorBoundary>
        <FeedbackBoard mode="drawer" />
      </ErrorBoundary>
      <ToastHost />
      <VersionUpdateBanner />
    </div>
  );
}

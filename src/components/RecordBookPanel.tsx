import { Award, ChevronDown, ChevronUp, Flame, History, Info, Trophy } from "lucide-react";
import { useMemo, useState } from "react";
import {
  RECORD_ORDER,
  formatRecordHolders,
  formatRecordValue,
  verificationLabel
} from "../core/index.ts";
import type { RecordId, RecordMark, VctRecordBook, VctRecordEntry } from "../core/index.ts";
import { TeamLogo } from "./TeamLogo.tsx";

type RecordBookFilter = "all" | "individual" | "match_club" | "club_region" | "broken_career";

export interface RecordBookPanelProps {
  recordBook?: VctRecordBook | null;
  season: number;
  userClub: string;
  userRegion?: string;
  userPlayerName?: string;
  openCircuitNotice?: string | null;
}

function getVerificationTone(v: VctRecordEntry["verification"]): string {
  if (v === "confirmado") return "text-win";
  if (v === "sin_confirmar") return "text-warn";
  return "text-ink-muted";
}

function RecordEntryCard({
  entry,
  userClub,
  userPlayerName,
  season
}: {
  entry: VctRecordEntry;
  userClub: string;
  userPlayerName?: string;
  season: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const cur = entry.current;
  const brokenInCareer = Boolean(cur && cur.isOriginalSeed === false);
  const isMine = Boolean(
    cur &&
      cur.holders.some(
        (h) =>
          (userPlayerName && h.name.toLowerCase() === userPlayerName.toLowerCase()) ||
          h.club === userClub ||
          h.name === userClub
      )
  );
  const primaryClub = cur?.holders[0]?.club || (entry.scope !== "individual" ? cur?.holders[0]?.name : undefined);
  const hasLineage = entry.previousHolders.length > 0;

  return (
    <article
      className={`rounded-lg border bg-surface p-4 flex flex-col gap-3 transition-colors ${
        brokenInCareer
          ? "border-warn/55"
          : "border-line"
      }`}
    >
      {/* Top metadata line: clean unboxed text separated by middle dot */}
      <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono uppercase tracking-wider">
        <span className="text-ink-muted truncate">
          {entry.scope === "individual"
            ? "Individual"
            : entry.scope === "match"
              ? "Partido"
              : "Club"}{" "}
          ·{" "}
          <span className={getVerificationTone(entry.verification)}>
            {verificationLabel(entry.verification)}
          </span>
        </span>
        <span
          className={`shrink-0 font-semibold ${
            brokenInCareer ? "text-warn" : "text-ink-muted"
          }`}
        >
          {brokenInCareer
            ? `Batido T${cur?.season || season}`
            : cur?.isOriginalSeed
              ? "Marca VCT"
              : "Vigente"}
        </span>
      </div>

      {/* Headline + Tabular Value */}
      <div className="flex items-baseline justify-between gap-3 border-b border-line pb-2.5">
        <h3 className="font-display-vct text-base font-bold uppercase tracking-wide text-ink leading-tight">
          {entry.label}
        </h3>
        <div className="shrink-0 text-right font-mono tabular-nums">
          <span className={`text-2xl font-extrabold leading-none ${brokenInCareer ? "text-warn" : "text-ink"}`}>
            {cur ? formatRecordValue(entry.id, cur.value) : "—"}
          </span>
          <span className="ml-1 text-[11px] uppercase text-ink-muted">{entry.unit}</span>
        </div>
      </div>

      {/* Current holder(s) */}
      <div className="flex items-start gap-2.5">
        {primaryClub ? (
          <TeamLogo teamName={primaryClub} className="h-7 w-7 shrink-0 mt-0.5" />
        ) : (
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-line bg-canvas text-ink-muted">
            <Trophy className="h-3.5 w-3.5" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm font-semibold text-ink">
            <span>{cur ? formatRecordHolders(cur.holders) : "Sin marca registrada"}</span>
            {isMine && (
              <span className="font-mono text-[10px] font-bold uppercase text-vct">
                · TU CLUB
              </span>
            )}
            {cur?.wasDefeat && (
              <span className="font-mono text-[10px] font-semibold uppercase text-ink-muted">
                · Hazaña en derrota
              </span>
            )}
          </div>
          {cur?.context && (
            <p className="mt-0.5 font-mono text-[11px] text-ink-secondary leading-snug">
              {cur.context}
              {cur.date ? ` · ${cur.date}` : ""}
            </p>
          )}
          {entry.lanNote && (
            <p className="mt-1 font-mono text-[10.5px] text-ink-muted leading-snug">
              {entry.lanNote}
            </p>
          )}
        </div>
      </div>

      {/* Season Best (Tier 3) + Lineage Toggle */}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 font-mono text-[11px]">
        <div className="text-ink-muted min-w-0 truncate">
          Líder T{season}:{" "}
          {entry.seasonBest ? (
            <span className="text-ink tabular-nums font-semibold">
              {formatRecordValue(entry.id, entry.seasonBest.value)} {entry.unit} ·{" "}
              {formatRecordHolders(entry.seasonBest.holders)}
            </span>
          ) : (
            <span>Sin registros aún</span>
          )}
        </div>

        {hasLineage && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wide text-ink-secondary hover:text-ink transition-colors cursor-pointer shrink-0"
          >
            <History className="h-3 w-3" />
            <span>Historial ({entry.previousHolders.length})</span>
            {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
        )}
      </div>

      {/* Collapsible previous holders lineage */}
      {expanded && hasLineage && (
        <div className="border-t border-line pt-2 space-y-1.5 font-mono text-[11px]">
          {[...entry.previousHolders].reverse().map((prev, idx) => (
            <div
              key={`${entry.id}-prev-${idx}`}
              className="flex items-baseline justify-between gap-2 text-ink-secondary"
            >
              <span className="truncate">
                <strong className="text-ink tabular-nums">
                  {formatRecordValue(entry.id, prev.value)} {entry.unit}
                </strong>{" "}
                · {formatRecordHolders(prev.holders)}
              </span>
              <span className="shrink-0 text-[10px] text-ink-muted">
                {prev.date || (prev.season ? `T${prev.season}` : "Histórico")}
              </span>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}

export function RecordBookPanel({
  recordBook,
  season,
  userClub,
  userRegion,
  userPlayerName,
  openCircuitNotice
}: RecordBookPanelProps) {
  const [filter, setFilter] = useState<RecordBookFilter>("all");

  const entries = useMemo(() => {
    if (!recordBook?.worldRecords) return [];
    return RECORD_ORDER.map((id) => recordBook.worldRecords[id]).filter(Boolean);
  }, [recordBook]);

  const brokenInCareerCount = useMemo(
    () => entries.filter((e) => e.current && e.current.isOriginalSeed === false).length,
    [entries]
  );

  const filteredEntries = useMemo(() => {
    if (filter === "individual") return entries.filter((e) => e.scope === "individual");
    if (filter === "match_club") return entries.filter((e) => e.scope !== "individual");
    if (filter === "broken_career") {
      return entries.filter((e) => e.current && e.current.isOriginalSeed === false);
    }
    return entries;
  }, [entries, filter]);

  const clubMarks = useMemo(() => {
    if (!recordBook?.clubRecords?.[userClub]) return [] as Array<{ id: RecordId; label: string; unit: string; mark: RecordMark }>;
    const raw = recordBook.clubRecords[userClub];
    return RECORD_ORDER.filter((id) => Boolean(raw[id])).map((id) => ({
      id,
      label: recordBook.worldRecords[id]?.label || id,
      unit: recordBook.worldRecords[id]?.unit || "",
      mark: raw[id]!
    }));
  }, [recordBook, userClub]);

  const regionMarks = useMemo(() => {
    if (!userRegion || !recordBook?.regionRecords?.[userRegion]) {
      return [] as Array<{ id: RecordId; label: string; unit: string; mark: RecordMark }>;
    }
    const raw = recordBook.regionRecords[userRegion];
    return RECORD_ORDER.filter((id) => Boolean(raw[id])).map((id) => ({
      id,
      label: recordBook.worldRecords[id]?.label || id,
      unit: recordBook.worldRecords[id]?.unit || "",
      mark: raw[id]!
    }));
  }, [recordBook, userRegion]);

  const activeRematches = useMemo(
    () => (recordBook?.pendingRematches || []).filter((r) => !r.resolved).slice(-4),
    [recordBook]
  );

  if (!recordBook) return null;

  const tabs: Array<{ id: RecordBookFilter; label: string }> = [
    { id: "all", label: `Todos (${entries.length})` },
    { id: "individual", label: "Individuales" },
    { id: "match_club", label: "Partidos y Clubes" },
    { id: "club_region", label: "Club y Región" },
    { id: "broken_career", label: `Batidos en Carrera (${brokenInCareerCount})` }
  ];

  return (
    <section className="space-y-4">
      {/* Header & Filter Bar */}
      <div className="rounded-lg border border-line bg-surface p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-warn shrink-0" />
            <h2 className="font-display-vct text-xl font-bold uppercase tracking-wide text-ink">
              Libro de Récords Históricos VCT
            </h2>
          </div>
          <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
            Semilla oficial verificada (inicio {recordBook.startDate}) · {brokenInCareerCount} marca(s)
            mundial(es) batida(s) en esta carrera
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-md border px-2.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wide transition-colors cursor-pointer ${
                  active
                    ? "border-ink bg-ink text-canvas"
                    : "border-line-strong bg-canvas text-ink-secondary hover:border-warn/60 hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Transparent Migration / Open Circuit Notice */}
      {(recordBook.migrationNotice || openCircuitNotice) && (
        <div className="flex items-start gap-2.5 rounded-lg border border-line bg-surface px-4 py-3 font-mono text-[11.5px] text-ink-secondary">
          <Info className="h-4 w-4 text-warn shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            {openCircuitNotice && <p>{openCircuitNotice}</p>}
            {recordBook.migrationNotice && <p className="text-ink-muted">{recordBook.migrationNotice}</p>}
          </div>
        </div>
      )}

      {/* Pending Record Rematches Strip */}
      {activeRematches.length > 0 && (
        <div className="rounded-lg border border-vct/45 bg-surface px-4 py-3 space-y-2">
          <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-vct">
            <Flame className="h-3.5 w-3.5" />
            <span>Revanchas Históricas Pendientes</span>
          </div>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {activeRematches.map((rm) => (
              <div
                key={rm.id}
                className="flex items-center justify-between gap-2 border-t border-line pt-2 font-mono text-[11px] text-ink-secondary first:border-t-0 first:pt-0 md:first:border-t-0"
              >
                <span className="truncate">
                  <strong className="text-ink">{rm.dethronedName}</strong> ({rm.dethronedClub}) vs{" "}
                  <strong className="text-warn">{rm.newHolderName}</strong> ({rm.newHolderClub})
                </span>
                <span className="shrink-0 tabular-nums text-ink-muted">
                  {rm.recordLabel} ({rm.oldValue}→{rm.newValue})
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Content: World Records Grid OR Club/Region Tier 2 Breakdown */}
      {filter === "club_region" ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-lg border border-line bg-surface p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-line pb-2">
              <div className="flex items-center gap-2">
                <TeamLogo teamName={userClub} className="h-5 w-5" />
                <h3 className="font-display-vct text-base font-bold uppercase tracking-wide text-ink">
                  Récords de Franquicia · {userClub}
                </h3>
              </div>
              <span className="font-mono text-[10.5px] uppercase text-ink-muted">Nivel 2</span>
            </div>
            {clubMarks.length > 0 ? (
              <div className="divide-y divide-line">
                {clubMarks.map((item) => (
                  <div
                    key={`club-${item.id}`}
                    className="flex items-baseline justify-between gap-3 py-2 font-mono text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-ink">{item.label}</div>
                      <div className="text-[11px] text-ink-muted truncate">
                        {formatRecordHolders(item.mark.holders)} · {item.mark.context}
                      </div>
                    </div>
                    <div className="shrink-0 tabular-nums font-bold text-warn">
                      {formatRecordValue(item.id, item.mark.value)} {item.unit}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="font-mono text-xs text-ink-muted py-4">
                Juega partidos oficiales con {userClub} para empezar a registrar los récords de la franquicia.
              </p>
            )}
          </div>

          <div className="rounded-lg border border-line bg-surface p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-line pb-2">
              <h3 className="font-display-vct text-base font-bold uppercase tracking-wide text-ink">
                Récords de Liga Regional {userRegion ? `· VCT ${userRegion}` : ""}
              </h3>
              <span className="font-mono text-[10.5px] uppercase text-ink-muted">Nivel 2</span>
            </div>
            {regionMarks.length > 0 ? (
              <div className="divide-y divide-line">
                {regionMarks.map((item) => (
                  <div
                    key={`reg-${item.id}`}
                    className="flex items-baseline justify-between gap-3 py-2 font-mono text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-ink">{item.label}</div>
                      <div className="text-[11px] text-ink-muted truncate">
                        {formatRecordHolders(item.mark.holders)} · {item.mark.context}
                      </div>
                    </div>
                    <div className="shrink-0 tabular-nums font-bold text-ink">
                      {formatRecordValue(item.id, item.mark.value)} {item.unit}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="font-mono text-xs text-ink-muted py-4">
                Los récords de tu región se registran automáticamente al disputarse series oficiales del split.
              </p>
            )}
          </div>
        </div>
      ) : filteredEntries.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filteredEntries.map((entry) => (
            <RecordEntryCard
              key={entry.id}
              entry={entry}
              userClub={userClub}
              userPlayerName={userPlayerName}
              season={season}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-lg border border-line bg-surface px-6 py-10 text-center font-mono text-xs text-ink-muted">
          Todavía no se ha batido ningún récord mundial histórico en esta carrera. ¡Las marcas reales del VCT esperan ser superadas!
        </div>
      )}
    </section>
  );
}

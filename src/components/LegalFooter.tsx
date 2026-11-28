export function LegalFooter() {
  return (
    <footer className="mt-auto border-t border-line bg-canvas/80 px-4 sm:px-6 py-3">
      <div className="mx-auto max-w-[1520px] flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
        <p className="font-mono text-[10.5px] leading-relaxed text-ink-muted">
          VCT SIM 2027 es un proyecto comunitario sin fines de lucro creado bajo la política &apos;Legal Jibber Jabber&apos; de Riot Games. Música cortesía de Riot Games Music.
        </p>
        <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted/80 whitespace-nowrap shrink-0">
          Creator-Safe Audio · Riot Games Music
        </span>
      </div>
    </footer>
  );
}

/** A small label for options that are shown but not built yet. */
export function ComingSoon() {
  return <span className="rounded-full bg-table px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-graphite">Coming soon</span>;
}

/** The "post automatically" switch, shown switched off until posting to the platforms is connected. */
export function AutoPostOption() {
  return (
    <label className="flex cursor-not-allowed items-start gap-2 rounded-md border border-dashed border-line px-3 py-2 text-sm text-graphite">
      <input type="checkbox" disabled className="mt-0.5" />
      <span>
        <span className="flex flex-wrap items-center gap-2 font-medium text-ink/70">
          Post automatically at the scheduled time <ComingSoon />
        </span>
        <span className="block text-xs">For now, post it yourself and mark it as posted.</span>
      </span>
    </label>
  );
}

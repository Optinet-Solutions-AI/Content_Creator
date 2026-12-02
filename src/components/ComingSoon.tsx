/** A small label for options that are shown but not built yet. */
export function ComingSoon() {
  return <span className="rounded-sm bg-brand/10 px-1.5 py-px text-[11px] font-semibold whitespace-nowrap text-brand">Coming soon</span>;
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

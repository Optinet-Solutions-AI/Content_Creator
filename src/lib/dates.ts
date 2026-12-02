// Calendar dates in the viewer's own time zone. A "day" is a YYYY-MM-DD string.

const pad = (n: number) => String(n).padStart(2, "0");

export function ymd(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function hm(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Midnight at the start of a YYYY-MM-DD day, local time. */
export function parseDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** A local day and HH:MM time as an ISO timestamp. */
export function at(day: string, time: string): string {
  const [h, min] = time.split(":").map(Number);
  const d = parseDay(day);
  d.setHours(h || 0, min || 0, 0, 0);
  return d.toISOString();
}

export function addDays(d: Date, n: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + n);
  return out;
}

/** The Monday on or before a date. */
export function mondayOf(d: Date): Date {
  const out = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  out.setDate(out.getDate() - ((out.getDay() + 6) % 7));
  return out;
}

export function monthLabel(d: Date): string {
  return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

export function dayLabel(day: string): string {
  return parseDay(day).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

/**
 * Posting days for a campaign: `perWeek` days a week, spread evenly from Monday,
 * from the later of the start date and today to the end date, each at `time`.
 * Times already past are skipped.
 */
export function planDays(startsOn: string, endsOn: string, perWeek: number, time: string): string[] {
  const today = ymd(new Date());
  const first = parseDay(startsOn > today ? startsOn : today);
  const last = parseDay(endsOn);
  const offsets = Array.from({ length: perWeek }, (_, i) => Math.floor((i * 7) / perWeek));
  const out: string[] = [];
  for (let week = mondayOf(first); week <= last; week = addDays(week, 7)) {
    for (const offset of offsets) {
      const day = addDays(week, offset);
      const iso = at(ymd(day), time);
      if (day >= first && day <= last && Date.parse(iso) > Date.now()) out.push(iso);
    }
  }
  return out;
}

export const CAMPAIGN_COLORS = ["#3b5bdb", "#0b8a6a", "#c4264e", "#e8590c", "#7048e8", "#1098ad"];

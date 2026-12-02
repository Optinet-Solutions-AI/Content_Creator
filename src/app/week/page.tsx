import { Suspense } from "react";
import WeekView from "@/components/WeekView";

// The view reads today's date, so it renders per visit inside Suspense rather than at build time.
export default function WeekPage() {
  return (
    <Suspense fallback={<p className="px-5 py-8 text-sm text-graphite">Opening this week</p>}>
      <WeekView />
    </Suspense>
  );
}

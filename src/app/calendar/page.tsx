import { Suspense } from "react";
import CalendarView from "@/components/CalendarView";

export default function CalendarPage() {
  return (
    <Suspense fallback={<p className="px-5 py-8 text-sm text-graphite">Opening the calendar</p>}>
      <CalendarView />
    </Suspense>
  );
}

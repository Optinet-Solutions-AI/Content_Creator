import { Suspense } from "react";
import InsightsView from "@/components/InsightsView";

export default function InsightsPage() {
  return (
    <Suspense fallback={<p className="px-5 py-8 text-sm text-graphite">Opening insights</p>}>
      <InsightsView />
    </Suspense>
  );
}

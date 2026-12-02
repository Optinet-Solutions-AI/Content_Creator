import { Suspense } from "react";
import CampaignsView from "@/components/CampaignsView";

// The view reads today's date, so it renders per visit inside Suspense rather than at build time.
export default function CampaignsPage() {
  return (
    <Suspense fallback={<p className="px-5 py-8 text-sm text-graphite">Opening campaigns</p>}>
      <CampaignsView />
    </Suspense>
  );
}

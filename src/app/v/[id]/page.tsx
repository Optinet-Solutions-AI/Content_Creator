import { Suspense } from "react";
import Studio from "@/components/Studio";

export default function VideoPage() {
  return (
    <Suspense fallback={<p className="px-5 py-8 text-sm text-graphite">Opening the video</p>}>
      <Studio />
    </Suspense>
  );
}

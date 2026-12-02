import { Suspense } from "react";
import BrandView from "@/components/BrandView";

export default function BrandPage() {
  return (
    <Suspense fallback={<p className="px-5 py-8 text-sm text-graphite">Opening the brand</p>}>
      <BrandView />
    </Suspense>
  );
}

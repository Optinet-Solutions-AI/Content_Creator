import { Suspense } from "react";
import BrandView from "@/components/BrandView";

/** Reads the brand id inside the loading boundary, so the page shell can show straight away. */
async function Profile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BrandView key={id} brandId={id} />;
}

export default function BrandPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="px-8 py-10 text-sm text-graphite">Opening the brand</p>}>
      <Profile params={params} />
    </Suspense>
  );
}

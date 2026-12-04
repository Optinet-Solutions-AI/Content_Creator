import type { Metadata } from "next";
import { Instrument_Sans } from "next/font/google";
import { Suspense } from "react";
import Sidebar from "@/components/Sidebar";
import "./globals.css";

const sans = Instrument_Sans({ variable: "--font-sans-face", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Content creator",
  description: "Approve every frame before you pay for a video, then plan where it goes.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col md:flex-row">
        {/* The menu reads the current address, which on some routes is only known per visit. */}
        <Suspense fallback={<div className="hidden w-60 shrink-0 border-r border-line md:block" />}>
          <Sidebar />
        </Suspense>
        <main className="flex min-w-0 flex-1 flex-col">{children}</main>
      </body>
    </html>
  );
}

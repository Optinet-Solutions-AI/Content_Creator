import type { Metadata } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const schibsted = Schibsted_Grotesk({ variable: "--font-schibsted", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Content creator",
  description: "Approve every frame before you pay for a video.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${schibsted.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <header className="flex items-center gap-6 border-b border-line bg-sheet px-5 py-3">
          <Link href="/" className="text-base font-bold tracking-tight">
            Content creator
          </Link>
          <nav className="flex gap-5 text-sm font-medium text-graphite">
            <Link href="/" className="hover:text-ink">
              Videos
            </Link>
            <Link href="/models" className="hover:text-ink">
              Models
            </Link>
            <Link href="/guide" className="hover:text-ink">
              Guide
            </Link>
          </nav>
          <Link href="/new" className="btn btn-go ml-auto">
            New video
          </Link>
        </header>
        <main className="flex flex-1 flex-col">{children}</main>
      </body>
    </html>
  );
}

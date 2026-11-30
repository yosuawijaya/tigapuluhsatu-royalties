import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "TIGAPULUHSATU: Royalty Management",
  description:
    "Internal music royalty ledger, distributor CSV engine, split management, and artist portal for TIGAPULUHSATU.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen bg-[#F7F8F7] font-[family-name:var(--font-inter)] text-[#111613] antialiased selection:bg-[#187A32]/15 selection:text-[#187A32]">
        {children}
      </body>
    </html>
  );
}

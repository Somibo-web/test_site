import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kundali",
  description: "Planetary Position Validation & Kundali Calculator — Swiss Ephemeris, with NASA/JPL Horizons for small bodies.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "JPL Kundli Lab",
  description: "Planetary Position Validation & Kundli Calculator — dynamically sourced from NASA/JPL Horizons.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}

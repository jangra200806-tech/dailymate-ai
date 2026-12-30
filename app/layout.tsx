import type { Metadata, Viewport } from "next";
import { Instrument_Serif, Manrope } from "next/font/google";

import "./globals.css";

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
  display: "swap",
});

const title = "DailyMate AI — Make room for what matters";
const description =
  "DailyMate AI turns your priorities, energy, and available time into a realistic, guilt-free plan for the day.";

export const metadata: Metadata = {
  title: {
    default: title,
    template: "%s · DailyMate AI",
  },
  description,
  applicationName: "DailyMate AI",
  keywords: [
    "DailyMate AI",
    "AI daily planner",
    "daily planning",
    "time blocking",
    "priority planner",
    "energy-aware planning",
  ],
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "DailyMate AI",
    title,
    description,
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f3efe5",
  colorScheme: "light",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${manrope.variable} ${instrumentSerif.variable}`}>
      <body>{children}</body>
    </html>
  );
}

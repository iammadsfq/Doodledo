import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Lilita_One, Andika } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const lilitaOne = Lilita_One({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const andika = Andika({
  weight: ["400", "700"],
  subsets: ["latin"],
  variable: "--font-kid",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Doodledo",
  description: "Interactive drawing, reading, and treasure hunt app.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Doodledo",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#8fd3c8",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${plusJakarta.variable} ${lilitaOne.variable} ${andika.variable}`}
    >
      <body className="min-h-dvh bg-[var(--bg)] text-[var(--fg)]">
        {children}
      </body>
    </html>
  );
}

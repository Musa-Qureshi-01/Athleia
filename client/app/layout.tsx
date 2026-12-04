import type { Metadata } from "next";
import { Geist, Inter, JetBrains_Mono } from "next/font/google";
import { SiteAnalytics } from "@/components/ui/SiteAnalytics";
import "./globals.css";

const geistDisplay = Geist({
  variable: "--font-display",
  subsets: ["latin"],
});

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Axios",
  description:
    "An intelligence layer connecting organizational knowledge, engineering context, and industrial operations.",
  keywords: [
    "Industrial AI",
    "Enterprise Intelligence",
    "Knowledge Discovery",
    "Engineering Context",
    "Grounded AI",
  ],
  openGraph: {
    title: "Axios",
    description:
      "Trust. Precision. Industrial Intelligence. Grounded AI reasoning for enterprise engineering operations.",
    type: "website",
    images: [{ url: "/icon.png", width: 512, height: 512 }],
  },
  twitter: {
    card: "summary",
    images: ["/icon.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistDisplay.variable} ${inter.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body
        className="bg-bg-primary text-text-primary antialiased"
        suppressHydrationWarning
      >
        {children}
        <SiteAnalytics />
      </body>
    </html>
  );
}

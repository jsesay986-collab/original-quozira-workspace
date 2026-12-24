import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { NativeAppMode } from "@/components/native-app-mode";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Quozira Workspace",
  description: "Secure workspace for Quozira staff and clients.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/quozira-icon-20261224.svg", type: "image/svg+xml" },
      { url: "/quozira-icon-48-20261224.png", sizes: "48x48", type: "image/png" },
      { url: "/quozira-icon-96-20261224.png", sizes: "96x96", type: "image/png" },
      { url: "/quozira-icon-144-20261224.png", sizes: "144x144", type: "image/png" },
    ],
    shortcut: ["/quozira-icon-20261224.svg"],
    apple: [
      { url: "/apple-touch-icon-180-20261224.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#102d50",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const organizationJsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Quozira",
    url: "https://quozira.com/",
    logo: "https://workspace.quozira.com/quozira-icon-512-20261224.png",
  };

  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <script
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
          type="application/ld+json"
        />
        <NativeAppMode />
        {children}
      </body>
    </html>
  );
}

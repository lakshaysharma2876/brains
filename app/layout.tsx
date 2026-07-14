import type { Metadata, Viewport } from "next";
import "./globals.css";

const clientName = process.env.NEXT_PUBLIC_BRAINHQ_CLIENT_NAME || process.env.BRAINHQ_CLIENT_NAME || "Client";

export const metadata: Metadata = {
  title: `BrainHQ | ${clientName}`,
  description: `BrainHQ private AI memory and source-backed knowledge graph for ${clientName}.`,
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico",
    apple: "/apple-touch-icon.png"
  }
};


//
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#050607"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

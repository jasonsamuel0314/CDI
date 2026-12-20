import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Troop 61 Events", template: "%s · Troop 61" },
  description: "Troop 61, Stony Point, NY — trip sign-ups and payments.",
  applicationName: "Troop 61 Events",
  appleWebApp: { capable: true, title: "Troop 61", statusBarStyle: "default" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#003F87",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="backdrop antialiased">{children}</body>
    </html>
  );
}

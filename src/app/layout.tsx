import "./globals.css";
import type { Metadata, Viewport } from "next";
import { BottomNav } from "@/components/BottomNav";
import { AddExpenseSheet } from "@/components/AddExpenseSheet";
import { AppBootstrap } from "@/components/AppBootstrap";
import { InstallHint } from "@/components/InstallHint";
import { DemoBanner } from "@/components/DemoBanner";

export const metadata: Metadata = {
  title: "Splitty",
  description: "Shared expense tracker for the house",
  applicationName: "Splitty",
  appleWebApp: {
    capable: true,
    title: "Splitty",
    statusBarStyle: "default",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  // Lets the page see the real safe-area insets (home indicator, rounded
  // corners, notch) so the bottom nav can sit clear of them.
  viewportFit: "cover",
  themeColor: "#FF00B7",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <DemoBanner />
        <div className="app-shell mx-auto flex min-h-screen max-w-xl flex-col">
          <AppBootstrap>{children}</AppBootstrap>
        </div>
        <BottomNav />
        <AddExpenseSheet />
        <InstallHint />
      </body>
    </html>
  );
}

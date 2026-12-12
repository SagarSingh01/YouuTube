import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import Header from "@/components/Header";
import Sidebar from "@/components/Sidebar";
import MobileNavigation from "@/components/MobileNavigation";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AuthProvider } from "@/lib/AuthContext"
import SecurityChallenge from "@/components/SecurityChallenge"
import { Toaster } from "sonner";

export const metadata: Metadata = {
  title: { default: "YouuTube — Watch, share, and discover", template: "%s | YouuTube" },
  description: "YouuTube is your home for videos from creators and communities you follow.",
  applicationName: "YouuTube",
  icons: { icon: "/icon.svg", shortcut: "/icon.svg", apple: "/icon.svg" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
    >
      <body className="min-h-screen bg-background pb-[calc(4rem+env(safe-area-inset-bottom))] text-foreground md:pb-0">
        <AuthProvider>
          <ThemeProvider>
            <Suspense fallback={null}>
              <Header />
            </Suspense>
            <SecurityChallenge />
            <Toaster position="top-center" offset={76} closeButton richColors />
            <Suspense fallback={null}>
              <Sidebar />
            </Suspense>
            <Suspense fallback={null}>
              <MobileNavigation />
            </Suspense>
            {children}
          </ThemeProvider>
        </AuthProvider>
      </body>
    </html>
  );
}

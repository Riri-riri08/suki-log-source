import type { Metadata, Viewport } from "next";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ServiceWorkerRegister } from "@/components/service-worker-register";
import "./globals.css";

export const metadata: Metadata = {
  title: "スキログ | Suki-log",
  description: "推しの予定が勝手に集まる。YouTube・X・公式サイトの投稿から日付を読み取って、カレンダーに並べます。",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "スキログ",
  },
  icons: {
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#0E0F11" },
  ],
  // 画面の端まで背景を伸ばす。ホームバーなどとの重なりは env(safe-area-inset-*) で避ける
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ja"
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <ServiceWorkerRegister />
        <TooltipProvider>{children}</TooltipProvider>
      </body>
    </html>
  );
}

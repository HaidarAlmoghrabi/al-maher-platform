import type { Metadata, Viewport } from "next";
import { ServiceWorkerRegister } from "./service-worker-register";
import "./globals.css";

export const metadata: Metadata = {
  title: "الماهر بالقرآن | جامع الإيمان",
  description: "إدارة دورة الماهر بالقرآن - جامع الإيمان، المزرعة",
  manifest: "/manifest.json",
  appleWebApp: { capable: true, title: "الماهر", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/icon-192.png", sizes: "192x192" }, { url: "/icon-512.png", sizes: "512x512" }],
    apple: "/icon-192.png",
  },
};

export const viewport: Viewport = {
  colorScheme: "only light",
  viewportFit: "cover",
  themeColor: "#0F2822",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `window.addEventListener("beforeinstallprompt",function(event){event.preventDefault();window.__deferredPrompt=event;window.dispatchEvent(new Event("al-maher-install-prompt"));},{capture:true});`,
          }}
        />
      </head>
      <body><ServiceWorkerRegister />{children}</body>
    </html>
  );
}

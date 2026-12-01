import type { Metadata } from "next";
import { ServiceWorkerRegister } from "./service-worker-register";
import "./globals.css";

export const metadata: Metadata = {
  title: "الماهر بالقرآن | جامع الإيمان",
  description: "إدارة دورة الماهر بالقرآن - جامع الإيمان، المزرعة",
  manifest: "/manifest.json",
  appleWebApp: { capable: true, title: "الماهر", statusBarStyle: "black-translucent" },
  icons: { icon: "/logo.png", apple: "/logo.png" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body><ServiceWorkerRegister />{children}</body>
    </html>
  );
}

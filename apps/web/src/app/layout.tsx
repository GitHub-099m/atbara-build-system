import type { Metadata } from "next";
import "./globals.css";
import "./projects-premium.css";
import "./clients-premium.css";
import "./home-layout-fix.css";

export const metadata: Metadata = {
  title: "منصة إدارة مشاريع البناء | عطبرة",
  description: "إدارة مشاريع البناء والمراحل والتنفيذ والمقاولين والتكاليف في منصة هندسية موحدة للسوق السوداني",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}

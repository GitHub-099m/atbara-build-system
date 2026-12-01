import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "منصة حاسبة البناء | عطبرة",
  description: "إدارة مشاريع البناء وحصر الكميات والتكاليف",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}

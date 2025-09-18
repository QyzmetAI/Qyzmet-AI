import type { Metadata } from "next";
import type { ReactNode } from "react";
import "../styles/globals.css";

export const metadata: Metadata = {
  title: "Qyzmet AI",
  description: "Корпоративный ассистент для госслужащих Казахстана",
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="ru">
      <body className="bg-surface text-text-primary">
        <main className="min-h-screen">{children}</main>
      </body>
    </html>
  );
}

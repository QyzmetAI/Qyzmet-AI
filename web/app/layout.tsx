import type { Metadata } from "next";
import type { ReactNode } from "react";
import { FALLBACK_LANGUAGE } from "@qyzmet/i18n";

import "../styles/globals.css";
import { I18nProvider } from "./providers";
import { LanguageToggle } from "../components/LanguageToggle";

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
    <html lang={FALLBACK_LANGUAGE}>
      <body className="bg-surface text-text-primary">
        <I18nProvider>
          <div className="flex min-h-screen flex-col">
            <header className="border-b border-border/60 bg-surface/80 backdrop-blur">
              <div className="mx-auto flex w-full max-w-5xl justify-center px-6 py-3">
                <LanguageToggle />
              </div>
            </header>
            <main className="flex-1">{children}</main>
          </div>
        </I18nProvider>
      </body>
    </html>
  );
}

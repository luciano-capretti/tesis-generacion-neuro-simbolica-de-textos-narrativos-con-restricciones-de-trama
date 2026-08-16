import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

// ─────────────────────────────────────────────────────────────────────────────
// PRIMITIVE · PageShell
// ─────────────────────────────────────────────────────────────────────────────

interface PageShellProps {
  children: ReactNode;
  /** Chrome superior (Header), renderizado fuera de <main>. */
  header?: ReactNode;
  /** Chrome inferior (Footer), renderizado fuera de <main>. */
  footer?: ReactNode;
}

export function PageShell({ children, header, footer }: PageShellProps) {
  const { t } = useTranslation();
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-480 flex-col bg-bg px-4 py-8 sm:px-6 sm:py-10 lg:px-10 xl:px-14 2xl:px-20">
      <a href="#main-content" className="skip-link">
        {t("common.skipToContent")}
      </a>
      {header}
      <main id="main-content" tabIndex={-1} className="flex-1">
        {children}
      </main>
      {footer}
    </div>
  );
}

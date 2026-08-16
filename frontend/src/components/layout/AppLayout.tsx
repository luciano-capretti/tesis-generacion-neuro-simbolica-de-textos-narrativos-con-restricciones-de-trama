import { Outlet } from "react-router-dom";
import { PageShell } from "@/components/primitives";
import { Header } from "./Header";
import { Footer } from "./Footer";

// ─────────────────────────────────────────────────────────────────────────────
// LAYOUT · AppLayout
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Layout route del chrome autenticado: monta el shell (PageShell) con Header y
 * Footer una sola vez, y renderiza la página activa en el <Outlet/>. Reemplaza
 * el patrón duplicado `<PageShell><AppTop/>…</PageShell>` por página.
 */
export function AppLayout() {
  return (
    <PageShell header={<Header />} footer={<Footer />}>
      <Outlet />
    </PageShell>
  );
}

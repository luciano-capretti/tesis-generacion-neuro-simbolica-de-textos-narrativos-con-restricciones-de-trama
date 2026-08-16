import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { isRouteErrorResponse, useNavigate, useRouteError } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · RouteErrorBoundary
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Pantalla de error a nivel de router. Atrapa:
 * - 404 de rutas no existentes (y de lazy chunks que se quedaron stale
 *   despues de un deploy: el chunk responde 404 → ChunkLoadError).
 * - Errores inesperados thrown dentro de los componentes de ruta.
 *
 * Reemplaza el default de React Router ("Hey developer 👋") para que el
 * usuario final nunca vea ese texto de debug.
 */
export function RouteErrorBoundary() {
  const error = useRouteError();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const isChunkError =
    error instanceof Error &&
    /ChunkLoadError|Failed to fetch dynamically imported module|Loading chunk/i.test(error.message);
  const is404 = isRouteErrorResponse(error) && error.status === 404;

  // ChunkLoadError suele dispararse al cambiar de pestaña (browser cancela
  // el fetch del chunk) o tras un deploy. En vez de mostrar la pantalla de
  // error, llevamos al usuario a Home — está en el bundle inicial, así que
  // siempre se renderiza. Toast informativo para que entienda el salto.
  useEffect(() => {
    if (!isChunkError) return;
    if (window.location.pathname === "/") return;
    toast.info(t("routeError.staleBody"));
    navigate("/", { replace: true });
  }, [isChunkError, navigate, t]);

  const title = isChunkError
    ? t("routeError.staleTitle")
    : is404
      ? t("routeError.notFoundTitle")
      : t("routeError.genericTitle");
  const body = isChunkError
    ? t("routeError.staleBody")
    : is404
      ? t("routeError.notFoundBody")
      : t("routeError.genericBody");
  const primary = isChunkError ? t("routeError.reload") : t("routeError.goHome");

  function onPrimary() {
    if (isChunkError) {
      window.location.reload();
      return;
    }
    navigate("/");
  }

  return (
    <main className="min-h-dvh bg-bg text-ink">
      <div className="mx-auto flex min-h-dvh max-w-140 flex-col items-center justify-center px-6 text-center">
        <p className="font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
          {t("routeError.eyebrow")}
        </p>
        <h1 className="mt-4 font-display text-[clamp(28px,8vw,44px)] leading-none tracking-tight text-ink italic">
          {title}
        </h1>
        <p className="text-ink-2 mt-4 font-serif text-base leading-relaxed">{body}</p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
          <Button variant="default" type="button" size="default" onClick={onPrimary}>
            {primary}
          </Button>
          {!isChunkError ? (
            <Button
              variant="ghost"
              type="button"
              size="default"
              onClick={() => window.location.reload()}
            >
              {t("routeError.reload")}
            </Button>
          ) : null}
        </div>
      </div>
    </main>
  );
}

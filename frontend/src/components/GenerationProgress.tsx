import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Progress } from "./ui/progress";
import { Button } from "./ui/button";
import { cn } from "../lib/cn";
import { useSimulatedProgress, type SimulatedProgressPace } from "@/hooks/useSimulatedProgress";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · GenerationProgress
// ─────────────────────────────────────────────────────────────────────────────

export type GenerationProgressProps = {
  active: boolean;
  /** `full` = cuento completo (barra más lenta); `refine` = mejora por fragmento (más rápida). */
  pace?: SimulatedProgressPace;
  /** Título o estado principal (p. ej. “Generando…”). */
  message?: string;
  /** Línea secundaria (p. ej. “Puede tardar unos segundos…”). */
  hint?: string;
  /** Barra más fina y menos espacio (burbuja de refinamiento). */
  dense?: boolean;
  /**
   * `footer`: variante compacta para el pie del drawer de revisión del pedido.
   * `default`: sobre fondo claro de la app.
   */
  tone?: "default" | "footer";
  className?: string;
  /** Si `active` se mantiene mas alla de este ms, mostramos un aviso de "esto esta tardando". Default: 120000 (2 min). */
  stalledAfterMs?: number;
  /** Mensaje de aviso cuando se supera `stalledAfterMs`. Default: copia hardcoded. */
  stalledMessage?: string;
  /** Si esta presente, se muestra un boton "Reintentar" cuando aparece el aviso. */
  onRetry?: () => void;
  /** Label del boton de reintento. Default: "Reintentar". */
  retryLabel?: string;
};

export function GenerationProgress({
  active,
  pace = "full",
  message,
  hint,
  dense,
  tone = "default",
  className,
  stalledAfterMs = 120_000,
  stalledMessage,
  onRetry,
  retryLabel,
}: GenerationProgressProps) {
  const { t } = useTranslation();
  const percent = useSimulatedProgress(active, pace);
  const show = active || percent > 0;
  const onFooter = tone === "footer";
  const ariaLabel = message ?? hint ?? t("common.generationProgressAria");

  const [isStalled, setIsStalled] = useState(false);
  useEffect(() => {
    if (!active) {
      setIsStalled(false);
      return;
    }
    const handle = window.setTimeout(() => setIsStalled(true), stalledAfterMs);
    return () => window.clearTimeout(handle);
  }, [active, stalledAfterMs]);

  if (!show) return null;

  const trackH = dense ? "h-0.5" : "h-1";

  return (
    <div
      role="region"
      aria-busy={active}
      aria-live={active ? "polite" : undefined}
      className={cn(dense ? "space-y-1.5" : "space-y-2", className)}
    >
      {message || hint ? (
        <div className="space-y-0.5">
          {message ? (
            <p
              className={cn(
                "font-serif text-sm leading-snug",
                onFooter ? "text-bg" : "text-ink",
              )}
            >
              {message}
            </p>
          ) : null}
          {hint ? (
            <p
              className={cn(
                "font-mono text-xxs tracking-widest uppercase",
                onFooter ? "text-bg/75" : "text-ink-mute",
              )}
            >
              {hint}
            </p>
          ) : null}
        </div>
      ) : null}
      <div className="flex items-center gap-3">
        <Progress
          value={percent}
          aria-label={ariaLabel}
          className={cn(
            "flex-1 overflow-hidden rounded-full",
            onFooter ? "bg-bg/18" : "bg-line-soft",
            trackH,
            "[&>*]:bg-accent [&>*]:transition-transform [&>*]:duration-200 [&>*]:ease-out motion-reduce:[&>*]:transition-none",
          )}
        />
        <span
          className={cn(
            "tnum shrink-0 text-right font-mono tabular-nums",
            dense ? "min-w-13 text-xs" : "min-w-15 text-xs",
            onFooter ? "text-bg/85" : "text-ink-soft",
          )}
          aria-hidden="true"
        >
          {percent.toFixed(2)} %
        </span>
      </div>
      {isStalled ? (
        <div
          data-testid="generation-stalled"
          role="status"
          className={cn(
            "flex flex-wrap items-center gap-3 pt-1",
            "font-mono text-xxs tracking-widest uppercase",
            onFooter ? "text-bg/85" : "text-ink-mute",
          )}
        >
          <span>{stalledMessage ?? t("common.generationStalled")}</span>
          {onRetry ? (
            <Button
              type="button"
              variant="link"
              onClick={onRetry}
              className={cn(
                "h-auto p-0 underline decoration-dotted underline-offset-2",
                onFooter ? "text-bg" : "text-accent",
              )}
            >
              {retryLabel ?? t("common.retry")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

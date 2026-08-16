import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// LIBRARY · LibraryEmpty
// ─────────────────────────────────────────────────────────────────────────────

export type LibraryEmptyProps = {
  className?: string;
};

/**
 * Estado vacío de la biblioteca: estantería descubierta (solo la
 * baseline) con un post-it amarillo pegado encima invitando a generar
 * el primer cuento. CTAs llevan a /requerimiento y /evaluadores.
 */
export function LibraryEmpty({ className }: LibraryEmptyProps) {
  const { t } = useTranslation();
  return (
    <div className={cn("relative", className)}>
      <div className="px-12">
        <div className="relative flex min-h-85 items-end justify-center">
          <div
            role="note"
            aria-label={t("myGen.emptyList")}
            className={cn(
              "relative mx-auto w-full max-w-95 -rotate-[1.2deg]",
              "px-7 pt-6 pb-7 text-ink",
              "shadow-[0_14px_28px_oklch(0.22_0.02_75_/_0.22),0_4px_10px_oklch(0.2_0.02_75_/_0.14)]",
              "bg-[linear-gradient(180deg,oklch(0.95_0.085_95)_0%,oklch(0.92_0.100_92)_100%)]",
              "mb-16",
            )}
            style={{
              clipPath:
                "polygon(0 0, 100% 0, 100% calc(100% - 14px), calc(100% - 14px) 100%, 0 100%)",
            }}
          >
            <span
              aria-hidden
              className="absolute -top-2 left-1/2 h-4.5 w-18 -translate-x-1/2 rotate-[-2deg] rounded-xs bg-[oklch(0.90_0.015_85_/_0.75)] shadow-[0_2px_4px_oklch(0_0_0_/_0.08)]"
            />
            <p className="mb-2 font-mono text-xxs tracking-caps text-[oklch(0.40_0.08_60)] uppercase">
              {t("myGen.emptyEyebrow")}
            </p>
            <h2 className="m-0 mb-3 font-display text-2xl leading-none tracking-normal text-[oklch(0.22_0.03_55)] italic">
              {t("myGen.emptyList")}
            </h2>
            <p className="m-0 mb-5 font-serif text-sm leading-relaxed text-[oklch(0.30_0.03_55)]">
              {t("myGen.emptyListBody")}
            </p>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/requerimiento"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium no-underline",
                  "bg-[oklch(0.32_0.04_55)] text-[oklch(0.97_0.015_85)]",
                  "transition-[transform,background-color] duration-150 ease-out",
                  "hover:-translate-y-px hover:bg-[oklch(0.22_0.03_55)]",
                )}
              >
                {t("myGen.emptyCtaRequerimiento")} <span aria-hidden>→</span>
              </Link>
              <Link
                to="/evaluadores"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium no-underline",
                  "border border-[oklch(0.40_0.06_55_/_0.45)] text-[oklch(0.28_0.04_55)]",
                  "transition-[transform,background-color] duration-150 ease-out",
                  "hover:-translate-y-px hover:bg-[oklch(0.92_0.08_92)]",
                )}
              >
                {t("myGen.emptyCtaEvaluadores")} <span aria-hidden>→</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
      <div
        aria-hidden
        className="mx-12 h-2 rounded-xs shadow-shelf"
        style={{
          background:
            "linear-gradient(180deg, oklch(from var(--ink) calc(l + 0.08) c h) 0%, var(--ink) 100%)",
        }}
      />
    </div>
  );
}

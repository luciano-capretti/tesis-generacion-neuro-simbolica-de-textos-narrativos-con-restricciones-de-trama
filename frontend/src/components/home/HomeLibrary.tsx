import { Link } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
import { DeskLamp } from "./DeskLamp";

// ─────────────────────────────────────────────────────────────────────────────
// HOME · Library
// ─────────────────────────────────────────────────────────────────────────────

// Seeds module-scope: la forma de la escena es fija entre renders; el texto
// se resuelve por índice i18n en cada render (coste trivial).
const STACK = [
  { w: 188, c: "oklch(0.38 0.06 250)", serial: "REQ-042" },
  { w: 172, c: "oklch(0.40 0.07 150)", serial: "REQ-041" },
  { w: 196, c: "oklch(0.46 0.11 40)", serial: "REQ-040" },
  { w: 164, c: "oklch(0.36 0.05 80)", serial: "REQ-039" },
] as const;

const SHELF = [
  "oklch(0.42 0.09 35)",
  "oklch(0.38 0.06 250)",
  "oklch(0.40 0.07 150)",
  "oklch(0.36 0.05 80)",
  "oklch(0.34 0.08 320)",
  "oklch(0.44 0.07 35)",
  "oklch(0.30 0.04 250)",
] as const;

function SecLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link
      to={to}
      className="border-b border-transparent font-mono text-xxs tracking-widest text-ink-mute uppercase transition-colors hover:border-accent hover:text-accent-ink"
    >
      {children} <span aria-hidden>→</span>
    </Link>
  );
}

/** "Lo que escribís queda" (§03) — biblioteca como escena única. */
export function HomeLibrary() {
  const { t } = useTranslation();
  const stack = t("home.library.stack", { returnObjects: true }) as string[];
  const shelf = t("home.library.shelf", { returnObjects: true }) as string[];

  return (
    <section
      aria-label={t("home.library.folio")}
      className="mt-2 grid items-end gap-12 border-t border-line pt-8 pb-4 md:grid-cols-[0.9fr_1.1fr]"
    >
      <div>
        <p className="mb-3 flex items-baseline gap-3 font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
          <b className="font-display text-base leading-none font-normal text-accent-ink italic">
            §03
          </b>
          {t("home.library.folio")}
        </p>
        <h3 className="mb-3 max-w-[18ch] font-display text-2xl leading-none font-normal tracking-tight text-ink [&_em]:text-accent-ink [&_em]:italic">
          <Trans i18nKey="home.library.title" components={{ 1: <em /> }} />
        </h3>
        <p className="mb-5 max-w-[46ch] font-serif text-base leading-relaxed text-ink-soft">
          {t("home.library.lede")}
        </p>
        <div className="flex gap-6">
          <SecLink to="/mis-generaciones">{t("home.library.linkLibrary")}</SecLink>
          <SecLink to="/mis-generaciones">{t("home.library.linkShelf")}</SecLink>
        </div>
      </div>

      {/* escena (decorativa) */}
      <div className="relative overflow-hidden pt-4" aria-hidden>
        <div className="flex items-end justify-end gap-8">
          <DeskLamp />

          {/* pila */}
          <div className="flex flex-col items-center gap-0.5">
            {STACK.map((b, i) => (
              <div
                key={b.serial}
                className="flex h-6.5 items-center justify-between rounded-xs px-3 shadow-[inset_0_-3px_0_oklch(0_0_0/0.18)]"
                style={{ width: b.w, background: b.c }}
              >
                <span className="font-display text-xs whitespace-nowrap text-white/90 italic">
                  {stack[i]}
                </span>
                <span className="ml-3 font-mono text-mini tracking-widest text-white/60">
                  {b.serial}
                </span>
              </div>
            ))}
          </div>

          {/* estante */}
          <div className="flex items-end gap-1">
            {SHELF.map((c, i) => (
              <div
                key={i}
                className="relative flex h-27 w-6 items-end justify-center rounded-t-xs pb-2 shadow-[inset_-3px_0_0_oklch(0_0_0/0.14)] transition-transform duration-200 ease-out hover:-translate-y-1.5 motion-reduce:hover:translate-y-0 before:absolute before:top-1.5 before:right-1 before:left-1 before:h-px before:bg-white/35"
                style={{ background: c }}
              >
                <span className="max-h-21 overflow-hidden rotate-180 font-display text-mini whitespace-nowrap text-white/88 italic [writing-mode:vertical-rl]">
                  {shelf[i]}
                </span>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-0.5 h-2 rounded-xs bg-[linear-gradient(180deg,oklch(0.40_0.05_55),oklch(0.30_0.04_50))] shadow-[0_6px_14px_-4px_oklch(0.2_0.02_60/0.4)]" />
        <div className="h-2.5 bg-[radial-gradient(ellipse_at_70%_0%,oklch(0_0_0/0.12),transparent_70%)]" />
      </div>
    </section>
  );
}

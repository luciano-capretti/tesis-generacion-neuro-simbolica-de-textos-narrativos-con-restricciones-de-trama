import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";
import { ARC_PATHS, ROMANS, type ArcItem } from "../shared";
import { SectionHead } from "./SectionHead";

// ─────────────────────────────────────────────────────────────────────────────
// DOCUMENTACIÓN · ArcsSection
// ─────────────────────────────────────────────────────────────────────────────

export function ArcsSection() {
  const { t } = useTranslation();
  const items = t("doc.arcs.items", { returnObjects: true }) as ArcItem[];

  return (
    <section id="arcs" className="scroll-mt-16">
      <SectionHead
        roman={ROMANS[4]}
        eyebrow={t("doc.arcs.eyebrow")}
        title={t("doc.arcs.title")}
        lede={t("doc.arcs.lede")}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((a, i) => (
          <article
            key={a.term}
            className={cn(
              "group overflow-hidden rounded-sm border border-line bg-surface",
              "transition duration-200 ease-out",
              "hover:-translate-y-0.5 hover:shadow-md",
            )}
          >
            <div aria-hidden className="border-b border-line bg-bg-sunk px-4 pt-3 pb-1">
              <svg viewBox="0 0 150 56" preserveAspectRatio="none" className="block h-14 w-full">
                <line x1="0" y1="48" x2="150" y2="48" className="stroke-line" strokeWidth={1} />
                <path
                  d={ARC_PATHS[i]}
                  fill="none"
                  className="stroke-accent"
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <div className="flex justify-between font-mono text-xxs tracking-widest text-ink-faint uppercase">
                <span>{t("doc.arcs.axisStart")}</span>
                <span>{t("doc.arcs.axisEnd")}</span>
              </div>
            </div>
            <div className="p-5">
              <h3 className="m-0 mb-2 font-display text-xl leading-none font-normal tracking-tight text-ink italic">
                {a.term}
              </h3>
              <p className="text-ink-2 m-0 font-serif text-sm leading-relaxed text-pretty">
                {a.def}
              </p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

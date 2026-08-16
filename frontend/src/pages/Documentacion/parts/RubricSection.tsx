import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";
import { ROMANS, RUBRIC_PEAKS, type RubricItem } from "../shared";
import { SectionHead } from "./SectionHead";

// ─────────────────────────────────────────────────────────────────────────────
// DOCUMENTACIÓN · RubricSection
// ─────────────────────────────────────────────────────────────────────────────

export function RubricSection() {
  const { t } = useTranslation();
  const items = t("doc.rubric.items", { returnObjects: true }) as RubricItem[];

  return (
    <section id="rubrica" className="scroll-mt-16">
      <SectionHead
        roman={ROMANS[2]}
        eyebrow={t("doc.rubric.eyebrow")}
        title={t("doc.rubric.title")}
        lede={t("doc.rubric.lede")}
      />
      <div className="grid gap-3">
        {items.map((r, i) => {
          const peak = RUBRIC_PEAKS[i] ?? 7;
          return (
            <article
              key={r.num}
              className={cn(
                "grid gap-x-6 gap-y-4 rounded-md border border-line bg-surface p-5",
                "sm:grid-cols-[minmax(0,210px)_1fr_minmax(0,210px)] sm:items-center",
              )}
            >
              <div className="min-w-0">
                <h4 className="m-0 font-display text-lg leading-none font-normal tracking-tight text-ink italic">
                  {r.name}
                </h4>
                <p className="text-ink-2 m-0 mt-1 font-serif text-sm leading-normal text-pretty">
                  {r.desc}
                </p>
              </div>

              <div className="min-w-0">
                <div aria-hidden className="flex items-end gap-0.5">
                  {Array.from({ length: 10 }).map((_, j) => {
                    const isPeak = j === peak - 1;
                    const on = j < peak;
                    return (
                      <span
                        key={j}
                        className={cn(
                          "flex-1 rounded-[1px]",
                          isPeak ? "h-[13px] bg-accent" : on ? "h-2.5 bg-ink" : "h-2.5 bg-line",
                        )}
                      />
                    );
                  })}
                </div>
                <div className="mt-1.5 flex justify-between gap-2 font-mono text-xxs tracking-wider text-ink-faint uppercase">
                  <span>1 · {r.lowAnchor}</span>
                  <span>10 · {r.highAnchor}</span>
                </div>
              </div>

              <p
                className={cn(
                  "text-ink-2 m-0 border-t border-line pt-3 font-serif text-sm leading-normal text-pretty",
                  "sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4",
                )}
              >
                <span className="font-medium text-ink not-italic">{t("doc.rubric.penaltyLabel")}</span>{" "}
                {r.penalty}
              </p>
            </article>
          );
        })}
      </div>
    </section>
  );
}

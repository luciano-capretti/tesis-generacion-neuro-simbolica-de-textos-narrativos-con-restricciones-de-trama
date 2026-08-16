import { useTranslation } from "react-i18next";
import { spineTheme } from "@/lib/spineTheme";
import { cn } from "@/lib/cn";
import { ROMANS, type ModeItem } from "../shared";
import { SectionHead } from "./SectionHead";
import { Callout } from "./Callout";
import { Eyebrow } from "@/components/primitives";

// ─────────────────────────────────────────────────────────────────────────────
// DOCUMENTACIÓN · ModesSection
// ─────────────────────────────────────────────────────────────────────────────

export function ModesSection() {
  const { t } = useTranslation();
  const items = t("doc.modes.items", { returnObjects: true }) as ModeItem[];

  return (
    <section id="modos" className="scroll-mt-16">
      <SectionHead
        roman={ROMANS[1]}
        eyebrow={t("doc.modes.eyebrow")}
        title={t("doc.modes.title")}
        lede={t("doc.modes.lede")}
      />
      <div className="grid gap-4 md:grid-cols-2">
        {items.map((m, i) => {
          const theme = spineTheme(m.num, m.num);
          return (
            <article
              key={m.num}
              className={cn(
                "relative overflow-hidden rounded-md border border-line bg-surface",
                "p-6 transition duration-200 ease-out",
                "hover:-translate-y-0.5 hover:shadow-md",
              )}
            >
              <span
                aria-hidden
                className="absolute inset-y-0 left-0 w-1.5"
                style={{ background: theme.bg }}
              />
              <div className="grid grid-cols-[auto_1fr] items-baseline gap-4">
                <span
                  className="font-display text-[var(--doc-mode-num)] leading-none italic select-none"
                  style={{ fontSize: "72px", fontWeight: 400 }}
                  aria-hidden
                >
                  {String(i).padStart(2, "0")}
                </span>
                <div className="min-w-0">
                  <Eyebrow tracking="tight" className="m-0 mb-1 text-ink-mute">
                    {m.num}
                  </Eyebrow>
                  <h3 className="m-0 mb-3 font-display text-xl leading-none font-normal tracking-normal text-ink italic">
                    {m.title}
                  </h3>
                </div>
              </div>
              <div className="text-ink-2 mt-2 space-y-2 font-serif text-sm leading-relaxed text-pretty">
                {m.body.map((para, pi) => (
                  <p key={pi} className="m-0">
                    {para}
                  </p>
                ))}
              </div>
              <p className="mt-3 flex items-start gap-2 rounded-sm border border-line-soft bg-bg-sunk px-3 py-2 font-mono text-xxs leading-relaxed break-words text-ink-soft">
                <span aria-hidden className="shrink-0 text-accent-ink select-none">
                  ›
                </span>
                <span className="min-w-0">{m.io}</span>
              </p>
              <p className="mt-4 border-t border-line-soft pt-3 font-serif text-xs text-ink-mute italic">
                {m.meta}
              </p>
            </article>
          );
        })}
      </div>
      <Callout label={t("doc.modes.calloutLabel")}>{t("doc.modes.calloutBody")}</Callout>
    </section>
  );
}

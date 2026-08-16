import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";
import { ROMANS, type GlossaryItem } from "../shared";
import { SectionHead } from "./SectionHead";
import { Eyebrow } from "@/components/primitives";

// ─────────────────────────────────────────────────────────────────────────────
// DOCUMENTACIÓN · GlossarySection
// ─────────────────────────────────────────────────────────────────────────────

export function GlossarySection() {
  const { t } = useTranslation();
  const items = t("doc.glossary.items", { returnObjects: true }) as GlossaryItem[];

  return (
    <section id="glosario" className="scroll-mt-16">
      <SectionHead
        roman={ROMANS[0]}
        eyebrow={t("doc.glossary.eyebrow")}
        title={t("doc.glossary.title")}
        lede={t("doc.glossary.lede")}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        {items.map((g) => (
          <article
            key={g.term}
            className={cn(
              "group rounded-md border border-line bg-surface",
              "px-5 py-4 transition duration-200 ease-out",
              "hover:-translate-y-0.5 hover:border-ink-mute hover:shadow-md",
            )}
          >
            <Eyebrow tracking="tight" className="m-0 mb-1 text-accent-ink">
              {g.term}
            </Eyebrow>
            <h3 className="m-0 mb-2 font-display text-xl leading-none font-normal tracking-normal text-ink italic">
              {g.strong}
            </h3>
            <p className="text-ink-2 m-0 font-serif text-sm leading-normal text-pretty">
              {g.def}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}

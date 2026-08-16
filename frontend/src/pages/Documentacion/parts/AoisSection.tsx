import { useTranslation } from "react-i18next";
import { spineTheme } from "@/lib/spineTheme";
import { cn } from "@/lib/cn";
import { ROMANS, type AoiGroup } from "../shared";
import { SectionHead } from "./SectionHead";
import { Tag } from "@/components/primitives";

// ─────────────────────────────────────────────────────────────────────────────
// DOCUMENTACIÓN · AoisSection
// ─────────────────────────────────────────────────────────────────────────────

export function AoisSection() {
  const { t } = useTranslation();
  const groups = t("doc.aoiGroups.groups", { returnObjects: true }) as AoiGroup[];

  return (
    <section id="aois" className="scroll-mt-16">
      <SectionHead
        roman={ROMANS[3]}
        eyebrow={t("doc.aoiGroups.eyebrow")}
        title={t("doc.aoiGroups.title")}
        lede={t("doc.aoiGroups.lede")}
      />
      <div className="grid gap-5 md:grid-cols-2">
        {groups.map((g, gi) => {
          const theme = spineTheme(g.title, String(gi));
          return (
            <article
              key={g.title}
              className="relative overflow-hidden rounded-md border border-line bg-surface p-5"
            >
              <div className="mb-4 flex items-center gap-3">
                <span
                  aria-hidden
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ background: theme.bg }}
                />
                <p className="m-0 font-display text-base leading-none font-normal tracking-normal text-ink italic">
                  {g.title}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {g.chips.map(([code, label]) => (
                  <Tag
                    key={code}
                    shape="pill"
                    className={cn(
                      "text-ink-2 gap-1.5 border border-line bg-bg-sunk px-3 py-1 text-xs font-normal",
                      "transition-colors duration-150 hover:border-ink-mute hover:text-ink",
                    )}
                  >
                    <span
                      aria-hidden
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ background: theme.foil, opacity: 0.75 }}
                    />
                    {label}
                    <span className="font-mono text-xxs tracking-caps text-ink-mute uppercase">
                      {code}
                    </span>
                  </Tag>
                ))}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

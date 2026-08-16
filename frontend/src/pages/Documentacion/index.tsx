import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
import { Search } from "lucide-react";
import { Eyebrow } from "@/components/primitives";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useActiveSection } from "@/hooks/useActiveSection";
import { useCommandPalette } from "@/context/CommandPaletteContext";
import { DOC_SECTION_IDS, ROMANS, type GlossaryItem, type ModeItem } from "./shared";
import { Ornament } from "./parts/Ornament";
import { ReadingProgress } from "./parts/ReadingProgress";
import { GlossarySection } from "./parts/GlossarySection";
import { ModesSection } from "./parts/ModesSection";
import { RubricSection } from "./parts/RubricSection";
import { AoisSection } from "./parts/AoisSection";
import { ArcsSection } from "./parts/ArcsSection";
import { ExperimentsSection } from "./parts/ExperimentsSection";

// ─────────────────────────────────────────────────────────────────────────────
// PAGE · Documentacion
// ─────────────────────────────────────────────────────────────────────────────

export default function Documentacion() {
  const { t } = useTranslation();
  const { setOpen } = useCommandPalette();

  const toc = useMemo(() => DOC_SECTION_IDS.map((id) => ({ id, label: t(`doc.toc.${id}`) })), [t]);
  const active = useActiveSection(toc);

  // Ficha de alcance: contadores derivados del propio contenido i18n para que no
  // queden hardcodeados (si crece el glosario o los modos, el número se ajusta solo).
  // Los flujos del taller (manual / guiado) no tienen array; es una constante del producto.
  const FLOW_COUNT = 2;
  const scopeStats: ReadonlyArray<{ value: string | number; label: string }> = [
    { value: ROMANS[DOC_SECTION_IDS.length - 1], label: t("doc.scope.sections") },
    {
      value: (t("doc.glossary.items", { returnObjects: true }) as GlossaryItem[]).length,
      label: t("doc.scope.terms"),
    },
    {
      value: (t("doc.modes.items", { returnObjects: true }) as ModeItem[]).length,
      label: t("doc.scope.modes"),
    },
    { value: FLOW_COUNT, label: t("doc.scope.flows") },
  ];

  return (
    <div className="grid items-start gap-10 lg:grid-cols-[260px_1fr]">
      <ReadingProgress />
      {/* TOC lateral */}
      <aside aria-label={t("doc.tocIndex")} className="sticky top-6 hidden lg:block">
        <p className="mb-4 font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
          {t("doc.tocIndex")}
        </p>
        <ol className="m-0 list-none p-0">
          {toc.map((item, i) => {
            const isActive = active === item.id;
            return (
              <li key={item.id} className="relative">
                <a
                  href={`#${item.id}`}
                  className={cn(
                    "group grid grid-cols-[34px_1fr] items-baseline gap-3 rounded-sm px-2 py-2.5",
                    "text-base no-underline transition-colors duration-200",
                    isActive ? "text-ink" : "text-ink-mute hover:text-ink",
                  )}
                >
                  <span
                    className={cn(
                      "font-mono text-xxs tracking-caps tabular-nums",
                      isActive ? "text-accent-ink" : "text-ink-mute",
                    )}
                  >
                    {ROMANS[i]}
                  </span>
                  <span
                    className={cn("font-serif leading-snug italic", isActive ? "font-medium" : "")}
                  >
                    {item.label}
                  </span>
                  {isActive ? (
                    <span
                      aria-hidden
                      className="absolute inset-y-2 -left-3 w-0.5 rounded-full bg-accent"
                    />
                  ) : null}
                </a>
              </li>
            );
          })}
        </ol>
      </aside>

      {/* contenido */}
      <div className="min-w-0">
        <nav className="mb-6 font-mono text-xxs tracking-caps text-ink-mute uppercase">
          <Link to="/" className="text-ink-mute no-underline hover:text-ink">
            {t("doc.breadcrumbTaller")}
          </Link>
          <span aria-hidden className="text-ink-4 mx-2">
            /
          </span>
          <span className="text-ink-soft">{t("doc.breadcrumbDoc")}</span>
        </nav>

        {/* hero */}
        <header className="relative mb-12 lg:grid lg:grid-cols-[minmax(0,1fr)_15rem] lg:items-start lg:gap-12 xl:gap-16">
          <div className="min-w-0">
            <h1
              className="m-0 mb-5 max-w-[14ch] font-display leading-none tracking-tight text-balance text-ink italic"
              style={{ fontSize: "clamp(52px, 7vw, 104px)", fontWeight: 400 }}
            >
              <Trans
                i18nKey="doc.headerTitle"
                components={{ 1: <em style={{ color: "var(--accent-ink)" }} /> }}
              />
            </h1>
            <p className="text-ink-2 m-0 max-w-[58ch] font-serif text-lg leading-normal text-pretty">
              {t("doc.headerLead")}
            </p>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(true)}
              className={cn(
                "mt-7 h-auto w-full max-w-90 justify-start gap-3 rounded-sm px-4 py-[11px]",
                "border border-line bg-surface font-serif text-base font-normal text-ink-mute",
                "hover:border-ink-mute hover:bg-surface hover:text-ink",
              )}
            >
              <Search aria-hidden className="size-4 shrink-0" />
              <span className="truncate">{t("doc.search.placeholder")}</span>
              <kbd
                aria-hidden
                className="ml-auto rounded-xs border border-b-2 border-line px-1.5 py-0.5 font-mono text-xxs text-ink-mute"
              >
                {t("doc.search.kbd")}
              </kbd>
            </Button>
          </div>

          {/* Ficha de alcance: el "tamaño" de la doc de un vistazo, como una ficha
              de catálogo de biblioteca. Balancea el peso del título a la derecha. */}
          <aside
            aria-label={t("doc.scope.heading")}
            className="mt-10 rounded-md border border-line bg-surface px-6 py-5 lg:mt-2"
          >
            <Eyebrow tracking="tight" className="text-ink-mute">
              {t("doc.scope.heading")}
            </Eyebrow>
            <ul className="m-0 mt-4 grid list-none gap-0 p-0">
              {scopeStats.map((s, i) => (
                <li
                  key={s.label}
                  className={cn(
                    "flex items-baseline gap-4 py-2.5",
                    i < scopeStats.length - 1 && "border-b border-line-soft",
                  )}
                >
                  <span className="w-10 shrink-0 text-right font-display text-2xl leading-none text-accent-ink tabular-nums">
                    {s.value}
                  </span>
                  <span className="font-serif text-base text-ink-soft italic">{s.label}</span>
                </li>
              ))}
            </ul>
          </aside>
        </header>

        <GlossarySection />
        <Ornament />
        <ModesSection />
        <Ornament />
        <RubricSection />
        <Ornament />
        <AoisSection />
        <Ornament />
        <ArcsSection />
        <Ornament />
        <ExperimentsSection />
      </div>
    </div>
  );
}

import { Trans, useTranslation } from "react-i18next";
import { ROMANS } from "../shared";
import { SectionHead } from "./SectionHead";
import { Callout } from "./Callout";

// ─────────────────────────────────────────────────────────────────────────────
// DOCUMENTACIÓN · ExperimentsSection
// ─────────────────────────────────────────────────────────────────────────────

export function ExperimentsSection() {
  const { t } = useTranslation();
  return (
    <section id="experimentos" className="scroll-mt-16">
      <SectionHead
        roman={ROMANS[5]}
        eyebrow={t("doc.experiments.eyebrow")}
        title={t("doc.experiments.title")}
        lede={t("doc.experiments.lede")}
      />
      <Callout label={t("doc.experiments.calloutLabel")}>
        <Trans
          i18nKey="doc.experiments.calloutBody"
          components={{ 1: <strong className="font-medium text-ink" /> }}
        />
      </Callout>
    </section>
  );
}

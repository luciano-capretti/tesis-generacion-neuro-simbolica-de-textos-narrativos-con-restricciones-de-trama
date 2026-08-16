import { type ReactNode, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
import { FlowCard, PreviewCard } from "../components";
import { HomeBitacora } from "../components/home/HomeBitacora";
import { HomeLibrary } from "../components/home/HomeLibrary";
import { preloadRoute } from "../lib/routePreload";

// ─────────────────────────────────────────────────────────────────────────────
// PAGE · Home
// ─────────────────────────────────────────────────────────────────────────────

type Flow = "manual" | "guided";

/** Folio de sección del pliego (`§NN · rótulo`), rotulado al margen. */
function Folio({ n, children }: { n: string; children: ReactNode }) {
  return (
    <p className="mb-5 flex items-baseline gap-3 font-mono text-xxs tracking-eyebrow text-ink-mute uppercase before:h-px before:w-7 before:translate-y-[-0.18em] before:self-center before:bg-accent">
      <b className="font-display text-base leading-none font-normal tracking-normal text-accent-ink normal-case not-italic [font-style:italic]">
        {n}
      </b>
      {children}
    </p>
  );
}

// Flecha manuscrita entre pasos del pipeline (paths exactos del handoff
// 13-Home.html). La variante alterna la curvatura para que no se repitan.
function PipelineArrow({ variant }: { variant: 1 | 2 }) {
  return (
    <div className="hidden self-center pt-6 text-accent-ink md:block" aria-hidden>
      <svg viewBox="0 0 72 28" fill="none" className="block h-7 w-18">
        {variant === 1 ? (
          <>
            <path
              d="M2 20 C20 8 44 6 62 12"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path
              d="M55 6 L64 12 L54 16"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        ) : (
          <>
            <path
              d="M2 10 C22 22 46 22 62 14"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path
              d="M54 8 L64 14 L56 22"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
      </svg>
    </div>
  );
}

function PipelineStep({
  num,
  strong,
  title,
  body,
}: {
  num: string;
  strong: string;
  title: ReactNode;
  body: string;
}) {
  return (
    <div className="py-5 max-md:border-b max-md:border-line-soft max-md:py-4 max-md:last-of-type:border-b-0 max-md:last-of-type:pb-2">
      <p className="mb-4 flex justify-between border-b-2 border-ink pb-3 font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
        <span>{num}</span>
        <strong className="font-display text-sm font-medium tracking-normal text-accent-ink normal-case italic">
          {strong}
        </strong>
      </p>
      <h3 className="mb-3 font-display text-lg leading-tight font-normal tracking-normal text-ink [&_em]:italic">
        {title}
      </h3>
      <p className="m-0 max-w-[40ch] text-xs leading-normal text-ink-soft">{body}</p>
    </div>
  );
}

export default function Home() {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<Flow>("manual");
  const navigate = useNavigate();

  const flows: Array<{ id: Flow; idx: string; title: ReactNode; description: string }> = [
    {
      id: "manual",
      idx: "00",
      title: (
        <Trans i18nKey="home.flows.manualTitle" components={{ 1: <em className="italic" /> }} />
      ),
      description: t("home.flows.manualDesc"),
    },
    {
      id: "guided",
      idx: "01",
      title: (
        <Trans i18nKey="home.flows.guidedTitle" components={{ 1: <em className="italic" /> }} />
      ),
      description: t("home.flows.guidedDesc"),
    },
  ];

  const previewCriteria = [
    { name: t("home.preview.criteria.sensicality"), value: 8 },
    { name: t("home.preview.criteria.novelty"), value: 10 },
    { name: t("home.preview.criteria.pragmaticality"), value: 6 },
    { name: t("home.preview.criteria.desarrollo_personajes"), value: 8 },
    { name: t("home.preview.criteria.cierre_resolucion"), value: 8 },
  ];

  const previewNotes = [
    { quote: t("home.preview.notes.n1.quote"), body: t("home.preview.notes.n1.body") },
  ];

  return (
    <>
      <div className="grid grid-cols-1 items-start gap-10 pt-8 pb-8 lg:grid-cols-[1.02fr_0.98fr] lg:gap-12">
        <div className="min-w-0">
          <Folio n="§01">{t("home.eyebrow")}</Folio>

          <h1 className="mb-5 max-w-[14ch] font-display text-[clamp(40px,5.4vw,62px)] leading-none font-normal tracking-tight text-balance text-ink">
            <Trans
              i18nKey="home.heroTitle"
              components={{
                1: <em className="text-accent-ink italic" />,
                2: (
                  <span className="relative whitespace-nowrap after:absolute after:inset-x-[-0.04em] after:bottom-[0.04em] after:-z-10 after:h-[0.14em] after:bg-accent-soft" />
                ),
              }}
            />
          </h1>

          <p className="mb-6 max-w-[40ch] font-serif text-lg leading-normal text-pretty text-ink-soft">
            <Trans i18nKey="home.heroLead" components={{ 1: <em className="text-ink italic" /> }} />
          </p>

          <div role="radiogroup" aria-label={t("home.flowsAria")} className="mb-5 grid gap-3">
            {flows.map((f) => (
              <FlowCard
                key={f.id}
                idx={f.idx}
                title={f.title}
                description={f.description}
                ctaLabel={t("home.ctaStart")}
                ctaHint={t("home.flowChosen")}
                selected={selected === f.id}
                onSelect={() => setSelected(f.id)}
                onStart={() => navigate("/requerimiento", { state: { flow: f.id } })}
                onHover={() => preloadRoute("/requerimiento")}
              />
            ))}
          </div>

        </div>

        <aside
          id="home-specimen"
          aria-label={t("home.specimenAria")}
          className="min-w-0 lg:sticky lg:top-6"
        >
          <PreviewCard
            badge={t("home.preview.badge")}
            category={t("home.preview.category")}
            storyId={t("home.preview.storyId")}
            title={
              <Trans i18nKey="home.preview.title" components={{ 1: <em className="italic" /> }} />
            }
            excerpt={t("home.preview.excerpt")}
            criteria={previewCriteria}
            avgLabel={t("home.preview.avgLabel")}
            notes={previewNotes}
            stampOnMount
          />
        </aside>
      </div>

      <HomeBitacora />

      <HomeLibrary />

      <section className="mt-2 border-t border-line pt-8" aria-labelledby="home-pipeline-heading">
        <Folio n="§04">
          <span id="home-pipeline-heading">{t("home.pipelineLabel")}</span>
        </Folio>
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-start md:gap-5">
          <PipelineStep
            num={t("home.pipeline.step1Num")}
            strong={t("home.pipeline.step1Strong")}
            title={<Trans i18nKey="home.pipeline.step1Title" components={{ 1: <em /> }} />}
            body={t("home.pipeline.step1Body")}
          />
          <PipelineArrow variant={1} />
          <PipelineStep
            num={t("home.pipeline.step2Num")}
            strong={t("home.pipeline.step2Strong")}
            title={<Trans i18nKey="home.pipeline.step2Title" components={{ 1: <em /> }} />}
            body={t("home.pipeline.step2Body")}
          />
          <PipelineArrow variant={2} />
          <PipelineStep
            num={t("home.pipeline.step3Num")}
            strong={t("home.pipeline.step3Strong")}
            title={<Trans i18nKey="home.pipeline.step3Title" components={{ 1: <em /> }} />}
            body={t("home.pipeline.step3Body")}
          />
        </div>
      </section>
    </>
  );
}

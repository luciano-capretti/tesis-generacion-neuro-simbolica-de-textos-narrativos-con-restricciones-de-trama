import { lazy, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Link, useBlocker, useLocation, useNavigate } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ExportMenu, SegmentedToggle, UnsavedChangesModal } from "../components";
import { MarkBubble, StoryReader, type MarkBubbleState } from "@/components/story";
import { Button } from "@/components/ui/button";
import { Meter } from "@/components/ui/meter";
import { Spinner, Eyebrow } from "@/components/primitives";
import { cn } from "@/lib/cn";
import {
  buildExportFilename,
  downloadTextFile,
  storyToMarkdown,
  type ExportEvaluation,
  type ExportableStory,
} from "../lib/exportStory";
import { ApiError } from "@/api/client";
import { getLastStorySource } from "@/lib/storyRequestStorage";
import type { EvaluacionLocationState } from "@/hooks/useDelayedEvalNavigation";
import type { StoryMark, StoryMarkColor } from "@/types/story-marks";
import type { MyEvaluationItem } from "@/types/api";
import { useMyEvaluations } from "@/api/queries/stories";
import { useSubmitHumanEvaluation } from "@/api/mutations/stories";
import { useTextSelection } from "@/hooks/useTextSelection";
import { RUBRIC_KEYS } from "@/types/evaluator";
import { NOTE_COLORS } from "@/lib/constants/note-colors";
import { TooltipProvider } from "../components/ui/tooltip";
import { EvaluatedCoversGrid } from "../components/evaluacion/EvaluatedCoversGrid";
import { previewPlainFromDraft, splitTitleHighlight, titleFromStory } from "../lib/storyDisplay";
import { useIsMobile } from "@/hooks/useMediaQuery";

// ─────────────────────────────────────────────────────────────────────────────
// PAGE · Evaluacion
// ─────────────────────────────────────────────────────────────────────────────

const StoryBook = lazy(() =>
  import("../components/story-book").then((m) => ({ default: m.StoryBook })),
);

// Las 5 dimensiones de la rubrica viven en @/types/evaluator (RUBRIC_KEYS).
// Aliaseamos para no tocar el resto del file que las llamaba CRITERIA_KEYS.
const CRITERIA_KEYS = RUBRIC_KEYS;

function makeMarkId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `m-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

const INITIAL_SCORES = Object.fromEntries(CRITERIA_KEYS.map((k) => [k, 8])) as Record<
  string,
  number
>;

function buildScoresJson(s: Record<string, number>): string {
  return JSON.stringify(s);
}

export default function Evaluacion() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const data = location.state as EvaluacionLocationState | null;

  // Cuando se abre /evaluacion sin state (deep-link, reload, click en
  // navbar) mostramos una grilla mosaico de las tapas de cuentos que
  // el usuario ya evaluó. Click → detalle en /mis-generaciones/:id.
  // Solo se dispara cuando NO hay `data` (modo grilla). TanStack Query
  // dedupea + cachea entre navegaciones, asi que volver a /evaluacion
  // no refetch innecesario.
  const evaluationsQuery = useMyEvaluations({ limit: 60 }, { enabled: !data });
  const evaluated: MyEvaluationItem[] = evaluationsQuery.data?.items ?? [];
  const evaluatedTotal = evaluationsQuery.data?.total ?? 0;
  // TanStack Query no tiene fase "idle" pre-fetch (a diferencia del effect
  // viejo). Si hay `data` ya tenemos el cuento; si no, isPending al montar.
  const evaluatedState: "loading" | "ready" | "empty" = data
    ? "ready"
    : evaluationsQuery.isPending
      ? "loading"
      : evaluationsQuery.isError || evaluated.length === 0
        ? "empty"
        : "ready";

  const [scores, setScores] = useState<Record<string, number>>(() => ({ ...INITIAL_SCORES }));
  const [scoreBaseline, setScoreBaseline] = useState<string>(() => buildScoresJson(INITIAL_SCORES));
  const [hasSavedEvalOnce, setHasSavedEvalOnce] = useState(false);
  /** Solo “regenerar cuento”; la navegación bloqueada se refleja en `navigationBlocker.state`. */
  const [unsavedIntent, setUnsavedIntent] = useState<null | { kind: "regenerate" }>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving">("idle");
  const submitEvaluation = useSubmitHumanEvaluation();
  const [storyView, setStoryView] = useState<"edit" | "preview" | "book">("preview");
  const isMobile = useIsMobile();
  const isEvaluatorFlow = Boolean(data?.evaluatorFlow);
  // El layout especial del evaluador (sin edit, rubric apilado, CTA al
  // final) solo aplica en mobile — en desktop mantenemos el layout
  // original con sidebar a la derecha que el usuario quiere conservar.
  const useEvaluatorMobileLayout = isEvaluatorFlow && isMobile;

  // Al entrar a /evaluacion arrancamos siempre arriba — el scroll persistente
  // del browser dejaba al evaluador a mitad del cuento anterior.
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, []);
  // El modo libro requiere ancho de pantalla; en mobile lo escondemos del
  // toggle y forzamos `preview` si el viewport baja del breakpoint lg.
  // En el flujo de evaluador en mobile, además, no se ofrece edición.
  useEffect(() => {
    if (isMobile && storyView === "book") setStoryView("preview");
    if (useEvaluatorMobileLayout && storyView === "edit") setStoryView("preview");
  }, [isMobile, useEvaluatorMobileLayout, storyView]);
  const [marks, setMarks] = useState<StoryMark[]>([]);
  const [notesPinned, setNotesPinned] = useState(false);
  const [selectionBubble, setSelectionBubble] = useState<MarkBubbleState | null>(null);
  const articleRef = useRef<HTMLElement | null>(null);
  const markBubbleRef = useRef<HTMLDivElement | null>(null);
  const annotationsAsideRef = useRef<HTMLElement | null>(null);

  const isDirty = useMemo(
    () => buildScoresJson(scores) !== scoreBaseline || marks.length > 0,
    [scores, scoreBaseline, marks.length],
  );

  const navigationBlocker = useBlocker(isDirty);
  const unsavedModalOpen = navigationBlocker.state === "blocked" || unsavedIntent != null;

  // Subrayar texto en el preview -> abre la burbuja. Logica compartida con
  // MisGeneraciones via hooks/useTextSelection (offset calc + delay 0).
  useTextSelection({
    enabled: storyView === "preview",
    containerRef: articleRef,
    excludeRefs: [annotationsAsideRef],
    onSelect: ({ start, end, rect }) => {
      setSelectionBubble((prev) =>
        prev && prev.start === start && prev.end === end
          ? prev
          : {
              start,
              end,
              x: rect.left + rect.width / 2,
              y: rect.top - 8,
              note: "",
              panel: "mark" as const,
              refineInstructions: "",
            },
      );
    },
  });

  /** Click fuera (que no sea la burbuja, el aside ni el cuento) y ESC cierran. */
  useEffect(() => {
    if (!selectionBubble) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (markBubbleRef.current?.contains(target)) return;
      if (annotationsAsideRef.current?.contains(target)) return;
      if (articleRef.current?.contains(target)) return;
      setSelectionBubble(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectionBubble(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [selectionBubble]);

  /* F5/cierre de pestaña dispara el prompt NATIVO del navegador (no se puede reemplazar con
     un modal propio). El modal custom cubre navegación interna vía `useBlocker`. */
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  const story = data?.story?.trim() ?? "";
  const title = useMemo(() => titleFromStory(story, t("eval.titleFallback")), [story, t]);
  const titleParts = useMemo(() => splitTitleHighlight(title), [title]);
  const runSlug = data?.fullResponse?.run_id ?? null;
  const storyBody = useMemo(() => previewPlainFromDraft(story, title).body, [story, title]);

  const meta = useMemo(() => {
    if (data?.evaluatorFlow) return [];
    const rows: { labelKey: string; v: string }[] = [];
    const fr = data?.fullResponse;
    if (fr?.run_id) rows.push({ labelKey: "runId", v: fr.run_id });
    if (data?.mode) rows.push({ labelKey: "modo", v: data.mode });
    if (data?.model) rows.push({ labelKey: "modelo", v: data.model });
    if (fr?.judge_model) rows.push({ labelKey: "judgeModel", v: fr.judge_model });
    const rs = data?.requestSummary;
    if (rs?.interleaving_aois?.length)
      rows.push({ labelKey: "aois", v: rs.interleaving_aois.join(" · ") });
    if (rs?.interleaving_strategy)
      rows.push({ labelKey: "interleaving", v: rs.interleaving_strategy });
    if (rs?.arc) rows.push({ labelKey: "arc", v: rs.arc });
    if (rs?.genre) rows.push({ labelKey: "genre", v: rs.genre });
    return rows;
  }, [data]);

  async function handleSaveHumanEvaluation(): Promise<boolean> {
    if (!data) return false;
    setSaveState("saving");
    try {
      await submitEvaluation.mutateAsync({
        run_id: data.fullResponse?.run_id ?? null,
        mode: data.mode ?? null,
        model: data.model ?? null,
        evaluator_flow: Boolean(data.evaluatorFlow),
        story_source: getLastStorySource(),
        scores: { ...scores },
      });
      toast.success(t("eval.savedOk"));
      setScoreBaseline(buildScoresJson(scores));
      setHasSavedEvalOnce(true);
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        navigate("/login", { state: { from: "/evaluacion" } });
        return false;
      }
      const msg =
        e instanceof ApiError ? e.detail : e instanceof Error ? e.message : t("eval.saveError");
      toast.error(msg);
      return false;
    } finally {
      setSaveState("idle");
    }
  }

  const values = CRITERIA_KEYS.map((k) => scores[k] ?? 0);
  const avg = values.reduce((a, b) => a + b, 0) / (values.length || 1);

  const bookMetadata = useMemo(
    () => ({
      modeLabel: data?.mode ? `Modo ${data.mode}` : undefined,
      modelHint: data?.model ?? undefined,
      serial: data?.fullResponse?.run_id?.slice(0, 6),
    }),
    [data?.mode, data?.model, data?.fullResponse?.run_id],
  );
  const bookEvaluation = useMemo(
    () => ({
      criteria: CRITERIA_KEYS.map((k) => ({
        key: k,
        label: t(`eval.criteria.${k}`),
        score: scores[k] ?? 0,
      })),
      max: 10,
      avg,
      evaluatedAt: null,
    }),
    [scores, avg, t],
  );

  function confirmSelectionBubble() {
    // Tomamos snapshot del bubble fuera de cualquier updater: anidar
    // setMarks dentro de setSelectionBubble bajo StrictMode hace correr
    // el updater dos veces y duplicaba la marca con ids distintos.
    const b = selectionBubble;
    if (!b) return;
    setMarks((prev) => {
      const filtered = prev.filter((m) => !(m.start === b.start && m.end === b.end));
      return [
        ...filtered,
        {
          id: makeMarkId(),
          kind: "highlight",
          start: b.start,
          end: b.end,
          note: b.note.trim() || undefined,
        },
      ];
    });
    setSelectionBubble(null);
  }

  function removeMark(id: string) {
    setMarks((prev) => prev.filter((m) => m.id !== id));
  }

  function updateMarkNote(id: string, note: string) {
    setMarks((prev) =>
      prev.map((m) => (m.id === id ? { ...m, note: note.trim() ? note : undefined } : m)),
    );
  }

  function updateMarkColor(id: string, color: StoryMarkColor) {
    setMarks((prev) =>
      prev.map((m) => (m.id === id ? { ...m, color: color === "yellow" ? undefined : color } : m)),
    );
  }

  function executeRegenerate() {
    const src = getLastStorySource();
    navigate(src === "evaluadores" ? "/evaluadores" : "/requerimiento", {
      state: { restoreFromEval: true },
    });
  }

  function goRegenerate() {
    if (isDirty) {
      setUnsavedIntent({ kind: "regenerate" });
      return;
    }
    executeRegenerate();
  }

  function handleUnsavedKeepEditing() {
    if (navigationBlocker.state === "blocked") {
      navigationBlocker.reset?.();
    }
    setUnsavedIntent(null);
  }

  function handleUnsavedDiscard() {
    const wasRegenerate = unsavedIntent?.kind === "regenerate";
    const blockedNav = navigationBlocker.state === "blocked";
    setUnsavedIntent(null);
    try {
      const parsed = JSON.parse(scoreBaseline) as Record<string, unknown>;
      setScores((prev) => {
        const next = { ...prev };
        for (const k of CRITERIA_KEYS) {
          const v = parsed[k];
          if (typeof v === "number") next[k] = v;
        }
        return next;
      });
    } catch {
      setScores({ ...INITIAL_SCORES });
    }
    setMarks([]);
    setSelectionBubble(null);
    if (blockedNav) {
      navigationBlocker.proceed?.();
      return;
    }
    if (wasRegenerate) {
      executeRegenerate();
    }
  }

  async function handleUnsavedSaveAndLeave() {
    const wasRegenerate = unsavedIntent?.kind === "regenerate";
    const blockedNav = navigationBlocker.state === "blocked";
    if (!blockedNav && !wasRegenerate) return;
    const ok = await handleSaveHumanEvaluation();
    if (!ok) return;
    setUnsavedIntent(null);
    if (blockedNav) {
      navigationBlocker.proceed?.();
    } else if (wasRegenerate) {
      executeRegenerate();
    }
  }

  if (!data || !story) {
    // Spinner breve hasta saber si hay evaluaciones previas o no.
    if (evaluatedState === "loading") {
      return (
        <div className="mt-10 flex items-center justify-center py-16">
          <Spinner role="status" aria-label={t("common.loading")} />
        </div>
      );
    }
    // Con historial → mosaico de tapas evaluadas.
    if (evaluatedState === "ready") {
      return (
        <>
          <header className="mb-6 border-b border-line pb-5">
            <Eyebrow rule="h-px w-7 bg-accent" className="mb-2 flex text-ink-mute">
              {t("eval.gridEyebrow")}
            </Eyebrow>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h1 className="m-0 max-w-[24ch] font-display text-[clamp(2rem,4.4vw,3.25rem)] leading-none font-normal tracking-tight text-balance text-ink italic">
                <Trans i18nKey="eval.gridTitle" components={{ 1: <em className="text-accent-ink" /> }} />
              </h1>
              <p className="m-0 font-mono text-xxs tracking-caps text-ink-mute uppercase">
                {t("eval.gridCount", { count: evaluatedTotal })}
              </p>
            </div>
          </header>
          <EvaluatedCoversGrid items={evaluated} total={evaluatedTotal} />
          <div className="mt-10 flex flex-wrap items-center gap-3 border-t border-line pt-6">
            <p className="m-0 mr-auto font-serif text-sm text-ink-soft">{t("eval.gridCta")}</p>
            <Button asChild variant="default" size="default">
              <Link to="/requerimiento">
                {t("eval.linkRequirements")} <span aria-hidden>⟶</span>
              </Link>
            </Button>
            <Button asChild variant="ghost" size="default">
              <Link to="/evaluadores">
                {t("eval.linkEvaluators")} <span aria-hidden>⟶</span>
              </Link>
            </Button>
          </div>
        </>
      );
    }
    // Sin evaluaciones previas → empty editorial.
    return (
      <section className="mx-auto max-w-[64ch] pt-4 pb-20">
        <Eyebrow rule="h-px w-7 bg-accent" className="mb-3 flex text-ink-mute">
          {t("eval.emptyEyebrow")}
        </Eyebrow>
        <h1 className="m-0 mb-5 max-w-[16ch] font-display text-[clamp(1.75rem,6vw,4.75rem)] leading-none font-normal tracking-tight text-balance text-ink italic">
          <Trans i18nKey="eval.emptyTitle" components={{ 1: <em className="text-accent-ink" /> }} />
        </h1>
        <p className="m-0 mb-7 max-w-[42ch] font-serif text-lg leading-normal text-ink-soft">
          <Trans
            i18nKey="eval.emptyBody"
            components={{ 1: <em className="text-accent-ink italic" /> }}
          />
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button asChild variant="default" size="lg">
            <Link to="/requerimiento">
              {t("eval.linkRequirements")} <span aria-hidden>⟶</span>
            </Link>
          </Button>
          <Button asChild variant="ghost" size="lg">
            <Link to="/evaluadores">
              {t("eval.linkEvaluators")} <span aria-hidden>⟶</span>
            </Link>
          </Button>
        </div>
        <ol className="mt-8 grid list-none gap-0 p-0">
          {(["step1", "step2", "step3"] as const).map((key, i) => (
            <li
              key={key}
              className="grid grid-cols-[34px_1fr] border-t border-line-soft py-3 font-serif text-sm text-ink-soft last:border-b last:border-line-soft"
            >
              <span className="pt-[3px] font-mono text-xxs tracking-caps text-ink-mute uppercase">
                {String(i + 1).padStart(2, "0")}
              </span>
              <Trans
                i18nKey={`eval.emptySteps.${key}`}
                components={{ 1: <em className="text-accent-ink italic" /> }}
              />
            </li>
          ))}
        </ol>
      </section>
    );
  }

  return (
    <TooltipProvider delayDuration={280}>
      <>
        <div className="mb-8 border-b border-line pb-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
            <div className="min-w-0">
              <p className="mb-2 flex items-center gap-2 font-mono text-xxs tracking-caps text-ink-mute uppercase">
                {t("eval.runEyebrow")}
                <span className="text-ink-faint normal-case">{runSlug ?? t("eval.runFallback")}</span>
              </p>
              <h1 className="max-w-[26ch] truncate font-display text-[clamp(1.75rem,4.4vw,2.75rem)] leading-none font-normal tracking-tight text-ink">
                {titleParts.head ? <span>{titleParts.head} </span> : null}
                <em className="text-accent-ink italic">{titleParts.tail}</em>
              </h1>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {(() => {
                type ViewOption = { value: "edit" | "preview" | "book"; label: string };
                const opts: ViewOption[] = [];
                if (!useEvaluatorMobileLayout)
                  opts.push({ value: "edit", label: t("myGen.viewEdit") });
                opts.push({ value: "preview", label: t("myGen.viewPreview") });
                if (!isMobile)
                  opts.push({
                    value: "book",
                    label: t("myGen.viewBook"),
                  });
                if (opts.length < 2) return null;
                return (
                  <SegmentedToggle
                    value={storyView}
                    onChange={(v) => setStoryView(v)}
                    options={opts as [ViewOption, ViewOption, ...ViewOption[]]}
                    role="tablist"
                    aria-label={t("myGen.storyViewToggleAria")}
                  />
                );
              })()}
              <ExportMenu
                onExportMarkdown={() => {
                  const exportable: ExportableStory = {
                    run_id: data.fullResponse?.run_id ?? "eval",
                    created_at: null,
                    mode_id: data.mode ?? null,
                    model: data.model ?? null,
                    document_title: title,
                    body_plain: story,
                    story_text: story,
                    body_aux_json: null,
                  };
                  const evaluation: ExportEvaluation = {
                    scores,
                    scoreLabels: Object.fromEntries(
                      CRITERIA_KEYS.map((k) => [k, t(`eval.criteria.${k}`)]),
                    ),
                    average: avg,
                  };
                  const md = storyToMarkdown(exportable, evaluation);
                  downloadTextFile(
                    buildExportFilename(title, exportable.run_id, "md"),
                    md,
                    "text/markdown",
                  );
                }}
              />
              <Button
                variant="ghost"
                type="button"
                size="default"
                className="px-3 py-2 text-xs"
                onClick={goRegenerate}
              >
                {t("eval.regenerate")}
              </Button>
              <Button
                variant="default"
                type="button"
                size="default"
                className="px-3 py-2 text-xs"
                disabled={saveState === "saving"}
                onClick={() => void handleSaveHumanEvaluation()}
              >
                {saveState === "saving" ? t("eval.saving") : t("eval.saveEval")}
              </Button>
            </div>
          </div>
        </div>

        <div className="grid items-start gap-8 lg:grid-cols-[1fr_350px]">
          <div className="min-w-0">
            {storyView === "edit" ? (
              <textarea
                readOnly
                value={storyBody}
                spellCheck={false}
                className="min-h-[min(60vh,640px)] w-full resize-y rounded-lg border border-line bg-surface p-4 font-serif text-base leading-relaxed text-ink focus:border-ink focus:ring-[3px] focus:ring-[oklch(0.58_0.12_40_/.2)] focus:outline-none"
                aria-label={t("myGen.storyEditorAria")}
              />
            ) : storyView === "book" ? (
              <div className="flex w-full items-start justify-center">
                <Suspense
                  fallback={
                    <p className="font-mono text-xxs tracking-caps text-ink-mute uppercase">
                      {t("myGen.loadingBook")}
                    </p>
                  }
                >
                  <StoryBook
                    title={title}
                    body={storyBody}
                    metadata={bookMetadata}
                    evaluation={bookEvaluation}
                  />
                </Suspense>
              </div>
            ) : (
              <StoryReader ref={articleRef} story={storyBody} marks={marks} />
            )}
          </div>

          <aside ref={annotationsAsideRef} className="relative min-w-0">
            {selectionBubble ? (
              <MarkBubble
                ref={markBubbleRef}
                placement="sidebar"
                bubble={selectionBubble}
                draftText={storyBody}
                /* En /evaluacion no hay generationId real, pero el bubble
                 deshabilita 'Refine' cuando es falsy. Pasamos un sentinel
                 truthy y mapeamos onOpenRefinePanel a goRegenerate, que
                 manda al usuario a /requerimiento con el draft cargado. */
                generationId="eval-session"
                refineBusy={false}
                refineLocked={false}
                bubbleRefineError={null}
                onPointerDownContent={(e) => e.stopPropagation()}
                onCancel={() => setSelectionBubble(null)}
                onConfirmMark={confirmSelectionBubble}
                onOpenRefinePanel={goRegenerate}
                onMarkNoteChange={(note) => setSelectionBubble((b) => (b ? { ...b, note } : null))}
                onRefineInstructionsChange={() => {}}
                onRefineBackToMarkPanel={() => setSelectionBubble(null)}
                onSubmitRefineFromBubble={() => {}}
              />
            ) : null}
            <div className="overflow-hidden rounded-lg border border-line bg-bg-sunk lg:sticky lg:top-6">
              <div className="flex items-baseline justify-between gap-3 border-b border-line px-5 py-4">
                <h2 className="font-display text-lg leading-none font-normal text-ink">
                  {t("eval.rubricTitle")}
                </h2>
                <span className="font-mono text-xxs tracking-widest text-ink-mute uppercase">
                  {t("eval.rubricCriteriaCount")}
                </span>
              </div>

              <div className="px-5 py-1">
                {CRITERIA_KEYS.map((c) => (
                  <div key={c} className="border-b border-line-soft py-3 last:border-b-0">
                    <div className="mb-2 grid grid-cols-[1fr_auto] items-baseline gap-2">
                      <span className="text-sm font-medium text-ink">{t(`eval.criteria.${c}`)}</span>
                      <span
                        className={cn(
                          "tnum font-display text-lg leading-none",
                          scores[c] > 0 ? "text-ink" : "text-ink-faint",
                        )}
                      >
                        {scores[c]}
                      </span>
                    </div>
                    <Meter
                      value={scores[c]}
                      max={10}
                      interactive
                      onValueChange={(v) => setScores((prev) => ({ ...prev, [c]: v }))}
                      label={t(`eval.criteria.${c}`)}
                    />
                  </div>
                ))}
              </div>

              <div className="relative mx-5 mt-3 mb-1 flex items-center justify-between gap-4 rounded-md border border-score-final-border bg-score-final-bg px-5 py-4 text-score-final-fg after:absolute after:top-2 after:right-2.5 after:text-xs after:text-accent after:content-['★']">
                <span className="font-mono text-xxs tracking-widest uppercase opacity-80">
                  {t("eval.scoreFinal")}
                </span>
                <span className="tnum font-display text-4xl leading-none tracking-tight">
                  {avg.toFixed(1)}
                  <span className="ml-0.5 font-mono text-lg text-accent">/10</span>
                </span>
              </div>

              {meta.length > 0 ? (
                <div className="border-t border-line px-5 py-4">
                  <p className="mb-3 font-mono text-xxs tracking-caps text-ink-mute uppercase">
                    {t("eval.metaTitle")}
                  </p>
                  <dl className="grid gap-0">
                    {meta.map((m) => (
                      <div
                        key={m.labelKey}
                        className="grid grid-cols-[72px_1fr] gap-3 border-b border-line-soft py-1.5 text-xs last:border-b-0"
                      >
                        <dt className="font-mono text-xxs tracking-widest text-ink-mute uppercase">
                          {t(`eval.meta.${m.labelKey}`)}
                        </dt>
                        <dd className="min-w-0 font-medium break-words text-ink">{m.v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : null}

              <section
                className="border-t border-line px-5 py-4 pb-6"
                aria-label={t("eval.notesTitle")}
              >
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="font-mono text-xxs tracking-widest text-ink-mute uppercase">
                    {t("eval.notesTitle")}
                  </p>
                  <div className="flex items-center gap-2">
                    {marks.length > 0 ? (
                      <p className="font-mono text-xxs tracking-caps text-ink-mute uppercase">
                        {t("eval.notesCount", { count: marks.length })}
                      </p>
                    ) : null}
                    {marks.length > 0 ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        shape="round"
                        onClick={() => setNotesPinned((p) => !p)}
                        aria-pressed={notesPinned}
                        className="h-7 w-7 border border-line bg-surface text-ink-mute transition-colors duration-150 hover:border-ink hover:bg-transparent hover:text-ink focus-visible:ring-[3px] focus-visible:ring-focus aria-pressed:border-ink aria-pressed:bg-bg-sunk aria-pressed:text-ink"
                        aria-label={notesPinned ? t("eval.notesUnpin") : t("eval.notesPin")}
                        title={notesPinned ? t("eval.notesUnpin") : t("eval.notesPin")}
                      >
                        <span aria-hidden className="text-xs leading-none">
                          {notesPinned ? "▾" : "▸"}
                        </span>
                      </Button>
                    ) : null}
                  </div>
                </div>

                {marks.length > 0 ? (
                  <div
                    className={"note-stack" + (notesPinned ? " note-stack--pinned" : "")}
                    aria-label={t("eval.notesStackAria")}
                    tabIndex={0}
                  >
                    {marks.map((m, i) => (
                      <article
                        key={m.id}
                        className="note-card"
                        data-color={m.color ?? "yellow"}
                        style={{ "--i": i } as CSSProperties}
                      >
                        <p className="note-card__quote">
                          <q>{storyBody.slice(m.start, m.end)}</q>
                        </p>
                        <textarea
                          value={m.note ?? ""}
                          onChange={(e) => updateMarkNote(m.id, e.target.value)}
                          rows={2}
                          placeholder={t("eval.notesPlaceholder")}
                          className="note-card__note"
                          aria-label={t("eval.notesPlaceholder")}
                        />
                        <div className="note-card__actions">
                          <button type="button" onClick={goRegenerate} className="note-card__regen">
                            {t("myGen.refineWithLlm")}
                          </button>
                          <div
                            className="note-card__swatches"
                            role="group"
                            aria-label={t("eval.notesColorAria")}
                          >
                            {NOTE_COLORS.map((c) => (
                              <button
                                key={c}
                                type="button"
                                className="note-card__swatch"
                                data-color={c}
                                aria-label={c}
                                aria-pressed={(m.color ?? "yellow") === c}
                                onClick={() => updateMarkColor(m.id, c)}
                              />
                            ))}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeMark(m.id)}
                          className="note-card__remove"
                          aria-label={t("eval.notesRemove")}
                        >
                          ×
                        </button>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="flex items-center gap-2 font-mono text-xxs tracking-wider text-ink-mute before:h-px before:w-4.5 before:bg-ink-faint before:content-['']">
                    {t("eval.notesHint")}
                  </p>
                )}
              </section>

              {data.fullResponse?.candidates && data.fullResponse.candidates.length > 1 && (
                <p className="border-t border-line px-5 py-3 text-xs text-ink-mute">
                  {t("eval.candidatesNote", { count: data.fullResponse.candidates.length })}
                </p>
              )}
            </div>
          </aside>
        </div>

        {useEvaluatorMobileLayout ? (
          <div className="mt-10 flex flex-col items-stretch gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-xxs tracking-caps text-ink-mute uppercase">
                {t("eval.scoreFinal")}
              </p>
              <p className="tnum font-serif text-4xl leading-none font-normal tracking-tight text-ink">
                {avg.toFixed(1)}
                <span className="text-lg text-ink-mute">/10</span>
              </p>
            </div>
            <Button
              variant="default"
              type="button"
              size="lg"
              disabled={saveState === "saving"}
              onClick={() => void handleSaveHumanEvaluation()}
              className="w-full sm:w-auto"
            >
              {saveState === "saving" ? t("eval.saving") : t("eval.saveEval")}
            </Button>
          </div>
        ) : null}

        <UnsavedChangesModal
          open={unsavedModalOpen}
          variant={hasSavedEvalOnce ? "sinceLastSave" : "neverSaved"}
          onKeepEditing={handleUnsavedKeepEditing}
          onDiscard={handleUnsavedDiscard}
          onSaveAndLeave={handleUnsavedSaveAndLeave}
          saveAndLeaveLoading={saveState === "saving"}
          saveAndLeaveDisabled={!data}
        />
      </>
    </TooltipProvider>
  );
}

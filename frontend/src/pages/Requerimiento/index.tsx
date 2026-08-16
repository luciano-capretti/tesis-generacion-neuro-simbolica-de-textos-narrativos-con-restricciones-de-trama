import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  FormAside,
  FormDrawer,
  FormHead,
  FormReceipt,
  FormShell,
  GenerationProgress,
  Skeleton,
  SkeletonText,
  type FormStep,
} from "@/components";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ApiError } from "@/api/client";
import { loadLastStoryRequest, saveLastStoryRequest } from "@/lib/storyRequestStorage";
import type { EvaluacionLocationState } from "@/hooks/useDelayedEvalNavigation";
import type { ExperimentItem } from "@/types/api";
import { useAois, useExperiments, useOptions } from "@/api/queries/options";
import { useEvaluatorPresets } from "@/api/queries/evaluator";
import { useMyCounters } from "@/api/queries/stories";
import { useCreateStory } from "@/api/mutations/stories";
import { useDelayedEvalNavigation } from "@/hooks/useDelayedEvalNavigation";
import { isComparisonMode } from "@/lib/storyModes";
import { storyRequestSchema, type StoryRequestForm } from "@/schemas/story-request";

import {
  buildStoryPayload,
  computeFormProgress,
  DEFAULT_TRAITS,
  INITIAL_CHARS,
  linesToCharacters,
  pad,
  presetCharsToChars,
  STEP_KEYS,
  type Character,
  type StepKey,
} from "./shared";
import { ConfigStep } from "./parts/ConfigStep";
import { PlotStep } from "./parts/PlotStep";
import { CharactersStep } from "./parts/CharactersStep";
import { FormaStep } from "./parts/FormaStep";
import { AoisStep } from "./parts/AoisStep";
import { OrderDrawerBody } from "./parts/PreviewPanel";

// Defaults para el form al primer mount. Los reales (mode default del backend,
// AoIs seed) los hidrata el effect inicial cuando getOptions resuelve.
const FORM_DEFAULTS: StoryRequestForm = {
  mode: "",
  model: "",
  judgeModel: "",
  generationMethod: "",
  strategyBase: "sequential",
  temperature: 0.7,
  genre: "Realismo mágico",
  arc: "viaje",
  plotText:
    "En una aldea rodeada de montañas, un aprendiz de botánica descubre que las flores del valle reaccionan a la música.",
  storyTitle: "",
  chars: INITIAL_CHARS,
  activeAoiNames: [],
  selectedInterleavingPresetId: null,
};

export default function Requerimiento() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const {
    uiLocked: generateUiLocked,
    progressActive: generateProgressActive,
    beginRequest: beginGenerateRequest,
    completeRequestAndNavigate: queueEvalNavigationAfterProgress,
    failRequest: failGenerateRequest,
    cancelPendingNavigation: cancelPendingEvalNavigation,
  } = useDelayedEvalNavigation(navigate);
  const location = useLocation();

  const arcOptions = useMemo(
    () =>
      (
        [
          "viaje",
          "viaje_del_heroe",
          "maduracion",
          "busqueda",
          "tragedia",
          "espiral",
          "redencion",
        ] as const
      ).map((value) => ({ value, label: t(`req.arcs.${value}`) })),
    [t],
  );
  const flow =
    (location.state as { flow?: string } | null)?.flow === "guided" ? "guided" : "manual";
  const restoreFromEval = Boolean(
    (location.state as { restoreFromEval?: boolean } | null)?.restoreFromEval,
  );

  // ── Form (react-hook-form) ─────────────────────────────────────────────────
  const form = useForm<StoryRequestForm>({
    resolver: zodResolver(storyRequestSchema),
    defaultValues: FORM_DEFAULTS,
    mode: "onChange",
  });
  const { control, setValue, getValues, watch, reset } = form;
  const charsArray = useFieldArray({ control, name: "chars" });

  // Subscripciones reactivas solo a los campos que index.tsx necesita observar
  // (derivar opciones, calcular progreso, validar antes de submit, etc.). Los
  // parts hacen sus propios watch sobre la slice que renderizan.
  const mode = watch("mode");
  const generationMethod = watch("generationMethod");
  const plotText = watch("plotText");
  const genre = watch("genre");
  const chars = watch("chars");
  const activeAoiNames = watch("activeAoiNames");
  const selectedInterleavingPresetId = watch("selectedInterleavingPresetId");

  // ── Queries (TanStack Query) ───────────────────────────────────────────────
  // Options + AoIs + interleaving presets son configuracion (rara vez cambia);
  // staleTime de 30min ya configurado en api/queries/options.ts y evaluator.ts.
  // Counters refresca cada 30s para reflejar generaciones recientes del usuario.
  // Experiments se fetchea solo en flow=guided (gated por enabled).
  const optionsQuery = useOptions();
  const aoisQuery = useAois();
  const presetsQuery = useEvaluatorPresets();
  const countersQuery = useMyCounters();
  const options = optionsQuery.data ?? null;
  const aoiList = useMemo(() => aoisQuery.data?.aois ?? [], [aoisQuery.data]);
  const interleavingPresets = useMemo(() => presetsQuery.data?.presets ?? [], [presetsQuery.data]);
  const counters = countersQuery.data ?? null;

  const configLoading = optionsQuery.isPending || aoisQuery.isPending || presetsQuery.isPending;
  // Si fallan options o aois el page muestra el error screen. Presets es
  // best-effort: si falla el FE sigue funcionando sin el switcher.
  const configError = optionsQuery.error?.message ?? aoisQuery.error?.message ?? null;

  // ── UI-only state ──────────────────────────────────────────────────────────
  const [previewVisible, setPreviewVisible] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [experimentIndex, setExperimentIndex] = useState(0);

  // ── Mutation ───────────────────────────────────────────────────────────────
  const createStory = useCreateStory();

  // ── Options derivadas para los SelectDropdown ──────────────────────────────
  const modeOptions = useMemo(
    () =>
      (options?.modes ?? []).map((m) => ({
        value: m.id,
        label: t(`req.modeNames.${m.id}`, { defaultValue: m.name }),
        hint: m.description ?? undefined,
      })),
    [options, t],
  );
  const modelOptions = useMemo(
    () => [
      { value: "", label: t("req.fields.modelDefault") },
      ...(options?.models ?? []).map((m) => ({ value: m, label: m })),
    ],
    [options, t],
  );
  const judgeModelOptions = useMemo(
    () => [
      { value: "", label: t("req.fields.judgeModelDefault") },
      ...(options?.models ?? []).map((m) => ({ value: m, label: m })),
    ],
    [options, t],
  );
  const genMethodOptions = useMemo(
    () => [
      { value: "", label: t("req.fields.genMethodPlaceholder") },
      ...(options?.generation_methods ?? []).map((gm) => ({ value: gm.id, label: gm.name })),
    ],
    [options, t],
  );
  const strategyBaseOptions = useMemo(
    () => (options?.strategies ?? []).map((s) => ({ value: s.id, label: s.name })),
    [options],
  );

  const activeStepKeys = useMemo((): StepKey[] => {
    if (mode === "0") return ["config", "plot"];
    if (mode === "1") return ["config", "plot", "forma", "aois"];
    return [...STEP_KEYS];
  }, [mode]);

  const formSteps = useMemo<FormStep[]>(
    () => activeStepKeys.map((key) => ({ key, label: t(`req.steps.${key}`) })),
    [activeStepKeys, t],
  );

  // ── Helpers expuestos a las parts ──────────────────────────────────────────
  // Refetch manual del contador post-generacion (TQ invalida via mutation
  // pero queremos asegurar el numero nuevo en el header lo antes posible).
  const refetchCounters = countersQuery.refetch;

  // Experiments solo en flow=guided. Usamos enabled para no fetchear de mas.
  const experimentsQuery = useExperiments({
    enabled: flow === "guided" && !configLoading && !configError,
  });
  const experiments = useMemo(
    () => experimentsQuery.data?.experiments ?? [],
    [experimentsQuery.data],
  );
  const experimentsError = experimentsQuery.error ? experimentsQuery.error.message : null;

  const currentExperiment = flow === "guided" ? (experiments[experimentIndex] ?? null) : null;

  const applyInterleavingPreset = useCallback(
    (id: string) => {
      const preset = interleavingPresets.find((p) => p.id === id);
      if (!preset) return;
      setValue("selectedInterleavingPresetId", preset.id);
      setValue("plotText", preset.plot, { shouldValidate: true });
      if (preset.genre) setValue("genre", preset.genre);
      if (preset.arc) setValue("arc", preset.arc);
      setValue("activeAoiNames", [...preset.interleaving_aois]);
      setValue("chars", presetCharsToChars(preset));
    },
    [interleavingPresets, setValue],
  );

  const applyExperiment = useCallback(
    (exp: ExperimentItem) => {
      setValue("plotText", exp.plot || "", { shouldValidate: true });
      setValue("genre", exp.genre || "");
      setValue("arc", exp.arc || "viaje");
      setValue(
        "chars",
        exp.characters?.length
          ? linesToCharacters(exp.characters)
          : [{ ...INITIAL_CHARS[0], id: "1" }],
      );
      const names = exp.plot_schema_aois ?? [];
      setValue("activeAoiNames", [...names]);
      setValue("strategyBase", exp.plot_schema_strategy || "sequential");
      if (exp.generation_method) setValue("generationMethod", exp.generation_method);
    },
    [setValue],
  );

  // ── Effects ────────────────────────────────────────────────────────────────
  // Hidratacion inicial del form cuando llegan options + aois desde TQ.
  // Se dispara una sola vez (cuando mode esta vacio = no hidratado todavia).
  // Si el usuario cambia mode/model/etc, no re-disparamos.
  const initialHydratedRef = useMemo(() => ({ done: false }), []);
  useEffect(() => {
    if (initialHydratedRef.done) return;
    if (!options || aoisQuery.isPending) return;
    setValue("mode", options.default_mode || (options.modes[0]?.id ?? "3"));
    setValue("model", options.default_model || "");
    setValue("judgeModel", options.default_judge_model || "");
    const names = aoiList.map((a) => a.name).filter(Boolean);
    const seed: string[] = [];
    names.slice(0, 2).forEach((n) => seed.push(n));
    if (seed.length === 0 && options.aoi_names?.length) {
      options.aoi_names.slice(0, 2).forEach((n) => seed.push(n));
    }
    setValue("activeAoiNames", seed);
    initialHydratedRef.done = true;
  }, [options, aoisQuery.isPending, aoiList, setValue, initialHydratedRef]);

  useEffect(() => {
    if (restoreFromEval && !configLoading) {
      const saved = loadLastStoryRequest();
      if (saved) {
        const restored: Partial<StoryRequestForm> = {
          plotText: saved.plot ?? "",
          genre: saved.genre ?? "",
          arc: saved.arc ?? "viaje",
          mode: saved.mode ?? "3",
          model: saved.model ?? "",
          judgeModel: saved.judge_model ?? "",
          generationMethod: saved.generation_method ?? "",
          strategyBase: saved.plot_schema_strategy ?? "sequential",
          temperature: typeof saved.temperature === "number" ? saved.temperature : 0.7,
          storyTitle: saved.story_title ?? "",
          activeAoiNames: [...(saved.plot_schema_aois ?? [])],
        };
        if (saved.character_attributes?.length) {
          restored.chars = saved.character_attributes.map((ca, i) => ({
            id: `r-${i}`,
            name: ca.name,
            role: ca.description ?? "",
            isProtagonist: i === 0,
            traits: {
              valentia: ca.attributes.valentia,
              bondad: ca.attributes.bondad,
              astucia: ca.attributes.astucia,
              maldad: ca.attributes.maldad,
              carisma: ca.attributes.carisma,
            },
          }));
        } else {
          restored.chars = (
            saved.characters?.length ? linesToCharacters(saved.characters) : INITIAL_CHARS
          ).map((c, i) => ({ ...c, id: String(i) }));
        }
        // reset preserva los defaults que NO se sobreescriben en `restored`.
        reset({ ...getValues(), ...restored });
      }
      navigate(".", { replace: true, state: {} });
    }
  }, [restoreFromEval, configLoading, navigate, reset, getValues]);

  // Aplicar el primer experimento automaticamente cuando llegan los datos en
  // flow=guided. Trigger: cuando experiments[0] aparece y todavia no aplicamos.
  const guidedAppliedRef = useMemo(() => ({ id: null as string | null }), []);
  useEffect(() => {
    if (flow !== "guided" || experiments.length === 0) return;
    const first = experiments[0];
    if (guidedAppliedRef.id === first.id) return;
    setExperimentIndex(0);
    applyExperiment(first);
    guidedAppliedRef.id = first.id;
  }, [flow, experiments, applyExperiment, guidedAppliedRef]);

  // ── Mutators sobre el form expuestos a las parts ───────────────────────────
  const toggleAoiName = useCallback(
    (name: string) => {
      const current = getValues("activeAoiNames");
      const next = current.includes(name) ? current.filter((n) => n !== name) : [...current, name];
      setValue("activeAoiNames", next, { shouldValidate: true });
    },
    [getValues, setValue],
  );

  const updateChar = useCallback(
    (id: string, patch: Partial<Character>) => {
      const next = getValues("chars").map((c) => (c.id === id ? { ...c, ...patch } : c));
      setValue("chars", next, { shouldDirty: true });
    },
    [getValues, setValue],
  );

  const updateTrait = useCallback(
    (id: string, trait: keyof Character["traits"], value: number) => {
      const next = getValues("chars").map((c) =>
        c.id === id ? { ...c, traits: { ...c.traits, [trait]: value } } : c,
      );
      setValue("chars", next, { shouldDirty: true });
    },
    [getValues, setValue],
  );

  const removeChar = useCallback(
    (id: string) => {
      const idx = getValues("chars").findIndex((c) => c.id === id);
      if (idx >= 0) charsArray.remove(idx);
    },
    [getValues, charsArray],
  );

  const addChar = useCallback(() => {
    // crypto.randomUUID() en vez de Date.now(): 2 clicks dentro del mismo ms
    // (e2e con userEvent) generarian el mismo id -> RHF key collision.
    charsArray.append({
      id:
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `c-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: "",
      role: "",
      isProtagonist: false,
      traits: { ...DEFAULT_TRAITS },
    });
  }, [charsArray]);

  const toggleProtagonist = useCallback(
    (id: string) => {
      const next = getValues("chars").map((c) =>
        c.id === id ? { ...c, isProtagonist: !c.isProtagonist } : { ...c, isProtagonist: false },
      );
      setValue("chars", next, { shouldDirty: true });
    },
    [getValues, setValue],
  );

  // ── Derivados de presentacion ──────────────────────────────────────────────
  const activeAoisArr = useMemo(
    () => aoiList.filter((a) => activeAoiNames.includes(a.name)),
    [aoiList, activeAoiNames],
  );

  const modeLabel = useMemo(() => {
    const fallback =
      options?.modes.find((m) => m.id === mode)?.name ?? t("req.modeLabelFallback", { id: mode });
    return mode ? t(`req.modeNames.${mode}`, { defaultValue: fallback }) : fallback;
  }, [options, mode, t]);

  const modeHelpText = useMemo(() => {
    const fromApi = options?.modes.find((m) => m.id === mode)?.description ?? "";
    if (i18n.language.startsWith("en")) {
      return t(`req.modeDesc.${mode}`, { defaultValue: fromApi });
    }
    return fromApi;
  }, [options, mode, i18n.language, t]);

  const charactersSectionHint = useMemo(
    () =>
      mode === "4"
        ? t("req.sections.characters.hintMode4")
        : t("req.sections.characters.hintOptional"),
    [mode, t],
  );

  const formProgress = useMemo(
    () =>
      computeFormProgress({
        mode,
        generationMethod,
        plotText,
        chars,
        genre,
        activeAoiNames,
        stepKeys: activeStepKeys,
      }),
    [mode, generationMethod, plotText, chars, genre, activeAoiNames, activeStepKeys],
  );

  // Validacion condicional al mode (Zod solo cubre el shape estructural;
  // las reglas que dependen del mode viven aca).
  const validateBeforeReview = useCallback((): string | null => {
    if (!plotText.trim() || plotText.trim().length < 5) {
      return t("req.validation.plotMin");
    }
    if (isComparisonMode(mode) && activeAoiNames.length === 0) {
      return t("req.validation.aois34");
    }
    if (mode === "4") {
      const named = chars.filter((c) => c.name.trim());
      if (named.length === 0) {
        return t("req.validation.mode4Chars");
      }
    }
    if (mode !== "0" && !genre.trim()) {
      return t("req.validation.genre");
    }
    return null;
  }, [t, plotText, mode, activeAoiNames, chars, genre]);

  const canSubmitForm = useMemo(() => validateBeforeReview() === null, [validateBeforeReview]);

  /** Primer paso: solo abre la sidebar de resumen; no llama al backend. */
  function handleReviewClick() {
    setGenerateError(null);
    const err = validateBeforeReview();
    if (err) {
      setGenerateError(err);
      return;
    }
    setPreviewVisible(true);
  }

  function handleCloseReview() {
    cancelPendingEvalNavigation();
    setPreviewVisible(false);
    setGenerateError(null);
  }

  /** Segundo paso: envía POST /api/story (después de revisar en la sidebar). */
  async function handleConfirmGenerate() {
    setGenerateError(null);
    const err = validateBeforeReview();
    if (err) {
      setGenerateError(err);
      return;
    }

    const values = getValues();
    const payload = buildStoryPayload({
      plot: values.plotText,
      storyTitle: values.storyTitle,
      genre: values.genre,
      arc: values.arc,
      chars: values.chars,
      mode: values.mode,
      model: values.model,
      judgeModel: values.judgeModel,
      generationMethod: values.generationMethod,
      activeAoiNames: [...values.activeAoiNames],
      strategy: values.strategyBase,
      temperature: values.temperature,
      experiment: currentExperiment,
    });

    saveLastStoryRequest(payload, "requerimiento");
    beginGenerateRequest();
    try {
      const response = await createStory.mutateAsync(payload);
      const evalState: EvaluacionLocationState = {
        story: typeof response.story === "string" ? response.story : String(response.story ?? ""),
        plot_schema: response.plot_schema,
        mode: response.mode,
        model: response.model,
        requestSummary: {
          plot: values.plotText,
          genre: values.genre,
          arc: values.arc,
          interleaving_aois: isComparisonMode(values.mode) ? [...values.activeAoiNames] : undefined,
          interleaving_strategy: undefined,
        },
        fullResponse: response,
      };
      queueEvalNavigationAfterProgress(evalState);
      // El mutation ya invalida qk.stories.all() en onSuccess; este refetch
      // solo asegura que el contador del header se actualice antes de navegar.
      void refetchCounters();
    } catch (e) {
      failGenerateRequest();
      if (e instanceof ApiError && e.status === 401) {
        navigate("/login", { state: { from: "/requerimiento" } });
        return;
      }
      const msg =
        e instanceof ApiError ? e.detail : e instanceof Error ? e.message : t("req.generateError");
      setGenerateError(msg);
    }
  }

  const nextExperiment = () => {
    if (experiments.length <= 1) return;
    const next = (experimentIndex + 1) % experiments.length;
    setExperimentIndex(next);
    applyExperiment(experiments[next]);
  };

  const sessionEyebrow = restoreFromEval
    ? t("req.sessionRestore")
    : flow === "guided"
      ? t("req.sessionGuided")
      : t("req.sessionManual");

  if (configLoading) {
    return (
      <div className="py-8" aria-busy="true" aria-label={t("req.loading")}>
        <div className="mb-8 flex flex-col gap-3 border-b border-line pb-5">
          <Skeleton height={12} width="18%" />
          <Skeleton height={30} width="60%" />
          <Skeleton height={14} width="42%" />
        </div>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
          <div className="flex flex-col gap-5">
            <Skeleton height={44} />
            <Skeleton height={44} />
            <SkeletonText lines={2} lineHeight={12} />
            <Skeleton height={90} />
            <Skeleton height={44} width={180} pill />
          </div>
          <aside className="hidden flex-col gap-3 lg:flex">
            <Skeleton height={16} width="45%" />
            <Skeleton height={60} />
            <Skeleton height={60} />
            <Skeleton height={60} />
          </aside>
        </div>
      </div>
    );
  }

  if (configError) {
    return (
      <div className="max-w-lg px-4 py-16">
        <p className="mb-2 font-serif text-lg text-ink">{t("req.configErrorTitle")}</p>
        <p className="mb-4 text-sm text-ink-soft">{configError}</p>
        <p className="text-sm text-ink-mute">
          {t("req.configErrorLine", {
            host: "127.0.0.1:8000",
            cmd: "uvicorn infrastructure.api:api --reload",
          })}
        </p>
      </div>
    );
  }

  return (
    <>
      <FormHead
        eyebrow={sessionEyebrow}
        title={<Trans i18nKey="req.headTitle" components={{ 1: <em /> }} />}
        sub={t("req.headSub")}
        stamp={{
          label: t("req.orderStamp"),
          orderNum: `REQ-${pad(counters?.user.requerimiento ?? 0, 3)}`,
          totalNum: `REQTOT-${pad(counters?.total.requerimiento ?? 0, 4)}`,
          date: new Date().toLocaleDateString(i18n.language === "en" ? "en-US" : "es-AR", {
            day: "numeric",
            month: "short",
            year: "numeric",
          }),
        }}
      />

      {flow === "guided" && (
        <div
          className="mb-6 rounded border border-line bg-bg-sunk px-4 py-3 text-sm text-ink"
          role="status"
        >
          {experimentsError ? (
            <span className="text-red-700">{experimentsError}</span>
          ) : currentExperiment ? (
            <>
              <strong className="font-medium">
                {currentExperiment.title ?? t("req.experimentFallback")}
              </strong>
              <span className="text-ink-mute">
                {" "}
                · {experimentIndex + 1}/{experiments.length || 1}
              </span>
              {experiments.length > 1 && (
                <Button
                  type="button"
                  variant="link"
                  className="ml-4 h-auto p-0 text-ink-soft underline hover:text-ink"
                  onClick={nextExperiment}
                >
                  {t("req.nextExperiment")}
                </Button>
              )}
            </>
          ) : (
            <span>{t("req.noExperiments")}</span>
          )}
        </div>
      )}

      {generateError && (
        <Alert variant="danger" className="mb-6">
          <AlertDescription>{generateError}</AlertDescription>
        </Alert>
      )}

      <FormShell
        aside={
          <FormAside
            steps={formSteps}
            currentKey={formProgress.currentKey}
            orderNum={`REQ-${pad(counters?.user.requerimiento ?? 0, 3)}`}
            completionPct={formProgress.completionPct}
            allSectionsComplete={formProgress.allSectionsComplete}
          />
        }
      >
        <ConfigStep
          form={form}
          modeOptions={modeOptions}
          modelOptions={modelOptions}
          judgeModelOptions={judgeModelOptions}
          genMethodOptions={genMethodOptions}
          strategyBaseOptions={strategyBaseOptions}
          modeHelpText={modeHelpText}
        />

        <PlotStep
          form={form}
          interleavingPresets={interleavingPresets}
          selectedInterleavingPresetId={selectedInterleavingPresetId}
          applyInterleavingPreset={applyInterleavingPreset}
        />

        <CharactersStep
          mode={mode}
          chars={chars}
          charactersSectionHint={charactersSectionHint}
          updateChar={updateChar}
          updateTrait={updateTrait}
          removeChar={removeChar}
          addChar={addChar}
          toggleProtagonist={toggleProtagonist}
        />

        <FormaStep form={form} arcOptions={arcOptions} />

        <AoisStep
          mode={mode}
          activeAoiNames={activeAoiNames}
          toggleAoiName={toggleAoiName}
          aoiList={aoiList}
        />
      </FormShell>

      {/* RECIBO compacto: trigger del drawer. Click valida y abre el review. */}
      <FormReceipt
        orderNum={`REQ-${pad(counters?.user.requerimiento ?? 0, 3)}`}
        summaryLabel={t("req.receipt.summary", { pct: formProgress.completionPct })}
        viewLabel={t("req.receipt.view")}
        expanded={previewVisible}
        onClick={handleReviewClick}
      />

      {/* DRAWER lateral con el resumen del pedido. Cierre bloqueado mientras
          genera (no se pierde el progreso ni la navegacion diferida). */}
      <FormDrawer
        open={previewVisible}
        onOpenChange={(open) => {
          if (!open && !generateUiLocked) handleCloseReview();
        }}
        title={t("req.drawer.title")}
        liveLabel={t("req.drawer.live")}
        descLabel={t("req.drawer.desc")}
        locked={generateUiLocked}
        footer={
          generateUiLocked ? (
            <GenerationProgress
              active={generateProgressActive}
              message={t("req.preview.generating")}
              hint={t("common.generationProgressLead")}
              tone="footer"
              className="min-w-0"
            />
          ) : (
            <div className="flex justify-end gap-2">
              <Button variant="ghost" type="button" onClick={handleCloseReview}>
                {t("req.footer.backEdit")}
              </Button>
              <Button
                variant="default"
                type="button"
                disabled={!canSubmitForm}
                onClick={() => void handleConfirmGenerate()}
              >
                {t("req.footer.confirmGenerate")} <span aria-hidden>⟶</span>
              </Button>
            </div>
          )
        }
      >
        <OrderDrawerBody form={form} modeLabel={modeLabel} activeAoisArr={activeAoisArr} />
      </FormDrawer>
    </>
  );
}

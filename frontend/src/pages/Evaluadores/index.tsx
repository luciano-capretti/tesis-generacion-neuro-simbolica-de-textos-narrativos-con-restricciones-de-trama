import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import {
  type CharacterTraits,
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
import {
  getLastStorySource,
  loadLastStoryRequest,
  saveLastStoryRequest,
} from "@/lib/storyRequestStorage";
import type { EvaluacionLocationState } from "@/hooks/useDelayedEvalNavigation";
import { useAois, useOptions } from "@/api/queries/options";
import { useEvaluatorPresets } from "@/api/queries/evaluator";
import { useMyCounters } from "@/api/queries/stories";
import { useCreateStory } from "@/api/mutations/stories";
import { useDelayedEvalNavigation } from "@/hooks/useDelayedEvalNavigation";
import { evaluadorConfigSchema, type EvaluadorConfigForm } from "@/schemas/evaluador-config";
import {
  buildEvaluatorPayload,
  computeFormProgress,
  DEFAULT_TRAITS,
  FORM_DEFAULTS,
  INITIAL_CHARS,
  linesToCharacters,
  pad,
  presetCharsToChars,
  STEP_KEYS,
  type EvMode,
} from "./shared";
import { ModoStep } from "./parts/ModoStep";
import { PlotStep } from "./parts/PlotStep";
import { CharactersStep } from "./parts/CharactersStep";
import { GeneroStep } from "./parts/GeneroStep";
import { AoisStep } from "./parts/AoisStep";
import { OrderDrawerBody } from "./parts/OrderDrawerBody";

export default function Evaluadores() {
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
  const restoreFromEval = Boolean(
    (location.state as { restoreFromEval?: boolean } | null)?.restoreFromEval,
  );

  const formSteps = useMemo<FormStep[]>(
    () => STEP_KEYS.map((key) => ({ key, label: t(`ev.steps.${key}`) })),
    [t],
  );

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

  const form = useForm<EvaluadorConfigForm>({
    resolver: zodResolver(evaluadorConfigSchema),
    defaultValues: FORM_DEFAULTS,
    mode: "onSubmit",
  });
  const charsField = useFieldArray({ control: form.control, name: "chars" });

  // useWatch granular para que la page re-renderice solo lo que mira (derivar
  // opciones, progreso, validar antes de generar). Los parts hacen sus propios
  // watch sobre la slice que renderizan.
  const mode = useWatch({ control: form.control, name: "mode" });
  const plotText = useWatch({ control: form.control, name: "plotText" });
  const genre = useWatch({ control: form.control, name: "genre" });
  const arc = useWatch({ control: form.control, name: "arc" });
  const chars = useWatch({ control: form.control, name: "chars" });
  const activeAoiNames = useWatch({ control: form.control, name: "activeAoiNames" });

  const optionsQ = useOptions();
  const aoisQ = useAois();
  const presetsQ = useEvaluatorPresets({
    // Fallback defensivo: si /api/evaluator-presets falla, el form sigue
    // funcionando sin presets (el switcher se oculta por el length>0 gate).
    retry: false,
  });
  const countersQ = useMyCounters();
  const createStory = useCreateStory();

  const configLoading = optionsQ.isLoading || aoisQ.isLoading;
  const configError =
    optionsQ.error instanceof Error
      ? optionsQ.error.message
      : aoisQ.error instanceof Error
        ? aoisQ.error.message
        : null;

  const aoiList = useMemo(() => aoisQ.data?.aois ?? [], [aoisQ.data]);
  const presets = useMemo(() => presetsQ.data?.presets ?? [], [presetsQ.data]);
  const counters = countersQ.data ?? null;

  // Aplicar defaults del backend + primer preset una vez bootstrap listo.
  // Si restoreFromEval esta activo, el effect de abajo pisara plot/chars/AOIs.
  const bootstrapDone = !configLoading;
  useEffect(() => {
    if (!bootstrapDone) return;
    if (optionsQ.data?.default_model) form.setValue("model", optionsQ.data.default_model);
    if (optionsQ.data?.strategies?.[0]?.id)
      form.setValue("strategy", optionsQ.data.strategies[0].id);

    const initial = presets[0];
    if (initial) {
      form.setValue("plotText", initial.plot);
      form.setValue("activeAoiNames", initial.interleaving_aois ?? []);
      form.setValue("chars", presetCharsToChars(initial));
    } else if (aoiList.length || optionsQ.data?.aoi_names?.length) {
      // Fallback sin presets: AOIs con los 2 primeros disponibles.
      const names = aoiList.map((a) => a.name).filter(Boolean);
      const seed = names.slice(0, 2);
      const final = seed.length > 0 ? seed : (optionsQ.data?.aoi_names ?? []).slice(0, 2);
      form.setValue("activeAoiNames", final);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- corre solo al terminar bootstrap, no en cada render
  }, [bootstrapDone, optionsQ.data?.default_model]);

  useEffect(() => {
    if (!restoreFromEval || configLoading) return;
    if (getLastStorySource() !== "evaluadores") return;
    const saved = loadLastStoryRequest();
    if (saved) {
      form.setValue("plotText", saved.plot ?? "");
      form.setValue("genre", saved.genre ?? "");
      form.setValue("arc", saved.arc ?? "viaje");
      form.setValue("model", saved.model ?? "");
      form.setValue("strategy", saved.interleaving_strategy ?? "sequential");
      if (saved.mode === "3" || saved.mode === "4") form.setValue("mode", saved.mode);
      if (saved.interleaving_aois?.length) form.setValue("activeAoiNames", saved.interleaving_aois);
      if (saved.character_attributes?.length) {
        form.setValue(
          "chars",
          saved.character_attributes.map((ca, i) => ({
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
          })),
        );
      } else {
        form.setValue(
          "chars",
          saved.characters?.length ? linesToCharacters(saved.characters) : INITIAL_CHARS,
        );
      }
    }
    navigate(".", { replace: true, state: {} });
  }, [restoreFromEval, configLoading, navigate, form]);

  const applyPreset = useCallback(
    (id: string) => {
      const preset = presets.find((p) => p.id === id);
      if (!preset) return;
      form.setValue("plotText", preset.plot);
      form.setValue("activeAoiNames", preset.interleaving_aois ?? []);
      form.setValue("chars", presetCharsToChars(preset));
    },
    [presets, form],
  );

  // Tracking del preset seleccionado: el primero o el match exacto de plot.
  const selectedPresetId = useMemo(() => {
    const match = presets.find((p) => p.plot === plotText);
    return match?.id ?? null;
  }, [presets, plotText]);

  const toggleAoiName = useCallback(
    (name: string) => {
      const current = form.getValues("activeAoiNames");
      const next = current.includes(name) ? current.filter((n) => n !== name) : [...current, name];
      form.setValue("activeAoiNames", next);
    },
    [form],
  );

  const updateChar = useCallback(
    (id: string, patch: Partial<EvaluadorConfigForm["chars"][number]>) => {
      const next = form.getValues("chars").map((c) => (c.id === id ? { ...c, ...patch } : c));
      form.setValue("chars", next, { shouldDirty: true });
    },
    [form],
  );

  const updateTrait = useCallback(
    (id: string, trait: keyof CharacterTraits, value: number) => {
      const next = form
        .getValues("chars")
        .map((c) => (c.id === id ? { ...c, traits: { ...c.traits, [trait]: value } } : c));
      form.setValue("chars", next, { shouldDirty: true });
    },
    [form],
  );

  const removeChar = useCallback(
    (id: string) => {
      if (form.getValues("chars").length <= 1) return;
      const idx = form.getValues("chars").findIndex((c) => c.id === id);
      if (idx >= 0) charsField.remove(idx);
    },
    [form, charsField],
  );

  const addChar = useCallback(() => {
    charsField.append({
      id:
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `c-${Date.now()}`,
      name: "",
      role: "",
      isProtagonist: false,
      traits: { ...DEFAULT_TRAITS },
    });
  }, [charsField]);

  const toggleProtagonist = useCallback(
    (id: string) => {
      const next = form
        .getValues("chars")
        .map((c) =>
          c.id === id ? { ...c, isProtagonist: !c.isProtagonist } : { ...c, isProtagonist: false },
        );
      form.setValue("chars", next, { shouldDirty: true });
    },
    [form],
  );

  const formProgress = useMemo(
    () =>
      computeFormProgress({
        mode,
        plotText,
        chars,
        genre,
        activeAoiNames,
      }),
    [mode, plotText, chars, genre, activeAoiNames],
  );

  const charactersSectionHint = useMemo(
    () =>
      mode === "4"
        ? t("req.sections.characters.hintMode4")
        : t("req.sections.characters.hintOptional"),
    [mode, t],
  );

  const modeToggleOptions = useMemo(
    () =>
      [
        { value: "3", label: t("req.modeNames.3") },
        { value: "4", label: t("req.modeNames.4") },
      ] as [{ value: EvMode; label: string }, { value: EvMode; label: string }],
    [t],
  );

  // ── Derivados de presentacion ──────────────────────────────────────────────
  const modeLabel = useMemo(() => t(`req.modeNames.${mode}`), [t, mode]);
  const arcLabel = useMemo(
    () => arcOptions.find((o) => o.value === arc)?.label ?? arc,
    [arcOptions, arc],
  );
  const activeAoisArr = useMemo(
    () => aoiList.filter((a) => activeAoiNames.includes(a.name)),
    [aoiList, activeAoiNames],
  );

  // Validación condicional por mode (chars con name en mode 4, etc.). Vive en el
  // page porque depende del mode runtime, no del schema puro.
  const validateBeforeGenerate = useCallback((): string | null => {
    if (!plotText.trim() || plotText.trim().length < 5) return t("ev.validation.plotMin");
    if (!genre.trim()) return t("ev.validation.genre");
    if (activeAoiNames.length === 0) return t("req.validation.aois34");
    if (mode === "4" && !chars.some((c) => c.name.trim())) {
      return t("req.validation.mode4Chars");
    }
    return null;
  }, [plotText, genre, activeAoiNames, mode, chars, t]);

  const canGenerate = useMemo(() => validateBeforeGenerate() === null, [validateBeforeGenerate]);

  // ── UI-only state + flujo recibo/drawer ────────────────────────────────────
  const [previewVisible, setPreviewVisible] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);

  /** Primer paso: valida y abre el drawer de revisión; no llama al backend. */
  function handleReviewClick() {
    setGenerateError(null);
    const err = validateBeforeGenerate();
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

  /** Segundo paso: envía POST /api/story después de revisar en el drawer. */
  async function handleConfirmGenerate() {
    setGenerateError(null);
    const err = validateBeforeGenerate();
    if (err) {
      setGenerateError(err);
      return;
    }

    const values = form.getValues();
    const payload = buildEvaluatorPayload({
      plot: values.plotText,
      genre: values.genre,
      arc: values.arc,
      chars: values.chars,
      model: values.model,
      strategy: values.strategy,
      mode: values.mode,
      activeAoiNames: values.activeAoiNames,
    });

    saveLastStoryRequest(payload, "evaluadores");
    beginGenerateRequest();
    try {
      const response = await createStory.mutateAsync(payload);
      const evalState: EvaluacionLocationState = {
        story: typeof response.story === "string" ? response.story : String(response.story ?? ""),
        plot_schema: response.plot_schema,
        mode: response.mode,
        model: response.model,
        evaluatorFlow: true,
        requestSummary: {
          plot: values.plotText,
          genre: values.genre,
          interleaving_aois: values.activeAoiNames,
          interleaving_strategy: undefined,
        },
        fullResponse: response,
      };
      queueEvalNavigationAfterProgress(evalState);
      void countersQ.refetch();
    } catch (e) {
      failGenerateRequest();
      if (e instanceof ApiError && e.status === 401) {
        navigate("/login", { state: { from: "/evaluadores" } });
        return;
      }
      const msg =
        e instanceof ApiError ? e.detail : e instanceof Error ? e.message : t("ev.generateError");
      setGenerateError(msg);
    }
  }

  if (configLoading) {
    return (
      <div className="py-8" aria-busy="true" aria-label={t("ev.loading")}>
        <div className="mb-8 flex flex-col gap-3 border-b border-line pb-5">
          <Skeleton height={12} width="18%" />
          <Skeleton height={30} width="55%" />
          <Skeleton height={14} width="40%" />
        </div>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
          <div className="flex flex-col gap-5">
            <Skeleton height={44} />
            <SkeletonText lines={2} lineHeight={12} />
            <Skeleton height={44} />
            <Skeleton height={44} />
            <Skeleton height={90} />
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
        <p className="mb-2 font-serif text-lg text-ink">{t("ev.configErrorTitle")}</p>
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
        eyebrow={t("ev.sessionEyebrow")}
        title={<Trans i18nKey="ev.headTitle" components={{ 1: <em /> }} />}
        sub={t("ev.headSub")}
        stamp={{
          label: t("ev.orderStamp"),
          orderNum: `EV-${pad(counters?.user.evaluadores ?? 0, 3)}`,
          totalNum: `EVTOT-${pad(counters?.total.evaluadores ?? 0, 4)}`,
          date: new Date().toLocaleDateString(i18n.language === "en" ? "en-US" : "es-AR", {
            day: "numeric",
            month: "short",
            year: "numeric",
          }),
        }}
      />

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
            orderNum={`EV-${pad(counters?.user.evaluadores ?? 0, 3)}`}
            completionPct={formProgress.completionPct}
            allSectionsComplete={formProgress.allSectionsComplete}
          />
        }
      >
        <ModoStep form={form} modeToggleOptions={modeToggleOptions} mode={mode} />

        <PlotStep
          form={form}
          presets={presets}
          selectedPresetId={selectedPresetId}
          applyPreset={applyPreset}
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

        <GeneroStep form={form} arcOptions={arcOptions} />

        <AoisStep form={form} aoiList={aoiList} toggleAoiName={toggleAoiName} />
      </FormShell>

      {/* RECIBO compacto: trigger del drawer. Click valida y abre el review. */}
      <FormReceipt
        orderNum={`EV-${pad(counters?.user.evaluadores ?? 0, 3)}`}
        summaryLabel={t("ev.receipt.summary", { pct: formProgress.completionPct })}
        viewLabel={t("ev.receipt.view")}
        expanded={previewVisible}
        onClick={handleReviewClick}
      />

      {/* DRAWER lateral con el resumen del pedido. Cierre bloqueado mientras genera. */}
      <FormDrawer
        open={previewVisible}
        onOpenChange={(open) => {
          if (!open && !generateUiLocked) handleCloseReview();
        }}
        title={t("ev.drawer.title")}
        liveLabel={t("ev.drawer.live")}
        descLabel={t("ev.drawer.desc")}
        locked={generateUiLocked}
        footer={
          generateUiLocked ? (
            <GenerationProgress
              active={generateProgressActive}
              message={t("ev.footer.generating")}
              hint={t("common.generationProgressLead")}
              tone="footer"
              className="min-w-0"
            />
          ) : (
            <div className="flex justify-end gap-2">
              <Button variant="ghost" type="button" onClick={handleCloseReview}>
                {t("ev.footer.backEdit")}
              </Button>
              <Button
                variant="default"
                type="button"
                disabled={!canGenerate}
                onClick={() => void handleConfirmGenerate()}
              >
                {t("ev.footer.generate")} <span aria-hidden>⟶</span>
              </Button>
            </div>
          )
        }
      >
        <OrderDrawerBody
          form={form}
          modeLabel={modeLabel}
          arcLabel={arcLabel}
          activeAoisArr={activeAoisArr}
        />
      </FormDrawer>
    </>
  );
}

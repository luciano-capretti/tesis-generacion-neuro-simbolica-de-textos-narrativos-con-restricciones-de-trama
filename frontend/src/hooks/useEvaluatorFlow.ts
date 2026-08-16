import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ApiError } from "@/api/client";
import { qk } from "@/api/keys";
import type { EvaluatorTimingIn } from "@/types/api";
import {
  useCreatePublicPair,
  useSubmitPublicPairEvaluation,
  useSubmitPublicPairSurvey,
} from "@/api/mutations/evaluator";
import { useNextPresetId, usePublicPresets } from "@/api/queries/evaluator";
import {
  EVAL_COUNT_STORAGE_KEY,
  SESSION_GOAL,
  emptyScores,
  presetToOverrides,
  readStoredCount,
  writeStoredCount,
} from "@/components/evaluator";
import { SURVEY_KEYS } from "@/types/evaluator";
import type {
  PairTypeChoice,
  Phase,
  PublicCharacterIn,
  PublicPairOut,
  PublicPresetOut,
  RubricKey,
  ScoreState,
  SurveyAnswers,
  SurveyKey,
} from "@/types/evaluator";

// ─────────────────────────────────────────────────────────────────────────────
// HOOK · useEvaluatorFlow
// ─────────────────────────────────────────────────────────────────────────────

// Re-exports para tests que importaban estas constantes desde el hook antes del dedupe.
export { EVAL_COUNT_STORAGE_KEY, SESSION_GOAL };

function emptySurveyAnswers(): SurveyAnswers {
  return Object.fromEntries(SURVEY_KEYS.map((k) => [k, ""])) as SurveyAnswers;
}

const nowIso = () => new Date().toISOString();

// Snapshot del preset efectivo (con overrides aplicados) para mostrar
// contexto en la pantalla de eval.
function snapshotPreset(
  preset: PublicPresetOut,
  plotOverride: string,
  charactersOverride: PublicCharacterIn[],
): PublicPresetOut {
  return {
    ...preset,
    plot: plotOverride.trim() || preset.plot,
    characters: charactersOverride.map((c) =>
      c.attrs
        ? { name: c.name, description: c.description ?? "", attrs: c.attrs }
        : { name: c.name, description: c.description ?? "" },
    ) as PublicPresetOut["characters"],
  };
}

// ── Form state (preset/plot/characters) en useReducer ────────────────────────
interface FormState {
  selectedPresetId: string | null;
  plotOverride: string;
  charactersOverride: PublicCharacterIn[];
}

type FormAction =
  | { type: "selectPreset"; preset: PublicPresetOut }
  | { type: "setPlot"; plot: string }
  | { type: "setCharacters"; chars: PublicCharacterIn[] }
  | { type: "reset" };

const emptyForm: FormState = {
  selectedPresetId: null,
  plotOverride: "",
  charactersOverride: [],
};

function formReducer(state: FormState, action: FormAction): FormState {
  switch (action.type) {
    case "selectPreset":
      return {
        selectedPresetId: action.preset.id,
        plotOverride: action.preset.plot,
        charactersOverride: presetToOverrides(action.preset),
      };
    case "setPlot":
      return { ...state, plotOverride: action.plot };
    case "setCharacters":
      return { ...state, charactersOverride: action.chars };
    case "reset":
      // Vuelve al estado sin preset para que el bootstrap effect re-balancee.
      return emptyForm;
  }
}

// ── Hook principal ───────────────────────────────────────────────────────────
export interface UseEvaluatorFlowOpts {
  isDev?: boolean;
}

export function useEvaluatorFlow({ isDev = false }: UseEvaluatorFlowOpts = {}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  // Fase del state machine.
  const [phase, setPhase] = useState<Phase>("idle");

  // Datos del pair en curso.
  const [pair, setPair] = useState<PublicPairOut | null>(null);
  const [evalPresetSnapshot, setEvalPresetSnapshot] = useState<PublicPresetOut | null>(null);

  // Scoring.
  const [scoresA, setScoresA] = useState<ScoreState>(emptyScores);
  const [scoresB, setScoresB] = useState<ScoreState>(emptyScores);

  // Encuesta post-evaluación (3 cajas de texto libre, opcionales).
  const [surveyAnswers, setSurveyAnswers] = useState<SurveyAnswers>(emptySurveyAnswers);

  const [reservationId, setReservationId] = useState<string | null>(null);

  // Telemetría client-reported: 4 timestamps de las 2 pantallas del flujo. En ref
  // (no state) para no re-renderizar; se resetean por ciclo de evaluación.
  const timingRef = useRef<EvaluatorTimingIn>({});

  // markConfigShown: lo llama el shell cuando la pantalla de config es realmente
  // visible (idle + onboarding cerrado). Idempotente por ciclo.
  const markConfigShown = useCallback(() => {
    if (!timingRef.current.time_init_config) {
      timingRef.current.time_init_config = nowIso();
    }
  }, []);

  // Counter persistido.
  const [evaluatedCount, setEvaluatedCount] = useState<number>(readStoredCount);

  // Form (preset + overrides).
  const [form, dispatchForm] = useReducer(formReducer, {
    selectedPresetId: null,
    plotOverride: "",
    charactersOverride: [],
  });

  // Dev override del pair_type.
  const [pairTypeChoice, setPairTypeChoice] = useState<PairTypeChoice>("auto");

  // Queries y mutations.
  const presetsQuery = usePublicPresets();
  // `enabled: !isDev` — el panel dev preselecciona el primero, no necesita
  // pegarle al endpoint balanceado (que es DB work para usuarios anonimos).
  const nextPresetQuery = useNextPresetId({ enabled: !isDev });
  const createPair = useCreatePublicPair();
  const submitEval = useSubmitPublicPairEvaluation();
  const submitSurveyMut = useSubmitPublicPairSurvey();

  // Bootstrap: cuando llegan los presets, seleccionar uno inicial.
  // En dev arrancamos por el primero (predecible para debug). En prod usamos
  // `next_preset_id` que el BE balancea server-side por uso historico (vive
  // en su query propio, sin cache); si por algun motivo no viene, caemos a
  // random uniform local como fallback.
  const presets = useMemo(() => presetsQuery.data?.presets ?? [], [presetsQuery.data]);
  const nextPresetId = nextPresetQuery.data?.next_preset_id ?? null;
  const nextReservationId = nextPresetQuery.data?.reservation_id ?? null;
  // Esperar a que `nextPresetQuery` termine (success o error) antes de
  // preseleccionar: si todavia esta loading, no queremos mostrar un preset
  // random que despues se va a "switchear" cuando llegue el balanceado.
  const nextPresetReady = isDev || !nextPresetQuery.isPending;
  useEffect(() => {
    if (presets.length === 0 || form.selectedPresetId || !nextPresetReady) return;
    let initial = presets[0];
    if (!isDev) {
      const balanced = nextPresetId ? presets.find((p) => p.id === nextPresetId) : null;
      if (balanced) {
        initial = balanced;
        setReservationId(nextReservationId);
      } else {
        // Sin preset balanceado válido caemos a random local, sin reserva.
        initial = presets[Math.floor(Math.random() * presets.length)];
        setReservationId(null);
      }
    }
    dispatchForm({ type: "selectPreset", preset: initial });
  }, [presets, nextPresetId, nextReservationId, nextPresetReady, form.selectedPresetId, isDev]);

  // Muestra los errores de presets vía toast (mismo comportamiento que la página actual).
  useEffect(() => {
    if (!presetsQuery.error) return;
    const err = presetsQuery.error;
    toast.error(err instanceof ApiError ? err.detail : t("evaluator.toast.errPresets"));
  }, [presetsQuery.error, t]);

  const currentPreset = useMemo(
    () => presets.find((p) => p.id === form.selectedPresetId) ?? null,
    [presets, form.selectedPresetId],
  );

  const setScoreA = useCallback((key: RubricKey, v: number) => {
    setScoresA((s) => ({ ...s, [key]: v }));
  }, []);
  const setScoreB = useCallback((key: RubricKey, v: number) => {
    setScoresB((s) => ({ ...s, [key]: v }));
  }, []);

  const setSurveyAnswer = useCallback((key: SurveyKey, v: string) => {
    setSurveyAnswers((s) => ({ ...s, [key]: v }));
  }, []);

  // Cierre del flujo: contar la evaluación + toast de gracias + pantalla final.
  // Se dispara recién al terminar la encuesta (enviar o saltar), no al enviar
  // los scores, para que ocurra una sola vez en el final real del flujo.
  const finishToThanks = useCallback(() => {
    setPhase("submitted");
    setEvaluatedCount((c) => {
      const next = c + 1;
      writeStoredCount(next);
      return next;
    });
    toast.success(t("evaluator.toast.thanks"));
  }, [t]);

  const selectPreset = useCallback(
    (id: string) => {
      const preset = presets.find((p) => p.id === id);
      if (preset) {
        dispatchForm({ type: "selectPreset", preset });
        // Elección manual: la reserva (atada al preset balanceado) ya no aplica.
        setReservationId(null);
      }
    },
    [presets],
  );

  const setPlot = useCallback((plot: string) => dispatchForm({ type: "setPlot", plot }), []);
  const setCharacters = useCallback(
    (chars: PublicCharacterIn[]) => dispatchForm({ type: "setCharacters", chars }),
    [],
  );

  // requestPair: dispara mutation + actualiza estado interno con el snapshot.
  const requestPair = useCallback(async () => {
    if (!form.selectedPresetId || !currentPreset) return;
    timingRef.current.time_finish_config = nowIso(); // click en Generar
    setPhase("generating");
    const snapshot = snapshotPreset(currentPreset, form.plotOverride, form.charactersOverride);
    const basePlot = form.plotOverride.trim() || currentPreset.plot;
    try {
      const res = await createPair.mutateAsync({
        preset_id: form.selectedPresetId,
        reservation_id: reservationId ?? undefined,
        plot_override: basePlot && basePlot !== currentPreset.plot ? basePlot : undefined,
        characters_override: form.charactersOverride,
        pair_type: isDev && pairTypeChoice !== "auto" ? pairTypeChoice : undefined,
      });
      setPair(res);
      setReservationId(null); // ya consumida; no reusar en un próximo "again"
      setScoresA(emptyScores());
      setScoresB(emptyScores());
      setEvalPresetSnapshot(snapshot);
      timingRef.current.time_init_readevaluate = nowIso(); // aparecen los 2 cuentos
      setPhase("evaluating");
    } catch (err) {
      setPhase("idle");
      toast.error(err instanceof ApiError ? err.detail : t("evaluator.toast.errGen"));
    }
  }, [
    form.selectedPresetId,
    form.plotOverride,
    form.charactersOverride,
    reservationId,
    currentPreset,
    pairTypeChoice,
    isDev,
    createPair,
    t,
  ]);

  // Errores se manejan internamente (toast + transicion de fase). El consumer
  // recibe void: lee `state.phase` post-await si necesita reaccionar al outcome.
  const submit = useCallback(async () => {
    if (!pair) return;
    timingRef.current.time_finish_readevaluate = nowIso(); // click en Enviar
    setPhase("submitting");
    try {
      await submitEval.mutateAsync({
        pairId: pair.pair_id,
        body: {
          scores_a: scoresA as Record<RubricKey, number>,
          scores_b: scoresB as Record<RubricKey, number>,
          timing: { ...timingRef.current },
        },
      });
      // Scores guardados: el par ya quedó evaluado. Pasamos a la encuesta
      // (opcional) antes del agradecimiento; el contador/toast se mueven al
      // cierre real (finishToThanks) en submitSurvey/skipSurvey.
      setSurveyAnswers(emptySurveyAnswers());
      setPhase("survey");
    } catch (err) {
      // 409 = ya evaluado: reseteamos y volvemos a idle (no es error del user).
      if (err instanceof ApiError && err.status === 409) {
        toast.message(t("evaluator.toast.alreadyEvaluated"));
        setPair(null);
        setEvalPresetSnapshot(null);
        timingRef.current = {}; // nuevo ciclo desde config
        setPhase("idle");
      } else {
        toast.error(err instanceof ApiError ? err.detail : t("evaluator.toast.errSubmit"));
        setPhase("evaluating");
      }
    }
  }, [pair, scoresA, scoresB, submitEval, t]);

  // submitSurvey: guarda las respuestas no vacías (best-effort) y cierra. Si el
  // POST falla, igual avanzamos al agradecimiento — la encuesta es opcional y no
  // debe bloquear el final del flujo.
  const submitSurvey = useCallback(async () => {
    if (pair) {
      const body: Partial<Record<SurveyKey, string>> = {};
      for (const k of SURVEY_KEYS) {
        const v = surveyAnswers[k].trim();
        if (v) body[k] = v;
      }
      if (Object.keys(body).length > 0) {
        try {
          await submitSurveyMut.mutateAsync({ pairId: pair.pair_id, body });
        } catch {
          toast.message(t("evaluator.toast.surveyError"));
        }
      }
    }
    finishToThanks();
  }, [pair, surveyAnswers, submitSurveyMut, finishToThanks, t]);

  // skipSurvey: el usuario opta por no responder. Sin POST, directo al cierre.
  const skipSurvey = useCallback(() => {
    finishToThanks();
  }, [finishToThanks]);

  // again: tras un submitted, arrancar otra evaluacion. Re-balancea: resetea el
  // form (sin preset) y descarta la reserva ya consumida para que el bootstrap
  // effect pida una terna balanceada fresca, igual que en el landing inicial. En
  // dev no aplica (la query de balanceo está disabled; arranca por el primero).
  const again = useCallback(() => {
    setPair(null);
    setScoresA(emptyScores());
    setScoresB(emptyScores());
    setSurveyAnswers(emptySurveyAnswers());
    setEvalPresetSnapshot(null);
    setReservationId(null);
    timingRef.current = {}; // nuevo ciclo: timestamps frescos
    dispatchForm({ type: "reset" });
    // resetQueries (no invalidate): descarta la data vieja → la query vuelve a
    // `pending`, así el effect espera el preset nuevo en vez de reusar el stale.
    void queryClient.resetQueries({ queryKey: qk.evaluator.nextPreset() });
    setPhase("idle");
  }, [queryClient]);

  return {
    state: {
      phase,
      pair,
      scoresA,
      scoresB,
      surveyAnswers,
      evaluatedCount,
      evalPresetSnapshot,
      pairTypeChoice,
      selectedPresetId: form.selectedPresetId,
      plotOverride: form.plotOverride,
      charactersOverride: form.charactersOverride,
      currentPreset,
    },
    actions: {
      selectPreset,
      setPlot,
      setCharacters,
      setPairTypeChoice,
      setScoreA,
      setScoreB,
      setSurveyAnswer,
      markConfigShown,
      requestPair,
      submit,
      submitSurvey,
      skipSurvey,
      again,
    },
    presetsQuery,
  };
}

export type UseEvaluatorFlowReturn = ReturnType<typeof useEvaluatorFlow>;

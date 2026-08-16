import { useCallback, useEffect, useRef, useState } from "react";
import type { NavigateFunction } from "react-router-dom";
import type { StoryGenerationResponse } from "@/types/api";
import { GENERATION_UI_POST_SUCCESS_HOLD_MS } from "@/lib/generationUiTiming";

// ─────────────────────────────────────────────────────────────────────────────
// HOOK · useDelayedEvalNavigation
// ─────────────────────────────────────────────────────────────────────────────

/** Estado pasado a `/evaluacion` vía React Router (location.state). */
export interface EvaluacionLocationState {
  story: string;
  plot_schema?: unknown;
  mode?: string | null;
  model?: string | null;
  /** Si true, la pantalla de evaluación oculta metadatos técnicos (flujo evaluadores). */
  evaluatorFlow?: boolean;
  requestSummary?: {
    plot: string;
    genre?: string;
    arc?: string;
    interleaving_aois?: string[];
    interleaving_strategy?: string;
  };
  fullResponse?: StoryGenerationResponse;
}

/**
 * POST /story OK → barra al 100% → navegación a `/evaluacion` tras un breve hold.
 * Encapsula timer + refs + cleanup para no duplicar lógica entre Requerimiento y Evaluadores.
 */
export function useDelayedEvalNavigation(navigate: NavigateFunction) {
  const timerRef = useRef<number | null>(null);
  const pendingRef = useRef<EvaluacionLocationState | null>(null);

  const [loading, setLoading] = useState(false);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    return () => {
      if (timerRef.current != null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const cancelPendingNavigation = useCallback(() => {
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    pendingRef.current = null;
    setClosing(false);
  }, []);

  const failRequest = useCallback(() => {
    cancelPendingNavigation();
    setLoading(false);
  }, [cancelPendingNavigation]);

  const beginRequest = useCallback(() => {
    setLoading(true);
  }, []);

  const completeRequestAndNavigate = useCallback(
    (evalState: EvaluacionLocationState) => {
      pendingRef.current = evalState;
      setLoading(false);
      setClosing(true);
      if (timerRef.current != null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        const pending = pendingRef.current;
        pendingRef.current = null;
        setClosing(false);
        if (pending) navigate("/evaluacion", { state: pending });
      }, GENERATION_UI_POST_SUCCESS_HOLD_MS);
    },
    [navigate],
  );

  const uiLocked = loading || closing;

  return {
    loading,
    closing,
    uiLocked,
    /** Solo durante fetch: alimenta `useSimulatedProgress(active, …)`. */
    progressActive: loading,
    beginRequest,
    completeRequestAndNavigate,
    failRequest,
    cancelPendingNavigation,
  };
}

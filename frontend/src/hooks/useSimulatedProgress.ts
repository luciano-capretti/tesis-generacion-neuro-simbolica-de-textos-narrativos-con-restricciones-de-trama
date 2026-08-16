import { useEffect, useState } from "react";
import { GENERATION_PROGRESS_BAR_RESET_MS } from "@/lib/generationUiTiming";
import { useReducedMotion } from "@/hooks/useReducedMotion";

// ─────────────────────────────────────────────────────────────────────────────
// HOOK · useSimulatedProgress
// ─────────────────────────────────────────────────────────────────────────────

/** `full`: generación de cuento entero (más lento, tope bajo para no “congelarse” en casi listo). `refine`: span corto (sube más rápido). */
export type SimulatedProgressPace = "full" | "refine";

const PRESETS: Record<
  SimulatedProgressPace,
  { cap: number; tauMs: number; tickMs: number; floor: number }
> = {
  /** Cuento completo: sube más rápido que antes para no quedar en ~¼ cuando ya respondió el modelo. */
  full: {
    cap: 86,
    tauMs: 10_500,
    tickMs: 72,
    floor: 2,
  },
  /** Refinamiento por span: llega rápido al tope simulado; el cierre de UI espera a ver el 100%. */
  refine: {
    cap: 90,
    tauMs: 3_200,
    tickMs: 64,
    floor: 3,
  },
};

/** Valor estable para mostrar en modo reduce-motion (sin animación). */
const REDUCED_MOTION_LOADING_VALUE = 50;

/**
 * Progreso simulado mientras `active` (sin dato real del backend).
 * - Modo normal: curva ~ `cap * (1 - exp(-elapsed/tau))` con tick cada ~70ms.
 * - Con `prefers-reduced-motion: reduce`: valor fijo mientras active, salto a 100
 *   al terminar. Sin setInterval → cero animación continua.
 */
export function useSimulatedProgress(
  active: boolean,
  pace: SimulatedProgressPace = "full",
): number {
  const [percent, setPercent] = useState(0);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (active) {
      if (reducedMotion) {
        setPercent(REDUCED_MOTION_LOADING_VALUE);
        return;
      }
      const { cap, tauMs, tickMs, floor } = PRESETS[pace];
      const start = performance.now();
      setPercent(floor);

      const id = window.setInterval(() => {
        const elapsed = performance.now() - start;
        const p = cap * (1 - Math.exp(-elapsed / tauMs));
        setPercent(Math.min(Math.max(p, floor), cap));
      }, tickMs);

      return () => window.clearInterval(id);
    }

    setPercent((p) => (p <= 0 ? 0 : 100));
    const resetId = window.setTimeout(() => {
      setPercent(0);
    }, GENERATION_PROGRESS_BAR_RESET_MS);

    return () => {
      window.clearTimeout(resetId);
    };
  }, [active, pace, reducedMotion]);

  return percent;
}

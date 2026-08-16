import { useEffect, useRef, useState } from "react";
import { useNavigation } from "react-router-dom";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · TopProgressBar
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Barra fina de progreso en el tope de la app.
 * Se activa durante navegaciones de React Router (`state === "loading" | "submitting"`).
 * Usa un delay corto para no parpadear en navegaciones instantáneas.
 *
 * Un único efecto keyed en `busy` maneja show/hide y el interval de progreso.
 * Los timers viven en refs para evitar re-runs por `visible` en deps.
 */
export function TopProgressBar() {
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);

  const showTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    const clearAll = () => {
      if (showTimerRef.current != null) {
        window.clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
      if (hideTimerRef.current != null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      if (intervalRef.current != null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };

    if (busy) {
      // Evita parpadeo en navegaciones instantáneas.
      showTimerRef.current = window.setTimeout(() => {
        setVisible(true);
        setProgress(15);
        intervalRef.current = window.setInterval(() => {
          setProgress((p) => (p < 85 ? p + Math.max(1, (90 - p) * 0.12) : p));
        }, 120);
      }, 80);
      return clearAll;
    }

    // busy pasó a false: si la barra era visible, completamos y fade-out.
    if (intervalRef.current != null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setProgress((p) => (p > 0 ? 100 : 0));
    hideTimerRef.current = window.setTimeout(() => {
      setVisible(false);
      setProgress(0);
    }, 200);
    return clearAll;
  }, [busy]);

  if (!visible) return null;

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-0 z-[9999] h-0.5 bg-transparent"
    >
      <div
        className="h-full bg-accent shadow-[0_0_8px_var(--accent)] transition-[width] duration-200 ease-out motion-reduce:transition-none"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}

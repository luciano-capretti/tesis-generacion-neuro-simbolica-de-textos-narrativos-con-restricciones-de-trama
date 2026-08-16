import { useCallback, useState } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// HOOK · useListDensity
// ─────────────────────────────────────────────────────────────────────────────

export type ListDensity = "comfy" | "compact";

const STORAGE_KEY = "taller:listDensity";
const SCHEMA_VERSION = 1;
const DEFAULT: ListDensity = "comfy";

type Stored = { v: number; value: ListDensity };

function readFromStorage(): ListDensity {
  if (typeof window === "undefined") return DEFAULT;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT;
    const parsed = JSON.parse(raw) as Stored | null;
    if (!parsed || parsed.v !== SCHEMA_VERSION) return DEFAULT;
    return parsed.value === "compact" ? "compact" : "comfy";
  } catch {
    return DEFAULT;
  }
}

function writeToStorage(value: ListDensity): void {
  if (typeof window === "undefined") return;
  try {
    const payload: Stored = { v: SCHEMA_VERSION, value };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* cuota llena / modo privado — ignorar */
  }
}

/**
 * Hook de densidad para listas (p.ej. MisGeneraciones). Persiste en localStorage
 * con `v` de schema para poder evolucionar el formato sin romper clientes viejos.
 *
 * La escritura va en los handlers (no en un efecto de montaje) para no escribir
 * la lectura inicial (`rerender-move-effect-to-event`).
 */
export function useListDensity(): [ListDensity, (next: ListDensity) => void, () => void] {
  const [density, setDensityState] = useState<ListDensity>(() => readFromStorage());

  const setDensity = useCallback((next: ListDensity) => {
    setDensityState((prev) => {
      if (prev === next) return prev;
      writeToStorage(next);
      return next;
    });
  }, []);

  const toggle = useCallback(() => {
    setDensityState((prev) => {
      const next = prev === "comfy" ? "compact" : "comfy";
      writeToStorage(next);
      return next;
    });
  }, []);

  return [density, setDensity, toggle];
}

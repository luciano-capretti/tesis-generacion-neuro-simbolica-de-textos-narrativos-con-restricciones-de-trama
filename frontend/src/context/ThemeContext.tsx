import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { request } from "@/api/client";

// ─────────────────────────────────────────────────────────────────────────────
// CONTEXT · theme
// ─────────────────────────────────────────────────────────────────────────────

export type Theme = "light" | "dark";
const STORAGE_KEY = "tesis:theme";

type ThemeState = {
  theme: Theme;
  setTheme: (t: Theme) => void;
  /** Variante sin transición — necesaria cuando un componente externo
   *  ya conduce su propia `startViewTransition` (p. ej. el toggler con
   *  clip-path) y no queremos anidar transiciones. */
  setThemeRaw: (t: Theme) => void;
  toggle: () => void;
  /** ¿La UI ofrece modo oscuro? En producción se deshabilita (solo light);
   *  los componentes que renderizan el toggle se ocultan según este flag. */
  darkModeEnabled: boolean;
};

const ThemeContext = createContext<ThemeState | null>(null);

function readStored(): Theme | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
}

function systemPref(): Theme {
  if (typeof window === "undefined" || !window.matchMedia) return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyRaw(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}

/**
 * Cambio de tema suave:
 *  · Prefiere View Transitions API (Chromium/Edge 111+, Safari 18+) para un
 *    cross-fade nativo sin coste en main thread.
 *  · Fallback: agrega una clase `theme-transitioning` al <html> durante 320ms
 *    que habilita transitions globales en `color` / `background-color` /
 *    `border-color` / `fill` / `stroke`.
 *  · Respeta `prefers-reduced-motion`: swap instantáneo.
 */
function apply(theme: Theme) {
  if (typeof document === "undefined") return;
  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  if (prefersReduced) {
    applyRaw(theme);
    return;
  }

  // Preferimos las view transitions nativas cuando están disponibles.
  const startVT = (
    document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> };
    }
  ).startViewTransition;
  if (typeof startVT === "function") {
    startVT.call(document, () => applyRaw(theme));
    return;
  }

  // Fallback: transición CSS vía una clase transitoria en <html>.
  const root = document.documentElement;
  root.classList.add("theme-transitioning");
  applyRaw(theme);
  window.setTimeout(() => {
    root.classList.remove("theme-transitioning");
  }, 320);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => {
    if (typeof document === "undefined") return "light";
    const stored = readStored();
    const initial = stored ?? systemPref();
    // Usamos applyRaw en el mount — el script inline de index.html ya seteó el
    // theme pre-hidratación; no hace falta animar en el primer paint.
    applyRaw(initial);
    return initial;
  });

  // Optimista en true para no esconder el toggle en dev mientras carga el flag;
  // el backend lo confirma al arrancar y, en prod, lo baja a false (ver effect).
  const [darkModeEnabled, setDarkModeEnabled] = useState(true);

  const setTheme = useCallback((t: Theme) => {
    apply(t);
    try {
      localStorage.setItem(STORAGE_KEY, t);
    } catch {
      /* ignore quota / private mode */
    }
    setThemeState(t);
  }, []);

  const setThemeRaw = useCallback((t: Theme) => {
    applyRaw(t);
    try {
      localStorage.setItem(STORAGE_KEY, t);
    } catch {
      /* ignore quota / private mode */
    }
    setThemeState(t);
  }, []);

  const toggle = useCallback(() => {
    if (!darkModeEnabled) return;
    setTheme(theme === "dark" ? "light" : "dark");
  }, [theme, setTheme, darkModeEnabled]);

  // Deja la UI solo en light: oculta el toggle y descarta cualquier dark previo.
  const disableDarkMode = useCallback(() => {
    setDarkModeEnabled(false);
    setTheme("light");
  }, [setTheme]);

  // Seguir el cambio de sistema *solo si* el usuario no fijó uno propio y el
  // modo oscuro está disponible (en prod no seguimos a dark).
  useEffect(() => {
    if (!darkModeEnabled || readStored()) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setTheme(mq.matches ? "dark" : "light");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [setTheme, darkModeEnabled]);

  // El backend decide si la UI ofrece modo oscuro (deshabilitado en prod). Si
  // no, forzamos light y lo persistimos: el script inline de index.html leerá
  // "light" en las próximas cargas, sin parpadeo. Conservador ante fallo: si el
  // flag no se puede leer, deshabilitamos (no filtrar dark en prod).
  useEffect(() => {
    let cancelled = false;
    request<{ dark_mode_enabled: boolean }>("/api/config")
      .then((data) => {
        if (!cancelled && data.dark_mode_enabled === false) disableDarkMode();
      })
      .catch(() => {
        if (!cancelled) disableDarkMode();
      });
    return () => {
      cancelled = true;
    };
  }, [disableDarkMode]);

  const value = useMemo(
    () => ({ theme, setTheme, setThemeRaw, toggle, darkModeEnabled }),
    [theme, setTheme, setThemeRaw, toggle, darkModeEnabled],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

// PR 2 cleanup: mover useTheme a hooks/useTheme.ts cuando se arme AppProviders.
// eslint-disable-next-line react-refresh/only-export-components
export function useTheme(): ThemeState {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme debe usarse dentro de ThemeProvider");
  }
  return ctx;
}

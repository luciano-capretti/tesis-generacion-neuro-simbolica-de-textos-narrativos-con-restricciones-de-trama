import { beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { render, waitFor } from "@testing-library/react";
import { ThemeProvider, useTheme } from "./ThemeContext";
import { server } from "@/test/server";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · ThemeContext
// ─────────────────────────────────────────────────────────────────────────────

function Probe() {
  const { theme, darkModeEnabled } = useTheme();
  return (
    <>
      <span data-testid="theme">{theme}</span>
      <span data-testid="dark-enabled">{String(darkModeEnabled)}</span>
    </>
  );
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
  // jsdom no implementa matchMedia; el ThemeProvider lo consulta al arrancar.
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
});

describe("ThemeProvider — gate de modo oscuro", () => {
  it("fuerza light y deshabilita el toggle cuando el backend lo cierra", async () => {
    localStorage.setItem("tesis:theme", "dark"); // el usuario tenía dark guardado
    server.use(http.get("/api/config", () => HttpResponse.json({ dark_mode_enabled: false })));

    const { getByTestId } = render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );

    await waitFor(() => expect(getByTestId("dark-enabled").textContent).toBe("false"));
    expect(getByTestId("theme").textContent).toBe("light");
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("no toca el theme cuando el backend lo deja habilitado", async () => {
    localStorage.setItem("tesis:theme", "dark");
    let called = false;
    server.use(
      http.get("/api/config", () => {
        called = true;
        return HttpResponse.json({ dark_mode_enabled: true });
      }),
    );

    const { getByTestId } = render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );

    await waitFor(() => expect(called).toBe(true));
    expect(getByTestId("theme").textContent).toBe("dark");
    expect(getByTestId("dark-enabled").textContent).toBe("true");
  });

  it("es conservador: ante fallo de /api/config deshabilita el modo oscuro", async () => {
    localStorage.setItem("tesis:theme", "dark");
    server.use(http.get("/api/config", () => new HttpResponse(null, { status: 500 })));

    const { getByTestId } = render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );

    await waitFor(() => expect(getByTestId("dark-enabled").textContent).toBe("false"));
    expect(getByTestId("theme").textContent).toBe("light");
  });
});

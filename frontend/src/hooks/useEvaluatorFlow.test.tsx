import { describe, expect, it, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { useEvaluatorFlow, EVAL_COUNT_STORAGE_KEY } from "./useEvaluatorFlow";
import { server } from "@/test/server";
import { RUBRIC_KEYS } from "@/types/evaluator";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · useEvaluatorFlow
// ─────────────────────────────────────────────────────────────────────────────

function wrapper() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  return function Wrap({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

const mockPreset = {
  id: "p1",
  label: "Preset 1",
  plot: "Trama inicial",
  characters: [],
};

beforeEach(() => {
  window.localStorage.clear();
});

describe("useEvaluatorFlow", () => {
  it("estado inicial: phase=idle, evaluatedCount=0", () => {
    server.use(http.get("*/api/public/presets", () => HttpResponse.json({ presets: [] })));
    const { result } = renderHook(() => useEvaluatorFlow(), { wrapper: wrapper() });
    expect(result.current.state.phase).toBe("idle");
    expect(result.current.state.evaluatedCount).toBe(0);
  });

  it("lee evaluatedCount desde localStorage", () => {
    window.localStorage.setItem(EVAL_COUNT_STORAGE_KEY, "2");
    server.use(http.get("*/api/public/presets", () => HttpResponse.json({ presets: [] })));
    const { result } = renderHook(() => useEvaluatorFlow(), { wrapper: wrapper() });
    expect(result.current.state.evaluatedCount).toBe(2);
  });

  it("al recibir presets, selecciona uno (con isDev=true arranca por el primero)", async () => {
    server.use(
      http.get("*/api/public/presets", () => HttpResponse.json({ presets: [mockPreset] })),
    );
    const { result } = renderHook(() => useEvaluatorFlow({ isDev: true }), { wrapper: wrapper() });
    await waitFor(() => {
      expect(result.current.state.selectedPresetId).toBe("p1");
    });
  });

  it("requestPair: phase pasa idle → generating → evaluating; pair queda con la respuesta", async () => {
    const mockPair = {
      pair_id: "pair-1",
      a: { generation_id: "g1", text: "Cuento A" },
      b: { generation_id: "g2", text: "Cuento B" },
    };
    server.use(
      http.get("*/api/public/presets", () => HttpResponse.json({ presets: [mockPreset] })),
      http.post("*/api/public/pairs", () => HttpResponse.json(mockPair)),
    );
    const { result } = renderHook(() => useEvaluatorFlow({ isDev: true }), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.state.selectedPresetId).toBe("p1"));

    await act(async () => {
      await result.current.actions.requestPair();
    });
    expect(result.current.state.phase).toBe("evaluating");
    expect(result.current.state.pair?.pair_id).toBe("pair-1");
  });

  it("requestPair reenvía el reservation_id de la reserva de la landing", async () => {
    // Holder por objeto: la propiedad conserva su tipo declarado (evita que el
    // narrowing de control de flujo lo reduzca a `null`/`never` tras el callback).
    const captured: { reservationId?: string } = {};
    server.use(
      http.get("*/api/public/presets", () => HttpResponse.json({ presets: [mockPreset] })),
      http.get("*/api/public/presets/next", () =>
        HttpResponse.json({ next_preset_id: "p1", reservation_id: "res-123" }),
      ),
      http.post("*/api/public/pairs", async ({ request }) => {
        const body = (await request.json()) as { reservation_id?: string };
        captured.reservationId = body.reservation_id;
        return HttpResponse.json({
          pair_id: "pair-1",
          story_a: { text: "A" },
          story_b: { text: "B" },
        });
      }),
    );
    // non-dev: usa el reservation_id balanceado de /presets/next.
    const { result } = renderHook(() => useEvaluatorFlow(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.state.selectedPresetId).toBe("p1"));

    await act(async () => {
      await result.current.actions.requestPair();
    });
    expect(captured.reservationId).toBe("res-123");
  });

  it("submit → survey → cierre: la encuesta media entre el envío y el agradecimiento (CO-31)", async () => {
    const mockPair = { pair_id: "pair-1", a: { generation_id: "g1" }, b: { generation_id: "g2" } };
    server.use(
      http.get("*/api/public/presets", () => HttpResponse.json({ presets: [mockPreset] })),
      http.post("*/api/public/pairs", () => HttpResponse.json(mockPair)),
      http.post("*/api/public/pairs/:pairId/evaluation", () => HttpResponse.json({ ok: true })),
    );
    const { result } = renderHook(() => useEvaluatorFlow({ isDev: true }), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.state.selectedPresetId).toBe("p1"));

    await act(async () => {
      await result.current.actions.requestPair();
    });
    // Cargamos scores completos.
    act(() => {
      for (const k of RUBRIC_KEYS) {
        result.current.actions.setScoreA(k, 8);
        result.current.actions.setScoreB(k, 7);
      }
    });
    await act(async () => {
      await result.current.actions.submit();
    });
    // Tras enviar los scores el par ya quedó evaluado, pero el flujo pasa a la
    // encuesta opcional: el contador/agradecimiento se difieren al cierre real.
    expect(result.current.state.phase).toBe("survey");
    expect(result.current.state.evaluatedCount).toBe(0);

    // Saltar la encuesta cierra el flujo: recién acá cuenta la evaluación.
    act(() => {
      result.current.actions.skipSurvey();
    });
    expect(result.current.state.phase).toBe("submitted");
    expect(result.current.state.evaluatedCount).toBe(1);
    expect(window.localStorage.getItem(EVAL_COUNT_STORAGE_KEY)).toBe("1");
  });

  it("submit con 409: trata como reset (idle + pair=null), no como error", async () => {
    const mockPair = { pair_id: "pair-1", a: { generation_id: "g1" }, b: { generation_id: "g2" } };
    server.use(
      http.get("*/api/public/presets", () => HttpResponse.json({ presets: [mockPreset] })),
      http.post("*/api/public/pairs", () => HttpResponse.json(mockPair)),
      http.post("*/api/public/pairs/:pairId/evaluation", () =>
        HttpResponse.json({ detail: "already evaluated" }, { status: 409 }),
      ),
    );
    const { result } = renderHook(() => useEvaluatorFlow({ isDev: true }), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.state.selectedPresetId).toBe("p1"));

    await act(async () => {
      await result.current.actions.requestPair();
    });
    act(() => {
      for (const k of RUBRIC_KEYS) {
        result.current.actions.setScoreA(k, 8);
        result.current.actions.setScoreB(k, 7);
      }
    });
    await act(async () => {
      await result.current.actions.submit();
    });
    expect(result.current.state.phase).toBe("idle");
    expect(result.current.state.pair).toBeNull();
    expect(result.current.state.evaluatedCount).toBe(0);
  });

  it("again: limpia pair + scores + vuelve a idle", async () => {
    server.use(http.get("*/api/public/presets", () => HttpResponse.json({ presets: [] })));
    const { result } = renderHook(() => useEvaluatorFlow(), { wrapper: wrapper() });
    act(() => {
      result.current.actions.again();
    });
    expect(result.current.state.phase).toBe("idle");
    expect(result.current.state.pair).toBeNull();
  });

  it("again: re-pide /presets/next para re-balancear el próximo ciclo (CO-30)", async () => {
    let nextCalls = 0;
    server.use(
      http.get("*/api/public/presets", () => HttpResponse.json({ presets: [mockPreset] })),
      http.get("*/api/public/presets/next", () => {
        nextCalls += 1;
        return HttpResponse.json({ next_preset_id: "p1", reservation_id: `res-${nextCalls}` });
      }),
    );
    // non-dev: el bootstrap usa la reserva balanceada de /presets/next.
    const { result } = renderHook(() => useEvaluatorFlow(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.state.selectedPresetId).toBe("p1"));
    expect(nextCalls).toBe(1);

    act(() => {
      result.current.actions.again();
    });
    // resetQueries descarta la data vieja → vuelve a pegarle al endpoint.
    await waitFor(() => expect(nextCalls).toBe(2));
    await waitFor(() => expect(result.current.state.selectedPresetId).toBe("p1"));
  });
});

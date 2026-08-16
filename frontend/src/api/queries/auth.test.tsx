import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { waitFor } from "@testing-library/react";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode } from "react";
import { useMe, useRegistrationStatus } from "./auth";
import { server } from "@/test/server";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · queries auth
// ─────────────────────────────────────────────────────────────────────────────

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe("useMe", () => {
  it("retorna data del usuario con MSW 200", async () => {
    const { result } = renderHook(() => useMe(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.email).toBe("test@example.com");
  });

  it("retorna error con MSW 401", async () => {
    server.use(http.get("/api/me", () => new HttpResponse(null, { status: 401 })));
    const { result } = renderHook(() => useMe(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.status).toBe(401);
  });
});

describe("useRegistrationStatus", () => {
  it("retorna el flag con MSW 200", async () => {
    server.use(http.get("/api/auth/registration", () => HttpResponse.json({ open: true })));
    const { result } = renderHook(() => useRegistrationStatus(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.open).toBe(true);
  });

  it("propaga error con MSW 500", async () => {
    server.use(
      http.get("/api/auth/registration", () => new HttpResponse(null, { status: 500 })),
    );
    const { result } = renderHook(() => useRegistrationStatus(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

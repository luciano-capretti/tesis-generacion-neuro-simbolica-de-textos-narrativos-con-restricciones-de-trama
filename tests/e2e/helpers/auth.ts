import type { APIRequestContext } from "@playwright/test";
import { randomBytes } from "node:crypto";

/** Email único por test para aislar data. */
export function uniqueEmail(prefix = "e2e"): string {
  const ts = Date.now();
  const suffix = randomBytes(4).toString("hex");
  // @example.com es el TLD recomendado para tests (RFC 2606) — Pydantic EmailStr lo acepta.
  return `${prefix}-${ts}-${suffix}@example.com`;
}

export interface RegisteredUser {
  email: string;
  password: string;
  displayName: string;
}

export async function registerUser(
  api: APIRequestContext,
  { email, password, displayName }: RegisteredUser,
): Promise<void> {
  const res = await api.post("/api/auth/register", {
    data: { email, password, display_name: displayName },
  });
  if (!res.ok()) {
    throw new Error(
      `register falló (${res.status()}): ${await res.text()}`,
    );
  }
}

export async function loginUser(
  api: APIRequestContext,
  email: string,
  password: string,
): Promise<void> {
  const res = await api.post("/api/auth/login", {
    data: { email, password },
  });
  if (!res.ok()) {
    throw new Error(`login falló (${res.status()}): ${await res.text()}`);
  }
}

export async function createAndLogin(
  api: APIRequestContext,
  prefix = "e2e",
): Promise<RegisteredUser> {
  const user: RegisteredUser = {
    email: uniqueEmail(prefix),
    password: "e2ePass123!" + randomBytes(4).toString("hex"),
    displayName: "E2E User",
  };
  await registerUser(api, user);
  await loginUser(api, user.email, user.password);
  return user;
}

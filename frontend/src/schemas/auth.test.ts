import { describe, expect, it } from "vitest";
import { loginSchema, registerSchema } from "./auth";

// ─────────────────────────────────────────────────────────────────────────────
// TEST · schema auth
// ─────────────────────────────────────────────────────────────────────────────

describe("loginSchema", () => {
  it("acepta email valido y password >= 8", () => {
    const result = loginSchema.safeParse({ email: "foo@bar.com", password: "12345678" });
    expect(result.success).toBe(true);
  });

  it("rechaza email vacio con key auth.errors.emailRequired", () => {
    const result = loginSchema.safeParse({ email: "", password: "12345678" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.path[0] === "email");
      expect(issue?.message).toBe("auth.errors.emailRequired");
    }
  });

  it("rechaza email mal formado con key auth.errors.emailInvalid", () => {
    const result = loginSchema.safeParse({ email: "no-es-email", password: "12345678" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.path[0] === "email");
      expect(issue?.message).toBe("auth.errors.emailInvalid");
    }
  });

  it("rechaza password corta con key auth.errors.passwordTooShort", () => {
    const result = loginSchema.safeParse({ email: "foo@bar.com", password: "1234" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.path[0] === "password");
      expect(issue?.message).toBe("auth.errors.passwordTooShort");
    }
  });
});

describe("registerSchema", () => {
  it("acepta input completo con passwords matching", () => {
    const result = registerSchema.safeParse({
      displayName: "Luciano",
      email: "lucho@example.com",
      password: "secret123",
      passwordConfirm: "secret123",
    });
    expect(result.success).toBe(true);
  });

  it("displayName es opcional", () => {
    const result = registerSchema.safeParse({
      email: "lucho@example.com",
      password: "secret123",
      passwordConfirm: "secret123",
    });
    expect(result.success).toBe(true);
  });

  it("displayName empty string se normaliza a undefined", () => {
    const result = registerSchema.safeParse({
      displayName: "   ",
      email: "lucho@example.com",
      password: "secret123",
      passwordConfirm: "secret123",
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.displayName).toBeUndefined();
  });

  it("displayName se trimea", () => {
    const result = registerSchema.safeParse({
      displayName: "  Luciano  ",
      email: "lucho@example.com",
      password: "secret123",
      passwordConfirm: "secret123",
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.displayName).toBe("Luciano");
  });

  it("rechaza con passwords distintas (path: passwordConfirm)", () => {
    const result = registerSchema.safeParse({
      email: "lucho@example.com",
      password: "secret123",
      passwordConfirm: "otraDistinta456",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.path[0] === "passwordConfirm");
      expect(issue?.message).toBe("auth.passwordMismatch");
    }
  });

  it("rechaza email invalido", () => {
    const result = registerSchema.safeParse({
      email: "no-email",
      password: "secret123",
      passwordConfirm: "secret123",
    });
    expect(result.success).toBe(false);
  });
});

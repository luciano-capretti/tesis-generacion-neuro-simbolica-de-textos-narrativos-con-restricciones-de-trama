import { createContext } from "react";
import type { ConfirmContextValue } from "./types";

// ─────────────────────────────────────────────────────────────────────────────
// PRIMITIVE · ConfirmDialog context
// ─────────────────────────────────────────────────────────────────────────────

export const ConfirmContext = createContext<ConfirmContextValue | null>(null);

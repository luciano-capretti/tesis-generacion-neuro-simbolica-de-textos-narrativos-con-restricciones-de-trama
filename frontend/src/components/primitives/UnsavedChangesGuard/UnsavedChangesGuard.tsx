import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";

// ─────────────────────────────────────────────────────────────────────────────
// PRIMITIVE · UnsavedChangesGuard
// ─────────────────────────────────────────────────────────────────────────────

// Para forms simples (dirty boolean + confirm). Si el flujo necesita
// "save and leave" u "offline awareness", usar UnsavedChangesModal legacy
// que tiene la API completa.
export function UnsavedChangesGuard({
  when,
  description,
}: {
  when: boolean;
  description?: string;
}) {
  useUnsavedChanges(when, description);
  return null;
}

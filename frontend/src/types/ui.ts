/**
 * Variants comunes de UI compartidos entre componentes (convenciones de
 * naming/sizing del DS, para que todos los que aceptan `size` lo definan igual).
 *
 * En la práctica los demás ejes terminaron viviendo en los cva de cada primitive
 * (`tone` en Tag, etc.) y en hooks (`density` en useListDensity), así que acá
 * sólo queda `Size`.
 */

// ─────────────────────────────────────────────────────────────────────────────
// TYPES · ui (variants)
// ─────────────────────────────────────────────────────────────────────────────

export type Size = "sm" | "md" | "lg";

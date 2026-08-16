#!/usr/bin/env node
// Guardrail anti-arbitrarios de Tailwind.
//
// Escanea frontend/src en busca de "arbitrary values" (clases con corchetes,
// p.ej. text-[13px], bg-[oklch(...)], top-[8px]) y FALLA si aparecen ocurrencias
// nuevas que no estén en el baseline. El objetivo es frenar el crecimiento del
// problema mientras las tandas de migración vacían el baseline: cada vez que se
// migra un grupo de archivos se corre `--update` y el baseline se achica.
//
// NO se flaggean (arbitrario legítimo, no requiere baseline):
//   - Selectores de variante: data-[..]:, aria-[..]:, group-[..], peer-[..],
//     has-[..], supports-[..], y cualquier bracket con `&` ([&_svg]:size-4).
//   - Valores genuinamente dinámicos/responsivos: calc()/min()/max()/clamp()/
//     theme()/url() y unidades de viewport/contenedor (vh, vw, svh, dvh, fr, ch).
//   - Categorías NO migrables a token/escala (allowlist por categoría):
//       · arbitrary properties sin utility (transform/writing-mode/field-sizing/
//         text-shadow/filter/clip-path/mask/-webkit-…). color/background NO.
//       · motion sin group-utility: transition-[…], animate-[…],
//         duration-[var(--dur-*)], zoom-/slide- (tailwindcss-animate).
//       · grid-cols-[…]/grid-rows-[…]/columns-[…]/content-[…].
//       · z-[N] (z-index app-specific), deg/%/em puros, oklch(from …).
//   - Objetos/arrays JS o tipos TS dentro de `[…]` (FP: no son className).
//   - *.stories.tsx (demos de Storybook, no se shippean).
//
// SÍ se flaggean (deben migrarse a token/escala): px/rem fijos, colores
// oklch/hex literales, var(--token) con utility equivalente, sombras bespoke.
// El baseline pinea los legítimos irreducibles que quedan (sombras/colores
// 1-off, hairlines 1-1.5px, odd-px); el objetivo NO es 0 sino frenar lo nuevo.
//
// Uso:
//   node scripts/lint-tailwind-arbitrary.mjs            # check (default)
//   node scripts/lint-tailwind-arbitrary.mjs --update   # regenera el baseline
//   node scripts/lint-tailwind-arbitrary.mjs --report   # lista todo lo flaggeado

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_ROOT = path.resolve(__dirname, "..");
const SRC_DIR = path.join(FRONTEND_ROOT, "src");
const BASELINE_PATH = path.join(__dirname, "tailwind-arbitrary-baseline.json");

// components/ui/* son shadcn (regenerados por el CLI, "no editar a mano"): no
// los migramos, así que tampoco los vigilamos.
const EXCLUDED_DIRS = [path.join("components", "ui")];
const FILE_RE = /\.(tsx?|jsx?)$/;
// *.stories.tsx: demos de Storybook (no se shippean). Sus contenedores demo
// (max-w-* de decorators, etc.) no van a la grilla del producto.
const STORIES_RE = /\.stories\.(tsx?|jsx?)$/;

// Captura cada grupo [...] con la "palabra" previa y el carácter siguiente.
const BRACKET_RE = /(?<pre>[A-Za-z0-9$_-]*)\[(?<body>[^\]\n]+)\](?<post>.?)/g;

// Prefijos de variante (el bracket es un selector, no un valor).
const VARIANT_PREFIXES = [
  "data-", "aria-", "supports-", "has-", "group-", "peer-", "not-", "in-",
  "nth-", "group-has-", "peer-has-", "group-aria-", "peer-aria-",
];

// Funciones/unidades que hacen al valor genuinamente arbitrario (se permiten).
const DYNAMIC_MARKER_RE =
  /calc\(|min\(|max\(|clamp\(|theme\(|url\(|[\d.]+(vh|vw|svh|dvh|lvh|vmin|vmax|fr|ch)(?![a-z])/;

function walk(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(SRC_DIR, full);
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.some((d) => rel === d || rel.startsWith(d + path.sep))) continue;
      walk(full, acc);
    } else if (FILE_RE.test(entry.name) && !STORIES_RE.test(entry.name)) {
      acc.push(full);
    }
  }
  return acc;
}

function isFlaggable(pre, body, post) {
  // Selector de variante: `data-[..]:` / `[&_svg]:` → el bracket no es un valor.
  if (post === ":") return false;
  if (body.includes("&")) return false;
  if (VARIANT_PREFIXES.some((p) => pre === p || pre.endsWith(p))) return false;

  // FP: el cuerpo es un objeto/array JS o un tipo TS (`[{ value: ... }]`,
  // `[{ id: "0", ... }]`), no una clase de Tailwind.
  if (body.includes("{") || body.includes("}")) return false;

  // Debe parecer una utility de Tailwind: `text-[..]`, `-top-[..]` (pre termina
  // en `-`) o una arbitrary property `[color:..]` (pre vacío, body con `:`).
  const looksTailwind = pre.endsWith("-") || (pre === "" && body.includes(":"));
  if (!looksTailwind) return false;

  // Valor dinámico legítimo → permitido sin baseline.
  if (DYNAMIC_MARKER_RE.test(body)) return false;

  // ── Categorías legítimas auto-permitidas (no migrables a token/escala) ──
  // No se pueden expresar como utility/token del DS, así que se permiten sin
  // baseline (el guardrail igual sigue cazando px/oklch/var nuevos migrables).

  // 1. Arbitrary properties de CSS sin utility de Tailwind equivalente.
  //    (OJO: `color`/`background`/`font-style` NO van acá — esos sí tienen utility
  //    —`text-*`/`bg-*`/`italic`— y se migran; los casos puntuales que quedan
  //    —ej. `[font-style:italic]` de Home enredado con `not-italic`— se pinean en baseline.)
  const NO_UTILITY_PROP =
    /^(transform|transform-origin|transform-style|writing-mode|field-sizing|column-fill|text-shadow|backface-visibility|perspective|filter|backdrop-filter|clip-path|color-scheme|mask|mask-[a-z-]+|-webkit-[a-z-]+|-moz-[a-z-]+):/;
  if (pre === "" && NO_UTILITY_PROP.test(body)) return false;

  // 2. Motion sin group-utility: listas de transition-property, keyframes
  //    (animate-[…]), duration que referencia un token del DS, y los
  //    arbitrarios de tailwindcss-animate (zoom/slide).
  if (pre === "transition-" || pre === "animate-") return false;
  if (pre === "duration-" && body.startsWith("var(")) return false;
  if (/^(zoom-(in|out)|slide-(in|out)|spin)/.test(pre)) return false;

  // 3. Grid/columns/pseudo-content templates (no hay escala que los exprese).
  if (pre === "grid-cols-" || pre === "grid-rows-" || pre === "columns-" || pre === "content-")
    return false;

  // 4. z-index custom (entero fuera de la escala 0/10/…/50) — app-specific.
  if (pre === "z-" && /^\d+$/.test(body)) return false;

  // 5. Unidades/funciones sin token del DS: rotaciones (deg), %, em, color
  //    relativo oklch(from …).
  if (/^-?[\d.]+(deg|%|em)$/.test(body)) return false;
  if (/oklch\(from\b/.test(body)) return false;

  return true;
}

function scan() {
  const found = new Map(); // token -> [relpaths...]
  for (const file of walk(SRC_DIR)) {
    const text = fs.readFileSync(file, "utf8");
    const rel = path.relative(FRONTEND_ROOT, file).split(path.sep).join("/");
    for (const m of text.matchAll(BRACKET_RE)) {
      const { pre, body, post } = m.groups;
      if (!isFlaggable(pre, body, post)) continue;
      const token = `${pre}[${body.trim()}]`;
      const key = `${rel}\t${token}`;
      if (!found.has(key)) found.set(key, { rel, token });
    }
  }
  return [...found.values()].sort((a, b) =>
    a.rel === b.rel ? a.token.localeCompare(b.token) : a.rel.localeCompare(b.rel),
  );
}

function loadBaseline() {
  if (!fs.existsSync(BASELINE_PATH)) return new Set();
  const data = JSON.parse(fs.readFileSync(BASELINE_PATH, "utf8"));
  return new Set(data.entries.map((e) => `${e.file}\t${e.token}`));
}

function writeBaseline(entries) {
  const payload = {
    note:
      "Baseline del guardrail anti-arbitrarios de Tailwind. NO editar a mano: " +
      "regenerar con `node scripts/lint-tailwind-arbitrary.mjs --update` tras " +
      "migrar una tanda. Cada entrada es un arbitrary value tolerado " +
      "temporalmente; el objetivo es que esta lista llegue a 0.",
    count: entries.length,
    entries: entries.map((e) => ({ file: e.rel, token: e.token })),
  };
  fs.writeFileSync(BASELINE_PATH, JSON.stringify(payload, null, 2) + "\n");
}

const mode = process.argv.includes("--update")
  ? "update"
  : process.argv.includes("--report")
    ? "report"
    : "check";

const entries = scan();

if (mode === "update") {
  writeBaseline(entries);
  console.log(`✓ Baseline actualizado: ${entries.length} arbitrary values tolerados.`);
  process.exit(0);
}

if (mode === "report") {
  for (const e of entries) console.log(`${e.rel}\t${e.token}`);
  console.log(`\nTotal: ${entries.length} arbitrary values flaggeables.`);
  process.exit(0);
}

// check
const baseline = loadBaseline();
const offenders = entries.filter((e) => !baseline.has(`${e.rel}\t${e.token}`));

if (offenders.length > 0) {
  console.error(
    `\n✗ Tailwind: ${offenders.length} arbitrary value(s) nuevo(s) fuera del baseline.\n` +
      "  Migralos a un token/escala (ver frontend/DESIGN.md) o, si es un caso\n" +
      "  legítimo, corré `node scripts/lint-tailwind-arbitrary.mjs --update`.\n",
  );
  for (const e of offenders) console.error(`  ${e.rel}  →  ${e.token}`);
  process.exit(1);
}

console.log(
  `✓ Tailwind: sin arbitrary values nuevos (${baseline.size} tolerados en baseline).`,
);

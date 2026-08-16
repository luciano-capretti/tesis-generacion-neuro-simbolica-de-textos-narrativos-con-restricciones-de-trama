# Plan extenso — Refactor integral del frontend

> Índice del plan extenso. Versión SDD condensada en [`../plan.md`](../plan.md). Spec maestro en [`../spec.md`](../spec.md).

El plan extenso original (1064 LOC) se dividió en **3 partes navegables** porque excedía el límite de tokens del Read tool de Claude Code (28k tokens en un solo archivo) y para que sea más cómodo de leer secuencialmente.

Cada parte arranca con un nav header que linkea a las otras + al índice. Todas conservan numeración original de secciones (1-12) — no se renumeró nada al partir.

## Partes

| # | Archivo | Líneas | Contenido |
|---|---|---:|---|
| 1 | [📘 Auditoría + Decisiones](./01-auditoria-decisiones.md) | 161 | Contexto · TL;DR · Auditoría exhaustiva (lo bueno, lo malo, mega-componentes, stack heredado vs target) · Decisiones tomadas confirmadas |
| 2 | [🏗️ Arquitectura + Stack](./02-arquitectura-stack.md) | 363 | Arquitectura objetivo (capas + estructura de carpetas + conventions) · Inventario completo de componentes (mantener / refactorizar / eliminar / crear) · Stack final (deps a agregar/eliminar) · Skills sugeridas |
| 3 | [📋 PRs + Verificación](./03-prs-verificacion.md) | 557 | Detalle exhaustivo de los 8 PRs (alcance, archivos, AC, mocks, tests) · Mocks · Setup inicial · Verificación e2e · Riesgos · Preguntas pendientes · Checklist pre-merge |

## Cómo leer

- **Lectura completa** (recomendado para reviewer fresh): 1 → 2 → 3 en orden.
- **Solo decisiones**: parte 1 sola.
- **Solo qué construyo**: parte 2 sola.
- **Solo qué hago en cada PR**: parte 3 sola.

## Relación con los otros archivos del SDD

```
docs/specs/2026-05-17-fe-architecture/
├── spec.md           ← QUÉ y POR QUÉ (objetivo, alcance, criterios)
├── plan.md           ← CÓMO condensado (versión SDD del plan)
├── plan-extenso/     ← CÓMO detallado (este folder)
│   ├── README.md     ← estás acá
│   ├── 01-auditoria-decisiones.md
│   ├── 02-arquitectura-stack.md
│   └── 03-prs-verificacion.md
└── tasks.md          ← desglose por PR con acceptance criteria
```

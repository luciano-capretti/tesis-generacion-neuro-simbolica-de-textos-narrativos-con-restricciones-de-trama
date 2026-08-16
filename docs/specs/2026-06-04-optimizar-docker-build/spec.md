# Spec — Optimizar build de Docker y velocidad percibida de la app

- **Fecha (SPECIFY):** 2026-06-04
- **Rama:** `perf/optimizar-docker-build`
- **Estado:** SPECIFY (pendiente de OK humano para pasar a PLAN/IMPLEMENT)

## Problema

Dos síntomas reportados tras salir a Railway:

1. **El deploy desde GitHub tarda ~5 min, el deploy por `railway up` (CLI) ~2 min.** Se sospecha
   que el Dockerfile se puede optimizar.
2. **La app "se siente" más lenta en la web** que en local.

## Evidencia recolectada (Fase 0 — medición antes de tocar)

Datos sacados con la CLI de Railway sobre el deploy de GitHub `78ffa79c`
(commit `a9f1690`) y las métricas del servicio `web` (entorno `production`).

### Build

El build log del deploy de GitHub muestra que se rebuildeó **todo, sin cache**:

- `[stage-1 3/8] RUN apt-get update && apt-get install …` corrió completo (instaló todas las
  libs de sistema, incluido el toolchain de compilación).
- `[stage-1 5/8] RUN pip install …` bajó **todos** los paquetes de cero
  (`Collecting anthropic`, `numpy`, `scipy`, `weasyprint`, …).
- `[frontend-builder 7/7] RUN pnpm build` corrió (10.93 s de bundling Vite).

**Conclusión:** la diferencia GH (5 min) vs CLI (2 min) se explica por el **estado del cache de
capas de Docker**, no por el origen del código. Durante el setup se corrió `railway up` varias
veces y el cache quedó caliente (apt + pip + pnpm cacheados → solo se rebuildeaba de `COPY . .`
para abajo). El primer build por GitHub arrancó con cache frío. Parte del costo es de una sola
vez, pero el Dockerfile tiene mejoras permanentes pendientes.

### Velocidad de la app (métricas del servicio `web`, ventana 1 h)

| Métrica            | Valor                         | Lectura                                   |
|--------------------|-------------------------------|-------------------------------------------|
| CPU                | avg 0.001 vCPU / límite 8.0   | prácticamente idle — no es CPU            |
| Memoria            | 197 MB / 8192 MB (2.4 %)      | sobra RAM — no es memoria                 |
| `sleepApplication` | `false`                       | no duerme; no hay cold-start por sleep    |
| HTTP server-side   | p50 221 ms, p90/95/99 ~238 ms | latencia consistente, sin picos de cola   |
| `region`           | `null` (default del workspace, US) | usuario en Argentina → +150-200 ms RTT |
| Bundle JS frontend | `index-…js` 936 KB (292 KB gzip) + otro de 438 KB | Vite avisa "chunks > 500 KB" |
| Réplicas           | 1                             | ok para el piloto                         |

**Conclusión:** el backend **no** es el cuello de botella (CPU ~0 %, RAM 2.4 %). La lentitud
percibida se explica por **(a)** un bundle de frontend de ~1 MB servido por uvicorn **sin CDN**,
**(b)** la región del servicio lejana al usuario, y **(c)** ausencia de cache headers para los
assets con hash.

## Objetivos

- **O1.** Reducir el tiempo de build (sobre todo el peor caso con cache frío) y achicar la imagen
  de producción.
- **O2.** Reducir la latencia percibida de la app en la web sin tocar la lógica de negocio.

## Fuera de alcance

- Optimizar la latencia inherente de los LLM (Gemini ~15-18 s por generación es del modelo, no
  de la app).
- Migrar a otro proveedor de hosting.
- Rediseñar la UI.

## Criterios de aceptación

- **CA1 (build):** un build con cache frío instala dependencias de runtime sin `requirements-dev`
  en la imagen desplegada, y rebuilds que solo cambian código no reinstalan apt/pip/pnpm.
- **CA2 (build):** la imagen de producción no incluye pytest/cov/httpx-dev ni el toolchain de
  compilación salvo que una dependencia lo requiera (verificado).
- **CA3 (app):** el bundle JS principal queda partido en chunks (ninguno > 500 KB sin justificación)
  y las rutas pesadas (admin, evaluación) cargan lazy.
- **CA4 (app):** los assets con hash se sirven con cache headers `immutable` de larga duración.
- **CA5 (app):** el servicio corre en la región más cercana razonable al público objetivo
  (o se documenta por qué se deja la default).
- **CA6:** los tests del backend y `tsc --noEmit` del frontend siguen verdes; el deploy a Railway
  arranca sano (`/api/health` 200).

## Riesgos

- Sacar `build-essential gcc` puede romper el build si alguna wheel compila desde fuente
  (WeasyPrint, argon2-cffi-bindings, psycopg). Mitigación: verificar con un build limpio antes de
  fijar el cambio; si hace falta, aislar el compilador en un stage builder.
- El split de chunks mal hecho puede empeorar el waterfall. Mitigación: medir el bundle antes/después.
- Cambiar de región implica un redeploy y, potencialmente, mayor latencia a la DB si la DB queda en
  otra región. Mitigación: mover DB y app juntas o verificar la latencia interna.

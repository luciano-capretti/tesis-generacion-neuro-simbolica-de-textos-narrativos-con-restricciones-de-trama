# Diseño experimental — Evaluación humana del generador

Este documento describe el conjunto de **12 experimentos** que se ofrecen al evaluador humano en el módulo `evaluator-public`. Cada experimento es un **preset** (tira de configuración) a partir del cual el runtime genera un par de cuentos cross-modo que el humano puntúa con una rúbrica de 5 dimensiones.

---

## 1. Idea general

El estudio busca medir cómo afectan a la calidad percibida tres factores:

1. **El modo de generación** (`0`, `3`, `4`) — qué tanta estructura adicional se le pasa al LLM además de la trama.
2. **La estrategia de interleaving** de los *axis of interest* (AOIs) en modos estructurados — `round_robin` vs `random`.
3. **La temperatura** del LLM al generar — `0.6666` (baja, más coherente) vs `1.3333` (alta, más creativa).

El runtime **sortea aleatoriamente** un `pair_type` ∈ {`0v3`, `0v4`, `3v4`} para cada solicitud, y luego sortea cuál de los dos modos cae en el lado A y cuál en el lado B (para no sesgar por posición). El humano puntúa los dos cuentos sin saber qué modo le tocó a cada uno.

> **Importante**: como el `pair_type` se sortea, el mismo preset puede caer en cualquiera de los tres modos. Por eso cada preset trae cargado **todo** lo que cualquier modo pueda llegar a necesitar (AOIs, personajes con descripción y atributos, trama). Lo que un modo no usa lo ignora.

---

## 2. Dimensiones del diseño

### 2.1. Modos de generación

| Modo | Qué recibe el LLM | Qué ignora |
|---|---|---|
| **0** | Solo `trama` (con los personajes mergeados como texto plano al final). | AOIs, interleaving, atributos, descripciones estructuradas. |
| **3** | `trama` + `personajes` como objetos `{name, description}` + `aois` + `interleaving_strategy` + `temperature`. | Atributos numéricos. |
| **4** | `trama` + `personajes` con `attributes` numéricos (1-5 en valentía, bondad, astucia, maldad, carisma) + `aois` + `interleaving_strategy` + `temperature`. | — |

### 2.2. Tramas

Se diseñaron **3 tramas** distintas en género, arco y contexto, cada una con su propio set de personajes y AOI-set fijo:

| Trama | Género | Arco | Set de AOIs |
|---|---|---|---|
| **T1 — El faro de ceniza** | fantasía | redención | `JOURNEY · CONFLICT · TASK` |
| **T2 — El códice del bosque** | misterio | descubrimiento | `PURSUIT · DONOR · CONFLICT` |
| **T3 — Las dos casas** | drama | reconciliación | `RIVALRY · REPENTANCE · CONFLICT` |

### 2.3. Interleaving × Temperatura

Cada trama se corre en las **4 combinaciones** posibles:

| Combo | Interleaving | Temperatura |
|---|---|---|
| A | `round_robin` | 0.6666 |
| B | `round_robin` | 1.3333 |
| C | `random` | 0.6666 |
| D | `random` | 1.3333 |

**Total**: 3 tramas × 4 combos = **12 experimentos**.

---

## 3. Personajes por trama

### T1 — El faro de ceniza

> *Una ciudad costera enfrenta una marea oscura y un grupo de aprendices debe restaurar un faro antiguo antes de que la luz se apague para siempre.*

| Personaje | Descripción | valentía | bondad | astucia | maldad | carisma |
|---|---|:-:|:-:|:-:|:-:|:-:|
| **Aurelia** | Aprendiz del faro, obsesionada con descifrar los diarios antiguos de la torre. | 3 | 4 | 5 | 1 | 3 |
| **Teo** | Pescador joven, conoce las corrientes pero teme a la marea oscura. | 2 | 5 | 3 | 1 | 4 |
| **Nora** | Herrera del puerto, repara los engranajes del faro con paciencia. | 4 | 4 | 4 | 1 | 3 |

### T2 — El códice del bosque

> *Tres investigadores siguen la pista de un manuscrito perdido oculto en ruinas boscosas, mientras un grupo rival se acerca para reclamarlo primero.*

| Personaje | Descripción | valentía | bondad | astucia | maldad | carisma |
|---|---|:-:|:-:|:-:|:-:|:-:|
| **Salomé** | Experta en escrituras antiguas, rigurosa: lee símbolos donde otros ven manchas. | 3 | 3 | 5 | 2 | 3 |
| **Marcos** | Cartógrafo joven, traza rutas más rápido de lo que piensa. | 4 | 4 | 4 | 1 | 4 |
| **Elena** | Ex sacerdotisa del culto que escribió el manuscrito; dejó la orden con secretos sin revelar. | 4 | 3 | 5 | 3 | 5 |

### T3 — Las dos casas

> *Dos familias enfrentadas y una mediadora cansada deben reconciliarse después de una tragedia que ninguna quiere reconocer como propia.*

| Personaje | Descripción | valentía | bondad | astucia | maldad | carisma |
|---|---|:-:|:-:|:-:|:-:|:-:|
| **Alfonsina** | Mediadora sensible y firme, cansada de tanto pelear. | 3 | 5 | 4 | 1 | 5 |
| **Iván** | Hermano mayor de la casa Castro, orgulloso y herido por una pérdida vieja. | 5 | 3 | 3 | 3 | 4 |
| **Cora** | Matriarca de la casa Pintos, dura por fuera y arrepentida por dentro. | 4 | 3 | 5 | 3 | 4 |

> **Nota (2026-06-06):** las casas se llamaban "Vela" y "Robles" hasta esta fecha; se renombraron a
> "Castro" y "Pintos" con el piloto ya andando (mismos `preset_id`). Los cuentos de la trama 3
> generados antes del rename usan los apellidos viejos en las descripciones de personajes — tenerlo
> presente al analizar estímulos de esa trama por fecha.

---

## 4. Los 12 experimentos

| # | ID | Trama | Interleaving | Temperatura |
|:-:|---|---|:-:|:-:|
| 1 | `exp_t1_01` | T1 — El faro de ceniza | `round_robin` | 0.6666 |
| 2 | `exp_t1_02` | T1 — El faro de ceniza | `round_robin` | 1.3333 |
| 3 | `exp_t1_03` | T1 — El faro de ceniza | `random` | 0.6666 |
| 4 | `exp_t1_04` | T1 — El faro de ceniza | `random` | 1.3333 |
| 5 | `exp_t2_01` | T2 — El códice del bosque | `round_robin` | 0.6666 |
| 6 | `exp_t2_02` | T2 — El códice del bosque | `round_robin` | 1.3333 |
| 7 | `exp_t2_03` | T2 — El códice del bosque | `random` | 0.6666 |
| 8 | `exp_t2_04` | T2 — El códice del bosque | `random` | 1.3333 |
| 9 | `exp_t3_01` | T3 — Las dos casas | `round_robin` | 0.6666 |
| 10 | `exp_t3_02` | T3 — Las dos casas | `round_robin` | 1.3333 |
| 11 | `exp_t3_03` | T3 — Las dos casas | `random` | 0.6666 |
| 12 | `exp_t3_04` | T3 — Las dos casas | `random` | 1.3333 |

Dentro de cada trama, los 4 experimentos **comparten** todos los campos que se pueden compartir (trama, género, arco, personajes, descripciones, atributos, AOIs) y **solo varían** en `interleaving_strategy` y `temperature`. Esto permite aislar el efecto de esas dos variables al comparar pares cross-modo dentro de la misma trama.

---

## 5. Cómo se ejecuta un experimento

1. El evaluador humano entra al evaluator-public y elige un preset (uno de los 12).
2. El backend resuelve el preset y **sortea aleatoriamente** un `pair_type` ∈ {`0v3`, `0v4`, `3v4`}.
3. Sortea cuál de los dos modos va al lado A y cuál al lado B del par.
4. Construye 2 `StoryRequest` desde el mismo preset, uno por lado:
   - **Lado mode 0**: trama + personajes inlineados como texto plano.
   - **Lado mode 3**: trama + `character_descriptions` estructuradas + AOIs + `interleaving_strategy` + `temperature`.
   - **Lado mode 4**: trama + `character_attributes` (con los valores numéricos diseñados) + AOIs + `interleaving_strategy` + `temperature`.
5. Genera los dos cuentos en paralelo con el LLM de generación (en producción: `gpt-5.5`).
6. Cada cuento se evalúa con el LaaJ (Judge-as-a-LLM) usando un modelo **fijo** (`gemini-3.1-pro-preview`) y temperatura por defecto, para mantener una baseline estable a lo largo del estudio.
7. El humano puntúa A y B con la rúbrica de 5 dimensiones; las puntuaciones humanas + las del LaaJ + los textos quedan persistidos para análisis posterior.

---

## 6. Rúbrica humana (5 dimensiones)

El humano puntúa cada cuento (A y B) en escala **1-10** sobre estas dimensiones, alineadas con la rúbrica del LaaJ y del flujo de evaluación admin:

| Dimensión | Qué mide |
|---|---|
| **Sensicality** | Coherencia y verosimilitud del texto. |
| **Novelty** | Originalidad y frescura narrativa. |
| **Pragmaticality** | Utilidad / efectividad comunicativa del relato. |
| **Desarrollo de personajes** | Cuánta densidad y crecimiento muestran los personajes. |
| **Cierre / resolución** | Calidad del desenlace. |

---

## 7. Modelos involucrados

En el deploy de producción del estudio se fijan los siguientes modelos:

| Rol | Modelo (producción) | Notas |
|---|---|---|
| **Generador de cuentos** | `gpt-5.5` (OpenAI) | Mismo modelo para los dos lados del par cross-modo, para que el factor "modelo" no contamine la comparación entre modos 0/3/4. Se elige `gpt-5.5` como baseline de generación por ser el modelo más capaz disponible de OpenAI en la familia GPT-5 al momento del estudio. |
| **Juez (LaaJ)** | `gemini-3.1-pro-preview` (Google) | **Hardcodeado** en el código del flujo evaluator-public (`EVALUATOR_PUBLIC_JUDGE_MODEL`). Garantiza una baseline estable de comparación humano-vs-LaaJ a lo largo del tiempo, independientemente de cambios en el catálogo de modelos. Además, el juez es de un proveedor distinto al generador (Google vs OpenAI), evitando el sesgo conocido de "auto-favoritismo" cuando un mismo proveedor evalúa sus propias salidas. |

> En desarrollo local solo se baja el costo del **generador** (se usa `gpt-5.4-mini` en vez de `gpt-5.5`). El **juez se mantiene en `gemini-3.1-pro-preview`** igual que en producción, para que las evaluaciones del LaaJ que se observan durante el desarrollo sean realistas y comparables con las del estudio real.

---

## 8. Qué se persiste

Para cada experimento ejecutado se guarda en base de datos:

- **2 filas en `story_generations`** (una por lado del par), con `request_json` completo (trama efectiva, AOIs, interleaving, temperatura, atributos de personajes, mode), texto del cuento, evaluación del LaaJ y latencias.
- **1 fila en `story_pairs`**, con `preset_id`, `pair_type`, modo A, modo B, `judge_eval_a/b`, scores humanos cuando llegan, y fingerprint del cliente (anti-doble-evaluación).

Esto permite reconstruir 100 % de cada corrida para análisis offline.

---

## 9. Detalles de implementación relevantes

- **Archivo fuente del diseño**: [`src/domains/evaluation/interleaving_experiments.json`](../../src/domains/evaluation/interleaving_experiments.json) — 12 entradas, una por experimento. Cualquier cambio acá impacta directamente en el preset selector del evaluator (cache por mtime, no hace falta reiniciar el server).
- **Construcción del par**: `infrastructure/services/story_generation_service.py::generate_evaluator_pair`. Honra `interleaving_strategy` y `temperature` del preset (no están hardcodeados), y los atributos por personaje en modo 4 se usan tal cual vienen del preset.
- **Blindaje del response público**: el cliente nunca recibe `mode`, `preset_id`, AOIs, interleaving, ni la evaluación del LaaJ. Solo recibe los textos A y B y un `pair_id` opaco. Esto evita contaminar al evaluador humano.
- **Modo dev**: existe un panel debug en el frontend (gated por la env var `VITE_EVALUATOR_DEV`) que permite forzar el `pair_type` y ver los parámetros efectivos de cada lado durante el desarrollo. En el build de producción este flag queda apagado y el panel ni se renderiza.

---

## 10. Resumen visual del diseño

```
                    ┌─────────────┐
                    │  3 tramas   │
                    │  T1 T2 T3   │
                    └──────┬──────┘
                           │ cada una:
                           ▼
              ┌──────────────────────────┐
              │ 1 AOI-set fijo           │
              │ 3 personajes diseñados   │
              │ (con attrs 1-5)          │
              └──────────┬───────────────┘
                         │ × 4 combos:
                         ▼
        ┌────────────────────────────────────────┐
        │ round_robin × 0.6666                   │
        │ round_robin × 1.3333                   │
        │ random      × 0.6666                   │
        │ random      × 1.3333                   │
        └──────────┬─────────────────────────────┘
                   │
                   ▼
              12 experimentos
                   │
                   │ cada uno, al correrse:
                   ▼
        ┌────────────────────────────────────────┐
        │ runtime sortea pair_type ∈ {0v3,0v4,3v4}│
        │ runtime sortea lado A/B (anti-sesgo)    │
        │ genera 2 cuentos con gpt-5.5            │
        │ LaaJ evalúa con gemini-3.1-pro-preview  │
        │ humano puntúa A y B (rúbrica 5 dim)     │
        └────────────────────────────────────────┘
```

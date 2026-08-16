"""Submódulos del flow de generación de cuentos.

`__init__.py` intencionalmente sin imports: los call sites apuntan a los
submódulos directamente (`from src.domains.stories.services.story.X import Y`)
o al shim `src.domains.stories.services.story_generation_service` que re-exporta
los nombres públicos. Esto evita un ciclo de import con
`infrastructure.api.global_schemas` que se dispara cuando el package se
carga al inicio de la app.

Submódulos:

- `helpers`: helpers de propósito general (slugify, build_run_id, JSON safe).
- `normalization`: normalización de personajes / atributos para los modos 3/4.
- `presets`: lectura cacheada de `evaluation/interleaving_experiments.json` +
  vista pública de presets.
- `pairs`: flow del evaluator-public (pares cross-modo 0v3 / 0v4 / 3v4).
- `generation_service`: clase `StoryGenerationService` y `list_experiments_payload`.
"""

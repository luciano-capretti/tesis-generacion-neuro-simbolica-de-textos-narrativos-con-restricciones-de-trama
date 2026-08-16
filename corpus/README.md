# Corpus de cuentos

Datos de entrada para análisis y referencia. **Solo datos** — los scripts
que los procesan viven en [`../tools/corpus_prep/`](../tools/corpus_prep/).

## Contenido

- `short-tales/` — Cuentos cortos en español (~1.300 textos `.txt`) bajados de
  Wikisource. Selección curada usada como corpus de referencia para análisis
  estilísticos y feature extraction.

## Cómo se consume

- `tools/corpus_prep/script_libros.py` y `script_titulos.py`: scrapers /
  preparadores históricos del corpus.
- `tools/cli/select_books.py`: selección curada → `data/selected_stories.json`.
- `src/story_engine/analysis/feature_extraction.py`: extrae features
  narrativos sobre estos textos.

## Reglas

- **No editar a mano** los `.txt` del corpus — si hace falta limpiar, hacerlo
  en `tools/corpus_prep/` con un script reproducible.
- Output de procesamiento (`data/selected_stories.json`, features, etc.) va a
  `data/` (gitignored), nunca a `corpus/`.

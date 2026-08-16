# Fuentes embebidas del PDF del cuento

Subsets `latin` (`.woff2`) de las familias del design system, consumidas por
[`story_pdf.py`](../../story_pdf.py) vía `@font-face` con `file://` local. Se
bundlean acá porque el contenedor no trae fuentes custom: sin esto WeasyPrint
caería a una serif genérica (Georgia/DejaVu) y el PDF perdería la identidad del app.

Las 4 familias son **fuentes variables** (eje `wght`), así que alcanza **un
archivo por estilo** (normal / italic): el `@font-face` lo declara con rango
`font-weight: 100 900` y WeasyPrint interpola el peso pedido sobre el eje (p. ej.
la capitular en 600 o el mono en 500 rinden más pesados que 400, sin necesidad de
archivos estáticos separados). Sólo se incluyen los estilos que el template usa.

| Familia | Estilos | Rol | Licencia | Origen |
|---|---|---|---|---|
| Fraunces | normal + italic | display (títulos, capitular) | SIL OFL 1.1 | github.com/undercasetype/Fraunces |
| Source Serif 4 | normal + italic | lectura (cuerpo del cuento) | SIL OFL 1.1 | github.com/adobe-fonts/source-serif |
| Geist | normal | UI (valores de metadata) | SIL OFL 1.1 | github.com/vercel/geist-font |
| Geist Mono | normal | mono (labels, footer) | SIL OFL 1.1 | github.com/vercel/geist-font |

Descargadas vía Google Fonts (subset `latin`, que cubre acentos y `ñ`). Todas
son SIL Open Font License 1.1 — redistribución permitida con el aviso de licencia.

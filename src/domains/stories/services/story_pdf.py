"""Generación de PDF del detalle de una generación (HTML → PDF con WeasyPrint).

El documento es una pieza editorial imprimible que replica la identidad del app
(Fraunces display · Source Serif 4 lectura · Geist / Geist Mono UI, paleta cálida
terracota). Tres partes: masthead + título + cuento (con capitular y subrayados),
y una página final de evaluación con los dos juicios (rúbrica humana + LaaJ),
medidores, sellos de promedio y colofón.

Las fuentes se embeben localmente (`pdf_assets/fonts/*.woff2`) porque el contenedor
no trae Fraunces/Source Serif/Geist; sin el `@font-face` local WeasyPrint caería a
una serif genérica. No depende del SPA ni del modo impresión del browser: es
determinista.
"""

from __future__ import annotations

import contextlib
import html
import re
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

from weasyprint import HTML

# ──────────────────────────────────────────────────────────────────────────────
# PDF · generación del detalle de una generación (HTML → WeasyPrint)
# ──────────────────────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class PdfMark:
    start: int
    end: int
    note: str | None = None


@dataclass(frozen=True)
class PdfRubricRow:
    label: str
    value: float


@dataclass(frozen=True)
class PdfJudge:
    novelty: float | None
    sensicality: float | None
    pragmaticality: float | None
    average: float | None
    justification: str | None
    model: str | None = None


@dataclass(frozen=True)
class PdfPayload:
    title: str
    run_id: str
    created_at: str | None
    mode_id: str | None
    model: str | None
    story_body: str
    marks: tuple[PdfMark, ...]
    general_notes: str | None
    rubric: tuple[PdfRubricRow, ...]
    rubric_average: float | None
    judge: PdfJudge | None
    locale: str = "es"


# ── Fuentes embebidas ───────────────────────────────────────────────────────

_FONT_DIR = Path(__file__).parent / "pdf_assets" / "fonts"

# (family, style, filename). Las 4 familias son fuentes VARIABLES (eje `wght`),
# así que un único .woff2 por estilo cubre todos los pesos: el `@font-face` lo
# declara con rango `100 900` y WeasyPrint interpola el peso pedido sobre el eje
# (verificado: `font-weight:600` rinde más pesado que 400). Sólo los estilos que
# usa el template (Fraunces y Source Serif también en italic).
_FONT_FACES: tuple[tuple[str, str, str], ...] = (
    ("Fraunces", "normal", "Fraunces-normal.woff2"),
    ("Fraunces", "italic", "Fraunces-italic.woff2"),
    ("Source Serif 4", "normal", "SourceSerif4-normal.woff2"),
    ("Source Serif 4", "italic", "SourceSerif4-italic.woff2"),
    ("Geist", "normal", "Geist-normal.woff2"),
    ("Geist Mono", "normal", "GeistMono-normal.woff2"),
)


def _fonts_css() -> str:
    faces: list[str] = []
    for family, style, fname in _FONT_FACES:
        uri = (_FONT_DIR / fname).as_uri()
        faces.append(
            f"@font-face{{font-family:'{family}';font-weight:100 900;"
            f"font-style:{style};font-display:swap;"
            f"src:url('{uri}') format('woff2');}}"
        )
    return "\n".join(faces)


# ── Tokens del DS (light) resueltos a literales oklch ───────────────────────

_TOKENS_CSS = """
:root{
  --bg-sunk: oklch(0.958 0.010 75);
  --ink: oklch(0.23 0.014 60);
  --ink-soft: oklch(0.40 0.014 60);
  --ink-mute: oklch(0.55 0.012 60);
  --ink-faint: oklch(0.72 0.010 60);
  --line: oklch(0.88 0.010 70);
  --line-soft: oklch(0.93 0.008 70);
  --line-strong: oklch(0.80 0.012 70);
  --accent: oklch(0.55 0.15 42);
  --accent-ink: oklch(0.46 0.15 42);
  --accent-fog: oklch(0.965 0.020 50);
  --font-display: "Fraunces", Georgia, serif;
  --font-serif: "Source Serif 4", Georgia, serif;
  --font-sans: "Geist", system-ui, sans-serif;
  --font-mono: "Geist Mono", monospace;
}
"""


# Marca del taller (mismo line-art que `AppMark` / `public/app-mark.svg`): pluma
# + punto de tinta en acento. Colores hardcodeados (no currentColor) para que
# WeasyPrint lo resuelva determinista.
_MARK_SVG = (
    "<svg viewBox='0 0 24 24' width='20' height='20' fill='none' stroke='#983000' "
    "stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'>"
    "<path d='M3 21h8.2c.7 0 1.1-.4 1.1-1'/>"
    "<path d='M5 19c6-1 11-6 14-14-6 1-11 6-14 14z'/>"
    "<path d='M5 19l3-3'/>"
    "<circle cx='12.3' cy='20' r='1.05' fill='#b64c1b' stroke='none'/>"
    "</svg>"
)


# ── HTML helpers ──────────────────────────────────────────────────────────────


def _fmt_date(iso: str | None, locale: str) -> str | None:
    if not iso:
        return None
    try:
        dt = datetime.fromisoformat(iso.replace("Z", "+00:00"))
    except ValueError:
        return iso
    months_es = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]
    months_en = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    months = months_en if locale.startswith("en") else months_es
    return f"{dt.day} {months[dt.month - 1]} {dt.year} · {dt.hour:02d}:{dt.minute:02d}"


def _year_roman(iso: str | None) -> str:
    """Año (de created_at, si no del actual) en numeral romano para el colofón."""
    year = datetime.now().year
    if iso:
        with contextlib.suppress(ValueError):
            year = datetime.fromisoformat(iso.replace("Z", "+00:00")).year
    table = [
        (1000, "M"),
        (900, "CM"),
        (500, "D"),
        (400, "CD"),
        (100, "C"),
        (90, "XC"),
        (50, "L"),
        (40, "XL"),
        (10, "X"),
        (9, "IX"),
        (5, "V"),
        (4, "IV"),
        (1, "I"),
    ]
    out, rem = "", year
    for v, s in table:
        while rem >= v:
            out += s
            rem -= v
    return out


def _mode_display(mode_id: str | None) -> str | None:
    """`mode4` / `mode_4` / `4` → `4` para el strip de metadata."""
    if not mode_id:
        return None
    m = re.search(r"(\d+)", mode_id)
    return m.group(1) if m else mode_id


_TITLE_LINE_RE = re.compile(
    r"^\s*\*{0,2}\s*(?:t[ií]tulo|title)\s*:\s*(?P<title>.+?)\*{0,2}\s*\r?\n+",
    re.IGNORECASE,
)


def _strip_inline_title(body: str) -> tuple[str, int, str | None]:
    """Quita la primera línea tipo `**Título: …**` si está al inicio.

    Devuelve (body_limpio, chars_removidos, titulo_capturado) — el título sirve
    de fallback cuando la generación no tiene `document_title` propio.
    """
    m = _TITLE_LINE_RE.match(body)
    if not m:
        return body, 0, None
    removed = len(m.group(0))
    captured = (m.group("title") or "").strip() or None
    return body[removed:], removed, captured


def _snap_to_words(body: str, start: int, end: int) -> tuple[int, int]:
    """Expande (start, end) a límites de palabra. Las marcas del editor traen
    posiciones que no calzan 1:1 con el texto plano (drift de ~chars), así que
    arrancan/terminan a mitad de palabra; esto las lleva a la palabra completa."""
    start = max(0, min(start, len(body)))
    end = max(start, min(end, len(body)))
    while start > 0 and body[start - 1].isalpha():
        start -= 1
    while end < len(body) and body[end].isalpha():
        end += 1
    return start, end


def _render_body_with_marks(
    body: str,
    marks: Iterable[PdfMark],
    note_index: dict[tuple[int, int], int] | None = None,
) -> str:
    """Aplica `<mark>` sobre los rangos; escapa HTML en todo lo demás.

    Si una marca figura en `note_index`, agrega un volado `<sup>` con su número
    para ligar el subrayado con la sección de notas al final.
    """
    note_index = note_index or {}
    sorted_marks = sorted(
        (m for m in marks if 0 <= m.start < m.end <= len(body)),
        key=lambda m: (m.start, m.end),
    )
    parts: list[str] = []
    pos = 0
    for m in sorted_marks:
        if m.start < pos:
            continue  # solapamiento: ignorar
        parts.append(html.escape(body[pos : m.start]))
        parts.append(f"<mark>{html.escape(body[m.start : m.end])}</mark>")
        n = note_index.get((m.start, m.end))
        if n is not None:
            parts.append(f"<sup class='note-ref'>{n}</sup>")
        pos = m.end
    parts.append(html.escape(body[pos:]))
    joined = "".join(parts)
    paragraphs = [p.strip() for p in joined.split("\n\n") if p.strip()]
    if not paragraphs:
        return ""
    out: list[str] = []
    for i, p in enumerate(paragraphs):
        inner = p.replace(chr(10), "<br />")
        # Capitular: envolvemos la 1ra letra del 1er párrafo en un span flotado
        # (más confiable que ::first-letter en WeasyPrint). Sólo si arranca con
        # letra real (no con un `<mark>` ni con un guión de diálogo).
        if i == 0 and inner[:1].isalpha():
            inner = f"<span class='dropcap'>{inner[0]}</span>{inner[1:]}"
        out.append(f"<p>{inner}</p>")
    return "\n".join(out)


def _meta_cell(key: str, value: str | None, *, mono: bool = False, em: bool = False) -> str:
    if not value:
        return ""
    safe = html.escape(value)
    if em:
        inner = f"<em>{safe}</em>"
        cls = "meta__v"
    elif mono:
        inner = safe
        cls = "meta__v mono"
    else:
        inner = safe
        cls = "meta__v"
    return (
        "<div class='meta__cell'>"
        f"<span class='meta__k'>{html.escape(key)}</span>"
        f"<span class='{cls}'>{inner}</span>"
        "</div>"
    )


def _crit_row(name: str, value: float, *, judge: bool = False) -> str:
    clamped = max(0, min(10, round(value)))
    pips = []
    for i in range(1, 11):
        cls = "on" if i < clamped else ("mark" if i == clamped else "")
        pips.append(f"<span class='{cls}'></span>")
    pips_cls = "pips soft" if judge else "pips"
    return (
        "<div class='crit'>"
        "<div class='crit__head'>"
        f"<span class='crit__name'>{html.escape(name)}</span>"
        f"<span class='crit__score'>{value:g}<small>/10</small></span>"
        "</div>"
        f"<span class='{pips_cls}'>{''.join(pips)}</span>"
        "</div>"
    )


def _panel(title_main: str, title_sub: str, rows_html: str) -> str:
    return (
        "<div class='panel'>"
        f"<div class='panel__title'><b>{html.escape(title_main)}</b> · {html.escape(title_sub)}</div>"
        f"{rows_html}"
        "</div>"
    )


def _avg(value: float, sub: str, label: str, *, soft: bool = False) -> str:
    cls = "avg soft" if soft else "avg"
    return (
        f"<div class='{cls}'>"
        f"<span class='avg__k'>{html.escape(label)}</span>"
        f"<span class='avg__v'>{value:.1f}<small>/10</small></span>"
        f"<span class='avg__sub'>{html.escape(sub)}</span>"
        "</div>"
    )


def _notes_section(
    body: str,
    noted_marks: list[PdfMark],
    note_index: dict[tuple[int, int], int],
    general_notes: str | None,
    heading: str,
    general_label: str,
    subrayados_label: str,
    count_tag: str,
) -> str:
    """Sección 'Notas de lectura' en página aparte: encabezado editorial con
    badge de conteo, la nota general en tarjeta (con la pluma del taller) y los
    subrayados como chip numerado + cita en rojo + comentario opcional (↳)."""
    blocks: list[str] = []
    if general_notes and general_notes.strip():
        # Misma estructura simple que un subrayado: rótulo + texto en naranja
        # (sin tarjeta/pluma, que metían tracking de la fuente display).
        blocks.append(
            "<div class='note-group'>"
            f"<p class='note-grouplabel'>{html.escape(general_label)}</p>"
            f"<p class='note-general'>{html.escape(general_notes.strip())}</p>"
            "</div>"
        )
    items: list[str] = []
    for m in noted_marks:
        n = note_index[(m.start, m.end)]
        # Fragmento completo (sin truncar): el usuario quiere leer todo lo que
        # subrayó, por largo que sea; el quote envuelve las líneas necesarias.
        snippet = " ".join(body[m.start : m.end].split())
        note_txt = (m.note or "").strip()
        note_html = f"<p class='subray__note'>{html.escape(note_txt)}</p>" if note_txt else ""
        items.append(
            "<div class='subray'>"
            f"<span class='subray__n'>{n}</span>"
            "<div class='subray__main'>"
            f"<p class='subray__quote'>“{html.escape(snippet)}”</p>"
            f"{note_html}"
            "</div>"
            "</div>"
        )
    if items:
        blocks.append(
            "<div class='note-group'>"
            f"<p class='note-grouplabel'>{html.escape(subrayados_label)}</p>"
            f"{''.join(items)}"
            "</div>"
        )
    if not blocks:
        return ""
    tag_html = f"<span class='tag'>{html.escape(count_tag)}</span>" if count_tag else ""
    return (
        "<section class='notes'>"
        "<div class='notes-head'>"
        f"<h2>{html.escape(heading)}</h2>"
        "<span class='rule'></span>"
        f"{tag_html}"
        "</div>" + "".join(blocks) + "</section>"
    )


# ── CSS ───────────────────────────────────────────────────────────────────────

# CSS de impresión (WeasyPrint respeta @page, grid, flexbox, oklch, var(), etc.).
# Adaptado del mock de pantalla: sin chrome de "hoja" (la página A4 ES la hoja),
# clamps reemplazados por valores fijos, sin dark theme.
_CSS = """
@page {
  size: A4; margin: 16mm 18mm 18mm 18mm;
  @bottom-left { content: element(colol); vertical-align: top; }
  @bottom-center { content: element(coloc); vertical-align: top; }
  @bottom-right { content: element(color); vertical-align: top; }
}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; }
body {
  font-family: var(--font-serif);
  font-size: 11pt;
  line-height: 1.55;
  color: var(--ink);
}

/* filo de acento arriba (espeja el ::before de la hoja del mock) */
.topbar {
  height: 4px; border-radius: 2px; margin-bottom: 24px;
  background: linear-gradient(90deg, #ffdfd0, #b64c1b 50%, #ffdfd0);
}

/* ── MASTHEAD ── */
.masthead { text-align: center; }
.brand {
  display: inline-flex; align-items: center; gap: 12px;
  font-family: var(--font-mono); font-size: 11px; letter-spacing: 0.34em; text-transform: uppercase;
  color: var(--ink-mute);
}
.brand .ql { display: inline-flex; align-items: center; justify-content: center; }
/* el SVG centrado por caja cae bajo el texto en mayúsculas (centro óptico más
   alto); lo subimos para alinearlo con la baseline visual del wordmark. */
.brand .ql svg { display: block; transform: translateY(-5px); }
.brand__line { display: block; width: 32px; height: 1px; background: var(--line-strong); font-size: 0; line-height: 0; }

.meta {
  display: flex; justify-content: center; margin-top: 22px;
  border-top: 1px solid var(--line-soft); border-bottom: 1px solid var(--line-soft);
}
.meta__cell {
  flex: 1 1 0;
  padding: 11px 14px;
  display: flex; flex-direction: column; gap: 5px; align-items: center; text-align: center;
  border-left: 1px solid var(--line-soft);
}
.meta__cell:first-child { border-left: 0; }
.meta__k { font-family: var(--font-mono); font-size: 9.5px; letter-spacing: 0.2em; text-transform: uppercase; color: var(--ink-faint); }
.meta__v { font-family: var(--font-sans); font-weight: 500; font-size: 11pt; color: var(--ink); }
.meta__v.mono { font-family: var(--font-mono); font-weight: 400; font-size: 10pt; color: var(--ink-soft); }
.meta__v em { font-family: var(--font-display); font-style: italic; font-weight: 400; font-size: 15pt; color: var(--accent-ink); }

.corrida {
  margin-top: 12px; text-align: center;
  font-family: var(--font-mono); font-size: 9.5px; letter-spacing: 0.08em;
  color: var(--ink-faint); word-break: break-word;
}
.corrida b { color: var(--ink-mute); font-weight: 500; }

/* ── TÍTULO ── */
.title-block { text-align: center; margin: 40px 0 28px; }
.kicker {
  font-family: var(--font-mono); font-size: 11px; letter-spacing: 0.28em; text-transform: uppercase;
  color: var(--accent-ink); margin: 0 0 18px;
}
.title {
  font-family: var(--font-display); font-weight: 400;
  font-size: 50px; line-height: 1.05; letter-spacing: -0.02em;
  color: var(--ink); margin: 0;
}
.title em { font-style: italic; color: var(--accent-ink); }

/* divisor ornamental ❦ */
.ornament {
  display: flex; align-items: center; justify-content: center; gap: 16px;
  color: var(--accent); margin: 26px 0;
}
.ornament::before, .ornament::after {
  content: ""; height: 1px; width: 120px;
  background: linear-gradient(90deg, transparent, #c3bdb6);
}
.ornament::after { background: linear-gradient(90deg, #c3bdb6, transparent); }
.ornament span { font-size: 15px; letter-spacing: 0.3em; }

/* ── CUERPO DEL CUENTO ── */
.story {
  font-family: var(--font-serif); font-size: 12pt; line-height: 1.72;
  color: var(--ink); text-align: justify; hyphens: auto; orphans: 3; widows: 3;
}
.story p { margin: 0 0 9pt; }
.story p:last-child { margin-bottom: 0; }
.story .dropcap {
  float: left;
  font-family: var(--font-display); font-weight: 600;
  font-size: 3em; line-height: 0.66;
  margin: 5px 12px 0 0; color: var(--accent-ink);
}
.story mark {
  background: oklch(0.92 0.085 92 / 0.42);
  color: inherit;
  text-decoration: underline 0.6pt solid var(--accent-ink);
  text-underline-offset: 2pt;
  padding: 0 1pt;
}

.end-mark {
  break-before: avoid;
  text-align: center; margin-top: 22px;
  font-family: var(--font-display); font-style: italic; color: var(--accent); font-size: 18pt;
}

/* ── EVALUACIÓN (página final) ── */
.evaluation {
  break-before: page;
  break-inside: avoid;
  background: var(--bg-sunk);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 30px 34px;
}
.eval-head { display: flex; align-items: center; gap: 16px; margin-bottom: 28px; }
.eval-head h2 {
  font-family: var(--font-display); font-weight: 400; font-size: 25pt;
  letter-spacing: -0.01em; color: var(--ink); margin: 0; white-space: nowrap;
}
.eval-head .rule { display: block; flex: 1; height: 1px; background: var(--line); font-size: 0; line-height: 0; }
.eval-head .tag {
  font-family: var(--font-mono); font-size: 9.5px; letter-spacing: 0.18em; text-transform: uppercase;
  color: var(--ink-mute); border: 1px solid var(--line); border-radius: 999px; padding: 5px 11px;
}

.eval-grid { display: flex; align-items: stretch; }
.eval-grid .panel { flex: 1 1 0; min-width: 0; padding: 0 30px; }
.eval-grid .panel:first-child { padding-left: 0; }
.eval-grid .panel:last-child { padding-right: 0; }
.eval-grid .panel + .panel { border-left: 1px solid var(--line-soft); }
.eval-grid.single .panel { padding: 0; }

.panel__title {
  display: flex; align-items: baseline; gap: 8px;
  font-family: var(--font-mono); font-size: 11px; letter-spacing: 0.2em; text-transform: uppercase;
  color: var(--ink-mute); margin-bottom: 18px;
}
.panel__title b { color: var(--accent-ink); font-weight: 500; }

.crit { padding: 8px 0; border-bottom: 1px solid var(--line-soft); }
.crit:last-of-type { border-bottom: 0; }
.crit__head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 7px; }
.crit__name { font-family: var(--font-serif); font-size: 11pt; color: var(--ink-soft); }
.crit__score { font-family: var(--font-display); font-style: italic; font-size: 14pt; color: var(--ink); white-space: nowrap; }
.crit__score small { font-style: normal; font-family: var(--font-mono); font-size: 9pt; color: var(--ink-faint); margin-left: 2px; }
/* medidor discreto: 10 pips. Llenos en tinta (--ink), el del puntaje como
   marcador terracota (--accent). El juez usa la versión "soft" (apagada). */
/* `font-size:0; line-height:0` + `display:block` evitan que WeasyPrint dibuje
   un tick vertical (caja de texto baseline) al inicio de cada pip. */
.pips { display: flex; gap: 4px; margin-top: 7px; font-size: 0; line-height: 0; }
.pips span { display: block; flex: 1; height: 9px; border-radius: 3px; background: var(--line-soft); }
.pips span.on { background: var(--ink); }
.pips span.mark { background: var(--accent); }
.pips.soft span.on { background: var(--ink-mute); }
.pips.soft span.mark { background: var(--accent-ink); opacity: 0.85; }

/* promedios — dos cifras grandes separadas por un hairline vertical */
.verdict {
  display: flex; justify-content: center; align-items: stretch;
  margin-top: 34px; padding-top: 34px; border-top: 1px solid var(--line);
}
.avg {
  flex: 0 1 260px; text-align: center; padding: 4px 40px 0;
  display: flex; flex-direction: column; align-items: center; gap: 8px;
}
.avg + .avg { border-left: 1px solid var(--line); }
.avg__k { font-family: var(--font-mono); font-size: 10px; letter-spacing: 0.26em; text-transform: uppercase; color: var(--ink-faint); }
.avg__v { font-family: var(--font-display); font-weight: 400; font-size: 60px; line-height: 0.85; letter-spacing: -0.02em; color: var(--accent-ink); }
.avg__v small { font-family: var(--font-display); font-style: italic; font-size: 0.34em; color: var(--ink-faint); margin-left: 2px; }
.avg.soft .avg__v { color: var(--ink-soft); }
.avg__sub { font-family: var(--font-mono); font-size: 9.5px; letter-spacing: 0.2em; text-transform: uppercase; color: var(--ink-mute); }

/* ── NOTAS DE LECTURA ── */
.note-ref {
  font-family: var(--font-mono); font-size: 0.6em; vertical-align: super;
  color: var(--accent-ink); margin-left: 1px; font-style: normal;
}
/* página dedicada (no se mezcla con el cuento) */
.notes { break-before: page; }
/* mismo encabezado editorial que la evaluación: título + hairline + badge con
   el conteo (N subrayados · M notas). */
.notes-head { display: flex; align-items: center; gap: 16px; margin-bottom: 26px; }
.notes-head h2 {
  font-family: var(--font-display); font-weight: 400; font-size: 25pt;
  letter-spacing: -0.01em; color: var(--ink); margin: 0; white-space: nowrap;
}
.notes-head .rule { display: block; flex: 1; height: 1px; background: var(--line); font-size: 0; line-height: 0; }
.notes-head .tag {
  font-family: var(--font-mono); font-size: 9.5px; letter-spacing: 0.16em; text-transform: uppercase;
  color: var(--ink-mute); border: 1px solid var(--line); border-radius: 999px; padding: 5px 11px; white-space: nowrap;
}

/* nota general — texto naranja en callout cálido (mismo tratamiento que la
   nota de un subrayado: separa la voz del lector y le da contraste). */
.note-general {
  font-family: var(--font-serif); font-size: 11.5pt; line-height: 1.55;
  color: var(--accent-ink); margin: 0;
  background: var(--accent-fog); border-radius: 8px; padding: 11px 14px;
}

/* subrayados — chip numerado terracota + cita en negro y, si dejó
   comentario, la nota del usuario en naranja con flecha ↳. */
.note-group { margin-bottom: 26px; }
.note-group:last-child { margin-bottom: 0; }
.note-grouplabel {
  font-family: var(--font-mono); font-size: 9.5px; letter-spacing: 0.18em; text-transform: uppercase;
  color: var(--accent-ink); margin: 0 0 14px;
}
.subray { display: flex; gap: 13px; align-items: flex-start; margin-bottom: 18px; break-inside: avoid; }
.subray:last-child { margin-bottom: 0; }
.subray__n {
  flex: none; width: 24px; height: 24px; border-radius: 6px;
  background: var(--accent); color: #fff;
  display: flex; align-items: center; justify-content: center;
  font-family: var(--font-mono); font-size: 11px; font-weight: 500;
}
.subray__main { flex: 1; min-width: 0; }
.subray__quote {
  font-family: var(--font-serif); font-style: italic; font-size: 11.5pt; line-height: 1.55;
  color: var(--ink-soft); margin: 0; padding: 1px 0 1px 13px;
  border-left: 2px solid var(--accent);
}
.subray__note {
  display: flex; gap: 8px; margin: 9px 0 0; padding: 8px 12px;
  background: var(--accent-fog); border-radius: 8px;
  font-family: var(--font-serif); font-size: 10.5pt; line-height: 1.5; color: var(--accent-ink);
}
.subray__note::before { content: "↳"; flex: none; color: var(--accent); font-family: var(--font-mono); }

/* ── COLOFÓN ── */
.colo-l, .colo-c, .colo-r {
  font-family: var(--font-mono); font-size: 8px; letter-spacing: 0.06em; text-transform: uppercase;
  color: var(--ink-faint); white-space: nowrap;
}
.colo-l { position: running(colol); }
.colo-c { position: running(coloc); color: var(--accent-ink); }
.colo-r { position: running(color); }
.colo-l b, .colo-r b { color: var(--ink-mute); font-weight: 500; }
"""


# ── API pública ───────────────────────────────────────────────────────────────


def render_story_pdf(payload: PdfPayload) -> bytes:
    """Construye el HTML final y retorna los bytes del PDF."""
    is_en = payload.locale.startswith("en")

    def L(es: str, en: str) -> str:
        return en if is_en else es

    # Título: capturamos `**Título: X**` del body. Precedencia:
    # document_title real (≠ run_id) > título inline del cuento > slug.
    clean_body, removed, inline_title = _strip_inline_title(payload.story_body)
    if payload.title and payload.title != payload.run_id:
        display_title = payload.title
    else:
        display_title = inline_title or payload.title

    # Re-alineamos marcas por el strip del título y las snapeamos a palabra
    # (las posiciones del editor no calzan 1:1 con el texto plano).
    clean_marks_raw: list[PdfMark] = []
    for m in payload.marks:
        if m.end - removed <= 0:
            continue
        s, e = _snap_to_words(clean_body, max(0, m.start - removed), max(0, m.end - removed))
        if s < e:
            clean_marks_raw.append(PdfMark(start=s, end=e, note=m.note))
    # Resolvemos solapamientos UNA vez (greedy por posición): así la lista
    # numerada y los volados `<sup>` del cuerpo usan exactamente el mismo set —
    # si no, una marca que solapa parcialmente se listaría con un número que no
    # tiene volado en el texto. Dedup por rango incluido (dos marcas pueden
    # snapear a la misma palabra).
    listed_marks: list[PdfMark] = []
    next_start = 0
    for m in sorted(clean_marks_raw, key=lambda m: (m.start, m.end)):
        if m.start < next_start:
            continue  # solapa con una marca ya aceptada (o es duplicado exacto)
        listed_marks.append(m)
        next_start = m.end
    clean_marks = tuple(listed_marks)
    # Cada subrayado se numera por orden de aparición; el número liga el volado
    # del cuento con su entrada en la sección de subrayados.
    note_index = {(m.start, m.end): i for i, m in enumerate(listed_marks, 1)}
    body_html = _render_body_with_marks(clean_body, clean_marks, note_index)

    # Badge del encabezado: "N subrayados · M notas". Las notas suman la nota
    # general (si hay) más los comentarios atados a un subrayado.
    n_marks = len(listed_marks)
    has_general = bool(payload.general_notes and payload.general_notes.strip())
    n_notes = (1 if has_general else 0) + sum(1 for m in listed_marks if (m.note or "").strip())
    tag_parts: list[str] = []
    if n_marks:
        tag_parts.append(
            f"{n_marks} " + (L("subrayado", "highlight") if n_marks == 1 else L("subrayados", "highlights"))
        )
    if n_notes:
        tag_parts.append(f"{n_notes} " + (L("nota", "note") if n_notes == 1 else L("notas", "notes")))
    count_tag = " · ".join(tag_parts)

    notes_html = _notes_section(
        clean_body,
        listed_marks,
        note_index,
        payload.general_notes,
        L("Notas de lectura", "Reading notes"),
        L("Nota general", "General note"),
        L("Subrayados", "Highlights"),
        count_tag,
    )
    word_count = len(clean_body.split())
    date_label = _fmt_date(payload.created_at, payload.locale)
    mode_label = _mode_display(payload.mode_id)

    # ── Masthead: meta strip ──
    meta_html = (
        _meta_cell(L("Fecha", "Date"), date_label)
        + _meta_cell(L("Modo", "Mode"), mode_label, em=True)
        + _meta_cell(L("Modelo", "Model"), payload.model, mono=True)
        + _meta_cell(L("Extensión", "Length"), L(f"{word_count} palabras", f"{word_count} words"))
    )

    # ── Evaluación: dos paneles (humano + juez) + dos promedios ──
    panels: list[str] = []
    avgs: list[str] = []
    if payload.rubric:
        human_rows = "".join(_crit_row(r.label, r.value) for r in payload.rubric)
        panels.append(_panel(L("Rúbrica humana", "Human rubric"), L("lector", "reader"), human_rows))
    judge = payload.judge
    judge_dims: list[PdfRubricRow] = []
    if judge:
        if judge.novelty is not None:
            judge_dims.append(PdfRubricRow(L("Novedad", "Novelty"), judge.novelty))
        if judge.sensicality is not None:
            judge_dims.append(PdfRubricRow(L("Sensatez", "Sensicality"), judge.sensicality))
        if judge.pragmaticality is not None:
            judge_dims.append(PdfRubricRow(L("Pragmaticidad", "Pragmaticality"), judge.pragmaticality))
    if judge_dims:
        judge_rows = "".join(_crit_row(r.label, r.value, judge=True) for r in judge_dims)
        panels.append(_panel(L("LLM juez", "LLM judge"), L("automático", "automatic"), judge_rows))

    if payload.rubric_average is not None:
        avgs.append(_avg(payload.rubric_average, L("Rúbrica humana", "Human rubric"), L("Promedio", "Average")))
    judge_avg = judge.average if judge and judge.average is not None else None
    if judge_avg is None and judge_dims:
        judge_avg = sum(r.value for r in judge_dims) / len(judge_dims)
    if judge_avg is not None:
        avgs.append(_avg(judge_avg, L("LLM juez", "LLM judge"), L("Promedio", "Average"), soft=True))

    eval_html = ""
    if panels:
        grid_cls = "eval-grid" if len(panels) == 2 else "eval-grid single"
        tag_html = (
            f"<span class='tag'>{html.escape(L('Doble juicio', 'Double judgment'))}</span>" if len(panels) == 2 else ""
        )
        verdict_html = ""
        if avgs:
            verdict_html = "<div class='verdict'>" + "".join(avgs) + "</div>"
        eval_html = (
            "<section class='evaluation'>"
            "<div class='eval-head'>"
            f"<h2>{html.escape(L('Evaluación', 'Evaluation'))}</h2>"
            "<span class='rule'></span>"
            f"{tag_html}"
            "</div>"
            f"<div class='{grid_cls}'>{''.join(panels)}</div>"
            f"{verdict_html}"
            "</section>"
        )

    # ── Colofón ──
    short_id = "-".join(payload.run_id.split("-")[:2]) if payload.run_id else ""
    colo_mode = f"<b>{html.escape(L('Modo', 'Mode'))}</b> {html.escape(mode_label)}" if mode_label else ""
    colo_model = f" · <b>{html.escape(payload.model)}</b>" if payload.model else ""
    colophon_html = (
        f"<span class='colo-l'><b>№</b> {html.escape(short_id)}</span>"
        f"<span class='colo-c'>❡ {html.escape(L('Taller de Cuentos', 'Story Workshop'))} · {_year_roman(payload.created_at)}</span>"
        f"<span class='colo-r'>{colo_mode}{colo_model}</span>"
    )

    full_css = _fonts_css() + _TOKENS_CSS + _CSS

    html_doc = f"""<!doctype html>
<html lang="{html.escape(payload.locale)}">
<head>
  <meta charset="utf-8" />
  <title>{html.escape(display_title)}</title>
  <style>{full_css}</style>
</head>
<body>
  <article>
    <div class="topbar"></div>
    <header class="masthead">
      <div class="brand">
        <span class="brand__line"></span>
        <span class="ql">{_MARK_SVG}</span>
        {html.escape(L("Taller de Cuentos", "Story Workshop"))}
        <span class="brand__line"></span>
      </div>
      <div class="meta">{meta_html}</div>
      <p class="corrida"><b>{html.escape(L("Corrida", "Run"))}</b> · {html.escape(payload.run_id)}</p>
    </header>

    <div class="title-block">
      <p class="kicker">{html.escape(L("Un cuento", "A short story"))}</p>
      <h1 class="title">{html.escape(display_title)}</h1>
    </div>

    <div class="ornament"><span>❦</span></div>

    <div class="story">{body_html}</div>
    <div class="end-mark">❦</div>

    {notes_html}
    {eval_html}
    {colophon_html}
  </article>
</body>
</html>
"""

    rendered = HTML(string=html_doc).write_pdf()
    # Fail-fast: weasyprint siempre devuelve bytes o raisea. Si vuelve None
    # es un fallo silencioso del render — preferimos romper antes que servir
    # un PDF de 0 bytes que confunde al cliente.
    if rendered is None:
        raise RuntimeError("weasyprint write_pdf() devolvio None — render fallo silenciosamente")
    return bytes(rendered)


def build_filename(title: str | None, run_id: str) -> str:
    base = (title or run_id).strip() or run_id
    # Normaliza a ASCII-slug simple.
    import re
    import unicodedata

    norm = unicodedata.normalize("NFKD", base).encode("ascii", "ignore").decode("ascii")
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", norm).strip("-").lower()[:60]
    return f"{slug or 'cuento'}.pdf"

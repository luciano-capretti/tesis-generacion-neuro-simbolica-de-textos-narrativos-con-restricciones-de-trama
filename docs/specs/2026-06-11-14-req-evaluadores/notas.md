# Notas de implementación

Hallazgos y decisiones durante IMPLEMENT (ver [spec](./spec.md) / [plan](./plan.md)).

## N1 · `reqv2.css` ausente → traducción al DS v2

El handoff referencia `reqv2.css` pero no está en el repo. Como se acordó (spec, supuesto 1), se
tradujo la **estructura/intención** del prototipo al design system v2 existente (tokens de
`index.css`, escala de Tailwind), sin pixel-match. La ficha activa reusa el lenguaje de `AoisStep`
(`border-ink` + barra `before:bg-accent`).

## N2 · `ModeCards` compartido, patrón `FlowCard`

Un solo componente para Req (5 fichas) y Ev (2). Cada ficha es `div[role=radio] aria-checked`
(no `<button>` nativo), con Enter/Space → select, igual que `FlowCard`. El grid de columnas lo
pasa el consumidor por `className`. Nombre/tagline salen del split de `req.modeNames.${id}`
("Nombre · Tagline"); fallback si no hay "·": todo el string es el nombre y la tagline se omite.
Eyebrow nuevo: `req.modeCard.eyebrow` ("Modo {{n}}" / "Mode {{n}}").

## N3 · `TemperatureDial` con `<input type=range>` nativo

Range nativo coloreado con `accent-[var(--accent)]` (theme-aware: `--accent → --color-accent`,
que el bloque dark redefine). Accesible (label asociado, `aria-valuetext`), valor en vivo en el
label y polos rotulados (`req.fields.temperatureMin/Max`). Preserva el binding `temperature`
(number) y el guard `Number.isFinite(next) ? next : fallback`. Se descartó un track/thumb custom
cross-browser por simplicidad y coherencia con el DS.

## N4 · Sin regresiones

`ConfigStep` (Req) sacó el `SelectDropdown` de modo y el `<input type=number>` de temperatura;
`model`/`judge`/`genMethod`/`strategy` y la descripción larga del modo quedan igual. `ModoStep`
(Ev) sacó el `SegmentedToggle`. Ninguno de esos dos componentes se borró (siguen en uso en otros
lados). Sin cambios de backend, payload ni schemas. Verificado en vivo: selección de modo (5/2),
dial, dark mode, secciones por modo intactas.

# Subrayado · Sistema de diseño "Margen"

Margen es el estilo visual de Subrayado: editorial y claro, como leer en papel con un resaltador en la mano. El resaltador amarillo es el único acento de la marca; todo lo demás es papel y tinta.

Este documento describe los tokens y los estilos base. Las pantallas (landing, sala, glosario, resumen) se pasan a este sistema en etapas posteriores.

## Dónde vive

| Qué | Archivo |
| --- | --- |
| Tokens de Tailwind (`@theme`) y componentes base | `src/app/globals.css` |
| Tokens para estilos en línea y overlays del PDF | `src/styles/tokens.ts` |
| Carga de fuentes (`next/font`) | `src/app/layout.tsx` |

Si cambiás un color, cambialo en `globals.css` y en `tokens.ts`.

## Principios

1. **Papel primero.** El fondo es papel cálido (`paper`), la página del PDF es blanca (`sheet`). Nada de gradientes de fondo ni tarjetas con sombra pesada.
2. **Un solo resaltador.** El amarillo (`marker`) marca lo importante: el subrayado, la palabra del logo, la acción principal secundaria (Entrar). No se usa como fondo de secciones.
3. **Subrayados anónimos.** Todos los subrayados de la sala usan el mismo color y no muestran quién los hizo. Lo colectivo es lo que se ve; no hay colores por lector ni nombres sobre el texto.
4. **Serif para leer, sans para usar.** Títulos y texto del libro en Newsreader; interfaz en Geist; datos cortos (PIN, páginas, etiquetas) en Geist Mono.
5. **Pocas formas.** Botones en píldora, controles con radio de 12 px, tarjetas de 10 px, la hoja del PDF casi recta (6 px).

## Color

| Token | Hex | Uso |
| --- | --- | --- |
| `paper` | `#FAFAF8` | Fondo general |
| `paper-deep` | `#F1EFE8` | Fondo del área de lectura, hover de botones fantasma |
| `sheet` | `#FFFFFF` | Página del PDF, tarjetas, campos |
| `ink` | `#17150F` | Texto principal, botón principal |
| `ink-soft` | `#3A372F` | Texto de lectura secundario, hover del botón principal |
| `muted` | `#5E5A50` | Texto de apoyo, placeholders |
| `faint` | `#B8B2A3` | Solo separadores y detalles decorativos (no texto) |
| `line` / `line-soft` | `#E3DDD0` / `#ECE7DC` | Bordes y divisores |
| `marker` | `#FFE066` | El resaltador |
| `marker-edge` | `#C9A500` | Borde inferior del subrayado |
| `marker-soft` / `marker-ink` | `#FFF1B8` / `#7A4B00` | Avisos suaves ("Cierra en 3 días") |
| `gloss` / `gloss-soft` | `#2F5BEA` / `#E8EDFD` | Palabras del glosario, foco del teclado |
| `live` | `#2F8F5B` | Punto de "en vivo" (no texto) |
| `danger` / `danger-soft` | `#B4381C` / `#FBE7E1` | Errores |

Contraste revisado (WCAG AA, texto normal 4.5:1): `muted` sobre `paper` 6.6:1, `ink` sobre `marker` 14:1, `marker-ink` sobre `marker-soft` 6.5:1, `gloss` sobre blanco 5.5:1, `danger` sobre `danger-soft` 5.0:1. `faint` (2:1) y `live` (3.9:1) no se usan para texto.

En Tailwind cada token es una utilidad: `bg-paper`, `text-ink`, `text-muted`, `border-line`, `bg-marker`, `text-gloss`.

## Tipografía

| Rol | Fuente | Utilidad |
| --- | --- | --- |
| Títulos, texto del libro | Newsreader (con itálica y eje óptico) | `font-serif` |
| Interfaz | Geist | `font-sans` |
| PIN, páginas, etiquetas | Geist Mono | `font-mono` |

Escala:

| Token | Tamaño | Uso |
| --- | --- | --- |
| `text-display` | 88 px, interlineado 0.98 | Título del hero |
| `text-title` | 44 px, interlineado 1.05 | Títulos de sección |
| `text-reading` | 19 px, interlineado 1.75 | Texto de lectura |
| `text-base` / `text-sm` | 16 / 14 px | Interfaz |

El título del hero puede llevar una palabra en itálica con `.mark`: "Leé en grupo. *Subrayá* en vivo."

## Espaciado, radios y sombras

- Espaciado: la escala de Tailwind (múltiplos de 4 px). Secciones de la landing separadas por 88 a 104 px; tarjetas con 16 a 24 px de padding.
- Radios: `rounded-sheet` (6 px), `rounded-card` (10 px), `rounded-control` (12 px), `rounded-full` para botones y chips.
- Sombras: `shadow-sheet` para la página del PDF, `shadow-float` para tarjetas y menús flotantes.

## Componentes base

Clases CSS en `globals.css`, combinables con utilidades de Tailwind.

| Clase | Qué es |
| --- | --- |
| `btn` + `btn-primary` | Acción principal (tinta). "Crear sala", "Resumen IA" |
| `btn` + `btn-marker` | Acción con resaltador. "Entrar", "Subrayar" |
| `btn` + `btn-ghost` | Acción secundaria con borde. "ES · EN" |
| `field`, `field-pin` | Campo de texto; `field-pin` para el PIN en mono y mayúsculas |
| `card` | Tarjeta blanca con borde y sombra suave |
| `sheet` | La hoja del PDF |
| `chip`, `chip-marker` | Etiquetas; `chip-marker` para avisos de fecha |
| `eyebrow` | Etiqueta mono en mayúsculas ("CAPÍTULO 3 · PÁG. 42") |
| `mark` | Trazo de resaltador detrás de una palabra (logo, títulos) |
| `hl-underline`, `hl-glossary` | Subrayado y palabra del glosario en el lector |

Ejemplo:

```tsx
<form className="flex gap-2">
  <label htmlFor="pin" className="sr-only">PIN</label>
  <input id="pin" className="field field-pin" placeholder="DUN3MHL8" />
  <button className="btn btn-marker">Entrar</button>
</form>
```

Todos los botones tienen 44 px de alto como mínimo y un foco visible en `gloss`.

## Movimiento

- Entrada de bloques: `animate-fade-up` (ya existente).
- La fila de portadas de la landing se desplaza sola, se frena con el mouse y queda quieta si el sistema pide menos movimiento (`prefers-reduced-motion`).

## Próximas etapas

1. Landing: hero centrado, vista de una sala, fila de portadas y las cuatro funciones.
2. Sala: barra superior en papel, hoja del PDF con `sheet`, menú de selección flotante, panel de glosario y resumen.
3. Reemplazar los colores en línea de `PdfViewer` por `highlightStyles` de `src/styles/tokens.ts`.

Referencia visual: el lienzo "Rediseño Subrayado", dirección A · Margen.

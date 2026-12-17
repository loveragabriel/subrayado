/**
 * Margen design system tokens for code that can't use Tailwind classes
 * (inline styles, canvas overlays such as the PDF highlight layer).
 * Keep in sync with the @theme block in app/globals.css.
 * Guide: docs/DESIGN.md
 */
export const colors = {
  paper: '#fafaf8',
  paperDeep: '#f1efe8',
  sheet: '#ffffff',
  ink: '#17150f',
  inkSoft: '#3a372f',
  muted: '#5e5a50',
  faint: '#b8b2a3',
  line: '#e3ddd0',
  lineSoft: '#ece7dc',
  marker: '#ffe066',
  markerEdge: '#c9a500',
  markerSoft: '#fff1b8',
  markerInk: '#7a4b00',
  gloss: '#2f5bea',
  glossSoft: '#e8edfd',
  live: '#2f8f5b',
  danger: '#b4381c',
  dangerSoft: '#fbe7e1',
} as const

/** Highlight overlays in the reader. Everyone's highlights share one color. */
export const highlightStyles = {
  underline: {
    background: 'rgba(255, 224, 102, 0.6)',
    borderBottom: `2px solid ${colors.markerEdge}`,
  },
  glossary: {
    background: 'rgba(47, 91, 234, 0.10)',
    borderBottom: `3px solid ${colors.gloss}`,
  },
} as const

export const fonts = {
  sans: 'var(--font-geist-sans)',
  serif: 'var(--font-newsreader)',
  mono: 'var(--font-geist-mono)',
} as const

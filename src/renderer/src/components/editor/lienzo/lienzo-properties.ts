// NeXus canvas: the hand-edit properties, grouped as the owner's reference panel shows them.

export type LienzoPropertyKind = 'color' | 'length' | 'choice' | 'number' | 'text'

export type LienzoProperty = {
  name: string
  kind: LienzoPropertyKind
  /** Quick values offered under the field's chevron. */
  presets: readonly string[]
}

const LENGTHS = ['0px', '4px', '8px', '12px', '16px', '24px', '32px', '48px', '64px']
const RADII = ['0px', '4px', '8px', '12px', '16px', '24px', '9999px']
const SIZES = ['auto', '100%', 'fit-content', 'min-content', 'max-content', '50%']

export const LIENZO_PROPERTY_GROUPS: readonly (readonly LienzoProperty[])[] = [
  [
    { name: 'background-color', kind: 'color', presets: ['transparent', '#ffffff', '#000000'] },
    { name: 'border-color', kind: 'color', presets: ['transparent', 'currentColor'] },
    { name: 'border-width', kind: 'length', presets: ['0px', '1px', '2px', '3px', '4px'] },
    {
      name: 'border-style',
      kind: 'choice',
      presets: ['none', 'solid', 'dashed', 'dotted', 'double']
    },
    { name: 'border-radius', kind: 'length', presets: RADII },
    { name: 'opacity', kind: 'number', presets: ['1', '0.9', '0.75', '0.5', '0.25', '0'] }
  ],
  [
    { name: 'margin', kind: 'length', presets: ['0px', 'auto', ...LENGTHS.slice(1)] },
    { name: 'padding', kind: 'length', presets: LENGTHS },
    { name: 'gap', kind: 'length', presets: LENGTHS }
  ],
  [
    {
      name: 'display',
      kind: 'choice',
      presets: ['block', 'flex', 'grid', 'inline', 'inline-block', 'inline-flex', 'none']
    },
    {
      name: 'flex-direction',
      kind: 'choice',
      presets: ['row', 'row-reverse', 'column', 'column-reverse']
    },
    { name: 'flex-wrap', kind: 'choice', presets: ['nowrap', 'wrap', 'wrap-reverse'] },
    {
      name: 'justify-content',
      kind: 'choice',
      presets: ['flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly']
    },
    {
      name: 'align-items',
      kind: 'choice',
      presets: ['stretch', 'flex-start', 'center', 'flex-end', 'baseline']
    }
  ],
  [
    { name: 'width', kind: 'length', presets: SIZES },
    { name: 'height', kind: 'length', presets: SIZES }
  ],
  [
    {
      name: 'position',
      kind: 'choice',
      presets: ['static', 'relative', 'absolute', 'fixed', 'sticky']
    }
  ],
  [
    { name: 'color', kind: 'color', presets: ['#000000', '#ffffff', 'currentColor'] },
    {
      name: 'font-size',
      kind: 'length',
      presets: ['12px', '14px', '16px', '18px', '24px', '32px', '48px', '64px']
    },
    {
      name: 'font-weight',
      kind: 'choice',
      presets: ['300', '400', '500', '600', '700', '800', '900']
    },
    { name: 'text-align', kind: 'choice', presets: ['left', 'center', 'right', 'justify'] }
  ]
]

export const LIENZO_PROPERTY_NAMES: readonly string[] = LIENZO_PROPERTY_GROUPS.flat().map(
  (property) => property.name
)

/** A computed `rgb()`/`rgba()` as `#rrggbb`, for the color swatch; null when it isn't one. */
export function lienzoColorHex(value: string): string | null {
  const match = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(value.trim())
  if (!match) {
    return /^#[0-9a-f]{6}$/i.test(value.trim()) ? value.trim() : null
  }
  return `#${[match[1], match[2], match[3]]
    .map((part) => Number(part).toString(16).padStart(2, '0'))
    .join('')}`
}

/** Whether a color is see-through, so the swatch shows a checkerboard. */
export function lienzoColorIsClear(value: string): boolean {
  const trimmed = value.trim()
  return trimmed === 'transparent' || /rgba\([^)]*[,/]\s*0\s*\)$/i.test(trimmed)
}

/** A computed value as a person writes it: hex colors, `transparent`, lengths without long decimals. */
export function lienzoDisplayValue(property: LienzoProperty, value: string): string {
  const trimmed = value.trim()
  if (property.kind === 'color') {
    if (lienzoColorIsClear(trimmed)) {
      return 'transparent'
    }
    const opaque = /^rgb\(/i.test(trimmed) || /rgba\([^)]*[,/]\s*1\s*\)$/i.test(trimmed)
    return opaque ? (lienzoColorHex(trimmed) ?? trimmed) : trimmed
  }
  return trimmed.replace(/(\d+\.\d)\d+/g, '$1').replace(/\.0(?=px|\b)/g, '')
}

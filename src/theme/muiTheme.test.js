/**
 * O tema do MUI (só a aba Métricas do admin o usa, no DatePicker) segue os
 * tokens do design system nos dois modos. Estes testes fixam o comportamento
 * atual, inclusive três pares abaixo do AA, marcados como lacuna (#72).
 */
import { describe, it, expect } from 'vitest'
import { createMuiTheme } from './muiTheme'
import createMuiThemePadrao from './muiTheme'
import { getColors, font, radius } from './tokens'

/** Razão de contraste WCAG 2.x entre duas cores hex (`#rgb` ou `#rrggbb`). */
function contraste(a, b) {
  const longo = hex => (hex.length === 4 ? `#${[...hex.slice(1)].map(c => c + c).join('')}` : hex)
  const luminancia = hex => {
    const h = longo(hex)
    const [r, g, bl] = [1, 3, 5]
      .map(i => parseInt(h.slice(i, i + 2), 16) / 255)
      .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x)
  return (claro + 0.05) / (escuro + 0.05)
}

const AA = 4.5
const MODOS = ['light', 'dark']

describe('createMuiTheme', () => {
  it('sem argumento é o modo claro, e o export padrão é a mesma função', () => {
    expect(createMuiTheme().palette.mode).toBe('light')
    expect(createMuiThemePadrao).toBe(createMuiTheme)
  })

  it.each(MODOS)('modo %s: a paleta sai dos tokens do mesmo modo', modo => {
    const c = getColors(modo)
    const p = createMuiTheme(modo).palette
    expect(p.mode).toBe(modo)
    expect(p.primary.main).toBe(c.brand[500])
    expect(p.primary.dark).toBe(c.brand[700])
    expect(p.primary.light).toBe(c.brand[300])
    expect(p.secondary.main).toBe(c.mint[500])
    expect(p.success.main).toBe(c.success)
    expect(p.error.main).toBe(c.danger)
    expect(p.warning.main).toBe(c.sun[600])
    expect(p.info.main).toBe(c.info)
    expect(p.text.primary).toBe(c.ink[900])
    expect(p.text.secondary).toBe(c.ink[500])
    expect(p.divider).toBe(c.line)
    expect(p.background.default).toBe(c.bg)
    expect(p.background.paper).toBe(c.surface)
  })

  it('claro e escuro dão paletas diferentes (controle negativo)', () => {
    const claro = createMuiTheme('light').palette
    const escuro = createMuiTheme('dark').palette
    expect(escuro.background.paper).not.toBe(claro.background.paper)
    expect(escuro.text.primary).not.toBe(claro.text.primary)
  })

  it('tipografia e forma seguem o design system', () => {
    const t = createMuiTheme('light')
    expect(t.typography.fontFamily).toBe(font.body)
    expect(t.typography.button.textTransform).toBe('none')
    expect(t.typography.h1.fontFamily).toBe(font.display)
    expect(t.shape.borderRadius).toBe(radius.md)
  })

  it('o tooltip inverte no escuro: fundo claro do tema, texto escuro', () => {
    const tip = m => createMuiTheme(m).components.MuiTooltip.styleOverrides.tooltip
    expect(tip('light').backgroundColor).toBe(getColors('light').ink[900])
    expect(tip('light').color).toBe('#fff')
    expect(tip('dark').backgroundColor).toBe(getColors('dark').surface2)
    expect(tip('dark').color).toBe(getColors('dark').ink[900])
  })
})

describe('contraste do tema do MUI', () => {
  it.each(MODOS)('modo %s: texto branco sobre primary passa no AA (dia selecionado)', modo => {
    const p = createMuiTheme(modo).palette
    expect(contraste(p.primary.contrastText, p.primary.main)).toBeGreaterThanOrEqual(AA)
  })

  it.each(MODOS)('modo %s: textos do tema sobre o papel passam no AA', modo => {
    const p = createMuiTheme(modo).palette
    for (const cor of [
      p.text.primary,
      p.text.secondary,
      p.error.main,
      p.info.main,
      p.success.main,
    ]) {
      expect(contraste(cor, p.background.paper)).toBeGreaterThanOrEqual(AA)
    }
  })

  // Lacunas conhecidas (#72): fixadas como estão, para o conserto aparecer no diff.
  it('lacuna #72: branco sobre secondary fica abaixo do AA nos dois modos', () => {
    for (const modo of MODOS) {
      const p = createMuiTheme(modo).palette
      expect(contraste(p.secondary.contrastText, p.secondary.main)).toBeLessThan(AA)
    }
  })

  it('lacuna #72: primary como texto sobre o papel fica abaixo do AA no escuro', () => {
    const escuro = createMuiTheme('dark').palette
    const claro = createMuiTheme('light').palette
    expect(contraste(escuro.primary.main, escuro.background.paper)).toBeLessThan(AA)
    expect(contraste(claro.primary.main, claro.background.paper)).toBeGreaterThanOrEqual(AA)
  })

  it('lacuna #72: warning como texto sobre o papel fica abaixo do AA no claro', () => {
    const claro = createMuiTheme('light').palette
    expect(contraste(claro.warning.main, claro.background.paper)).toBeLessThan(AA)
  })
})

/**
 * Tokens de cor: o espelho em JS bate com o CSS, e o texto que o aluno lê tem
 * contraste.
 *
 * `tokens.js` diz no topo que é "espelho em JS dos tokens de global.css" e que
 * precisa ficar "em sincronia". Nada conferia isso: uma cor trocada só no CSS
 * deixava o MUI do admin e os gráficos com outra cor, sem erro nenhum. A
 * primeira metade deste arquivo trava essa sincronia.
 *
 * A segunda metade mede o contraste WCAG 2.x dos pares texto/fundo que as
 * classes de global.css de fato usam, lendo os valores **do CSS**, que é o que
 * chega à tela. O público inclui participantes com Síndrome de Down, em que
 * baixa acuidade visual é comum: contraste não é detalhe aqui.
 *
 * Os pares que hoje ficam abaixo do AA (4,5:1 para texto normal) estão
 * fixados como LACUNA CONHECIDA, com o valor de hoje. Não foram corrigidos
 * porque trocar cor muda o que o aluno vê (gatilho 1 da ADR 0005): é decisão
 * do Matheus, registrada na issue com o rótulo `lacuna`. Quando a cor for
 * corrigida, o teste da lacuna falha de propósito e deve passar para a lista
 * dos pares que cumprem o AA.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  chartPalette,
  colors,
  darkChartPalette,
  darkColors,
  darkShadow,
  getChartPalette,
  getColors,
  getShadow,
  shadow,
} from './tokens'

const CSS = fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), '../styles/global.css'),
  'utf8'
)

/** Custom properties `--a2l-*` com valor hex de um bloco do CSS. */
function variaveisDoBloco(seletor) {
  const inicio = CSS.indexOf(`${seletor} {`)
  if (inicio === -1) throw new Error(`bloco ${seletor} não encontrado em global.css`)
  const fim = CSS.indexOf('}', inicio)
  const vars = {}
  for (const m of CSS.slice(inicio, fim).matchAll(/--a2l-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\b/g)) {
    vars[m[1]] = m[2].toLowerCase()
  }
  return vars
}

const CSS_CLARO = variaveisDoBloco(':root')
// O bloco escuro só redefine o que muda; o resto herda do :root.
const CSS_ESCURO = { ...CSS_CLARO, ...variaveisDoBloco(":root[data-theme='dark']") }

/** `{ brand: { 50: '#..' }, lineSoft: '#..' }` → `{ 'brand-50': '#..', 'line-soft': '#..' }` */
function achatarParaNomesDoCss(paleta) {
  const kebab = s => s.replace(/([a-z])([A-Z0-9])/g, '$1-$2').toLowerCase()
  const saida = {}
  for (const [chave, valor] of Object.entries(paleta)) {
    if (typeof valor === 'string') saida[kebab(chave)] = valor.toLowerCase()
    else
      for (const [tom, hex] of Object.entries(valor))
        saida[`${kebab(chave)}-${tom}`] = hex.toLowerCase()
  }
  return saida
}

/** Razão de contraste WCAG 2.x entre duas cores hex `#rrggbb`. */
function contraste(a, b) {
  const luminancia = hex => {
    const [r, g, bl] = [1, 3, 5]
      .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x)
  return (claro + 0.05) / (escuro + 0.05)
}

const AA_TEXTO_NORMAL = 4.5

describe('a função de contraste (o instrumento antes da medida)', () => {
  test('preto no branco é 21:1 e cor sobre si mesma é 1:1', () => {
    expect(contraste('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contraste('#6c5ce7', '#6c5ce7')).toBeCloseTo(1, 5)
  })

  test('é simétrica', () => {
    expect(contraste('#333b54', '#f2f3fb')).toBeCloseTo(contraste('#f2f3fb', '#333b54'), 10)
  })

  test('bate com um valor de referência conhecido (#777 no branco ≈ 4,48)', () => {
    expect(contraste('#777777', '#ffffff')).toBeCloseTo(4.48, 2)
  })
})

describe('tokens.js espelha global.css', () => {
  test('o CSS tem as variáveis que o teste espera ler', () => {
    // Se o parser parar de achar o bloco, os testes abaixo passariam vazios.
    expect(Object.keys(CSS_CLARO).length).toBeGreaterThanOrEqual(40)
    expect(Object.keys(variaveisDoBloco(":root[data-theme='dark']")).length).toBeGreaterThanOrEqual(
      40
    )
  })

  test.each([
    ['claro', colors, CSS_CLARO],
    ['escuro', darkColors, CSS_ESCURO],
  ])('modo %s: cada cor de tokens.js é igual à variável --a2l-* do CSS', (_modo, paleta, css) => {
    const js = achatarParaNomesDoCss(paleta)
    // 35 cores hoje. Se uma entrar ou sair, este número muda junto, de propósito.
    expect(Object.keys(js).length).toBe(35)
    for (const [nome, hex] of Object.entries(js)) {
      expect({ nome, hex: css[nome] }).toEqual({ nome, hex })
    }
  })

  test('as duas paletas têm exatamente as mesmas chaves', () => {
    expect(Object.keys(achatarParaNomesDoCss(darkColors)).sort()).toEqual(
      Object.keys(achatarParaNomesDoCss(colors)).sort()
    )
  })
})

describe('seletores de modo', () => {
  test("'dark' devolve as variantes escuras", () => {
    expect(getColors('dark')).toBe(darkColors)
    expect(getChartPalette('dark')).toBe(darkChartPalette)
    expect(getShadow('dark')).toBe(darkShadow)
  })

  test.each([['light'], [undefined], [null], [''], ['DARK'], ['escuro']])(
    'qualquer outro valor (%s) cai no claro',
    modo => {
      // Comparação exata com 'dark': caixa diferente ou valor inesperado vira
      // claro, nunca erro. É o comportamento de hoje, fixado.
      expect(getColors(modo)).toBe(colors)
      expect(getChartPalette(modo)).toBe(chartPalette)
      expect(getShadow(modo)).toBe(shadow)
    }
  )
})

describe('paletas de gráfico', () => {
  test.each([
    ['clara', chartPalette],
    ['escura', darkChartPalette],
  ])('a paleta %s tem 8 cores hex distintas', (_nome, paleta) => {
    expect(paleta).toHaveLength(8)
    expect(new Set(paleta.map(c => c.toLowerCase())).size).toBe(8)
    for (const cor of paleta) expect(cor).toMatch(/^#[0-9a-fA-F]{6}$/)
  })
})

// Pares texto/fundo usados pelas classes de global.css (fonte entre parênteses).
const PARES_QUE_CUMPREM_AA = [
  ['ink-800', 'bg', 'body: texto padrão da página'],
  ['ink-900', 'surface', 'títulos em card'],
  ['ink-700', 'surface', 'texto em card'],
  ['ink-600', 'surface', 'texto secundário em card'],
  ['ink-600', 'surface-2', '.a2l-badge--neutral'],
  ['ink-500', 'surface', 'legendas em card (.a2l-hint, .a2l-stat__label…)'],
  ['brand-700', 'brand-50', '.a2l-badge--brand'],
  ['alert-error-fg', 'danger-bg', '.a2l-alert--error'],
  ['alert-success-fg', 'success-bg', '.a2l-alert--success'],
  ['alert-warning-fg', 'warning-bg', '.a2l-alert--warning'],
  ['alert-info-fg', 'info-bg', '.a2l-alert--info'],
  ['danger', 'surface', 'mensagem de erro de campo'],
  // Corrigidos na #22 (estavam abaixo do AA no claro e/ou no escuro):
  ['success', 'success-bg', '.a2l-badge--success — "Correta: N" no relatório do aluno'],
  ['success', 'surface', 'Stat de acertos em card'],
  ['sun-700', 'sun-50', '.a2l-badge--sun, .a2l-icon-chip--sun'],
  ['danger', 'danger-bg', '.a2l-badge--danger, .a2l-icon-chip--danger'],
  ['ink-500', 'surface-2', 'legenda sobre superfície secundária'],
  ['ink-500', 'bg', 'legenda direto no fundo da página'],
  ['ink-400', 'surface', '.a2l-label__opt, placeholder de campo, .a2l-stat__foot'],
  ['ink-400', 'surface-2', 'placeholder sobre superfície secundária'],
  ['ink-400', 'bg', 'ink-400 direto no fundo da página'],
]

describe('contraste: pares que cumprem o AA nos dois modos', () => {
  test.each([
    ['claro', () => CSS_CLARO],
    ['escuro', () => CSS_ESCURO],
  ])('modo %s: a escala ink continua em ordem (400 < 500 < 600 em contraste)', (_modo, css) => {
    // Escurecer o ink-400 para o AA não pode deixá-lo mais forte que o ink-500:
    // os dois são usados como "texto mais fraco" e "texto fraco", nessa ordem.
    const sobre = cor => contraste(css()[cor], css().surface)
    expect(sobre('ink-400')).toBeLessThan(sobre('ink-500'))
    expect(sobre('ink-500')).toBeLessThan(sobre('ink-600'))
  })

  test.each(PARES_QUE_CUMPREM_AA)('%s sobre %s (%s)', (texto, fundo) => {
    for (const css of [CSS_CLARO, CSS_ESCURO]) {
      expect(css[texto]).toBeDefined()
      expect(css[fundo]).toBeDefined()
      expect(contraste(css[texto], css[fundo])).toBeGreaterThanOrEqual(AA_TEXTO_NORMAL)
    }
  })

  test('mint-700 sobre mint-50 (.a2l-badge--mint) cumpre o AA nos dois modos', () => {
    expect(contraste(CSS_CLARO['mint-700'], CSS_CLARO['mint-50'])).toBeGreaterThanOrEqual(
      AA_TEXTO_NORMAL
    )
    expect(contraste(CSS_ESCURO['mint-700'], CSS_ESCURO['mint-50'])).toBeGreaterThanOrEqual(
      AA_TEXTO_NORMAL
    )
  })
})

/**
 * LACUNA CONHECIDA — o que ainda fica abaixo do AA (4,5:1) depois da #22.
 * Os sete pares de texto da issue foram corrigidos escurecendo (claro) ou
 * clareando (escuro) só o token de texto, e estão em PARES_QUE_CUMPREM_AA.
 * O botão primário não é token de texto (o texto é branco): o conserto mexe
 * no fundo do botão e é tratado à parte.
 */
describe('LACUNA: contraste abaixo do AA (fixado, não corrigido)', () => {
  test('modo escuro: texto branco do botão primário sobre brand-500 ≈ 4,02', () => {
    // .a2l-btn usa --btn-fg: #fff sobre --a2l-brand-500, em 15px/700: não é
    // "texto grande" no WCAG (≥ 18,66px negrito), então vale 4,5. No claro passa.
    expect(contraste('#ffffff', CSS_CLARO['brand-500'])).toBeGreaterThanOrEqual(AA_TEXTO_NORMAL)
    const escuro = contraste('#ffffff', CSS_ESCURO['brand-500'])
    expect(escuro).toBeCloseTo(4.02, 2)
    expect(escuro).toBeLessThan(AA_TEXTO_NORMAL)
  })
})

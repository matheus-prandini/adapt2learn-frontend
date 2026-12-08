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
 * Os pares que ficavam abaixo do AA (4,5:1 para texto normal) foram fixados
 * como lacuna nas issues #22 (tokens de texto) e #24 (texto branco dos
 * botões com gradiente), e corrigidos por decisão do Matheus. Trocar cor muda
 * o que o aluno vê (gatilho 1 da ADR 0005). Par novo abaixo do AA volta a ser
 * lacuna fixada com o valor de hoje, com issue `lacuna`, até a decisão.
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

/** Corpo do primeiro bloco `seletor {` de global.css (seletor exato). */
function corpoDaRegra(seletor) {
  const inicio = CSS.indexOf(`\n${seletor} {`)
  if (inicio === -1) throw new Error(`regra ${seletor} não encontrada em global.css`)
  return CSS.slice(inicio, CSS.indexOf('}', inicio))
}

/** Hex de um ponto do gradiente: literal, ou var(--a2l-*) resolvida no modo. */
function resolverCor(valor, css) {
  const v = valor.trim().toLowerCase()
  const m = v.match(/^var\(--a2l-([a-z0-9-]+)\)$/)
  const hex = m ? css[m[1]] : v
  if (!/^#[0-9a-f]{6}$/.test(hex ?? '')) throw new Error(`cor não resolvida: ${valor}`)
  return hex
}

/** Mistura 50% de dois hex: o meio do gradiente, onde o texto fica. */
function meio(a, b) {
  const canal = (h, i) => parseInt(h.slice(i, i + 2), 16)
  return (
    '#' +
    [1, 3, 5]
      .map(i => Math.round((canal(a, i) + canal(b, i)) / 2))
      .map(n => n.toString(16).padStart(2, '0'))
      .join('')
  )
}

/**
 * Botões de texto branco (#24). O texto fica sobre um gradiente vertical, e o
 * pior ponto é o mais claro, então os três pontos (topo, meio, base) têm de
 * passar do AA, nos dois modos. 15px/700 (16px no `lg`) não é "texto grande"
 * no WCAG (≥ 18,66px negrito): vale 4,5, não 3. Antes da #24 o "Iniciar jogo"
 * (accent) ficava entre 1,7 e 3,5.
 */
describe('contraste: texto branco dos botões com gradiente (#24)', () => {
  test.each([
    ['.a2l-btn--primary', 'botão padrão (Login, Cadastro…)'],
    ['.a2l-btn--accent', '"Iniciar jogo" e "Concluir e jogar"'],
    ['.a2l-btn--danger', 'confirmações destrutivas'],
  ])('%s (%s): branco ≥ 4,5 em todo o gradiente, nos dois modos', seletor => {
    const corpo = corpoDaRegra(seletor)
    // texto branco vem do --btn-fg da base; a variante não pode trocar a cor
    expect(corpo).not.toMatch(/\bcolor:/)
    expect(corpoDaRegra('.a2l-btn')).toMatch(/--btn-fg:\s*#fff;/)
    const grad = corpo.match(/background:\s*linear-gradient\(180deg,\s*([^,]+),\s*([^)]+\)?)\)/)
    expect(grad).not.toBeNull()
    // nenhuma regra do modo escuro sobrescreve o fundo desta variante
    const escuras = [...CSS.matchAll(/:root\[data-theme='dark'\][^{]*\{[^}]*\}/g)].map(m => m[0])
    for (const regra of escuras) {
      if (regra.includes(seletor)) expect(regra).not.toMatch(/background/)
    }
    for (const css of [CSS_CLARO, CSS_ESCURO]) {
      const topo = resolverCor(grad[1], css)
      const base = resolverCor(grad[2], css)
      for (const ponto of [topo, meio(topo, base), base]) {
        expect(contraste('#ffffff', ponto)).toBeGreaterThanOrEqual(AA_TEXTO_NORMAL)
      }
    }
  })

  test('branco sobre brand-500 (.a2l-btn sem variante, opção selecionada do select) nos dois modos', () => {
    for (const css of [CSS_CLARO, CSS_ESCURO]) {
      expect(contraste('#ffffff', css['brand-500'])).toBeGreaterThanOrEqual(AA_TEXTO_NORMAL)
    }
  })

  test('número da pergunta do questionário (brand-600 sobre surface) nos dois modos', () => {
    // Questionnaire.jsx usava brand-500 (4,30 no escuro); brand-600 passa nos dois.
    for (const css of [CSS_CLARO, CSS_ESCURO]) {
      expect(contraste(css['brand-600'], css.surface)).toBeGreaterThanOrEqual(AA_TEXTO_NORMAL)
    }
  })
})

/**
 * Indicador de foco. Quem navega por teclado (ou por acionador, comum em
 * tecnologia assistiva) só sabe onde está pelo anel. WCAG 1.4.11 pede 3:1
 * contra o que está em volta, e o anel aparece sobre surface, surface-2 e bg.
 */
const AA_NAO_TEXTO = 3

describe('contraste: indicador de foco (--a2l-focus-ring)', () => {
  test.each([
    ['claro', () => CSS_CLARO],
    ['escuro', () => CSS_ESCURO],
  ])('modo %s: ≥ 3:1 sobre surface, surface-2 e bg', (_modo, css) => {
    const anel = css()['focus-ring']
    expect(anel).toBeDefined()
    for (const fundo of ['surface', 'surface-2', 'bg']) {
      expect(contraste(anel, css()[fundo])).toBeGreaterThanOrEqual(AA_NAO_TEXTO)
    }
  })

  test.each([
    [':focus-visible', /outline:\s*3px solid var\(--a2l-focus-ring\)/],
    ['.a2l-input:focus', /border-color:\s*var\(--a2l-focus-ring\)/],
    ['.a2l-select__control--is-focused', /border-color:\s*var\(--a2l-focus-ring\)/],
  ])('%s usa o token de foco', (seletor, regra) => {
    expect(corpoDaRegra(seletor)).toMatch(regra)
  })
})

/**
 * Barra da meta semanal (#53): o preenchido tem de se distinguir do trilho e
 * do cartão em volta. WCAG 1.4.11, 3:1, nos dois modos. O degradê de
 * `.a2l-progress__bar` (brand-500 → mint-500) não passa no claro (mint-500
 * sobre o trilho dá 2,19), por isso a meta usa a variante de cor só.
 */
describe('contraste: barra da meta semanal (.a2l-progress__bar--solid)', () => {
  test('usa brand-600', () => {
    expect(corpoDaRegra('.a2l-progress__bar--solid')).toMatch(
      /background:\s*var\(--a2l-brand-600\)/
    )
  })

  test.each([
    ['claro', () => CSS_CLARO],
    ['escuro', () => CSS_ESCURO],
  ])('modo %s: ≥ 3:1 sobre o trilho (line-soft), surface e surface-2', (_modo, css) => {
    const barra = css()['brand-600']
    for (const fundo of ['line-soft', 'surface', 'surface-2']) {
      expect(contraste(barra, css()[fundo])).toBeGreaterThanOrEqual(AA_NAO_TEXTO)
    }
  })

  test('o trilho continua sendo line-soft', () => {
    expect(corpoDaRegra('.a2l-progress')).toMatch(/background:\s*var\(--a2l-line-soft\)/)
  })
})

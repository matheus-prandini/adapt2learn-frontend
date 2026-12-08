import { describe, it, expect } from 'vitest'
import {
  scriptsDaCargaInicial,
  estourosDoTeto,
  TETO_BYTES,
  TETO_GZIP_BYTES,
} from '../scripts/carga-inicial.mjs'

// Forma do build/index.html que o vite gera hoje.
const HTML_DO_BUILD = `<!doctype html><html><head>
<link rel="icon" href="/favicon.ico" />
<script>window.tema = 'claro'</script>
<script type="module" crossorigin src="/assets/index-AAA.js"></script>
<link rel="modulepreload" crossorigin href="/assets/rolldown-runtime-BBB.js">
<link rel="modulepreload" crossorigin href="/assets/dist-CCC.js">
<link rel="stylesheet" crossorigin href="/assets/index-DDD.css">
</head><body></body></html>`

describe('scriptsDaCargaInicial', () => {
  it('soma a entrada e todos os modulepreload, na ordem do html', () => {
    expect(scriptsDaCargaInicial(HTML_DO_BUILD)).toEqual([
      'assets/index-AAA.js',
      'assets/rolldown-runtime-BBB.js',
      'assets/dist-CCC.js',
    ])
  })

  it('não conta script inline, css, ícone nem chunk lazy', () => {
    const lista = scriptsDaCargaInicial(HTML_DO_BUILD)
    expect(lista.some(c => c.endsWith('.css') || c.endsWith('.ico'))).toBe(false)
    expect(lista.some(c => c.includes('Admin'))).toBe(false)
  })

  it('um chunk de admin que passe a ser pré-carregado entra na conta', () => {
    const html = HTML_DO_BUILD.replace(
      '</head>',
      '<link rel="modulepreload" crossorigin href="/assets/Admin-EEE.js"></head>'
    )
    expect(scriptsDaCargaInicial(html)).toContain('assets/Admin-EEE.js')
  })

  it('aceita aspas simples e atributos em outra ordem', () => {
    const html = `<script src='/assets/a.js' type='module'></script><link href='/assets/b.js' rel='modulepreload'>`
    expect(scriptsDaCargaInicial(html)).toEqual(['assets/a.js', 'assets/b.js'])
  })

  it('não repete arquivo citado duas vezes', () => {
    const html = `<script type="module" src="/assets/a.js"></script><link rel="modulepreload" href="/assets/a.js">`
    expect(scriptsDaCargaInicial(html)).toEqual(['assets/a.js'])
  })

  it('ignora script externo (outro domínio)', () => {
    const html = `<script type="module" src="https://cdn.exemplo/x.js"></script><script type="module" src="//cdn.exemplo/y.js"></script>`
    expect(scriptsDaCargaInicial(html)).toEqual([])
  })

  it('html sem script de módulo devolve lista vazia', () => {
    expect(scriptsDaCargaInicial('<html></html>')).toEqual([])
  })
})

describe('estourosDoTeto', () => {
  it('a carga de 08/12/2026 cabe nos tetos', () => {
    expect(estourosDoTeto({ bytes: 420_400, gzip: 126_100 })).toEqual([])
  })

  it('o limite exato ainda passa; um byte acima não', () => {
    expect(estourosDoTeto({ bytes: TETO_BYTES, gzip: TETO_GZIP_BYTES })).toEqual([])
    expect(estourosDoTeto({ bytes: TETO_BYTES + 1, gzip: 0 })).toHaveLength(1)
    expect(estourosDoTeto({ bytes: 0, gzip: TETO_GZIP_BYTES + 1 })).toHaveLength(1)
  })

  it('o admin no bundle do aluno (~1,3 MB) estoura os dois tetos', () => {
    const estouros = estourosDoTeto({ bytes: 1_296_000, gzip: 389_000 })
    expect(estouros).toHaveLength(2)
    expect(estouros[0]).toMatch(/1296\.0 kB passa do teto de 460\.0 kB/)
  })

  it('tetos explícitos substituem os padrões', () => {
    expect(estourosDoTeto({ bytes: 10, gzip: 5 }, { bytes: 9, gzip: 4 })).toHaveLength(2)
  })

  it('os tetos deixam folga de no máximo ~10% sobre a carga medida', () => {
    expect(TETO_BYTES / 420_400).toBeLessThan(1.1)
    expect(TETO_GZIP_BYTES / 126_100).toBeLessThan(1.12)
  })
})

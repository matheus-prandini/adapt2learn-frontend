import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  REACT_ROUTER_PRODUCAO,
  ehDoReactRouter,
  reactRouterDeProducao,
  semSobras,
} from './react-router-producao.mjs'

describe('semSobras', () => {
  it('tira displayName de nível de módulo e marca forwardRef/memo/createContext como puras', () => {
    const antes = [
      'var Link = React10.forwardRef(function LinkWithRef() {});',
      'Link.displayName = "Link";',
      'var Ctx = React.createContext(null);',
      'Ctx.displayName = "Route";',
      'var M = React3.memo(X);',
      '  FetcherForm2.displayName = "fetcher.Form";',
      'var y = React.useState(0);',
    ].join('\n')
    expect(semSobras(antes)).toBe(
      [
        'var Link = /* @__PURE__ */ React10.forwardRef(function LinkWithRef() {});',
        '',
        'var Ctx = /* @__PURE__ */ React.createContext(null);',
        '',
        'var M = /* @__PURE__ */ React3.memo(X);',
        // Dentro de função (indentada) não é efeito de módulo: fica.
        '  FetcherForm2.displayName = "fetcher.Form";',
        'var y = React.useState(0);',
      ].join('\n')
    )
  })

  it('só age no build de produção do react-router', () => {
    expect(ehDoReactRouter('/x/node_modules/react-router/dist/production/chunk-A.mjs')).toBe(true)
    expect(ehDoReactRouter('C:\\x\\node_modules\\react-router\\dist\\production\\i.mjs')).toBe(true)
    expect(ehDoReactRouter('/x/node_modules/react-router/dist/development/chunk-A.mjs')).toBe(false)
    expect(ehDoReactRouter('/x/src/pages/Login.jsx')).toBe(false)
    const p = reactRouterDeProducao()
    expect(p.apply).toBe('build')
    expect(p.transform('Link.displayName = "Link";', '/x/src/a.js')).toBeNull()
  })
})

// Trava contra atualização do react-router: se o build de produção mudar de
// lugar ou de forma, o ganho some em silêncio (o teto da carga só pega quando
// estoura). Estes testes leem o pacote instalado.
describe('o react-router instalado', () => {
  const pasta = dirname(REACT_ROUTER_PRODUCAO)
  const chunks = existsSync(pasta)
    ? readdirSync(pasta)
        .filter(f => f.endsWith('.mjs'))
        .map(f => readFileSync(join(pasta, f), 'utf8'))
    : []

  it('tem o build de produção onde o apelido aponta', () => {
    expect(existsSync(REACT_ROUTER_PRODUCAO)).toBe(true)
  })

  it('ainda tem as sobras que a limpeza tira, e ela tira todas', () => {
    const doModulo = /^[\w$]+\.displayName = /m
    expect(chunks.some(c => doModulo.test(c))).toBe(true)
    expect(chunks.some(c => doModulo.test(semSobras(c)))).toBe(false)
    expect(chunks.some(c => semSobras(c).includes('= /* @__PURE__ */ React'))).toBe(true)
  })

  it('o package.json ainda não tem condição "production" (senão o apelido sobra)', () => {
    const pkg = JSON.parse(readFileSync(join(pasta, '..', '..', 'package.json'), 'utf8'))
    expect(JSON.stringify(pkg.exports['.'])).not.toContain('production')
  })
})

// O <Link> do react-router 7 traz 8 kB de pré-carregamento do modo framework
// para a carga do aluno. As telas usam o LinkInterno.
describe('src não importa Link nem NavLink do react-router', () => {
  function* arquivos(p) {
    for (const e of readdirSync(p, { withFileTypes: true })) {
      const c = join(p, e.name)
      if (e.isDirectory()) yield* arquivos(c)
      else if (/\.(jsx?|mjs)$/.test(e.name) && !/\.test\./.test(e.name)) yield c
    }
  }
  it('nenhum import', () => {
    const raiz = join(dirname(new URL(import.meta.url).pathname), '..', 'src')
    const achados = [...arquivos(raiz)].filter(f =>
      /import\s*\{[^}]*\b(?:Link|NavLink)\b[^}]*\}\s*from\s*'react-router'/.test(
        readFileSync(f, 'utf8')
      )
    )
    expect(achados).toEqual([])
  })
})

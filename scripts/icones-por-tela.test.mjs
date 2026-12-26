import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { iconesPorTela, moduloDoIcone, umImportPorIcone } from './icones-por-tela.mjs'

describe('umImportPorIcone', () => {
  it('um import por ícone, com quebra de linha, vírgula final e apelido', () => {
    const codigo = "import {\n  LuMap,\n  LuX as Fechar,\n} from 'react-icons/lu'\nusar(LuMap)"
    expect(umImportPorIcone(codigo)).toBe(
      "import { LuMap } from 'virtual:icone-lu/LuMap';" +
        "import { LuX as Fechar } from 'virtual:icone-lu/LuX'\nusar(LuMap)"
    )
  })

  it('não mexe em outra família de ícones nem em arquivo sem ícone', () => {
    expect(umImportPorIcone("import { FcGoogle } from 'react-icons/fc'")).toBeNull()
    expect(umImportPorIcone("import React from 'react'")).toBeNull()
  })
})

describe('moduloDoIcone', () => {
  const pacote = [
    "import { GenIcon } from '../lib/index.mjs';",
    'export function LuX (props) {\n  return GenIcon({"x":1})(props);\n};',
    'export function LuXCircle (props) {\n  return GenIcon({"c":1})(props);\n};',
  ].join('\n')

  it('traz só o ícone pedido, mesmo quando outro começa com o mesmo nome', () => {
    const modulo = moduloDoIcone('LuX', pacote)
    expect(modulo).toContain('{"x":1}')
    expect(modulo).not.toContain('LuXCircle')
  })

  it('ícone que não existe derruba o build, em vez de sumir da tela', () => {
    expect(() => moduloDoIcone('LuNaoExiste', pacote)).toThrow('LuNaoExiste')
  })
})

describe('o plugin', () => {
  it('só age no build e só no nosso código', () => {
    const p = iconesPorTela()
    const codigo = "import { LuX } from 'react-icons/lu'"
    expect(p.apply).toBe('build')
    expect(p.transform(codigo, '/x/src/a.jsx').code).toContain('virtual:icone-lu/LuX')
    expect(p.transform(codigo, '/x/node_modules/y/a.js')).toBeNull()
    expect(p.resolveId('react')).toBeNull()
    expect(p.load('/x/src/a.jsx')).toBeNull()
  })
})

// Trava contra atualização do react-icons e contra um import escrito de outro
// jeito: nos dois casos o ganho sumiria em silêncio.
describe('os ícones do projeto, no react-icons instalado', () => {
  const src = fileURLToPath(new URL('../src', import.meta.url))
  const fontes = readdirSync(src, { recursive: true })
    .filter(f => /\.jsx?$/.test(f))
    .map(f => readFileSync(join(src, f), 'utf8'))
    .filter(c => c.includes('react-icons/lu'))
  const trocados = fontes.map(umImportPorIcone)

  it('todo import do Lucide é trocado', () => {
    expect(fontes.length).toBeGreaterThan(50)
    expect(trocados.filter(c => c === null || c.includes('react-icons/lu'))).toEqual([])
  })

  it('todo ícone usado existe e vira um módulo próprio', () => {
    const { resolveId, load } = iconesPorTela()
    const ids = new Set(trocados.flatMap(c => c.match(/virtual:icone-lu\/\w+/g)))
    for (const id of ids) {
      const nome = id.split('/')[1]
      expect(load(resolveId(id).id)).toMatch(
        new RegExp(`^import .*\\nexport function ${nome} \\(props\\) \\{\\n +return GenIcon\\(`)
      )
    }
  })
})

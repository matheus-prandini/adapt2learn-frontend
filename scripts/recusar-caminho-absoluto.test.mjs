import { describe, it, expect } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { decisaoDaPublicacao } from './recusar-caminho-absoluto.mjs'

const SCRIPT = join(import.meta.dirname, 'recusar-caminho-absoluto.mjs')

function jogo(arquivos) {
  const raiz = mkdtempSync(join(tmpdir(), 'jogo-'))
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const caminho = join(raiz, nome)
    mkdirSync(join(caminho, '..'), { recursive: true })
    writeFileSync(caminho, conteudo)
  }
  return raiz
}

describe('decisaoDaPublicacao', () => {
  it('caminho relativo publica (controle negativo)', () => {
    const d = decisaoDaPublicacao({ lidos: 2, achados: [] })
    expect(d).toMatchObject({ publica: true, veredito: 'relativo' })
  })
  it('"conferir" publica, com motivo', () => {
    const d = decisaoDaPublicacao({
      lidos: 1,
      achados: [{ tipo: 'conferir', trecho: '/favicon.ico', arquivo: 'index.html' }],
    })
    expect(d).toMatchObject({ publica: true, veredito: 'conferir' })
  })
  it('"quebra" recusa', () => {
    const d = decisaoDaPublicacao({
      lidos: 1,
      achados: [{ tipo: 'quebra', trecho: '/games/x/Build/a.js', arquivo: 'index.html' }],
    })
    expect(d).toMatchObject({ publica: false, veredito: 'quebra' })
    expect(d.motivo).toMatch(/1 arquivo/)
  })
  it('nada lido recusa: sem medir, não publica', () => {
    expect(decisaoDaPublicacao({ lidos: 0, achados: [] })).toMatchObject({
      publica: false,
      veredito: 'sem-texto',
    })
  })
})

describe('a linha de comando', () => {
  const roda = pasta => spawnSync(process.execPath, [SCRIPT, pasta], { encoding: 'utf8', env: {} })

  it('bundle relativo sai 0', () => {
    const p = jogo({ 'index.html': '<script src="Build/x.loader.js"></script>' })
    expect(roda(p).status).toBe(0)
  })
  it('bundle com caminho absoluto sai 1', () => {
    const p = jogo({ 'index.html': '<script src="/games/abc/Build/x.loader.js"></script>' })
    const r = roda(p)
    expect(r.status).toBe(1)
    expect(r.stderr).toMatch(/Publicação recusada/)
  })
  it('pasta que não existe sai 2', () => {
    expect(roda(join(tmpdir(), 'nao-existe-jogo-xyz')).status).toBe(2)
  })
})

// front #257 (par de adapt2learn#667): triagem por evento. Os mesmos casos de
// tests/test_triagem_por_evento.py do backend. Tudo sintético.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  COMENTARIO_SEM_VALOR,
  acoes,
  precisaDeTriagem,
  principal,
  temValor,
} from './triagem-por-evento.mjs'

describe('temValor', () => {
  it.each([
    ['**Valor:** professor — vê a cota.'],
    ['texto\n\nValor: aluno — joga mais rápido'],
    ['- **Valor**: escola — paga menos'],
    ['**valor:** minúsculo também vale'],
  ])('com linha: %j', corpo => {
    expect(temValor(corpo)).toBe(true)
  })

  it.each([
    [null],
    [''],
    ['sem linha'],
    ['**Valor:**'],
    ['**Valor:**   '],
    ['<!-- **Valor:** escondido -->'],
    ['O valor: no meio da frase'],
  ])('sem linha: %j', corpo => {
    expect(temValor(corpo)).toBe(false)
  })
})

it('precisaDeTriagem: só sem rótulo de fluxo', () => {
  expect(precisaDeTriagem([])).toBe(true)
  expect(precisaDeTriagem(['bug', 'lacuna'])).toBe(true)
  for (const r of ['triagem', 'pronto-para-implementar', 'escala-matheus', 'em-andamento']) {
    expect(precisaDeTriagem(['bug', r])).toBe(false)
  }
})

it('acoes na abertura', () => {
  expect(acoes('opened', [], 'sem linha')).toEqual({
    por_triagem: true,
    comentario: COMENTARIO_SEM_VALOR,
  })
  expect(acoes('opened', ['triagem'], '**Valor:** x — y')).toEqual({
    por_triagem: false,
    comentario: null,
  })
})

it('reabertura não comenta de novo', () => {
  expect(acoes('reopened', [], 'sem linha')).toEqual({ por_triagem: true, comentario: null })
})

it('o comentário diz o formato', () => {
  expect(COMENTARIO_SEM_VALOR).toContain('**Valor:** <para quem> — <o quê>')
})

describe('principal', () => {
  const pastas = []
  afterEach(() => {
    while (pastas.length) rmSync(pastas.pop(), { recursive: true, force: true })
  })

  it('grava as ações e não imprime o corpo', () => {
    const p = mkdtempSync(join(tmpdir(), 'triagem-'))
    pastas.push(p)
    const evento = join(p, 'evento.json')
    writeFileSync(
      evento,
      JSON.stringify({
        action: 'opened',
        issue: { labels: [{ name: 'bug' }], body: 'corpoSintetico123' },
      })
    )
    const saida = join(p, 'acoes.json')
    const linhas = []
    expect(principal(['--evento', evento, '--saida', saida], l => linhas.push(l))).toBe(0)
    const dados = JSON.parse(readFileSync(saida, 'utf8'))
    expect(dados.por_triagem).toBe(true)
    expect(dados.comentario).toBe(COMENTARIO_SEM_VALOR)
    expect(linhas.join('\n')).not.toContain('corpoSintetico123')
  })

  it('uso errado sai 2', () => {
    expect(principal([], () => {})).toBe(2)
  })
})

import { describe, expect, it } from 'vitest'
import { ehPedidoDaApi, pedacoDoRotulo, rotuloDoTeste } from './rastreio.mjs'

// O alfabeto e a regra de "cara de id" do backend (adapt2learn app/core/rastreio.py).
const ACEITO = /^[a-z0-9._:=; -]{1,200}$/
const CARA_DE_ID = /[a-z0-9]{20,}/

describe('rotuloDoTeste', () => {
  it('cenário e2e, rodada do run e o nome do teste, no alfabeto do backend', () => {
    const r = rotuloDoTeste(['aluno até o jogo', 'entra, escolhe e abre o jogo'], '49087098197')
    expect(r).toBe(
      'cenario=e2e; rodada=49087098197; etapa=aluno-ate-o-jogo.entra-escolhe-e-abre-o-jogo'
    )
    expect(r).toMatch(ACEITO)
  })

  it('fora do CI a rodada é local; run id estranho também', () => {
    expect(rotuloDoTeste(['x'], undefined)).toContain('rodada=local')
    expect(rotuloDoTeste(['x'], 'abc')).toContain('rodada=local')
  })

  it('nome comprido ou com palavra enorme nunca vira cara de id nem passa do teto', () => {
    const r = rotuloDoTeste(['a'.repeat(50), 'Título @ estranho!! ' + 'b'.repeat(300)], '1')
    expect(r).toMatch(ACEITO)
    expect(r.split('etapa=')[1]).not.toMatch(CARA_DE_ID)
    expect(r.length).toBeLessThanOrEqual(200)
  })

  it('pedaço vazio vira traço', () => {
    expect(pedacoDoRotulo('!!!')).toBe('-')
  })
})

describe('ehPedidoDaApi', () => {
  it('só /api/ da plataforma', () => {
    expect(ehPedidoDaApi('https://homolog.example/api/me')).toBe(true)
    expect(ehPedidoDaApi('https://api.example/api/examples?x=1')).toBe(true)
    expect(ehPedidoDaApi('https://identitytoolkit.googleapis.com/v1/accounts:signIn')).toBe(false)
    expect(ehPedidoDaApi('https://homolog.example/games/jogo/index.html')).toBe(false)
    expect(ehPedidoDaApi('nao-e-url')).toBe(false)
  })
})

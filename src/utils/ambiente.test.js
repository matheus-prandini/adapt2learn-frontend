import { describe, it, expect } from 'vitest'
import { mostrarFaixa, linhaDaVersao } from './ambiente'
import { dataDoBuild, textoDaFaixa } from './faixaDeAmbiente'

describe('mostrarFaixa (#154)', () => {
  it('só a homologação mostra a faixa', () => {
    expect(mostrarFaixa('homologacao')).toBe(true)
  })
  it('produção, vazio ou qualquer outro valor: sem faixa', () => {
    for (const v of [undefined, '', 'producao', 'Homologacao', 'homologação', true, 1]) {
      expect(mostrarFaixa(v)).toBe(false)
    }
  })
})

describe('textoDaFaixa', () => {
  it('versão e data no fuso de Brasília', () => {
    // 16:17 UTC = 13:17 em Brasília (UTC-3, sem horário de verão)
    expect(textoDaFaixa({ versao: 'abc1234', buildEm: '2026-12-09T16:17:00Z' })).toBe(
      'Homologação · dado sintético · versão abc1234 · 09/12 13:17'
    )
  })
  it('virada do dia em UTC ainda é o dia anterior em Brasília', () => {
    expect(dataDoBuild('2026-12-10T01:30:00Z')).toBe('09/12 22:30')
  })
  it('sem versão ou com data inválida, a frase não leva "undefined"', () => {
    expect(textoDaFaixa({})).toBe('Homologação · dado sintético')
    expect(textoDaFaixa({ versao: 'abc1234', buildEm: 'ontem' })).toBe(
      'Homologação · dado sintético · versão abc1234'
    )
  })
})

describe('linhaDaVersao', () => {
  it('sha e data, para o meta e o console', () => {
    expect(linhaDaVersao({ versao: 'abc1234', buildEm: '2026-12-09T16:17:00Z' })).toBe(
      'abc1234 2026-12-09T16:17:00Z'
    )
  })
  it('sem nada: "desconhecida"', () => {
    expect(linhaDaVersao({})).toBe('desconhecida')
  })
})

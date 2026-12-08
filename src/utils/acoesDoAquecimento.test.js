import { describe, it, expect } from 'vitest'
import { acoesDoAquecimento, FALHA_AO_GRAVAR } from './acoesDoAquecimento'

describe('acoesDoAquecimento', () => {
  it('caminho normal: concluir, sem pular e sem aviso (controle negativo)', () => {
    expect(acoesDoAquecimento({})).toEqual({ podeConcluir: true, podePular: false, aviso: null })
    expect(acoesDoAquecimento()).toEqual({ podeConcluir: true, podePular: false, aviso: null })
  })

  it('falha ao gravar: oferece pular e mantém tentar de novo', () => {
    expect(acoesDoAquecimento({ falhouAoGravar: true })).toEqual({
      podeConcluir: true,
      podePular: true,
      aviso: FALHA_AO_GRAVAR,
    })
  })

  it('erro ao carregar: só pular, com a mensagem do carregamento', () => {
    expect(acoesDoAquecimento({ erroAoCarregar: 'Sem exemplo.' })).toEqual({
      podeConcluir: false,
      podePular: true,
      aviso: 'Sem exemplo.',
    })
  })

  it('erro ao carregar prevalece sobre falha ao gravar', () => {
    const r = acoesDoAquecimento({ erroAoCarregar: 'Sem exemplo.', falhouAoGravar: true })
    expect(r.podeConcluir).toBe(false)
    expect(r.aviso).toBe('Sem exemplo.')
  })

  it('a mensagem de falha é em português e não carrega detalhe técnico', () => {
    expect(FALHA_AO_GRAVAR).toMatch(/pule/)
    expect(FALHA_AO_GRAVAR).not.toMatch(/error|Error|HTTP|\d{3}/)
  })
})

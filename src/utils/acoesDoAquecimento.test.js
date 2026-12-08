import { describe, it, expect } from 'vitest'
import {
  acoesDoAquecimento,
  enunciadoDoExemplo,
  FALHA_AO_GRAVAR,
  SEM_ENUNCIADO,
} from './acoesDoAquecimento'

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

  it('sem enunciado (front #104): só pular, com aviso; não conclui nem grava', () => {
    expect(acoesDoAquecimento({ semEnunciado: true })).toEqual({
      podeConcluir: false,
      podePular: true,
      aviso: SEM_ENUNCIADO,
    })
  })

  it('sem enunciado prevalece sobre falha ao gravar; erro ao carregar prevalece sobre os dois', () => {
    expect(acoesDoAquecimento({ semEnunciado: true, falhouAoGravar: true }).podeConcluir).toBe(
      false
    )
    expect(acoesDoAquecimento({ semEnunciado: true, erroAoCarregar: 'Falhou.' }).aviso).toBe(
      'Falhou.'
    )
  })

  it('o aviso de sem enunciado é curto, em português e oferece o jogo', () => {
    expect(SEM_ENUNCIADO).toMatch(/jogo/)
    expect(SEM_ENUNCIADO.length).toBeLessThanOrEqual(80)
    expect(SEM_ENUNCIADO).not.toMatch(/error|Error|HTTP|\d{3}/)
  })
})

describe('enunciadoDoExemplo (front #104)', () => {
  it.each([
    [{ question: 'Quanto é 3 + 4?' }, 'Quanto é 3 + 4?'],
    [{ question: '  Quanto é 2 × 5?  ' }, 'Quanto é 2 × 5?'],
    [{ question: '' }, ''],
    [{ question: '   \n ' }, ''],
    [{ question: null }, ''],
    [{ question: 7 }, ''],
    [{}, ''],
    [null, ''],
    [undefined, ''],
  ])('%j → %j', (exemplo, esperado) => {
    expect(enunciadoDoExemplo(exemplo)).toBe(esperado)
  })
})

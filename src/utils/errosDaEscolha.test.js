import { describe, it, expect } from 'vitest'
import {
  mostrarErro,
  apoioDaEscolha,
  AJUDA_DISCIPLINA,
  AJUDA_SUBAREA,
  ERRO_DISCIPLINA,
  ERRO_SUBAREA,
} from './errosDaEscolha'

describe('mostrarErro (#140)', () => {
  it('campo intocado e vazio: sem erro', () => {
    expect(mostrarErro({ valor: '' })).toBe(false)
    expect(mostrarErro()).toBe(false)
  })
  it('tocado e vazio: erro', () => {
    expect(mostrarErro({ valor: '', tocado: true })).toBe(true)
    expect(mostrarErro({ valor: '  ', tocado: true })).toBe(true)
  })
  it('tentou iniciar sem escolher: erro, mesmo sem tocar', () => {
    expect(mostrarErro({ valor: '', tentouIniciar: true })).toBe(true)
  })
  it('com valor nunca há erro', () => {
    expect(mostrarErro({ valor: 'Matemática', tocado: true, tentouIniciar: true })).toBe(false)
  })
})

describe('apoioDaEscolha (#140)', () => {
  it('na abertura: só ajuda neutra, nenhum erro', () => {
    expect(apoioDaEscolha({})).toEqual({
      disciplina: { erro: '', ajuda: AJUDA_DISCIPLINA },
      subarea: { erro: '', ajuda: '' },
    })
  })
  it('opção única escolhida sozinha: sem erro nos dois campos', () => {
    const r = apoioDaEscolha({
      disciplina: 'Matemática',
      subarea: 'Geometria',
      tocados: { disciplina: true, subarea: true },
      tentouIniciar: true,
    })
    expect(r.disciplina.erro).toBe('')
    expect(r.subarea.erro).toBe('')
  })
  it('disciplina tocada e deixada vazia: erro só nela', () => {
    const r = apoioDaEscolha({ tocados: { disciplina: true } })
    expect(r.disciplina).toEqual({ erro: ERRO_DISCIPLINA, ajuda: '' })
    expect(r.subarea.erro).toBe('')
  })
  it('disciplina escolhida, subárea intocada: ajuda neutra na subárea', () => {
    const r = apoioDaEscolha({ disciplina: 'Matemática' })
    expect(r.subarea).toEqual({ erro: '', ajuda: AJUDA_SUBAREA })
    expect(r.disciplina).toEqual({ erro: '', ajuda: '' })
  })
  it('subárea tocada e vazia: erro', () => {
    const r = apoioDaEscolha({ disciplina: 'Matemática', tocados: { subarea: true } })
    expect(r.subarea).toEqual({ erro: ERRO_SUBAREA, ajuda: '' })
  })
  it('sem disciplina, a subárea (apagada) nunca mostra erro', () => {
    expect(apoioDaEscolha({ tocados: { subarea: true }, tentouIniciar: true }).subarea.erro).toBe(
      ''
    )
  })
  it('tentou iniciar: erro em tudo o que falta', () => {
    const r = apoioDaEscolha({ disciplina: 'Matemática', tentouIniciar: true })
    expect(r.subarea.erro).toBe(ERRO_SUBAREA)
  })
})

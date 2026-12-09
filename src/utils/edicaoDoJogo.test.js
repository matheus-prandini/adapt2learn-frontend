import { describe, expect, it } from 'vitest'
import {
  alternarAlternativa,
  alternativasDoJogo,
  camposDaEdicao,
  problemaDasAlternativas,
  rotuloDasAlternativas,
} from './edicaoDoJogo'

describe('camposDaEdicao', () => {
  it('copia nome e as duas marcas do jogo', () => {
    expect(
      camposDaEdicao({ name: 'Jogo Sintético', has_options: true, has_warmup: false })
    ).toEqual({
      name: 'Jogo Sintético',
      hasOptions: true,
      hasWarmup: false,
      alternativasAceitas: ['numerica'],
    })
  })

  it('jogo sem os campos abre o formulário vazio, sem undefined no input controlado', () => {
    const vazio = {
      name: '',
      hasOptions: false,
      hasWarmup: false,
      alternativasAceitas: ['numerica'],
    }
    expect(camposDaEdicao({})).toEqual(vazio)
    expect(camposDaEdicao(null)).toEqual(vazio)
  })

  it('só true marca a caixa: valor estranho da API não vira marcado', () => {
    expect(camposDaEdicao({ name: 'x', has_options: 'false', has_warmup: 1 })).toEqual({
      name: 'x',
      hasOptions: false,
      hasWarmup: false,
      alternativasAceitas: ['numerica'],
    })
  })

  it('devolve objeto novo: editar o resultado não altera o jogo', () => {
    const jogo = { name: 'A', has_options: false, has_warmup: true }
    const campos = camposDaEdicao(jogo)
    campos.name = 'B'
    expect(jogo.name).toBe('A')
  })
})

describe('tipo de alternativa do jogo (#183)', () => {
  it('lê alternativas_aceitas em ordem fixa, sem repetição nem tipo desconhecido', () => {
    expect(alternativasDoJogo({ alternativas_aceitas: ['texto', 'numerica', 'texto'] })).toEqual([
      'numerica',
      'texto',
    ])
    expect(alternativasDoJogo({ alternativas_aceitas: ['texto'] })).toEqual(['texto'])
  })
  it('controle negativo: ausente, vazio ou estranho vale o padrão numérica', () => {
    expect(alternativasDoJogo({})).toEqual(['numerica'])
    expect(alternativasDoJogo({ alternativas_aceitas: [] })).toEqual(['numerica'])
    expect(alternativasDoJogo({ alternativas_aceitas: ['libras'] })).toEqual(['numerica'])
    expect(alternativasDoJogo({ alternativas_aceitas: 'texto' })).toEqual(['numerica'])
  })
  it('alternar marca e desmarca sem mexer na lista de entrada', () => {
    const lista = ['numerica']
    expect(alternarAlternativa(lista, 'texto', true)).toEqual(['numerica', 'texto'])
    expect(alternarAlternativa(['numerica', 'texto'], 'numerica', false)).toEqual(['texto'])
    expect(alternarAlternativa(lista, 'numerica', true)).toEqual(['numerica'])
    expect(lista).toEqual(['numerica'])
  })
  it('lista vazia não salva', () => {
    expect(problemaDasAlternativas([])).toMatch(/ao menos um/)
    expect(problemaDasAlternativas(['numerica'])).toBeNull()
  })
  it('rótulo para a ficha do jogo', () => {
    expect(rotuloDasAlternativas(['numerica'])).toBe('Numérica')
    expect(rotuloDasAlternativas(['numerica', 'texto'])).toBe('Numérica e texto')
    expect(rotuloDasAlternativas([])).toBe('—')
  })
})

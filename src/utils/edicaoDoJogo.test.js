import { describe, expect, it } from 'vitest'
import { camposDaEdicao } from './edicaoDoJogo'

describe('camposDaEdicao', () => {
  it('copia nome e as duas marcas do jogo', () => {
    expect(
      camposDaEdicao({ name: 'Jogo Sintético', has_options: true, has_warmup: false })
    ).toEqual({ name: 'Jogo Sintético', hasOptions: true, hasWarmup: false })
  })

  it('jogo sem os campos abre o formulário vazio, sem undefined no input controlado', () => {
    expect(camposDaEdicao({})).toEqual({ name: '', hasOptions: false, hasWarmup: false })
    expect(camposDaEdicao(null)).toEqual({ name: '', hasOptions: false, hasWarmup: false })
  })

  it('só true marca a caixa: valor estranho da API não vira marcado', () => {
    expect(camposDaEdicao({ name: 'x', has_options: 'false', has_warmup: 1 })).toEqual({
      name: 'x',
      hasOptions: false,
      hasWarmup: false,
    })
  })

  it('devolve objeto novo: editar o resultado não altera o jogo', () => {
    const jogo = { name: 'A', has_options: false, has_warmup: true }
    const campos = camposDaEdicao(jogo)
    campos.name = 'B'
    expect(jogo.name).toBe('A')
  })
})

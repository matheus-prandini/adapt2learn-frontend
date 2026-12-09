import { describe, expect, it } from 'vitest'
import { linhasDoResultado } from './resultadosDaAnalise'

describe('linhasDoResultado', () => {
  it('mostra uma linha por operação, sem colisão (adapt2learn#390)', () => {
    const resposta = {
      results: { count_acertou: 1, avg_tempo: 5.25 },
      resultados: [
        { campo: 'payload.acertou', operacao: 'count', condicao: null, valor: 2 },
        { campo: 'payload.acertou', operacao: 'count', condicao: { value: 'true' }, valor: 1 },
        { campo: 'payload.tempo', operacao: 'avg', condicao: null, valor: 5.25 },
        { campo: 'payload.nada', operacao: 'mediana', condicao: null, valor: null },
      ],
    }

    expect(linhasDoResultado(resposta)).toEqual([
      { chave: '0', rotulo: 'contagem acertou', valor: 2 },
      { chave: '1', rotulo: 'contagem acertou = true', valor: 1 },
      { chave: '2', rotulo: 'média tempo', valor: 5.25 },
      { chave: '3', rotulo: 'mediana nada', valor: null },
    ])
  })

  it('lê o dicionário de antes quando o backend não manda a lista', () => {
    expect(linhasDoResultado({ results: { count_acertou: 3, sum_tempo: 0 } })).toEqual([
      { chave: 'count_acertou', rotulo: 'count acertou', valor: 3 },
      { chave: 'sum_tempo', rotulo: 'sum tempo', valor: 0 },
    ])
  })

  it('resposta vazia ou ausente vira lista vazia', () => {
    expect(linhasDoResultado(null)).toEqual([])
    expect(linhasDoResultado({ results: {}, resultados: [] })).toEqual([])
  })
})

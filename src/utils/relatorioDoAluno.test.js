import { describe, it, expect } from 'vitest'
import {
  pedidoDoRelatorio,
  segundosDeResposta,
  tempoDaQuestao,
  tempoMedio,
} from './relatorioDoAluno'

const BASE = 'school_id=Escola+Sint%C3%A9tica&discipline=Matem%C3%A1tica&subarea=Geometria'

describe('pedidoDoRelatorio (#55)', () => {
  it('com sessão válida, monta o corpo com session_number inteiro', () => {
    expect(pedidoDoRelatorio(`?${BASE}&session_number=3`)).toEqual({
      school_id: 'Escola Sintética',
      discipline: 'Matemática',
      subarea: 'Geometria',
      session_number: 3,
    })
  })

  it('sem session_number não há pedido (antes ia "" e voltava 422)', () => {
    expect(pedidoDoRelatorio(`?${BASE}`)).toBeNull()
    expect(pedidoDoRelatorio(`?${BASE}&session_number=`)).toBeNull()
  })

  it('sessão 0, negativa, decimal ou texto não vira pedido', () => {
    for (const v of ['0', '-1', '2.5', 'abc', '١']) {
      expect(pedidoDoRelatorio(`?${BASE}&session_number=${encodeURIComponent(v)}`)).toBeNull()
    }
  })

  it('aceita URLSearchParams e campos ausentes viram texto vazio', () => {
    expect(pedidoDoRelatorio(new URLSearchParams('session_number=1'))).toEqual({
      school_id: '',
      discipline: '',
      subarea: '',
      session_number: 1,
    })
  })
})

describe('tempo de resposta (#56)', () => {
  it('número e texto numérico viram segundos', () => {
    expect(segundosDeResposta(4.25)).toBe(4.25)
    expect(segundosDeResposta('3.5')).toBe(3.5)
    expect(segundosDeResposta(' 2,5 ')).toBe(2.5)
    expect(segundosDeResposta(0)).toBe(0)
  })

  it('ausente, vazio, texto, negativo, infinito ou booleano viram null', () => {
    for (const v of [null, undefined, '', 'rápido', -1, Infinity, NaN, true, {}, []]) {
      expect(segundosDeResposta(v)).toBeNull()
    }
  })

  it('tempoDaQuestao mostra "—" em vez de quebrar a tela', () => {
    expect(tempoDaQuestao(4.25)).toBe('4.3s')
    expect(tempoDaQuestao(null)).toBe('—')
    expect(tempoDaQuestao('rápido')).toBe('—')
  })

  it('tempoMedio conta só as questões com tempo válido', () => {
    expect(tempoMedio([{ time_to_answer: 2 }, { time_to_answer: '4' }])).toBe('3.00s')
    expect(
      tempoMedio([{ time_to_answer: 2 }, { time_to_answer: null }, { time_to_answer: 'x' }])
    ).toBe('2.00s')
  })

  it('tempoMedio sem nenhum tempo válido mostra "—", não "0.00s" nem "NaN"', () => {
    expect(tempoMedio([])).toBe('—')
    expect(tempoMedio([{ time_to_answer: null }, {}])).toBe('—')
    expect(tempoMedio(undefined)).toBe('—')
  })
})

import { describe, it, expect } from 'vitest'
import {
  pedidoDoRelatorio,
  segundosDeResposta,
  tempoDaQuestao,
  tempoMedio,
  segundosParaLer,
  acertosParaLer,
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
    expect(tempoDaQuestao(4.25)).toBe('4,3 s')
    expect(tempoDaQuestao(null)).toBe('—')
    expect(tempoDaQuestao('rápido')).toBe('—')
  })

  it('tempoMedio conta só as questões com tempo válido', () => {
    expect(tempoMedio([{ time_to_answer: 2 }, { time_to_answer: '4' }])).toBe('3 s')
    expect(
      tempoMedio([{ time_to_answer: 2 }, { time_to_answer: null }, { time_to_answer: 'x' }])
    ).toBe('2 s')
  })

  it('tempoMedio sem nenhum tempo válido mostra "—", não "0.00s" nem "NaN"', () => {
    expect(tempoMedio([])).toBe('—')
    expect(tempoMedio([{ time_to_answer: null }, {}])).toBe('—')
    expect(tempoMedio(undefined)).toBe('—')
  })
})

describe('segundosParaLer (#149)', () => {
  it.each([
    [0, '0 s'],
    [4.5, '4,5 s'],
    [4, '4 s'],
    [9.96, '10 s'],
    [13.07, '13 s'],
    [59.4, '59 s'],
    [59.6, '1 min 00 s'],
    [65, '1 min 05 s'],
    [125.2, '2 min 05 s'],
  ])('%s → %s', (s, texto) => {
    expect(segundosParaLer(s)).toBe(texto)
  })
  it('sem tempo: travessão', () => {
    expect(segundosParaLer(null)).toBe('—')
    expect(segundosParaLer(NaN)).toBe('—')
    expect(segundosParaLer(-1)).toBe('—')
  })
})

describe('acertosParaLer (#149)', () => {
  it('7 de 10, sem casa quando não precisa', () => {
    expect(acertosParaLer(7, 10)).toEqual({
      texto: '7 de 10',
      porcentagem: '70%',
      valor: 70,
      leitura: 'Você acertou 7 de 10 questões',
    })
  })
  it('com casa, vírgula', () => {
    expect(acertosParaLer(2, 3).porcentagem).toBe('66,7%')
    expect(acertosParaLer(29, 40).porcentagem).toBe('72,5%')
  })
  it('uma questão: singular', () => {
    expect(acertosParaLer(1, 1).leitura).toBe('Você acertou 1 de 1 questão')
  })
  it('sem questão ou valor estranho: 0 de 0, 0%', () => {
    expect(acertosParaLer(0, 0)).toMatchObject({ texto: '0 de 0', porcentagem: '0%', valor: 0 })
    expect(acertosParaLer(5, 3).texto).toBe('3 de 3')
    expect(acertosParaLer(undefined, undefined).porcentagem).toBe('0%')
  })
})

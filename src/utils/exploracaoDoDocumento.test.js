import { describe, it, expect } from 'vitest'
import {
  textoDoBuraco,
  rotuloDaCelula,
  anoEComponente,
  acertoDaTurma,
  questoesDaCelula,
  ordemDasLinhas,
  resumoDaExploracao,
  estadoDaExploracao,
  ehTurmaNaoEncontrada,
} from './exploracaoDoDocumento'

// Dados sintéticos.
describe('rótulos', () => {
  it('buraco e contagem em texto', () => {
    expect(textoDoBuraco('hard')).toBe('sem questão difícil')
    expect(textoDoBuraco('easy')).toBe('sem questão fácil')
    expect(textoDoBuraco('x')).toBe('sem questão nesta dificuldade')
    expect(rotuloDaCelula(1)).toBe('1 questão')
    expect(rotuloDaCelula(0)).toBe('0 questões')
    expect(rotuloDaCelula(4)).toBe('4 questões')
  })
  it('ano e componente', () => {
    const h = { anos: [6], componente: 'MA', etapa: 'EF', noCatalogo: true }
    expect(anoEComponente(h)).toBe('6º ano · Matemática')
    expect(anoEComponente({ ...h, anos: [7, 6] })).toBe('6º e 7º ano · Matemática')
    expect(anoEComponente({ ...h, anos: [6, 7, 8] })).toBe('6º, 7º e 8º ano · Matemática')
    expect(anoEComponente({ ...h, anos: [], etapa: 'EM', componente: 'LP' })).toBe(
      'Ensino médio · Língua Portuguesa'
    )
    expect(anoEComponente({ ...h, noCatalogo: false })).toBe('fora do catálogo da BNCC')
  })
})

describe('acertoDaTurma', () => {
  it('com tentativas: texto, percentual e faixa com rótulo', () => {
    expect(acertoDaTurma({ acertos: 8, tentativas: 10 })).toEqual({
      texto: 'acertou 8 de 10 (80%)',
      percentual: 80,
      faixa: 'alto',
      rotulo: 'vai bem',
    })
    expect(acertoDaTurma({ acertos: 6, tentativas: 10 }).rotulo).toBe('pede atenção')
    expect(acertoDaTurma({ acertos: 2, tentativas: 10 }).rotulo).toBe('com dificuldade')
  })
  it('sem casamento ou sem tentativa: diz que não praticou', () => {
    expect(acertoDaTurma(null).texto).toBe('a turma não praticou esta habilidade nos jogos')
    expect(acertoDaTurma({ acertos: 0, tentativas: 0 }).faixa).toBe('vazio')
  })
})

describe('questoesDaCelula', () => {
  it('na ordem dos ids, contando os que sumiram', () => {
    const ex = [{ id: 'q1' }, { id: 'q2' }, { id: 'q3' }]
    expect(questoesDaCelula(['q3', 'q9', 'q1'], ex)).toEqual({
      questoes: [{ id: 'q3' }, { id: 'q1' }],
      faltando: 1,
    })
    expect(questoesDaCelula([], ex)).toEqual({ questoes: [], faltando: 0 })
  })
})

describe('ordemDasLinhas', () => {
  it('sem questão primeiro, depois mais buracos, depois código', () => {
    const hs = [
      { codigo: 'EF06MA03', total: 4, buracos: [] },
      { codigo: 'EF06MA07', total: 2, buracos: ['hard'] },
      { codigo: 'EF06MA10', total: 0, buracos: ['easy', 'medium', 'hard'] },
      { codigo: 'EF06MA01', total: 3, buracos: ['hard'] },
    ]
    expect(ordemDasLinhas(hs).map(h => h.codigo)).toEqual([
      'EF06MA10',
      'EF06MA01',
      'EF06MA07',
      'EF06MA03',
    ])
  })
})

describe('resumo e estado', () => {
  const e = {
    totalDeQuestoes: 9,
    habilidades: [{}, {}],
    totalDeBuracos: 3,
    semClassificacao: ['q8'],
    semHabilidade: ['q9', 'q10'],
    explicacao: null,
  }
  it('resumo com avisos no singular e no plural', () => {
    expect(resumoDaExploracao(e)).toEqual({
      questoes: 9,
      habilidades: 2,
      buracos: 3,
      avisos: [
        '1 questão sem classificação (vieram do gerador simples) não entra na grade.',
        '2 questões sem habilidade BNCC não entram na grade.',
      ],
    })
  })
  it('estados', () => {
    expect(estadoDaExploracao({ carregando: true })).toBe('carregando')
    expect(estadoDaExploracao({ erro: { status: 404 } })).toBe('nao-encontrado')
    expect(estadoDaExploracao({ erro: { status: 500 } })).toBe('erro')
    expect(estadoDaExploracao({ exploracao: { ...e, explicacao: 'Nenhuma questão…' } })).toBe(
      'sem-classificacao'
    )
    expect(estadoDaExploracao({ exploracao: { ...e, habilidades: [] } })).toBe('vazio')
    expect(estadoDaExploracao({ exploracao: e })).toBe('ok')
  })
  it('404 da turma é diferente do 404 do documento', () => {
    expect(ehTurmaNaoEncontrada({ status: 404, detail: 'Turma não encontrada' })).toBe(true)
    expect(ehTurmaNaoEncontrada({ status: 404, detail: 'Document not found' })).toBe(false)
  })
})

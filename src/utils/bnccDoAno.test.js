import { describe, expect, it } from 'vitest'
import {
  ANOS_DA_BNCC,
  anosDaHabilidade,
  filtrarGrupos,
  filtroInicial,
  habilidadeCasa,
  resumoDoAno,
  rotuloDeQuestoes,
  termosDaBusca,
} from './bnccDoAno'

const h = (codigo, texto, extra = {}) => ({
  codigo,
  texto,
  objetosDeConhecimento: [],
  praticaDeLinguagem: null,
  questoes: null,
  acertoTurma: null,
  ...extra,
})

const GRUPOS = [
  {
    nome: 'Números',
    habilidades: [
      h('EF06MA07', 'Compreender, comparar e ordenar frações associadas às ideias de partes.', {
        objetosDeConhecimento: ['Frações: significados'],
      }),
      h('EF06MA01', 'Comparar, ordenar, ler e escrever números naturais.'),
    ],
  },
  {
    nome: 'Geometria',
    habilidades: [h('EF06MA16', 'Associar pares ordenados de números a pontos do plano.')],
  },
]

describe('filtro da BNCC do ano', () => {
  it('anos EF01..EF09 e EM, e o padrão quando a URL traz lixo', () => {
    expect(ANOS_DA_BNCC.map(a => a.valor)).toEqual([
      'EF01',
      'EF02',
      'EF03',
      'EF04',
      'EF05',
      'EF06',
      'EF07',
      'EF08',
      'EF09',
      'EM',
    ])
    expect(filtroInicial({ ano: 'EF10', disciplina: 'ciencias' })).toEqual({
      ano: 'EF06',
      disciplina: 'matematica',
    })
    expect(filtroInicial({ ano: 'EM', disciplina: 'lingua_portuguesa' })).toEqual({
      ano: 'EM',
      disciplina: 'lingua_portuguesa',
    })
    expect(filtroInicial()).toEqual({ ano: 'EF06', disciplina: 'matematica' })
  })
})

describe('busca sem acento', () => {
  it('termos sem acento, caixa ou espaço extra', () => {
    expect(termosDaBusca('  Frações   ORDENAR ')).toEqual(['fracoes', 'ordenar'])
    expect(termosDaBusca('')).toEqual([])
  })

  it('acha por palavra sem acento, por código em qualquer caixa e pelo objeto', () => {
    expect(habilidadeCasa(GRUPOS[0].habilidades[0], termosDaBusca('fracoes'))).toBe(true)
    expect(habilidadeCasa(GRUPOS[0].habilidades[0], termosDaBusca('ef06ma07'))).toBe(true)
    expect(habilidadeCasa(GRUPOS[0].habilidades[0], termosDaBusca('significados'))).toBe(true)
    expect(habilidadeCasa(GRUPOS[0].habilidades[1], termosDaBusca('fracoes'))).toBe(false)
  })

  it('todos os termos precisam casar, e o nome do grupo conta', () => {
    expect(filtrarGrupos(GRUPOS, 'comparar fracoes').flatMap(g => g.habilidades)).toHaveLength(1)
    expect(filtrarGrupos(GRUPOS, 'geometria').map(g => g.nome)).toEqual(['Geometria'])
  })

  it('grupo sem habilidade que casa sai; busca vazia devolve tudo', () => {
    expect(filtrarGrupos(GRUPOS, 'naturais').map(g => g.nome)).toEqual(['Números'])
    expect(filtrarGrupos(GRUPOS, '')).toHaveLength(2)
    expect(filtrarGrupos(GRUPOS, 'xyz')).toEqual([])
  })

  it('só sem questão deixa quem tem zero (null, sem turma, não conta)', () => {
    const comTurma = [
      {
        nome: 'Números',
        habilidades: [h('A', 'a', { questoes: 0 }), h('B', 'b', { questoes: 2 }), h('C', 'c')],
      },
    ]
    expect(
      filtrarGrupos(comTurma, '', { soSemQuestao: true })[0].habilidades.map(x => x.codigo)
    ).toEqual(['A'])
  })
})

describe('resumo e rótulos', () => {
  it('sem turma, só o total', () => {
    expect(resumoDoAno(GRUPOS, false)).toEqual({
      habilidades: 3,
      comQuestao: null,
      praticadas: null,
    })
  })

  it('com turma, conta quem tem questão e quem a turma praticou', () => {
    const grupos = [
      {
        nome: 'N',
        habilidades: [
          h('A', 'a', { questoes: 2, acertoTurma: { acertos: 1, tentativas: 2 } }),
          h('B', 'b', { questoes: 0 }),
        ],
      },
    ]
    expect(resumoDoAno(grupos, true)).toEqual({ habilidades: 2, comQuestao: 1, praticadas: 1 })
  })

  it('questões e anos em português', () => {
    expect(rotuloDeQuestoes(0)).toBe('nenhuma questão')
    expect(rotuloDeQuestoes(1)).toBe('1 questão')
    expect(rotuloDeQuestoes(4)).toBe('4 questões')
    expect(anosDaHabilidade([9, 6, 7, 8])).toBe('do 6º ao 9º ano')
    expect(anosDaHabilidade([6])).toBe('')
    expect(anosDaHabilidade([])).toBe('')
  })
})

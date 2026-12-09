import { describe, expect, it, vi } from 'vitest'
import {
  habilidadesParaSugerir,
  limiteAcabou,
  mensagemDaSugestao,
  podePedirOutras,
  podeSugerir,
  textoDoLimite,
  textoParaCopiar,
} from './sugestaoDeAtividade'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))

describe('quando o botão aparece', () => {
  it('só para código de habilidade aceito pelo backend', () => {
    expect(podeSugerir('adicao')).toBe(true)
    expect(podeSugerir('extensao_7_8')).toBe(true)
    expect(podeSugerir('subtração')).toBe(false)
    expect(podeSugerir('meia hora')).toBe(false)
    expect(podeSugerir('x'.repeat(41))).toBe(false)
    expect(podeSugerir('')).toBe(false)
    expect(podeSugerir(null)).toBe(false)
  })
  it('uma por habilidade, mais alunos travados primeiro, inválidas fora', () => {
    const travados = [
      { alunoId: 'a1', skill: 'adicao' },
      { alunoId: 'a2', skill: 'subtracao' },
      { alunoId: 'a3', skill: 'subtracao' },
      { alunoId: 'a3', skill: 'subtracao' },
      { alunoId: 'a4', skill: 'divisão' },
    ]
    expect(habilidadesParaSugerir(travados)).toEqual([
      { skill: 'subtracao', alunos: 2 },
      { skill: 'adicao', alunos: 1 },
    ])
    expect(habilidadesParaSugerir(null)).toEqual([])
  })
})

describe('limite semanal', () => {
  it('"Outras ideias" some quando acaba, com texto', () => {
    expect(podePedirOutras({ outrasIdeiasRestantes: 2 })).toBe(true)
    expect(podePedirOutras({ outrasIdeiasRestantes: 0 })).toBe(false)
    expect(textoDoLimite({ outrasIdeiasRestantes: 2 })).toMatch(/2 vezes/)
    expect(textoDoLimite({ outrasIdeiasRestantes: 1 })).toMatch(/1 vez nesta/)
    expect(textoDoLimite({ outrasIdeiasRestantes: 0 })).toMatch(/semana que vem/)
    expect(limiteAcabou({ status: 429 })).toBe(true)
    expect(limiteAcabou({ status: 409 })).toBe(false)
  })
})

describe('textoParaCopiar', () => {
  it('texto simples, numerado, com o aviso de IA', () => {
    const texto = textoParaCopiar({
      habilidade: 'adicao',
      rotulo: 'Gerada por IA. Revise antes de usar.',
      ideias: [
        { titulo: 'Bingo da soma', passos: ['Distribua', 'Sorteie'], material: 'cartelas' },
        { titulo: 'Corrida', passos: [], material: '' },
      ],
    })
    expect(texto).toBe(
      [
        'Ideias de atividade: adicao',
        '',
        '1. Bingo da soma',
        '   1) Distribua',
        '   2) Sorteie',
        '   Material: cartelas',
        '',
        '2. Corrida',
        '',
        '(Gerada por IA. Revise antes de usar.)',
      ].join('\n')
    )
  })
})

describe('mensagemDaSugestao', () => {
  it('409 e 429: o texto do backend', () => {
    const estudo =
      'A sugestão de atividade por IA não está disponível em escola com estudo em andamento'
    expect(mensagemDaSugestao({ status: 409, detail: estudo, message: `x ${estudo}` })).toBe(estudo)
    expect(mensagemDaSugestao({ status: 429, detail: 'limite' })).toBe('limite')
  })
  it('422: texto do backend ou explicação; nunca a lista de validação', () => {
    expect(mensagemDaSugestao({ status: 422, detail: 'sem respostas' })).toBe('sem respostas')
    expect(mensagemDaSugestao({ status: 422, detail: [{ loc: ['body'] }] })).toMatch(
      /Não há respostas/
    )
  })
  it('403, 502 e 5xx: tradução comum, sem detalhe técnico', () => {
    expect(mensagemDaSugestao({ status: 403, detail: 'Forbidden' })).toBe(
      'Você não tem permissão para esta ação.'
    )
    expect(mensagemDaSugestao({ status: 502, detail: 'openai timeout' })).toMatch(
      /temporariamente indisponível/
    )
    expect(mensagemDaSugestao({ status: 500, detail: 'Traceback' })).toMatch(/Tente de novo/)
    expect(mensagemDaSugestao({ message: 'Failed to fetch' })).toBe('Failed to fetch')
  })
})

import { describe, it, expect } from 'vitest'
import {
  percentual,
  rotuloDeAcerto,
  tempoLegivel,
  nomeDoAluno,
  destaques,
  ordemDosAlunos,
  estadoDoPainel,
} from './painelDaTurma'

// Fixtures sintéticas: nenhum nome nem identificador real.
const aluno = (over = {}) => ({
  alunoId: 'sintetico-1',
  nome: 'Aluno A',
  jogou: true,
  tempoRespondendoMs: 0,
  tentativas: 0,
  habilidades: [],
  travadoEm: [],
  ...over,
})

describe('percentual e rotuloDeAcerto', () => {
  it('arredonda e limita a 100%', () => {
    expect(percentual(7, 10)).toBe(70)
    expect(percentual(2, 3)).toBe(67)
    expect(percentual(5, 4)).toBe(100)
  })
  it('sem tentativa é null e "—"', () => {
    expect(percentual(0, 0)).toBeNull()
    expect(percentual(1, undefined)).toBeNull()
    expect(rotuloDeAcerto({ acertos: 0, tentativas: 0 })).toBe('—')
  })
  it('rótulo legível', () => {
    expect(rotuloDeAcerto({ acertos: 7, tentativas: 10 })).toBe('7 de 10 (70%)')
  })
})

describe('tempoLegivel', () => {
  it.each([
    [0, '—'],
    [-5, '—'],
    [undefined, '—'],
    [20_000, 'menos de 1 min'],
    [60_000, '1 min'],
    [12 * 60_000, '12 min'],
    [60 * 60_000, '1 h'],
    [65 * 60_000, '1 h 5 min'],
  ])('%s ms → %s', (ms, esperado) => {
    expect(tempoLegivel(ms)).toBe(esperado)
  })
})

describe('nomeDoAluno', () => {
  it('sem nome não mostra o identificador', () => {
    const r = nomeDoAluno(aluno({ nome: '   ', alunoId: 'sintetico-xyz' }))
    expect(r).toBe('Aluno sem nome cadastrado')
    expect(r).not.toContain('sintetico-xyz')
  })
})

describe('destaques', () => {
  const alunos = [
    aluno({ alunoId: 's1', nome: 'Bia', travadoEm: [{ skill: 'EF05MA01', errosSeguidos: 3 }] }),
    aluno({ alunoId: 's2', nome: 'Ana', travadoEm: [{ skill: 'EF05MA02', errosSeguidos: 5 }] }),
    aluno({ alunoId: 's3', nome: 'Caio', travadoEm: [{ skill: 'EF05MA03', errosSeguidos: 2 }] }),
  ]

  it('usa o limite do backend e ordena por mais erros', () => {
    expect(destaques({ alunos, errosParaDestaque: 3 }).map(d => d.nome)).toEqual(['Ana', 'Bia'])
  })
  it('limite maior tira quem não chega (controle negativo)', () => {
    expect(destaques({ alunos, errosParaDestaque: 4 }).map(d => d.nome)).toEqual(['Ana'])
  })
  it('limite ausente ou inválido cai em 3', () => {
    expect(destaques({ alunos, errosParaDestaque: 0 })).toHaveLength(2)
  })
  it('sem travados, lista vazia', () => {
    expect(destaques({ alunos: [aluno()], errosParaDestaque: 3 })).toEqual([])
  })
})

describe('ordemDosAlunos', () => {
  it('travado, depois quem não jogou, depois o resto; por nome em cada grupo', () => {
    const lista = [
      aluno({ alunoId: 'a', nome: 'Davi', jogou: true }),
      aluno({ alunoId: 'b', nome: 'Érica', jogou: false }),
      aluno({
        alunoId: 'c',
        nome: 'Bruno',
        jogou: true,
        travadoEm: [{ skill: 'x', errosSeguidos: 4 }],
      }),
      aluno({ alunoId: 'd', nome: 'Ana', jogou: false }),
      aluno({ alunoId: 'e', nome: 'Caio', jogou: true }),
    ]
    expect(ordemDosAlunos(lista, 3).map(a => a.nome)).toEqual([
      'Bruno',
      'Ana',
      'Érica',
      'Caio',
      'Davi',
    ])
  })
  it('não muda a lista recebida', () => {
    const lista = [aluno({ nome: 'B' }), aluno({ nome: 'A' })]
    ordemDosAlunos(lista, 3)
    expect(lista.map(a => a.nome)).toEqual(['B', 'A'])
  })
})

describe('estadoDoPainel', () => {
  const painel = (over = {}) => ({ alunos: [aluno()], jogaram: 1, ...over })
  it.each([
    [{ carregando: true }, 'carregando'],
    [{}, 'carregando'],
    [{ erro: 'falhou', painel: painel() }, 'erro'],
    [{ painel: painel({ alunos: [], jogaram: 0 }) }, 'sem-alunos'],
    [{ painel: painel({ jogaram: 0 }) }, 'ninguem-jogou'],
    [{ painel: painel() }, 'ok'],
  ])('%j → %s', (entrada, esperado) => {
    expect(estadoDoPainel(entrada)).toBe(esperado)
  })
})

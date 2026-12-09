import { describe, expect, it } from 'vitest'
import {
  AVISO_AO_BARRAR,
  CHAVE_DA_ULTIMA_TURMA,
  TEXTO_DE_ESPERA,
  avisoAoBarrar,
  estadoAoBarrar,
  guardarUltimaTurma,
  lerUltimaTurma,
  turmaParaAbrir,
} from './orientacaoDaEquipe'

describe('aviso ao barrar por papel (CO4)', () => {
  it('aparece só com a marca do PrivateRoute', () => {
    expect(avisoAoBarrar(estadoAoBarrar())).toBe(AVISO_AO_BARRAR)
    expect(avisoAoBarrar(null)).toBeNull()
    expect(avisoAoBarrar({ from: '/x' })).toBeNull()
    expect(avisoAoBarrar({ barradoPorPapel: 'true' })).toBeNull()
  })

  it('não diz qual papel faltou', () => {
    expect(AVISO_AO_BARRAR).not.toMatch(/professor|coordena|admin|aluno/i)
  })
})

describe('texto de espera do professor (PR0)', () => {
  it('diz quem aprova nos dois casos e o que fazer se demorar', () => {
    expect(TEXTO_DE_ESPERA).toMatch(/coordenação da sua escola/)
    expect(TEXTO_DE_ESPERA).toMatch(/equipe Adapt2Learn/)
    expect(TEXTO_DE_ESPERA).toMatch(/Se demorar/)
  })
})

describe('qual turma abrir (PR2)', () => {
  const turmas = [
    { id: 'a', criadaEm: '2026-11-01T10:00:00Z' },
    { id: 'b', criadaEm: '2026-12-01T10:00:00Z' },
    { id: 'c', criadaEm: null },
  ]

  it('a última vista, se ainda existe', () => {
    expect(turmaParaAbrir(turmas, 'a')).toBe('a')
  })

  it('sem última (ou sumida), a mais recente', () => {
    expect(turmaParaAbrir(turmas)).toBe('b')
    expect(turmaParaAbrir(turmas, 'apagada')).toBe('b')
  })

  it('sem data nenhuma, a primeira; lista vazia, nada', () => {
    expect(turmaParaAbrir([{ id: 'x' }, { id: 'y' }])).toBe('x')
    expect(turmaParaAbrir([])).toBe('')
    expect(turmaParaAbrir(undefined)).toBe('')
  })

  it('uma turma só abre ela', () => {
    expect(turmaParaAbrir([{ id: 'u' }])).toBe('u')
  })
})

describe('última turma no aparelho', () => {
  it('guarda e lê só o id', () => {
    const mapa = new Map()
    const armazenamento = { getItem: k => mapa.get(k) ?? null, setItem: (k, v) => mapa.set(k, v) }
    expect(lerUltimaTurma(armazenamento)).toBe('')
    guardarUltimaTurma(armazenamento, 't1')
    expect(mapa.get(CHAVE_DA_ULTIMA_TURMA)).toBe('t1')
    expect(lerUltimaTurma(armazenamento)).toBe('t1')
  })

  it('aparelho sem armazenamento não quebra', () => {
    const quebrado = {
      getItem: () => {
        throw new Error('negado')
      },
      setItem: () => {
        throw new Error('cota')
      },
    }
    expect(lerUltimaTurma(quebrado)).toBe('')
    expect(() => guardarUltimaTurma(quebrado, 't1')).not.toThrow()
    expect(lerUltimaTurma(undefined)).toBe('')
  })
})

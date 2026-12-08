import { describe, expect, it } from 'vitest'
import { escolaInicial } from './escolaInicial'

const ESCOLAS = [
  { id: 'Escola Sintética A', nome: 'Escola Sintética A' },
  { id: 'Escola Sintética B', nome: 'Escola Sintética B' },
]

describe('escolaInicial', () => {
  it('professor abre na própria escola, com ou sem lista', () => {
    expect(escolaInicial({ role: 'teacher', school_id: 'Escola Sintética B' }, ESCOLAS)).toBe(
      'Escola Sintética B'
    )
    expect(escolaInicial({ role: 'teacher', school_id: 'Escola Sintética B' })).toBe(
      'Escola Sintética B'
    )
  })

  it('admin abre na primeira escola da lista, mesmo com escola no perfil', () => {
    expect(escolaInicial({ role: 'admin', school_id: 'Escola Sintética B' }, ESCOLAS)).toBe(
      'Escola Sintética A'
    )
  })

  it.each([null, undefined, {}, { role: 'teacher' }, { role: 'teacher', school_id: '' }])(
    'sem perfil ou sem escola cai na primeira da lista: %j',
    profile => {
      expect(escolaInicial(profile, ESCOLAS)).toBe('Escola Sintética A')
    }
  )

  it('sem lista (ainda carregando ou com erro), nenhuma escola: não há lista fixa', () => {
    expect(escolaInicial({ role: 'admin' })).toBe('')
    expect(escolaInicial({ role: 'admin' }, [])).toBe('')
  })
})

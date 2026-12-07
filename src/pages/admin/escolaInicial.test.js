import { describe, expect, it } from 'vitest'
import { SCHOOLS } from '../../constants/schools'
import { escolaInicial } from './escolaInicial'

describe('escolaInicial', () => {
  it('professor abre na própria escola', () => {
    expect(escolaInicial({ role: 'teacher', school_id: 'Messias Pedreiro' })).toBe(
      'Messias Pedreiro'
    )
  })

  it('admin mantém o padrão de antes, mesmo com escola no perfil', () => {
    expect(escolaInicial({ role: 'admin', school_id: 'Messias Pedreiro' })).toBe(SCHOOLS[1])
  })

  it.each([null, undefined, {}, { role: 'teacher' }, { role: 'teacher', school_id: '' }])(
    'sem perfil ou sem escola cai no padrão: %j',
    profile => {
      expect(escolaInicial(profile)).toBe(SCHOOLS[1])
    }
  )
})

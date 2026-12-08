import { describe, expect, it } from 'vitest'
import { PAPEIS_DA_ESCOLA, podeGerirEscola } from './papeisDaEscola'

describe('podeGerirEscola', () => {
  it.each([
    [{ role: 'school_admin' }, true],
    [{ role: 'admin' }, true],
    // A marca com papel de professor segue pelo /admin (aba Professores).
    [{ role: 'teacher', platform_admin: true }, false],
    [{ role: 'teacher' }, false],
    [{ role: 'teacher_pending' }, false],
    [{ role: 'student' }, false],
    [{ role: 'student', platform_admin: 'true' }, false],
    [{}, false],
    [null, false],
    [undefined, false],
  ])('%j → %s', (perfil, pode) => {
    expect(podeGerirEscola(perfil)).toBe(pode)
  })

  it('a lista é congelada', () => {
    expect(Object.isFrozen(PAPEIS_DA_ESCOLA)).toBe(true)
  })
})

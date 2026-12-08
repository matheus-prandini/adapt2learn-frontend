import { describe, expect, it } from 'vitest'
import { PAPEIS_DO_PAINEL, podeVerPainelDaTurma } from './papeisDoPainel'

describe('podeVerPainelDaTurma', () => {
  it('aceita a equipe que o backend aceita', () => {
    expect(podeVerPainelDaTurma('teacher')).toBe(true)
    expect(podeVerPainelDaTurma('school_admin')).toBe(true)
    expect(podeVerPainelDaTurma('admin')).toBe(true)
  })

  it('recusa aluno, professor em aprovação e perfil sem papel', () => {
    expect(podeVerPainelDaTurma('student')).toBe(false)
    expect(podeVerPainelDaTurma('teacher_pending')).toBe(false)
    expect(podeVerPainelDaTurma(undefined)).toBe(false)
    expect(podeVerPainelDaTurma(null)).toBe(false)
    expect(podeVerPainelDaTurma('')).toBe(false)
  })

  it('não confunde caixa nem aceita papel parecido', () => {
    expect(podeVerPainelDaTurma('Teacher')).toBe(false)
    expect(podeVerPainelDaTurma('school_admin ')).toBe(false)
  })

  it('inclui o school_admin, que fica fora de TEACHER_ROLES (área de criação)', () => {
    expect(PAPEIS_DO_PAINEL).toEqual(['teacher', 'school_admin', 'admin'])
  })

  it('a lista não pode ser alterada em tempo de execução', () => {
    expect(Object.isFrozen(PAPEIS_DO_PAINEL)).toBe(true)
  })
})

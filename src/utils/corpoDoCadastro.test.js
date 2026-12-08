import { describe, it, expect } from 'vitest'
import { corpoDoCadastroPorEmail, perfilDoCadastro } from './corpoDoCadastro'

// Valores sintéticos.
const aluno = {
  name: 'Aluno Teste',
  email: 'aluno@exemplo.test',
  role: 'student',
  birthDate: '2012-01-01',
  school: 'Escola_Sintetica',
  grade: '7º ano',
}

describe('corpoDoCadastroPorEmail', () => {
  it('leva exatamente os campos do perfil, para aluno', () => {
    expect(corpoDoCadastroPorEmail(aluno)).toEqual({
      name: 'Aluno Teste',
      mail: 'aluno@exemplo.test',
      role: 'student',
      birth_date: '2012-01-01',
      school_id: 'Escola_Sintetica',
      grade_level: '7º ano',
    })
  })

  it('não leva a senha, mesmo quando ela vem junto', () => {
    const corpo = corpoDoCadastroPorEmail({ ...aluno, password: 'x', senha: 'y' })
    expect(corpo).not.toHaveProperty('password')
    expect(corpo).not.toHaveProperty('senha')
    expect(JSON.stringify(corpo)).not.toMatch(/"x"|"y"/)
  })

  it('professor não leva série', () => {
    const corpo = corpoDoCadastroPorEmail({ ...aluno, role: 'teacher' })
    expect(corpo).not.toHaveProperty('grade_level')
    expect(corpo.role).toBe('teacher')
  })
})

describe('perfilDoCadastro (cadastro pelo Google)', () => {
  it('não leva nome, e-mail nem senha', () => {
    const corpo = perfilDoCadastro({ ...aluno, password: 'x' })
    expect(Object.keys(corpo).sort()).toEqual(
      ['birth_date', 'grade_level', 'role', 'school_id'].sort()
    )
  })
})

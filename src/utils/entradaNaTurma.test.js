import { describe, expect, it } from 'vitest'
import {
  codigoCompleto,
  limparCodigo,
  mensagemDaEntrada,
  situacaoDaTurma,
  turmaDoPerfil,
} from './entradaNaTurma'

describe('limparCodigo', () => {
  it.each([
    ['048213', '048213'],
    ['048 213', '048213'],
    ['048-213', '048213'],
    [' 0 4 8 2 1 3 ', '048213'],
    ['0482139', '048213'],
    ['04a8', '048'],
    ['', ''],
    [null, ''],
    [48213, ''],
  ])('%j → %j', (entrada, saida) => {
    expect(limparCodigo(entrada)).toBe(saida)
  })
})

describe('codigoCompleto', () => {
  it('só seis dígitos', () => {
    expect(codigoCompleto('048213')).toBe(true)
    expect(codigoCompleto('000000')).toBe(true)
    expect(codigoCompleto('04821')).toBe(false)
    expect(codigoCompleto('048 213')).toBe(false)
    expect(codigoCompleto(undefined)).toBe(false)
  })
})

describe('mensagemDaEntrada', () => {
  it('código errado, vencido ou de turma fechada: a mesma frase', () => {
    expect(mensagemDaEntrada({ status: 404 })).toBe(
      'Código não encontrado. Confira com o professor.'
    )
    expect(mensagemDaEntrada({ status: 422 })).toBe(mensagemDaEntrada({ status: 404 }))
  })
  it('troca de escola recusada (adapt2learn#305): não manda tentar de novo', () => {
    const frase = mensagemDaEntrada({ status: 409 })
    expect(frase).toBe('Para trocar de escola, fale com a coordenação.')
    expect(frase).not.toMatch(/tente de novo/i)
  })
  it('limite de tentativas', () => {
    expect(mensagemDaEntrada({ status: 429 })).toBe(
      'Muitas tentativas. Espere um pouco e tente de novo.'
    )
  })
  it('conta que não é de aluno e sessão vencida', () => {
    expect(mensagemDaEntrada({ status: 403 })).toBe('Só conta de aluno entra em turma com código.')
    expect(mensagemDaEntrada({ status: 401 })).toBe('Sua sessão acabou. Entre de novo.')
  })
  it.each([{ status: 500 }, { status: 503 }, {}, null, undefined])(
    'qualquer outra falha: tentar de novo (%j)',
    erro => {
      expect(mensagemDaEntrada(erro)).toBe('Não deu para entrar agora. Tente de novo.')
    }
  )
  it('nenhuma mensagem passa de 60 caracteres (leitura curta)', () => {
    for (const status of [401, 403, 404, 409, 429, 500]) {
      expect(mensagemDaEntrada({ status }).length).toBeLessThanOrEqual(60)
    }
  })
})

describe('turmaDoPerfil (#136, adapt2learn#354)', () => {
  it('lê id e nome da turma', () => {
    expect(turmaDoPerfil({ turma: { class_id: 'c1', nome: ' 6º A ' } })).toEqual({
      classId: 'c1',
      nome: '6º A',
    })
  })
  it('sem o campo, null ou sem nome: null (o painel fica como antes)', () => {
    expect(turmaDoPerfil({})).toBeNull()
    expect(turmaDoPerfil({ turma: null })).toBeNull()
    expect(turmaDoPerfil({ turma: { class_id: 'c1', nome: '' } })).toBeNull()
    expect(turmaDoPerfil({ turma: 'turma' })).toBeNull()
    expect(turmaDoPerfil(null)).toBeNull()
  })
  it('sem id ainda mostra o nome', () => {
    expect(turmaDoPerfil({ turma: { nome: '7º B' } })).toEqual({ classId: '', nome: '7º B' })
  })
})

describe('situacaoDaTurma (#136)', () => {
  const aluno = { role: 'student', school_id: 'escola-sintetica' }
  it('aluno sem escola vê o código no lugar do aviso', () => {
    expect(situacaoDaTurma({ role: 'student' })).toBe('sem-escola')
    expect(situacaoDaTurma({ role: 'student', school_id: '  ' })).toBe('sem-escola')
    expect(situacaoDaTurma({ role: 'student', school_id: null })).toBe('sem-escola')
  })
  it('aluno com escola e turma no /me', () => {
    expect(situacaoDaTurma({ ...aluno, turma: { class_id: 'c1', nome: '6º A' } })).toBe('com-turma')
  })
  it('aluno com escola, sem turma ou com backend antigo: código aberto, como antes', () => {
    expect(situacaoDaTurma(aluno)).toBe('sem-turma')
    expect(situacaoDaTurma({ ...aluno, turma: null })).toBe('sem-turma')
  })
  it('quem não é aluno não recebe o código', () => {
    expect(situacaoDaTurma({ role: 'teacher' })).toBe('nao-aluno')
    expect(situacaoDaTurma({ role: 'admin', school_id: 'x' })).toBe('nao-aluno')
    expect(situacaoDaTurma(null)).toBe('nao-aluno')
  })
})

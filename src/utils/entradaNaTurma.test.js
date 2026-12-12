import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  AVISO_EQUIPE_SEM_ESCOLA,
  AVISO_PERFIL_NAO_CARREGOU,
  AVISO_PROFESSOR_SEM_ESCOLA,
  EXPLICACAO_SEM_ESCOLA,
  codigoCompleto,
  limparCodigo,
  mensagemDaEntrada,
  orientacaoSemEscola,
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

describe('orientacaoSemEscola (#220, atrito AL2)', () => {
  it('com escola no perfil, nada a orientar', () => {
    expect(orientacaoSemEscola({ role: 'student', school_id: 'esc-sintetica' })).toBeNull()
    expect(orientacaoSemEscola({ role: 'teacher', school_id: 'esc-sintetica' })).toBeNull()
  })

  it('aluno sem escola recebe o campo do código, com a frase curta acima', () => {
    for (const school_id of [undefined, null, '', '   ', 42]) {
      expect(orientacaoSemEscola({ role: 'student', school_id })).toEqual({
        tipo: 'codigo',
        texto: EXPLICACAO_SEM_ESCOLA,
      })
    }
  })

  it('professor (aprovado ou em aprovação) sem escola: convite ou aprovação da coordenação', () => {
    for (const role of ['teacher', 'teacher_pending']) {
      expect(orientacaoSemEscola({ role })).toEqual({
        tipo: 'aviso',
        texto: AVISO_PROFESSOR_SEM_ESCOLA,
      })
    }
  })

  it('coordenação, admin ou papel desconhecido sem escola: a equipe da plataforma', () => {
    for (const role of ['school_admin', 'admin', 'outro', undefined]) {
      expect(orientacaoSemEscola({ role })).toEqual({
        tipo: 'aviso',
        texto: AVISO_EQUIPE_SEM_ESCOLA,
      })
    }
  })

  it('perfil que não carregou não é tratado como falta de escola', () => {
    for (const perfil of [null, undefined, 'x']) {
      expect(orientacaoSemEscola(perfil)).toEqual({
        tipo: 'aviso',
        texto: AVISO_PERFIL_NAO_CARREGOU,
      })
    }
  })

  it('nenhuma mensagem manda "falar com o administrador", e a do aluno é curta', () => {
    const textos = [
      EXPLICACAO_SEM_ESCOLA,
      AVISO_PROFESSOR_SEM_ESCOLA,
      AVISO_EQUIPE_SEM_ESCOLA,
      AVISO_PERFIL_NAO_CARREGOU,
    ]
    for (const t of textos) expect(t).not.toMatch(/administrador/i)
    expect(EXPLICACAO_SEM_ESCOLA).toMatch(/código/)
    expect(EXPLICACAO_SEM_ESCOLA.split(/\s+/).length).toBeLessThanOrEqual(16)
  })

  it('a frase antiga sumiu das telas', () => {
    for (const arquivo of ['../pages/GameSelect.jsx', '../pages/TeacherCreation.jsx']) {
      const fonte = readFileSync(new URL(arquivo, import.meta.url), 'utf8')
      expect(fonte).not.toMatch(/Fale com o administrador/)
      expect(fonte).toMatch(/orientacaoSemEscola\(profile\)/)
    }
  })
})

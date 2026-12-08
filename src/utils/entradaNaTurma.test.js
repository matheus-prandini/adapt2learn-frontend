import { describe, expect, it } from 'vitest'
import { codigoCompleto, limparCodigo, mensagemDaEntrada } from './entradaNaTurma'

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

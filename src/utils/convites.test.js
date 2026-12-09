import { describe, expect, it } from 'vitest'
import {
  emailParecido,
  mensagemDaRevogacao,
  mensagemDoConvite,
  ordemDosConvites,
  podeRevogar,
  situacaoDoConvite,
} from './convites'

describe('emailParecido', () => {
  it.each([
    ['prof@exemplo.org', true],
    ['  prof@exemplo.org ', true],
    ['prof@exemplo', false],
    ['prof exemplo.org', false],
    ['@exemplo.org', false],
    ['', false],
    [null, false],
  ])('%j → %s', (email, ok) => {
    expect(emailParecido(email)).toBe(ok)
  })
})

describe('situacaoDoConvite', () => {
  it('usado vence tudo', () => {
    expect(situacaoDoConvite({ usado: true, valido: true, expiraEm: null })).toEqual({
      tipo: 'usado',
      texto: 'Já usado',
    })
  })
  it('válido com a data em Brasília', () => {
    expect(
      situacaoDoConvite({ usado: false, valido: true, expiraEm: '2027-01-07T02:00:00Z' })
    ).toEqual({ tipo: 'valido', texto: 'Vale até 06/01/2027' })
  })
  it('vencido, com e sem data', () => {
    expect(
      situacaoDoConvite({ usado: false, valido: false, expiraEm: '2026-11-30T12:00:00Z' })
    ).toEqual({ tipo: 'vencido', texto: 'Venceu em 30/11/2026' })
    expect(situacaoDoConvite({ usado: false, valido: false, expiraEm: null }).texto).toBe('Vencido')
  })
})

describe('mensagemDoConvite', () => {
  it.each([
    [409, 'Este e-mail já usou o convite. O papel dele muda na lista de professores.'],
    [422, 'E-mail inválido.'],
    [403, 'Você só convida professores para a sua escola.'],
    [404, 'Escola não encontrada no cadastro.'],
  ])('%s', (status, msg) => {
    expect(mensagemDoConvite({ status })).toBe(msg)
  })
  it('outro erro usa a mensagem que veio, ou uma padrão', () => {
    expect(mensagemDoConvite({ status: 500, message: 'Serviço fora.' })).toBe('Serviço fora.')
    expect(mensagemDoConvite(null)).toBe('Não foi possível convidar.')
  })
})

describe('ordemDosConvites', () => {
  it('válidos, vencidos, usados; e-mail em ordem dentro de cada grupo', () => {
    const lista = [
      { email: 'c@exemplo.org', usado: true, valido: false, expiraEm: null },
      { email: 'b@exemplo.org', usado: false, valido: false, expiraEm: null },
      { email: 'z@exemplo.org', usado: false, valido: true, expiraEm: null },
      { email: 'a@exemplo.org', usado: false, valido: true, expiraEm: null },
    ]
    expect(ordemDosConvites(lista).map(c => c.email)).toEqual([
      'a@exemplo.org',
      'z@exemplo.org',
      'b@exemplo.org',
      'c@exemplo.org',
    ])
  })
})

describe('podeRevogar', () => {
  it('válido e vencido saem; usado não (a conta já existe)', () => {
    expect(podeRevogar({ usado: false, valido: true })).toBe(true)
    expect(podeRevogar({ usado: false, valido: false })).toBe(true)
    expect(podeRevogar({ usado: true, valido: false })).toBe(false)
  })
})

describe('mensagemDaRevogacao', () => {
  it('409: já usado, aponta para a lista da equipe', () => {
    expect(mensagemDaRevogacao({ status: 409 })).toBe(
      'Este convite já foi usado. Mude o papel da pessoa na lista da equipe.'
    )
  })
  it('403: outra escola', () => {
    expect(mensagemDaRevogacao({ status: 403 })).toBe('Você só remove convites da sua escola.')
  })
  it('outro erro: a mensagem dele, ou a padrão', () => {
    expect(mensagemDaRevogacao({ status: 500, message: 'Erro no servidor.' })).toBe(
      'Erro no servidor.'
    )
    expect(mensagemDaRevogacao(null)).toBe('Não foi possível remover o convite.')
  })
})

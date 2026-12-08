import { describe, it, expect } from 'vitest'
import { mensagemDeErroDeAuth, ERRO_GENERICO_DE_AUTH } from './erroDeAuth'

// Forma do erro do Firebase Auth: code + frase do SDK em inglês.
const firebase = code => {
  const e = new Error(`Firebase: Error (${code}).`)
  e.code = code
  return e
}

const CODIGOS = [
  'auth/invalid-credential',
  'auth/wrong-password',
  'auth/user-not-found',
  'auth/invalid-email',
  'auth/missing-password',
  'auth/email-already-in-use',
  'auth/weak-password',
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/popup-blocked',
  'auth/too-many-requests',
  'auth/network-request-failed',
  'auth/user-disabled',
]

describe('mensagemDeErroDeAuth', () => {
  it.each(CODIGOS)('%s vira frase própria, sem o texto do SDK', code => {
    const msg = mensagemDeErroDeAuth(firebase(code))
    expect(msg).not.toBe(ERRO_GENERICO_DE_AUTH)
    expect(msg).not.toMatch(/Firebase|Error|auth\//)
  })

  it('senha errada e usuário inexistente dão a mesma frase', () => {
    const a = mensagemDeErroDeAuth(firebase('auth/wrong-password'))
    expect(mensagemDeErroDeAuth(firebase('auth/user-not-found'))).toBe(a)
    expect(mensagemDeErroDeAuth(firebase('auth/invalid-credential'))).toBe(a)
  })

  it('código auth desconhecido vira a frase genérica, nunca o texto do SDK', () => {
    expect(mensagemDeErroDeAuth(firebase('auth/algo-novo'))).toBe(ERRO_GENERICO_DE_AUTH)
  })

  it('erro da API (com status) mantém a mensagem já traduzida', () => {
    const e = new Error('Usuário já cadastrado')
    e.status = 400
    expect(mensagemDeErroDeAuth(e)).toBe('Usuário já cadastrado')
  })

  it('controle negativo: erro sem code nem status não vaza a mensagem', () => {
    expect(mensagemDeErroDeAuth(new Error('TypeError: x is undefined'))).toBe(ERRO_GENERICO_DE_AUTH)
  })

  it('valores estranhos não quebram', () => {
    for (const v of [
      null,
      undefined,
      'texto',
      42,
      {},
      { code: 7 },
      { status: 500, message: ' ' },
    ]) {
      expect(mensagemDeErroDeAuth(v)).toBe(ERRO_GENERICO_DE_AUTH)
    }
  })
})

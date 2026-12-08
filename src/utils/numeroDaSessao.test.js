import { describe, expect, it } from 'vitest'
import { numeroDaSessao } from './numeroDaSessao'

describe('numeroDaSessao', () => {
  it('aceita inteiro positivo', () => {
    expect(numeroDaSessao('1')).toBe(1)
    expect(numeroDaSessao('12')).toBe(12)
    expect(numeroDaSessao(' 4 ')).toBe(4)
  })

  it.each([
    null,
    undefined,
    '',
    '0',
    '00',
    '-1',
    '1.5',
    '1e3',
    'abc',
    '3a',
    '٣',
    '07',
    '1234567890',
  ])('recusa %j: ausente, zero, negativo, texto ou fora do formato', bruto => {
    expect(numeroDaSessao(bruto)).toBeNull()
  })
})

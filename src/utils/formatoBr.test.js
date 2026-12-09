import { describe, it, expect } from 'vitest'
import { porcentagemBr, numeroBr, dataBr } from './formatoBr'

describe('porcentagemBr (#141)', () => {
  it('vírgula decimal e uma casa', () => {
    expect(porcentagemBr(0.725)).toBe('72,5%')
    expect(porcentagemBr(1)).toBe('100,0%')
    expect(porcentagemBr(0)).toBe('0,0%')
  })
  it('vazio ou não número: 0,0%', () => {
    expect(porcentagemBr(undefined)).toBe('0,0%')
    expect(porcentagemBr(null)).toBe('0,0%')
    expect(porcentagemBr(NaN)).toBe('0,0%')
    expect(porcentagemBr('0.5')).toBe('0,0%')
  })
})

describe('numeroBr', () => {
  it('decimal com vírgula, até duas casas; inteiro sem casas', () => {
    expect(numeroBr(3.14159)).toBe('3,14')
    expect(numeroBr(12)).toBe('12')
    expect(numeroBr(1234.5)).toBe('1.234,5')
  })
  it('texto passa; vazio vira travessão', () => {
    expect(numeroBr('n/d')).toBe('n/d')
    expect(numeroBr(null)).toBe('—')
    expect(numeroBr(undefined)).toBe('—')
  })
})

describe('dataBr', () => {
  it('dia/mês/ano, sem andar de dia por fuso', () => {
    expect(dataBr('2026-12-08')).toBe('08/12/2026')
    expect(dataBr('2026-01-01T00:30:00Z')).toBe('01/01/2026')
  })
  it('curta: dia/mês', () => {
    expect(dataBr('2026-12-08', { curta: true })).toBe('08/12')
  })
  it('o que não é data ISO passa como está', () => {
    expect(dataBr('ontem')).toBe('ontem')
    expect(dataBr(undefined)).toBe(undefined)
  })
})

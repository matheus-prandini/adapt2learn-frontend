import { describe, it, expect } from 'vitest'
import { numeroParaFala, trechosParaLer, vozEmPortugues, podeOuvir } from './leituraEmVozAlta'

describe('numeroParaFala', () => {
  it('lê o sinal de menos como palavra', () => {
    expect(numeroParaFala('-3')).toBe('menos 3')
    expect(numeroParaFala('− 7')).toBe('menos 7')
  })
  it('troca ponto decimal por vírgula', () => {
    expect(numeroParaFala('2.5')).toBe('2,5')
    expect(numeroParaFala('-0,25')).toBe('menos 0,25')
  })
  it('deixa número inteiro e texto como estão', () => {
    expect(numeroParaFala('12')).toBe('12')
    expect(numeroParaFala(' Mais ou menos ')).toBe('Mais ou menos')
    expect(numeroParaFala('1/2')).toBe('1/2')
    expect(numeroParaFala('3-2')).toBe('3-2')
  })
  it('vazio e nulo viram texto vazio', () => {
    expect(numeroParaFala('')).toBe('')
    expect(numeroParaFala(null)).toBe('')
  })
})

describe('trechosParaLer', () => {
  it('lê o enunciado e depois cada alternativa com o número dela', () => {
    expect(trechosParaLer('Quanto é 7 + 5?', ['12', '15', 10])).toEqual([
      'Quanto é 7 + 5?',
      'Alternativa 1: 12',
      'Alternativa 2: 15',
      'Alternativa 3: 10',
    ])
  })
  it('sem alternativas, só o enunciado (aquecimento)', () => {
    expect(trechosParaLer('  Leia o exemplo.  ')).toEqual(['Leia o exemplo.'])
  })
  it('a numeração segue a posição na tela, mesmo pulando alternativa vazia', () => {
    expect(trechosParaLer('E?', ['1', '', null, '-2'])).toEqual([
      'E?',
      'Alternativa 1: 1',
      'Alternativa 4: menos 2',
    ])
  })
  it('enunciado vazio ou estranho não vira trecho', () => {
    expect(trechosParaLer('', [])).toEqual([])
    expect(trechosParaLer(undefined, ['3'])).toEqual(['Alternativa 1: 3'])
    expect(trechosParaLer({ q: 'x' }, 'não é lista')).toEqual([])
    expect(trechosParaLer('E?', [NaN, Infinity])).toEqual(['E?'])
  })
})

describe('vozEmPortugues', () => {
  const en = { lang: 'en-US', name: 'en' }
  const pt = { lang: 'pt-PT', name: 'pt' }
  const br = { lang: 'pt-BR', name: 'br' }
  it('prefere pt-BR', () => {
    expect(vozEmPortugues([en, pt, br])).toBe(br)
  })
  it('aceita outro português quando não há pt-BR', () => {
    expect(vozEmPortugues([en, pt])).toBe(pt)
    expect(vozEmPortugues([{ lang: 'pt_BR' }])).toEqual({ lang: 'pt_BR' })
    expect(vozEmPortugues([{ lang: 'PT' }])).toEqual({ lang: 'PT' })
  })
  it('sem voz em português, null', () => {
    expect(vozEmPortugues([en, { lang: 'ptx' }])).toBeNull()
    expect(vozEmPortugues([])).toBeNull()
    expect(vozEmPortugues(null)).toBeNull()
    expect(vozEmPortugues(undefined)).toBeNull()
  })
})

describe('podeOuvir', () => {
  const vozes = [{ lang: 'pt-BR' }]
  it('aparece só com a escola ligada, síntese e voz em português', () => {
    expect(podeOuvir({ ligado: true, temSintese: true, vozes })).toBe(true)
  })
  it('cada condição faltando esconde o botão', () => {
    expect(podeOuvir({ ligado: false, temSintese: true, vozes })).toBe(false)
    expect(podeOuvir({ ligado: 'true', temSintese: true, vozes })).toBe(false)
    expect(podeOuvir({ ligado: undefined, temSintese: true, vozes })).toBe(false)
    expect(podeOuvir({ ligado: true, temSintese: false, vozes })).toBe(false)
    expect(podeOuvir({ ligado: true, temSintese: true, vozes: [{ lang: 'en-US' }] })).toBe(false)
    expect(podeOuvir({ ligado: true, temSintese: true, vozes: [] })).toBe(false)
    expect(podeOuvir()).toBe(false)
  })
})

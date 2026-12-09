import { describe, expect, it } from 'vitest'
import { recursoLigado } from './recursos'
import { normalizarOferta, SEM_RESTRICAO } from './contentOptions'

describe('recursoLigado (#182)', () => {
  it('ligado quando o nome está na oferta normalizada (aluno)', () => {
    const oferta = normalizarOferta({ restrita: false, recursos_ligados: ['painel_novo'] })
    expect(recursoLigado('painel_novo', oferta)).toBe(true)
  })

  it('ligado quando o nome está no /me (equipe)', () => {
    expect(recursoLigado('painel_novo', { recursos_ligados: ['x', 'painel_novo'] })).toBe(true)
  })

  it('controle negativo: chave ausente, lista vazia ou nome diferente = desligado', () => {
    expect(recursoLigado('painel_novo', {})).toBe(false)
    expect(recursoLigado('painel_novo', { recursos_ligados: [] })).toBe(false)
    expect(recursoLigado('painel_novo', { recursos_ligados: ['painel_velho'] })).toBe(false)
    expect(recursoLigado('painel_novo', normalizarOferta({ restrita: false }))).toBe(false)
  })

  it('erro na leitura da oferta (SEM_RESTRICAO) = desligado', () => {
    expect(recursoLigado('painel_novo', SEM_RESTRICAO)).toBe(false)
  })

  it('nada de casar por pedaço, caixa ou nome vazio', () => {
    const fonte = { recursos_ligados: ['painel_novo'] }
    expect(recursoLigado('painel', fonte)).toBe(false)
    expect(recursoLigado('PAINEL_NOVO', fonte)).toBe(false)
    expect(recursoLigado('', { recursos_ligados: [''] })).toBe(false)
    expect(recursoLigado(undefined, fonte)).toBe(false)
  })

  it('fonte nula ou lista que não é lista = desligado', () => {
    expect(recursoLigado('painel_novo', null)).toBe(false)
    expect(recursoLigado('painel_novo', undefined)).toBe(false)
    expect(recursoLigado('painel_novo', { recursos_ligados: 'painel_novo' })).toBe(false)
  })
})

describe('normalizarOferta: recursos_ligados (#182)', () => {
  it('com restrição, a lista vem junto; itens que não são texto saem', () => {
    const o = normalizarOferta({ restrita: true, jogos: null, recursos_ligados: ['a', 1, '', 'b'] })
    expect(o.recursosLigados).toEqual(['a', 'b'])
  })
  it('sem a chave ou resposta estranha: lista vazia, e SEM_RESTRICAO continua o mesmo objeto', () => {
    expect(normalizarOferta({ restrita: false })).toBe(SEM_RESTRICAO)
    expect(normalizarOferta(null).recursosLigados).toEqual([])
    expect(normalizarOferta({ restrita: true }).recursosLigados).toEqual([])
  })
})

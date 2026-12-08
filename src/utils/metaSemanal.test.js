import { describe, expect, it } from 'vitest'
import { barraDaMeta, normalizarProgresso } from './metaSemanal'

describe('normalizarProgresso', () => {
  it('meta desligada (meta_minutos null), como volta para a escola sem meta e a escola com estudo', () => {
    // MeuProgresso com a meta desligada traz só meta_minutos: null.
    expect(normalizarProgresso({ meta_minutos: null })).toBeNull()
    expect(normalizarProgresso({})).toBeNull()
    expect(normalizarProgresso(null)).toBeNull()
    expect(normalizarProgresso(undefined)).toBeNull()
  })
  it('meta torta (0, negativa, texto, fração) também não aparece', () => {
    for (const m of [0, -10, '60', 1.5, true]) {
      expect(normalizarProgresso({ meta_minutos: m, minutos_praticados: 10 })).toBeNull()
    }
  })
  it('meta ligada', () => {
    expect(
      normalizarProgresso({
        meta_minutos: 60,
        minutos_praticados: 20,
        tentativas_sem_tempo: 2,
        atingiu: false,
        semana_desde: '2026-12-07T03:00:00Z',
        leitura_cortada: false,
      })
    ).toEqual({ metaMinutos: 60, minutosPraticados: 20, atingiu: false, tentativasSemTempo: 2 })
  })
  it('sem minutos praticados conta 0; sem atingiu, usa a mesma régua', () => {
    expect(normalizarProgresso({ meta_minutos: 30 })).toMatchObject({
      minutosPraticados: 0,
      atingiu: false,
    })
    expect(normalizarProgresso({ meta_minutos: 30, minutos_praticados: 30 }).atingiu).toBe(true)
  })
  it('o atingiu do backend vale mais que a conta daqui', () => {
    expect(
      normalizarProgresso({ meta_minutos: 30, minutos_praticados: 40, atingiu: false }).atingiu
    ).toBe(false)
  })
})

describe('barraDaMeta', () => {
  it('sem meta, sem barra', () => {
    expect(barraDaMeta(null)).toBeNull()
  })
  it('no meio da semana', () => {
    const b = barraDaMeta({ metaMinutos: 60, minutosPraticados: 15, atingiu: false })
    expect(b).toMatchObject({ valor: 15, max: 60, percentual: 25, rotulo: '15 de 60 min' })
    expect(b.textoParaLeitor).toBe('Meta da semana: 15 de 60 minutos')
  })
  it('passou da meta: a barra para em cheia, o número mostra o real', () => {
    const b = barraDaMeta({ metaMinutos: 60, minutosPraticados: 90, atingiu: true })
    expect(b).toMatchObject({ valor: 60, max: 60, percentual: 100, rotulo: '90 de 60 min' })
    expect(b.textoParaLeitor).toMatch(/cumprida/)
  })
  it('zero minutos', () => {
    expect(barraDaMeta({ metaMinutos: 60, minutosPraticados: 0, atingiu: false })).toMatchObject({
      valor: 0,
      percentual: 0,
    })
  })
  it('o texto não fala de colegas, posição nem ranking', () => {
    const b = barraDaMeta({ metaMinutos: 60, minutosPraticados: 15, atingiu: false })
    expect(JSON.stringify(b)).not.toMatch(/colega|turma|posição|lugar|ranking|º/i)
  })
})

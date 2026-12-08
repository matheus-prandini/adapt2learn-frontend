import { describe, expect, it } from 'vitest'
import {
  META_MAXIMA,
  META_MINIMA,
  celulaDaMeta,
  lerCampoDeMinutos,
  podeMudarMeta,
} from './metaDaEscola'

describe('celulaDaMeta', () => {
  it('sem meta, sem célula', () => {
    expect(celulaDaMeta(null)).toBeNull()
  })
  it('abaixo da meta é marcado; quem chegou não', () => {
    expect(celulaDaMeta({ metaMinutos: 60, minutosPraticados: 20, atingiu: false })).toEqual({
      texto: '20 de 60 min',
      abaixo: true,
    })
    expect(celulaDaMeta({ metaMinutos: 60, minutosPraticados: 60, atingiu: true }).abaixo).toBe(
      false
    )
  })
})

describe('lerCampoDeMinutos', () => {
  it('vazio desliga', () => {
    expect(lerCampoDeMinutos('')).toEqual({ ok: true, minutos: null })
    expect(lerCampoDeMinutos('   ')).toEqual({ ok: true, minutos: null })
    expect(lerCampoDeMinutos(undefined)).toEqual({ ok: true, minutos: null })
  })
  it('limites do backend', () => {
    expect(META_MINIMA).toBe(5)
    expect(META_MAXIMA).toBe(600)
    expect(lerCampoDeMinutos('5')).toEqual({ ok: true, minutos: 5 })
    expect(lerCampoDeMinutos(' 600 ')).toEqual({ ok: true, minutos: 600 })
    expect(lerCampoDeMinutos('4').ok).toBe(false)
    expect(lerCampoDeMinutos('601').ok).toBe(false)
  })
  it('recusa fração, negativo, texto e notação científica', () => {
    for (const t of ['1.5', '60,5', '-10', 'sessenta', '6e1', '0x3c']) {
      expect(lerCampoDeMinutos(t).ok).toBe(false)
    }
  })
})

describe('podeMudarMeta', () => {
  it('school_admin e a marca platform_admin', () => {
    expect(podeMudarMeta({ role: 'school_admin' })).toBe(true)
    expect(podeMudarMeta({ role: 'admin', platform_admin: true })).toBe(true)
  })
  it('professor, admin sem marca, aluno e perfil vazio não', () => {
    expect(podeMudarMeta({ role: 'teacher' })).toBe(false)
    expect(podeMudarMeta({ role: 'admin', platform_admin: false })).toBe(false)
    expect(podeMudarMeta({ role: 'student' })).toBe(false)
    expect(podeMudarMeta({ role: 'admin', platform_admin: 'true' })).toBe(false)
    expect(podeMudarMeta(null)).toBe(false)
  })
})

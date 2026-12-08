import { describe, it, expect } from 'vitest'
import {
  acessoAoCatalogo,
  marcaPelaSonda,
  marcaPeloPerfil,
  AVISO_CATALOGO,
  AVISO_SONDA_FALHOU,
} from './catalogoDeJogos'

describe('marcaPelaSonda', () => {
  it('200 é "sim"', () => {
    expect(marcaPelaSonda({ ok: true })).toBe('sim')
  })
  it('403 é "nao"', () => {
    expect(marcaPelaSonda({ erro: { status: 403 } })).toBe('nao')
  })
  it('outro erro (rede, 5xx, 401) é "erro", nunca "sim"', () => {
    for (const status of [undefined, 401, 404, 500, 502]) {
      expect(marcaPelaSonda({ erro: { status } })).toBe('erro')
    }
  })
  it('sem resultado nenhum é "erro"', () => {
    expect(marcaPelaSonda()).toBe('erro')
    expect(marcaPelaSonda({ ok: false })).toBe('erro')
  })
})

describe('acessoAoCatalogo', () => {
  it('platform_admin altera, sem aviso (controle negativo)', () => {
    expect(acessoAoCatalogo('sim')).toEqual({ podeAlterar: true, carregando: false, aviso: null })
  })
  it('sem a marca: só leitura, com a frase do catálogo', () => {
    expect(acessoAoCatalogo('nao')).toEqual({
      podeAlterar: false,
      carregando: false,
      aviso: AVISO_CATALOGO,
    })
  })
  it('sonda falhou: só leitura, com aviso de recarregar', () => {
    expect(acessoAoCatalogo('erro')).toEqual({
      podeAlterar: false,
      carregando: false,
      aviso: AVISO_SONDA_FALHOU,
    })
  })
  it('enquanto a sonda roda, nenhum botão aparece', () => {
    expect(acessoAoCatalogo(null)).toEqual({ podeAlterar: false, carregando: true, aviso: null })
    expect(acessoAoCatalogo(undefined).podeAlterar).toBe(false)
  })
  it('valor estranho nunca libera', () => {
    for (const v of ['true', true, 1, 'SIM', {}]) {
      expect(acessoAoCatalogo(v).podeAlterar).toBe(false)
    }
  })
})

describe('marcaPeloPerfil', () => {
  it('true e false do /me decidem sem sonda', () => {
    expect(marcaPeloPerfil({ platform_admin: true })).toBe('sim')
    expect(marcaPeloPerfil({ platform_admin: false })).toBe('nao')
  })
  it('campo ausente (backend anterior) devolve null, para cair na sonda', () => {
    expect(marcaPeloPerfil({ role: 'teacher' })).toBeNull()
    expect(marcaPeloPerfil(null)).toBeNull()
    expect(marcaPeloPerfil(undefined)).toBeNull()
  })
  it('só booleano conta: texto ou número não liberam nem negam', () => {
    for (const v of ['true', 'false', 1, 0, null, {}]) {
      expect(marcaPeloPerfil({ platform_admin: v })).toBeNull()
    }
  })
})

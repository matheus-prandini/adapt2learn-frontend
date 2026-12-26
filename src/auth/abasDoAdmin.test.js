import { describe, it, expect } from 'vitest'
import {
  abasVisiveis,
  abaInicial,
  ABAS_DE_TODOS,
  TODAS_AS_ABAS,
  AVISO_ABA_DA_PLATAFORMA,
} from './abasDoAdmin'

describe('abasVisiveis (#141)', () => {
  it('professor sem a marca: só as cinco abas que a API abre para ele', () => {
    expect(abasVisiveis('nao')).toEqual(['metrics', 'students', 'sessions', 'games', 'adaptacao'])
  })
  it('marca platform_admin: as nove abas', () => {
    expect(abasVisiveis('sim')).toEqual([...TODAS_AS_ABAS])
    expect(abasVisiveis('sim')).toHaveLength(14)
  })
  it('IA do professor (#221) é aba da plataforma: o professor não a vê', () => {
    expect(abasVisiveis('sim')).toContain('ia-professor')
    expect(abasVisiveis('nao')).not.toContain('ia-professor')
    expect(abaInicial({ pedida: 'ia-professor', marca: 'nao' }).aviso).toBe(AVISO_ABA_DA_PLATAFORMA)
  })
  it('IA das questões (adapt2learn#849) é aba da plataforma', () => {
    expect(abasVisiveis('sim')).toContain('ia-questoes')
    expect(abasVisiveis('nao')).not.toContain('ia-questoes')
  })
  it('sonda rodando ou falhou: só as abas de todos', () => {
    expect(abasVisiveis(null)).toEqual([...ABAS_DE_TODOS])
    expect(abasVisiveis('erro')).toEqual([...ABAS_DE_TODOS])
    expect(abasVisiveis(undefined)).toEqual([...ABAS_DE_TODOS])
  })
})

describe('abaInicial (#141)', () => {
  it('sem pedido: métricas', () => {
    expect(abaInicial({ marca: 'nao' })).toEqual({ aba: 'metrics', aviso: null, esperar: false })
  })
  it('pedido visível abre direto', () => {
    expect(abaInicial({ pedida: 'sessions', marca: 'nao' }).aba).toBe('sessions')
    expect(abaInicial({ pedida: 'escolas', marca: 'sim' })).toEqual({
      aba: 'escolas',
      aviso: null,
      esperar: false,
    })
  })
  it('aba da plataforma para o professor: primeira visível, com aviso', () => {
    expect(abaInicial({ pedida: 'escolas', marca: 'nao' })).toEqual({
      aba: 'metrics',
      aviso: AVISO_ABA_DA_PLATAFORMA,
      esperar: false,
    })
    expect(abaInicial({ pedida: 'equipe', marca: 'erro' }).aviso).toBe(AVISO_ABA_DA_PLATAFORMA)
  })
  it('aba da plataforma antes de a marca chegar: espera', () => {
    expect(abaInicial({ pedida: 'professores', marca: null }).esperar).toBe(true)
  })
  it('aba desconhecida: primeira visível, sem aviso', () => {
    expect(abaInicial({ pedida: 'nada', marca: 'sim' })).toEqual({
      aba: 'metrics',
      aviso: null,
      esperar: false,
    })
  })
})

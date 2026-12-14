import { beforeEach, describe, expect, it, vi } from 'vitest'
import { lerRastreioDeIa, normalizarNo } from './rastreioDeIaApi'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

beforeEach(() => apiJsonFalso.mockReset())

// Nó sintético, no formato da rota (adapt2learn#687).
const NO = {
  chave: 'k-ab12',
  tipo: 'kickoff',
  custo_usd: 0.0123,
  percentual_do_pai: 61.5,
  chamadas: 3,
  chamadas_com_erro: 1,
  chamadas_sem_custo: 0,
  tokens_entrada: 3000,
  tokens_cache: 1200,
  tokens_saida: 600,
  latencia_media_ms: 1800,
  modelos: ['openai/gpt-sint'],
  tarefa: 'learner_report',
  escola: 'escola-sint',
  em: null,
  sucesso: null,
  erro: null,
}

describe('normalizarNo', () => {
  it('campos da tela, e escola fica de fora', () => {
    const n = normalizarNo(NO)
    expect(n).toMatchObject({
      chave: 'k-ab12',
      tipo: 'kickoff',
      custoUsd: 0.0123,
      percentualDoPai: 61.5,
      chamadas: 3,
      chamadasComErro: 1,
      tokensCache: 1200,
      latenciaMediaMs: 1800,
      modelos: ['openai/gpt-sint'],
      tarefa: 'learner_report',
    })
    expect(n).not.toHaveProperty('escola')
  })

  it('sem chave some; tipo desconhecido vira grupo; lixo vira zero ou nulo', () => {
    expect(normalizarNo({})).toBeNull()
    const n = normalizarNo({ chave: 'x', tipo: 'outro', custo_usd: 'caro', chamadas: -1 })
    expect(n).toMatchObject({ tipo: 'grupo', custoUsd: 0, chamadas: 0, percentualDoPai: null })
  })
})

describe('lerRastreioDeIa', () => {
  it('pede o nível com os filtros e normaliza total e itens', async () => {
    apiJsonFalso.mockResolvedValue({
      total: { ...NO, chave: 'total', tipo: 'grupo' },
      itens: [NO, { chave: '' }],
      truncado: true,
    })
    const r = await lerRastreioDeIa('2026-12', {
      nivel: 'chamada',
      filtros: { cenario: 'e2e', pai: 'k-ab12' },
    })
    expect(apiJsonFalso.mock.calls[0][0]).toBe(
      '/plataforma/custo-ia/rastreio?nivel=chamada&mes=2026-12&cenario=e2e&pai=k-ab12'
    )
    expect(r.itens).toHaveLength(1)
    expect(r.total.chave).toBe('total')
    expect(r.truncado).toBe(true)
  })

  it('resposta vazia não derruba', async () => {
    apiJsonFalso.mockResolvedValue(null)
    const r = await lerRastreioDeIa('2026-12', { nivel: 'cenario', filtros: {} })
    expect(r).toMatchObject({ itens: [], truncado: false })
    expect(r.total.custoUsd).toBe(0)
  })
})

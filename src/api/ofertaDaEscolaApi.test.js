import { beforeEach, describe, expect, it, vi } from 'vitest'
import { lerOfertaDaEscola } from './ofertaDaEscolaApi'
import { ApiError } from './httpClient'
import { SEM_RESTRICAO } from '../utils/contentOptions'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

beforeEach(() => {
  apiJsonFalso.mockReset()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

describe('lerOfertaDaEscola (adapt2learn#291)', () => {
  it('pede /escola/oferta sem parâmetro nenhum', async () => {
    apiJsonFalso.mockResolvedValue({ restrita: false })
    expect(await lerOfertaDaEscola()).toEqual(SEM_RESTRICAO)
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/escola/oferta')
    expect(apiJsonFalso.mock.calls[0][1]).toBeUndefined()
  })

  it('escola restrita', async () => {
    apiJsonFalso.mockResolvedValue({
      restrita: true,
      jogos: null,
      disciplinas: ['Matemática'],
      subareas: null,
    })
    expect(await lerOfertaDaEscola()).toEqual({
      restrita: true,
      jogos: null,
      disciplinas: ['Matemática'],
      subareas: null,
      leituraEmVozAlta: false,
      recursosLigados: [],
    })
  })

  it('backend sem a rota (404) cai em "tudo", nunca em lista vazia', async () => {
    apiJsonFalso.mockRejectedValue(new ApiError('Não encontrado', { status: 404 }))
    expect(await lerOfertaDaEscola()).toEqual(SEM_RESTRICAO)
  })

  it('backend fora (5xx) ou rede caída também cai em "tudo"', async () => {
    apiJsonFalso.mockRejectedValue(new ApiError('Erro', { status: 502 }))
    expect(await lerOfertaDaEscola()).toEqual(SEM_RESTRICAO)
    apiJsonFalso.mockRejectedValue(new TypeError('Failed to fetch'))
    expect(await lerOfertaDaEscola()).toEqual(SEM_RESTRICAO)
  })
})

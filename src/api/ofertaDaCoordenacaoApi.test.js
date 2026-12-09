import { beforeEach, describe, expect, it, vi } from 'vitest'
import { gravarOferta, lerOfertaConfigurada } from './ofertaDaCoordenacaoApi'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

beforeEach(() => {
  apiJsonFalso.mockReset()
})

describe('oferta da coordenação', () => {
  it('lê a oferta gravada, com o estudo', async () => {
    apiJsonFalso.mockResolvedValue({
      jogos: ['g1'],
      disciplinas: null,
      subareas: null,
      com_estudo: true,
    })
    expect(await lerOfertaConfigurada()).toEqual({
      jogos: ['g1'],
      disciplinas: null,
      subareas: null,
      comEstudo: true,
    })
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/escola/oferta/configurada')
  })

  it('grava com PUT, sem escola no corpo, listas sem repetir e null para todos', async () => {
    apiJsonFalso.mockResolvedValue({ jogos: ['g1'], disciplinas: ['Matemática'], subareas: null })
    const gravada = await gravarOferta({
      jogos: ['g1', 'g1'],
      disciplinas: ['Matemática', 'matematica'],
      subareas: null,
    })
    const [caminho, opcoes] = apiJsonFalso.mock.calls[0]
    expect(caminho).toBe('/escola/oferta')
    expect(opcoes.method).toBe('PUT')
    expect(JSON.parse(opcoes.body)).toEqual({
      jogos: ['g1'],
      disciplinas: ['Matemática'],
      subareas: null,
    })
    expect(gravada.disciplinas).toEqual(['Matemática'])
  })

  it('o erro sobe com o status (409 de escola com estudo)', async () => {
    apiJsonFalso.mockRejectedValue(Object.assign(new Error('x'), { status: 409 }))
    await expect(
      gravarOferta({ jogos: null, disciplinas: null, subareas: null })
    ).rejects.toMatchObject({
      status: 409,
    })
  })
})

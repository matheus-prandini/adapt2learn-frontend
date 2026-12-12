import { beforeEach, describe, expect, it, vi } from 'vitest'
import { lerPainelDaEscola } from './painelDaEscolaApi'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

beforeEach(() => {
  apiJsonFalso.mockReset()
})

describe('painel da escola', () => {
  it('lê GET /escola/painel, sem escola na query (vale o token)', async () => {
    apiJsonFalso.mockResolvedValue({ turmas: [] })
    expect(await lerPainelDaEscola()).toEqual({ turmas: [] })
    const [caminho, opcoes] = apiJsonFalso.mock.calls[0]
    expect(caminho).toBe('/escola/painel')
    expect(opcoes).toBeUndefined()
  })
  it('o erro sobe com o status', async () => {
    apiJsonFalso.mockRejectedValue(Object.assign(new Error('x'), { status: 404 }))
    await expect(lerPainelDaEscola()).rejects.toMatchObject({ status: 404 })
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { corrigirAresta, lerGrafoDaPlataforma, lerTrilhaDaPlataforma } from './grafoDaPlataformaApi'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

beforeEach(() => {
  apiJsonFalso.mockReset()
  apiJsonFalso.mockResolvedValue({})
})

describe('grafo da plataforma', () => {
  it('lê o grafo sem encerrar a medida, e só encerra quando pedido', async () => {
    await lerGrafoDaPlataforma('ma_ef/1')
    await lerGrafoDaPlataforma('ma_ef_numeros_1a5', { encerrarMedida: true })
    expect(apiJsonFalso.mock.calls[0][0]).toBe(
      '/plataforma/grafo-bncc/ma_ef%2F1?encerrar_medida=false'
    )
    expect(apiJsonFalso.mock.calls[0][1]).toBeUndefined()
    expect(apiJsonFalso.mock.calls[1][0]).toBe(
      '/plataforma/grafo-bncc/ma_ef_numeros_1a5?encerrar_medida=true'
    )
  })
  it('corrige com PUT e lê a trilha', async () => {
    const corpo = { acao: 'desligar', de: 'EF01MA01', para: 'EF02MA01', motivo: 'não prepara' }
    await corrigirAresta('r', corpo)
    await lerTrilhaDaPlataforma('r')
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/plataforma/grafo-bncc/r/arestas')
    expect(apiJsonFalso.mock.calls[0][1].method).toBe('PUT')
    expect(JSON.parse(apiJsonFalso.mock.calls[0][1].body)).toEqual(corpo)
    expect(apiJsonFalso.mock.calls[1]).toEqual([
      '/plataforma/grafo-bncc/r/trilha',
      undefined,
      'Não foi possível carregar a trilha.',
    ])
  })
  it('o 403 e o 409 sobem com o status', async () => {
    apiJsonFalso.mockRejectedValue(Object.assign(new Error('x'), { status: 403 }))
    await expect(lerGrafoDaPlataforma('r')).rejects.toMatchObject({ status: 403 })
  })
})

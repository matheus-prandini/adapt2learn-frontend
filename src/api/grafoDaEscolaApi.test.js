import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ajustarAresta,
  lerGrafoDaEscola,
  lerTrilhaDoGrafo,
  voltarVersaoDoGrafo,
} from './grafoDaEscolaApi'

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

describe('grafo da escola', () => {
  it('lê o grafo sem encerrar a medida, e só encerra quando pedido', async () => {
    await lerGrafoDaEscola('ma_ef/1')
    await lerGrafoDaEscola('ma_ef_numeros_1a5', { encerrarMedida: true })
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/escola/grafo-bncc/ma_ef%2F1')
    expect(apiJsonFalso.mock.calls[0][1]).toBeUndefined()
    expect(apiJsonFalso.mock.calls[1][0]).toBe(
      '/escola/grafo-bncc/ma_ef_numeros_1a5?encerrar_medida=true'
    )
  })
  it('ajusta com PUT, lê a trilha e volta com POST', async () => {
    const corpo = { acao: 'desligar', de: 'EF01MA01', para: 'EF02MA01', motivo: 'ementa' }
    await ajustarAresta('r', corpo)
    await lerTrilhaDoGrafo('r')
    await voltarVersaoDoGrafo('r', { ano: 2, versao: 0, motivo: 'desfazer' })
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/escola/grafo-bncc/r/arestas')
    expect(apiJsonFalso.mock.calls[0][1].method).toBe('PUT')
    expect(JSON.parse(apiJsonFalso.mock.calls[0][1].body)).toEqual(corpo)
    expect(apiJsonFalso.mock.calls[1]).toEqual([
      '/escola/grafo-bncc/r/trilha',
      undefined,
      'Não foi possível carregar a trilha.',
    ])
    expect(apiJsonFalso.mock.calls[2][0]).toBe('/escola/grafo-bncc/r/voltar')
    expect(JSON.parse(apiJsonFalso.mock.calls[2][1].body)).toEqual({
      ano: 2,
      versao: 0,
      motivo: 'desfazer',
    })
  })
  it('o 409 da revisão cega sobe com o detail', async () => {
    apiJsonFalso.mockRejectedValue(
      Object.assign(new Error('x'), { status: 409, detail: { motivo: 'revisao_cega_aberta' } })
    )
    await expect(lerGrafoDaEscola('r')).rejects.toMatchObject({ status: 409 })
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { lerItensDoJogoPorTipo } from './itensPorTipoApi'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

beforeEach(() => {
  apiJsonFalso.mockReset()
})

describe('itens do jogo por tipo de alternativa (#184)', () => {
  it('pede a rota do jogo com disciplina e subárea na query', async () => {
    apiJsonFalso.mockResolvedValue({ fora_do_tipo: 2 })
    const r = await lerItensDoJogoPorTipo('Jogo/01', {
      discipline: 'Matemática',
      subarea: 'Frações & Decimais',
    })
    const [caminho] = apiJsonFalso.mock.calls[0]
    const [rota, query] = caminho.split('?')
    expect(rota).toBe('/escola/jogos/Jogo%2F01/itens-por-tipo')
    expect(Object.fromEntries(new URLSearchParams(query))).toEqual({
      discipline: 'Matemática',
      subarea: 'Frações & Decimais',
    })
    expect(r).toEqual({ fora_do_tipo: 2 })
  })

  it('sem jogo, disciplina ou subárea não chama a API', async () => {
    expect(await lerItensDoJogoPorTipo('', { discipline: 'M', subarea: 'S' })).toBeNull()
    expect(await lerItensDoJogoPorTipo('g', { discipline: '', subarea: 'S' })).toBeNull()
    expect(await lerItensDoJogoPorTipo('g', { discipline: 'M', subarea: '' })).toBeNull()
    expect(apiJsonFalso).not.toHaveBeenCalled()
  })

  it('erro (403, 404, 5xx) vira null, nunca rejeita', async () => {
    apiJsonFalso.mockRejectedValue(Object.assign(new Error('x'), { status: 403 }))
    await expect(lerItensDoJogoPorTipo('g', { discipline: 'M', subarea: 'S' })).resolves.toBeNull()
  })
})

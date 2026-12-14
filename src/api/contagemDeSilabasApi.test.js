import { beforeEach, describe, expect, it, vi } from 'vitest'
import { gravarContagem, palavrasDaContagem } from './contagemDeSilabasApi'
import { ApiError } from './httpClient'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

beforeEach(() => {
  apiJsonFalso.mockReset()
})

describe('contagem de sílabas (#250)', () => {
  it('palavrasDaContagem lê a rota e normaliza', async () => {
    apiJsonFalso.mockResolvedValue({ palavras: ['BOLA', 'BOLA', 'SAPATO'], teto: 30 })
    expect(await palavrasDaContagem()).toEqual({ palavras: ['BOLA', 'SAPATO'], teto: 30 })
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/contagem-de-silabas/palavras')
  })

  it('gravarContagem manda POST com {palavras} no documento', async () => {
    apiJsonFalso.mockResolvedValue({ criadas: 1, ja_existiam: 0, question_ids: ['x'] })
    await gravarContagem('doc 1', ['BOLA'])
    const [caminho, opcoes] = apiJsonFalso.mock.calls[0]
    expect(caminho).toBe('/documents/doc%201/contagem-de-silabas')
    expect(opcoes.method).toBe('POST')
    expect(JSON.parse(opcoes.body)).toEqual({ palavras: ['BOLA'] })
  })

  it('a recusa sobe com o detail preservado', async () => {
    const detail = { motivo: 'palavra_fora_da_tabela', mensagem: 'm', recusadas: ['XPTO'] }
    apiJsonFalso.mockRejectedValue(new ApiError('x', { status: 422, detail }))
    await expect(gravarContagem('d', ['XPTO'])).rejects.toMatchObject({ status: 422, detail })
  })
})

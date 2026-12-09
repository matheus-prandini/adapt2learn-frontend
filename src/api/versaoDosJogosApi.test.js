import { beforeEach, describe, expect, it, vi } from 'vitest'
import { gravarVersaoDoJogo, lerJogosDaEscola } from './versaoDosJogosApi'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

beforeEach(() => {
  apiJsonFalso.mockReset()
})

describe('versão dos jogos da escola', () => {
  it('lê GET /escola/jogos e normaliza', async () => {
    apiJsonFalso.mockResolvedValue({
      com_estudo: true,
      jogos: [{ game_id: 'g1', nome: 'Jogo', ativo: true, versoes: [] }],
    })
    const r = await lerJogosDaEscola()
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/escola/jogos')
    expect(r.comEstudo).toBe(true)
    expect(r.jogos[0]).toMatchObject({ gameId: 'g1', nome: 'Jogo' })
  })

  it('grava com PUT no jogo, só versao e ativo no corpo, e devolve o gravado', async () => {
    apiJsonFalso.mockResolvedValue({
      game_id: 'g1',
      versao: '20260301090000',
      ativo: true,
      caminho: 'games/g1/20260301090000',
    })
    const gravada = await gravarVersaoDoJogo('g1', { versao: '20260301090000', ativo: true })
    const [caminho, opcoes] = apiJsonFalso.mock.calls[0]
    expect(caminho).toBe('/escola/jogos/g1')
    expect(opcoes.method).toBe('PUT')
    expect(JSON.parse(opcoes.body)).toEqual({ versao: '20260301090000', ativo: true })
    expect(gravada).toEqual({ versao: '20260301090000', ativo: true })
  })

  it('padrão vai como null, e o erro sobe', async () => {
    apiJsonFalso.mockRejectedValue(Object.assign(new Error('x'), { status: 409 }))
    await expect(gravarVersaoDoJogo('g1', { versao: '', ativo: false })).rejects.toMatchObject({
      status: 409,
    })
    expect(JSON.parse(apiJsonFalso.mock.calls[0][1].body)).toEqual({ versao: null, ativo: false })
  })
})

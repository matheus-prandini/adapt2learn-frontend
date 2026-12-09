import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  gravarAjusteDaEscola,
  gravarConfigDaPlataforma,
  gravarRecursosDaEscola,
  lerAjusteDaEscola,
  lerConfigDaPlataforma,
} from './iaDosJogosApi'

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

describe('IA dos jogos (#188)', () => {
  it('plataforma: GET e PUT com a config inteira no corpo', async () => {
    await lerConfigDaPlataforma()
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/plataforma/ia-dos-jogos')
    await gravarConfigDaPlataforma({ limites: { por_dia: 20 } })
    const [rota, opcoes] = apiJsonFalso.mock.calls[1]
    expect(rota).toBe('/plataforma/ia-dos-jogos')
    expect(opcoes.method).toBe('PUT')
    expect(JSON.parse(opcoes.body)).toEqual({ limites: { por_dia: 20 } })
  })

  it('escola: sem jogo, a escola inteira; com jogo, ?game_id= codificado', async () => {
    await lerAjusteDaEscola()
    await lerAjusteDaEscola('Jogo 01&x')
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/escola/ia-dos-jogos')
    expect(apiJsonFalso.mock.calls[1][0]).toBe('/escola/ia-dos-jogos?game_id=Jogo+01%26x')
    await gravarAjusteDaEscola({}, 'g1')
    const [rota, opcoes] = apiJsonFalso.mock.calls[2]
    expect(rota).toBe('/escola/ia-dos-jogos?game_id=g1')
    expect(opcoes.method).toBe('PUT')
    expect(JSON.parse(opcoes.body)).toEqual({})
  })

  it('o 422 sobe com o detail para a tela traduzir', async () => {
    const erro = Object.assign(new Error('x'), { status: 422, detail: { acima_do_teto: ['a'] } })
    apiJsonFalso.mockRejectedValue(erro)
    await expect(gravarAjusteDaEscola({ limites: { por_dia: 99 } })).rejects.toBe(erro)
  })

  it('recursos: PATCH na escola com o mapa inteiro e o motivo aparado', async () => {
    await gravarRecursosDaEscola('escola/1', { ia_nos_jogos: true, outro: false }, '  teste  ')
    const [rota, opcoes] = apiJsonFalso.mock.calls[0]
    expect(rota).toBe('/schools/escola%2F1')
    expect(opcoes.method).toBe('PATCH')
    expect(JSON.parse(opcoes.body)).toEqual({
      recursos: { ia_nos_jogos: true, outro: false },
      motivo: 'teste',
    })
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  gravarCotaDaEscola,
  gravarCotaDaPlataforma,
  lerCotaDaEscola,
  lerCotaDaPlataforma,
} from './cotaDaIaDoProfessorApi'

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

describe('cota de IA do professor (#221)', () => {
  it('plataforma: GET e PUT com a config no corpo', async () => {
    await lerCotaDaPlataforma()
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/plataforma/ia-do-professor')
    await gravarCotaDaPlataforma({ cota_diaria: 20 })
    const [rota, opcoes] = apiJsonFalso.mock.calls[1]
    expect(rota).toBe('/plataforma/ia-do-professor')
    expect(opcoes.method).toBe('PUT')
    expect(JSON.parse(opcoes.body)).toEqual({ cota_diaria: 20 })
  })

  it('escola: GET e PUT; {} volta a valer a plataforma', async () => {
    await lerCotaDaEscola()
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/escola/ia-do-professor')
    await gravarCotaDaEscola({})
    const [rota, opcoes] = apiJsonFalso.mock.calls[1]
    expect(rota).toBe('/escola/ia-do-professor')
    expect(opcoes.method).toBe('PUT')
    expect(JSON.parse(opcoes.body)).toEqual({})
  })

  it('o erro sobe com status e detail, para a tela traduzir', async () => {
    const erro = Object.assign(new Error('x'), {
      status: 422,
      detail: { motivo: 'acima_do_teto', teto: 30 },
    })
    apiJsonFalso.mockRejectedValueOnce(erro)
    await expect(gravarCotaDaEscola({ cota_diaria: 40 })).rejects.toBe(erro)
  })
})

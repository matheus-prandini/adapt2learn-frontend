import { beforeEach, describe, expect, it, vi } from 'vitest'
import { gravarMetaDaEscola, lerMetaDaEscola } from './metaDaEscolaApi'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

beforeEach(() => {
  apiJsonFalso.mockReset()
})

describe('meta da escola', () => {
  it('lê os minutos; null é desligada', async () => {
    apiJsonFalso.mockResolvedValueOnce({ minutos: 45 }).mockResolvedValueOnce({ minutos: null })
    expect(await lerMetaDaEscola()).toBe(45)
    expect(await lerMetaDaEscola()).toBeNull()
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/escola/meta-semanal')
  })
  it('grava com PUT e só { minutos } no corpo, sem escola', async () => {
    apiJsonFalso.mockResolvedValue({ minutos: 30 })
    expect(await gravarMetaDaEscola(30)).toBe(30)
    const [caminho, opcoes] = apiJsonFalso.mock.calls[0]
    expect(caminho).toBe('/escola/meta-semanal')
    expect(opcoes.method).toBe('PUT')
    expect(JSON.parse(opcoes.body)).toEqual({ minutos: 30 })
  })
  it('desligar manda minutos: null', async () => {
    apiJsonFalso.mockResolvedValue({ minutos: null })
    expect(await gravarMetaDaEscola(null)).toBeNull()
    expect(JSON.parse(apiJsonFalso.mock.calls[0][1].body)).toEqual({ minutos: null })
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { meuProgressoNaMeta } from './metaSemanalApi'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

beforeEach(() => {
  apiJsonFalso.mockReset()
})

describe('meuProgressoNaMeta', () => {
  it('pede /aluno/meta-semanal sem parâmetro nenhum', async () => {
    apiJsonFalso.mockResolvedValue({ meta_minutos: null })
    expect(await meuProgressoNaMeta()).toBeNull()
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/aluno/meta-semanal')
    expect(apiJsonFalso.mock.calls[0][1]).toBeUndefined()
  })
  it('meta ligada', async () => {
    apiJsonFalso.mockResolvedValue({ meta_minutos: 60, minutos_praticados: 10, atingiu: false })
    expect(await meuProgressoNaMeta()).toMatchObject({ metaMinutos: 60, minutosPraticados: 10 })
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { entrarNaTurma } from './entradaNaTurmaApi'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

beforeEach(() => {
  apiJsonFalso.mockReset()
})

describe('entrarNaTurma', () => {
  it('POST /classes/entrar só com o código, sem escola no corpo', async () => {
    apiJsonFalso.mockResolvedValue({
      class_id: 'turma-sintetica',
      school_id: 'Escola Sintética',
      nome: '7º A',
    })
    expect(await entrarNaTurma('048213')).toEqual({ classId: 'turma-sintetica', nome: '7º A' })
    const [caminho, opcoes] = apiJsonFalso.mock.calls[0]
    expect(caminho).toBe('/classes/entrar')
    expect(opcoes.method).toBe('POST')
    expect(JSON.parse(opcoes.body)).toEqual({ codigo: '048213' })
  })

  it('resposta sem nome não quebra', async () => {
    apiJsonFalso.mockResolvedValue({})
    expect(await entrarNaTurma('000000')).toEqual({ classId: '', nome: '' })
  })

  it('o erro sobe com o status, para a mensagem certa', async () => {
    apiJsonFalso.mockRejectedValue(Object.assign(new Error('x'), { status: 429 }))
    await expect(entrarNaTurma('048213')).rejects.toMatchObject({ status: 429 })
  })
})

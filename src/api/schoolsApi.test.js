import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ERRO_AO_LISTAR_ESCOLAS,
  escolasDoCadastro,
  esquecerEscolas,
  listarEscolas,
  normalizarEscolas,
} from './schoolsApi'
import { ApiError } from './httpClient'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
// GET /schools é aberta: vai por apiJsonPublico, sem token.
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJsonPublico: apiJsonFalso,
}))

beforeEach(() => {
  apiJsonFalso.mockReset()
  esquecerEscolas()
})

// As 4 escolas embutidas do backend, com nome = id (ESCOLAS_PADRAO).
const QUATRO = ['ColégioObjetivo', 'Eseba', 'Associação21Down', 'Messias Pedreiro'].map(id => ({
  id,
  nome: id,
}))

describe('listarEscolas', () => {
  it('chama GET /schools sem token, com a mensagem de erro própria e devolve a lista', async () => {
    apiJsonFalso.mockResolvedValue(QUATRO)
    expect(await listarEscolas()).toEqual(QUATRO)
    expect(apiJsonFalso).toHaveBeenCalledWith('/schools', ERRO_AO_LISTAR_ESCOLAS)
  })

  it('as 4 escolas de hoje saem iguais, na ordem da API', async () => {
    apiJsonFalso.mockResolvedValue(QUATRO)
    expect((await listarEscolas()).map(e => e.id)).toEqual([
      'ColégioObjetivo',
      'Eseba',
      'Associação21Down',
      'Messias Pedreiro',
    ])
  })

  it('lista vazia é lista vazia', async () => {
    apiJsonFalso.mockResolvedValue([])
    expect(await listarEscolas()).toEqual([])
  })

  it('erro da API sobe para quem chama, sem lista de reserva', async () => {
    apiJsonFalso.mockRejectedValue(new ApiError(ERRO_AO_LISTAR_ESCOLAS, { status: 503 }))
    await expect(listarEscolas()).rejects.toMatchObject({
      message: ERRO_AO_LISTAR_ESCOLAS,
      status: 503,
    })
  })
})

describe('normalizarEscolas', () => {
  it.each([null, undefined, {}, 'x', { items: QUATRO }])(
    'resposta que não é lista vira []: %j',
    b => {
      expect(normalizarEscolas(b)).toEqual([])
    }
  )

  it('descarta item sem id, com id vazio ou repetido; nome ausente vira o id', () => {
    expect(
      normalizarEscolas([
        { id: 'Escola Sintética', nome: 'Escola Sintética A' },
        { id: 'Escola Sintética', nome: 'duplicada' },
        { id: '', nome: 'sem id' },
        { id: '   ', nome: 'só espaço' },
        { nome: 'sem id' },
        null,
        { id: 42, nome: 'id numérico' },
        { id: 'Outra Sintética' },
        { id: 'Mais Uma', nome: '  ' },
      ])
    ).toEqual([
      { id: 'Escola Sintética', nome: 'Escola Sintética A' },
      { id: 'Outra Sintética', nome: 'Outra Sintética' },
      { id: 'Mais Uma', nome: 'Mais Uma' },
    ])
  })

  it('não deixa passar campo extra', () => {
    expect(normalizarEscolas([{ id: 'a', nome: 'A', estudo_id: 'x' }])).toEqual([
      { id: 'a', nome: 'A' },
    ])
  })
})

describe('escolasDoCadastro', () => {
  it('busca uma vez e compartilha entre quem pede', async () => {
    apiJsonFalso.mockResolvedValue(QUATRO)
    const [a, b] = await Promise.all([escolasDoCadastro(), escolasDoCadastro()])
    expect(await escolasDoCadastro()).toBe(a)
    expect(b).toBe(a)
    expect(apiJsonFalso).toHaveBeenCalledTimes(1)
  })

  it('falha não fica guardada: o próximo pedido tenta de novo', async () => {
    apiJsonFalso.mockRejectedValueOnce(new Error(ERRO_AO_LISTAR_ESCOLAS))
    apiJsonFalso.mockResolvedValueOnce(QUATRO)
    await expect(escolasDoCadastro()).rejects.toThrow(ERRO_AO_LISTAR_ESCOLAS)
    expect(await escolasDoCadastro()).toEqual(QUATRO)
    expect(apiJsonFalso).toHaveBeenCalledTimes(2)
  })
})

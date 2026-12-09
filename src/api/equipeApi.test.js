import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  listarEquipe,
  listarMinhaEquipe,
  normalizarColega,
  normalizarMembro,
  promoverACoordenacao,
} from './equipeApi'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

beforeEach(() => {
  apiJsonFalso.mockReset()
})

// Dados sintéticos.
const BRUTO = {
  uid: 'uid-sintetico-1',
  name: 'Pessoa Sintética',
  mail: 'prof@exemplo.org',
  papel: 'teacher',
  estado: 'ativo',
  aprovado_em: '2026-11-30T12:00:00Z',
}

describe('normalizarMembro', () => {
  it('campos da tela, em português', () => {
    expect(normalizarMembro(BRUTO)).toEqual({
      uid: 'uid-sintetico-1',
      nome: 'Pessoa Sintética',
      email: 'prof@exemplo.org',
      papel: 'teacher',
      estado: 'ativo',
      aprovadoEm: '2026-11-30T12:00:00Z',
    })
  })
  it('nome e e-mail vazios viram null; data ilegível vira null; estado desconhecido vira ativo', () => {
    expect(
      normalizarMembro({ ...BRUTO, name: ' ', mail: null, aprovado_em: 'x', estado: 'outro' })
    ).toMatchObject({ nome: null, email: null, aprovadoEm: null, estado: 'ativo' })
    expect(normalizarMembro({ ...BRUTO, estado: 'pendente' }).estado).toBe('pendente')
  })
  it.each([null, {}, { uid: '', papel: 'teacher' }, { uid: 'x' }, { uid: 3, papel: 'teacher' }])(
    'sem uid ou papel: %j',
    b => {
      expect(normalizarMembro(b)).toBeNull()
    }
  )
})

describe('listarEquipe', () => {
  it('GET na escola, com o id codificado, descartando item inválido', async () => {
    apiJsonFalso.mockResolvedValue([BRUTO, { name: 'sem uid' }])
    const lista = await listarEquipe('Escola Sintética')
    expect(lista).toHaveLength(1)
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/schools/Escola%20Sint%C3%A9tica/equipe')
    expect(apiJsonFalso.mock.calls[0][1]).toBeUndefined()
  })
  it('resposta que não é lista vira []', async () => {
    apiJsonFalso.mockResolvedValue({})
    expect(await listarEquipe('x')).toEqual([])
  })
  it('403 sobe com o status (a aba mostra sem permissão)', async () => {
    apiJsonFalso.mockRejectedValue(Object.assign(new Error('x'), { status: 403 }))
    await expect(listarEquipe('x')).rejects.toMatchObject({ status: 403 })
  })
})

describe('promoverACoordenacao', () => {
  it('POST /papeis/{uid} com school_admin e o motivo aparado', async () => {
    apiJsonFalso.mockResolvedValue({ uid: 'u', papel_novo: 'school_admin', alterado: true })
    await promoverACoordenacao('uid/1', '  direção confirmou  ')
    const [caminho, opcoes] = apiJsonFalso.mock.calls[0]
    expect(caminho).toBe('/papeis/uid%2F1')
    expect(opcoes.method).toBe('POST')
    expect(JSON.parse(opcoes.body)).toEqual({ papel: 'school_admin', motivo: 'direção confirmou' })
  })
})

describe('normalizarColega (front #111)', () => {
  it('só nome, papel e estado: sem e-mail e sem uid, mesmo se vierem', () => {
    const c = normalizarColega({ ...BRUTO, estado: 'pendente' })
    expect(c).toEqual({ nome: 'Pessoa Sintética', papel: 'teacher', estado: 'pendente' })
    expect(Object.keys(c)).toEqual(['nome', 'papel', 'estado'])
  })
  it('nome vazio vira null; estado desconhecido vira ativo', () => {
    expect(normalizarColega({ name: '  ', papel: 'teacher', estado: 'x' })).toEqual({
      nome: null,
      papel: 'teacher',
      estado: 'ativo',
    })
  })
  it.each([null, {}, { papel: '' }, { name: 'x', papel: 3 }])('sem papel: %j', b => {
    expect(normalizarColega(b)).toBeNull()
  })
})

describe('listarMinhaEquipe (front #111)', () => {
  it('GET /escola/equipe, sem escola no caminho, descartando item inválido', async () => {
    apiJsonFalso.mockResolvedValue([
      { name: 'Pessoa Sintética', papel: 'teacher', estado: 'ativo' },
      { name: 'sem papel' },
    ])
    expect(await listarMinhaEquipe()).toHaveLength(1)
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/escola/equipe')
    expect(apiJsonFalso.mock.calls[0][1]).toBeUndefined()
  })
  it('resposta que não é lista vira []; 403 sobe com o status', async () => {
    apiJsonFalso.mockResolvedValue(null)
    expect(await listarMinhaEquipe()).toEqual([])
    apiJsonFalso.mockRejectedValue(Object.assign(new Error('x'), { status: 403 }))
    await expect(listarMinhaEquipe()).rejects.toMatchObject({ status: 403 })
  })
})

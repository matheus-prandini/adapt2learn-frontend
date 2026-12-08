import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  concederPapel,
  estadoDosPendentes,
  listarProfessoresPendentes,
  motivoValido,
  sondarMarcaDePlataforma,
  decisoesDoAprovador,
} from './papeis'
import { ApiError } from './httpClient'
import contrato from '../../contrato/openapi.json'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))

const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

beforeEach(() => {
  apiJsonFalso.mockReset()
})

describe('listarProfessoresPendentes', () => {
  it('pede /papeis/pendentes e devolve a lista', async () => {
    apiJsonFalso.mockResolvedValue([{ uid: 'u1', name: 'Prof Sintetico' }])
    expect(await listarProfessoresPendentes()).toEqual([{ uid: 'u1', name: 'Prof Sintetico' }])
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/papeis/pendentes')
  })

  it('resposta que não é lista vira lista vazia, sem derrubar a aba', async () => {
    apiJsonFalso.mockResolvedValue(null)
    expect(await listarProfessoresPendentes()).toEqual([])
  })
})

describe('concederPapel', () => {
  it('faz POST com papel e motivo no corpo', async () => {
    apiJsonFalso.mockResolvedValue({ alterado: true })
    await concederPapel('u1', { papel: 'teacher', motivo: 'confirmado pela escola' })

    const [caminho, opcoes] = apiJsonFalso.mock.calls[0]
    expect(caminho).toBe('/papeis/u1')
    expect(opcoes.method).toBe('POST')
    expect(JSON.parse(opcoes.body)).toEqual({ papel: 'teacher', motivo: 'confirmado pela escola' })
  })

  it('escapa o uid no caminho: uid com barra não vira outra rota', async () => {
    apiJsonFalso.mockResolvedValue({})
    await concederPapel('a/b', { papel: 'student', motivo: 'não é professor' })
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/papeis/a%2Fb')
  })
})

describe('estadoDosPendentes', () => {
  it('403 é "não é você quem aprova", não erro', () => {
    expect(estadoDosPendentes({ erro: { status: 403, message: 'x' } })).toEqual({
      tipo: 'sem-permissao',
    })
  })

  it('outro erro mostra a mensagem', () => {
    expect(estadoDosPendentes({ erro: { status: 500, message: 'fora do ar' } })).toEqual({
      tipo: 'erro',
      mensagem: 'fora do ar',
    })
  })

  it('lista vazia e lista com itens', () => {
    expect(estadoDosPendentes({ lista: [] })).toEqual({ tipo: 'vazio' })
    expect(estadoDosPendentes({ lista: [{ uid: 'u1' }] })).toEqual({
      tipo: 'lista',
      itens: [{ uid: 'u1' }],
    })
  })
})

describe('motivoValido', () => {
  it.each([
    ['', false],
    ['  ok ', false],
    ['abc', true],
    ['a'.repeat(500), true],
    ['a'.repeat(501), false],
    [undefined, false],
  ])('%j → %s', (motivo, esperado) => {
    expect(motivoValido(motivo)).toBe(esperado)
  })
})

describe('sondarMarcaDePlataforma', () => {
  it('200 em /papeis/pendentes devolve ok', async () => {
    apiJsonFalso.mockResolvedValue([])
    expect(await sondarMarcaDePlataforma()).toEqual({ ok: true })
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/papeis/pendentes')
  })

  it('403 volta como erro com o status, sem lançar', async () => {
    apiJsonFalso.mockImplementation(async () => {
      throw new ApiError('Acesso negado', { status: 403 })
    })
    const r = await sondarMarcaDePlataforma()
    expect(r.erro.status).toBe(403)
  })

  it('falha de rede volta como erro sem status, sem lançar', async () => {
    apiJsonFalso.mockImplementation(async () => {
      throw new TypeError('Failed to fetch')
    })
    const r = await sondarMarcaDePlataforma()
    expect(r.erro.status).toBeUndefined()
  })
})

describe('decisoesDoAprovador (front #69)', () => {
  it('school_admin ou perfil sem a marca: só aprovar e manter como aluno', () => {
    for (const perfil of [
      { role: 'school_admin' },
      { role: 'admin', platform_admin: false },
      { role: 'teacher', platform_admin: 'true' },
      null,
      undefined,
    ]) {
      expect(decisoesDoAprovador(perfil).map(d => d.papel)).toEqual(['teacher', 'student'])
    }
  })
  it('marca platform_admin: também aprova como coordenação (school_admin), no meio', () => {
    const d = decisoesDoAprovador({ role: 'teacher', platform_admin: true })
    expect(d.map(x => x.papel)).toEqual(['teacher', 'school_admin', 'student'])
    expect(d[1].rotulo).toBe('Aprovar como coordenação')
  })
  it('nunca oferece admin, nem teacher_pending', () => {
    const papeis = decisoesDoAprovador({ platform_admin: true }).map(d => d.papel)
    expect(papeis).not.toContain('admin')
    expect(papeis).not.toContain('teacher_pending')
  })
  it('todo papel oferecido existe no contrato de POST /papeis/{uid}', () => {
    const doContrato = contrato.components.schemas.PedidoDeConcessao.properties.papel.enum
    for (const d of decisoesDoAprovador({ platform_admin: true })) {
      expect(doContrato).toContain(d.papel)
    }
  })
})

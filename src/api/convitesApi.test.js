import { beforeEach, describe, expect, it, vi } from 'vitest'
import { convidarProfessor, listarConvites, normalizarConvite, revogarConvite } from './convitesApi'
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

// E-mails sintéticos.
const BRUTO = {
  email: 'prof@exemplo.org',
  school_id: 'Escola Sintética',
  expires_at: '2027-01-07T00:00:00Z',
  used: false,
  valido: true,
}

describe('normalizarConvite', () => {
  it('só os campos da tela, sem a escola', () => {
    expect(normalizarConvite(BRUTO)).toEqual({
      email: 'prof@exemplo.org',
      valido: true,
      usado: false,
      expiraEm: '2027-01-07T00:00:00Z',
    })
  })
  it('validade ilegível vira null; marcas só com true', () => {
    expect(
      normalizarConvite({ email: 'a@exemplo.org', expires_at: 'x', used: 'true', valido: 1 })
    ).toEqual({ email: 'a@exemplo.org', valido: false, usado: false, expiraEm: null })
  })
  it.each([null, {}, { email: '' }, { email: '  ' }, { email: 3 }])('sem e-mail: %j', b => {
    expect(normalizarConvite(b)).toBeNull()
  })
})

describe('listarConvites', () => {
  it('GET na escola, com o id codificado, descartando item sem e-mail', async () => {
    apiJsonFalso.mockResolvedValue([BRUTO, { used: true }])
    const lista = await listarConvites('Escola Sintética')
    expect(lista).toHaveLength(1)
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/schools/Escola%20Sint%C3%A9tica/invites')
  })
  it('resposta que não é lista vira []', async () => {
    apiJsonFalso.mockResolvedValue({})
    expect(await listarConvites('x')).toEqual([])
  })
})

describe('convidarProfessor', () => {
  it('POST com e-mail aparado e validade padrão de 30 dias', async () => {
    apiJsonFalso.mockResolvedValue(BRUTO)
    expect((await convidarProfessor('x', { email: ' prof@exemplo.org ' })).email).toBe(
      'prof@exemplo.org'
    )
    const [caminho, opcoes] = apiJsonFalso.mock.calls[0]
    expect(caminho).toBe('/schools/x/invites')
    expect(opcoes.method).toBe('POST')
    expect(JSON.parse(opcoes.body)).toEqual({ email: 'prof@exemplo.org', validade_dias: 30 })
  })
  it('validade escolhida vai no corpo', async () => {
    apiJsonFalso.mockResolvedValue(BRUTO)
    await convidarProfessor('x', { email: 'prof@exemplo.org', validadeDias: 90 })
    expect(JSON.parse(apiJsonFalso.mock.calls[0][1].body).validade_dias).toBe(90)
  })
  it('o erro sobe com o status', async () => {
    apiJsonFalso.mockRejectedValue(Object.assign(new Error('x'), { status: 409 }))
    await expect(convidarProfessor('x', { email: 'prof@exemplo.org' })).rejects.toMatchObject({
      status: 409,
    })
  })
})

describe('revogarConvite', () => {
  it('DELETE com escola e e-mail codificados; 204 (null) vira revogado', async () => {
    apiJsonFalso.mockResolvedValue(null)
    expect(await revogarConvite('Escola Sintética', 'prof+a@exemplo.org')).toBe('revogado')
    const [caminho, opcoes] = apiJsonFalso.mock.calls[0]
    expect(caminho).toBe('/schools/Escola%20Sint%C3%A9tica/invites/prof%2Ba%40exemplo.org')
    expect(opcoes).toEqual({ method: 'DELETE' })
  })
  it('e-mail com barra não escapa do caminho', async () => {
    apiJsonFalso.mockResolvedValue(null)
    await revogarConvite('x', 'a/b@exemplo.org')
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/schools/x/invites/a%2Fb%40exemplo.org')
  })
  it('404: o convite já não existe, sai da lista sem erro', async () => {
    apiJsonFalso.mockRejectedValue(new ApiError('Não encontrado.', { status: 404 }))
    expect(await revogarConvite('x', 'prof@exemplo.org')).toBe('sumiu')
  })
  it.each([409, 403, 500])('%i sobe com o status', async status => {
    apiJsonFalso.mockRejectedValue(new ApiError('x', { status }))
    await expect(revogarConvite('x', 'prof@exemplo.org')).rejects.toMatchObject({ status })
  })
})

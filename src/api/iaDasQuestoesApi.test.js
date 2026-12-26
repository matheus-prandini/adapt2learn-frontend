import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  enviarDocumento,
  gravarIaDaEscola,
  gravarIaDaPlataforma,
  lerIaDaEscola,
  lerIaDaPlataforma,
  lerMudancasDaIa,
} from './iaDasQuestoesApi'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
const { apiJsonFalso, apiFetchFalso } = vi.hoisted(() => ({
  apiJsonFalso: vi.fn(),
  apiFetchFalso: vi.fn(),
}))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
  apiFetch: apiFetchFalso,
}))

beforeEach(() => {
  apiJsonFalso.mockReset().mockResolvedValue({})
  apiFetchFalso.mockReset()
})

describe('IA das questões (adapt2learn#849)', () => {
  it('lê e grava nas rotas certas', async () => {
    await lerIaDaPlataforma()
    await lerMudancasDaIa()
    await lerIaDaEscola()
    expect(apiJsonFalso.mock.calls.map(c => c[0])).toEqual([
      '/plataforma/ia-das-questoes',
      '/plataforma/ia-das-questoes/mudancas',
      '/escola/ia-das-questoes',
    ])
    const pedido = { config: {}, versao_lida: null, motivo: 'teste' }
    await gravarIaDaPlataforma(/** @type {any} */ (pedido))
    await gravarIaDaEscola({ escolhas: { treino: 'm' } })
    const [daPlataforma, daEscola] = apiJsonFalso.mock.calls.slice(3)
    expect(daPlataforma[1].method).toBe('PUT')
    expect(JSON.parse(daPlataforma[1].body)).toEqual(pedido)
    expect(JSON.parse(daEscola[1].body)).toEqual({ escolhas: { treino: 'm' } })
  })

  it('o envio só leva a IA quando o professor escolheu uma', async () => {
    apiFetchFalso.mockImplementation(async () => new Response('{"status":"ok"}', { status: 202 }))
    const dados = { file: new File(['x'], 'sint.txt'), discipline: 'D', subarea: 'S' }
    await enviarDocumento({ ...dados, ia: '' })
    expect(apiFetchFalso.mock.calls[0][1].body.has('ia')).toBe(false)
    expect(await enviarDocumento({ ...dados, ia: 'm' })).toEqual({ status: 'ok' })
    const corpo = apiFetchFalso.mock.calls[1][1].body
    expect([corpo.get('ia'), corpo.get('discipline'), corpo.get('subarea')]).toEqual([
      'm',
      'D',
      'S',
    ])
  })
})

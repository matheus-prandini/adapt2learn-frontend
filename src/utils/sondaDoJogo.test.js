import { afterEach, describe, expect, test, vi } from 'vitest'
import { parametrosLidosDoJogo, pastaDoJogoResponde } from './sondaDoJogo'

afterEach(() => {
  vi.useRealTimers()
})

const resposta = ok => async () => ({ ok })

describe('pastaDoJogoResponde', () => {
  test('200 é sim, 404 é não', async () => {
    expect(await pastaDoJogoResponde('/games/j/20250713153206/', { buscar: resposta(true) })).toBe(
      true
    )
    expect(await pastaDoJogoResponde('/games/j/20250713153206/', { buscar: resposta(false) })).toBe(
      false
    )
  })

  test('faz HEAD sem credencial, sem cache e sem seguir redirecionamento', async () => {
    const buscar = vi.fn(async () => ({ ok: true }))
    await pastaDoJogoResponde('/games/j/20250713153206/', { buscar })
    const [url, opcoes] = buscar.mock.calls[0]
    expect(url).toBe('/games/j/20250713153206/')
    expect(opcoes).toMatchObject({
      method: 'HEAD',
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'manual',
    })
    expect(opcoes.headers).toBeUndefined()
  })

  test('erro de rede é não', async () => {
    const buscar = async () => {
      throw new TypeError('Failed to fetch')
    }
    expect(await pastaDoJogoResponde('/games/j/v/', { buscar })).toBe(false)
  })

  test('passou do prazo: aborta e diz não', async () => {
    vi.useFakeTimers()
    const buscar = (_url, { signal }) =>
      new Promise((_ok, falha) => signal.addEventListener('abort', () => falha(new Error('abort'))))
    const r = pastaDoJogoResponde('/games/j/v/', { buscar, prazoMs: 50 })
    await vi.advanceTimersByTimeAsync(60)
    expect(await r).toBe(false)
  })

  test.each([
    ['https://outro.exemplo/games/j/', 'outro domínio'],
    ['//outro.exemplo/games/j/', 'barra dupla'],
    ['/api/me', 'fora de /games/'],
    ['', 'vazio'],
    [null, 'não é texto'],
  ])('%j (%s): nem consulta', async url => {
    const buscar = vi.fn(async () => ({ ok: true }))
    expect(await pastaDoJogoResponde(url, { buscar })).toBe(false)
    expect(buscar).not.toHaveBeenCalled()
  })
})

// front #204: o parametros_lidos do game.json da versão, sem nunca rejeitar.
describe('parametrosLidosDoJogo (#204)', () => {
  const json =
    (corpo, ok = true) =>
    async () => ({ ok, json: async () => corpo })

  test('lê o campo do game.json da pasta, sem credencial e sem cache', async () => {
    const pedidos = []
    const buscar = async (url, opcoes) => {
      pedidos.push({ url, opcoes })
      return { ok: true, json: async () => ({ parametros_lidos: ['game_id'] }) }
    }
    expect(await parametrosLidosDoJogo('games/j/20250713153206/', { buscar })).toEqual(['game_id'])
    expect(pedidos[0].url).toBe('/games/j/20250713153206/game.json')
    expect(pedidos[0].opcoes).toMatchObject({
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'manual',
    })
  })

  test.each([
    [json({}, false), '404'],
    [json({ nome: 'x' }), 'sem o campo'],
    [json(null), 'JSON null'],
    [json(['user_id']), 'lista na raiz'],
    [
      async () => ({
        ok: true,
        json: async () => {
          throw new SyntaxError('json')
        },
      }),
      'JSON inválido',
    ],
    [
      async () => {
        throw new Error('rede')
      },
      'erro de rede',
    ],
  ])('%#: %s → null', async (buscar, _nome) => {
    expect(await parametrosLidosDoJogo('games/j', { buscar })).toBeNull()
  })

  test('caminho fora de games/ nem busca', async () => {
    let buscou = false
    const buscar = async () => {
      buscou = true
      return { ok: true, json: async () => ({ parametros_lidos: [] }) }
    }
    expect(await parametrosLidosDoJogo('/api/me', { buscar })).toBeNull()
    expect(await parametrosLidosDoJogo(null, { buscar })).toBeNull()
    expect(await parametrosLidosDoJogo('games/../api', { buscar })).toBeNull()
    expect(buscou).toBe(false)
  })

  test('passou do prazo: aborta e devolve null', async () => {
    vi.useFakeTimers()
    const buscar = (_url, { signal }) =>
      new Promise((_ok, falha) => signal.addEventListener('abort', () => falha(new Error('abort'))))
    const r = parametrosLidosDoJogo('games/j', { buscar, prazoMs: 50 })
    await vi.advanceTimersByTimeAsync(60)
    expect(await r).toBeNull()
  })
})

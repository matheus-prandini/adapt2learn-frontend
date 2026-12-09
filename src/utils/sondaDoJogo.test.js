import { afterEach, describe, expect, test, vi } from 'vitest'
import { pastaDoJogoResponde } from './sondaDoJogo'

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

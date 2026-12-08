import { describe, expect, test } from 'vitest'
import { aquecer, resumoDoAquecimento, urlDoAquecimento } from './aquecer.mjs'

// Relógio falso: esperar() e cada fetch avançam o tempo, sem dormir de verdade.
function relogio() {
  let t = 0
  return {
    agora: () => t,
    esperar: async ms => {
      t += ms
    },
    avancar: ms => {
      t += ms
    },
  }
}

describe('urlDoAquecimento', () => {
  test('rota pública na mesma origem do E2E', () => {
    expect(urlDoAquecimento('https://homolog.web.app')).toBe('https://homolog.web.app/api/schools')
    expect(urlDoAquecimento('https://homolog.web.app/qualquer/coisa')).toBe(
      'https://homolog.web.app/api/schools'
    )
  })
  test('recusa http fora do localhost e URL vazia', () => {
    expect(() => urlDoAquecimento('http://homolog.web.app')).toThrow(/https/)
    expect(() => urlDoAquecimento('')).toThrow()
    expect(urlDoAquecimento('http://localhost:4173')).toBe('http://localhost:4173/api/schools')
  })
})

describe('aquecer', () => {
  test('primeira resposta 2xx encerra', async () => {
    const r = relogio()
    const chamadas = []
    const res = await aquecer({
      url: 'https://x/api/schools',
      fetchFn: async url => {
        chamadas.push(url)
        return { ok: true, status: 200 }
      },
      ...r,
    })
    expect(res).toMatchObject({ ok: true, tentativas: 1, ultimo: 'HTTP 200' })
    expect(chamadas).toEqual(['https://x/api/schools'])
  })

  test('partida a frio: 503 e timeout, depois 200', async () => {
    const r = relogio()
    const respostas = [
      () => ({ ok: false, status: 503 }),
      () => {
        r.avancar(30_000)
        throw Object.assign(new Error('t'), { name: 'TimeoutError' })
      },
      () => ({ ok: true, status: 200 }),
    ]
    const vistos = []
    const res = await aquecer({
      url: 'https://x/api/schools',
      fetchFn: async () => respostas.shift()(),
      aoTentar: t => vistos.push(t.ultimo),
      ...r,
    })
    expect(res.ok).toBe(true)
    expect(res.tentativas).toBe(3)
    expect(vistos).toEqual(['HTTP 503', 'sem resposta no prazo da tentativa', 'HTTP 200'])
  })

  test('para no limite e devolve ok falso, sem rejeitar', async () => {
    const r = relogio()
    let n = 0
    const res = await aquecer({
      url: 'https://x/api/schools',
      fetchFn: async () => {
        n += 1
        throw new TypeError('fetch failed')
      },
      limiteMs: 10_000,
      intervaloMs: 3_000,
      ...r,
    })
    expect(res).toMatchObject({ ok: false, ultimo: 'falha de rede' })
    expect(n).toBe(4) // 0, 3, 6, 9 s; a próxima passaria de 10 s
    expect(res.ms).toBeLessThan(10_000)
  })

  test('4xx não conta como aquecido (rota errada não passa calada)', async () => {
    const r = relogio()
    const res = await aquecer({
      url: 'https://x/api/schools',
      fetchFn: async () => ({ ok: false, status: 404 }),
      limiteMs: 5_000,
      ...r,
    })
    expect(res).toMatchObject({ ok: false, ultimo: 'HTTP 404' })
  })
})

describe('resumoDoAquecimento', () => {
  test('só status e tempo', () => {
    expect(resumoDoAquecimento({ ok: true, tentativas: 2, ms: 12_340, ultimo: 'HTTP 200' })).toBe(
      'backend da homologação respondeu em 12.3 s (2 tentativa(s))'
    )
    expect(resumoDoAquecimento({ ok: false, tentativas: 30, ms: 89_000, ultimo: 'HTTP 503' })).toBe(
      'backend da homologação não respondeu em 89.0 s (30 tentativa(s), última: HTTP 503)'
    )
  })
})

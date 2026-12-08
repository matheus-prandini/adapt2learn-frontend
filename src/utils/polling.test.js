import { describe, it, expect, vi, afterEach } from 'vitest'
import { esperar, pollAte } from './polling'

// Relógio falso: dormir avança o relógio na hora, sem timer real.
function relogio() {
  let t = 0
  return {
    agora: () => t,
    dormir: vi.fn(async (ms, signal) => {
      if (signal?.aborted) return false
      t += ms
      return !signal?.aborted
    }),
  }
}

describe('esperar', () => {
  afterEach(() => vi.useRealTimers())

  it('resolve true depois do tempo', async () => {
    vi.useFakeTimers()
    const p = esperar(1000)
    await vi.advanceTimersByTimeAsync(1000)
    await expect(p).resolves.toBe(true)
  })

  it('resolve false na hora quando o sinal é abortado no meio', async () => {
    vi.useFakeTimers()
    const ctl = new AbortController()
    const p = esperar(60_000, ctl.signal)
    await vi.advanceTimersByTimeAsync(10)
    ctl.abort()
    await expect(p).resolves.toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('sinal já abortado não agenda nada', async () => {
    vi.useFakeTimers()
    const ctl = new AbortController()
    ctl.abort()
    await expect(esperar(1000, ctl.signal)).resolves.toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('pollAte', () => {
  it('para na tentativa em que fica pronto', async () => {
    const r = relogio()
    const tentar = vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(2).mockResolvedValue(3)
    const res = await pollAte({
      tentar,
      pronto: v => v === 3,
      intervaloMs: 5000,
      prazoMs: 60_000,
      ...r,
    })
    expect(res).toEqual({ fim: 'pronto', ultimo: 3, tentativas: 3 })
  })

  it('a primeira tentativa também espera o intervalo', async () => {
    const r = relogio()
    const tentar = vi.fn(async () => r.agora())
    const res = await pollAte({
      tentar,
      pronto: () => true,
      intervaloMs: 5000,
      prazoMs: 60_000,
      ...r,
    })
    expect(res.ultimo).toBe(5000)
  })

  it('para no prazo, sem tentar depois dele', async () => {
    const r = relogio()
    const tentar = vi.fn(async () => 'nada')
    const res = await pollAte({
      tentar,
      pronto: () => false,
      intervaloMs: 5000,
      prazoMs: 600_000,
      ...r,
    })
    expect(res.fim).toBe('prazo')
    expect(res.ultimo).toBe('nada')
    // tentativas em 5 s, 10 s, …, 600 s: a de 605 s já está fora do prazo.
    expect(tentar).toHaveBeenCalledTimes(120)
  })

  it('falha não interrompe: segue tentando e pode ficar pronto depois', async () => {
    const r = relogio()
    const tentar = vi
      .fn()
      .mockRejectedValueOnce(new Error('502'))
      .mockRejectedValueOnce(new Error('502'))
      .mockResolvedValue('ok')
    const res = await pollAte({
      tentar,
      pronto: v => v === 'ok',
      intervaloMs: 5000,
      prazoMs: 60_000,
      ...r,
    })
    expect(res.fim).toBe('pronto')
  })

  it('avisa só a primeira falha de cada sequência', async () => {
    const r = relogio()
    const aoFalhar = vi.fn()
    const tentar = vi
      .fn()
      .mockRejectedValueOnce(new Error('a'))
      .mockRejectedValueOnce(new Error('b'))
      .mockRejectedValueOnce(new Error('c'))
      .mockResolvedValueOnce('ainda não')
      .mockRejectedValueOnce(new Error('d'))
      .mockResolvedValue('ok')
    await pollAte({
      tentar,
      pronto: v => v === 'ok',
      intervaloMs: 5000,
      prazoMs: 60_000,
      aoFalhar,
      ...r,
    })
    expect(aoFalhar.mock.calls.map(c => c[0].message)).toEqual(['a', 'd'])
  })

  it('falha o tempo todo vai até o prazo com um aviso só', async () => {
    const r = relogio()
    const aoFalhar = vi.fn()
    const tentar = vi.fn().mockRejectedValue(new Error('fora'))
    const res = await pollAte({
      tentar,
      pronto: () => true,
      intervaloMs: 5000,
      prazoMs: 60_000,
      aoFalhar,
      ...r,
    })
    expect(res.fim).toBe('prazo')
    expect(res.ultimo).toBeUndefined()
    expect(aoFalhar).toHaveBeenCalledTimes(1)
  })

  it('sinal abortado antes de começar não consulta nada', async () => {
    const r = relogio()
    const ctl = new AbortController()
    ctl.abort()
    const tentar = vi.fn()
    const res = await pollAte({
      tentar,
      pronto: () => true,
      intervaloMs: 5000,
      prazoMs: 60_000,
      signal: ctl.signal,
      ...r,
    })
    expect(res.fim).toBe('cancelado')
    expect(tentar).not.toHaveBeenCalled()
  })

  it('resposta que chega depois do abort é descartada: nem pronto nem aoFalhar', async () => {
    const r = relogio()
    const ctl = new AbortController()
    const pronto = vi.fn(() => true)
    const aoFalhar = vi.fn()
    const tentar = vi.fn(async () => {
      ctl.abort() // a tela saiu enquanto a requisição estava no ar
      return 'resposta velha'
    })
    const res = await pollAte({
      tentar,
      pronto,
      aoFalhar,
      intervaloMs: 5000,
      prazoMs: 60_000,
      signal: ctl.signal,
      ...r,
    })
    expect(res.fim).toBe('cancelado')
    expect(pronto).not.toHaveBeenCalled()
    expect(res.ultimo).toBeUndefined()
  })

  it('falha que chega depois do abort não avisa', async () => {
    const r = relogio()
    const ctl = new AbortController()
    const aoFalhar = vi.fn()
    const tentar = vi.fn(async () => {
      ctl.abort()
      throw new Error('tarde demais')
    })
    const res = await pollAte({
      tentar,
      pronto: () => true,
      aoFalhar,
      intervaloMs: 5000,
      prazoMs: 60_000,
      signal: ctl.signal,
      ...r,
    })
    expect(res.fim).toBe('cancelado')
    expect(aoFalhar).not.toHaveBeenCalled()
  })

  it('abort durante a espera para sem nova consulta (timers reais)', async () => {
    vi.useFakeTimers()
    const ctl = new AbortController()
    const tentar = vi.fn(async () => 'x')
    const p = pollAte({
      tentar,
      pronto: () => false,
      intervaloMs: 5000,
      prazoMs: 600_000,
      signal: ctl.signal,
    })
    await vi.advanceTimersByTimeAsync(12_000)
    expect(tentar).toHaveBeenCalledTimes(2)
    ctl.abort()
    await expect(p).resolves.toMatchObject({ fim: 'cancelado', tentativas: 2 })
    await vi.advanceTimersByTimeAsync(60_000)
    expect(tentar).toHaveBeenCalledTimes(2)
    expect(vi.getTimerCount()).toBe(0)
    vi.useRealTimers()
  })
})

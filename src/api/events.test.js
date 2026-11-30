import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { logPlatformEvent } from './events'

vi.mock('../firebase', () => ({ auth: { currentUser: null }, storage: {} }))

// Só o apiFetch é trocado; jsonBody segue real, para o corpo enviado ser o de verdade.
const { apiFetchFalso } = vi.hoisted(() => ({ apiFetchFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiFetch: apiFetchFalso,
}))

let aviso
beforeEach(() => {
  apiFetchFalso.mockReset()
  aviso = vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  aviso.mockRestore()
})

const corpoEnviado = () => JSON.parse(apiFetchFalso.mock.calls[0][1].body)

describe('logPlatformEvent — o que é enviado', () => {
  it('faz POST em /events/platform com event_type e payload', async () => {
    apiFetchFalso.mockResolvedValue(new Response(null, { status: 204 }))

    await logPlatformEvent('login_success', { origem: 'teste' })

    const [caminho, opcoes] = apiFetchFalso.mock.calls[0]
    expect(caminho).toBe('/events/platform')
    expect(opcoes.method).toBe('POST')
    expect(corpoEnviado()).toEqual({ event_type: 'login_success', payload: { origem: 'teste' } })
  })

  // Sem keepalive o navegador cancela o envio quando o aluno navega para o jogo
  // logo após o clique (window.location.href), e o evento de início se perde.
  it('envia com keepalive para sobreviver à navegação para o jogo', async () => {
    apiFetchFalso.mockResolvedValue(new Response(null, { status: 204 }))

    await logPlatformEvent('game_start')

    expect(apiFetchFalso.mock.calls[0][1].keepalive).toBe(true)
  })

  it('sem payload manda payload vazio, não undefined', async () => {
    apiFetchFalso.mockResolvedValue(new Response(null, { status: 204 }))

    await logPlatformEvent('game_start')

    expect(corpoEnviado()).toEqual({ event_type: 'game_start', payload: {} })
  })

  it('campos extras vão no topo do corpo, ao lado de event_type', async () => {
    apiFetchFalso.mockResolvedValue(new Response(null, { status: 204 }))

    await logPlatformEvent('game_start', { a: 1 }, { game_id: 'g1' })

    expect(corpoEnviado()).toEqual({ event_type: 'game_start', payload: { a: 1 }, game_id: 'g1' })
  })

  // Os campos extras são espalhados DEPOIS de event_type: um extra com o mesmo
  // nome sobrescreve o tipo do evento. Hoje ninguém faz isso; fica fixado.
  it('um extra chamado event_type sobrescreve o tipo do evento', async () => {
    apiFetchFalso.mockResolvedValue(new Response(null, { status: 204 }))

    await logPlatformEvent('a', {}, { event_type: 'b' })

    expect(corpoEnviado().event_type).toBe('b')
  })
})

describe('logPlatformEvent — best-effort: nunca quebra o fluxo do aluno', () => {
  // Se rejeitasse, um backend fora do ar impediria o aluno de entrar no jogo
  // em todo handler que faz `await logPlatformEvent(...)` antes de navegar.
  it('falha de rede vira console.warn e a Promise resolve', async () => {
    apiFetchFalso.mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(logPlatformEvent('login_success')).resolves.toBeUndefined()

    expect(aviso).toHaveBeenCalledTimes(1)
    expect(aviso.mock.calls[0][0]).toContain('login_success')
    expect(aviso.mock.calls[0][1]).toBe('Failed to fetch')
  })

  it('rejeição sem message (valor cru) também é engolida e logada', async () => {
    apiFetchFalso.mockRejectedValue('quebrou')

    await expect(logPlatformEvent('x')).resolves.toBeUndefined()

    expect(aviso.mock.calls[0][1]).toBe('quebrou')
  })

  it('rejeição com null não estoura dentro do catch', async () => {
    apiFetchFalso.mockRejectedValue(null)

    await expect(logPlatformEvent('x')).resolves.toBeUndefined()

    expect(aviso).toHaveBeenCalledTimes(1)
  })

  it('usuário sem login (401 do httpClient) não lança — o evento é descartado com aviso', async () => {
    const { apiFetch } = await vi.importActual('./httpClient')
    apiFetchFalso.mockImplementation(apiFetch)

    await expect(logPlatformEvent('pagina_aberta')).resolves.toBeUndefined()

    expect(aviso.mock.calls[0][1]).toBe('Usuário não autenticado.')
  })

  // LACUNA CONHECIDA: a resposta não é inspecionada. Um 4xx/5xx do backend
  // (ex.: 422 por event_type inválido, 500 no Firestore) resolve em silêncio,
  // sem console.warn — o evento se perde e ninguém vê, nem no console do navegador.
  // Receita: após o apiFetch, `if (!res.ok) console.warn(..., res.status)`.
  // Não consertado: o time não edita código de runtime; e é uma escolha de
  // produto o quanto de ruído de console se quer em analytics.
  it('LACUNA: resposta HTTP de erro não gera aviso nenhum', async () => {
    apiFetchFalso.mockResolvedValue(new Response('{"detail":"x"}', { status: 500 }))

    await expect(logPlatformEvent('game_start')).resolves.toBeUndefined()

    expect(aviso).not.toHaveBeenCalled()
  })
})

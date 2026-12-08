import { beforeEach, describe, expect, it, vi } from 'vitest'
import { API_BASE_URL } from './config'
import {
  ApiError,
  apiFetch,
  apiJson,
  apiJsonPublico,
  jsonBody,
  mapApiError,
  parseJsonOrThrow,
} from './httpClient'

// O httpClient importa ../firebase, que inicializa o SDK. Nada disso precisa
// existir para testar o cliente: o que importa é o token que ele anexa.
const { authFalso } = vi.hoisted(() => ({ authFalso: { currentUser: null } }))
vi.mock('../firebase', () => ({ auth: authFalso, storage: {} }))

const comUsuario = () => {
  authFalso.currentUser = { getIdToken: async () => 'token-de-teste' }
}

/** Response com corpo JSON, como a API devolve. */
const resposta = (corpo, status = 200) =>
  new Response(corpo === null ? null : JSON.stringify(corpo), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

beforeEach(() => {
  authFalso.currentUser = null
  vi.unstubAllGlobals()
})

describe('mapApiError', () => {
  it('traduz os status que o usuário realmente vê', () => {
    expect(mapApiError(401)).toBe('Sessão expirada. Faça login novamente.')
    expect(mapApiError(403)).toBe('Você não tem permissão para esta ação.')
    expect(mapApiError(404)).toBe('Conteúdo não encontrado.')
    expect(mapApiError(502)).toContain('temporariamente indisponível')
  })

  it('usa o fallback de quem chamou nos status sem tradução', () => {
    expect(mapApiError(500, 'Falha ao carregar jogos.')).toBe('Falha ao carregar jogos.')
  })

  it('sem fallback, ainda diz qual foi o status — não uma mensagem vazia', () => {
    expect(mapApiError(500)).toBe('Erro inesperado (500).')
  })

  // O fallback não pode sobrepor a tradução: 403 com fallback genérico tem de
  // continuar dizendo que é permissão, senão a tela perde a única pista útil.
  it('a tradução específica vence o fallback', () => {
    expect(mapApiError(403, 'Falha ao carregar jogos.')).toBe(
      'Você não tem permissão para esta ação.'
    )
  })
})

describe('apiFetch', () => {
  it('recusa antes de sair da máquina quando não há usuário', async () => {
    const fetchFalso = vi.fn()
    vi.stubGlobal('fetch', fetchFalso)

    await expect(apiFetch('/me')).rejects.toMatchObject({ name: 'ApiError', status: 401 })
    expect(fetchFalso).not.toHaveBeenCalled()
  })

  it('anexa o Bearer do Firebase e monta a URL sobre API_BASE_URL', async () => {
    comUsuario()
    const fetchFalso = vi.fn().mockResolvedValue(resposta({ ok: true }))
    vi.stubGlobal('fetch', fetchFalso)

    await apiFetch('/me')

    const [url, options] = fetchFalso.mock.calls[0]
    expect(url).toBe(`${API_BASE_URL}/me`)
    expect(options.headers.get('Authorization')).toBe('Bearer token-de-teste')
  })

  it('não sobrescreve um Authorization que quem chamou já pôs', async () => {
    comUsuario()
    const fetchFalso = vi.fn().mockResolvedValue(resposta({}))
    vi.stubGlobal('fetch', fetchFalso)

    await apiFetch('/me', { headers: { Authorization: 'Bearer outro' } })

    expect(fetchFalso.mock.calls[0][1].headers.get('Authorization')).toBe('Bearer outro')
  })

  it('põe Content-Type quando o corpo é string JSON', async () => {
    comUsuario()
    const fetchFalso = vi.fn().mockResolvedValue(resposta({}))
    vi.stubGlobal('fetch', fetchFalso)

    await apiFetch('/sessions', { method: 'POST', ...jsonBody({ a: 1 }) })

    const options = fetchFalso.mock.calls[0][1]
    expect(options.headers.get('Content-Type')).toBe('application/json')
    expect(options.body).toBe('{"a":1}')
  })

  // Upload de documento e de ícone vão como FormData. Se o cliente puser
  // Content-Type aqui, o boundary não é gerado e o backend recusa o upload.
  it('NÃO põe Content-Type quando o corpo é FormData', async () => {
    comUsuario()
    const fetchFalso = vi.fn().mockResolvedValue(resposta({}))
    vi.stubGlobal('fetch', fetchFalso)

    const form = new FormData()
    form.append('arquivo', 'conteudo')
    await apiFetch('/upload', { method: 'POST', body: form })

    expect(fetchFalso.mock.calls[0][1].headers.get('Content-Type')).toBeNull()
  })
})

describe('parseJsonOrThrow', () => {
  it('devolve o corpo parseado em 200', async () => {
    await expect(parseJsonOrThrow(resposta({ uid: 'u1', role: 'teacher' }))).resolves.toEqual({
      uid: 'u1',
      role: 'teacher',
    })
  })

  it('204 devolve null sem tentar parsear', async () => {
    await expect(parseJsonOrThrow(new Response(null, { status: 204 }))).resolves.toBeNull()
  })

  it('200 com corpo vazio devolve null em vez de estourar no JSON.parse', async () => {
    await expect(parseJsonOrThrow(new Response('', { status: 200 }))).resolves.toBeNull()
  })

  it('preserva o status no ApiError — é como a tela distingue 404 de 5xx', async () => {
    const erro = await parseJsonOrThrow(resposta({ detail: 'não cadastrado' }, 404)).catch(e => e)
    expect(erro).toBeInstanceOf(ApiError)
    expect(erro.status).toBe(404)
    expect(erro.detail).toBe('não cadastrado')
    expect(erro.message).toBe('Conteúdo não encontrado. não cadastrado')
  })

  // Página de erro do proxy, HTML do Cloud Run em cold start, corpo truncado:
  // nenhum deles pode virar SyntaxError em cima do erro que já aconteceu.
  it('corpo não-JSON em erro não derruba o parse — segue só com o status', async () => {
    const erro = await parseJsonOrThrow(
      new Response('<html>502 Bad Gateway</html>', { status: 502 })
    ).catch(e => e)
    expect(erro.status).toBe(502)
    expect(erro.message).toContain('temporariamente indisponível')
    expect(erro.detail).toBe('')
  })

  it('aceita `message` quando o backend não usa `detail`', async () => {
    const erro = await parseJsonOrThrow(resposta({ message: 'sem vaga' }, 409), 'Falhou.').catch(
      e => e
    )
    expect(erro.message).toBe('Falhou. sem vaga')
  })

  // CARACTERIZAÇÃO, não aprovação: é exatamente por este comportamento que
  // studyApi.js tem parser próprio. Os 409 do /study/* trazem `detail` como
  // OBJETO, e aqui ele é interpolado na mensagem. Se algum dia o cliente comum
  // passar a tratar objeto, este teste quebra — e aí studyApi pode ser unificado.
  it('detail em objeto vira "[object Object]" na mensagem (motivo do parser de studyApi)', async () => {
    const erro = await parseJsonOrThrow(
      resposta({ detail: { planned_date: '2026-03-02', effective_date: '2026-03-09' } }, 409),
      'Falhou.'
    ).catch(e => e)
    expect(erro.message).toContain('[object Object]')
    expect(erro.detail).toEqual({ planned_date: '2026-03-02', effective_date: '2026-03-09' })
  })
})

describe('apiJson', () => {
  it('chama e já parseia', async () => {
    comUsuario()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta([{ id: 'g1' }])))

    await expect(apiJson('/games')).resolves.toEqual([{ id: 'g1' }])
  })

  it('converte !ok em ApiError com o fallback de quem chamou', async () => {
    comUsuario()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta({}, 500)))

    await expect(apiJson('/games', undefined, 'Falha ao carregar jogos.')).rejects.toMatchObject({
      status: 500,
      message: 'Falha ao carregar jogos.',
    })
  })
})

describe('apiJsonPublico', () => {
  it('funciona sem usuário e não manda Authorization', async () => {
    const fetchFalso = vi.fn(async () => resposta([{ id: 'a', nome: 'A' }]))
    vi.stubGlobal('fetch', fetchFalso)
    expect(await apiJsonPublico('/schools')).toEqual([{ id: 'a', nome: 'A' }])
    const [url, opcoes] = fetchFalso.mock.calls[0]
    expect(url).toBe(`${API_BASE_URL}/schools`)
    expect(opcoes.method).toBe('GET')
    expect(opcoes.headers).toBeUndefined()
  })

  it('mesmo com usuário logado, não anexa o token', async () => {
    comUsuario()
    const fetchFalso = vi.fn(async () => resposta([]))
    vi.stubGlobal('fetch', fetchFalso)
    await apiJsonPublico('/schools')
    expect(fetchFalso.mock.calls[0][1].headers).toBeUndefined()
  })

  it('converte !ok em ApiError com o status e o fallback', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('fora', { status: 503 }))
    )
    await expect(apiJsonPublico('/schools', 'Sem lista.')).rejects.toMatchObject({
      name: 'ApiError',
      status: 503,
      message: 'Sem lista.',
    })
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createWordChallenges,
  fetchNextWordChallenge,
  listWordChallenges,
  listWordChallengesForSchool,
  pollWordChallengesList,
  submitWordChallengeResponse,
} from './wordChallengesApi'

vi.mock('../firebase', () => ({ auth: { currentUser: null }, storage: {} }))

// Só o apiFetch é trocado: parseJsonOrThrow e a normalização seguem reais,
// porque o que está sob teste é o caminho inteiro de uma resposta da API.
const { apiFetchFalso } = vi.hoisted(() => ({ apiFetchFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiFetch: apiFetchFalso,
}))

const resposta = (corpo, status = 200) =>
  new Response(corpo === null ? null : JSON.stringify(corpo), { status })

const FILTROS = {
  school_id: 'Associação21Down',
  discipline: 'Português',
  subarea: 'Leitura de Letras',
}

beforeEach(() => {
  apiFetchFalso.mockReset()
})

describe('listWordChallenges', () => {
  it('manda a escola sempre e os filtros opcionais só quando existem', async () => {
    apiFetchFalso.mockImplementation(() => Promise.resolve(resposta([])))

    await listWordChallenges({ school_id: 'Eseba' })
    let qs = new URLSearchParams(apiFetchFalso.mock.calls[0][0].split('?')[1])
    expect(qs.get('school_id')).toBe('Eseba')
    expect(qs.has('discipline')).toBe(false)
    expect(qs.has('subarea')).toBe(false)

    apiFetchFalso.mockClear()
    await listWordChallenges(FILTROS)
    qs = new URLSearchParams(apiFetchFalso.mock.calls[0][0].split('?')[1])
    expect(qs.get('discipline')).toBe('Português')
    expect(qs.get('subarea')).toBe('Leitura de Letras')
  })

  it('devolve a lista já normalizada, venha em envelope ou não', async () => {
    apiFetchFalso.mockResolvedValue(resposta({ items: [{ _id: 'a', word: 'casa' }] }))

    const itens = await listWordChallenges({ school_id: 'Eseba' })

    expect(itens).toHaveLength(1)
    expect(itens[0]).toMatchObject({ id: 'a', word: 'casa' })
  })
})

describe('listWordChallengesForSchool', () => {
  // O GameSelect chama isto antes de o perfil resolver. Sem a guarda, saía uma
  // requisição com school_id vazio a cada render inicial.
  it('escola vazia nem chama a API', async () => {
    await expect(listWordChallengesForSchool('')).resolves.toEqual([])
    await expect(listWordChallengesForSchool(undefined)).resolves.toEqual([])
    expect(apiFetchFalso).not.toHaveBeenCalled()
  })

  // Escola sem banco ainda é escola válida: 404 aqui é "não tem desafio", não
  // erro. Se virar exceção, o aluno perde a tela de seleção inteira.
  it('404 é lista vazia, não erro', async () => {
    apiFetchFalso.mockResolvedValue(resposta({ detail: 'sem banco' }, 404))
    await expect(listWordChallengesForSchool('Eseba')).resolves.toEqual([])
  })

  it('5xx continua estourando — isso é falha de verdade', async () => {
    apiFetchFalso.mockResolvedValue(resposta({}, 500))
    await expect(listWordChallengesForSchool('Eseba')).rejects.toMatchObject({ status: 500 })
  })
})

describe('fetchNextWordChallenge', () => {
  it('404 vira null: "acabaram os desafios" não é erro para o jogo', async () => {
    apiFetchFalso.mockResolvedValue(resposta({ detail: 'nada' }, 404))
    await expect(fetchNextWordChallenge(FILTROS)).resolves.toBeNull()
  })

  it('200 devolve o item e a query leva os três filtros', async () => {
    apiFetchFalso.mockResolvedValue(resposta({ id: 'd1', word: 'bola' }))

    await expect(fetchNextWordChallenge(FILTROS)).resolves.toEqual({ id: 'd1', word: 'bola' })

    const qs = new URLSearchParams(apiFetchFalso.mock.calls[0][0].split('?')[1])
    expect([qs.get('school_id'), qs.get('discipline'), qs.get('subarea')]).toEqual([
      FILTROS.school_id,
      FILTROS.discipline,
      FILTROS.subarea,
    ])
  })
})

describe('createWordChallenges', () => {
  it('202 devolve o corpo do job aceito', async () => {
    apiFetchFalso.mockResolvedValue(resposta({ job_id: 'j1' }, 202))
    await expect(createWordChallenges({ school_id: 'Eseba' })).resolves.toEqual({ job_id: 'j1' })
  })

  it('202 sem corpo não estoura — devolve objeto vazio', async () => {
    apiFetchFalso.mockResolvedValue(new Response('', { status: 202 }))
    await expect(createWordChallenges({ school_id: 'Eseba' })).resolves.toEqual({})
  })

  it('erro estoura com o status preservado', async () => {
    apiFetchFalso.mockResolvedValue(resposta({ detail: 'palavra repetida' }, 409))
    await expect(createWordChallenges({ school_id: 'Eseba' })).rejects.toMatchObject({
      status: 409,
    })
  })
})

describe('submitWordChallengeResponse', () => {
  it('posta a resposta e não devolve corpo', async () => {
    apiFetchFalso.mockResolvedValue(new Response(null, { status: 204 }))

    await expect(
      submitWordChallengeResponse({ challenge_id: 'd1', correct: true })
    ).resolves.toBeUndefined()

    const [path, options] = apiFetchFalso.mock.calls[0]
    expect(path).toBe('/word-challenges/responses')
    expect(options.method).toBe('POST')
    expect(JSON.parse(options.body)).toEqual({ challenge_id: 'd1', correct: true })
  })
})

// O polling é a parte deste módulo que já custou caro na plataforma: um laço
// que não termina deixa a tela girando e o backend recebendo requisição em
// série. Os testes abaixo fixam QUANDO ele para.
describe('pollWordChallengesList — terminação', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('para na primeira passada quando já há itens', async () => {
    apiFetchFalso.mockImplementation(() => Promise.resolve(resposta([{ id: 'a' }])))

    const itens = await pollWordChallengesList(FILTROS, { intervalMs: 1000, timeoutMs: 10_000 })

    expect(itens).toHaveLength(1)
    expect(apiFetchFalso).toHaveBeenCalledTimes(1)
  })

  it('para e devolve a lista na passada em que ela chega', async () => {
    vi.useFakeTimers()
    apiFetchFalso
      .mockImplementationOnce(() => Promise.resolve(resposta([])))
      .mockImplementationOnce(() => Promise.resolve(resposta([])))
      .mockImplementation(() => Promise.resolve(resposta([{ id: 'a' }, { id: 'b' }])))

    const p = pollWordChallengesList(FILTROS, { intervalMs: 1000, timeoutMs: 60_000 })
    await vi.advanceTimersByTimeAsync(3000)

    await expect(p).resolves.toHaveLength(2)
    expect(apiFetchFalso).toHaveBeenCalledTimes(3)
  })

  it('espera pelo minCount antes de devolver', async () => {
    vi.useFakeTimers()
    apiFetchFalso
      .mockImplementationOnce(() => Promise.resolve(resposta([{ id: 'a' }])))
      .mockImplementation(() => Promise.resolve(resposta([{ id: 'a' }, { id: 'b' }, { id: 'c' }])))

    const p = pollWordChallengesList(FILTROS, {
      intervalMs: 1000,
      timeoutMs: 60_000,
      minCount: 3,
    })
    await vi.advanceTimersByTimeAsync(2000)

    await expect(p).resolves.toHaveLength(3)
    expect(apiFetchFalso).toHaveBeenCalledTimes(2)
  })

  // CUIDADO documentado: minCount 0 NÃO significa "devolva o que vier". A
  // condição de parada é `length >= minCount && length > 0`, então lista vazia
  // faz o laço ir até o timeout — 150s no default. Quem chama precisa saber que
  // "nenhum item" custa o timeout inteiro, não uma passada.
  it('lista sempre vazia vai até o timeout e devolve []', async () => {
    vi.useFakeTimers()
    apiFetchFalso.mockImplementation(() => Promise.resolve(resposta([])))

    const p = pollWordChallengesList(FILTROS, { intervalMs: 1000, timeoutMs: 5000 })
    await vi.advanceTimersByTimeAsync(6000)

    await expect(p).resolves.toEqual([])
    expect(apiFetchFalso).toHaveBeenCalledTimes(5)
  })

  it('erro da API interrompe o laço em vez de ficar tentando até o timeout', async () => {
    apiFetchFalso.mockResolvedValue(resposta({}, 500))

    await expect(
      pollWordChallengesList(FILTROS, { intervalMs: 1000, timeoutMs: 60_000 })
    ).rejects.toMatchObject({ status: 500 })
    expect(apiFetchFalso).toHaveBeenCalledTimes(1)
  })

  // A tela saiu (troca de aba ou de disciplina/subárea): o laço não pode seguir
  // consultando por 150 s.
  it('abort no meio da espera para na hora, sem nova consulta', async () => {
    vi.useFakeTimers()
    apiFetchFalso.mockImplementation(() => Promise.resolve(resposta([])))
    const ctl = new AbortController()

    const p = pollWordChallengesList(FILTROS, {
      intervalMs: 4000,
      timeoutMs: 150_000,
      signal: ctl.signal,
    })
    await vi.advanceTimersByTimeAsync(5000)
    expect(apiFetchFalso).toHaveBeenCalledTimes(2)

    ctl.abort()
    await expect(p).resolves.toEqual([])
    await vi.advanceTimersByTimeAsync(150_000)
    expect(apiFetchFalso).toHaveBeenCalledTimes(2)
  })

  it('sinal já abortado não consulta nada', async () => {
    const ctl = new AbortController()
    ctl.abort()

    await expect(
      pollWordChallengesList(FILTROS, { intervalMs: 1000, timeoutMs: 60_000, signal: ctl.signal })
    ).resolves.toEqual([])
    expect(apiFetchFalso).not.toHaveBeenCalled()
  })
})

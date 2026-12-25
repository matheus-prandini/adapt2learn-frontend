import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  loadNextChallengeForGame,
  parseWordChallengeGameParams,
  recordChallengeResponse,
} from './wordChallengesGameBridge'

const { fetchFalso, submitFalso } = vi.hoisted(() => ({
  fetchFalso: vi.fn(),
  submitFalso: vi.fn(),
}))
vi.mock('./wordChallengesApi', () => ({
  fetchNextWordChallenge: fetchFalso,
  submitWordChallengeResponse: submitFalso,
}))

beforeEach(() => {
  fetchFalso.mockReset()
  submitFalso.mockReset()
})

// Esta é a fronteira com os bundles externos: os nomes abaixo chegam na query
// string montada em utils/urlDoJogo.js e NÃO podem ser renomeados de um lado só.
describe('parseWordChallengeGameParams', () => {
  it('lê os parâmetros da query string do jogo', () => {
    expect(
      parseWordChallengeGameParams(
        '?school_id=Associa%C3%A7%C3%A3o21Down&discipline=Portugu%C3%AAs&subarea=Leitura&session_number=4'
      )
    ).toEqual({
      school_id: 'Associação21Down',
      discipline: 'Português',
      subarea: 'Leitura',
      session_number: 4,
    })
  })

  it('aceita URLSearchParams pronto, não só string', () => {
    const params = new URLSearchParams({ school_id: 'Eseba', session_number: '2' })
    expect(parseWordChallengeGameParams(params)).toMatchObject({
      school_id: 'Eseba',
      session_number: 2,
    })
  })

  it('parâmetro ausente vira string vazia, nunca null no corpo da requisição', () => {
    expect(parseWordChallengeGameParams('')).toEqual({
      school_id: '',
      discipline: '',
      subarea: '',
      session_number: undefined,
    })
  })

  // session_number é number no backend. '0' e texto viram undefined de
  // propósito: é melhor o campo não ir do que ir como 0 e o backend gravar a
  // resposta na sessão errada.
  it('session_number inválido ou zero vira undefined, não 0', () => {
    for (const bruto of ['0', 'abc', '']) {
      expect(parseWordChallengeGameParams(`session_number=${bruto}`).session_number).toBeUndefined()
    }
  })

  it('session_number numérico é convertido para number', () => {
    expect(parseWordChallengeGameParams('session_number=12').session_number).toBe(12)
  })
})

describe('as duas chamadas que o jogo faz em runtime', () => {
  it('loadNextChallengeForGame repassa os filtros', async () => {
    fetchFalso.mockResolvedValue({ id: 'd1' })
    const filtros = { school_id: 'Eseba', discipline: 'Português', subarea: 'Leitura' }

    await expect(loadNextChallengeForGame(filtros)).resolves.toEqual({ id: 'd1' })
    expect(fetchFalso).toHaveBeenCalledWith(filtros)
  })

  it('recordChallengeResponse manda só os três campos do contrato', async () => {
    submitFalso.mockResolvedValue(undefined)

    await recordChallengeResponse({
      challenge_id: 'd1',
      game_session_number: 3,
      correct: false,
      lixo: 'nao deve passar',
    })

    expect(submitFalso).toHaveBeenCalledWith({
      challenge_id: 'd1',
      game_session_number: 3,
      correct: false,
    })
  })
})

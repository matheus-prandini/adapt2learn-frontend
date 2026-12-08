import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  STUDY_ERROR,
  activateWave,
  allocateStudy,
  deactivateWave,
  dominiosDaCapacidade,
  getAudit,
  getBankHealth,
  getParticipants,
  getSessionCapacity,
  getWordBank,
  precomputeWeights,
  setProbe,
  updateParticipant,
} from './studyApi'

vi.mock('../firebase', () => ({ auth: { currentUser: null }, storage: {} }))

// Só o apiFetch é trocado: o ApiError e o resto do httpClient ficam reais,
// porque é justamente a diferença entre os dois parsers que está sob teste.
const { apiFetchFalso } = vi.hoisted(() => ({ apiFetchFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiFetch: apiFetchFalso,
}))

const resposta = (corpo, status = 200) =>
  new Response(corpo === null ? null : JSON.stringify(corpo), { status })

/** O que o apiFetch recebeu: [path, options]. */
const chamada = (n = 0) => apiFetchFalso.mock.calls[n]

beforeEach(() => {
  apiFetchFalso.mockReset()
})

describe('códigos que o diálogo de ativação trata de forma específica', () => {
  it('são os que o backend realmente usa', () => {
    expect(STUDY_ERROR.NEEDS_CONFIRMATION).toBe(428)
    expect(STUDY_ERROR.CONFLICT).toBe(409)
  })
})

describe('o parser próprio do /study/* preserva o detail estruturado', () => {
  // A razão de existir deste parser. Com o cliente comum, este mesmo 409
  // chegaria ao operador como "[object Object]" — e ele não saberia QUAL data
  // divergiu no dia de ligar a intervenção.
  it('409 de calendário: detail fica inteiro em err.detail, não na mensagem', async () => {
    apiFetchFalso.mockResolvedValue(
      resposta({ detail: { planned_date: '2026-03-02', effective_date: '2026-03-09' } }, 409)
    )

    const erro = await activateWave({ wave: 1, domain: 'leitura' }).catch(e => e)

    expect(erro.status).toBe(409)
    expect(erro.detail).toEqual({ planned_date: '2026-03-02', effective_date: '2026-03-09' })
    expect(erro.message).not.toContain('[object Object]')
    expect(erro.message).toBe('Erro inesperado (409).')
  })

  it('409 de domínio de controle: a lista de uids ofendidos chega à tela', async () => {
    apiFetchFalso.mockResolvedValue(
      resposta(
        { detail: { detail: 'domínio de controle', offending_uids: ['uid-a', 'uid-b'] } },
        409
      )
    )

    const erro = await activateWave({ wave: 2, domain: 'numeracia' }).catch(e => e)

    expect(erro.message).toBe('domínio de controle')
    expect(erro.detail.offending_uids).toEqual(['uid-a', 'uid-b'])
  })

  it('detail em string segue sendo a mensagem', async () => {
    apiFetchFalso.mockResolvedValue(resposta({ detail: 'frase de confirmação ausente' }, 428))

    const erro = await deactivateWave({ wave: 1, domain: 'leitura' }).catch(e => e)

    expect(erro.status).toBe(STUDY_ERROR.NEEDS_CONFIRMATION)
    expect(erro.message).toBe('frase de confirmação ausente')
  })

  it('corpo não-JSON no erro não derruba o parse', async () => {
    apiFetchFalso.mockResolvedValue(new Response('<html>502</html>', { status: 502 }))

    const erro = await getParticipants().catch(e => e)

    expect(erro.status).toBe(502)
    expect(erro.message).toBe('Erro inesperado (502).')
  })

  it('204 e corpo vazio devolvem null em vez de estourar', async () => {
    apiFetchFalso.mockResolvedValue(new Response('', { status: 200 }))
    await expect(getParticipants()).resolves.toBeNull()
  })
})

describe('rotas e corpos', () => {
  beforeEach(() => {
    // mockImplementation, e não mockResolvedValue: um Response só pode ter o
    // corpo lido uma vez, e os testes que chamam duas rotas reusariam o mesmo.
    apiFetchFalso.mockImplementation(() => Promise.resolve(resposta({ ok: true })))
  })

  it('getParticipants vai no roster', async () => {
    await getParticipants()
    expect(chamada()[0]).toBe('/study/participants')
  })

  // Um uid com barra ou espaço sem encode viraria outra rota — ou, pior,
  // acertaria o participante errado.
  it('updateParticipant encoda o uid no path', async () => {
    await updateParticipant('uid/com barra', { wave: 1 })

    const [path, options] = chamada()
    expect(path).toBe('/study/participants/uid%2Fcom%20barra')
    expect(options.method).toBe('PUT')
    expect(JSON.parse(options.body)).toEqual({ wave: 1 })
  })

  it('activateWave passa o corpo adiante — inclusive o dry_run do preview', async () => {
    await activateWave({ wave: 1, domain: 'leitura', dry_run: true })

    const [path, options] = chamada()
    expect(path).toBe('/study/activate')
    expect(options.method).toBe('POST')
    expect(JSON.parse(options.body)).toEqual({ wave: 1, domain: 'leitura', dry_run: true })
  })

  it('deactivateWave é rota separada da de ativar', async () => {
    await deactivateWave({ wave: 1, domain: 'leitura', confirmation: 'DESATIVAR ONDA 1 LEITURA' })
    expect(chamada()[0]).toBe('/study/deactivate')
  })

  it('getAudit leva o limite na query', async () => {
    await getAudit(25)
    expect(chamada()[0]).toBe('/study/audit?limit=25')

    apiFetchFalso.mockClear()
    await getAudit()
    expect(chamada()[0]).toBe('/study/audit?limit=100')
  })

  // A semente tem de voltar no apply: sem ela a alocação gravada seria outra
  // que a mostrada na tela, e a reprodutibilidade do artigo deixaria de existir.
  it('allocateStudy preserva a semente do dry-run no apply', async () => {
    await allocateStudy({ dry_run: false, seed: 20260302 })
    expect(JSON.parse(chamada()[1].body)).toEqual({ dry_run: false, seed: 20260302 })
  })

  it('precomputeWeights posta o corpo da onda', async () => {
    await precomputeWeights({ wave: 1 })
    const [path, options] = chamada()
    expect(path).toBe('/study/precompute')
    expect(options.method).toBe('POST')
  })

  it('getBankHealth e getWordBank montam a query dos filtros', async () => {
    await getBankHealth({
      domain: 'leitura',
      school_id: 'Associação21Down',
      discipline: 'Português',
      subarea: 'Leitura de Letras',
    })
    const qs = new URLSearchParams(chamada()[0].split('?')[1])
    expect(qs.get('school_id')).toBe('Associação21Down')
    expect(qs.get('subarea')).toBe('Leitura de Letras')

    apiFetchFalso.mockClear()
    await getWordBank({ school_id: 'Eseba', discipline: 'Português', subarea: 'Leitura' })
    expect(chamada()[0]).toContain('/study/word-bank?')
  })

  it('setProbe encoda o id do desafio e manda só o campo probe', async () => {
    await setProbe('desafio com espaço', true)

    const [path, options] = chamada()
    expect(path).toBe('/study/word-bank/desafio%20com%20espa%C3%A7o/probe')
    expect(options.method).toBe('PUT')
    expect(JSON.parse(options.body)).toEqual({ probe: true })
  })
})

// Sem platform_admin, /study/config fecha (backend #189) e a lista de domínios
// para conferir o banco sai de /study/session-capacity, que segue aberta.
describe('domínios pela capacidade da sessão', () => {
  it('getSessionCapacity manda escola, disciplina e subárea', async () => {
    apiFetchFalso.mockResolvedValue(resposta({ fits: true, domains: [] }))
    await getSessionCapacity({
      school_id: 'Escola Sintética',
      discipline: 'Português',
      subarea: 'Leitura',
    })
    const [caminho] = chamada()
    expect(caminho.startsWith('/study/session-capacity?')).toBe(true)
    const qs = new URLSearchParams(caminho.split('?')[1])
    expect(Object.fromEntries(qs)).toEqual({
      school_id: 'Escola Sintética',
      discipline: 'Português',
      subarea: 'Leitura',
    })
  })

  it('403 continua sendo ApiError com status (a aba decide o que mostrar)', async () => {
    apiFetchFalso.mockResolvedValue(resposta({ detail: 'Acesso negado' }, 403))
    await expect(
      getSessionCapacity({ school_id: 'x', discipline: 'y', subarea: 'z' })
    ).rejects.toMatchObject({ status: 403 })
  })

  it('dominiosDaCapacidade tira os nomes, sem repetir e na ordem', () => {
    expect(
      dominiosDaCapacidade({
        fits: true,
        domains: [{ domain: 'leitura' }, { domain: 'numeracia' }, { domain: 'leitura' }],
      })
    ).toEqual(['leitura', 'numeracia'])
  })

  it('resposta sem domains, vazia ou com item sem nome dá lista limpa', () => {
    expect(dominiosDaCapacidade(null)).toEqual([])
    expect(dominiosDaCapacidade({})).toEqual([])
    expect(dominiosDaCapacidade({ domains: [{}, { domain: '' }, { domain: 'leitura' }] })).toEqual([
      'leitura',
    ])
  })
})

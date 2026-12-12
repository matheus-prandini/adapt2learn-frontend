import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ROTULO_PADRAO,
  andamentoDaGeracao,
  comoAplicar,
  gerarParaCelula,
  lerCota,
  normalizarGeracao,
  normalizarResposta,
  normalizarRoteiro,
  perguntarAoDocumento,
} from './iaDoProfessorApi'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

beforeEach(() => {
  apiJsonFalso.mockReset()
})

describe('normalização', () => {
  it('resposta: tira citação vazia, cai no rótulo padrão e lê o saldo', () => {
    const r = normalizarResposta({
      resposta: ' Frações equivalentes representam a mesma parte. ',
      trata_do_assunto: true,
      citacoes: [{ trecho: 'mesma parte do todo', inicio: 12 }, { trecho: '  ' }, null],
      rotulo: '',
      restantes_hoje: 29,
      cota_diaria: 30,
    })
    expect(r).toEqual({
      resposta: 'Frações equivalentes representam a mesma parte.',
      trataDoAssunto: true,
      citacoes: [{ trecho: 'mesma parte do todo', inicio: 12 }],
      rotulo: ROTULO_PADRAO,
      restantesHoje: 29,
      cotaDiaria: 30,
    })
  })

  it('resposta estranha não derruba: listas vazias e saldo nulo', () => {
    const r = normalizarResposta(null)
    expect(r.citacoes).toEqual([])
    expect(r.restantesHoje).toBeNull()
    expect(r.trataDoAssunto).toBe(true)
    expect(normalizarResposta({ trata_do_assunto: false }).trataDoAssunto).toBe(false)
  })

  it('geração: descartes com zero no que falta e ids só texto', () => {
    const g = normalizarGeracao({
      execucao_id: 'a'.repeat(32),
      status: 'concluida',
      pedidas: 3,
      criadas: 2,
      question_ids: ['q1', 7, 'q2'],
      descartes: { outra_dificuldade: 1 },
    })
    expect(g.questionIds).toEqual(['q1', 'q2'])
    expect(g.descartes).toEqual({
      outra_dificuldade: 1,
      outra_habilidade: 0,
      alternativa_fora_do_tipo: 0,
    })
    expect(normalizarGeracao({}).status).toBe('pendente')
  })

  it('roteiro: bloco sem título sai e minutos inválidos viram nulo', () => {
    const r = normalizarRoteiro({
      habilidade: 'EF06MA07',
      blocos: [
        { titulo: 'Retomada', minutos: 10, passos: ['Mostre', ' '] },
        { titulo: '', minutos: 5 },
        { titulo: 'Prática', minutos: -1 },
      ],
      outras_ideias_restantes: 2,
      do_cache: true,
    })
    expect(r.blocos).toEqual([
      { titulo: 'Retomada', minutos: 10, passos: ['Mostre'] },
      { titulo: 'Prática', minutos: null, passos: [] },
    ])
    expect(r.doCache).toBe(true)
    expect(r.rotulo).toBe(ROTULO_PADRAO)
  })
})

describe('chamadas', () => {
  it('perguntar manda só a pergunta, no caminho do documento', async () => {
    apiJsonFalso.mockResolvedValue({ resposta: 'ok', citacoes: [] })
    await perguntarAoDocumento('doc/1', 'O que é fração?')
    const [caminho, opcoes] = apiJsonFalso.mock.calls[0]
    expect(caminho).toBe('/documents/doc%2F1/perguntar')
    expect(opcoes.method).toBe('POST')
    expect(JSON.parse(opcoes.body)).toEqual({ pergunta: 'O que é fração?' })
  })

  it('gerar manda habilidade, dificuldade e quantidade; andamento usa o id', async () => {
    apiJsonFalso.mockResolvedValue({ execucao_id: 'x', status: 'pendente' })
    await gerarParaCelula('d1', { habilidade: 'EF06MA07', dificuldade: 'hard', quantidade: 2 })
    expect(JSON.parse(apiJsonFalso.mock.calls[0][1].body)).toEqual({
      habilidade: 'EF06MA07',
      dificuldade: 'hard',
      quantidade: 2,
    })
    await andamentoDaGeracao('d1', 'abc')
    expect(apiJsonFalso.mock.calls[1][0]).toBe('/documents/d1/gerar/abc')
  })

  it('como aplicar manda doc_id nulo e outras_ideias', async () => {
    apiJsonFalso.mockResolvedValue({ habilidade: 'adicao', blocos: [] })
    await comoAplicar('t1', 'adicao', { outrasIdeias: true })
    const [caminho, opcoes] = apiJsonFalso.mock.calls[0]
    expect(caminho).toBe('/classes/t1/como-aplicar')
    expect(JSON.parse(opcoes.body)).toEqual({
      habilidade: 'adicao',
      doc_id: null,
      outras_ideias: true,
    })
  })

  it('cota lê o saldo e cai em zero com resposta estranha', async () => {
    apiJsonFalso.mockResolvedValue({ restantes_hoje: 12, cota_diaria: 30 })
    expect(await lerCota()).toEqual({ restantesHoje: 12, cotaDiaria: 30 })
    apiJsonFalso.mockResolvedValue({})
    expect(await lerCota()).toEqual({ restantesHoje: 0, cotaDiaria: 0 })
  })
})

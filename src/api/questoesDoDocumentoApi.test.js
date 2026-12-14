import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ajustarClassificacao,
  corrigirQuestao,
  explorarDocumento,
  normalizarExploracao,
  listarExemplos,
  mapaDoDocumento,
  normalizarClassificacao,
  normalizarExemplo,
  normalizarMapa,
  rotuloDaDificuldade,
  rotuloDoBloom,
} from './questoesDoDocumentoApi'
import { ApiError } from './httpClient'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

beforeEach(() => apiJsonFalso.mockReset())

// Questões e documentos sintéticos.
const CLASSIFICACAO = {
  habilidade: { codigo: 'EF06MA07', descricao: 'Frações equivalentes' },
  conceito: 'fração',
  dificuldade: 'medium',
  bloom: 'apply',
  ajustada_pelo_professor: true,
  ajustada_em: '2026-12-11T20:00:00+00:00',
  original: { habilidade: null, conceito: 'razão', dificuldade: 'hard', bloom: 'velho' },
}

describe('normalizarClassificacao (adapt2learn#539)', () => {
  it('normaliza e guarda o que a IA disse', () => {
    expect(normalizarClassificacao(CLASSIFICACAO)).toEqual({
      habilidade: { codigo: 'EF06MA07', descricao: 'Frações equivalentes' },
      conceito: 'fração',
      dificuldade: 'medium',
      bloom: 'apply',
      ajustadaPeloProfessor: true,
      ajustadaEm: '2026-12-11T20:00:00+00:00',
      original: { habilidade: null, conceito: 'razão', dificuldade: 'hard', bloom: null },
    })
  })
  it('null sem classificação; valor fora do enum vira null', () => {
    expect(normalizarClassificacao(null)).toBeNull()
    expect(normalizarClassificacao({ dificuldade: 'facil' }).dificuldade).toBeNull()
  })
  it('rótulos em português', () => {
    expect(rotuloDaDificuldade('easy')).toBe('Fácil')
    expect(rotuloDoBloom('analyze')).toBe('Analisar')
    expect(rotuloDaDificuldade('x')).toBeNull()
  })
})

describe('normalizarExemplo', () => {
  it('mantém o formato da lista e acrescenta editado e classificação', () => {
    const e = normalizarExemplo({
      id: 'q1',
      question: 'Quanto é 3 x 4?',
      math_solution: 12,
      alternatives: [10, '12', null],
      editado: true,
      editado_em: '2026-12-11T20:00:00Z',
    })
    expect(e).toMatchObject({
      id: 'q1',
      math_solution: '12',
      alternatives: ['10', '12', ''],
      editado: true,
      editadoEm: '2026-12-11T20:00:00Z',
      classificacao: undefined,
      marca: null,
    })
    expect(normalizarExemplo({ id: 'q2' }).editado).toBe(false)
    expect(normalizarExemplo({ id: 'q3', classificacao: null }).classificacao).toBeNull()
  })

  test('marca da contagem de sílabas (#250): texto vira marca; ausente ou estranha, null', () => {
    expect(normalizarExemplo({ id: 'q4', marca: 'contagem_metalinguistica' }).marca).toBe(
      'contagem_metalinguistica'
    )
    expect(normalizarExemplo({ id: 'q5' }).marca).toBeNull()
    expect(normalizarExemplo({ id: 'q6', marca: 7 }).marca).toBeNull()
  })
})

describe('chamadas', () => {
  it('listarExemplos pede a fase de sessão e descarta item sem id', async () => {
    apiJsonFalso.mockResolvedValue([{ id: 'q1', question: 'a' }, { question: 'sem id' }])
    const r = await listarExemplos('doc 1')
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/documents/doc%201/examples?phase=session')
    expect(r.map(e => e.id)).toEqual(['q1'])
  })
  it('corrigirQuestao manda PATCH com o corpo do contrato', async () => {
    apiJsonFalso.mockResolvedValue({ id: 'q1', alternatives: ['1', '2'], editado: true })
    const corpo = { question: 'Q', alternatives: ['1', '2'], correta: 1, math_reasoning: '' }
    const r = await corrigirQuestao('d/1', 'q1', corpo)
    const [caminho, opcoes] = apiJsonFalso.mock.calls[0]
    expect(caminho).toBe('/documents/d%2F1/examples/q1?phase=session')
    expect(opcoes.method).toBe('PATCH')
    expect(JSON.parse(opcoes.body)).toEqual(corpo)
    expect(r.editado).toBe(true)
  })
  it('o 422 sobe com o detail para o editor mostrar', async () => {
    const erro = new ApiError('x', { status: 422, detail: 'A alternativa 2 não é um número.' })
    apiJsonFalso.mockImplementationOnce(async () => {
      throw erro
    })
    let pego = null
    try {
      await corrigirQuestao('d', 'q', { question: 'Q', alternatives: ['1', '2'], correta: 0 })
    } catch (e) {
      pego = e
    }
    expect(pego).toBe(erro)
    expect(pego.detail).toBe('A alternativa 2 não é um número.')
  })
  it('ajustarClassificacao limpa os valores e manda PUT', async () => {
    apiJsonFalso.mockResolvedValue(CLASSIFICACAO)
    await ajustarClassificacao('d', 'q', {
      habilidade: ' ef06ma07 ',
      conceito: '  ',
      dificuldade: 'medium',
      bloom: 'inventado',
    })
    const [caminho, opcoes] = apiJsonFalso.mock.calls[0]
    expect(caminho).toBe('/documents/d/examples/q/classificacao')
    expect(opcoes.method).toBe('PUT')
    expect(JSON.parse(opcoes.body)).toEqual({
      habilidade: 'EF06MA07',
      conceito: null,
      dificuldade: 'medium',
      bloom: null,
    })
  })
})

describe('mapa de conceitos (adapt2learn#540)', () => {
  const MAPA = {
    conceitos: [
      { id: 'c1', nome: 'Número', camada: 0, trechos: ['Um número...'], habilidades: ['EF06MA01'] },
      { id: 'c2', nome: 'Fração', camada: 1, trechos: [], habilidades: ['EF06MA07', 'EF99XX99'] },
      { id: 'c3', nome: 'Razão', camada: 1, trechos: [], habilidades: [] },
      { nome: 'sem id' },
    ],
    prerequisitos: [
      { de: 'c1', para: 'c2' },
      { de: 'c1', para: 'c3' },
      { de: 'c2', para: 'fantasma' },
    ],
    habilidades: [
      { codigo: 'EF06MA01', descricao: 'Números naturais' },
      { codigo: 'EF06MA07', descricao: null },
    ],
  }
  it('agrupa por camada e resolve quem vem antes (de é o pré-requisito de para)', () => {
    const m = normalizarMapa(MAPA)
    expect(m.totalDeConceitos).toBe(3)
    expect(m.totalDePrerequisitos).toBe(2)
    expect(m.camadas.map(c => c.map(x => x.nome))).toEqual([['Número'], ['Fração', 'Razão']])
    expect(m.camadas[0][0].requer).toEqual([])
    expect(m.camadas[1][0].requer).toEqual(['Número'])
    expect(m.camadas[0][0].habilidades).toEqual([
      { codigo: 'EF06MA01', descricao: 'Números naturais' },
    ])
    // Habilidade fora do catálogo aparece só com o código.
    expect(m.camadas[1][0].habilidades[1]).toEqual({ codigo: 'EF99XX99', descricao: null })
  })
  it('documento sem mapa (404 sem_mapa) dá null; outro 404 sobe', async () => {
    apiJsonFalso.mockRejectedValueOnce(new ApiError('x', { status: 404, detail: 'sem_mapa' }))
    expect(await mapaDoDocumento('d')).toBeNull()
    apiJsonFalso.mockRejectedValueOnce(
      new ApiError('x', { status: 404, detail: 'Document not found' })
    )
    await expect(mapaDoDocumento('d')).rejects.toHaveProperty('status', 404)
  })
  it('resposta vazia não derruba', () => {
    expect(normalizarMapa(null)).toEqual({
      camadas: [],
      totalDeConceitos: 0,
      totalDePrerequisitos: 0,
    })
  })
})

describe('explorar o documento (adapt2learn#546)', () => {
  const BRUTA = {
    document_id: 'doc1',
    dificuldades: ['easy', 'medium', 'hard'],
    total_de_questoes: 3,
    total_de_buracos: 4,
    tem_mapa: true,
    sem_classificacao: ['q9'],
    sem_habilidade: [],
    explicacao: null,
    habilidades: [
      {
        codigo: 'EF06MA07',
        descricao: 'Frações',
        anos: [6],
        componente: 'MA',
        etapa: 'EF',
        no_catalogo_bncc: true,
        conceitos: ['fração'],
        celulas: { easy: ['q1', 'q2'], medium: ['q3'], hard: [] },
        buracos: ['hard'],
        sem_dificuldade: [],
        total: 3,
        ajustadas_pelo_professor: 1,
        turma: { acertos: 7, tentativas: 10, via: ['EF06MA07'] },
      },
      {
        codigo: 'EF99XX99',
        no_catalogo_bncc: false,
        celulas: {},
        buracos: ['easy', 'medium', 'hard'],
        total: 0,
        turma: null,
      },
      { descricao: 'sem código' },
    ],
    turma: {
      class_id: 't1',
      nome: '6º A',
      janela_em_dias: 7,
      leitura_cortada: false,
      fora_do_documento: [{ codigo: 'EF06MA03', acertos: 2, tentativas: 6, via: ['contagem'] }],
      braco: 'nao-passa',
    },
  }
  it('normaliza a grade, descarta linha sem código e campo desconhecido', () => {
    const e = normalizarExploracao(BRUTA)
    expect(e.habilidades).toHaveLength(2)
    expect(e.habilidades[0]).toMatchObject({
      codigo: 'EF06MA07',
      celulas: { easy: ['q1', 'q2'], medium: ['q3'], hard: [] },
      buracos: ['hard'],
      turma: { acertos: 7, tentativas: 10 },
    })
    expect(e.habilidades[1]).toMatchObject({
      noCatalogo: false,
      descricao: null,
      celulas: { easy: [], medium: [], hard: [] },
      turma: null,
    })
    expect(e.turma).toEqual({
      classId: 't1',
      nome: '6º A',
      janelaEmDias: 7,
      leituraCortada: false,
      foraDoDocumento: [{ codigo: 'EF06MA03', descricao: null, acertos: 2, tentativas: 6 }],
    })
    expect(e.semClassificacao).toEqual(['q9'])
  })
  it('resposta vazia não derruba', () => {
    const e = normalizarExploracao(null)
    expect(e.habilidades).toEqual([])
    expect(e.dificuldades).toEqual(['easy', 'medium', 'hard'])
    expect(e.turma).toBeNull()
  })
  it('pede a turma pela query, escapada', async () => {
    apiJsonFalso.mockResolvedValue(BRUTA)
    await explorarDocumento('d 1', { classId: 't/1' })
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/documents/d%201/explorar?class_id=t%2F1')
    await explorarDocumento('d1')
    expect(apiJsonFalso.mock.calls[1][0]).toBe('/documents/d1/explorar')
  })
})

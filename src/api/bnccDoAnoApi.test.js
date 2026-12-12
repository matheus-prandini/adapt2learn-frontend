import { beforeEach, describe, expect, it, vi } from 'vitest'
import { lerBnccDoAno, normalizarBnccDoAno } from './bnccDoAnoApi'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

beforeEach(() => {
  apiJsonFalso.mockReset()
})

const HABILIDADE = {
  codigo: 'EF06MA07',
  anos: [6],
  texto: 'Compreender, comparar e ordenar frações.',
  unidade_tematica: 'Números',
  campo_de_atuacao: null,
  pratica_de_linguagem: null,
  competencia_especifica: null,
  objetos_de_conhecimento: ['Frações'],
  pagina_pdf: 301,
  questoes: null,
  documentos: null,
  acerto_turma: null,
}

describe('BNCC do ano (#219, adapt2learn#559)', () => {
  it('pede ano e disciplina na query, sem turma', async () => {
    apiJsonFalso.mockResolvedValue({ ano: 'EF06', grupos: [] })
    await lerBnccDoAno({ ano: 'EF06', disciplina: 'matematica' })
    const [caminho] = apiJsonFalso.mock.calls[0]
    const [rota, query] = caminho.split('?')
    expect(rota).toBe('/bncc')
    expect(Object.fromEntries(new URLSearchParams(query))).toEqual({
      ano: 'EF06',
      disciplina: 'matematica',
    })
  })

  it('com turma, manda class_id codificado', async () => {
    apiJsonFalso.mockResolvedValue({})
    await lerBnccDoAno({ ano: 'EM', disciplina: 'lingua_portuguesa', classId: 't 1&x' })
    const [caminho] = apiJsonFalso.mock.calls[0]
    expect(Object.fromEntries(new URLSearchParams(caminho.split('?')[1]))).toEqual({
      ano: 'EM',
      disciplina: 'lingua_portuguesa',
      class_id: 't 1&x',
    })
  })

  it('sem turma, números ficam null (não zero)', () => {
    const b = normalizarBnccDoAno({
      ano: 'EF06',
      disciplina: 'matematica',
      componente: 'MA',
      total_de_habilidades: 1,
      grupos: [{ nome: 'Números', habilidades: [HABILIDADE] }],
      turma: null,
      fonte: 'bncc.dev, CC BY 4.0',
    })
    const h = b.grupos[0].habilidades[0]
    expect(h).toMatchObject({
      codigo: 'EF06MA07',
      unidadeTematica: 'Números',
      objetosDeConhecimento: ['Frações'],
      paginaPdf: 301,
      questoes: null,
      documentos: null,
      acertoTurma: null,
    })
    expect(b.turma).toBeNull()
    expect(b.fonte).toBe('bncc.dev, CC BY 4.0')
  })

  it('com turma, normaliza documentos e acerto e descarta lixo', () => {
    const b = normalizarBnccDoAno({
      grupos: [
        {
          nome: 'Números',
          habilidades: [
            {
              ...HABILIDADE,
              questoes: 3,
              documentos: [{ document_id: 'd1', nome: 'fracoes.pdf', questoes: 3 }, { nome: 'x' }],
              acerto_turma: { acertos: 4, tentativas: 5, via: ['EF06MA07'] },
            },
            { codigo: '' },
            null,
          ],
        },
        { nome: 'Vazio', habilidades: [] },
      ],
      turma: { class_id: 't1', nome: '6A', janela_em_dias: 7, leitura_cortada: true },
    })
    expect(b.grupos).toHaveLength(1)
    const h = b.grupos[0].habilidades[0]
    expect(b.grupos[0].habilidades).toHaveLength(1)
    expect(h.documentos).toEqual([{ documentId: 'd1', nome: 'fracoes.pdf', questoes: 3 }])
    expect(h.acertoTurma).toEqual({ acertos: 4, tentativas: 5 })
    expect(h.questoes).toBe(3)
    expect(b.turma).toEqual({ classId: 't1', nome: '6A', janelaEmDias: 7, leituraCortada: true })
  })

  it('resposta vazia ou estranha não derruba', () => {
    expect(normalizarBnccDoAno(null)).toMatchObject({ grupos: [], turma: null, fonte: '' })
    expect(normalizarBnccDoAno({ grupos: 'x' }).grupos).toEqual([])
  })
})

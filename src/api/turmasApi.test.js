import { beforeEach, describe, expect, it, vi } from 'vitest'
import { listarTurmas, normalizarPainel, painelDaTurma } from './turmasApi'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

beforeEach(() => {
  apiJsonFalso.mockReset()
})

// Valores sintéticos.
const PAINEL = {
  class_id: 'turma-sintetica',
  nome: '7º A',
  janela_em_dias: 7,
  erros_seguidos_para_destaque: 3,
  jogaram: 1,
  nao_jogaram: 1,
  habilidades_da_turma: [{ skill: 'EF07MA01', acertos: 3, tentativas: 4 }],
  leitura_cortada: false,
  alunos: [
    {
      aluno_id: 'sintetico-1',
      nome: 'Aluno A',
      jogou_na_janela: true,
      tempo_respondendo_ms: 120000,
      tentativas: 4,
      habilidades: [{ skill: 'EF07MA01', acertos: 3, tentativas: 4 }],
      travado_em: [{ skill: 'EF07MA02', erros_seguidos: 3 }],
    },
  ],
}

describe('listarTurmas', () => {
  it('pede /classes e normaliza', async () => {
    apiJsonFalso.mockResolvedValue([
      { id: 't1', nome: '7º A', serie: '7º ano' },
      { nome: 'sem id' },
    ])
    expect(await listarTurmas()).toEqual([{ id: 't1', nome: '7º A', serie: '7º ano', ativa: true }])
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/classes')
  })
  it('resposta que não é lista vira lista vazia', async () => {
    apiJsonFalso.mockResolvedValue(null)
    expect(await listarTurmas()).toEqual([])
  })
})

describe('painelDaTurma', () => {
  it('pede /classes/{id}/painel com o id codificado', async () => {
    apiJsonFalso.mockResolvedValue(PAINEL)
    await painelDaTurma('a/b')
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/classes/a%2Fb/painel')
  })
  it('normaliza o painel inteiro', async () => {
    apiJsonFalso.mockResolvedValue(PAINEL)
    const p = await painelDaTurma('turma-sintetica')
    expect(p).toMatchObject({
      classId: 'turma-sintetica',
      janelaEmDias: 7,
      errosParaDestaque: 3,
      jogaram: 1,
      naoJogaram: 1,
      leituraCortada: false,
    })
    expect(p.alunos[0]).toEqual({
      alunoId: 'sintetico-1',
      nome: 'Aluno A',
      jogou: true,
      tempoRespondendoMs: 120000,
      tentativas: 4,
      habilidades: [{ skill: 'EF07MA01', acertos: 3, tentativas: 4 }],
      travadoEm: [{ skill: 'EF07MA02', errosSeguidos: 3 }],
      meta: null,
    })
    expect(p.metaSemanalMinutos).toBeNull()
  })
})

describe('normalizarPainel', () => {
  it('campo de braço ou estudo que viesse por engano não passa adiante', () => {
    const p = normalizarPainel({
      ...PAINEL,
      group: 'grupo2',
      arm: 'controle',
      alunos: [{ ...PAINEL.alunos[0], group: 'grupo2', arms: { x: 'adaptive' } }],
    })
    const json = JSON.stringify(p)
    expect(json).not.toMatch(/grupo2|controle|adaptive|"group"|"arm/)
  })
  it('resposta vazia vira painel vazio com os padrões', () => {
    expect(normalizarPainel(null)).toMatchObject({
      alunos: [],
      habilidadesDaTurma: [],
      janelaEmDias: 7,
      errosParaDestaque: 3,
      leituraCortada: false,
    })
  })
  it('números inválidos viram 0; aluno sem id sai', () => {
    const p = normalizarPainel({
      jogaram: -1,
      alunos: [{ nome: 'sem id' }, { aluno_id: 's', tentativas: 'x', tempo_respondendo_ms: NaN }],
    })
    expect(p.jogaram).toBe(0)
    expect(p.alunos).toHaveLength(1)
    expect(p.alunos[0]).toMatchObject({ tentativas: 0, tempoRespondendoMs: 0, jogou: false })
  })
})

describe('normalizarPainel: meta semanal (#53)', () => {
  it('meta ligada: minutos da escola e o progresso de cada aluno', () => {
    const p = normalizarPainel({
      ...PAINEL,
      meta_semanal_minutos: 60,
      alunos: [
        {
          ...PAINEL.alunos[0],
          meta_semanal: {
            meta_minutos: 60,
            minutos_praticados: 20,
            tentativas_sem_tempo: 1,
            atingiu: false,
          },
        },
      ],
    })
    expect(p.metaSemanalMinutos).toBe(60)
    expect(p.alunos[0].meta).toEqual({
      metaMinutos: 60,
      minutosPraticados: 20,
      atingiu: false,
      tentativasSemTempo: 1,
    })
  })
  it('meta desligada (null) ou valor torto: sem meta', () => {
    for (const v of [null, 0, -5, '60', 1.5]) {
      expect(normalizarPainel({ ...PAINEL, meta_semanal_minutos: v }).metaSemanalMinutos).toBeNull()
    }
  })
})

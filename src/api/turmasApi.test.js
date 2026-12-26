import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  criarTurma,
  fichaDoAluno,
  gerarCodigoNovo,
  normalizarFicha,
  listarTurmas,
  normalizarPainel,
  normalizarTurma,
  painelDaTurma,
} from './turmasApi'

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
      { id: 't1', nome: '7º A', serie: '7º ano', criada_em: '2026-12-01T10:00:00Z' },
      { nome: 'sem id' },
    ])
    expect(await listarTurmas()).toEqual([
      {
        id: 't1',
        nome: '7º A',
        serie: '7º ano',
        ativa: true,
        codigo: null,
        codigoExpiraEm: null,
        criadaEm: '2026-12-01T10:00:00Z',
      },
    ])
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
      habilidades: [{ skill: 'EF07MA01', descricao: null, acertos: 3, tentativas: 4 }],
      travadoEm: [{ skill: 'EF07MA02', descricao: null, errosSeguidos: 3 }],
      meta: null,
    })
    expect(p.metaSemanalMinutos).toBeNull()
  })
  it('traz a descrição da habilidade quando o backend a manda (#137, adapt2learn#355)', async () => {
    const aluno = PAINEL.alunos[0]
    apiJsonFalso.mockResolvedValue({
      ...PAINEL,
      habilidades_da_turma: [
        {
          skill: 'EF06MA07',
          descricao: ' Resolver problemas com frações ',
          acertos: 1,
          tentativas: 2,
        },
        { skill: 'soma', descricao: null, acertos: 1, tentativas: 1 },
      ],
      alunos: [
        {
          ...aluno,
          travado_em: [
            { skill: 'EF06MA07', descricao: 'Resolver problemas com frações', erros_seguidos: 4 },
          ],
        },
      ],
    })
    const p = await painelDaTurma('turma-sintetica')
    expect(p.habilidadesDaTurma.map(h => h.descricao)).toEqual([
      'Resolver problemas com frações',
      null,
    ])
    expect(p.alunos[0].travadoEm[0].descricao).toBe('Resolver problemas com frações')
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

describe('normalizarTurma', () => {
  it('traz o código de 6 dígitos e a validade', () => {
    expect(
      normalizarTurma({
        id: 't1',
        nome: '7º A',
        serie: '7º ano',
        ativa: true,
        codigo: '048213',
        codigo_expira_em: '2026-12-31T12:00:00Z',
        professor_uid: 'sintetico-prof',
        school_id: 'Escola Sintética',
      })
    ).toEqual({
      id: 't1',
      nome: '7º A',
      serie: '7º ano',
      ativa: true,
      codigo: '048213',
      codigoExpiraEm: '2026-12-31T12:00:00Z',
      criadaEm: null,
    })
  })

  it.each([['48213'], ['0482130'], ['04821a'], [48213], [null]])(
    'código fora do formato vira null: %j',
    codigo => {
      expect(normalizarTurma({ id: 't1', codigo }).codigo).toBeNull()
    }
  )

  it('validade que não é data vira null; ativa só cai com false explícito', () => {
    const t = normalizarTurma({ id: 't1', codigo_expira_em: 'amanhã', ativa: 0 })
    expect(t.codigoExpiraEm).toBeNull()
    expect(t.ativa).toBe(true)
    expect(normalizarTurma({ id: 't1', ativa: false }).ativa).toBe(false)
  })

  it.each([null, {}, { id: '' }, { id: 7 }])('sem id não é turma: %j', bruta => {
    expect(normalizarTurma(bruta)).toBeNull()
  })
})

describe('criarTurma', () => {
  it('POST /classes com nome e série aparados, sem escola no corpo', async () => {
    apiJsonFalso.mockResolvedValue({ id: 't9', nome: '7º B', codigo: '000123' })
    const turma = await criarTurma({ nome: '  7º B ', serie: ' 7º ano ' })
    const [caminho, opcoes] = apiJsonFalso.mock.calls[0]
    expect(caminho).toBe('/classes')
    expect(opcoes.method).toBe('POST')
    expect(JSON.parse(opcoes.body)).toEqual({ nome: '7º B', serie: '7º ano' })
    expect(turma.codigo).toBe('000123')
  })

  it('série vazia vai como null', async () => {
    apiJsonFalso.mockResolvedValue({ id: 't9', nome: 'A' })
    await criarTurma({ nome: 'A', serie: '  ' })
    expect(JSON.parse(apiJsonFalso.mock.calls[0][1].body)).toEqual({ nome: 'A', serie: null })
  })

  it('resposta sem id vira erro, não turma vazia', async () => {
    apiJsonFalso.mockResolvedValue({})
    await expect(criarTurma({ nome: 'A' })).rejects.toThrow('Não foi possível criar a turma.')
  })
})

describe('gerarCodigoNovo', () => {
  it('POST no código da turma, com o id codificado', async () => {
    apiJsonFalso.mockResolvedValue({ codigo: '999000', codigo_expira_em: '2027-01-07T00:00:00Z' })
    expect(await gerarCodigoNovo('turma/1')).toEqual({
      codigo: '999000',
      codigoExpiraEm: '2027-01-07T00:00:00Z',
    })
    const [caminho, opcoes] = apiJsonFalso.mock.calls[0]
    expect(caminho).toBe('/classes/turma%2F1/codigo')
    expect(opcoes.method).toBe('POST')
  })
})

describe('painelDaTurma com semanas (adapt2learn#536)', () => {
  it('pede ?semanas=2 e normaliza a evolução, a mais antiga primeiro', async () => {
    apiJsonFalso.mockResolvedValue({
      ...PAINEL,
      evolucao: [
        {
          desde: '2026-11-27T03:00:00Z',
          ate: '2026-12-04T03:00:00Z',
          tentativas: 10,
          acertos: 5,
          habilidades: [],
        },
        {
          desde: '2026-12-04T03:00:00Z',
          ate: '2026-12-11T03:00:00Z',
          tentativas: 4,
          acertos: 3,
          habilidades: [{ skill: 'EF07MA01', acertos: 3, tentativas: 4, braco: 'x' }],
          estudo: 'nao-passa',
        },
      ],
    })
    const p = await painelDaTurma('turma-sintetica', { semanas: 2 })
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/classes/turma-sintetica/painel?semanas=2')
    expect(p.evolucao).toHaveLength(2)
    expect(p.evolucao[1]).toEqual({
      desde: '2026-12-04T03:00:00Z',
      ate: '2026-12-11T03:00:00Z',
      tentativas: 4,
      acertos: 3,
      tempoRespondendoMs: 0,
      habilidades: [{ skill: 'EF07MA01', descricao: null, acertos: 3, tentativas: 4 }],
    })
  })
  it('sem semanas, o caminho é o de antes; backend antigo dá evolução vazia', async () => {
    apiJsonFalso.mockResolvedValue(PAINEL)
    const p = await painelDaTurma('turma-sintetica')
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/classes/turma-sintetica/painel')
    expect(p.evolucao).toEqual([])
  })
})

describe('fichaDoAluno (adapt2learn#536)', () => {
  const FICHA = {
    class_id: 'turma-sintetica',
    aluno_id: 'sintetico-1',
    nome: 'Aluno A',
    janela_em_semanas: 8,
    erros_seguidos_para_destaque: 3,
    semanas: [
      {
        desde: '2026-12-04T03:00:00Z',
        ate: '2026-12-11T03:00:00Z',
        tentativas: 4,
        acertos: 3,
        tempo_respondendo_ms: 90000,
        habilidades: [{ skill: 'EF07MA01', acertos: 3, tentativas: 4, descricao: 'Frações' }],
      },
    ],
    habilidades: [{ skill: 'EF07MA01', acertos: 3, tentativas: 4 }],
    travado_em: [{ skill: 'EF07MA02', erros_seguidos: 4, descricao: null }],
    recentes: [
      {
        at: '2026-12-10T15:00:00Z',
        game_id: 'jogo-sintetico',
        skill: 'EF07MA01',
        correct: true,
        time_ms: 4200,
      },
      {
        at: 'lixo',
        game_id: 'jogo-sintetico',
        jogo: 'Labirinto',
        skill: 'EF07MA02',
        correct: false,
      },
    ],
    leitura_cortada: true,
  }
  it('escapa os identificadores no caminho e normaliza a ficha', async () => {
    apiJsonFalso.mockResolvedValue(FICHA)
    const f = await fichaDoAluno('turma/1', 'a b')
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/classes/turma%2F1/alunos/a%20b')
    expect(f.semanas[0].tempoRespondendoMs).toBe(90000)
    expect(f.semanas[0].habilidades[0].descricao).toBe('Frações')
    expect(f.travadoEm).toEqual([{ skill: 'EF07MA02', descricao: null, errosSeguidos: 4 }])
    expect(f.recentes[0]).toEqual({
      quando: '2026-12-10T15:00:00Z',
      jogo: 'jogo-sintetico',
      skill: 'EF07MA01',
      descricao: null,
      acertou: true,
      tempoMs: 4200,
    })
    expect(f.recentes[1]).toMatchObject({
      quando: null,
      jogo: 'Labirinto',
      acertou: false,
      tempoMs: null,
    })
    expect(f.leituraCortada).toBe(true)
  })
  it('o mapa do backend passa como veio (adapt2learn#896)', () => {
    const subtracao = {
      skill: 'subtracao',
      descricao: 'Subtração',
      bncc: ['EF01MA08'],
      erros: 15,
      respostas: 20,
      situacao: 'erra_mais_da_metade',
    }
    const f = normalizarFicha({
      ...FICHA,
      minimo_de_respostas: 10,
      respostas_que_contam: 20,
      habilidades_recentes: [subtracao, { erros: 1 }],
      habilidades_com_mais_erro: [subtracao],
    })
    expect(f.mapa).toEqual({ minimoDeRespostas: 10, recentes: [subtracao], maiores: [subtracao] })
  })
  it('backend sem os campos do mapa: null, e a ficha fica como antes', () => {
    expect(normalizarFicha(FICHA).mapa).toBeNull()
    expect(normalizarFicha({ ...FICHA, habilidades_recentes: [] }).mapa).toBeNull()
  })
  it('resposta vazia não derruba a tela', () => {
    expect(normalizarFicha(null)).toEqual({
      classId: '',
      alunoId: '',
      nome: '',
      janelaEmSemanas: 8,
      errosParaDestaque: 3,
      semanas: [],
      habilidades: [],
      travadoEm: [],
      recentes: [],
      mapa: null,
      leituraCortada: false,
    })
  })
})

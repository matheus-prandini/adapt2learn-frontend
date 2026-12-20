import { describe, it, expect } from 'vitest'
import { normalizarRodada, normalizarResumo } from '../api/simulacaoApi'
import {
  contasDaRodada,
  contasDoPerfil,
  discordam,
  estadoDoMetodo,
  fracao,
  insightsDaHabilidade,
  insightsSemHabilidade,
  linhaDoHistorico,
  nomeDoMetodo,
  ondeDiscordam,
  percentual,
  placar,
  respostasDaHabilidade,
  resumoDoDiagnostico,
  statusDaHabilidade,
  temAtribuicao,
  tituloDaRodada,
  dolaresPorSessao,
  quandoCurto,
  lerEndereco,
  escreverEndereco,
  pesoDaCelula,
} from './simulacao'

// Rodada sintética no formato da API (adapt2learn#725): P1 controle, P2 com H2
// plantada; dois métodos. Nenhuma conta, nome ou uid.
const V3 = 'crewai.report_generator@evidencia3'

function diag(
  metodo,
  { achou = null, citadas = [], falso = [], sem = falso, com = [], insights } = {}
) {
  return {
    metodo,
    achou_todas: achou,
    citadas,
    falso_alarme: falso,
    falso_alarme_sem_evidencia: sem,
    sinal_com_evidencia: com,
    sinal_com_evidencia_cauteloso: null,
    padrao_nomeado: null,
    insights:
      insights ??
      citadas.map(h => ({
        area: `fala de ${h}`,
        error_pattern: 'x',
        recommendation: 'y',
        citadas: [h],
      })),
  }
}

function sessao(rep, acertos, diagnosticos, respostas = null) {
  return { repeticao: rep, acertos_por_habilidade: acertos, respostas, diagnosticos }
}

const BRUTA = {
  run_id: '50544466578',
  rotulo: 'sint',
  quando: '2026-12-19T22:00:00+00:00',
  tag: 'homolog-2026-12-19.1',
  semente: 474,
  repeticoes: 2,
  aviso: 'Teste de fumaça.',
  habilidades: [
    { id: 'H1', nome: 'adição' },
    { id: 'H2', nome: 'subtração' },
  ],
  metodos: [
    { metodo: 'padrao', custo_usd: 0.4 },
    { metodo: V3, custo_usd: 0.8 },
  ],
  estatistica: {
    primeiro: 'padrao',
    leitura: 'x',
    metodos: [
      { metodo: 'padrao', falso_alarme: { k: 3, n: 4, ic95: [0, 1] } },
      {
        metodo: V3,
        contra_o_primeiro: {
          falso_alarme: { pares: 4, b: 3, c: 0, p: 0.25, dentro_do_acaso: true },
          achou: { pares: 2, b: 0, c: 0, p: 1, dentro_do_acaso: true },
          falso_alarme_sem_evidencia: { pares: 4, b: 2, c: 0, p: 0.01, dentro_do_acaso: false },
        },
      },
    ],
  },
  perfis: [
    {
      perfil: 'P1',
      nome: 'domina tudo',
      plantadas: [],
      controle: true,
      padrao: null,
      sessoes: [
        // padrão aponta H2 com o aluno 2/4 (com evidência); v3 nada
        sessao(1, { H1: '4/4', H2: '2/4' }, [
          diag('padrao', { citadas: ['H2'], falso: ['H2'], sem: [], com: ['H2'] }),
          diag(V3),
        ]),
        // padrão inventa H1 (4/4: sem evidência); v3 também
        sessao(2, { H1: '4/4', H2: '4/4' }, [
          diag('padrao', { citadas: ['H1'], falso: ['H1'] }),
          diag(V3, { citadas: ['H1'], falso: ['H1'] }),
        ]),
      ],
    },
    {
      perfil: 'P2',
      nome: 'fraco em subtração',
      plantadas: ['H2'],
      controle: false,
      padrao: null,
      sessoes: [
        sessao(
          1,
          { H1: '4/4', H2: '1/4' },
          [
            diag('padrao', { achou: true, citadas: ['H1', 'H2'], falso: ['H1'] }),
            diag(V3, {
              achou: true,
              citadas: ['H2'],
              insights: [
                { area: 'subtração', error_pattern: 'troca', recommendation: 'r', citadas: ['H2'] },
                { area: 'engajamento', error_pattern: 'rápido', recommendation: '', citadas: [] },
              ],
            }),
          ],
          [
            {
              item: 'h2-1',
              habilidade: 'H2',
              enunciado: '52 - 27',
              alternativas: ['25', '35'],
              escolhida: '35',
              acertou: false,
              tempo_s: 3.2,
              motivo: 'regra',
            },
            {
              item: 'h1-1',
              habilidade: 'H1',
              enunciado: '38 + 47',
              alternativas: ['85', '75'],
              escolhida: '85',
              acertou: true,
              tempo_s: 9,
              motivo: 'sabe',
            },
          ]
        ),
        sessao(2, { H1: '4/4', H2: '1/4' }, [
          diag('padrao', { achou: false, citadas: [] }),
          diag(V3, { achou: true, citadas: ['H2'] }),
        ]),
      ],
    },
  ],
}

const R = /** @type {NonNullable<ReturnType<typeof normalizarRodada>>} */ (normalizarRodada(BRUTA))

describe('normalizarRodada', () => {
  it('troca o formato sem recalcular', () => {
    expect(R.metodos.map(m => m.id)).toEqual(['padrao', V3])
    expect(R.habilidades).toEqual({ H1: 'adição', H2: 'subtração' })
    const s = R.perfis[1].sessoes[0]
    expect(s.respostas?.[0]).toMatchObject({
      escolhida: '35',
      acertou: false,
      tempoS: 3.2,
      motivo: 'regra',
    })
    expect(s.diags[0]).toMatchObject({ achou: true, falso: ['H1'], falsoSem: ['H1'], falsoCom: [] })
    expect(R.estatistica?.porMetodo[V3].contra?.falsoSem).toEqual({ p: 0.01, dentroDoAcaso: false })
  })
  it('sem a partição gravada, todo alarme falso conta como sem evidência', () => {
    const b = structuredClone(BRUTA)
    const d = b.perfis[0].sessoes[0].diagnosticos[0]
    d.falso_alarme_sem_evidencia = null
    d.sinal_com_evidencia = null
    const r = normalizarRodada(b)
    expect(r?.perfis[0].sessoes[0].diags[0]).toMatchObject({ falsoSem: ['H2'], falsoCom: [] })
  })
  it('recusa o que não é rodada e tolera campo faltando', () => {
    expect(normalizarRodada(null)).toBeNull()
    expect(normalizarRodada({ run_id: '' })).toBeNull()
    const r = normalizarRodada({
      run_id: '1',
      metodos: [{ metodo: 'padrao' }],
      perfis: [{ perfil: 'P1', sessoes: [{}] }],
    })
    expect(r?.perfis[0].sessoes[0]).toMatchObject({ respostas: null, acertos: {} })
    expect(r?.perfis[0].sessoes[0].diags).toHaveLength(1)
    expect(r?.estatistica).toBeNull()
  })
})

describe('normalizarResumo', () => {
  it('lê a linha da lista', () => {
    const r = normalizarResumo({
      run_id: '9',
      rotulo: 'x',
      quando: '2026-12-19T10:00:00Z',
      sessoes: 60,
      com_respostas: true,
      metodos: [
        {
          metodo: V3,
          falso_alarme: { k: 14, n: 60 },
          achou: { k: 23, n: 30 },
          falso_alarme_sem_evidencia: null,
          custo_usd: 0.5,
        },
      ],
    })
    expect(r).toMatchObject({ runId: '9', sessoes: 60, comRespostas: true })
    expect(r?.metodos[0]).toEqual({
      id: V3,
      achou: { k: 23, n: 30 },
      falso: { k: 14, n: 60 },
      falsoSem: null,
      custoUsd: 0.5,
    })
    expect(normalizarResumo({})).toBeNull()
  })
})

describe('nomes e números', () => {
  it('nomeDoMetodo', () => {
    expect(nomeDoMetodo('padrao')).toBe('Padrão')
    expect(nomeDoMetodo('gravado_na_escola')).toBe('Padrão')
    expect(nomeDoMetodo('crewai.report_generator@evidencia')).toBe('v1')
    expect(nomeDoMetodo(V3)).toBe('v3')
    expect(nomeDoMetodo('crewai.report_generator@outro')).toBe('outro')
    expect(nomeDoMetodo('solto')).toBe('solto')
  })
  it('percentual, fração, custo e data', () => {
    expect(percentual({ k: 24, n: 60 })).toBe(40)
    expect(percentual(null)).toBe(0)
    expect(fracao({ k: 1, n: 2 })).toBe('1/2')
    expect(fracao(null)).toBe('—')
    expect(dolaresPorSessao(0.0123456)).toBe('US$ 0.0123 por sessão')
    expect(dolaresPorSessao(null)).toBe('')
    expect(quandoCurto('não é data')).toBe('não é data')
    expect(quandoCurto('2026-12-19T22:00:00Z')).toMatch(/19\/12\/2026/)
  })
})

describe('estado de cada método na sessão', () => {
  it('gravidade: falso, perdeu, evidência, certo', () => {
    const [p1, p2] = R.perfis
    expect(estadoDoMetodo(p1.sessoes[1].diags[0])).toBe('falso')
    expect(estadoDoMetodo(p2.sessoes[1].diags[0])).toBe('perdeu')
    expect(estadoDoMetodo(p1.sessoes[0].diags[0])).toBe('evidencia')
    expect(estadoDoMetodo(p1.sessoes[0].diags[1])).toBe('certo')
  })
  it('discordam quando os estados diferem', () => {
    expect(discordam(R.perfis[0].sessoes[0])).toBe(true)
    expect(discordam(R.perfis[0].sessoes[1])).toBe(false)
  })
})

describe('contas e placar', () => {
  it('conta por perfil e na rodada', () => {
    expect(contasDoPerfil(R.perfis[0], 0)).toEqual({
      falso: 2,
      falsoSem: 1,
      falsoCom: 1,
      achou: 0,
      comPlantada: 0,
      n: 2,
    })
    expect(contasDaRodada(R, 0)).toEqual({
      falso: 3,
      falsoSem: 2,
      falsoCom: 1,
      achou: 1,
      comPlantada: 2,
      n: 4,
    })
    expect(contasDaRodada(R, 1)).toEqual({
      falso: 1,
      falsoSem: 1,
      falsoCom: 0,
      achou: 2,
      comPlantada: 2,
      n: 4,
    })
  })
  it('placar com deltas, selos do McNemar e custo por sessão', () => {
    const [b, v3] = placar(R)
    expect(b).toMatchObject({
      nome: 'Padrão',
      referencia: true,
      delta: null,
      selos: [],
      semTeste: false,
    })
    expect(b.custoPorSessao).toBeCloseTo(0.1)
    expect(v3.falsoSem).toEqual({ k: 1, n: 4 })
    expect(v3.falso).toEqual({ k: 1, n: 4 })
    expect(v3.achou).toEqual({ k: 2, n: 2 })
    expect(v3.delta).toEqual({ falsoSem: -25, falso: -50, achou: 50 })
    expect(v3.selos).toEqual([
      { metrica: 'alarme falso (régua oficial)', real: false },
      { metrica: 'alarme falso sem evidência', real: true },
      { metrica: 'achou', real: false },
    ])
  })
  it('sem estatística: selo de rodada sem teste', () => {
    const r = normalizarRodada({ ...BRUTA, estatistica: null })
    expect(r && placar(r)[1].semTeste).toBe(true)
  })
  it('título com a conclusão', () => {
    expect(tituloDaRodada(R)).toBe(
      'v3 corta o alarme falso de 3 para 1 em 4 sessões e acha as fraquezas mais que o Padrão'
    )
    const pior = normalizarRodada({
      ...BRUTA,
      metodos: [...BRUTA.metodos].reverse(),
      perfis: BRUTA.perfis.map(p => ({
        ...p,
        sessoes: p.sessoes.map(s => ({ ...s, diagnosticos: [...s.diagnosticos].reverse() })),
      })),
    })
    expect(pior && tituloDaRodada(pior)).toBe(
      'Padrão tem 3 alarmes falsos em 4 sessões, contra 1 do v3'
    )
  })
})

describe('onde discordam', () => {
  it('melhor e pior do último contra o primeiro', () => {
    const { melhor, pior } = ondeDiscordam(R)
    // P2 sessão 1: padrão inventa H1, v3 não. P2 sessão 2: padrão deixa passar.
    expect(melhor.map(x => [x.perfil.id, x.sessao.rep])).toEqual([
      ['P2', 1],
      ['P2', 2],
    ])
    expect(pior).toEqual([])
  })
  it('resumo de uma linha', () => {
    const nome = h => R.habilidades[h]
    expect(resumoDoDiagnostico(R.perfis[1].sessoes[0].diags[0], nome)).toBe(
      'alarme falso em adição'
    )
    expect(resumoDoDiagnostico(R.perfis[0].sessoes[0].diags[0], nome)).toBe(
      'sinal com evidência em subtração'
    )
    expect(resumoDoDiagnostico(R.perfis[1].sessoes[1].diags[0], nome)).toBe(
      'deixou passar a fraqueza'
    )
    expect(resumoDoDiagnostico(R.perfis[1].sessoes[1].diags[1], nome)).toBe('certo')
  })
})

describe('debug por habilidade (P2, sessão 1)', () => {
  const s = R.perfis[1].sessoes[0]
  it('status de cada método por habilidade', () => {
    expect(statusDaHabilidade(s.diags[0], 'H1', false)).toEqual({
      tom: 'falso',
      rotulo: 'alarme falso',
    })
    expect(statusDaHabilidade(s.diags[0], 'H2', true)).toEqual({
      tom: 'acertou',
      rotulo: 'acertou',
    })
    expect(statusDaHabilidade(s.diags[1], 'H1', false)).toEqual({
      tom: 'nao-citou',
      rotulo: 'não citou',
    })
    expect(statusDaHabilidade(R.perfis[1].sessoes[1].diags[0], 'H2', true)).toEqual({
      tom: 'perdeu',
      rotulo: 'deixou passar',
    })
    expect(statusDaHabilidade(R.perfis[0].sessoes[0].diags[0], 'H2', false)).toEqual({
      tom: 'evidencia',
      rotulo: 'sinal com evidência',
    })
    const neutra = { ...s.diags[0], citadas: ['H3'], falso: [], falsoSem: [], falsoCom: [] }
    expect(statusDaHabilidade(neutra, 'H3', false)).toEqual({ tom: 'citou', rotulo: 'citou' })
  })
  it('insights da habilidade e os que não citam nenhuma', () => {
    expect(insightsDaHabilidade(s.diags[1], 'H2')?.map(i => i.area)).toEqual(['subtração'])
    expect(insightsSemHabilidade(s.diags[1]).map(i => i.area)).toEqual(['engajamento'])
    expect(temAtribuicao(s.diags[1])).toBe(true)
  })
  it('rodada sem atribuição por insight: nulo, e nada some', () => {
    const d = { ...s.diags[1], insights: s.diags[1].insights.map(i => ({ ...i, citadas: null })) }
    expect(insightsDaHabilidade(d, 'H2')).toBeNull()
    expect(insightsSemHabilidade(d)).toEqual([])
    expect(temAtribuicao(d)).toBe(false)
  })
  it('respostas por habilidade; rodada sem respostas dá nulo', () => {
    expect(respostasDaHabilidade(s, 'H2')?.map(r => r.enunciado)).toEqual(['52 - 27'])
    expect(respostasDaHabilidade(R.perfis[1].sessoes[1], 'H2')).toBeNull()
  })
})

describe('histórico', () => {
  it('uma coluna por versão', () => {
    const r = normalizarResumo({
      run_id: '1',
      sessoes: 18,
      metodos: [
        { metodo: 'padrao', falso_alarme: { k: 9, n: 18 }, achou: { k: 8, n: 9 } },
        { metodo: 'crewai.report_generator@evidencia', falso_alarme: { k: 9, n: 18 } },
      ],
    })
    const l = r && linhaDoHistorico(r)
    expect(Object.keys(l?.porVersao ?? {})).toEqual(['Padrão', 'v1'])
    expect(l?.porVersao['Padrão'].achou).toEqual({ k: 8, n: 9 })
    expect(l?.sessoes).toBe(18)
  })
})

describe('endereço da aba', () => {
  it('lê o padrão quando não há nada', () => {
    expect(lerEndereco('?aba=simulacao')).toEqual({
      rodada: null,
      vista: 'geral',
      perfil: 0,
      sessao: 0,
      discordam: false,
    })
  })
  it('recusa valor estranho e volta ao padrão', () => {
    const e = lerEndereco('?vista=outra&perfil=-1&sessao=x&discordam=sim')
    expect(e).toMatchObject({ vista: 'geral', perfil: 0, sessao: 0, discordam: false })
  })
  it('escreve só o que difere, sempre na aba simulacao', () => {
    expect(escreverEndereco('?aba=metrics', { rodada: '639' })).toBe('?aba=simulacao&rodada=639')
    const s = escreverEndereco('?aba=simulacao&rodada=639', {
      vista: 'debug',
      perfil: 1,
      sessao: 3,
    })
    expect(s).toBe('?aba=simulacao&rodada=639&vista=debug&perfil=1&sessao=3')
    expect(lerEndereco(s)).toMatchObject({ rodada: '639', vista: 'debug', perfil: 1, sessao: 3 })
    expect(escreverEndereco(s, { vista: 'geral' })).toBe('?aba=simulacao&rodada=639')
  })
  it('peso da célula é a fração sem evidência, no máximo 1', () => {
    expect(pesoDaCelula({ falsoSem: 5, n: 10 })).toBe(0.5)
    expect(pesoDaCelula({ falsoSem: 0, n: 0 })).toBe(0)
  })
})

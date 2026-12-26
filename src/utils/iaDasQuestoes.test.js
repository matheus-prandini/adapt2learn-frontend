import { describe, expect, it } from 'vitest'
import {
  aprovadasNaEtapa,
  avisoDaEtapa,
  configDe,
  corpoDaEscola,
  custoDoMes,
  custoEmPalavras,
  diaEMes,
  dolares,
  escolhasDe,
  etapasComEscolha,
  formularioDe,
  iaNova,
  lerNumero,
  linhaDaTroca,
  mensagemDaRecusa,
  opcoesDoEnvio,
  problemasDaRecusa,
  rotuloDoAutoNoEnvio,
  semOrfas,
  textoDoAuto,
} from './iaDasQuestoes'

const opcao = (modelo, mes = null) => ({
  modelo,
  rotulo: `IA ${modelo}`,
  texto: '',
  nota: 80,
  custo: null,
  estimativa_usd_mes: mes,
})
const etapa = (id, extra = {}) => ({
  etapa: id,
  em_uso: id !== 'conferencia',
  escolha: null,
  origem: 'auto',
  vale: 'IA a',
  aviso: null,
  auto: 'IA a',
  auto_desde: '2026-12-26T15:00:00Z',
  auto_estimativa_usd_mes: 2,
  opcoes: [opcao('a', 2), opcao('b', 5)],
  ...extra,
})
const escola = (extra = {}) => ({
  disponivel: true,
  motivo: null,
  quem_escolhe: 'escola',
  pode_escolher: true,
  pode_escolher_no_envio: false,
  orcamento_usd_mes: 8,
  outros_gastos_usd_mes: 1,
  etapas: [etapa('pool_inicial'), etapa('treino'), etapa('conferencia', { opcoes: [] })],
  ...extra,
})

describe('a escola', () => {
  it('com estudo, desligada ou sem lista não há o que escolher', () => {
    expect(etapasComEscolha({ disponivel: false, etapas: [] })).toEqual([])
    expect(etapasComEscolha(null)).toEqual([])
    expect(etapasComEscolha(escola()).map(e => e.etapa)).toEqual(['pool_inicial', 'treino'])
  })

  it('lista que esvaziou ainda mostra o aviso da escolha que caiu', () => {
    const caiu = etapa('treino', { opcoes: [], escolha: 'x', aviso: 'escolha_fora_da_lista' })
    expect(etapasComEscolha(escola({ etapas: [caiu] }))).toEqual([caiu])
  })

  it('a escolha que caiu da lista não volta marcada, e avisa', () => {
    const r = escola({
      etapas: [
        etapa('pool_inicial', { escolha: 'saiu', aviso: 'escolha_fora_da_lista' }),
        etapa('treino', { escolha: 'b' }),
      ],
    })
    expect(escolhasDe(r)).toEqual({ treino: 'b' })
    expect(avisoDaEtapa(r.etapas[0])).toContain('voltou para o automático')
    expect(avisoDaEtapa({ aviso: 'codigo_novo' })).toBeNull()
    expect(avisoDaEtapa(r.etapas[1])).toBeNull()
  })

  it('automático sai do corpo do PUT', () => {
    expect(corpoDaEscola({ pool_inicial: '', treino: 'b' })).toEqual({ escolhas: { treino: 'b' } })
  })

  it('o custo soma as etapas em uso e o resto, e acusa o orçamento', () => {
    expect(custoDoMes(escola(), {})).toEqual({ total: 5, orcamento: 8, acima: false })
    expect(custoDoMes(escola(), { treino: 'b' })).toEqual({ total: 8, orcamento: 8, acima: false })
    expect(custoDoMes(escola(), { treino: 'b', pool_inicial: 'b' }).acima).toBe(true)
    expect(custoDoMes(escola({ orcamento_usd_mes: null }), { treino: 'b' }).acima).toBe(false)
    const semUso = escola({ etapas: [etapa('treino', { auto_estimativa_usd_mes: null })] })
    expect(custoDoMes(semUso, {})).toBeNull()
  })

  it('textos sem código cru', () => {
    expect(textoDoAuto(etapa('treino'))).toBe('Hoje usa IA a, desde 26/12.')
    expect(textoDoAuto(etapa('treino', { auto: null }))).toBe('Hoje usa a IA padrão da plataforma.')
    expect(textoDoAuto(etapa('conferencia', { auto: null }))).toBe('Ainda sem IA definida.')
    expect(custoEmPalavras('$')).toContain('mais barata')
    expect(custoEmPalavras(null)).toBeNull()
    expect(dolares(1.5)).toBe('US$ 1,50')
    expect(dolares(0.001)).toBe('menos de US$ 0,01')
    expect(dolares(0)).toBe('US$ 0,00')
    expect(dolares(null)).toBeNull()
    expect(diaEMes('x')).toBeNull()
  })

  it('o professor só escolhe no envio quando a plataforma deixou', () => {
    expect(opcoesDoEnvio(escola())).toEqual([])
    expect(opcoesDoEnvio(null)).toEqual([])
    const livre = escola({ pode_escolher_no_envio: true })
    expect(opcoesDoEnvio(livre).map(o => o.modelo)).toEqual(['a', 'b'])
    expect(rotuloDoAutoNoEnvio(livre)).toBe('A da escola (IA a)')
  })
})

const config = {
  aprovadas: [
    {
      modelo: 'a',
      rotulo: 'IA a',
      texto: 'Boa.',
      etapas: {
        treino: { nota: 87.5, evidencia: 'rodada', tokens_medios: { entrada: 900, saida: 300 } },
        pool_inicial: { nota: 80, evidencia: 'rodada' },
      },
    },
  ],
  minimo_de_qualidade: { treino: 60, pool_inicial: 60 },
  auto: { treino: 'a' },
  reserva: {},
  quem_escolhe: 'escola_e_professor',
}

describe('a plataforma', () => {
  it('ler e gravar sem mexer devolve a mesma config', () => {
    expect(configDe(formularioDe(config))).toEqual({ ok: true, config })
    const vazia = configDe(formularioDe(undefined))
    expect(vazia).toMatchObject({ ok: true, config: { aprovadas: [], auto: {} } })
  })

  it('aponta cada campo que falta', () => {
    const f = formularioDe(config)
    f.aprovadas.push(iaNova('b'))
    f.aprovadas[0].etapas.treino = {
      ligada: true,
      nota: '101',
      evidencia: ' ',
      entrada: '9',
      saida: '',
    }
    f.minimo.treino = 'abc'
    const r = configDe(f)
    expect(r.ok).toBe(false)
    expect(Object.keys(/** @type {any} */ (r).problemas).sort()).toEqual([
      'aprovadas.0.etapas.treino.evidencia',
      'aprovadas.0.etapas.treino.nota',
      'aprovadas.0.etapas.treino.tokens',
      'aprovadas.1.etapas',
      'aprovadas.1.rotulo',
      'minimo_de_qualidade.treino',
    ])
  })

  it('tirar a IA da etapa limpa o automático e a reserva', () => {
    const f = formularioDe({ ...config, reserva: { pool_inicial: 'a' } })
    f.aprovadas[0].etapas.treino.ligada = false
    const limpo = semOrfas(f)
    expect(aprovadasNaEtapa(limpo, 'treino')).toEqual([])
    expect(limpo.auto.treino).toBe('')
    expect(limpo.reserva.pool_inicial).toBe('a')
  })

  it('lê número com vírgula e recusa o resto', () => {
    expect(lerNumero('87,5', 100)).toBe(87.5)
    expect(lerNumero('', 100)).toBeNull()
    for (const ruim of ['-1', '101', 'x', '1,5,2']) expect(lerNumero(ruim, 100)).toBeNaN()
    expect(lerNumero('1,5', 100, { inteiro: true })).toBeNaN()
  })

  it('traduz a recusa e a troca', () => {
    const erro = {
      detail: { mensagem: 'Não pode', problemas: [{ campo: 'auto.treino', mensagem: 'Fora' }, {}] },
    }
    expect(problemasDaRecusa(erro)).toEqual({ 'auto.treino': 'Fora' })
    expect(problemasDaRecusa({ detail: 'texto' })).toEqual({})
    expect(mensagemDaRecusa(erro, 'padrão')).toBe('Não pode.')
    expect(mensagemDaRecusa({ detail: 'Mudou' }, 'padrão')).toBe('Mudou.')
    expect(mensagemDaRecusa({}, 'padrão')).toBe('padrão')
    expect(linhaDaTroca({ etapa: 'treino', de: null, para: 'a' })).toBe(
      'Treino do aluno: de IA padrão para a'
    )
  })
})

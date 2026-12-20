import { apiJson } from './httpClient'

/**
 * As rodadas de comparação dos diagnósticos com alunos simulados (fe#266,
 * adapt2learn#725). Só `platform_admin` e só na homologação: fora dela a rota
 * responde 404 (`SIMULACAO_NA_API`). Só dado sintético: perfis por regra, sem
 * relação com aluno real. Lazy: só a aba Simulação do /admin importa isto.
 *
 * A API serve o que a rodada gravou (a régua roda uma vez, no executor); aqui
 * só se troca o formato para o da tela. A régua não é recalculada no cliente.
 */

/** @typedef {{ k: number, n: number }} Contagem */

/**
 * @typedef {{
 *   runId: string, rotulo: string, quando: string, tag: string | null,
 *   repeticoes: number, perfis: string[], sessoes: number, comRespostas: boolean,
 *   metodos: { id: string, achou: Contagem | null, falso: Contagem | null,
 *              falsoSem: Contagem | null, custoUsd: number | null }[],
 * }} ResumoDaRodada
 */

/**
 * @typedef {{ area: string, erro: string, rec: string, citadas: string[] | null }} Insight
 * @typedef {{
 *   achou: boolean | null, citadas: string[], falso: string[], falsoSem: string[],
 *   falsoCom: string[], cauteloso: string[] | null, padraoNomeado: boolean | null,
 *   insights: Insight[],
 * }} Diagnostico
 * @typedef {{
 *   item: string, habilidade: string, enunciado: string, alternativas: string[],
 *   escolhida: string, acertou: boolean, tempoS: number, motivo: string,
 * }} Resposta
 * @typedef {{
 *   rep: number, acertos: Record<string, string>, respostas: Resposta[] | null,
 *   diags: Diagnostico[],
 * }} Sessao
 * @typedef {{
 *   id: string, nome: string, plantadas: string[], controle: boolean,
 *   padrao: string | null, sessoes: Sessao[],
 * }} Perfil
 * @typedef {{ p: number, dentroDoAcaso: boolean }} Teste
 * @typedef {{
 *   achou: Contagem | null, falso: Contagem | null, falsoSem: Contagem | null,
 *   contra: { achou: Teste | null, falso: Teste | null, falsoSem: Teste | null } | null,
 * }} EstatisticaDoMetodo
 * @typedef {{
 *   runId: string, rotulo: string, quando: string, tag: string | null,
 *   semente: number | null, repeticoes: number, aviso: string,
 *   habilidades: Record<string, string>,
 *   metodos: { id: string, custoUsd: number | null }[],
 *   estatistica: { leitura: string, porMetodo: Record<string, EstatisticaDoMetodo> } | null,
 *   perfis: Perfil[],
 * }} Rodada
 */

const texto = v => (typeof v === 'string' ? v : '')
const textoOuNulo = v => (typeof v === 'string' && v ? v : null)
const lista = v => (Array.isArray(v) ? v : [])
const textos = v => lista(v).filter(x => typeof x === 'string')
const textosOuNulo = v => (Array.isArray(v) ? textos(v) : null)
const numeroOuNulo = v => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const inteiro = v => (Number.isInteger(v) && v >= 0 ? v : 0)
const boolOuNulo = v => (typeof v === 'boolean' ? v : null)

/** @returns {Contagem | null} */
function contagem(c) {
  if (!c || typeof c !== 'object') return null
  const k = c.k
  const n = c.n
  return Number.isInteger(k) && Number.isInteger(n) && n > 0 ? { k, n } : null
}

/** @returns {Teste | null} */
function teste(t) {
  if (!t || typeof t !== 'object' || typeof t.p !== 'number') return null
  return { p: t.p, dentroDoAcaso: t.dentro_do_acaso === true }
}

/**
 * @param {unknown} bruto
 * @returns {ResumoDaRodada | null}
 */
export function normalizarResumo(bruto) {
  const r = /** @type {Record<string, any>} */ (bruto ?? {})
  if (typeof r.run_id !== 'string' || !r.run_id) return null
  return {
    runId: r.run_id,
    rotulo: texto(r.rotulo),
    quando: texto(r.quando),
    tag: textoOuNulo(r.tag),
    repeticoes: inteiro(r.repeticoes),
    perfis: textos(r.perfis),
    sessoes: inteiro(r.sessoes),
    comRespostas: r.com_respostas === true,
    metodos: lista(r.metodos)
      .filter(m => typeof m?.metodo === 'string')
      .map(m => ({
        id: m.metodo,
        achou: contagem(m.achou),
        falso: contagem(m.falso_alarme),
        falsoSem: contagem(m.falso_alarme_sem_evidencia),
        custoUsd: numeroOuNulo(m.custo_usd),
      })),
  }
}

/** @returns {Diagnostico} */
function diagnostico(d) {
  const falso = textos(d?.falso_alarme)
  const sem = textosOuNulo(d?.falso_alarme_sem_evidencia)
  const com = textosOuNulo(d?.sinal_com_evidencia)
  return {
    achou: boolOuNulo(d?.achou_todas),
    citadas: textos(d?.citadas),
    falso,
    // Sem a partição gravada (não deveria acontecer: o envio a preenche), todo
    // alarme falso conta como sem evidência, que é a régua oficial.
    falsoSem: sem ?? falso,
    falsoCom: sem ? (com ?? falso.filter(h => !sem.includes(h))) : [],
    cauteloso: textosOuNulo(d?.sinal_com_evidencia_cauteloso),
    padraoNomeado: boolOuNulo(d?.padrao_nomeado),
    insights: lista(d?.insights).map(i => ({
      area: texto(i?.area),
      erro: texto(i?.error_pattern),
      rec: texto(i?.recommendation),
      citadas: textosOuNulo(i?.citadas),
    })),
  }
}

/** @returns {Resposta[] | null} */
function respostas(rs) {
  if (!Array.isArray(rs)) return null
  return rs.map(r => ({
    item: texto(r?.item),
    habilidade: texto(r?.habilidade),
    enunciado: texto(r?.enunciado),
    alternativas: textos(r?.alternativas),
    escolhida: texto(r?.escolhida),
    acertou: r?.acertou === true,
    tempoS: numeroOuNulo(r?.tempo_s) ?? 0,
    motivo: texto(r?.motivo),
  }))
}

/**
 * @param {unknown} bruto
 * @returns {Rodada | null}
 */
export function normalizarRodada(bruto) {
  const r = /** @type {Record<string, any>} */ (bruto ?? {})
  if (typeof r.run_id !== 'string' || !r.run_id) return null
  const metodos = lista(r.metodos)
    .filter(m => typeof m?.metodo === 'string')
    .map(m => ({ id: m.metodo, custoUsd: numeroOuNulo(m.custo_usd) }))
  /** @type {Record<string, EstatisticaDoMetodo>} */
  const porMetodo = {}
  for (const m of lista(r.estatistica?.metodos)) {
    if (typeof m?.metodo !== 'string') continue
    const c = m.contra_o_primeiro
    porMetodo[m.metodo] = {
      achou: contagem(m.achou),
      falso: contagem(m.falso_alarme),
      falsoSem: contagem(m.falso_alarme_sem_evidencia),
      contra: c
        ? {
            achou: teste(c.achou),
            falso: teste(c.falso_alarme),
            falsoSem: teste(c.falso_alarme_sem_evidencia),
          }
        : null,
    }
  }
  return {
    runId: r.run_id,
    rotulo: texto(r.rotulo),
    quando: texto(r.quando),
    tag: textoOuNulo(r.tag),
    semente: numeroOuNulo(r.semente),
    repeticoes: inteiro(r.repeticoes),
    aviso: texto(r.aviso),
    habilidades: Object.fromEntries(
      lista(r.habilidades)
        .filter(h => typeof h?.id === 'string')
        .map(h => [h.id, texto(h.nome) || h.id])
    ),
    metodos,
    estatistica: r.estatistica ? { leitura: texto(r.estatistica.leitura), porMetodo } : null,
    perfis: lista(r.perfis)
      .filter(p => typeof p?.perfil === 'string')
      .map(p => ({
        id: p.perfil,
        nome: texto(p.nome) || p.perfil,
        plantadas: textos(p.plantadas),
        controle: p.controle === true,
        padrao: textoOuNulo(p.padrao),
        sessoes: lista(p.sessoes).map(s => {
          const diags = lista(s?.diagnosticos)
          return {
            rep: inteiro(s?.repeticao),
            acertos: Object.fromEntries(
              Object.entries(s?.acertos_por_habilidade ?? {}).filter(
                ([, v]) => typeof v === 'string'
              )
            ),
            respostas: respostas(s?.respostas),
            // Um por método, na ordem de `metodos` (o backend recusa outra ordem).
            diags: metodos.map((_, i) => diagnostico(diags[i])),
          }
        }),
      })),
  }
}

/** @returns {Promise<ResumoDaRodada[]>} */
export async function listarRodadasDaSimulacao() {
  /** @type {import('../types/contrato').RespostaDe<'/api/plataforma/simulacao/rodadas', 'GET'> | unknown} */
  const r = await apiJson(
    '/plataforma/simulacao/rodadas',
    undefined,
    'Não foi possível carregar as rodadas da simulação.'
  )
  const corpo = /** @type {Record<string, any>} */ (r ?? {})
  return lista(corpo.rodadas)
    .map(normalizarResumo)
    .filter(x => x !== null)
}

/**
 * @param {string} runId
 * @returns {Promise<Rodada>}
 */
export async function lerRodadaDaSimulacao(runId) {
  /** @type {import('../types/contrato').RespostaDe<'/api/plataforma/simulacao/rodadas/{run_id}', 'GET'> | unknown} */
  const r = await apiJson(
    `/plataforma/simulacao/rodadas/${encodeURIComponent(runId)}`,
    undefined,
    'Não foi possível carregar a rodada.'
  )
  const rodada = normalizarRodada(r)
  if (!rodada) throw new Error('A rodada veio num formato que a tela não conhece.')
  return rodada
}

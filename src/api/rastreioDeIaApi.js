import { apiJson } from './httpClient'
import { queryDaConsulta } from '../utils/rastreioDeIa'

/**
 * Rastreio do custo de IA da homologação por cenário de teste, até a chamada
 * (adapt2learn#687, fe#263). Só `platform_admin`; os demais recebem 403. Sem
 * dado de aluno: a rota só devolve rótulo de teste, tarefa, modelo e números.
 * Lazy: só a aba Custo de IA do /admin importa isto.
 *
 * @typedef {{
 *   chave: string,
 *   tipo: 'grupo' | 'kickoff' | 'chamada',
 *   custoUsd: number,
 *   percentualDoPai: number | null,
 *   chamadas: number,
 *   chamadasComErro: number,
 *   chamadasSemCusto: number,
 *   tokensEntrada: number,
 *   tokensCache: number,
 *   tokensSaida: number,
 *   latenciaMediaMs: number | null,
 *   modelos: string[],
 *   tarefa: string | null,
 *   em: string | null,
 *   sucesso: boolean | null,
 *   erro: string | null,
 * }} NoDoRastreio
 */

const numero = v => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const inteiro = v => (Number.isInteger(v) && v >= 0 ? v : 0)
const ouNulo = v => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const textoOuNulo = v => (typeof v === 'string' && v ? v : null)
const TIPOS = new Set(['grupo', 'kickoff', 'chamada'])

/**
 * @param {unknown} bruto
 * @returns {NoDoRastreio | null}
 */
export function normalizarNo(bruto) {
  const n = /** @type {Record<string, any>} */ (bruto ?? {})
  if (typeof n.chave !== 'string' || !n.chave) return null
  return {
    chave: n.chave,
    tipo: TIPOS.has(n.tipo) ? n.tipo : 'grupo',
    custoUsd: numero(n.custo_usd),
    percentualDoPai: ouNulo(n.percentual_do_pai),
    chamadas: inteiro(n.chamadas),
    chamadasComErro: inteiro(n.chamadas_com_erro),
    chamadasSemCusto: inteiro(n.chamadas_sem_custo),
    tokensEntrada: inteiro(n.tokens_entrada),
    tokensCache: inteiro(n.tokens_cache),
    tokensSaida: inteiro(n.tokens_saida),
    latenciaMediaMs: ouNulo(n.latencia_media_ms),
    modelos: Array.isArray(n.modelos) ? n.modelos.filter(m => typeof m === 'string') : [],
    tarefa: textoOuNulo(n.tarefa),
    em: textoOuNulo(n.em),
    sucesso: typeof n.sucesso === 'boolean' ? n.sucesso : null,
    erro: textoOuNulo(n.erro),
  }
}

/**
 * Um nível do rastreio.
 * @param {string} mes AAAA-MM
 * @param {{ nivel: string, filtros: Record<string, string> }} consulta
 */
export function lerRastreioDeIa(mes, consulta) {
  return lerRastreioDaQuery(queryDaConsulta(mes, consulta))
}

/**
 * Um nível do rastreio, pela query já montada (``queryDaConsulta``).
 * @param {string} query
 * @returns {Promise<{ total: NoDoRastreio, itens: NoDoRastreio[], truncado: boolean }>}
 */
export async function lerRastreioDaQuery(query) {
  /** @type {import('../types/contrato').RespostaDe<'/api/plataforma/custo-ia/rastreio', 'GET'> | unknown} */
  const r = await apiJson(
    `/plataforma/custo-ia/rastreio?${query}`,
    undefined,
    'Não foi possível carregar o rastreio do custo de IA.'
  )
  const corpo = /** @type {Record<string, any>} */ (r ?? {})
  return {
    total:
      normalizarNo(corpo.total) ?? /** @type {NoDoRastreio} */ (normalizarNo({ chave: 'total' })),
    itens: (Array.isArray(corpo.itens) ? corpo.itens : [])
      .map(normalizarNo)
      .filter(n => n !== null),
    truncado: corpo.truncado === true,
  }
}

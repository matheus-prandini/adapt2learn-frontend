import { apiJson, jsonBody } from './httpClient'

/**
 * IA da mesa do professor (front #217; backend #547, #548, #549): perguntar
 * ao documento com citação, gerar questões para uma célula vazia da grade e o
 * roteiro de como aplicar uma habilidade, mais o saldo da cota do dia.
 * Lazy: só as telas do professor importam isto. A pergunta e a resposta nunca
 * vão para log nem para analytics.
 *
 * @typedef {{ trecho: string, inicio: number }} Citacao
 * @typedef {{
 *   resposta: string,
 *   trataDoAssunto: boolean,
 *   citacoes: Citacao[],
 *   rotulo: string,
 *   restantesHoje: number | null,
 *   cotaDiaria: number | null,
 * }} RespostaDaPergunta
 * @typedef {{ outra_dificuldade: number, outra_habilidade: number, alternativa_fora_do_tipo: number }} Descartes
 * @typedef {{
 *   execucaoId: string,
 *   status: string,
 *   habilidade: string,
 *   dificuldade: string,
 *   pedidas: number,
 *   criadas: number,
 *   questionIds: string[],
 *   descartes: Descartes,
 *   restantesHoje: number | null,
 * }} Geracao
 * @typedef {{ titulo: string, minutos: number | null, passos: string[] }} Bloco
 * @typedef {{
 *   habilidade: string,
 *   codigosBncc: string[],
 *   foco: string,
 *   blocos: Bloco[],
 *   rotulo: string,
 *   outrasIdeiasRestantes: number,
 *   restantesHoje: number | null,
 *   doCache: boolean,
 * }} Roteiro
 * @typedef {{ restantesHoje: number, cotaDiaria: number }} Cota
 */

/** O aviso que toda resposta de IA mostra, mesmo se o backend não mandar. */
export const ROTULO_PADRAO = 'Gerado por IA. Confira no documento antes de usar em aula.'

const texto = v => (typeof v === 'string' ? v.trim() : '')
const inteiro = v => (Number.isInteger(v) && v >= 0 ? v : null)
const lista = v => (Array.isArray(v) ? v : [])

/** @param {unknown} bruto @returns {RespostaDaPergunta} */
export function normalizarResposta(bruto) {
  const r = /** @type {Record<string, any>} */ (bruto ?? {})
  return {
    resposta: texto(r.resposta),
    trataDoAssunto: r.trata_do_assunto !== false,
    citacoes: lista(r.citacoes)
      .map(c => ({ trecho: texto(c?.trecho), inicio: inteiro(c?.inicio) ?? 0 }))
      .filter(c => c.trecho),
    rotulo: texto(r.rotulo) || ROTULO_PADRAO,
    restantesHoje: inteiro(r.restantes_hoje),
    cotaDiaria: inteiro(r.cota_diaria),
  }
}

/** @param {unknown} bruto @returns {Geracao} */
export function normalizarGeracao(bruto) {
  const g = /** @type {Record<string, any>} */ (bruto ?? {})
  const d = /** @type {Record<string, any>} */ (g.descartes ?? {})
  return {
    execucaoId: texto(g.execucao_id),
    status: texto(g.status) || 'pendente',
    habilidade: texto(g.habilidade),
    dificuldade: texto(g.dificuldade),
    pedidas: inteiro(g.pedidas) ?? 0,
    criadas: inteiro(g.criadas) ?? 0,
    questionIds: lista(g.question_ids).filter(i => typeof i === 'string'),
    descartes: {
      outra_dificuldade: inteiro(d.outra_dificuldade) ?? 0,
      outra_habilidade: inteiro(d.outra_habilidade) ?? 0,
      alternativa_fora_do_tipo: inteiro(d.alternativa_fora_do_tipo) ?? 0,
    },
    restantesHoje: inteiro(g.restantes_hoje),
  }
}

/** @param {unknown} bruto @returns {Roteiro} */
export function normalizarRoteiro(bruto) {
  const r = /** @type {Record<string, any>} */ (bruto ?? {})
  return {
    habilidade: texto(r.habilidade),
    codigosBncc: lista(r.codigos_bncc).map(texto).filter(Boolean),
    foco: texto(r.foco),
    blocos: lista(r.blocos)
      .map(b => ({
        titulo: texto(b?.titulo),
        minutos: inteiro(b?.minutos),
        passos: lista(b?.passos).map(texto).filter(Boolean),
      }))
      .filter(b => b.titulo),
    rotulo: texto(r.rotulo) || ROTULO_PADRAO,
    outrasIdeiasRestantes: inteiro(r.outras_ideias_restantes) ?? 0,
    restantesHoje: inteiro(r.restantes_hoje),
    doCache: r.do_cache === true,
  }
}

/** @param {unknown} bruto @returns {Cota} */
export function normalizarCota(bruto) {
  const c = /** @type {Record<string, any>} */ (bruto ?? {})
  return { restantesHoje: inteiro(c.restantes_hoje) ?? 0, cotaDiaria: inteiro(c.cota_diaria) ?? 0 }
}

/**
 * @param {string} docId
 * @param {string} pergunta
 * @returns {Promise<RespostaDaPergunta>}
 */
export async function perguntarAoDocumento(docId, pergunta) {
  /** @type {import('../types/contrato').CorpoDe<'/api/documents/{doc_id}/perguntar', 'POST'>} */
  const corpo = { pergunta }
  const r = await apiJson(
    `/documents/${encodeURIComponent(docId)}/perguntar`,
    { method: 'POST', ...jsonBody(corpo) },
    'Não foi possível perguntar ao documento.'
  )
  return normalizarResposta(r)
}

/**
 * @param {string} docId
 * @param {{ habilidade: string, dificuldade: 'easy' | 'medium' | 'hard', quantidade: number }} pedido
 * @returns {Promise<Geracao>}
 */
export async function gerarParaCelula(docId, { habilidade, dificuldade, quantidade }) {
  /** @type {import('../types/contrato').CorpoDe<'/api/documents/{doc_id}/gerar', 'POST'>} */
  const corpo = { habilidade, dificuldade, quantidade }
  const r = await apiJson(
    `/documents/${encodeURIComponent(docId)}/gerar`,
    { method: 'POST', ...jsonBody(corpo) },
    'Não foi possível pedir as questões.'
  )
  return normalizarGeracao(r)
}

/**
 * @param {string} docId
 * @param {string} execucaoId
 * @returns {Promise<Geracao>}
 */
export async function andamentoDaGeracao(docId, execucaoId) {
  const r = await apiJson(
    `/documents/${encodeURIComponent(docId)}/gerar/${encodeURIComponent(execucaoId)}`,
    undefined,
    'Não foi possível ver o andamento da geração.'
  )
  return normalizarGeracao(r)
}

/**
 * @param {string} classId
 * @param {string} habilidade código BNCC ou habilidade do jogo
 * @param {{ docId?: string | null, outrasIdeias?: boolean }} [opcoes]
 * @returns {Promise<Roteiro>}
 */
export async function comoAplicar(
  classId,
  habilidade,
  { docId = null, outrasIdeias = false } = {}
) {
  /** @type {import('../types/contrato').CorpoDe<'/api/classes/{class_id}/como-aplicar', 'POST'>} */
  const corpo = { habilidade, doc_id: docId, outras_ideias: outrasIdeias }
  const r = await apiJson(
    `/classes/${encodeURIComponent(classId)}/como-aplicar`,
    { method: 'POST', ...jsonBody(corpo) },
    'Não foi possível montar o roteiro.'
  )
  return normalizarRoteiro(r)
}

/** @returns {Promise<Cota>} */
export async function lerCota() {
  const r = await apiJson('/professor/ia/cota', undefined, 'Não foi possível ler a cota de IA.')
  return normalizarCota(r)
}

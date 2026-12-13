import { apiJson } from './httpClient'

/**
 * Revisão cega do grafo BNCC (front #248; adapt2learn#645). O professor
 * revisor (ou a marca `platform_admin`) responde, par a par, se a habilidade A
 * é pré-requisito direto de B. A rota já devolve os pares embaralhados para
 * cada revisor e só as respostas dele: nada aqui pede origem, controle nem
 * resposta de outro revisor, e as rotas da pesquisa (`/revisores`,
 * `/planilha`) não são chamadas. Erros sobem como `ApiError`, com `status` e
 * `detail` (objeto com `motivo` no 404 e no 422). Só a tela lazy importa isto.
 *
 * @typedef {import('../types/contrato').RespostaDe<'/api/grafo-bncc/revisoes'>} ListaDeLotes
 * @typedef {import('../types/contrato').RespostaDe<'/api/grafo-bncc/revisoes/{lote}'>} LoteDoRevisor
 * @typedef {import('../types/contrato').CorpoDe<'/api/grafo-bncc/revisoes/{lote}/pares/{par_id}', 'PUT'>} CorpoDaResposta
 * @typedef {import('../types/contrato').CorpoDe<'/api/grafo-bncc/revisoes/{lote}/faltantes', 'POST'>} CorpoDaFaltante
 */

const seg = valor => encodeURIComponent(String(valor))

/** @returns {Promise<ListaDeLotes>} */
export function listarLotesDeRevisao() {
  return apiJson('/grafo-bncc/revisoes', undefined, 'Não foi possível carregar as revisões.')
}

/**
 * @param {string} lote
 * @returns {Promise<LoteDoRevisor>}
 */
export function lerLoteDeRevisao(lote) {
  return apiJson(
    `/grafo-bncc/revisoes/${seg(lote)}`,
    undefined,
    'Não foi possível carregar a revisão.'
  )
}

/**
 * @param {string} lote
 * @param {string} parId
 * @param {CorpoDaResposta} corpo
 */
export function responderPar(lote, parId, corpo) {
  return apiJson(
    `/grafo-bncc/revisoes/${seg(lote)}/pares/${seg(parId)}`,
    { method: 'PUT', body: JSON.stringify(corpo) },
    'Não foi possível gravar a resposta.'
  )
}

/**
 * @param {string} lote
 * @param {CorpoDaFaltante} corpo
 */
export function acrescentarFaltante(lote, corpo) {
  return apiJson(
    `/grafo-bncc/revisoes/${seg(lote)}/faltantes`,
    { method: 'POST', body: JSON.stringify(corpo) },
    'Não foi possível acrescentar a ligação.'
  )
}

/**
 * @param {string} lote
 * @param {string} faltanteId
 */
export function removerFaltante(lote, faltanteId) {
  return apiJson(
    `/grafo-bncc/revisoes/${seg(lote)}/faltantes/${seg(faltanteId)}`,
    { method: 'DELETE' },
    'Não foi possível tirar a ligação.'
  )
}

/**
 * Conclui a revisão (adapt2learn#652): só com tudo respondido (409
 * `faltam_respostas` se não). Depois disso, o PUT de par devolve 409
 * `lote_fechado`.
 * @param {string} lote
 */
export function fecharLoteDeRevisao(lote) {
  return apiJson(
    `/grafo-bncc/revisoes/${seg(lote)}/fechar`,
    { method: 'POST' },
    'Não foi possível concluir a revisão.'
  )
}

import { apiJson } from './httpClient'

/**
 * Grafo BNCC da escola (front #251; adapt2learn#653): o grafo inteiro de um
 * recorte com a camada da escola do token aplicada, os ajustes e a trilha.
 * Quem tem lote cego aberto no recorte recebe 409 `revisao_cega_aberta` no
 * GET: a tela avisa e só então repete com `encerrar_medida=true`, que entrega
 * o grafo e encerra a participação na medida (adapt2learn#652). Erros sobem
 * como `ApiError`, com `status` e `detail`. Só a tela lazy importa isto.
 *
 * @typedef {import('../types/contrato').RespostaDe<'/api/escola/grafo-bncc/{recorte}'>} GrafoDaEscola
 * @typedef {import('../types/contrato').CorpoDe<'/api/escola/grafo-bncc/{recorte}/arestas', 'PUT'>} CorpoDaAresta
 * @typedef {import('../types/contrato').CorpoDe<'/api/escola/grafo-bncc/{recorte}/voltar', 'POST'>} CorpoDoVoltar
 * @typedef {import('../types/contrato').RespostaDe<'/api/escola/grafo-bncc/{recorte}/trilha'>} TrilhaDoGrafo
 */

const seg = valor => encodeURIComponent(String(valor))

/**
 * @param {string} recorte
 * @param {{ encerrarMedida?: boolean }} [opcoes] true só depois do aviso
 * @returns {Promise<GrafoDaEscola>}
 */
export function lerGrafoDaEscola(recorte, { encerrarMedida = false } = {}) {
  const query = encerrarMedida ? '?encerrar_medida=true' : ''
  return apiJson(
    `/escola/grafo-bncc/${seg(recorte)}${query}`,
    undefined,
    'Não foi possível carregar o grafo.'
  )
}

/**
 * @param {string} recorte
 * @param {CorpoDaAresta} corpo
 */
export function ajustarAresta(recorte, corpo) {
  return apiJson(
    `/escola/grafo-bncc/${seg(recorte)}/arestas`,
    { method: 'PUT', body: JSON.stringify(corpo) },
    'Não foi possível gravar a mudança.'
  )
}

/**
 * @param {string} recorte
 * @returns {Promise<TrilhaDoGrafo>}
 */
export function lerTrilhaDoGrafo(recorte) {
  return apiJson(
    `/escola/grafo-bncc/${seg(recorte)}/trilha`,
    undefined,
    'Não foi possível carregar a trilha.'
  )
}

/**
 * Volta um ano a uma versão (0 = sem camada). Só `school_admin` ou a marca.
 * @param {string} recorte
 * @param {CorpoDoVoltar} corpo
 */
export function voltarVersaoDoGrafo(recorte, corpo) {
  return apiJson(
    `/escola/grafo-bncc/${seg(recorte)}/voltar`,
    { method: 'POST', body: JSON.stringify(corpo) },
    'Não foi possível voltar a versão.'
  )
}

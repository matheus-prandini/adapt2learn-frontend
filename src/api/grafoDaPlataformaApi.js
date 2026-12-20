import { apiJson } from './httpClient'

/**
 * Grafo BNCC da plataforma (adapt2learn#726): a correção do grafo gerado pela
 * marca `platform_admin`, que vale para todas as escolas, por baixo do ajuste
 * de cada uma. Mesma forma do grafo da escola: o GET pode dar 409
 * `revisao_cega_aberta` para quem ainda é revisor do lote cego do recorte, e a
 * tela só repete com `encerrar_medida=true` depois do aviso (adapt2learn#652).
 * Não há "voltar a uma versão": a correção se desfaz religando ou removendo.
 * Erros sobem como `ApiError`, com `status` e `detail`. Só a tela lazy de
 * admin importa isto.
 *
 * @typedef {import('../types/contrato').RespostaDe<'/api/plataforma/grafo-bncc/{recorte}'>} GrafoDaPlataforma
 * @typedef {import('../types/contrato').CorpoDe<'/api/plataforma/grafo-bncc/{recorte}/arestas', 'PUT'>} CorpoDaCorrecao
 * @typedef {import('../types/contrato').RespostaDe<'/api/plataforma/grafo-bncc/{recorte}/trilha'>} TrilhaDaPlataforma
 */

const seg = valor => encodeURIComponent(String(valor))

/**
 * @param {string} recorte
 * @param {{ encerrarMedida?: boolean }} [opcoes] true só depois do aviso
 * @returns {Promise<GrafoDaPlataforma>}
 */
export function lerGrafoDaPlataforma(recorte, { encerrarMedida = false } = {}) {
  // A query vai sempre no literal: `${caminho}${query}` o checar_contrato_api.py
  // do backend lê como caminho órfão.
  return apiJson(
    `/plataforma/grafo-bncc/${seg(recorte)}?encerrar_medida=${encerrarMedida ? 'true' : 'false'}`,
    undefined,
    'Não foi possível carregar o grafo.'
  )
}

/**
 * @param {string} recorte
 * @param {CorpoDaCorrecao} corpo
 */
export function corrigirAresta(recorte, corpo) {
  return apiJson(
    `/plataforma/grafo-bncc/${seg(recorte)}/arestas`,
    { method: 'PUT', body: JSON.stringify(corpo) },
    'Não foi possível gravar a correção.'
  )
}

/**
 * @param {string} recorte
 * @returns {Promise<TrilhaDaPlataforma>}
 */
export function lerTrilhaDaPlataforma(recorte) {
  return apiJson(
    `/plataforma/grafo-bncc/${seg(recorte)}/trilha`,
    undefined,
    'Não foi possível carregar a trilha.'
  )
}

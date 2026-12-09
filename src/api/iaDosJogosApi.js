import { apiJson, jsonBody } from './httpClient'

/**
 * Config da IA dos jogos (front #188; ADR 0015 §8, adapt2learn#436 e #445).
 * Só telas lazy importam isto: a aba "IA dos jogos" do /admin e "Minha
 * escola". O erro sobe com `status` e `detail` (o 422 do "só aperta" traz a
 * lista do que afrouxaria): a tela traduz com `mensagemDoErro`.
 *
 * @typedef {import('../types/contrato').RespostaDe<'/api/plataforma/ia-dos-jogos'>} ConfigDaPlataforma
 * @typedef {import('../types/contrato').CorpoDe<'/api/plataforma/ia-dos-jogos', 'PUT'>} ConfigIaDosJogos
 * @typedef {import('../types/contrato').RespostaDe<'/api/escola/ia-dos-jogos'>} AjusteDaEscolaResposta
 * @typedef {import('../types/contrato').CorpoDe<'/api/escola/ia-dos-jogos', 'PUT'>} AjusteDaEscola
 */

/** @returns {Promise<ConfigDaPlataforma>} */
export function lerConfigDaPlataforma() {
  return apiJson(
    '/plataforma/ia-dos-jogos',
    undefined,
    'Não foi possível ler a config da IA dos jogos.'
  )
}

/**
 * O PUT substitui a config inteira.
 * @param {ConfigIaDosJogos} config
 * @returns {Promise<ConfigDaPlataforma>}
 */
export function gravarConfigDaPlataforma(config) {
  return apiJson(
    '/plataforma/ia-dos-jogos',
    { method: 'PUT', ...jsonBody(config) },
    'Não foi possível gravar a config da IA dos jogos.'
  )
}

/**
 * A rota do nível: a escola inteira, ou `?game_id=` para um jogo nela.
 * @param {string | null | undefined} gameId
 */
function rotaDoNivel(gameId) {
  return gameId
    ? /** @type {const} */ (`/escola/ia-dos-jogos?${new URLSearchParams({ game_id: gameId })}`)
    : /** @type {const} */ ('/escola/ia-dos-jogos')
}

/**
 * O ajuste da escola do token; com `gameId`, o do jogo nela.
 * @param {string | null} [gameId]
 * @returns {Promise<AjusteDaEscolaResposta>}
 */
export function lerAjusteDaEscola(gameId = null) {
  return apiJson(rotaDoNivel(gameId), undefined, 'Não foi possível ler a IA dos jogos da escola.')
}

/**
 * O PUT substitui o ajuste do nível; `{}` volta a valer o nível de cima.
 * @param {AjusteDaEscola} ajuste
 * @param {string | null} [gameId]
 * @returns {Promise<AjusteDaEscolaResposta>}
 */
export function gravarAjusteDaEscola(ajuste, gameId = null) {
  return apiJson(
    rotaDoNivel(gameId),
    { method: 'PUT', ...jsonBody(ajuste) },
    'Não foi possível gravar a IA dos jogos da escola.'
  )
}

/**
 * Liga ou desliga o recurso numa escola (só `platform_admin`). O mapa vai
 * inteiro, porque o PATCH substitui o gravado (`recursosComIa`).
 * @param {string} schoolId
 * @param {Record<string, boolean>} recursos
 * @param {string} motivo
 */
export function gravarRecursosDaEscola(schoolId, recursos, motivo) {
  return apiJson(
    `/schools/${encodeURIComponent(schoolId)}`,
    { method: 'PATCH', ...jsonBody({ recursos, motivo: motivo.trim() }) },
    'Não foi possível alterar os recursos da escola.'
  )
}

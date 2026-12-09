import { apiJson } from './httpClient'

/**
 * Quantos itens da subárea servem ao jogo pelo tipo de alternativa (front
 * #184; adapt2learn#452). Escola do token; professor ou coordenação. Nunca
 * rejeita: o aviso é auxiliar, e sem a contagem (backend antigo, papel sem
 * acesso, erro) a área de criação segue sem ele.
 *
 * @typedef {import('../types/contrato').RespostaDe<'/api/escola/jogos/{game_id}/itens-por-tipo'>} ItensDoJogoPorTipo
 * @param {string} gameId
 * @param {import('../types/contrato').QueryDe<'/api/escola/jogos/{game_id}/itens-por-tipo'>} query
 * @returns {Promise<ItensDoJogoPorTipo | null>}
 */
export async function lerItensDoJogoPorTipo(gameId, { discipline, subarea }) {
  if (!gameId || !discipline || !subarea) return null
  const qs = new URLSearchParams({ discipline, subarea })
  try {
    return await apiJson(
      `/escola/jogos/${encodeURIComponent(gameId)}/itens-por-tipo?${qs}`,
      undefined,
      'Não foi possível contar os itens do jogo.'
    )
  } catch {
    return null
  }
}

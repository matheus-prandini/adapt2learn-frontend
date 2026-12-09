/**
 * Aviso ao professor quando parte dos itens de uma subárea não serve ao jogo
 * escolhido pelo tipo de alternativa (front #184, ADR 0014 passo 4 do
 * backend). A contagem vem de `GET /escola/jogos/{game_id}/itens-por-tipo`
 * (adapt2learn#452), com a mesma regra do corte que a entrega faz ao aluno.
 *
 * Regra, pura:
 * - sem resposta, com campo ausente ou com contagem 0: nada;
 * - `corta: false` (escola com estudo, onde a entrega não corta): nada, porque
 *   lá o aluno recebe esses itens e o aviso diria o contrário;
 * - `teto_atingido: true`: a contagem é um piso, e o texto diz "Pelo menos".
 */

/**
 * @param {unknown} resposta corpo de `itens-por-tipo`, ou null
 * @returns {string | null} texto do aviso, ou null para não mostrar nada
 */
export function avisoDosItensForaDoTipo(resposta) {
  if (!resposta || typeof resposta !== 'object') return null
  const r = /** @type {Record<string, unknown>} */ (resposta)
  const n = r.fora_do_tipo
  if (typeof n !== 'number' || !Number.isInteger(n) || n <= 0) return null
  if (r.corta !== true) return null
  const quantos = n === 1 ? '1 item desta subárea não serve' : `${n} itens desta subárea não servem`
  const piso = r.teto_atingido === true ? 'Pelo menos ' : ''
  return (
    `${piso}${quantos} a este jogo (tipo de alternativa). ` +
    'O aluno não recebe esses itens aqui: envie outro documento ou escolha outro jogo.'
  )
}

import { apiJson } from './httpClient'
import { lerOfertaDaEscola } from './ofertaDaEscolaApi'
import { recursoLigado } from '../utils/recursos'
import { RECURSO, normalizarMapa } from '../utils/seuMapa'

/**
 * O mapa do próprio aluno (adapt2learn#897). O aluno e a escola saem do token.
 *
 * null quando a escola não ligou o recurso (aí a rota nem é chamada) ou quando
 * o backend diz que não está disponível, que é o caso de escola com estudo.
 * Rejeita em falha de rede: quem chama trata como indisponível.
 *
 * @typedef {import('../types/contrato').RespostaDe<'/api/aluno/mapa'>} MapaBruto
 */
export async function meuMapa() {
  if (!recursoLigado(RECURSO, await lerOfertaDaEscola())) return null
  /** @type {MapaBruto} */
  const bruto = await apiJson('/aluno/mapa', undefined, 'Não foi possível ler o mapa.')
  return normalizarMapa(bruto)
}

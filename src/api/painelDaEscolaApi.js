import { apiJson } from './httpClient'

/**
 * Painel da escola para a coordenação (front #244; adapt2learn#618): uso e
 * acerto por turma da escola do token, só números agregados. Só "Minha
 * escola" importa isto (lazy). Sem o recurso `painel_da_escola`, o backend
 * responde 404 com `motivo: recurso_desligado`; o erro sobe com `status`.
 *
 * @typedef {import('../types/contrato').RespostaDe<'/api/escola/painel'>} PainelDaEscola
 */

/** @returns {Promise<PainelDaEscola>} */
export function lerPainelDaEscola() {
  return apiJson('/escola/painel', undefined, 'Não foi possível carregar o uso da escola.')
}

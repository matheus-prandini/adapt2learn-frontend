import { apiJson, jsonBody } from './httpClient'

/**
 * Cota de IA do professor (front #221; adapt2learn#554, PR #558): o teto
 * diário da plataforma e o ajuste da escola, que só aperta. Só telas lazy
 * importam isto: a aba "IA do professor" do /admin e "Minha escola". O erro
 * sobe com `status` e `detail` (o 422 traz `motivo`, `mensagem` e `teto`): a
 * tela traduz com `mensagemDaCota`.
 *
 * @typedef {import('../types/contrato').RespostaDe<'/api/plataforma/ia-do-professor'>} CotaDaPlataforma
 * @typedef {import('../types/contrato').CorpoDe<'/api/plataforma/ia-do-professor', 'PUT'>} ConfigIaDoProfessor
 * @typedef {import('../types/contrato').RespostaDe<'/api/escola/ia-do-professor'>} CotaDaEscola
 * @typedef {import('../types/contrato').CorpoDe<'/api/escola/ia-do-professor', 'PUT'>} AjusteIaDoProfessor
 */

/** @returns {Promise<CotaDaPlataforma>} */
export function lerCotaDaPlataforma() {
  return apiJson(
    '/plataforma/ia-do-professor',
    undefined,
    'Não foi possível ler a cota de IA do professor.'
  )
}

/**
 * O PUT substitui a config inteira (hoje, só `cota_diaria`).
 * @param {ConfigIaDoProfessor} config
 * @returns {Promise<CotaDaPlataforma>}
 */
export function gravarCotaDaPlataforma(config) {
  return apiJson(
    '/plataforma/ia-do-professor',
    { method: 'PUT', ...jsonBody(config) },
    'Não foi possível gravar a cota de IA do professor.'
  )
}

/**
 * A cota da escola do token: o ajuste gravado, o teto e o que vale.
 * @returns {Promise<CotaDaEscola>}
 */
export function lerCotaDaEscola() {
  return apiJson(
    '/escola/ia-do-professor',
    undefined,
    'Não foi possível ler a cota de IA dos professores da escola.'
  )
}

/**
 * O PUT substitui o ajuste; `{}` volta a valer a plataforma.
 * @param {AjusteIaDoProfessor} ajuste
 * @returns {Promise<CotaDaEscola>}
 */
export function gravarCotaDaEscola(ajuste) {
  return apiJson(
    '/escola/ia-do-professor',
    { method: 'PUT', ...jsonBody(ajuste) },
    'Não foi possível gravar a cota de IA dos professores da escola.'
  )
}

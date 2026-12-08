import { apiJson } from './httpClient'

/**
 * Meta semanal da escola do token (adapt2learn#151): ler (equipe) e gravar
 * (school_admin ou platform_admin). Só a tela lazy da turma importa.
 *
 * @typedef {import('../types/contrato').RespostaDe<'/api/escola/meta-semanal'>} MetaDaEscola
 * @typedef {import('../types/contrato').CorpoDe<'/api/escola/meta-semanal', 'PUT'>} PedidoDeMeta
 */

/** Minutos da meta da escola do token, ou null quando desligada. */
export async function lerMetaDaEscola() {
  /** @type {MetaDaEscola} */
  const meta = await apiJson('/escola/meta-semanal', undefined, 'Não foi possível ler a meta.')
  return Number.isInteger(meta?.minutos) ? meta.minutos : null
}

/** @param {number | null} minutos null desliga */
export async function gravarMetaDaEscola(minutos) {
  /** @type {PedidoDeMeta} */
  const corpo = { minutos }
  /** @type {MetaDaEscola} */
  const meta = await apiJson(
    '/escola/meta-semanal',
    { method: 'PUT', body: JSON.stringify(corpo) },
    'Não foi possível gravar a meta.'
  )
  return Number.isInteger(meta?.minutos) ? meta.minutos : null
}

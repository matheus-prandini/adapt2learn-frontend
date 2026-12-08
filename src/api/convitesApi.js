import { apiJson, jsonBody } from './httpClient'

/**
 * Convite de professor por e-mail (adapt2learn#123). Quem convida é o
 * `school_admin` da escola (ou a marca `platform_admin`); o backend recusa outra
 * escola com 403. Quem se cadastra com e-mail convidado e verificado entra já
 * aprovado como professor. Não há rota para apagar convite: convidar de novo um
 * e-mail ainda não usado renova a validade.
 *
 * Lazy: só a tela da escola importa este módulo.
 *
 * @typedef {{ email: string, valido: boolean, usado: boolean, expiraEm: string | null }} Convite
 */

export const VALIDADE_PADRAO_DIAS = 30
export const VALIDADE_MAXIMA_DIAS = 90

/**
 * @param {unknown} bruto
 * @returns {Convite | null}
 */
export function normalizarConvite(bruto) {
  const c = /** @type {Record<string, any>} */ (bruto ?? {})
  if (typeof c.email !== 'string' || !c.email.trim()) return null
  const expira = typeof c.expires_at === 'string' && !Number.isNaN(Date.parse(c.expires_at))
  return {
    email: c.email,
    valido: c.valido === true,
    usado: c.used === true,
    expiraEm: expira ? c.expires_at : null,
  }
}

/**
 * @param {string} schoolId
 * @returns {Promise<Convite[]>}
 */
export async function listarConvites(schoolId) {
  const lista = await apiJson(
    `/schools/${encodeURIComponent(schoolId)}/invites`,
    undefined,
    'Não foi possível carregar os convites.'
  )
  return (Array.isArray(lista) ? lista : []).map(normalizarConvite).filter(c => c !== null)
}

/**
 * @param {string} schoolId
 * @param {{ email: string, validadeDias?: number }} pedido
 * @returns {Promise<Convite>}
 */
export async function convidarProfessor(schoolId, { email, validadeDias = VALIDADE_PADRAO_DIAS }) {
  /** @type {import('../types/contrato').CorpoDe<'/api/schools/{school_id}/invites', 'POST'>} */
  const corpo = { email: email.trim(), validade_dias: validadeDias }
  const r = await apiJson(
    `/schools/${encodeURIComponent(schoolId)}/invites`,
    { method: 'POST', ...jsonBody(corpo) },
    'Não foi possível convidar.'
  )
  const convite = normalizarConvite(r)
  if (!convite) throw new Error('Não foi possível convidar.')
  return convite
}

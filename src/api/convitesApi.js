import { apiJson, jsonBody } from './httpClient'

/**
 * Convite de professor por e-mail (adapt2learn#123). Quem convida é o
 * `school_admin` da escola (ou a marca `platform_admin`); o backend recusa outra
 * escola com 403. Quem se cadastra com e-mail convidado e verificado entra já
 * aprovado como professor. Convidar de novo um e-mail ainda não usado renova a
 * validade; o convite ainda não usado pode ser revogado (adapt2learn#303).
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

/**
 * Revoga o convite de um e-mail ainda não usado (`DELETE`, adapt2learn#303).
 * O backend devolve 204 também quando o convite já estava revogado. Devolve
 * `'revogado'` no 204 e `'sumiu'` no 404 (convite ou escola não existe mais):
 * nos dois casos o item sai da lista. Qualquer outro erro sobe com o status;
 * o 409 quer dizer que o convite já foi usado (a conta já existe).
 *
 * @param {string} schoolId
 * @param {string} email
 * @returns {Promise<'revogado' | 'sumiu'>}
 */
export async function revogarConvite(schoolId, email) {
  try {
    await apiJson(
      `/schools/${encodeURIComponent(schoolId)}/invites/${encodeURIComponent(email)}`,
      { method: 'DELETE' },
      'Não foi possível remover o convite.'
    )
    return 'revogado'
  } catch (err) {
    if (/** @type {{ status?: number }} */ (err)?.status === 404) return 'sumiu'
    throw err
  }
}

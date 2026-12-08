import { apiJson } from './httpClient'
import { PAPEL_COORDENACAO, concederPapel } from './papeis'

/**
 * Equipe de uma escola, para quem tem a marca `platform_admin`
 * (adapt2learn#316, passo 1; front #108). Lista professores, pendentes e
 * coordenação; o backend recusa os demais com 403, e a tela explica.
 *
 * Nome e e-mail são dado de usuário: ficam só na tela, nunca em log.
 * Lazy: só a aba Equipe do /admin importa este módulo.
 *
 * @typedef {{
 *   uid: string,
 *   nome: string | null,
 *   email: string | null,
 *   papel: string,
 *   estado: 'pendente' | 'ativo',
 *   aprovadoEm: string | null,
 * }} MembroDaEquipe
 */

/**
 * @param {unknown} bruto
 * @returns {MembroDaEquipe | null}
 */
export function normalizarMembro(bruto) {
  const m = /** @type {Record<string, any>} */ (bruto ?? {})
  if (typeof m.uid !== 'string' || !m.uid || typeof m.papel !== 'string') return null
  const texto = v => (typeof v === 'string' && v.trim() ? v : null)
  const data = typeof m.aprovado_em === 'string' && !Number.isNaN(Date.parse(m.aprovado_em))
  return {
    uid: m.uid,
    nome: texto(m.name),
    email: texto(m.mail),
    papel: m.papel,
    estado: m.estado === 'pendente' ? 'pendente' : 'ativo',
    aprovadoEm: data ? m.aprovado_em : null,
  }
}

/**
 * @param {string} schoolId
 * @returns {Promise<MembroDaEquipe[]>}
 */
export async function listarEquipe(schoolId) {
  /** @type {import('../types/contrato').RespostaDe<'/api/schools/{school_id}/equipe', 'GET'> | unknown} */
  const lista = await apiJson(
    `/schools/${encodeURIComponent(schoolId)}/equipe`,
    undefined,
    'Não foi possível carregar a equipe da escola.'
  )
  return (Array.isArray(lista) ? lista : []).map(normalizarMembro).filter(m => m !== null)
}

/**
 * Promove uma conta a coordenação da escola (`school_admin`), com o motivo
 * que vai para a auditoria (`role_grants`).
 * @param {string} uid
 * @param {string} motivo
 */
export function promoverACoordenacao(uid, motivo) {
  return concederPapel(uid, { papel: PAPEL_COORDENACAO, motivo: motivo.trim() })
}

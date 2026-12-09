import { apiJson } from './httpClient'
import { PAPEL_COORDENACAO, concederPapel } from './papeis'

/**
 * Equipe de uma escola, para quem tem a marca `platform_admin`
 * (adapt2learn#316, passo 1; front #108). Lista professores, pendentes e
 * coordenação; o backend recusa os demais com 403, e a tela explica.
 *
 * Nome e e-mail são dado de usuário: ficam só na tela, nunca em log.
 * Lazy: só a aba Equipe do /admin e a tela "Minha escola" importam este módulo.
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

/**
 * Colega da equipe, como a coordenação vê (adapt2learn#319): nome, papel e
 * estado, **sem e-mail e sem uid**.
 * @typedef {{ nome: string | null, papel: string, estado: 'pendente' | 'ativo' }} ColegaDaEquipe
 */

/**
 * @param {unknown} bruto
 * @returns {ColegaDaEquipe | null}
 */
export function normalizarColega(bruto) {
  const c = /** @type {Record<string, any>} */ (bruto ?? {})
  if (typeof c.papel !== 'string' || !c.papel) return null
  return {
    nome: typeof c.name === 'string' && c.name.trim() ? c.name : null,
    papel: c.papel,
    estado: c.estado === 'pendente' ? 'pendente' : 'ativo',
  }
}

/**
 * A equipe da escola de quem pede, para a coordenação (`GET /escola/equipe`,
 * adapt2learn#316 passo 2). A escola sai do token no backend: não há como
 * pedir outra. Professor, aluno e admin recebem 403.
 * @returns {Promise<ColegaDaEquipe[]>}
 */
export async function listarMinhaEquipe() {
  /** @type {import('../types/contrato').RespostaDe<'/api/escola/equipe', 'GET'> | unknown} */
  const lista = await apiJson(
    '/escola/equipe',
    undefined,
    'Não foi possível carregar a equipe da escola.'
  )
  return (Array.isArray(lista) ? lista : []).map(normalizarColega).filter(c => c !== null)
}

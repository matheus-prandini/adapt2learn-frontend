import { apiJson, jsonBody } from './httpClient'

/**
 * Termos da escola (adapt2learn#333, backend #336; front #119): o registro de
 * contrato e aviso aos responsáveis que uma escola precisa para ficar ativa.
 * Só versão, data e se o aviso foi feito: nenhum documento, nenhum dado de
 * aluno ou de responsável.
 *
 * Lazy: só a aba Escolas do /admin e a tela "Minha escola" importam isto.
 *
 * @typedef {{ versaoContrato: string, assinadoEm: string, avisoAosResponsaveis: boolean }} Termos
 * @typedef {{
 *   id: string,
 *   nome: string,
 *   estado: 'ativa' | 'piloto' | 'encerrada',
 *   versao: number,
 *   estudoId: string | null,
 *   termos: Termos | null,
 *   pendentes: string[],
 *   recursos: Record<string, boolean>,
 * }} EscolaDaPlataforma
 */

const ESTADOS = new Set(['ativa', 'piloto', 'encerrada'])
const DATA = /^\d{4}-\d{2}-\d{2}$/

/**
 * @param {unknown} bruto
 * @returns {Termos | null}
 */
export function normalizarTermos(bruto) {
  const t = /** @type {Record<string, any>} */ (bruto ?? {})
  if (typeof t.versao_contrato !== 'string' || !t.versao_contrato.trim()) return null
  if (typeof t.assinado_em !== 'string' || !DATA.test(t.assinado_em)) return null
  return {
    versaoContrato: t.versao_contrato,
    assinadoEm: t.assinado_em,
    avisoAosResponsaveis: t.aviso_aos_responsaveis === true,
  }
}

/**
 * Normaliza uma EscolaCompleta. Sem `id` ou `nome`, a linha sai (null).
 * Quem registrou (`registrado_por`, uid da equipe da plataforma) não sai
 * daqui: a tela não precisa.
 * @param {unknown} bruto
 * @returns {EscolaDaPlataforma | null}
 */
export function normalizarEscola(bruto) {
  const e = /** @type {Record<string, any>} */ (bruto ?? {})
  if (typeof e.id !== 'string' || !e.id || typeof e.nome !== 'string') return null
  return {
    id: e.id,
    nome: e.nome,
    estado: ESTADOS.has(e.estado) ? e.estado : 'piloto',
    versao: Number.isInteger(e.versao) ? e.versao : 1,
    estudoId: typeof e.estudo_id === 'string' && e.estudo_id ? e.estudo_id : null,
    termos: normalizarTermos(e.termos),
    pendentes: Array.isArray(e.termos_pendentes)
      ? e.termos_pendentes.filter(p => typeof p === 'string' && p.trim())
      : [],
    recursos: recursosDe(e.recursos),
  }
}

/** Só pares nome → booleano; o resto sai (#188: a aba IA dos jogos liga por aqui). */
function recursosDe(bruto) {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return {}
  return Object.fromEntries(Object.entries(bruto).filter(([, v]) => typeof v === 'boolean'))
}

/**
 * Todas as escolas, com o que falta de termos (só `platform_admin`).
 * @returns {Promise<EscolaDaPlataforma[]>}
 */
export async function listarEscolasDaPlataforma() {
  /** @type {import('../types/contrato').RespostaDe<'/api/plataforma/escolas', 'GET'> | unknown} */
  const lista = await apiJson(
    '/plataforma/escolas',
    undefined,
    'Não foi possível carregar as escolas.'
  )
  return (Array.isArray(lista) ? lista : []).map(normalizarEscola).filter(e => e !== null)
}

/**
 * @param {string} schoolId
 * @param {import('../types/contrato').CorpoDe<'/api/schools/{school_id}', 'PATCH'>} corpo
 * @returns {Promise<EscolaDaPlataforma | null>}
 */
async function alterarEscola(schoolId, corpo) {
  const r = await apiJson(
    `/schools/${encodeURIComponent(schoolId)}`,
    { method: 'PATCH', ...jsonBody(corpo) },
    'Não foi possível alterar a escola.'
  )
  return normalizarEscola(/** @type {any} */ (r)?.escola)
}

/**
 * Registra (ou atualiza) contrato e aviso. O registro não se apaga.
 * @param {string} schoolId
 * @param {{ versaoContrato: string, assinadoEm: string, avisoAosResponsaveis: boolean, motivo: string }} pedido
 */
export function registrarTermos(
  schoolId,
  { versaoContrato, assinadoEm, avisoAosResponsaveis, motivo }
) {
  return alterarEscola(schoolId, {
    termos: {
      versao_contrato: versaoContrato.trim(),
      assinado_em: assinadoEm,
      aviso_aos_responsaveis: avisoAosResponsaveis,
    },
    motivo: motivo.trim(),
  })
}

/**
 * Passa a escola para `ativa`. Sem o registro completo o backend responde 409
 * com o que falta (`mensagemDaAtivacao`).
 * @param {string} schoolId
 * @param {string} motivo
 */
export function ativarEscola(schoolId, motivo) {
  return alterarEscola(schoolId, { estado: 'ativa', motivo: motivo.trim() })
}

/**
 * O que a coordenação vê do registro da própria escola (só leitura).
 * @typedef {{ registrado: false } | ({ registrado: true } & Termos)} TermosDaMinhaEscola
 * @returns {Promise<TermosDaMinhaEscola>}
 */
export async function lerTermosDaMinhaEscola() {
  /** @type {import('../types/contrato').RespostaDe<'/api/escola/termos', 'GET'> | unknown} */
  const r = await apiJson(
    '/escola/termos',
    undefined,
    'Não foi possível carregar o contrato da escola.'
  )
  const t = /** @type {Record<string, any>} */ (r ?? {})
  const termos = t.registrado === true ? normalizarTermos(t) : null
  return termos ? { registrado: true, ...termos } : { registrado: false }
}

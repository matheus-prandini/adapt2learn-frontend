import { apiJson, jsonBody } from './httpClient'

/**
 * Sugestão de atividade por IA para a habilidade em que a turma travou
 * (adapt2learn#349, front #128). Só para quem vê o painel da turma. A saída é
 * para o professor revisar, nunca para o aluno, e a IA só recebe números da
 * turma (o backend garante).
 * Lazy: só o painel da turma importa isto.
 *
 * @typedef {{ titulo: string, passos: string[], material: string }} Ideia
 * @typedef {{
 *   habilidade: string,
 *   semana: string,
 *   ideias: Ideia[],
 *   rotulo: string,
 *   outrasIdeiasRestantes: number,
 *   doCache: boolean,
 * }} Sugestao
 */

/** O aviso que toda sugestão mostra, mesmo se a resposta vier sem rótulo. */
export const ROTULO_PADRAO = 'Gerada por IA. Revise antes de usar em aula.'

const texto = v => (typeof v === 'string' ? v.trim() : '')

/**
 * @param {unknown} bruto
 * @returns {Ideia | null}
 */
export function normalizarIdeia(bruto) {
  const i = /** @type {Record<string, any>} */ (bruto ?? {})
  const titulo = texto(i.titulo)
  if (!titulo) return null
  return {
    titulo,
    passos: (Array.isArray(i.passos) ? i.passos : []).map(texto).filter(Boolean),
    material: texto(i.material),
  }
}

/**
 * @param {unknown} bruto
 * @returns {Sugestao}
 */
export function normalizarSugestao(bruto) {
  const s = /** @type {Record<string, any>} */ (bruto ?? {})
  const restantes = Number.isInteger(s.outras_ideias_restantes) ? s.outras_ideias_restantes : 0
  return {
    habilidade: texto(s.habilidade),
    semana: texto(s.semana),
    ideias: (Array.isArray(s.ideias) ? s.ideias : [])
      .map(normalizarIdeia)
      .filter(i => i !== null)
      .slice(0, 3),
    rotulo: texto(s.rotulo) || ROTULO_PADRAO,
    outrasIdeiasRestantes: Math.max(0, restantes),
    doCache: s.do_cache === true,
  }
}

/**
 * @param {string} classId
 * @param {string} habilidade código do jogo, como vem no painel
 * @param {{ outrasIdeias?: boolean }} [opcoes]
 * @returns {Promise<Sugestao>}
 */
export async function pedirSugestao(classId, habilidade, { outrasIdeias = false } = {}) {
  /** @type {import('../types/contrato').CorpoDe<'/api/classes/{class_id}/sugestao', 'POST'>} */
  const corpo = { habilidade, outras_ideias: outrasIdeias }
  const r = await apiJson(
    `/classes/${encodeURIComponent(classId)}/sugestao`,
    { method: 'POST', ...jsonBody(corpo) },
    'Não foi possível gerar a sugestão.'
  )
  return normalizarSugestao(r)
}

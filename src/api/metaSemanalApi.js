import { apiJson } from './httpClient'
import { normalizarProgresso } from '../utils/metaSemanal'

/**
 * Meta semanal de prática (adapt2learn#151). A escola sai sempre do token: não
 * há school_id em caminho, query nem corpo. Fica no bundle do aluno: a
 * parte da equipe está em metaDaEscolaApi.js.
 *
 * @typedef {import('../types/contrato').RespostaDe<'/api/aluno/meta-semanal'>} MeuProgressoBruto
 */

/** Progresso do próprio aluno (só conta de aluno), ou null com a meta desligada. */
export async function meuProgressoNaMeta() {
  /** @type {MeuProgressoBruto} */
  const bruto = await apiJson('/aluno/meta-semanal', undefined, 'Não foi possível ler a meta.')
  return normalizarProgresso(bruto)
}

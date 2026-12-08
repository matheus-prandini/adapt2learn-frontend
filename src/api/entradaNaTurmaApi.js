import { apiJson, jsonBody } from './httpClient'

/**
 * O aluno entra na turma pelo código (adapt2learn#122). A escola e a turma que
 * ficam no perfil vêm da turma, nunca do corpo: o corpo é só `{ codigo }`.
 * Eager: fica no início do aluno.
 *
 * @param {string} codigo seis dígitos, já limpo
 * @returns {Promise<{ classId: string, nome: string }>}
 */
export async function entrarNaTurma(codigo) {
  /** @type {import('../types/contrato').CorpoDe<'/api/classes/entrar', 'POST'>} */
  const corpo = { codigo }
  const r = await apiJson(
    '/classes/entrar',
    { method: 'POST', ...jsonBody(corpo) },
    'Não deu para entrar na turma.'
  )
  return {
    classId: typeof r?.class_id === 'string' ? r.class_id : '',
    nome: typeof r?.nome === 'string' ? r.nome : '',
  }
}

import { apiJson } from './httpClient'

/**
 * Custo de IA por escola (adapt2learn#290, front #124): só agregado, sem dado
 * de aluno. Só `platform_admin`; os demais recebem 403.
 * Lazy: só a aba Custo de IA do /admin importa isto.
 *
 * @typedef {{
 *   schoolId: string,
 *   mes: string,
 *   custoUsd: number,
 *   chamadas: number,
 *   chamadasSemCusto: number,
 *   alunosAtivos: number,
 *   custoPorAlunoAtivo: number | null,
 *   tarefaQueMaisGasta: string | null,
 * }} CustoDaEscola
 */

const numero = v => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const inteiro = v => (Number.isInteger(v) && v >= 0 ? v : 0)

/**
 * @param {unknown} bruto
 * @returns {CustoDaEscola | null}
 */
export function normalizarCusto(bruto) {
  const c = /** @type {Record<string, any>} */ (bruto ?? {})
  if (typeof c.school_id !== 'string' || !c.school_id) return null
  if (typeof c.mes !== 'string' || !/^\d{4}-\d{2}$/.test(c.mes)) return null
  const porAluno = c.custo_por_aluno_ativo
  return {
    schoolId: c.school_id,
    mes: c.mes,
    custoUsd: numero(c.custo_usd),
    chamadas: inteiro(c.chamadas),
    chamadasSemCusto: inteiro(c.chamadas_sem_custo),
    alunosAtivos: inteiro(c.alunos_ativos),
    custoPorAlunoAtivo: typeof porAluno === 'number' && Number.isFinite(porAluno) ? porAluno : null,
    tarefaQueMaisGasta:
      typeof c.tarefa_que_mais_gasta === 'string' && c.tarefa_que_mais_gasta
        ? c.tarefa_que_mais_gasta
        : null,
  }
}

/**
 * O mês pedido e o anterior, com as linhas de cada escola nos dois.
 * @param {string} mes AAAA-MM
 * @returns {Promise<{ meses: string[], escolas: CustoDaEscola[] }>}
 */
export async function lerCustoDeIa(mes) {
  /** @type {import('../types/contrato').RespostaDe<'/api/plataforma/custo-ia', 'GET'> | unknown} */
  const r = await apiJson(
    `/plataforma/custo-ia?mes=${encodeURIComponent(mes)}`,
    undefined,
    'Não foi possível carregar o custo de IA.'
  )
  const corpo = /** @type {Record<string, any>} */ (r ?? {})
  return {
    meses: Array.isArray(corpo.meses) ? corpo.meses.filter(m => typeof m === 'string') : [],
    escolas: (Array.isArray(corpo.escolas) ? corpo.escolas : [])
      .map(normalizarCusto)
      .filter(c => c !== null),
  }
}

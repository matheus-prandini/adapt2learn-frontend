import { apiJson } from './httpClient'
import { normalizarProgresso } from '../utils/metaSemanal'

/**
 * Turmas e painel da turma (adapt2learn#150, roadmap R7).
 *
 * O isolamento é do backend: o professor recebe só as turmas dele, e o
 * `school_admin`, as da escola. A tela mostra o que vier, e nada além disso.
 * O painel não traz braço, grupo nem estudo (o modelo do backend recusa campo
 * extra), e a normalização aqui também não deixa passar campo desconhecido.
 */

/**
 * @typedef {import('../types/contrato').RespostaDe<'/api/classes'>} ListaDeTurmas
 * @typedef {import('../types/contrato').RespostaDe<'/api/classes/{class_id}/painel'>} PainelBruto
 */

const texto = v => (typeof v === 'string' ? v : '')
const inteiro = v => (Number.isFinite(v) && v >= 0 ? Math.trunc(v) : 0)
const lista = v => (Array.isArray(v) ? v : [])

/** @returns {Promise<{ id: string, nome: string, serie: string, ativa: boolean }[]>} */
export async function listarTurmas() {
  /** @type {ListaDeTurmas} */
  const turmas = await apiJson('/classes', undefined, 'Não foi possível carregar as turmas.')
  return lista(turmas)
    .filter(t => t && typeof t.id === 'string' && t.id)
    .map(t => ({
      id: t.id,
      nome: texto(t.nome) || t.id,
      serie: texto(t.serie),
      ativa: t.ativa !== false,
    }))
}

const habilidade = h => ({
  skill: texto(h?.skill),
  acertos: inteiro(h?.acertos),
  tentativas: inteiro(h?.tentativas),
})

/**
 * Painel normalizado: só os campos que a tela usa, com tipo garantido.
 * @param {unknown} bruto
 */
export function normalizarPainel(bruto) {
  const p = /** @type {Record<string, any>} */ (bruto ?? {})
  return {
    classId: texto(p.class_id),
    nome: texto(p.nome),
    janelaEmDias: inteiro(p.janela_em_dias) || 7,
    errosParaDestaque: inteiro(p.erros_seguidos_para_destaque) || 3,
    jogaram: inteiro(p.jogaram),
    naoJogaram: inteiro(p.nao_jogaram),
    habilidadesDaTurma: lista(p.habilidades_da_turma)
      .map(habilidade)
      .filter(h => h.skill),
    leituraCortada: p.leitura_cortada === true,
    // Meta semanal da escola (#151): null quando desligada.
    metaSemanalMinutos:
      Number.isInteger(p.meta_semanal_minutos) && p.meta_semanal_minutos > 0
        ? p.meta_semanal_minutos
        : null,
    alunos: lista(p.alunos)
      .filter(a => a && typeof a.aluno_id === 'string')
      .map(a => ({
        alunoId: a.aluno_id,
        nome: texto(a.nome),
        jogou: a.jogou_na_janela === true,
        tempoRespondendoMs: inteiro(a.tempo_respondendo_ms),
        tentativas: inteiro(a.tentativas),
        habilidades: lista(a.habilidades)
          .map(habilidade)
          .filter(h => h.skill),
        travadoEm: lista(a.travado_em)
          .map(t => ({ skill: texto(t?.skill), errosSeguidos: inteiro(t?.erros_seguidos) }))
          .filter(t => t.skill),
        meta: normalizarProgresso(a.meta_semanal),
      })),
  }
}

/** @param {string} classId */
export async function painelDaTurma(classId) {
  /** @type {PainelBruto} */
  const bruto = await apiJson(
    `/classes/${encodeURIComponent(classId)}/painel`,
    undefined,
    'Não foi possível carregar o painel da turma.'
  )
  return normalizarPainel(bruto)
}

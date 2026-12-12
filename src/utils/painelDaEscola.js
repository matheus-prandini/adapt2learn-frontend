// Painel da escola para a coordenação (front #244; adapt2learn#618). Regras
// puras da seção "Uso da escola" em Minha escola, testadas sem DOM. A conta
// dos números é do backend (a mesma do painel da turma); aqui só se decide
// quem vê, se monta o texto de cada célula e a seta do acerto.

import { percentual, rotuloDeAcerto } from './painelDaTurma'
import { tendencia } from './evolucaoDoAluno'

/** O recurso da seção, como em app/core/recursos_conhecidos.py. */
export const RECURSO = 'painel_da_escola'

export const AVISO_DE_LEITURA_CORTADA =
  'Os números podem estar incompletos: a escola tem mais atividade do que esta tela lê de uma vez.'

/**
 * Só a coordenação (`school_admin`) e a marca `platform_admin`, com o recurso
 * ligado na escola. Professor vê o painel da turma dele. Quem recusa de fato
 * é a API (403 ou 404).
 * @param {{ role?: string | null, platform_admin?: boolean } | null | undefined} perfil
 * @param {(nome: string, fonte: unknown) => boolean} recursoLigado
 */
export function veUsoDaEscola(perfil, recursoLigado) {
  if (!recursoLigado(RECURSO, perfil)) return false
  return perfil?.role === 'school_admin' || perfil?.platform_admin === true
}

const inteiro = v => (Number.isInteger(v) && v >= 0 ? v : 0)

/** "3 de 10", com o percentual quando há base: "3 de 10 (30%)". */
export function deTantos(parte, todo) {
  const [a, b] = [inteiro(parte), inteiro(todo)]
  const p = percentual(a, b)
  return p === null ? `${a} de ${b}` : `${a} de ${b} (${p}%)`
}

/** "45 min", "1 h 05 min". */
export function minutosLegiveis(minutos) {
  const m = inteiro(minutos)
  if (m < 60) return `${m} min`
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`
}

/**
 * Uma linha da tabela, pronta para a tela: textos e a tendência do acerto.
 * `meta` é null quando a escola não tem meta semanal.
 * @param {any} turma uma linha de `turmas` da resposta
 * @param {boolean} comMeta a escola tem meta semanal ligada
 */
export function linhaDaTurma(turma, comMeta) {
  const alunos = inteiro(turma?.alunos)
  const semana = turma?.semana ?? { acertos: 0, tentativas: 0 }
  const anterior = turma?.semana_anterior ?? { acertos: 0, tentativas: 0 }
  return {
    classId: String(turma?.class_id ?? ''),
    nome: turma?.nome || 'Turma sem nome',
    alunos,
    ativos7: deTantos(turma?.ativos_7_dias, alunos),
    ativos28: deTantos(turma?.ativos_28_dias, alunos),
    minutos: minutosLegiveis(turma?.minutos_na_semana),
    meta:
      comMeta && Number.isInteger(turma?.bateram_a_meta)
        ? deTantos(turma.bateram_a_meta, alunos)
        : null,
    acerto: rotuloDeAcerto(semana),
    tendencia: tendencia(semana, anterior),
    comTrava: inteiro(turma?.com_trava),
    semUso: inteiro(turma?.ativos_7_dias) === 0,
  }
}

/**
 * A resposta inteira, pronta para a tela. Turmas sem uso primeiro (é o que a
 * coordenação precisa ver), depois em ordem de nome.
 * @param {any} painel a resposta de GET /escola/painel
 */
export function resumoDoPainel(painel) {
  const comMeta = Number.isInteger(painel?.meta_semanal_minutos)
  const turmas = (Array.isArray(painel?.turmas) ? painel.turmas : [])
    .map(t => linhaDaTurma(t, comMeta))
    .sort((a, b) => Number(b.semUso) - Number(a.semUso) || a.nome.localeCompare(b.nome, 'pt-BR'))
  const total = painel?.total ?? {}
  const cadastrados = inteiro(total.alunos_cadastrados)
  const semUso = Array.isArray(total.turmas_sem_uso_na_semana) ? total.turmas_sem_uso_na_semana : []
  return {
    turmas,
    comMeta,
    metaMinutos: comMeta ? painel.meta_semanal_minutos : null,
    cadastrados,
    ativos7: deTantos(total.ativos_7_dias, cadastrados),
    ativos28: deTantos(total.ativos_28_dias, cadastrados),
    turmasSemUso: semUso.map(t => t?.nome || 'Turma sem nome'),
    leituraCortada: painel?.leitura_cortada === true,
  }
}

/**
 * Mensagem para o erro da leitura. 404 `recurso_desligado` não é erro de
 * tela: a seção some (devolve null).
 * @param {any} err
 */
export function mensagemDoPainel(err) {
  if (err?.status === 404) return null
  if (err?.status === 403) return 'Só a coordenação da escola vê o uso da escola.'
  return err?.message || 'Não foi possível carregar o uso da escola.'
}

// Regras do relatório do aluno (pages/Report.jsx), sem React.
import { numeroDaSessao } from './numeroDaSessao'

/**
 * O corpo de `POST /evaluate_responses` a partir da query string, ou `null`
 * quando falta a sessão.
 *
 * Sem sessão o pedido não sai: `''` volta 422 do backend (campo inteiro), e
 * `null` juntaria todas as sessões da subárea num relatório novo, com
 * diagnóstico e geração de treino. Nenhum dos dois é o relatório da sessão
 * que o aluno acabou de jogar.
 * @param {string | URLSearchParams} search
 * @returns {{ school_id: string, discipline: string, subarea: string, session_number: number } | null}
 */
export function pedidoDoRelatorio(search) {
  const params = typeof search === 'string' ? new URLSearchParams(search) : search
  const sessao = numeroDaSessao(params.get('session_number'))
  if (sessao === null) return null
  return {
    school_id: params.get('school_id') || '',
    discipline: params.get('discipline') || '',
    subarea: params.get('subarea') || '',
    session_number: sessao,
  }
}

/**
 * Segundos de resposta como número, ou `null`. O valor vem do JSON que o
 * jogo grava, sem tipo garantido: pode chegar número, texto ou nada.
 * @param {unknown} valor
 * @returns {number | null}
 */
export function segundosDeResposta(valor) {
  let n = null
  if (typeof valor === 'number') n = valor
  else if (typeof valor === 'string' && valor.trim() !== '') {
    n = Number(valor.trim().replace(',', '.'))
  }
  return n !== null && Number.isFinite(n) && n >= 0 ? n : null
}

/**
 * Tempo de uma questão para a tela: "4.2s", ou "—" quando não há tempo válido.
 * @param {unknown} valor
 */
export function tempoDaQuestao(valor) {
  const s = segundosDeResposta(valor)
  return s === null ? '—' : `${s.toFixed(1)}s`
}

/**
 * Tempo médio só das questões com tempo válido: "3.50s", ou "—" se nenhuma
 * tem. Questão sem tempo não entra na conta (nem como zero).
 * @param {Array<{ time_to_answer?: unknown }>} questoes
 */
export function tempoMedio(questoes) {
  const validos = (questoes || [])
    .map(q => segundosDeResposta(q?.time_to_answer))
    .filter(s => s !== null)
  if (validos.length === 0) return '—'
  const media = validos.reduce((a, b) => a + b, 0) / validos.length
  return `${media.toFixed(2)}s`
}

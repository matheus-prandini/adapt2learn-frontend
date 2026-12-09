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

const UMA_CASA = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

/**
 * Segundos para o aluno ler, no formato da escola (front #149): abaixo de
 * 10 s, até uma casa com vírgula ("4,5 s"); abaixo de 60 s, inteiro ("13 s");
 * a partir de 60 s, "1 min 05 s". `null` (sem tempo válido) vira "—".
 * @param {number | null} segundos
 */
export function segundosParaLer(segundos) {
  if (segundos === null || !Number.isFinite(segundos) || segundos < 0) return '—'
  if (segundos < 10) {
    const r = Math.round(segundos * 10) / 10
    if (r < 10) return `${UMA_CASA.format(r)} s`
  }
  const inteiro = Math.round(segundos)
  if (inteiro < 60) return `${inteiro} s`
  const min = Math.floor(inteiro / 60)
  const seg = String(inteiro % 60).padStart(2, '0')
  return `${min} min ${seg} s`
}

/**
 * Tempo de uma questão para a tela: "4,2 s", ou "—" quando não há tempo válido.
 * @param {unknown} valor
 */
export function tempoDaQuestao(valor) {
  return segundosParaLer(segundosDeResposta(valor))
}

/**
 * Tempo médio só das questões com tempo válido: "13 s", ou "—" se nenhuma
 * tem. Questão sem tempo não entra na conta (nem como zero).
 * @param {Array<{ time_to_answer?: unknown }>} questoes
 */
export function tempoMedio(questoes) {
  const validos = (questoes || [])
    .map(q => segundosDeResposta(q?.time_to_answer))
    .filter(s => s !== null)
  if (validos.length === 0) return '—'
  return segundosParaLer(validos.reduce((a, b) => a + b, 0) / validos.length)
}

const PORCENTAGEM = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

/**
 * O acerto para o aluno (front #149): "7 de 10", a porcentagem com vírgula
 * quando há casa ("66,7%"), a fração para o anel (0–100) e a frase que o
 * leitor de tela lê. Sem questão: "0 de 0" e "0%".
 * @param {number} acertos
 * @param {number} total
 */
export function acertosParaLer(acertos, total) {
  const t = Number.isInteger(total) && total > 0 ? total : 0
  const a = Number.isInteger(acertos) && acertos > 0 ? Math.min(acertos, t) : 0
  const valor = t > 0 ? (a / t) * 100 : 0
  const pct = Math.round(valor * 10) / 10
  return {
    texto: `${a} de ${t}`,
    porcentagem: `${PORCENTAGEM.format(pct)}%`,
    valor: pct,
    leitura: `Você acertou ${a} de ${t} ${t === 1 ? 'questão' : 'questões'}`,
  }
}

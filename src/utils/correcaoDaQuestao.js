// Regras do editor "Corrigir questão" (front #212, adapt2learn#537), fora do
// JSX para serem testadas sem DOM.
//
// Por que a trava numérica existe aqui também: os jogos de hoje declaram só
// alternativa numérica (ADR 0014 do backend). Alternativa em texto some da
// tela do aluno sem erro, e o item vira pergunta sem resposta visível. Quem
// manda é o backend (422); o front barra antes para o professor não perder o
// trabalho num ida-e-volta.

export const MAXIMO_DO_ENUNCIADO = 1000

/**
 * Normaliza como o backend (normalize_numeric_answer, adapt2learn#537): com
 * vírgula, ela é o decimal e o ponto é milhar ("1.012,50" → "1012.50"); sem
 * vírgula, o ponto é o decimal. Devolve null quando não é número ("1,2,3",
 * "doze", "+3"). O jogo mostra o valor gravado, com ponto.
 * @param {unknown} v
 * @returns {string | null}
 */
export function normalizarNumero(v) {
  let s = String(v ?? '')
    .trim()
    .replace(/^-\s+/, '-')
  if (!s) return null
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  return /^-?[0-9]+(\.[0-9]+)?$/.test(s) ? s : null
}

export function ehNumero(v) {
  return normalizarNumero(v) !== null
}

/** Valor numérico para comparar repetidas: "12" e "12,0" são a mesma alternativa. */
function valorDe(v) {
  return Number(normalizarNumero(v))
}

/**
 * Estado inicial do editor a partir do exemplo como a API o devolve. A correta
 * é a alternativa igual a `math_solution` (a mesma regra que a lista usa para
 * pintar a correta de verde); sem nenhuma igual, nenhuma vem marcada e o
 * professor escolhe.
 * @param {{ question?: unknown, alternatives?: unknown, math_solution?: unknown, math_reasoning?: unknown }} exemplo
 */
export function rascunhoDoExemplo(exemplo) {
  const e = exemplo ?? {}
  const alternativas = (Array.isArray(e.alternatives) ? e.alternatives : []).map(a =>
    a === null || a === undefined ? '' : String(a)
  )
  const solucao =
    e.math_solution === null || e.math_solution === undefined ? '' : String(e.math_solution)
  let correta = alternativas.findIndex(a => a.trim() === solucao.trim() && a.trim() !== '')
  if (correta < 0 && ehNumero(solucao)) {
    correta = alternativas.findIndex(a => ehNumero(a) && valorDe(a) === valorDe(solucao))
  }
  return {
    enunciado: typeof e.question === 'string' ? e.question : '',
    alternativas: alternativas.length ? alternativas : ['', ''],
    correta,
    explicacao: typeof e.math_reasoning === 'string' ? e.math_reasoning : '',
  }
}

/**
 * @typedef {{ enunciado: string, alternativas: string[], correta: number, explicacao: string }} Rascunho
 * @typedef {{ enunciado?: string, alternativas: (string | null)[], correta?: string, geral?: string }} Erros
 */

/**
 * Valida o rascunho. Devolve os erros por campo (mensagens para o professor)
 * e `ok` quando nada impede o envio.
 * @param {Rascunho} r
 * @returns {{ ok: boolean, erros: Erros }}
 */
export function validarRascunho(r) {
  /** @type {Erros} */
  const erros = { alternativas: r.alternativas.map(() => null) }
  const enunciado = r.enunciado.trim()
  if (!enunciado) erros.enunciado = 'Escreva o enunciado da questão.'
  else if (enunciado.length > MAXIMO_DO_ENUNCIADO)
    erros.enunciado = `O enunciado passou de ${MAXIMO_DO_ENUNCIADO} caracteres.`

  const vistos = new Map()
  r.alternativas.forEach((a, i) => {
    const limpa = String(a ?? '').trim()
    if (!limpa) {
      erros.alternativas[i] = 'Preencha esta alternativa.'
    } else if (!ehNumero(limpa)) {
      erros.alternativas[i] = 'Use só número (ex.: 12, -3 ou 3,5). Os jogos não mostram texto.'
    } else {
      const v = valorDe(limpa)
      if (vistos.has(v)) {
        erros.alternativas[i] = `Igual à alternativa ${vistos.get(v) + 1}.`
      } else {
        vistos.set(v, i)
      }
    }
  })

  if (r.alternativas.length < 2) erros.geral = 'A questão precisa de pelo menos 2 alternativas.'

  if (!(r.correta >= 0 && r.correta < r.alternativas.length))
    erros.correta = 'Marque qual alternativa é a correta.'

  const ok =
    !erros.enunciado && !erros.correta && !erros.geral && erros.alternativas.every(e => e === null)
  return { ok, erros }
}

/** Primeiro campo com erro, para o foco ir até ele ao tentar salvar. */
export function primeiroCampoComErro(erros) {
  if (erros.enunciado) return 'enunciado'
  const i = erros.alternativas.findIndex(e => e !== null)
  if (i >= 0) return `alternativa-${i}`
  if (erros.correta) return 'correta-0'
  return null
}

/**
 * Corpo do PATCH (adapt2learn#537). O número de alternativas é o do item
 * gerado: o jogo desenha as casas que o item tinha, e o backend recusa outro
 * número. Por isso o editor não adiciona nem remove alternativa.
 * @param {Rascunho} r
 */
export function corpoDaCorrecao(r) {
  return {
    question: r.enunciado.trim(),
    // Vai como o professor escreveu ("3,5"): quem normaliza e grava é o backend.
    alternatives: r.alternativas.map(a => String(a ?? '').trim()),
    correta: r.correta,
    math_reasoning: r.explicacao.trim(),
  }
}

/** Houve mudança em relação ao que veio da API? (para "Salvar" e o aviso ao fechar) */
export function mudou(original, atual) {
  return JSON.stringify(corpoDaCorrecao(original)) !== JSON.stringify(corpoDaCorrecao(atual))
}

/**
 * Mensagem do erro da API para o professor. 409 é escola com estudo (o
 * conteúdo que um braço vê não muda); 422 traz o motivo do backend.
 * @param {{ status?: number, message?: string, detail?: unknown } | null | undefined} err
 */
export function mensagemDoErro(err) {
  const status = err?.status
  // Dois 409 no backend: escola com estudo, e questão da subárea de um estudo
  // em andamento (o pool do piloto lê por subárea). O detail diz qual.
  if (status === 409 && typeof err?.detail === 'string' && err.detail.trim())
    return err.detail.trim()
  if (status === 409)
    return 'Esta escola participa de um estudo, e as questões dela não podem ser alteradas agora. Você pode excluir a questão ou manter como está.'
  if (status === 404) return 'Esta questão não existe mais. Atualize a lista.'
  if (status === 403) return 'Você não tem permissão para corrigir questões deste documento.'
  if (status === 422) {
    const d = err?.detail
    if (typeof d === 'string' && d.trim()) return d.trim()
    if (Array.isArray(d)) {
      const msgs = d.map(x => (typeof x?.msg === 'string' ? x.msg : '')).filter(Boolean)
      if (msgs.length) return `A questão foi recusada: ${msgs.join('; ')}`
    }
    return err?.message || 'A questão foi recusada. Confira as alternativas.'
  }
  return err?.message || 'Não foi possível salvar a correção. Tente de novo.'
}

/**
 * Fórmula legível no lugar do JSON cru: texto fica como está; objeto vira
 * "chave: valor" por linha; lista, um item por linha. Vazio → ''.
 * @param {unknown} f
 * @returns {string}
 */
export function formulaLegivel(f) {
  if (f === null || f === undefined) return ''
  if (typeof f === 'string') return f.trim()
  if (typeof f === 'number' || typeof f === 'boolean') return String(f)
  if (Array.isArray(f)) return f.map(formulaLegivel).filter(Boolean).join('\n')
  if (typeof f === 'object') {
    return Object.entries(f)
      .map(([k, v]) => {
        const val = formulaLegivel(v)
        return val ? `${k}: ${val}` : ''
      })
      .filter(Boolean)
      .join('\n')
  }
  return ''
}

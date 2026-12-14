// Contagem de sílabas no banco do documento (front #250, adapt2learn#640 e
// PR #648). O professor de escola sem estudo marca palavras da tabela e grava
// itens "Quantas sílabas tem SAPATO?", com alternativas numéricas e gabarito
// tirado da tabela, nunca da IA. Regras puras, testadas sem DOM.

import { normalizeContentKey } from './contentOptions'

export const RECURSO_DA_CONTAGEM = 'contagem_de_silabas'
export const MARCA_DA_CONTAGEM = 'contagem_metalinguistica'

// As grafias que o backend aceita (DISCIPLINAS em
// app/services/contagem_de_silabas.py), comparadas sem acento e sem caixa.
const DISCIPLINAS = new Set(['Língua Portuguesa', 'Português'].map(normalizeContentKey))

/** @param {unknown} disciplina */
export function ehLinguaPortuguesa(disciplina) {
  return typeof disciplina === 'string' && DISCIPLINAS.has(normalizeContentKey(disciplina))
}

/**
 * O botão aparece só com o recurso ligado no /me, em escola que não seja
 * sabidamente com estudo e em documento de Língua Portuguesa. `comEstudo`
 * null (não se sabe) deixa o botão: o 409 do backend esconde depois.
 * @param {{ recursoLigado: boolean, comEstudo: boolean | null, disciplina: unknown }} p
 */
export function mostraBotaoDaContagem({ recursoLigado, comEstudo, disciplina }) {
  return recursoLigado === true && comEstudo !== true && ehLinguaPortuguesa(disciplina)
}

/** @param {unknown} detail */
const motivoDe = detail =>
  detail && typeof detail === 'object' && typeof (/** @type {any} */ (detail).motivo) === 'string'
    ? /** @type {any} */ (detail).motivo
    : null

/**
 * Como a tela lê uma recusa do backend.
 * - `esconder`: recurso desligado (404) ou escola com estudo (409): o botão some.
 * - `recusadas`: palavras fora da tabela (422); nada foi gravado.
 * - `mensagem`: outra disciplina (422) ou qualquer outro erro.
 * @param {unknown} err
 * @returns {{ tipo: 'esconder' | 'recusadas' | 'mensagem', mensagem: string, recusadas: string[] }}
 */
export function leituraDaRecusa(err) {
  const e = /** @type {any} */ (err ?? {})
  const motivo = motivoDe(e.detail)
  const doBackend =
    typeof e.detail?.mensagem === 'string' && e.detail.mensagem.trim() ? e.detail.mensagem : null
  if (motivo === 'recurso_desligado' || motivo === 'escola_com_estudo') {
    return { tipo: 'esconder', mensagem: '', recusadas: [] }
  }
  if (motivo === 'palavra_fora_da_tabela') {
    const recusadas = Array.isArray(e.detail.recusadas)
      ? e.detail.recusadas.filter(p => typeof p === 'string' && p)
      : []
    return {
      tipo: 'recusadas',
      mensagem:
        doBackend ??
        'Algumas palavras não estão na tabela de sílabas. Nada foi gravado: tire ou troque as palavras recusadas.',
      recusadas,
    }
  }
  if (motivo === 'outra_disciplina') {
    return {
      tipo: 'mensagem',
      mensagem: doBackend ?? 'A contagem de sílabas é só para documento de Língua Portuguesa.',
      recusadas: [],
    }
  }
  return {
    tipo: 'mensagem',
    mensagem: 'Não foi possível gravar a contagem de sílabas. Tente de novo.',
    recusadas: [],
  }
}

/**
 * Lista de palavras do GET normalizada: só texto, sem repetição, e teto
 * inteiro positivo (30 quando vier estranho, o teto de hoje no backend).
 * @param {unknown} bruta
 */
export function normalizarPalavras(bruta) {
  const b = /** @type {any} */ (bruta ?? {})
  const vistas = new Set()
  const palavras = (Array.isArray(b.palavras) ? b.palavras : []).filter(p => {
    if (typeof p !== 'string' || !p.trim() || vistas.has(p)) return false
    vistas.add(p)
    return true
  })
  const teto = Number.isInteger(b.teto) && b.teto > 0 ? b.teto : 30
  return { palavras, teto }
}

/**
 * Marca ou desmarca uma palavra sem passar do teto.
 * @param {string[]} marcadas
 * @param {string} palavra
 * @param {number} teto
 */
export function alternarPalavra(marcadas, palavra, teto) {
  if (marcadas.includes(palavra)) return marcadas.filter(p => p !== palavra)
  if (marcadas.length >= teto) return marcadas
  return [...marcadas, palavra]
}

/**
 * A frase depois de gravar.
 * @param {{ criadas?: unknown, ja_existiam?: unknown }} r
 */
export function resumoDaGravacao(r) {
  const n = v => (Number.isInteger(v) && v >= 0 ? v : 0)
  const criadas = n(r?.criadas)
  const jaExistiam = n(r?.ja_existiam)
  const partes = []
  if (criadas)
    partes.push(criadas === 1 ? '1 item novo gravado' : `${criadas} itens novos gravados`)
  if (jaExistiam) {
    partes.push(
      jaExistiam === 1
        ? '1 palavra já tinha item neste documento'
        : `${jaExistiam} palavras já tinham item neste documento`
    )
  }
  return partes.length ? `${partes.join('; ')}.` : 'Nenhum item novo.'
}

/** @param {{ marca?: unknown } | null | undefined} exemplo */
export const ehItemDaContagem = exemplo => exemplo?.marca === MARCA_DA_CONTAGEM

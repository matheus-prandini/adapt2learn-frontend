import { apiJson, jsonBody } from './httpClient'
import { normalizarPalavras } from '../utils/contagemDeSilabas'

/**
 * Contagem de sílabas (adapt2learn#640, PR #648; front #250). Só a área de
 * criação, lazy, importa este módulo. O erro sobe como ApiError com `detail`
 * preservado ({motivo, mensagem, recusadas?}); quem lê é leituraDaRecusa.
 *
 * @typedef {import('../types/contrato').RespostaDe<'/api/contagem-de-silabas/palavras'>} PalavrasBrutas
 * @typedef {import('../types/contrato').CorpoDe<'/api/documents/{doc_id}/contagem-de-silabas', 'POST'>} PedidoDeContagem
 * @typedef {import('../types/contrato').RespostaDe<'/api/documents/{doc_id}/contagem-de-silabas', 'POST'>} ContagemGravada
 */

export async function palavrasDaContagem() {
  /** @type {PalavrasBrutas} */
  const r = await apiJson(
    '/contagem-de-silabas/palavras',
    undefined,
    'Não foi possível carregar as palavras da contagem de sílabas.'
  )
  return normalizarPalavras(r)
}

/**
 * @param {string} docId
 * @param {string[]} palavras
 */
export async function gravarContagem(docId, palavras) {
  /** @type {PedidoDeContagem} */
  const corpo = { palavras }
  /** @type {ContagemGravada} */
  const r = await apiJson(
    `/documents/${encodeURIComponent(docId)}/contagem-de-silabas`,
    { method: 'POST', ...jsonBody(corpo) },
    'Não foi possível gravar a contagem de sílabas.'
  )
  return r
}

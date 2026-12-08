import { apiJson } from './httpClient'
import { normalizarOferta, SEM_RESTRICAO } from '../utils/contentOptions'

/**
 * Oferta da escola do token (adapt2learn#291). Sem parâmetro: a escola vem do
 * token. Nunca rejeita: rota fora do ar (404 com backend antigo, 5xx) vira
 * SEM_RESTRICAO, para o aluno ver tudo em vez de uma lista vazia.
 *
 * @typedef {import('../types/contrato').RespostaDe<'/api/escola/oferta'>} OfertaBruta
 */
export async function lerOfertaDaEscola() {
  try {
    /** @type {OfertaBruta} */
    const bruta = await apiJson('/escola/oferta', undefined, 'Não foi possível ler a oferta.')
    return normalizarOferta(bruta)
  } catch (err) {
    console.warn('Oferta da escola indisponível; seguindo sem restrição.', err?.status)
    return SEM_RESTRICAO
  }
}

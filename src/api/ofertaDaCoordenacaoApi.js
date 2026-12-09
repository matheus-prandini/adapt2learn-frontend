import { apiJson } from './httpClient'
import { normalizarOfertaConfigurada, ofertaParaGravar } from '../utils/ofertaDaCoordenacao'

/**
 * A oferta da escola do token vista e gravada pela coordenação (front #145,
 * adapt2learn#363). Só a tela lazy de Minha escola importa.
 *
 * Diferente de `lerOfertaDaEscola` (ofertaDaEscolaApi.js), que é a do aluno e
 * nunca rejeita: aqui o erro sobe, porque a coordenação precisa saber que não
 * leu nem gravou.
 *
 * @typedef {import('../types/contrato').RespostaDe<'/api/escola/oferta/configurada'>} OfertaConfiguradaBruta
 * @typedef {import('../types/contrato').CorpoDe<'/api/escola/oferta', 'PUT'>} PedidoDeOferta
 */

/** @returns {Promise<ReturnType<typeof normalizarOfertaConfigurada>>} */
export async function lerOfertaConfigurada() {
  /** @type {OfertaConfiguradaBruta} */
  const bruta = await apiJson(
    '/escola/oferta/configurada',
    undefined,
    'Não foi possível ler o que os alunos veem.'
  )
  return normalizarOfertaConfigurada(bruta)
}

/**
 * @param {import('../utils/ofertaDaCoordenacao').SelecaoDaOferta} selecao
 * @returns {Promise<ReturnType<typeof normalizarOfertaConfigurada>>}
 */
export async function gravarOferta(selecao) {
  /** @type {PedidoDeOferta} */
  const corpo = ofertaParaGravar(selecao)
  /** @type {OfertaConfiguradaBruta} */
  const bruta = await apiJson(
    '/escola/oferta',
    { method: 'PUT', body: JSON.stringify(corpo) },
    'Não foi possível gravar o que os alunos veem.'
  )
  return normalizarOfertaConfigurada(bruta)
}

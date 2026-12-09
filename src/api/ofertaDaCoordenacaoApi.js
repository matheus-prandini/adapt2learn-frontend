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
 * FORMA PROPOSTA na adapt2learn#363, ainda fora do contrato: quando a rota
 * entrar, trocar pelos tipos `RespostaDe`/`CorpoDe` e ajustar os caminhos.
 */

/** @returns {Promise<ReturnType<typeof normalizarOfertaConfigurada>>} */
export async function lerOfertaConfigurada() {
  const bruta = await apiJson(
    // @ts-ignore rota da adapt2learn#363, ainda fora do contrato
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
  const corpo = ofertaParaGravar(selecao)
  const bruta = await apiJson(
    // @ts-ignore rota da adapt2learn#363, ainda fora do contrato
    '/escola/oferta',
    { method: 'PUT', body: JSON.stringify(corpo) },
    'Não foi possível gravar o que os alunos veem.'
  )
  return normalizarOfertaConfigurada(bruta)
}

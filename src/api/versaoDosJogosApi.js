import { apiJson } from './httpClient'
import { escolhaParaGravar, normalizarJogosDaEscola } from '../utils/versaoDosJogos'

/**
 * A versão de cada jogo na escola do token (front #145, parte B;
 * adapt2learn#184 passo 5 e #363). Só a tela lazy de Minha escola importa. O
 * erro sobe: a coordenação precisa saber que não leu nem gravou.
 *
 * @typedef {import('../types/contrato').RespostaDe<'/api/escola/jogos'>} JogosDaEscolaBruta
 * @typedef {import('../types/contrato').CorpoDe<'/api/escola/jogos/{game_id}', 'PUT'>} PedidoDeVersao
 * @typedef {import('../types/contrato').RespostaDe<'/api/escola/jogos/{game_id}', 'PUT'>} VersaoGravadaBruta
 */

/** @returns {Promise<ReturnType<typeof normalizarJogosDaEscola>>} */
export async function lerJogosDaEscola() {
  /** @type {JogosDaEscolaBruta} */
  const bruta = await apiJson(
    '/escola/jogos',
    undefined,
    'Não foi possível ler a versão dos jogos da escola.'
  )
  return normalizarJogosDaEscola(bruta)
}

/**
 * @param {string} gameId
 * @param {{ versao: string | null, ativo: boolean }} escolha
 * @returns {Promise<{ versao: string | null, ativo: boolean }>}
 */
export async function gravarVersaoDoJogo(gameId, escolha) {
  /** @type {PedidoDeVersao} */
  const corpo = escolhaParaGravar(escolha)
  /** @type {VersaoGravadaBruta} */
  const bruta = await apiJson(
    `/escola/jogos/${encodeURIComponent(gameId)}`,
    { method: 'PUT', body: JSON.stringify(corpo) },
    'Não foi possível gravar a versão do jogo.'
  )
  return escolhaParaGravar({ versao: bruta?.versao ?? null, ativo: bruta?.ativo !== false })
}

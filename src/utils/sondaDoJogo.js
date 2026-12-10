import { caminhoDoJogoValido } from './urlDoJogo'

/**
 * Sonda se uma pasta de jogo responde, antes de o aluno navegar para ela
 * (#184 passo 4). Não é chamada à API: é um HEAD no próprio domínio, no
 * caminho que a serveGame serve, então não passa pelo httpClient e não leva
 * token. Prazo curto: na dúvida, `false`, e quem chama recua para o apelido.
 *
 * @param {string} url caminho no mesmo domínio, ex.: `/games/<id>/<versao>/`
 * @param {{ prazoMs?: number, buscar?: typeof fetch }} [opcoes]
 * @returns {Promise<boolean>}
 */
export async function pastaDoJogoResponde(url, { prazoMs = 3000, buscar = globalThis.fetch } = {}) {
  if (typeof url !== 'string' || !url.startsWith('/games/') || url.startsWith('//')) return false
  const controle = new AbortController()
  const prazo = setTimeout(() => controle.abort(), prazoMs)
  try {
    const res = await buscar(url, {
      method: 'HEAD',
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'manual',
      signal: controle.signal,
    })
    return res.ok
  } catch {
    return false
  } finally {
    clearTimeout(prazo)
  }
}

/**
 * O `parametros_lidos` do `game.json` da versão que vai abrir (ADR 0016 do
 * backend, passo 2, front #204). Mesma origem, servido pela serveGame, sem
 * token e com o mesmo prazo da sonda. Nunca rejeita: sem manifesto, JSON
 * inválido, sem o campo, erro ou prazo estourado → `null`, e o jogo recebe os
 * seis parâmetros, como antes. Não valida o manifesto inteiro contra o
 * esquema (isso é do deploy_game): só lê o campo.
 *
 * @param {string} caminho `games/<id>[/<versao>]`, já escolhido por caminhoParaAbrir
 * @param {{ prazoMs?: number, buscar?: typeof fetch }} [opcoes]
 * @returns {Promise<unknown>} o valor de `parametros_lidos`, ou `null`
 */
export async function parametrosLidosDoJogo(
  caminho,
  { prazoMs = 3000, buscar = globalThis.fetch } = {}
) {
  if (!caminhoDoJogoValido(caminho)) return null
  const url = `/${caminho.replace(/\/+$/, '')}/game.json`
  const controle = new AbortController()
  const prazo = setTimeout(() => controle.abort(), prazoMs)
  try {
    const res = await buscar(url, {
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'manual',
      signal: controle.signal,
    })
    if (!res.ok) return null
    const manifesto = await res.json()
    if (!manifesto || typeof manifesto !== 'object' || Array.isArray(manifesto)) return null
    return manifesto.parametros_lidos ?? null
  } catch {
    return null
  } finally {
    clearTimeout(prazo)
  }
}

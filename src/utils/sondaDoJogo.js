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

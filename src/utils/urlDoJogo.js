/**
 * URL de abertura de um jogo, a partir do caminho dele e dos parâmetros da
 * query string. Só aceita caminho dentro de `games/`, que é onde o Hosting
 * serve os bundles (rewrite `/games/**`) e o formato que o backend grava
 * (`games/<id>`). Fora disso devolve `null`, e quem chama não navega.
 *
 * Os nomes dos parâmetros não mudam aqui: eles são o contrato com os bundles
 * externos.
 */

const SEGMENTO = /^[A-Za-z0-9_.-]+$/

/** `true` só para `games/<segmento>[/<segmento>…]`, sem `.` nem `..` como segmento. */
export function caminhoDoJogoValido(caminho) {
  if (typeof caminho !== 'string') return false
  const partes = caminho.replace(/\/+$/, '').split('/')
  if (partes.length < 2 || partes[0] !== 'games') return false
  return partes.slice(1).every(p => SEGMENTO.test(p) && p !== '.' && p !== '..')
}

/**
 * @param {unknown} caminho
 * @param {Record<string, string | number>} parametros
 * @returns {string | null} `null` quando o caminho não é um jogo: quem chama não navega.
 */
export function urlDoJogo(caminho, parametros) {
  if (!caminhoDoJogoValido(caminho)) return null
  const limpo = /** @type {string} */ (caminho).replace(/\/+$/, '')
  const qs = new URLSearchParams(
    Object.fromEntries(Object.entries(parametros).map(([k, v]) => [k, String(v ?? '')]))
  ).toString()
  return `/${limpo}/?${qs}`
}

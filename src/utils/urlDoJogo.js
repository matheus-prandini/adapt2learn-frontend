/**
 * URL de abertura de um jogo, a partir do caminho dele e dos parâmetros da
 * query string.
 *
 * O jogo é aberto por navegação completa (`window.location.href`), e o caminho
 * chega por dois lados: do catálogo da API (`game.path`, em GameSelect) e da
 * query string da própria SPA (`game_path`, em Warmup), que qualquer link pode
 * preencher. Um caminho que comece com `/` ou `\` vira URL relativa ao
 * protocolo (`//outro-dominio`) e tiraria o aluno da plataforma levando
 * `user_id` e `school_id` na URL. Por isso só passa caminho dentro de
 * `games/`, que é onde o Hosting serve os bundles (rewrite `/games/**`) e o
 * formato que o backend grava (`games/<id>`).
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

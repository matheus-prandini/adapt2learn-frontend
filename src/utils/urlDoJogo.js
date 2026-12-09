/**
 * URL de abertura de um jogo, a partir do caminho dele e dos parâmetros da
 * query string. Só aceita caminho dentro de `games/`, que é onde o Hosting
 * serve os bundles (rewrite `/games/**`) e o formato que o backend grava
 * (`games/<id>`). Fora disso devolve `null`, e quem chama não navega.
 *
 * Os nomes dos parâmetros não mudam aqui: eles são o contrato com os bundles
 * externos.
 */

/**
 * Os seis parâmetros que o jogo recebe na query string, nesta ordem. É o
 * contrato com os bundles externos (CLAUDE.md, "Contrato com os jogos"):
 * nada além deles vai para o jogo, nem detalhe interno da plataforma como o
 * caminho do bundle.
 */
export const PARAMETROS_DO_JOGO = Object.freeze([
  'user_id',
  'school_id',
  'game_id',
  'discipline',
  'subarea',
  'session_number',
])

/**
 * Só os seis parâmetros do contrato, na ordem do contrato; qualquer outra
 * chave é descartada. Valor ausente vira texto vazio, como já acontecia.
 * @param {Record<string, unknown>} origem
 * @returns {Record<string, string>}
 */
export function parametrosDoJogo(origem) {
  const o = origem ?? {}
  return Object.fromEntries(PARAMETROS_DO_JOGO.map(k => [k, String(o[k] ?? '')]))
}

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

/**
 * Qual caminho abrir (ADR 0009 do backend, #184 passo 4). `GET /games` traz o
 * `caminho` versionado, resolvido pela escola do token (`games/<id>/<versao>`),
 * e o `path` de sempre (o apelido `games/<id>`).
 *
 * Usa o `caminho` quando ele é válido e a sonda confirma que a versão está
 * publicada; senão, recua para o `path`. O recuo cobre o jogo sem versão
 * (`caminho: null`), backend antigo sem o campo e versão ainda não copiada
 * para a pasta própria. Nada disso deixa o aluno sem jogo.
 *
 * @param {{ caminho?: unknown, path?: unknown } | null | undefined} jogo
 * @param {(url: string) => Promise<boolean>} sonda diz se a URL responde
 * @returns {Promise<string | null>} `null` quando nenhum dos dois é um jogo
 */
export async function caminhoParaAbrir(jogo, sonda) {
  const recuo = caminhoDoJogoValido(jogo?.path) ? /** @type {string} */ (jogo.path) : null
  const caminho = jogo?.caminho
  if (!caminhoDoJogoValido(caminho)) return recuo
  if (caminho === recuo) return caminho
  const url = `/${/** @type {string} */ (caminho).replace(/\/+$/, '')}/`
  const publicado = await Promise.resolve()
    .then(() => sonda(url))
    .then(
      r => r === true,
      () => false
    )
  return publicado ? /** @type {string} */ (caminho) : (recuo ?? null)
}

/**
 * Para onde o início da sessão leva o aluno (GameSelect). Com aquecimento, a
 * tela `/warmup` recebe os seis parâmetros e mais o `game_path`, que só ela
 * usa. Sem aquecimento, o jogo recebe só os seis (front #103). `url` é `null`
 * quando o caminho não é um jogo: quem chama não navega.
 *
 * @param {{ caminho: unknown, parametros: Record<string, unknown>, comAquecimento: boolean }} pedido
 * @returns {{ para: 'aquecimento' | 'jogo', url: string | null }}
 */
export function aberturaDoJogo({ caminho, parametros, comAquecimento }) {
  const seis = parametrosDoJogo(parametros)
  if (comAquecimento) {
    const qs = new URLSearchParams({ ...seis, game_path: String(caminho ?? '') })
    return { para: 'aquecimento', url: `/warmup?${qs}` }
  }
  return { para: 'jogo', url: urlDoJogo(caminho, seis) }
}

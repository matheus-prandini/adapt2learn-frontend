// Regras do E2E da homologação (front #82), fora do Playwright para serem
// testadas pelo vitest sem rede.

/** Parâmetros que os bundles externos leem da query string. Não renomear. */
export const PARAMETROS_DO_JOGO = Object.freeze([
  'user_id',
  'school_id',
  'game_id',
  'discipline',
  'subarea',
  'session_number',
])

/**
 * Confere a URL em que o jogo abriu: caminho dentro de /games/<id>/ e os seis
 * parâmetros preenchidos. Devolve a lista de problemas (vazia = ok). Nunca
 * devolve o valor de um parâmetro: o log do CI é público.
 * @param {string} url
 * @param {string} jogoId
 */
export function problemasDaUrlDoJogo(url, jogoId) {
  let u
  try {
    u = new URL(url)
  } catch {
    return ['a URL do jogo não é válida']
  }
  const problemas = []
  if (!u.pathname.startsWith(`/games/${jogoId}/`)) {
    problemas.push('o caminho não está em /games/<id do jogo>/')
  }
  for (const p of PARAMETROS_DO_JOGO) {
    if (!(u.searchParams.get(p) ?? '').trim()) problemas.push(`parâmetro ${p} vazio ou ausente`)
  }
  if (u.searchParams.get('game_id') && u.searchParams.get('game_id') !== jogoId) {
    problemas.push('game_id da query não é o jogo escolhido')
  }
  return problemas
}

const NUMERO = /^-?\d+([.,]\d+)?$/

/** Mesma régua da semente do backend: "12", "-3", "2,5" e 0.75 são; "doze" não. */
export function alternativaNumerica(valor) {
  if (typeof valor === 'boolean') return false
  if (typeof valor === 'number') return Number.isFinite(valor)
  return typeof valor === 'string' && NUMERO.test(valor.trim())
}

/**
 * Todas as alternativas que aparecem em qualquer lugar de um JSON (chave
 * `alternatives` ou `alternativas`), para conferir que são numéricas.
 * @param {unknown} json
 * @returns {unknown[]}
 */
export function alternativasNoJson(json) {
  const achadas = []
  const visitar = v => {
    if (Array.isArray(v)) return v.forEach(visitar)
    if (v && typeof v === 'object') {
      for (const [k, filho] of Object.entries(v)) {
        if ((k === 'alternatives' || k === 'alternativas') && Array.isArray(filho)) {
          achadas.push(...filho)
        } else visitar(filho)
      }
    }
  }
  visitar(json)
  return achadas
}

/**
 * O jogo do fluxo do aluno, a partir de `GET /api/games`. Precisa de id
 * alfanumérico, que é o que a serveGame aceita (o jogo da semente tem hífen e
 * daria 404). Com `preferido`, só ele; sem, o primeiro que serve.
 * @param {unknown} lista
 * @param {string} [preferido]
 * @returns {{ id: string, nome: string } | null}
 */
export function jogoParaOFluxo(lista, preferido) {
  const jogos = (Array.isArray(lista) ? lista : [])
    .map(g => ({ id: String(g?.id ?? g?._id ?? ''), nome: String(g?.name ?? ''), path: g?.path }))
    .filter(g => /^[A-Za-z0-9]{1,64}$/.test(g.id) && g.nome && typeof g.path === 'string')
  const escolhido = preferido ? jogos.find(g => g.id === preferido) : jogos[0]
  return escolhido ? { id: escolhido.id, nome: escolhido.nome } : null
}

const QUEM_ENTRA = new Set(['aluno', 'professor'])
const PARECE_EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g
const LIMITE_DO_TEXTO = 200

/**
 * Mensagem de erro quando o login do E2E para no alerta da tela (front #110).
 * O log do CI é público: sai só o papel ("aluno" ou "professor") e o texto do
 * alerta. Por garantia, o texto perde qualquer coisa com cara de e-mail, os
 * valores da própria conta (se a tela um dia os repetir) e o que passar de
 * 200 caracteres.
 * @param {string} quem
 * @param {unknown} textoDoAlerta
 * @param {{ email?: string, senha?: string }} [conta] só para apagar do texto
 */
export function motivoDoLoginQueFalhou(quem, textoDoAlerta, conta = {}) {
  const papel = QUEM_ENTRA.has(quem) ? quem : 'conta'
  let texto = typeof textoDoAlerta === 'string' ? textoDoAlerta : ''
  for (const segredo of [conta.senha, conta.email]) {
    if (typeof segredo === 'string' && segredo) texto = texto.split(segredo).join('[oculto]')
  }
  texto = texto.replace(PARECE_EMAIL, '[e-mail]').replace(/\s+/g, ' ').trim()
  if (texto.length > LIMITE_DO_TEXTO) texto = `${texto.slice(0, LIMITE_DO_TEXTO)}…`
  return `login de ${papel} falhou: ${texto || '(alerta sem texto)'}`
}

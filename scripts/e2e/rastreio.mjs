// O rótulo de rastreio do custo de IA que o E2E manda em cada pedido à API
// (fe#263, adapt2learn#687): cenario=e2e, rodada = id do run, etapa = nome do
// teste. O backend aceita só [a-z0-9._:=; -], até 200 caracteres, e recusa
// pedaço com cara de identificador (20+ alfanuméricos seguidos): este módulo
// limpa o que monta, para o rótulo nunca virar "invalido".

export const HEADER_DO_RASTREIO = 'x-a2l-rastreio'

/** Um valor no alfabeto do rastreio: minúsculas, dígitos, ponto, dois-pontos, hífen. */
export function pedacoDoRotulo(texto, teto = 80) {
  const limpo = String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._:-]+/g, '-')
    // Corta qualquer sequência de 20+ alfanuméricos: o backend a lê como id.
    .replace(/[a-z0-9]{19}(?=[a-z0-9])/g, m => `${m}-`)
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return limpo.slice(0, teto).replace(/-$/, '') || '-'
}

/**
 * O header de um teste.
 * @param {string[]} titulos o caminho do teste (describe › teste)
 * @param {string | undefined} runId GITHUB_RUN_ID; fora do CI, "local"
 */
export function rotuloDoTeste(titulos, runId) {
  const rodada = /^\d{1,19}$/.test(String(runId ?? '')) ? String(runId) : 'local'
  const etapa = pedacoDoRotulo(titulos.filter(Boolean).join('.'), 120)
  return `cenario=e2e; rodada=${rodada}; etapa=${etapa}`
}

/** Se a URL é de um pedido à API da plataforma (e não ao Firebase, ao jogo ou ao bundle). */
export function ehPedidoDaApi(url) {
  try {
    return new URL(url).pathname.startsWith('/api/')
  } catch {
    return false
  }
}

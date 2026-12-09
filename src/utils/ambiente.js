// Faixa de ambiente e versão do build (front #154). A homologação mostra no
// topo "Homologação · dado sintético · versão abc1234 · 09/12 13:17"; a
// produção não mostra nada, só deixa a versão no <meta name="version"> e num
// console.info. A decisão vem de VITE_AMBIENTE, que só o
// deploy_homologacao.yml define (src/workflows.test.js confere), nunca da URL.

/** @param {unknown} ambiente valor de import.meta.env.VITE_AMBIENTE */
export function mostrarFaixa(ambiente) {
  return ambiente === 'homologacao'
}

/**
 * O que vai no <meta name="version"> e no console.info: "abc1234 2026-12-09T16:17:00Z".
 * @param {{ versao?: unknown, buildEm?: unknown }} build
 */
export function linhaDaVersao({ versao, buildEm } = {}) {
  const v = typeof versao === 'string' && versao ? versao : 'desconhecida'
  return typeof buildEm === 'string' && buildEm ? `${v} ${buildEm}` : v
}

// Telas de admin que só abrem para quem tem a marca `platform_admin`: o plano
// de controle do estudo (backend #189) e o piloto de personalização (#190).
// O `/me` não devolve a marca, então a tela descobre pela resposta da carga:
// 403 quer dizer "não é você quem opera isto", não erro. Quem recusa de fato
// é a API.

/**
 * @param {{ erro?: { status?: number, message?: string } | null }} [entrada]
 * @param {string} [mensagemPadrao] usada quando o erro não traz mensagem
 * @returns {{ tipo: 'ok' } | { tipo: 'sem-permissao' } | { tipo: 'erro', mensagem: string }}
 */
export function estadoDeAcesso({ erro } = {}, mensagemPadrao = 'Falha ao carregar.') {
  if (!erro) return { tipo: 'ok' }
  if (erro.status === 403) return { tipo: 'sem-permissao' }
  return { tipo: 'erro', mensagem: erro.message || mensagemPadrao }
}

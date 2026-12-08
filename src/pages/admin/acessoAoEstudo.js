// O plano de controle do estudo (participantes, ondas, auditoria, config,
// pré-cálculo, alocação e régua) é só de quem tem a marca `platform_admin`
// (backend #182/#189). O `/me` não devolve a marca, então a aba descobre
// pela resposta da carga: 403 quer dizer "não é você quem opera o estudo",
// não erro. Quem recusa de fato é a API.

/**
 * @param {{ erro?: { status?: number, message?: string } | null }} [entrada]
 * @returns {{ tipo: 'ok' } | { tipo: 'sem-permissao' } | { tipo: 'erro', mensagem: string }}
 */
export function estadoDoPlanoDeControle({ erro } = {}) {
  if (!erro) return { tipo: 'ok' }
  if (erro.status === 403) return { tipo: 'sem-permissao' }
  return { tipo: 'erro', mensagem: erro.message || 'Falha ao carregar o plano de controle.' }
}

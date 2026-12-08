// Quem altera o catálogo de jogos (adapt2learn#180 e #184).
//
// O catálogo é um só para todas as escolas, e as rotas que o alteram (criar,
// editar, apagar, ícone, deploy, ativar versão) só abrem para quem tem a marca
// `platform_admin`. O `/me` não devolve a marca, então a tela pergunta a uma
// rota que só abre para ela (ver `sondarMarcaDePlataforma` em api/papeis.js):
// 200 é "tem", 403 é "não tem". Quem recusa de fato continua sendo a API; isto
// só evita mostrar ao professor um botão que termina em 403.
//
// Na dúvida (sonda em andamento ou falhou), a tela não mostra os botões.

export const AVISO_CATALOGO =
  'O catálogo de jogos é o mesmo para todas as escolas. Para cadastrar, mudar ou publicar um jogo, peça à equipe da plataforma.'

export const AVISO_SONDA_FALHOU =
  'Não foi possível confirmar se esta conta altera o catálogo de jogos. Recarregue a página para tentar de novo.'

/**
 * @typedef {'sim' | 'nao' | 'erro' | null} Marca  null enquanto a sonda roda
 */

/**
 * Resultado da sonda para o estado da marca.
 * @param {{ ok?: boolean, erro?: { status?: number } | null }} r
 * @returns {Exclude<Marca, null>}
 */
export function marcaPelaSonda({ ok, erro } = {}) {
  if (erro) return erro.status === 403 ? 'nao' : 'erro'
  return ok ? 'sim' : 'erro'
}

/**
 * @param {Marca} marca
 * @returns {{ podeAlterar: boolean, carregando: boolean, aviso: string | null }}
 */
export function acessoAoCatalogo(marca) {
  if (marca === 'sim') return { podeAlterar: true, carregando: false, aviso: null }
  if (marca === 'nao') return { podeAlterar: false, carregando: false, aviso: AVISO_CATALOGO }
  if (marca === 'erro') return { podeAlterar: false, carregando: false, aviso: AVISO_SONDA_FALHOU }
  return { podeAlterar: false, carregando: true, aviso: null }
}

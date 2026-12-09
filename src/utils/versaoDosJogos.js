// Regras da seção "Versão de cada jogo" em Minha escola (front #145, parte B;
// adapt2learn#184 passo 5 e #363). Fora do componente para serem testadas sem
// DOM. A escola escolhe, por jogo, a versão padrão da plataforma (`versao:
// null`) ou uma versão publicada, e se o jogo fica ativo para os alunos.

export const FRASE_DO_ESTUDO_NAS_VERSOES =
  'Esta escola participa de um estudo: a versão dos jogos é definida pela equipe da pesquisa.'

const VERSAO = /^\d{14}$/
const DATA_E_HORA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

/**
 * Rótulo de uma versão: a data em que foi publicada, no horário de Brasília.
 * Sem data de publicação, a data do próprio número da versão (AAAAMMDD…).
 * @param {string} versao
 * @param {string | null | undefined} [publicadaEm]
 */
export function rotuloDaVersao(versao, publicadaEm) {
  const quando = typeof publicadaEm === 'string' ? new Date(publicadaEm) : null
  if (quando && !Number.isNaN(quando.getTime())) {
    return `Versão de ${DATA_E_HORA.format(quando).replace(',', '')}`
  }
  if (VERSAO.test(versao)) {
    return `Versão de ${versao.slice(6, 8)}/${versao.slice(4, 6)}/${versao.slice(0, 4)}`
  }
  return `Versão ${versao}`
}

/**
 * Lê a resposta de GET /escola/jogos. Jogo sem id some; versão fora do
 * formato some; versões da mais nova para a mais velha, sem repetir.
 * @param {unknown} bruta
 * @returns {{ comEstudo: boolean, jogos: JogoDaSecao[] }}
 *
 * @typedef {{ gameId: string, nome: string, ativo: boolean, versao: string | null,
 *   versaoPadrao: string | null, versoes: { versao: string, publicadaEm: string | null }[] }} JogoDaSecao
 */
export function normalizarJogosDaEscola(bruta) {
  const o = /** @type {Record<string, any>} */ (bruta ?? {})
  const lista = Array.isArray(o.jogos) ? o.jogos : []
  const jogos = []
  for (const j of lista) {
    const gameId = typeof j?.game_id === 'string' ? j.game_id : ''
    if (!gameId) continue
    const vistas = new Set()
    const versoes = []
    for (const v of Array.isArray(j.versoes) ? j.versoes : []) {
      const versao = typeof v?.versao === 'string' ? v.versao : ''
      if (!VERSAO.test(versao) || vistas.has(versao)) continue
      vistas.add(versao)
      versoes.push({
        versao,
        publicadaEm: typeof v.publicada_em === 'string' ? v.publicada_em : null,
      })
    }
    versoes.sort((a, b) => (a.versao < b.versao ? 1 : a.versao > b.versao ? -1 : 0))
    jogos.push({
      gameId,
      nome: typeof j.nome === 'string' && j.nome.trim() ? j.nome.trim() : gameId,
      ativo: j.ativo !== false,
      versao: typeof j.versao === 'string' && VERSAO.test(j.versao) ? j.versao : null,
      versaoPadrao: typeof j.versao_padrao === 'string' && j.versao_padrao ? j.versao_padrao : null,
      versoes,
    })
  }
  jogos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  return { comEstudo: o.com_estudo === true, jogos }
}

/**
 * As opções do seletor de versão: a padrão (valor '') primeiro, depois as
 * publicadas. A escolhida que não está mais na lista continua como opção, para
 * a tela não mostrar outra coisa no lugar.
 * @param {JogoDaSecao} jogo
 * @returns {{ valor: string, rotulo: string }[]}
 */
export function opcoesDeVersao(jogo) {
  const padrao = jogo.versaoPadrao
    ? `Padrão da plataforma (${rotuloDaVersao(jogo.versaoPadrao).replace(/^Versão de /, 'versão de ')})`
    : 'Padrão da plataforma'
  const opcoes = [{ valor: '', rotulo: padrao }]
  for (const v of jogo.versoes)
    opcoes.push({ valor: v.versao, rotulo: rotuloDaVersao(v.versao, v.publicadaEm) })
  if (jogo.versao && !jogo.versoes.some(v => v.versao === jogo.versao)) {
    opcoes.push({ valor: jogo.versao, rotulo: rotuloDaVersao(jogo.versao) })
  }
  return opcoes
}

/**
 * O corpo do PUT /escola/jogos/{game_id}: as duas chaves, sempre.
 * @param {{ versao: string | null, ativo: boolean }} escolha
 */
export function escolhaParaGravar({ versao, ativo }) {
  return { versao: versao && VERSAO.test(versao) ? versao : null, ativo: ativo === true }
}

/** `true` quando a escolha difere do que está gravado. */
export function mudouOJogo(gravado, escolha) {
  const a = escolhaParaGravar(gravado)
  const b = escolhaParaGravar(escolha)
  return a.versao !== b.versao || a.ativo !== b.ativo
}

/**
 * Recusa desligar o último jogo ativo: os alunos ficariam sem nada para jogar.
 * @param {JogoDaSecao[]} jogos
 * @param {string} gameId
 * @param {{ ativo: boolean }} escolha
 * @returns {string | null}
 */
export function problemaDaEscolha(jogos, gameId, escolha) {
  if (escolha.ativo) return null
  const outrosAtivos = jogos.filter(j => j.gameId !== gameId && j.ativo)
  if (outrosAtivos.length === 0) {
    return 'Este é o único jogo ativo: desligá-lo deixaria os alunos sem nada para jogar.'
  }
  return null
}

/**
 * O que muda para os alunos, em linguagem simples, para a confirmação.
 * @param {JogoDaSecao} jogo
 * @param {{ versao: string | null, ativo: boolean }} escolha
 */
export function fraseDaEscolha(jogo, escolha) {
  const { versao, ativo } = escolhaParaGravar(escolha)
  if (!ativo) return `${jogo.nome} deixa de aparecer para os alunos da escola.`
  const qual = versao
    ? rotuloDaVersao(versao, jogo.versoes.find(v => v.versao === versao)?.publicadaEm).replace(
        /^Versão/,
        'a versão'
      )
    : 'a versão padrão da plataforma'
  const volta = !jogo.ativo ? ' O jogo volta a aparecer para eles.' : ''
  return `Os alunos da escola vão abrir ${jogo.nome} n${qual}.${volta}`
}

/**
 * Erro do PUT em português.
 * @param {{ status?: number, detail?: unknown, message?: string } | null | undefined} erro
 */
export function mensagemDaVersao(erro) {
  const status = erro?.status
  if (status === 409) {
    const detalhe = typeof erro?.detail === 'string' ? erro.detail : ''
    return /cadastro da escola/i.test(detalhe)
      ? 'O cadastro da escola precisa ser corrigido pela equipe da plataforma antes de trocar a versão.'
      : FRASE_DO_ESTUDO_NAS_VERSOES
  }
  if (status === 403) return 'Só a equipe da escola troca a versão dos jogos.'
  if (status === 404) return 'Este jogo não está mais no catálogo. Recarregue a página.'
  if (status === 422) return 'Esta versão não está publicada para o jogo. Escolha outra.'
  if (typeof status === 'number' && status >= 500) {
    return 'Não foi possível gravar agora. Tente de novo em instantes.'
  }
  return erro?.message || 'Não foi possível gravar a versão do jogo.'
}

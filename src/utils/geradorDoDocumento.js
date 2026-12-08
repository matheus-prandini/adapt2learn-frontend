/**
 * De qual gerador vieram as questões de um documento (adapt2learn#285), em
 * português simples para o professor. O backend manda `gerador`
 * (`pedagogico`, `legado` ou `misto`) e, quando o legado entrou,
 * `motivo_do_legado`, um CÓDIGO (nunca o texto do erro). Documento antigo ou
 * ainda em processamento vem sem os campos: aí a tela mostra "—".
 */

const GERADORES = {
  pedagogico: 'Pedagógico',
  legado: 'Gerador antigo',
  misto: 'Misto (pedagógico e antigo)',
}

const MOTIVOS = {
  sem_trechos_pedagogicos: 'o texto não rendeu trechos de conteúdo',
  sem_planos_de_questao: 'não saiu nenhum plano de questão do conteúdo',
  todas_reprovadas_na_validacao: 'todas as questões foram reprovadas na conferência automática',
  falha_no_modelo: 'o serviço de IA falhou',
  falha_na_geracao_pedagogica: 'o gerador pedagógico falhou',
  erro_inesperado: 'erro inesperado',
}

const SEM_INFORMACAO = '—'

/**
 * @param {{ gerador?: unknown, motivo_do_legado?: unknown } | null | undefined} doc
 * @returns {{ rotulo: string, motivo: string | null }}
 */
export function descreverGerador(doc) {
  const gerador = doc?.gerador
  const rotulo =
    typeof gerador === 'string' && Object.hasOwn(GERADORES, gerador) ? GERADORES[gerador] : null
  if (!rotulo) return { rotulo: SEM_INFORMACAO, motivo: null }
  if (gerador === 'pedagogico') return { rotulo, motivo: null }

  const codigo = doc?.motivo_do_legado
  if (typeof codigo !== 'string' || !codigo) return { rotulo, motivo: null }
  // Código novo que o front ainda não conhece: não mostra o código cru.
  const motivo = Object.hasOwn(MOTIVOS, codigo) ? MOTIVOS[codigo] : 'motivo não informado'
  return { rotulo, motivo }
}

/**
 * A linha que a lista mostra: "Gerador: Gerador antigo (o serviço de IA falhou)".
 * @param {Parameters<typeof descreverGerador>[0]} doc
 */
export function linhaDoGerador(doc) {
  const { rotulo, motivo } = descreverGerador(doc)
  return motivo ? `Gerador: ${rotulo} (${motivo})` : `Gerador: ${rotulo}`
}

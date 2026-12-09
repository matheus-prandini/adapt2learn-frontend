/**
 * De onde vieram as questões de um documento (adapt2learn#285), em português
 * simples para o professor, sem o nome interno dos geradores (#155). O backend
 * manda `gerador` (`pedagogico`, `legado` ou `misto`) e, quando o modo simples
 * entrou, `motivo_do_legado`, um CÓDIGO (nunca o texto do erro). Documento
 * antigo ou ainda em processamento vem sem os campos: aí a tela mostra "—".
 */

const GERADORES = {
  pedagogico: 'Questões geradas a partir do conteúdo',
  legado: 'Questões geradas pelo modo simples',
  misto: 'Parte das questões geradas pelo modo simples',
}

const MOTIVOS = {
  sem_trechos_pedagogicos: 'o modo principal não achou trechos de conteúdo no texto',
  sem_planos_de_questao: 'o modo principal não conseguiu planejar questões',
  todas_reprovadas_na_validacao: 'nenhuma passou na conferência do modo principal',
  falha_no_modelo: 'o serviço de IA falhou no modo principal',
  falha_na_geracao_pedagogica: 'o modo principal falhou',
  erro_inesperado: 'o modo principal teve um erro inesperado',
}

/** Código que o front ainda não conhece: nunca mostra o código cru. */
const MOTIVO_DESCONHECIDO = 'o modo principal não conseguiu gerar'

/** O que o professor faz com isso: o modo simples confere menos. */
export const CONVITE_A_REVISAR = 'Vale revisar as questões.'

const SEM_INFORMACAO = '—'

/**
 * @param {{ gerador?: unknown, motivo_do_legado?: unknown } | null | undefined} doc
 * @returns {{ rotulo: string, motivo: string | null, revisar: boolean }}
 */
export function descreverGerador(doc) {
  const gerador = doc?.gerador
  const rotulo =
    typeof gerador === 'string' && Object.hasOwn(GERADORES, gerador) ? GERADORES[gerador] : null
  if (!rotulo) return { rotulo: SEM_INFORMACAO, motivo: null, revisar: false }
  if (gerador === 'pedagogico') return { rotulo, motivo: null, revisar: false }

  const codigo = doc?.motivo_do_legado
  if (typeof codigo !== 'string' || !codigo) return { rotulo, motivo: null, revisar: true }
  const motivo = Object.hasOwn(MOTIVOS, codigo) ? MOTIVOS[codigo] : MOTIVO_DESCONHECIDO
  return { rotulo, motivo, revisar: true }
}

/**
 * A linha que a lista mostra, por exemplo:
 * "Questões geradas pelo modo simples: nenhuma passou na conferência do modo
 * principal. Vale revisar as questões."
 * @param {Parameters<typeof descreverGerador>[0]} doc
 */
export function linhaDoGerador(doc) {
  const { rotulo, motivo, revisar } = descreverGerador(doc)
  if (rotulo === SEM_INFORMACAO) return `Origem das questões: ${SEM_INFORMACAO}`
  const frase = motivo ? `${rotulo}: ${motivo}.` : `${rotulo}.`
  return revisar ? `${frase} ${CONVITE_A_REVISAR}` : frase
}

/**
 * A geração foi cortada antes do fim (adapt2learn#402): o processamento do
 * documento esgotou o tempo ou as tentativas. As questões gravadas até ali
 * ficam, e o professor completa com "Gerar mais exemplos". O backend manda
 * `interrompido: true`, `motivo_da_interrupcao` (um CÓDIGO) e
 * `questoes_ao_interromper`; documento não interrompido vem sem os campos.
 */
const MOTIVOS_DA_INTERRUPCAO = {
  prazo_esgotado: 'o tempo de processamento acabou',
  tentativas_esgotadas: 'o processamento parou no meio',
}

/** O que o professor faz com isso. */
export const CONVITE_A_COMPLETAR = 'Use “Gerar mais exemplos” para completar.'

/**
 * A linha de aviso da lista, ou `null` quando a geração não foi interrompida.
 * Por exemplo: "Geração interrompida: o tempo de processamento acabou. 8
 * questões foram geradas. Use “Gerar mais exemplos” para completar."
 * @param {{ interrompido?: unknown, motivo_da_interrupcao?: unknown, questoes_ao_interromper?: unknown } | null | undefined} doc
 * @returns {string | null}
 */
export function linhaDaInterrupcao(doc) {
  if (doc?.interrompido !== true) return null
  const codigo = doc.motivo_da_interrupcao
  const motivo =
    typeof codigo === 'string' && Object.hasOwn(MOTIVOS_DA_INTERRUPCAO, codigo)
      ? MOTIVOS_DA_INTERRUPCAO[codigo]
      : MOTIVOS_DA_INTERRUPCAO.tentativas_esgotadas
  const n = doc.questoes_ao_interromper
  let quantas = ''
  if (Number.isInteger(n) && n >= 0) {
    if (n === 0) quantas = ' Nenhuma questão foi gerada.'
    else if (n === 1) quantas = ' 1 questão foi gerada.'
    else quantas = ` ${n} questões foram geradas.`
  }
  return `Geração interrompida: ${motivo}.${quantas} ${CONVITE_A_COMPLETAR}`
}

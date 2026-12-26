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
  falha_passageira_do_modelo: 'o serviço de IA não respondeu a tempo, mesmo tentando de novo',
  falha_de_configuracao_do_modelo: 'a configuração do modelo de IA não funcionou',
  falha_na_geracao_pedagogica: 'o modo principal falhou',
  erro_inesperado: 'o modo principal teve um erro inesperado',
}

/** Código que o front ainda não conhece: nunca mostra o código cru. */
const MOTIVO_DESCONHECIDO = 'o modo principal não conseguiu gerar'

/** O que o professor faz com isso: o modo simples confere menos. */
export const CONVITE_A_REVISAR = 'Vale revisar as questões.'

/**
 * Quando a falha foi do serviço de IA (adapt2learn#821), o conselho vai além
 * de revisar: se repetir, a coordenação precisa saber.
 */
export const CONSELHO_DA_FALHA_DO_MODELO =
  'Revise as questões antes de usar. Se acontecer de novo, avise a coordenação.'

const COM_CONSELHO_DA_FALHA_DO_MODELO = new Set([
  'falha_passageira_do_modelo',
  'falha_de_configuracao_do_modelo',
])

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
 * O que o professor faz: revisar, e, se a falha foi do serviço de IA, avisar a
 * coordenação quando repetir.
 * @param {{ motivo_do_legado?: unknown } | null | undefined} doc
 */
export function conselhoDoGerador(doc) {
  return COM_CONSELHO_DA_FALHA_DO_MODELO.has(doc?.motivo_do_legado)
    ? CONSELHO_DA_FALHA_DO_MODELO
    : CONVITE_A_REVISAR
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
  return revisar ? `${frase} ${conselhoDoGerador(doc)}` : frase
}

/**
 * A geração terminou sem questões (adapt2learn#821). O backend manda
 * `falhou: true` e, quando sabe, `motivo_da_falha`, um CÓDIGO (nunca o texto do
 * erro). Documento que não falhou, ou de backend antigo, vem sem os campos.
 */
const MOTIVOS_DA_FALHA = {
  modelo_da_escola_nao_gerou:
    'Não foi possível gerar as questões com o modelo de IA escolhido pela escola. ' +
    'Nenhuma questão foi criada. Peça à coordenação para conferir o modelo escolhido ' +
    'e envie o documento de novo.',
  // adapt2learn#849: a IA da etapa e a de reserva falharam.
  ia_e_reserva_nao_geraram:
    'A IA que cria as questões está fora do ar, e a de reserva também não respondeu. ' +
    'Nenhuma questão foi criada. Tente de novo mais tarde.',
}

/** Código que o front ainda não conhece: um texto genérico, nunca tela em branco. */
export const FALHA_GENERICA =
  'Não foi possível gerar as questões deste documento. Envie o documento de novo e, ' +
  'se acontecer outra vez, avise a coordenação.'

/**
 * A linha de falha da lista, ou `null` quando o documento não falhou.
 * @param {{ falhou?: unknown, motivo_da_falha?: unknown } | null | undefined} doc
 * @returns {string | null}
 */
export function linhaDaFalha(doc) {
  if (doc?.falhou !== true) return null
  const codigo = doc.motivo_da_falha
  return typeof codigo === 'string' && Object.hasOwn(MOTIVOS_DA_FALHA, codigo)
    ? MOTIVOS_DA_FALHA[codigo]
    : FALHA_GENERICA
}

const AVISOS_DA_IA = {
  reserva: 'Feito com a IA de reserva: a principal estava fora do ar. Vale revisar as questões.',
  escolha_fora_da_lista:
    'A IA escolhida saiu da lista aprovada. As questões foram feitas com a IA da escola.',
}

/**
 * Qual IA criou as questões, só quando não foi a esperada (adapt2learn#849). O
 * backend manda `aviso_da_ia` só para a equipe; documento comum vem sem.
 * @param {{ aviso_da_ia?: unknown, falhou?: unknown } | null | undefined} doc
 * @returns {string | null}
 */
export function linhaDaIa(doc) {
  const codigo = doc?.aviso_da_ia
  if (doc?.falhou === true || typeof codigo !== 'string') return null
  return Object.hasOwn(AVISOS_DA_IA, codigo) ? AVISOS_DA_IA[codigo] : null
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

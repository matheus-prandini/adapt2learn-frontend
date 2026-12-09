// Regras da entrada do aluno na turma por código (front #34, adapt2learn#122),
// puras para teste sem DOM. O código tem 6 dígitos; o aluno digita no celular
// ou no computador da escola, então o campo aceita espaço e traço (como o
// professor projeta, "048 213") e guarda só os números.

export const DIGITOS_DO_CODIGO = 6

/** Só os dígitos, no máximo seis. "048 213" → "048213". */
export function limparCodigo(texto) {
  if (typeof texto !== 'string') return ''
  return texto.replace(/\D/g, '').slice(0, DIGITOS_DO_CODIGO)
}

/** @param {string} codigo já limpo */
export function codigoCompleto(codigo) {
  return typeof codigo === 'string' && /^[0-9]{6}$/.test(codigo)
}

/**
 * Mensagem curta para o aluno, pelo status da resposta. O backend dá a mesma
 * resposta para código errado, vencido ou de turma fechada (404), de propósito.
 * @param {{ status?: number } | null | undefined} erro
 */
export function mensagemDaEntrada(erro) {
  switch (erro?.status) {
    case 404:
    case 422:
      return 'Código não encontrado. Confira com o professor.'
    case 409:
      // adapt2learn#305: quem está em escola com estudo, ou matriculado num
      // estudo, não troca de escola por código. Tentar de novo não resolve, e
      // a resposta não diz nada da turma de destino.
      return 'Para trocar de escola, fale com a coordenação.'
    case 429:
      return 'Muitas tentativas. Espere um pouco e tente de novo.'
    case 403:
      return 'Só conta de aluno entra em turma com código.'
    case 401:
      return 'Sua sessão acabou. Entre de novo.'
    default:
      return 'Não deu para entrar agora. Tente de novo.'
  }
}

// --- Onde o código aparece (front #136, adapt2learn#354) ---

export const EXPLICACAO_SEM_ESCOLA =
  'Para ver os jogos da sua escola, digite o código que o professor mostrou na lousa.'

/**
 * A turma do aluno no /me (`turma: { class_id, nome } | null`, adapt2learn#354).
 * `null` quando o campo não veio (backend antes da #354), veio null ou veio
 * sem nome: aí o painel fica como antes, com o código aberto.
 * @param {unknown} perfil
 * @returns {{ classId: string, nome: string } | null}
 */
export function turmaDoPerfil(perfil) {
  const t = /** @type {any} */ (perfil)?.turma
  if (!t || typeof t !== 'object') return null
  const nome = typeof t.nome === 'string' ? t.nome.trim() : ''
  if (!nome) return null
  return { classId: typeof t.class_id === 'string' ? t.class_id : '', nome }
}

/**
 * O que a tela mostra para o aluno sobre a turma:
 * - `sem-escola`: perfil sem `school_id`. Em /jogos, o código no lugar do aviso.
 * - `com-turma`: o painel diz "Você está na turma X" e recolhe o código.
 * - `sem-turma`: o painel mostra o código aberto, como antes da #136.
 * Quem não é aluno fica `nao-aluno`: o backend recusa o código para os outros.
 * @param {unknown} perfil
 * @returns {'nao-aluno' | 'sem-escola' | 'sem-turma' | 'com-turma'}
 */
export function situacaoDaTurma(perfil) {
  const p = /** @type {any} */ (perfil)
  if (!p || p.role !== 'student') return 'nao-aluno'
  if (typeof p.school_id !== 'string' || p.school_id.trim() === '') return 'sem-escola'
  return turmaDoPerfil(p) ? 'com-turma' : 'sem-turma'
}

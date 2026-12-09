// Regras da front #150 (atritos CO4, PR0 e PR2 do mapa de jornadas), fora dos
// componentes para serem testadas sem DOM: o aviso de quem é barrado por
// papel, o texto de espera do professor e qual turma o painel abre.

/** Marca posta no estado da navegação (não na URL) quando o PrivateRoute barra por papel. */
export const MARCA_BARRADO = 'barradoPorPapel'

export const AVISO_AO_BARRAR = 'Esta área é de outro perfil. Você voltou ao painel.'

/** O `state` que o PrivateRoute passa ao mandar de volta para o painel. */
export function estadoAoBarrar() {
  return { [MARCA_BARRADO]: true }
}

/**
 * O aviso a mostrar no painel, ou `null`. Não diz qual papel faltou.
 * @param {unknown} estado `location.state`
 */
export function avisoAoBarrar(estado) {
  return estado && typeof estado === 'object' && estado[MARCA_BARRADO] === true
    ? AVISO_AO_BARRAR
    : null
}

/**
 * O aviso de espera do professor recém-cadastrado. O front não sabe se a
 * escola já tem coordenação na plataforma, então o texto vale para os dois
 * casos (critério 2 da #150).
 */
export const TEXTO_DE_ESPERA =
  'Seu cadastro de professor(a) está em aprovação. Enquanto isso, a área de criação fica ' +
  'fechada. Quem aprova é a coordenação da sua escola ou, se ela ainda não usa a ' +
  'plataforma, a equipe Adapt2Learn. Se demorar, fale com a coordenação da escola.'

/** Chave no aparelho da última turma vista. Guarda só o id da turma. */
export const CHAVE_DA_ULTIMA_TURMA = 'a2l-ultima-turma'

/**
 * @param {{ getItem: (k: string) => string | null } | null | undefined} armazenamento
 * @returns {string}
 */
export function lerUltimaTurma(armazenamento) {
  try {
    const v = armazenamento?.getItem(CHAVE_DA_ULTIMA_TURMA)
    return typeof v === 'string' ? v : ''
  } catch {
    return ''
  }
}

/**
 * Guarda o id; aparelho sem armazenamento (modo privado, cota) só não guarda.
 * @param {{ setItem: (k: string, v: string) => void } | null | undefined} armazenamento
 * @param {string} id
 */
export function guardarUltimaTurma(armazenamento, id) {
  if (!id) return
  try {
    armazenamento?.setItem(CHAVE_DA_ULTIMA_TURMA, id)
  } catch {
    /* sem armazenamento: abre pela mais recente na próxima vez */
  }
}

/**
 * Qual turma abrir: a última vista, se ainda está na lista; senão a criada
 * mais recentemente (sem data vai para o fim); no empate, a primeira da
 * lista. Lista vazia → ''.
 * @param {{ id: string, criadaEm?: string | null }[]} turmas ativas
 * @param {string} [ultima]
 */
export function turmaParaAbrir(turmas, ultima = '') {
  const lista = Array.isArray(turmas) ? turmas.filter(t => t && t.id) : []
  if (!lista.length) return ''
  if (ultima && lista.some(t => t.id === ultima)) return ultima
  const quando = t => {
    const ms = t.criadaEm ? Date.parse(t.criadaEm) : NaN
    return Number.isNaN(ms) ? -Infinity : ms
  }
  return lista.reduce((melhor, t) => (quando(t) > quando(melhor) ? t : melhor)).id
}

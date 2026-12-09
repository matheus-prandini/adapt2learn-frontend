// Quando a escolha de disciplina e subárea mostra erro (front #140), extraído
// de GameSelect.jsx para teste sem DOM (ver o topo de pages/admin/confirmationPhrase.js).
//
// Regra: ninguém começa lendo que errou. Na abertura, só a ajuda neutra. O
// erro aparece quando o aluno age: sai de um campo vazio depois de tocar nele,
// ou tenta iniciar sem escolher. Campo com valor (inclusive a opção única que
// se escolhe sozinha) nunca mostra erro.

export const AJUDA_DISCIPLINA = 'Escolha a disciplina.'
export const AJUDA_SUBAREA = 'Escolha a subárea.'
export const ERRO_DISCIPLINA = 'Falta escolher a disciplina.'
export const ERRO_SUBAREA = 'Falta escolher a subárea.'

/**
 * @param {{ valor?: string, tocado?: boolean, tentouIniciar?: boolean }} campo
 */
export function mostrarErro({ valor = '', tocado = false, tentouIniciar = false } = {}) {
  const vazio = typeof valor !== 'string' || valor.trim() === ''
  return vazio && (tocado === true || tentouIniciar === true)
}

/**
 * O texto de apoio de cada campo: `erro` quando há erro, senão `ajuda` (cinza).
 * A subárea só conta depois da disciplina, porque antes ela está apagada.
 *
 * @param {{
 *   disciplina?: string,
 *   subarea?: string,
 *   tocados?: { disciplina?: boolean, subarea?: boolean },
 *   tentouIniciar?: boolean,
 * }} estado
 */
export function apoioDaEscolha({
  disciplina = '',
  subarea = '',
  tocados = {},
  tentouIniciar = false,
} = {}) {
  const erroDisciplina = mostrarErro({
    valor: disciplina,
    tocado: tocados.disciplina,
    tentouIniciar,
  })
  const erroSubarea =
    !!disciplina && mostrarErro({ valor: subarea, tocado: tocados.subarea, tentouIniciar })
  return {
    disciplina: erroDisciplina
      ? { erro: ERRO_DISCIPLINA, ajuda: '' }
      : { erro: '', ajuda: disciplina ? '' : AJUDA_DISCIPLINA },
    subarea: erroSubarea
      ? { erro: ERRO_SUBAREA, ajuda: '' }
      : { erro: '', ajuda: disciplina && !subarea ? AJUDA_SUBAREA : '' },
  }
}

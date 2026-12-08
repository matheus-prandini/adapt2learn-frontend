// O que a tela de aquecimento oferece ao aluno, extraído de Warmup.jsx para
// ser testado sem DOM (ver o topo de pages/admin/confirmationPhrase.js).
//
// Regra: o aluno nunca fica preso antes do jogo. Se o exemplo não carrega, ou
// se ele carrega mas a gravação falha, a tela oferece pular e jogar. Tentar
// gravar de novo continua possível enquanto houver exemplo na tela.

export const SEM_ENUNCIADO = 'Este aquecimento veio sem pergunta. Você pode ir direto para o jogo.'

/**
 * O enunciado do exemplo, sem espaço nas pontas. `''` quando não há exemplo
 * ou quando ele veio sem texto: o backend devolve `question: ""` para exemplo
 * com menos de duas mensagens (front #104).
 * @param {unknown} exemplo
 */
export function enunciadoDoExemplo(exemplo) {
  const q = /** @type {{ question?: unknown } | null | undefined} */ (exemplo)?.question
  return typeof q === 'string' ? q.trim() : ''
}

export const FALHA_AO_GRAVAR =
  'Não conseguimos salvar o seu aquecimento. Tente de novo ou pule e vá para o jogo.'

/**
 * Exemplo sem enunciado conta como "sem exemplo": nada de cartão em branco com
 * "Concluir e jogar", que gravaria um aquecimento que o aluno não viu.
 *
 * @param {{ erroAoCarregar?: string, falhouAoGravar?: boolean, semEnunciado?: boolean }} estado
 * @returns {{ podeConcluir: boolean, podePular: boolean, aviso: string | null }}
 */
export function acoesDoAquecimento({
  erroAoCarregar = '',
  falhouAoGravar = false,
  semEnunciado = false,
} = {}) {
  if (erroAoCarregar) {
    return { podeConcluir: false, podePular: true, aviso: erroAoCarregar }
  }
  if (semEnunciado) {
    return { podeConcluir: false, podePular: true, aviso: SEM_ENUNCIADO }
  }
  if (falhouAoGravar) {
    return { podeConcluir: true, podePular: true, aviso: FALHA_AO_GRAVAR }
  }
  return { podeConcluir: true, podePular: false, aviso: null }
}

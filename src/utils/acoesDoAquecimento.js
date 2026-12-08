// O que a tela de aquecimento oferece ao aluno, extraído de Warmup.jsx para
// ser testado sem DOM (ver o topo de pages/admin/confirmationPhrase.js).
//
// Regra: o aluno nunca fica preso antes do jogo. Se o exemplo não carrega, ou
// se ele carrega mas a gravação falha, a tela oferece pular e jogar. Tentar
// gravar de novo continua possível enquanto houver exemplo na tela.

export const FALHA_AO_GRAVAR =
  'Não conseguimos salvar o seu aquecimento. Tente de novo ou pule e vá para o jogo.'

/**
 * @param {{ erroAoCarregar?: string, falhouAoGravar?: boolean }} estado
 * @returns {{ podeConcluir: boolean, podePular: boolean, aviso: string | null }}
 */
export function acoesDoAquecimento({ erroAoCarregar = '', falhouAoGravar = false } = {}) {
  if (erroAoCarregar) {
    return { podeConcluir: false, podePular: true, aviso: erroAoCarregar }
  }
  if (falhouAoGravar) {
    return { podeConcluir: true, podePular: true, aviso: FALHA_AO_GRAVAR }
  }
  return { podeConcluir: true, podePular: false, aviso: null }
}

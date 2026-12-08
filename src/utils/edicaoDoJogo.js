// Campos do formulário de edição de um jogo (GameDetails).
//
// Eles são preenchidos uma vez, ao ENTRAR na edição, a partir do jogo que a
// tela mostra. Antes eram regravados a cada busca do jogo, e o polling de
// ativação (que busca a cada 5 s depois de um deploy) desfazia o que o
// professor estava digitando (#48). Por isso a busca do jogo não chama esta
// função: só o botão "Editar".

export function camposDaEdicao(jogo) {
  return {
    name: typeof jogo?.name === 'string' ? jogo.name : '',
    hasOptions: jogo?.has_options === true,
    hasWarmup: jogo?.has_warmup === true,
  }
}

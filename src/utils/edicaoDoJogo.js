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
    alternativasAceitas: alternativasDoJogo(jogo),
  }
}

// Tipo de alternativa que o jogo desenha (ADR 0014, front #183). A plataforma
// só entrega ao jogo o tipo daqui: marcar "texto" num jogo que só desenha
// número faz o item chegar sem resposta visível. Só o admin da plataforma
// altera (a API recusa os outros).
export const TIPOS_DE_ALTERNATIVA = [
  { valor: 'numerica', rotulo: 'Numérica' },
  { valor: 'texto', rotulo: 'Texto' },
]
const VALORES = TIPOS_DE_ALTERNATIVA.map(t => t.valor)
const ordenar = lista => VALORES.filter(v => lista.includes(v))

/** `alternativas_aceitas` do jogo; ausente, vazio ou estranho vale o padrão ["numerica"]. */
export function alternativasDoJogo(jogo) {
  const lista = Array.isArray(jogo?.alternativas_aceitas) ? ordenar(jogo.alternativas_aceitas) : []
  return lista.length ? lista : ['numerica']
}

/** Marca ou desmarca um tipo. Pode ficar vazia: `problemaDasAlternativas` acusa. */
export function alternarAlternativa(lista, valor, marcado) {
  const sem = lista.filter(v => v !== valor)
  return ordenar(marcado ? [...sem, valor] : sem)
}

/** Mensagem que bloqueia o salvar, ou null. */
export function problemaDasAlternativas(lista) {
  return lista.length ? null : 'Marque ao menos um tipo de alternativa.'
}

/** "Numérica", "Texto" ou "Numérica e texto". */
export function rotuloDasAlternativas(lista) {
  const rotulos = TIPOS_DE_ALTERNATIVA.filter(t => lista.includes(t.valor)).map(t => t.rotulo)
  if (rotulos.length < 2) return rotulos[0] || '—'
  return `${rotulos.slice(0, -1).join(', ')} e ${rotulos.at(-1).toLowerCase()}`
}

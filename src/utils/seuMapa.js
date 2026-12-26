// "Seu mapa", a tela do próprio aluno (front #282, adapt2learn#897), fora do
// JSX para ser testada sem DOM. Entra no bundle do aluno: só o necessário.
//
// O aluno nunca vê número de erro, percentual nem posição. O backend já não os
// manda, e a normalização só deixa passar o código e o nome.

/** O recurso da escola (app/core/recursos_conhecidos.py, no backend). */
export const RECURSO = 'mapa_do_aluno'

/** @typedef {{ codigo: string, nome: string }} HabilidadeNoMapa */

/** @returns {HabilidadeNoMapa[]} */
const habilidades = v =>
  (Array.isArray(v) ? v : [])
    .filter(h => typeof h?.nome === 'string' && h.nome.trim())
    .map(h => ({ codigo: typeof h.codigo === 'string' ? h.codigo : '', nome: h.nome.trim() }))

/**
 * O mapa do aluno, ou null quando não está disponível (escola com estudo,
 * recurso desligado, resposta torta). Na dúvida, nada aparece.
 * @param {unknown} bruto
 */
export function normalizarMapa(bruto) {
  const m = /** @type {Record<string, any>} */ (bruto ?? {})
  if (m.disponivel !== true) return null
  return {
    vaiBem: habilidades(m.vai_bem),
    treinarAgora: habilidades(m.treinar_agora),
    avancando: habilidades(m.avancando),
    aDescobrir: habilidades(m.a_descobrir),
  }
}

/** @typedef {NonNullable<ReturnType<typeof normalizarMapa>>} MapaDoAluno */

const PALAVRAS_COMPRIDAS = new Set(['extensao_7_8', 'extensao_9_mais'])

const dicaDeTreino = ({ codigo }) =>
  PALAVRAS_COMPRIDAS.has(codigo)
    ? 'São palavras compridas. Vá com calma.'
    : 'Cada treino ajuda um pouco mais.'

/**
 * Os grupos na ordem da tela, sem os vazios: primeiro o que vai bem.
 * @param {MapaDoAluno} mapa
 */
export function gruposDoMapa(mapa) {
  const com = (itens, dica) => itens.map(h => ({ ...h, dica: dica(h) }))
  return [
    { id: 'vai-bem', titulo: 'Você já vai bem', itens: com(mapa.vaiBem, () => '') },
    {
      id: 'treinar',
      titulo: 'Bom para treinar agora',
      itens: com(mapa.treinarAgora, dicaDeTreino),
    },
    {
      id: 'avancando',
      titulo: 'Você está avançando',
      itens: com(mapa.avancando, () => 'Continue praticando.'),
    },
    {
      id: 'descobrir',
      titulo: 'Ainda vamos descobrir',
      itens: com(mapa.aDescobrir, () => 'Jogue mais um pouco para a gente descobrir.'),
    },
  ].filter(g => g.itens.length > 0)
}

/**
 * A frase que abre a tela quando não há nada em "Você já vai bem"; '' quando há.
 * @param {ReturnType<typeof gruposDoMapa>} grupos
 */
export function fraseDeAbertura(grupos) {
  if (grupos.length === 0) return 'Seu mapa começa quando você joga. Vamos lá?'
  if (grupos[0].id === 'vai-bem') return ''
  return 'Você está aprendendo. Cada jogo ajuda!'
}

/**
 * O que o botão Ouvir lê, na ordem da tela: um trecho por título e por item.
 * @param {ReturnType<typeof gruposDoMapa>} grupos
 */
export function trechosDoMapa(grupos) {
  const abertura = fraseDeAbertura(grupos)
  return [
    'Seu mapa',
    ...(abertura ? [abertura] : []),
    ...grupos.flatMap(g => [
      g.titulo,
      ...g.itens.map(i => (i.dica ? `${i.nome}. ${i.dica}` : i.nome)),
    ]),
  ]
}

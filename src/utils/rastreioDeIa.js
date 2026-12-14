/**
 * Rastreio do custo de IA da homologação, do cenário de teste até a chamada
 * (fe#263, adapt2learn#687). Módulo puro: monta a trilha, a consulta de cada
 * nível e confere que os filhos somam o pai. A tela (RastreioDeIa.jsx) só
 * desenha o que sai daqui.
 *
 * A árvore é cenário → rodada → etapa → tarefa → chamada. No nível chamada,
 * as chamadas internas de um crew vêm juntas num nó "kickoff", que abre pelo
 * `pai`.
 */

export const NIVEIS = ['cenario', 'rodada', 'etapa', 'tarefa', 'chamada']

export const NOME_DO_NIVEL = {
  cenario: 'Cenário',
  rodada: 'Rodada',
  etapa: 'Etapa',
  tarefa: 'Tarefa',
  chamada: 'Chamada',
  kickoff: 'Crew',
}

/**
 * Um passo da trilha: o nível que foi aberto e o valor escolhido nele.
 * @typedef {{ nivel: string, chave: string }} Passo
 */

/**
 * A consulta do nível que a trilha mostra agora.
 * Trilha vazia: os cenários. Cada passo filtra o nível dele e desce um.
 * Um passo `kickoff` abre as chamadas internas daquele crew.
 * @param {Passo[]} trilha
 * @returns {{ nivel: string, filtros: Record<string, string> }}
 */
export function consultaDaTrilha(trilha) {
  /** @type {Record<string, string>} */
  const filtros = {}
  let nivel = 'cenario'
  for (const passo of trilha) {
    if (passo.nivel === 'kickoff') {
      filtros.pai = passo.chave
      nivel = 'chamada'
      continue
    }
    filtros[passo.nivel] = passo.chave
    nivel = NIVEIS[Math.min(NIVEIS.indexOf(passo.nivel) + 1, NIVEIS.length - 1)]
  }
  return { nivel, filtros }
}

/**
 * Se um item do nível atual abre um nível abaixo.
 * @param {string} nivel o nível que a tabela mostra
 * @param {{ tipo: string }} item
 */
export function abre(nivel, item) {
  if (nivel !== 'chamada') return true
  return item.tipo === 'kickoff'
}

/**
 * A trilha depois de abrir `item` no nível atual.
 * @param {Passo[]} trilha
 * @param {{ chave: string, tipo: string }} item
 * @returns {Passo[]}
 */
export function abrir(trilha, item) {
  const { nivel } = consultaDaTrilha(trilha)
  if (!abre(nivel, item)) return trilha
  return [...trilha, { nivel: item.tipo === 'kickoff' ? 'kickoff' : nivel, chave: item.chave }]
}

/**
 * A trilha até o passo `indice` (exclusive): -1 ou 0 volta ao topo.
 * @param {Passo[]} trilha
 * @param {number} indice
 */
export function voltar(trilha, indice) {
  return trilha.slice(0, Math.max(0, indice))
}

/**
 * Os rótulos da trilha para a tela: "Todos os cenários" e um por passo.
 * @param {Passo[]} trilha
 */
export function rotulosDaTrilha(trilha) {
  return [
    'Todos os cenários',
    ...trilha.map(p => `${NOME_DO_NIVEL[p.nivel] ?? p.nivel}: ${p.chave}`),
  ]
}

/**
 * A query string da rota para a consulta (ordem fixa, só o que veio).
 * @param {string} mes AAAA-MM
 * @param {{ nivel: string, filtros: Record<string, string> }} consulta
 */
export function queryDaConsulta(mes, consulta) {
  const params = new URLSearchParams({ nivel: consulta.nivel, mes })
  for (const campo of ['cenario', 'rodada', 'etapa', 'tarefa', 'pai']) {
    const valor = consulta.filtros[campo]
    if (valor) params.set(campo, valor)
  }
  return params.toString()
}

/**
 * Se a soma dos filhos bate com o pai (tolerância de arredondamento do backend,
 * que devolve 6 casas). Serve de aviso na tela, não de bloqueio.
 * @param {{ custoUsd: number, chamadas: number }} total
 * @param {{ custoUsd: number, chamadas: number }[]} itens
 */
export function somaConfere(total, itens) {
  const custo = itens.reduce((s, i) => s + i.custoUsd, 0)
  const chamadas = itens.reduce((s, i) => s + i.chamadas, 0)
  return (
    Math.abs(custo - total.custoUsd) < 1e-5 * Math.max(1, itens.length) &&
    chamadas === total.chamadas
  )
}

/** Percentual com uma casa, em pt-BR; nulo vira "—". */
export function percentual(valor) {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) return '—'
  return `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
}

/** Milissegundos legíveis: 850 ms, 2,4 s. */
export function latencia(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return '—'
  if (ms < 1000) return `${Math.round(ms)} ms`
  return `${(ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`
}

/** Inteiro em pt-BR. */
export function inteiroBr(valor) {
  return Number.isInteger(valor) ? valor.toLocaleString('pt-BR') : '—'
}

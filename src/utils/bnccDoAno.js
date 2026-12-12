// Regras da tela "BNCC do ano" (front #219, adapt2learn#559), puras e testadas
// sem DOM: os anos e disciplinas do filtro, a busca sem acento e o resumo.

import { normalizeContentKey } from './contentOptions'

/** Os anos que a rota aceita, com o rótulo da tela. */
export const ANOS_DA_BNCC = [
  ...Array.from({ length: 9 }, (_, i) => ({ valor: `EF0${i + 1}`, rotulo: `${i + 1}º ano` })),
  { valor: 'EM', rotulo: 'Ensino médio' },
]

/** As disciplinas que a rota aceita. */
export const DISCIPLINAS_DA_BNCC = [
  { valor: 'matematica', rotulo: 'Matemática' },
  { valor: 'lingua_portuguesa', rotulo: 'Língua Portuguesa' },
]

const ANOS_VALIDOS = new Set(ANOS_DA_BNCC.map(a => a.valor))
const DISCIPLINAS_VALIDAS = new Set(DISCIPLINAS_DA_BNCC.map(d => d.valor))

/**
 * O filtro inicial, a partir do que veio na URL: valor fora da lista cai no
 * padrão (6º ano, Matemática).
 * @param {{ ano?: string | null, disciplina?: string | null }} [pedido]
 */
export function filtroInicial({ ano, disciplina } = {}) {
  return {
    ano: ano && ANOS_VALIDOS.has(ano) ? ano : 'EF06',
    disciplina: disciplina && DISCIPLINAS_VALIDAS.has(disciplina) ? disciplina : 'matematica',
  }
}

/**
 * Os termos da busca, sem acento, caixa ou espaço extra. Vazio = sem busca.
 * @param {string} busca
 */
export function termosDaBusca(busca) {
  return normalizeContentKey(busca || '')
    .split(' ')
    .filter(Boolean)
}

/**
 * A habilidade casa quando todo termo aparece no código, no texto oficial,
 * nos objetos de conhecimento ou no nome do grupo. Sem acento: "fracao" acha
 * "frações".
 * @param {{ codigo: string, texto: string, objetosDeConhecimento: string[],
 *   praticaDeLinguagem?: string | null }} h
 * @param {string[]} termos
 * @param {string} [nomeDoGrupo]
 */
export function habilidadeCasa(h, termos, nomeDoGrupo = '') {
  if (termos.length === 0) return true
  const alvo = normalizeContentKey(
    [h.codigo, h.texto, ...h.objetosDeConhecimento, h.praticaDeLinguagem || '', nomeDoGrupo].join(
      ' '
    )
  )
  return termos.every(t => alvo.includes(t))
}

/**
 * Os grupos com só as habilidades que casam com a busca; grupo vazio sai.
 * @template {{ codigo: string, texto: string, objetosDeConhecimento: string[] }} H
 * @param {{ nome: string, habilidades: H[] }[]} grupos
 * @param {string} busca
 * @param {{ soSemQuestao?: boolean }} [opcoes] `soSemQuestao` deixa só as
 *   habilidades com `questoes === 0` (só faz sentido com turma escolhida)
 */
export function filtrarGrupos(grupos, busca, { soSemQuestao = false } = {}) {
  const termos = termosDaBusca(busca)
  return grupos
    .map(g => ({
      ...g,
      habilidades: g.habilidades.filter(
        h =>
          habilidadeCasa(h, termos, g.nome) &&
          (!soSemQuestao || /** @type {any} */ (h).questoes === 0)
      ),
    }))
    .filter(g => g.habilidades.length > 0)
}

/**
 * O resumo do topo: quantas habilidades, quantas já têm questão e quantas a
 * turma praticou. Sem turma, `comQuestao` e `praticadas` vêm `null`.
 * @param {{ habilidades: { questoes: number | null, acertoTurma: unknown }[] }[]} grupos
 * @param {boolean} comTurma
 */
export function resumoDoAno(grupos, comTurma) {
  const todas = grupos.flatMap(g => g.habilidades)
  return {
    habilidades: todas.length,
    comQuestao: comTurma ? todas.filter(h => (h.questoes ?? 0) > 0).length : null,
    praticadas: comTurma ? todas.filter(h => h.acertoTurma).length : null,
  }
}

/**
 * "3 questões", "1 questão", "nenhuma questão".
 * @param {number} n
 */
export function rotuloDeQuestoes(n) {
  if (!n) return 'nenhuma questão'
  return n === 1 ? '1 questão' : `${n} questões`
}

/**
 * O que se vê ao lado do código: os anos que a habilidade cobre no EF, ou
 * nada no EM (o ano já está no filtro).
 * @param {number[]} anos
 */
export function anosDaHabilidade(anos) {
  const a = [...anos].sort((x, y) => x - y)
  if (a.length <= 1) return ''
  return `do ${a[0]}º ao ${a[a.length - 1]}º ano`
}

// Regras da evolução semanal (front #211, adapt2learn#536): a seta subiu/caiu
// do painel da turma e a ficha do aluno. Fora do JSX para serem testadas sem
// DOM, como em utils/painelDaTurma.js.

import { percentual } from './painelDaTurma'

/**
 * Tentativas mínimas em cada uma das duas semanas para a seta aparecer. Com
 * menos que isso, 1 acerto a mais vira "subiu 30 pontos" e a seta pisca à toa:
 * a tela diz "pouca atividade para comparar" em vez de inventar tendência.
 */
export const MINIMO_PARA_COMPARAR = 5

/** Diferença, em pontos percentuais, abaixo da qual a semana conta como estável. */
export const PONTOS_ESTAVEL = 5

/**
 * @typedef {{ acertos: number, tentativas: number }} Contagem
 * @typedef {{ direcao: 'subiu' | 'caiu' | 'estavel', pontos: number, texto: string }
 *   | { direcao: 'sem-base', pontos: null, texto: string }} Tendencia
 */

/**
 * Compara o acerto da semana atual com o da anterior.
 * @param {Contagem | null | undefined} atual
 * @param {Contagem | null | undefined} anterior
 * @returns {Tendencia | null} null quando não há semana atual com tentativa
 *   (nada a mostrar); `sem-base` quando falta amostra para comparar.
 */
export function tendencia(atual, anterior) {
  const pAtual = atual ? percentual(atual.acertos, atual.tentativas) : null
  if (pAtual === null) return null
  const pAnterior = anterior ? percentual(anterior.acertos, anterior.tentativas) : null
  if (
    pAnterior === null ||
    atual.tentativas < MINIMO_PARA_COMPARAR ||
    anterior.tentativas < MINIMO_PARA_COMPARAR
  ) {
    return { direcao: 'sem-base', pontos: null, texto: 'pouca atividade para comparar' }
  }
  const pontos = pAtual - pAnterior
  if (Math.abs(pontos) < PONTOS_ESTAVEL) {
    return { direcao: 'estavel', pontos, texto: 'estável em relação à semana anterior' }
  }
  const n = Math.abs(pontos)
  const unidade = n === 1 ? 'ponto' : 'pontos'
  return pontos > 0
    ? { direcao: 'subiu', pontos, texto: `subiu ${n} ${unidade} desde a semana anterior` }
    : { direcao: 'caiu', pontos, texto: `caiu ${n} ${unidade} desde a semana anterior` }
}

/**
 * As duas últimas semanas de uma lista cronológica (a mais antiga primeiro).
 * @template T
 * @param {T[]} semanas
 * @returns {{ atual: T | null, anterior: T | null }}
 */
export function ultimasDuas(semanas) {
  const n = Array.isArray(semanas) ? semanas.length : 0
  return { atual: n ? semanas[n - 1] : null, anterior: n > 1 ? semanas[n - 2] : null }
}

/**
 * Contagem de uma habilidade numa semana; zero quando ela não apareceu.
 * @param {{ habilidades: ({ skill: string } & Contagem)[] } | null | undefined} semana
 * @param {string} skill
 * @returns {Contagem}
 */
export function naSemana(semana, skill) {
  const h = semana?.habilidades?.find(x => x.skill === skill)
  return h ? { acertos: h.acertos, tentativas: h.tentativas } : { acertos: 0, tentativas: 0 }
}

/**
 * Tendência da turma e de cada habilidade a partir da `evolucao` do painel
 * (`?semanas=2`). Sem evolução (backend anterior à #536), tudo null: a tela
 * fica como antes, sem seta.
 * @param {{ tentativas: number, acertos: number, habilidades: ({ skill: string } & Contagem)[] }[]} evolucao
 */
export function tendenciasDoPainel(evolucao) {
  const { atual, anterior } = ultimasDuas(evolucao)
  if (!atual) return { turma: null, porHabilidade: () => null }
  return {
    turma: tendencia(atual, anterior),
    porHabilidade: skill =>
      tendencia(naSemana(atual, skill), anterior && naSemana(anterior, skill)),
  }
}

const DIA_MES = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  timeZone: 'America/Sao_Paulo',
})

/**
 * Rótulo curto da semana móvel: "28/11 a 04/12". `ate` é exclusivo no
 * backend (janela [desde, ate)), então o último dia mostrado é ate − 1 ms.
 * @param {string | null} desde ISO
 * @param {string | null} ate ISO
 */
export function rotuloDaSemana(desde, ate) {
  const d = desde ? new Date(desde) : null
  const a = ate ? new Date(new Date(ate).getTime() - 1) : null
  const ok = x => x && !Number.isNaN(x.getTime())
  if (ok(d) && ok(a)) return `${DIA_MES.format(d)} a ${DIA_MES.format(a)}`
  if (ok(d)) return `desde ${DIA_MES.format(d)}`
  return 'semana'
}

/** Só o dia em que a semana começa: "28/11", para o eixo do gráfico. */
export function inicioDaSemana(desde) {
  const d = desde ? new Date(desde) : null
  return d && !Number.isNaN(d.getTime()) ? DIA_MES.format(d) : '—'
}

const QUANDO = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Sao_Paulo',
})

/** Data e hora de uma tentativa, no horário de Brasília: "05/12, 14:32". */
export function quandoLegivel(iso) {
  const d = iso ? new Date(iso) : null
  return d && !Number.isNaN(d.getTime()) ? QUANDO.format(d) : '—'
}

/**
 * Faixa de cor do acerto, igual nos dois modos: a cor nunca é a única pista
 * (o número está sempre escrito ao lado).
 * @param {number | null} p percentual
 * @returns {'vazio' | 'baixo' | 'medio' | 'alto'}
 */
export function faixaDoAcerto(p) {
  if (p === null || p === undefined) return 'vazio'
  if (p < 50) return 'baixo'
  if (p < 75) return 'medio'
  return 'alto'
}

/**
 * Série de uma habilidade nas semanas da ficha, para as mini-barras.
 * @param {{ desde: string | null, ate: string | null, habilidades: ({ skill: string } & Contagem)[] }[]} semanas
 * @param {string} skill
 */
export function serieDaHabilidade(semanas, skill) {
  return (Array.isArray(semanas) ? semanas : []).map(s => {
    const c = naSemana(s, skill)
    const p = percentual(c.acertos, c.tentativas)
    return { ...c, percentual: p, faixa: faixaDoAcerto(p), rotulo: rotuloDaSemana(s.desde, s.ate) }
  })
}

/**
 * Habilidades da ficha em ordem de atenção: quem está travado primeiro, depois
 * menor acerto, e sem tentativa no fim.
 * @param {({ skill: string } & Contagem)[]} habilidades
 * @param {{ skill: string }[]} travadoEm
 */
export function ordemDasHabilidades(habilidades, travadoEm) {
  const travadas = new Set((travadoEm || []).map(t => t.skill))
  const chave = h => {
    const p = percentual(h.acertos, h.tentativas)
    return [travadas.has(h.skill) ? 0 : 1, p === null ? 101 : p]
  }
  return [...(habilidades || [])].sort((x, y) => {
    const [a1, a2] = chave(x)
    const [b1, b2] = chave(y)
    return a1 - b1 || a2 - b2 || x.skill.localeCompare(y.skill, 'pt-BR')
  })
}

/**
 * Totais das semanas da ficha.
 * @param {(Contagem & { tempoRespondendoMs: number })[]} semanas
 */
export function totaisDaFicha(semanas) {
  const lista = Array.isArray(semanas) ? semanas : []
  const t = lista.reduce(
    (acc, s) => ({
      acertos: acc.acertos + s.acertos,
      tentativas: acc.tentativas + s.tentativas,
      tempoRespondendoMs: acc.tempoRespondendoMs + s.tempoRespondendoMs,
      semanasComJogo: acc.semanasComJogo + (s.tentativas > 0 ? 1 : 0),
    }),
    { acertos: 0, tentativas: 0, tempoRespondendoMs: 0, semanasComJogo: 0 }
  )
  return { ...t, percentual: percentual(t.acertos, t.tentativas) }
}

/**
 * Estado da tela da ficha.
 * @param {{ carregando?: boolean, erro?: { status?: number } | null, ficha?: { semanas: Contagem[] } | null }} e
 * @returns {'carregando' | 'nao-encontrado' | 'sem-acesso' | 'erro' | 'nunca-jogou' | 'ok'}
 */
export function estadoDaFicha({ carregando, erro, ficha } = {}) {
  if (erro) {
    if (erro.status === 404) return 'nao-encontrado'
    if (erro.status === 403) return 'sem-acesso'
    return 'erro'
  }
  if (carregando || !ficha) return 'carregando'
  if (!ficha.semanas.some(s => s.tentativas > 0)) return 'nunca-jogou'
  return 'ok'
}

/** Caminho da ficha, com os identificadores escapados (nunca aparecem na tela). */
export function caminhoDaFicha(classId, alunoId) {
  return `/turma/${encodeURIComponent(classId)}/aluno/${encodeURIComponent(alunoId)}`
}

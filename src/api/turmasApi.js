import { apiJson, jsonBody } from './httpClient'
import { normalizarProgresso } from '../utils/metaSemanal'

/**
 * Turmas e painel da turma (adapt2learn#150, roadmap R7).
 *
 * O isolamento é do backend: o professor recebe só as turmas dele, e o
 * `school_admin`, as da escola. A tela mostra o que vier, e nada além disso.
 * O painel não traz braço, grupo nem estudo (o modelo do backend recusa campo
 * extra), e a normalização aqui também não deixa passar campo desconhecido.
 */

/**
 * @typedef {import('../types/contrato').RespostaDe<'/api/classes'>} ListaDeTurmas
 * @typedef {import('../types/contrato').RespostaDe<'/api/classes/{class_id}/painel'>} PainelBruto
 * @typedef {import('../types/contrato').RespostaDe<'/api/classes/{class_id}/alunos/{aluno_id}'>} FichaBruta
 */

const texto = v => (typeof v === 'string' ? v : '')
const inteiro = v => (Number.isFinite(v) && v >= 0 ? Math.trunc(v) : 0)
const lista = v => (Array.isArray(v) ? v : [])

/**
 * @typedef {{ id: string, nome: string, serie: string, ativa: boolean,
 *   codigo: string | null, codigoExpiraEm: string | null, criadaEm: string | null }} TurmaNaLista
 */

const codigoDeTurma = v => (typeof v === 'string' && /^[0-9]{6}$/.test(v) ? v : null)
const dataIso = v => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null)

/**
 * Turma normalizada: só os campos que as telas usam, com tipo garantido. Código
 * fora do formato de 6 dígitos vira `null` (a tela não mostra código errado).
 * @param {unknown} bruta
 * @returns {TurmaNaLista | null}
 */
export function normalizarTurma(bruta) {
  const t = /** @type {Record<string, any>} */ (bruta ?? {})
  if (typeof t.id !== 'string' || !t.id) return null
  return {
    id: t.id,
    nome: texto(t.nome) || t.id,
    serie: texto(t.serie),
    ativa: t.ativa !== false,
    codigo: codigoDeTurma(t.codigo),
    codigoExpiraEm: dataIso(t.codigo_expira_em),
    criadaEm: dataIso(t.criada_em),
  }
}

/** @returns {Promise<TurmaNaLista[]>} */
export async function listarTurmas() {
  /** @type {ListaDeTurmas} */
  const turmas = await apiJson('/classes', undefined, 'Não foi possível carregar as turmas.')
  return lista(turmas)
    .map(normalizarTurma)
    .filter(t => t !== null)
}

/**
 * Cria uma turma na escola do token (a escola não vai no corpo), já com código.
 * @param {{ nome: string, serie?: string }} dados
 * @returns {Promise<TurmaNaLista>}
 */
export async function criarTurma({ nome, serie }) {
  /** @type {import('../types/contrato').CorpoDe<'/api/classes', 'POST'>} */
  const corpo = { nome: nome.trim(), serie: serie && serie.trim() ? serie.trim() : null }
  const criada = await apiJson(
    '/classes',
    { method: 'POST', ...jsonBody(corpo) },
    'Não foi possível criar a turma.'
  )
  const turma = normalizarTurma(criada)
  if (!turma) throw new Error('Não foi possível criar a turma.')
  return turma
}

/**
 * Gera um código novo; o anterior deixa de valer na hora.
 * @param {string} classId
 * @returns {Promise<{ codigo: string | null, codigoExpiraEm: string | null }>}
 */
export async function gerarCodigoNovo(classId) {
  const r = await apiJson(
    `/classes/${encodeURIComponent(classId)}/codigo`,
    { method: 'POST' },
    'Não foi possível gerar um código novo.'
  )
  return { codigo: codigoDeTurma(r?.codigo), codigoExpiraEm: dataIso(r?.codigo_expira_em) }
}

// `descricao` (adapt2learn#355): nome da habilidade, já cortado pelo backend
// em 120 caracteres. null quando o código não está no catálogo ou o backend é
// anterior à #355.
const descricao = v => texto(v).trim() || null

const habilidade = h => ({
  skill: texto(h?.skill),
  descricao: descricao(h?.descricao),
  acertos: inteiro(h?.acertos),
  tentativas: inteiro(h?.tentativas),
})

const travado = t => ({
  skill: texto(t?.skill),
  descricao: descricao(t?.descricao),
  errosSeguidos: inteiro(t?.erros_seguidos),
})

const recente = h => ({
  skill: texto(h?.skill),
  descricao: descricao(h?.descricao),
  bncc: lista(h?.bncc).filter(c => typeof c === 'string'),
  erros: inteiro(h?.erros),
  respostas: inteiro(h?.respostas),
  situacao: texto(h?.situacao),
})

/**
 * O mapa de habilidades da ficha (adapt2learn#896), com a regra já aplicada
 * pelo backend. Backend anterior, sem os campos: null, e a ficha fica como antes.
 * @param {Record<string, any>} f
 */
function mapaDaFicha(f) {
  if (!Array.isArray(f.habilidades_recentes) || !Array.isArray(f.habilidades_com_mais_erro)) {
    return null
  }
  return {
    minimoDeRespostas: inteiro(f.minimo_de_respostas) || 10,
    recentes: f.habilidades_recentes.map(recente).filter(h => h.skill),
    maiores: f.habilidades_com_mais_erro.map(recente).filter(h => h.skill),
  }
}

/** Uma semana da evolução (painel) ou da ficha. */
const semana = s => ({
  desde: dataIso(s?.desde),
  ate: dataIso(s?.ate),
  tentativas: inteiro(s?.tentativas),
  acertos: inteiro(s?.acertos),
  tempoRespondendoMs: inteiro(s?.tempo_respondendo_ms),
  habilidades: lista(s?.habilidades)
    .map(habilidade)
    .filter(h => h.skill),
})

/**
 * Painel normalizado: só os campos que a tela usa, com tipo garantido.
 * @param {unknown} bruto
 */
export function normalizarPainel(bruto) {
  const p = /** @type {Record<string, any>} */ (bruto ?? {})
  return {
    classId: texto(p.class_id),
    nome: texto(p.nome),
    janelaEmDias: inteiro(p.janela_em_dias) || 7,
    errosParaDestaque: inteiro(p.erros_seguidos_para_destaque) || 3,
    jogaram: inteiro(p.jogaram),
    naoJogaram: inteiro(p.nao_jogaram),
    habilidadesDaTurma: lista(p.habilidades_da_turma)
      .map(habilidade)
      .filter(h => h.skill),
    leituraCortada: p.leitura_cortada === true,
    // Meta semanal da escola (#151): null quando desligada.
    metaSemanalMinutos:
      Number.isInteger(p.meta_semanal_minutos) && p.meta_semanal_minutos > 0
        ? p.meta_semanal_minutos
        : null,
    // Semanas móveis de 7 dias, a mais antiga primeiro (adapt2learn#536).
    // Vazia com backend anterior à #536: a tela fica sem seta, como antes.
    evolucao: lista(p.evolucao).map(semana),
    alunos: lista(p.alunos)
      .filter(a => a && typeof a.aluno_id === 'string')
      .map(a => ({
        alunoId: a.aluno_id,
        nome: texto(a.nome),
        jogou: a.jogou_na_janela === true,
        tempoRespondendoMs: inteiro(a.tempo_respondendo_ms),
        tentativas: inteiro(a.tentativas),
        habilidades: lista(a.habilidades)
          .map(habilidade)
          .filter(h => h.skill),
        travadoEm: lista(a.travado_em)
          .map(travado)
          .filter(t => t.skill),
        meta: normalizarProgresso(a.meta_semanal),
      })),
  }
}

/**
 * @param {string} classId
 * @param {{ semanas?: number }} [opcoes] com `semanas: 2`, o painel traz a
 *   semana anterior em `evolucao`, para a seta subiu/caiu (adapt2learn#536).
 *   Backend anterior ignora o parâmetro.
 */
export async function painelDaTurma(classId, { semanas } = {}) {
  const id = encodeURIComponent(classId)
  const n = Number.isInteger(semanas) && semanas >= 1 && semanas <= 8 ? semanas : null
  /** @type {PainelBruto} */
  const bruto = await apiJson(
    n ? `/classes/${id}/painel?semanas=${n}` : `/classes/${id}/painel`,
    undefined,
    'Não foi possível carregar o painel da turma.'
  )
  return normalizarPainel(bruto)
}

/**
 * Ficha do aluno normalizada (adapt2learn#536, front #211). Sem braço, grupo
 * nem estudo: só os campos que a tela usa. O identificador do aluno serve de
 * chave e de caminho; na tela aparece o nome.
 * @param {unknown} bruta
 */
export function normalizarFicha(bruta) {
  const f = /** @type {Record<string, any>} */ (bruta ?? {})
  return {
    classId: texto(f.class_id),
    alunoId: texto(f.aluno_id),
    nome: texto(f.nome),
    janelaEmSemanas: inteiro(f.janela_em_semanas) || 8,
    errosParaDestaque: inteiro(f.erros_seguidos_para_destaque) || 3,
    semanas: lista(f.semanas).map(semana),
    habilidades: lista(f.habilidades)
      .map(habilidade)
      .filter(h => h.skill),
    travadoEm: lista(f.travado_em)
      .map(travado)
      .filter(t => t.skill),
    recentes: lista(f.recentes).map(r => ({
      quando: dataIso(r?.at),
      jogo: texto(r?.jogo).trim() || texto(r?.game_id),
      skill: texto(r?.skill),
      descricao: descricao(r?.descricao),
      acertou: r?.correct === true,
      tempoMs: Number.isFinite(r?.time_ms) && r.time_ms >= 0 ? r.time_ms : null,
    })),
    mapa: mapaDaFicha(f),
    leituraCortada: f.leitura_cortada === true,
  }
}

/**
 * @param {string} classId
 * @param {string} alunoId
 */
export async function fichaDoAluno(classId, alunoId) {
  /** @type {FichaBruta} */
  const bruta = await apiJson(
    `/classes/${encodeURIComponent(classId)}/alunos/${encodeURIComponent(alunoId)}`,
    undefined,
    'Não foi possível carregar a ficha do aluno.'
  )
  return normalizarFicha(bruta)
}

import { apiJson, jsonBody } from './httpClient'

/**
 * Questões geradas de um documento do professor: corrigir a questão
 * (adapt2learn#537, front #212), ver e ajustar a classificação
 * (adapt2learn#539) e o mapa de conceitos do documento (adapt2learn#540).
 * Só a área de criação, lazy, importa este módulo.
 *
 * O erro sobe como ApiError, com `status` e `detail` preservados: o editor
 * mostra o motivo do 422 e explica o 409 de escola com estudo.
 *
 * @typedef {import('../types/contrato').CorpoDe<'/api/documents/{doc_id}/examples/{question_id}', 'PATCH'>} CorpoDaCorrecao
 * @typedef {import('../types/contrato').RespostaDe<'/api/documents/{doc_id}/examples/{question_id}', 'PATCH'>} ExemploCorrigidoBruto
 * @typedef {import('../types/contrato').CorpoDe<'/api/documents/{doc_id}/examples/{question_id}/classificacao', 'PUT'>} CorpoDaClassificacao
 * @typedef {import('../types/contrato').RespostaDe<'/api/documents/{doc_id}/examples/{question_id}/classificacao', 'PUT'>} ClassificacaoBruta
 * @typedef {import('../types/contrato').RespostaDe<'/api/documents/{doc_id}/mapa'>} MapaBruto
 */

const texto = v => (typeof v === 'string' ? v : '')
const textoOuNull = v => (typeof v === 'string' && v.trim() ? v.trim() : null)
const lista = v => (Array.isArray(v) ? v : [])
const dataIso = v => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null)

/** Os valores fechados do backend (enums do pacote de pesquisa), em português. */
export const DIFICULDADES = /** @type {const} */ ([
  ['easy', 'Fácil'],
  ['medium', 'Média'],
  ['hard', 'Difícil'],
])
export const NIVEIS_DE_BLOOM = /** @type {const} */ ([
  ['remember', 'Lembrar'],
  ['understand', 'Compreender'],
  ['apply', 'Aplicar'],
  ['analyze', 'Analisar'],
  ['evaluate', 'Avaliar'],
  ['create', 'Criar'],
])
/** @type {Map<string, string>} */
const DIF = new Map(DIFICULDADES)
/** @type {Map<string, string>} */
const BLOOM = new Map(NIVEIS_DE_BLOOM)

/** Valor do enum, ou null se for outro (valor velho gravado fora do enum). */
const dificuldade = v => (typeof v === 'string' && DIF.has(v) ? v : null)
const bloom = v => (typeof v === 'string' && BLOOM.has(v) ? v : null)

export const rotuloDaDificuldade = v => DIF.get(v) ?? null
export const rotuloDoBloom = v => BLOOM.get(v) ?? null

const habilidade = h =>
  h && typeof h.codigo === 'string' && h.codigo.trim()
    ? { codigo: h.codigo.trim(), descricao: textoOuNull(h.descricao) }
    : null

const valoresDaClassificacao = c => ({
  habilidade: habilidade(c?.habilidade),
  conceito: textoOuNull(c?.conceito),
  dificuldade: dificuldade(c?.dificuldade),
  bloom: bloom(c?.bloom),
})

/**
 * Classificação da questão (adapt2learn#539). null quando a questão não tem
 * classificação (gerador simples ou documento antigo). Os campos de topo já
 * vêm com o ajuste do professor aplicado; `original` é o que a IA disse.
 * @param {unknown} bruta
 */
export function normalizarClassificacao(bruta) {
  if (!bruta || typeof bruta !== 'object') return null
  const c = /** @type {Record<string, any>} */ (bruta)
  return {
    ...valoresDaClassificacao(c),
    ajustadaPeloProfessor: c.ajustada_pelo_professor === true,
    ajustadaEm: dataIso(c.ajustada_em),
    original: valoresDaClassificacao(c.original),
  }
}

/**
 * Um exemplo do documento como a lista usa. Mantém o formato que a tela já
 * lia (question, math_*, alternatives), mais o que veio com #537 e #539.
 * @param {unknown} bruto
 */
export function normalizarExemplo(bruto) {
  const e = /** @type {Record<string, any>} */ (bruto ?? {})
  return {
    id: texto(e.id),
    question: texto(e.question),
    math_reasoning: texto(e.math_reasoning),
    math_formula: e.math_formula ?? '',
    math_solution:
      e.math_solution === null || e.math_solution === undefined ? '' : String(e.math_solution),
    alternatives: lista(e.alternatives).map(a => (a === null || a === undefined ? '' : String(a))),
    editado: e.editado === true,
    editadoEm: dataIso(e.editado_em),
    // undefined = backend anterior à #539 (a tela não mostra o bloco);
    // null = a questão não tem classificação (gerador simples).
    classificacao: 'classificacao' in e ? normalizarClassificacao(e.classificacao) : undefined,
    // Item gravado por uma rota própria, como a contagem de sílabas
    // (adapt2learn#648, front #250). null = item sem marca, como antes.
    marca: textoOuNull(e.marca),
  }
}

/**
 * Corrige a questão gerada (adapt2learn#537). O backend grava
 * math_solution = alternatives[correta] e recusa (422) alternativa fora do
 * número, repetida ou número de alternativas diferente do item.
 * @param {string} docId
 * @param {string} questionId
 * @param {CorpoDaCorrecao} corpo
 */
export async function corrigirQuestao(docId, questionId, corpo) {
  /** @type {ExemploCorrigidoBruto} */
  const r = await apiJson(
    `/documents/${encodeURIComponent(docId)}/examples/${encodeURIComponent(questionId)}?phase=session`,
    { method: 'PATCH', ...jsonBody(corpo) },
    'Não foi possível salvar a correção.'
  )
  return normalizarExemplo(r)
}

/**
 * Ajusta a classificação (adapt2learn#539). Grava só o ajuste do professor;
 * o que a IA classificou nunca muda, e nenhum método lê o ajuste.
 * @param {string} docId
 * @param {string} questionId
 * @param {{ habilidade: string | null, conceito: string | null, dificuldade: string | null, bloom: string | null }} valores
 */
export async function ajustarClassificacao(docId, questionId, valores) {
  /** @type {CorpoDaClassificacao} */
  const corpo = {
    habilidade: valores.habilidade?.trim() ? valores.habilidade.trim().toUpperCase() : null,
    conceito: valores.conceito?.trim() ? valores.conceito.trim() : null,
    dificuldade: /** @type {any} */ (dificuldade(valores.dificuldade)),
    bloom: /** @type {any} */ (bloom(valores.bloom)),
  }
  /** @type {ClassificacaoBruta} */
  const r = await apiJson(
    `/documents/${encodeURIComponent(docId)}/examples/${encodeURIComponent(questionId)}/classificacao`,
    { method: 'PUT', ...jsonBody(corpo) },
    'Não foi possível salvar a classificação.'
  )
  return normalizarClassificacao(r)
}

/**
 * Mapa de conceitos normalizado (adapt2learn#540). Os conceitos já vêm
 * ordenados por camada (0 = sem pré-requisito) e com ciclo resolvido no
 * backend; aqui só se agrupa por camada e se resolve id → nome.
 * @param {unknown} bruto
 */
export function normalizarMapa(bruto) {
  const m = /** @type {Record<string, any>} */ (bruto ?? {})
  const conceitos = lista(m.conceitos)
    .filter(c => c && typeof c.id === 'string' && c.id)
    .map(c => ({
      id: c.id,
      nome: texto(c.nome).trim() || c.id,
      camada: Number.isInteger(c.camada) && c.camada >= 0 ? c.camada : 0,
      trechos: lista(c.trechos).map(texto).filter(Boolean),
      habilidades: lista(c.habilidades).map(texto).filter(Boolean),
    }))
  const porId = new Map(conceitos.map(c => [c.id, c]))
  const prerequisitos = lista(m.prerequisitos)
    .filter(p => porId.has(p?.de) && porId.has(p?.para))
    .map(p => ({ de: p.de, para: p.para }))
  const descricoes = new Map(
    lista(m.habilidades)
      .map(habilidade)
      .filter(Boolean)
      .map(h => [h.codigo, h.descricao])
  )
  // "requer": de quem cada conceito depende (as arestas vão de → para, e o
  // backend define `para` como o conceito que precisa de `de`).
  const requer = new Map(conceitos.map(c => [c.id, []]))
  for (const p of prerequisitos) requer.get(p.para).push(porId.get(p.de).nome)
  const camadas = []
  for (const c of conceitos) {
    if (!camadas[c.camada]) camadas[c.camada] = []
    camadas[c.camada].push({
      ...c,
      requer: requer.get(c.id),
      habilidades: c.habilidades.map(codigo => ({
        codigo,
        descricao: descricoes.get(codigo) ?? null,
      })),
    })
  }
  return {
    camadas: camadas.filter(Boolean),
    totalDeConceitos: conceitos.length,
    totalDePrerequisitos: prerequisitos.length,
  }
}

/**
 * @param {string} docId
 * @returns {Promise<ReturnType<typeof normalizarMapa> | null>} null quando o
 *   documento não tem mapa (404 com detail "sem_mapa").
 */
export async function mapaDoDocumento(docId) {
  try {
    /** @type {MapaBruto} */
    const r = await apiJson(
      `/documents/${encodeURIComponent(docId)}/mapa`,
      undefined,
      'Não foi possível carregar o mapa de conceitos.'
    )
    return normalizarMapa(r)
  } catch (err) {
    if (err?.status === 404 && err?.detail === 'sem_mapa') return null
    throw err
  }
}

/**
 * Exemplos da fase de sessão do documento, normalizados.
 * @param {string} docId
 */
export async function listarExemplos(docId) {
  /** @type {import('../types/contrato').RespostaDe<'/api/documents/{doc_id}/examples'>} */
  const r = await apiJson(
    `/documents/${encodeURIComponent(docId)}/examples?phase=session`,
    undefined,
    'Não foi possível carregar exemplos.'
  )
  return lista(r)
    .map(normalizarExemplo)
    .filter(e => e.id)
}

const inteiroNaoNegativo = v => (Number.isInteger(v) && v >= 0 ? v : 0)
const ids = v => lista(v).filter(x => typeof x === 'string' && x)

/**
 * A grade "Explorar o documento" (adapt2learn#546, front #215), normalizada.
 * Habilidade BNCC × dificuldade; célula vazia é buraco. `turma` só existe
 * quando se pede uma turma, e em cada habilidade só quando um código casa.
 * @param {unknown} bruta
 */
export function normalizarExploracao(bruta) {
  const e = /** @type {Record<string, any>} */ (bruta ?? {})
  const dificuldades = lista(e.dificuldades).filter(d => DIF.has(d))
  const t = e.turma && typeof e.turma === 'object' ? e.turma : null
  return {
    documentId: texto(e.document_id),
    dificuldades: dificuldades.length ? dificuldades : ['easy', 'medium', 'hard'],
    habilidades: lista(e.habilidades)
      .filter(h => h && typeof h.codigo === 'string' && h.codigo.trim())
      .map(h => {
        const celulas = h.celulas && typeof h.celulas === 'object' ? h.celulas : {}
        return {
          codigo: h.codigo.trim(),
          descricao: textoOuNull(h.descricao),
          anos: lista(h.anos).filter(a => Number.isInteger(a)),
          componente: textoOuNull(h.componente),
          etapa: textoOuNull(h.etapa),
          noCatalogo: h.no_catalogo_bncc === true,
          conceitos: lista(h.conceitos).map(texto).filter(Boolean),
          celulas: {
            easy: ids(celulas.easy),
            medium: ids(celulas.medium),
            hard: ids(celulas.hard),
          },
          buracos: lista(h.buracos).filter(d => DIF.has(d)),
          semDificuldade: ids(h.sem_dificuldade),
          total: inteiroNaoNegativo(h.total),
          ajustadasPeloProfessor: inteiroNaoNegativo(h.ajustadas_pelo_professor),
          turma:
            h.turma && typeof h.turma === 'object'
              ? {
                  acertos: inteiroNaoNegativo(h.turma.acertos),
                  tentativas: inteiroNaoNegativo(h.turma.tentativas),
                }
              : null,
        }
      }),
    semClassificacao: ids(e.sem_classificacao),
    semHabilidade: ids(e.sem_habilidade),
    temMapa: e.tem_mapa === true,
    totalDeBuracos: inteiroNaoNegativo(e.total_de_buracos),
    totalDeQuestoes: inteiroNaoNegativo(e.total_de_questoes),
    explicacao: textoOuNull(e.explicacao),
    turma: t
      ? {
          classId: texto(t.class_id),
          nome: texto(t.nome),
          janelaEmDias: inteiroNaoNegativo(t.janela_em_dias) || 7,
          leituraCortada: t.leitura_cortada === true,
          foraDoDocumento: lista(t.fora_do_documento)
            .filter(f => f && typeof f.codigo === 'string' && f.codigo)
            .map(f => ({
              codigo: f.codigo,
              descricao: textoOuNull(f.descricao),
              acertos: inteiroNaoNegativo(f.acertos),
              tentativas: inteiroNaoNegativo(f.tentativas),
            })),
        }
      : null,
  }
}

/**
 * @param {string} docId
 * @param {{ classId?: string | null }} [opcoes] a turma para pintar o acerto
 */
export async function explorarDocumento(docId, { classId } = {}) {
  const doc = encodeURIComponent(docId)
  /** @type {import('../types/contrato').RespostaDe<'/api/documents/{doc_id}/explorar'>} */
  const r = await apiJson(
    classId
      ? `/documents/${doc}/explorar?class_id=${encodeURIComponent(classId)}`
      : `/documents/${doc}/explorar`,
    undefined,
    'Não foi possível montar a grade do documento.'
  )
  return normalizarExploracao(r)
}

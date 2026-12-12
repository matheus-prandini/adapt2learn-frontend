import { apiJson } from './httpClient'

/**
 * A BNCC do ano para o professor (front #219, adapt2learn#559): `GET /bncc`.
 * Só exibição, sem IA. Com `classId`, cada habilidade traz as questões da
 * escola, os documentos que o professor abre e o acerto da turma.
 *
 * Só a tela "BNCC do ano", lazy, importa este módulo.
 *
 * @typedef {import('../types/contrato').RespostaDe<'/api/bncc'>} BnccBruta
 * @typedef {import('../types/contrato').QueryDe<'/api/bncc'>} QueryDaBncc
 */

const texto = v => (typeof v === 'string' ? v.trim() : '')
const textoOuNull = v => texto(v) || null
const lista = v => (Array.isArray(v) ? v : [])
const inteiroNaoNegativo = v => (Number.isInteger(v) && v >= 0 ? v : 0)

/**
 * @typedef {{ documentId: string, nome: string, questoes: number }} DocumentoDaHabilidade
 * @typedef {{ acertos: number, tentativas: number }} AcertoDaHabilidade
 * @typedef {{
 *   codigo: string, texto: string, anos: number[],
 *   unidadeTematica: string | null, campoDeAtuacao: string | null,
 *   praticaDeLinguagem: string | null, competenciaEspecifica: number | null,
 *   objetosDeConhecimento: string[], paginaPdf: number | null,
 *   questoes: number | null, documentos: DocumentoDaHabilidade[] | null,
 *   acertoTurma: AcertoDaHabilidade | null,
 * }} HabilidadeDoAno
 * @typedef {{ nome: string, habilidades: HabilidadeDoAno[] }} GrupoDoAno
 * @typedef {{
 *   ano: string, disciplina: string, componente: string,
 *   totalDeHabilidades: number, grupos: GrupoDoAno[], fonte: string,
 *   turma: { classId: string, nome: string, janelaEmDias: number, leituraCortada: boolean } | null,
 * }} BnccDoAno
 */

/**
 * Normaliza a resposta: campo ausente ou de tipo errado vira o vazio do tipo,
 * e `null` (sem turma) continua `null`, nunca zero.
 * @param {any} r
 * @returns {BnccDoAno}
 */
export function normalizarBnccDoAno(r) {
  const b = r && typeof r === 'object' ? r : {}
  const t = b.turma && typeof b.turma === 'object' ? b.turma : null
  return {
    ano: texto(b.ano),
    disciplina: texto(b.disciplina),
    componente: texto(b.componente),
    totalDeHabilidades: inteiroNaoNegativo(b.total_de_habilidades),
    fonte: texto(b.fonte),
    grupos: lista(b.grupos)
      .filter(g => g && typeof g === 'object')
      .map(g => ({
        nome: texto(g.nome) || 'Outras habilidades',
        habilidades: lista(g.habilidades)
          .filter(h => h && typeof h.codigo === 'string' && h.codigo.trim())
          .map(h => ({
            codigo: h.codigo.trim(),
            texto: texto(h.texto),
            anos: lista(h.anos).filter(a => Number.isInteger(a)),
            unidadeTematica: textoOuNull(h.unidade_tematica),
            campoDeAtuacao: textoOuNull(h.campo_de_atuacao),
            praticaDeLinguagem: textoOuNull(h.pratica_de_linguagem),
            competenciaEspecifica: Number.isInteger(h.competencia_especifica)
              ? h.competencia_especifica
              : null,
            objetosDeConhecimento: lista(h.objetos_de_conhecimento).map(texto).filter(Boolean),
            paginaPdf: Number.isInteger(h.pagina_pdf) ? h.pagina_pdf : null,
            questoes: Number.isInteger(h.questoes) ? Math.max(0, h.questoes) : null,
            documentos: Array.isArray(h.documentos)
              ? h.documentos
                  .filter(d => d && typeof d.document_id === 'string' && d.document_id)
                  .map(d => ({
                    documentId: d.document_id,
                    nome: texto(d.nome),
                    questoes: inteiroNaoNegativo(d.questoes),
                  }))
              : null,
            acertoTurma:
              h.acerto_turma && typeof h.acerto_turma === 'object'
                ? {
                    acertos: inteiroNaoNegativo(h.acerto_turma.acertos),
                    tentativas: inteiroNaoNegativo(h.acerto_turma.tentativas),
                  }
                : null,
          })),
      }))
      .filter(g => g.habilidades.length > 0),
    turma: t
      ? {
          classId: texto(t.class_id),
          nome: texto(t.nome),
          janelaEmDias: inteiroNaoNegativo(t.janela_em_dias) || 7,
          leituraCortada: t.leitura_cortada === true,
        }
      : null,
  }
}

/**
 * @param {{ ano: string, disciplina: 'matematica' | 'lingua_portuguesa', classId?: string | null }} filtro
 * @returns {Promise<BnccDoAno>}
 */
export async function lerBnccDoAno({ ano, disciplina, classId = null }) {
  /** @type {QueryDaBncc} */
  const query = { ano, disciplina }
  if (classId) query.class_id = classId
  const qs = new URLSearchParams(/** @type {Record<string, string>} */ (query)).toString()
  /** @type {BnccBruta} */
  const r = await apiJson(`/bncc?${qs}`, undefined, 'Não foi possível carregar a BNCC do ano.')
  return normalizarBnccDoAno(r)
}

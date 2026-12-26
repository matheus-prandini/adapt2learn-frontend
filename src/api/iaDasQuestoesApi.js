import { apiFetch, apiJson, jsonBody, parseJsonOrThrow } from './httpClient'

/**
 * A IA que cria as questões (adapt2learn#849): a lista e o "auto" da
 * plataforma, a escolha da escola e a do professor no envio do documento. Só
 * telas lazy importam isto. O erro sobe com `status` e `detail` (o 422 traz
 * `problemas`, cada um com o campo): a tela traduz com `mensagemDaRecusa`.
 *
 * @typedef {import('../types/contrato').RespostaDe<'/api/plataforma/ia-das-questoes'>} IaDaPlataforma
 * @typedef {import('../types/contrato').CorpoDe<'/api/plataforma/ia-das-questoes', 'PUT'>} GravarIaDaPlataforma
 * @typedef {import('../types/contrato').RespostaDe<'/api/plataforma/ia-das-questoes/mudancas'>} MudancasDaIa
 * @typedef {import('../types/contrato').RespostaDe<'/api/escola/ia-das-questoes'>} IaDaEscola
 * @typedef {import('../types/contrato').CorpoDe<'/api/escola/ia-das-questoes', 'PUT'>} EscolhasDaEscola
 */

/** @returns {Promise<IaDaPlataforma>} */
export function lerIaDaPlataforma() {
  return apiJson('/plataforma/ia-das-questoes', undefined, 'Não foi possível ler as IAs aprovadas.')
}

/**
 * O PUT substitui a config inteira. `versao_lida` é a que a tela mostrava.
 * @param {GravarIaDaPlataforma} pedido
 * @returns {Promise<IaDaPlataforma>}
 */
export function gravarIaDaPlataforma(pedido) {
  return apiJson(
    '/plataforma/ia-das-questoes',
    { method: 'PUT', ...jsonBody(pedido) },
    'Não foi possível gravar as IAs aprovadas.'
  )
}

/** @returns {Promise<MudancasDaIa>} */
export function lerMudancasDaIa() {
  return apiJson(
    '/plataforma/ia-das-questoes/mudancas',
    undefined,
    'Não foi possível ler as mudanças.'
  )
}

/** @returns {Promise<IaDaEscola>} */
export function lerIaDaEscola() {
  return apiJson(
    '/escola/ia-das-questoes',
    undefined,
    'Não foi possível ler a IA que cria as questões.'
  )
}

/**
 * O PUT substitui todas as escolhas; etapa ausente volta ao automático.
 * @param {EscolhasDaEscola} pedido
 * @returns {Promise<IaDaEscola>}
 */
export function gravarIaDaEscola(pedido) {
  return apiJson(
    '/escola/ia-das-questoes',
    { method: 'PUT', ...jsonBody(pedido) },
    'Não foi possível gravar a escolha.'
  )
}

/**
 * Envia um documento. `ia` só vai quando o professor escolheu uma.
 * @param {{ file: File, discipline: string, subarea: string, ia?: string }} dados
 * @returns {Promise<any>}
 */
export async function enviarDocumento({ file, discipline, subarea, ia }) {
  const form = new FormData()
  form.append('file', file)
  form.append('discipline', discipline)
  form.append('subarea', subarea)
  if (ia) form.append('ia', ia)
  const res = await apiFetch('/upload', { method: 'POST', body: form })
  return parseJsonOrThrow(res, 'Erro ao enviar documento.')
}

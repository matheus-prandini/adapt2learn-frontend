import { apiJson, jsonBody } from './httpClient'

/**
 * Aprovação de professor (backend #85, issue #77). As duas rotas abrem para
 * quem tem a marca `platform_admin` e, desde a adapt2learn#121, para o
 * `school_admin` (só pendente da escola dele). A tela descobre pela resposta:
 * 403 aqui quer dizer "não é você quem aprova", não erro.
 */

/** Papéis que a tela oferece. O backend aceita também `admin`, de propósito fora daqui. */
export const PAPEL_APROVADO = 'teacher'
export const PAPEL_RECUSADO = 'student'
/** Direção ou coordenação da escola (adapt2learn#121). Só a marca `platform_admin` concede. */
export const PAPEL_COORDENACAO = 'school_admin'

/**
 * As decisões que a aba oferece a quem está vendo, em ordem (front #69).
 * Todo aprovador aprova ou mantém como aluno. Só quem tem a marca
 * `platform_admin` (no `/me`) vê também "Aprovar como coordenação": o
 * `school_admin` receberia 403 do backend, e a tela não oferece o que ele não
 * pode fazer. Quem recusa de fato continua sendo a API.
 *
 * @param {{ platform_admin?: unknown } | null | undefined} perfil
 * @returns {Array<{ papel: string, rotulo: string, aviso: string }>}
 */
export function decisoesDoAprovador(perfil) {
  const decisoes = [
    { papel: PAPEL_APROVADO, rotulo: 'Aprovar', aviso: 'Professor aprovado.' },
    { papel: PAPEL_RECUSADO, rotulo: 'Manter como aluno', aviso: 'Cadastro mantido como aluno.' },
  ]
  if (perfil?.platform_admin === true) {
    decisoes.splice(1, 0, {
      papel: PAPEL_COORDENACAO,
      rotulo: 'Aprovar como coordenação',
      aviso: 'Aprovado como coordenação da escola.',
    })
  }
  return decisoes
}

/** @returns {Promise<Array<{uid: string, name?: string|null, mail?: string|null, school_id?: string|null}>>} */
export async function listarProfessoresPendentes() {
  const lista = await apiJson(
    '/papeis/pendentes',
    undefined,
    'Não foi possível carregar os professores pendentes.'
  )
  return Array.isArray(lista) ? lista : []
}

/**
 * @param {string} uid
 * @param {import('../types/contrato').CorpoDe<'/api/papeis/{uid}', 'POST'>} corpo
 */
export function concederPapel(uid, corpo) {
  return apiJson(
    `/papeis/${encodeURIComponent(uid)}`,
    { method: 'POST', ...jsonBody(corpo) },
    'Não foi possível alterar o papel.'
  )
}

/**
 * Estado da aba a partir do resultado da listagem. Puro, para ser testado sem DOM.
 *
 * @param {{ lista?: unknown[], erro?: { status?: number, message?: string } }} r
 * @returns {{ tipo: 'sem-permissao' } | { tipo: 'erro', mensagem: string } | { tipo: 'vazio' } | { tipo: 'lista', itens: unknown[] }}
 */
export function estadoDosPendentes({ lista, erro } = {}) {
  if (erro) {
    if (erro.status === 403) return { tipo: 'sem-permissao' }
    return { tipo: 'erro', mensagem: erro.message || 'Erro inesperado.' }
  }
  if (!lista || lista.length === 0) return { tipo: 'vazio' }
  return { tipo: 'lista', itens: lista }
}

/** O motivo vai para a auditoria; o backend exige de 3 a 500 caracteres. */
export function motivoValido(motivo) {
  const t = (motivo || '').trim()
  return t.length >= 3 && t.length <= 500
}

/**
 * Sonda da marca `platform_admin`: `GET /papeis/pendentes` só abre para quem a
 * tem. Usada pelas telas do catálogo de jogos (adapt2learn#180), porque o
 * `/me` não devolve a marca. Se a guarda dessa rota mudar, a sonda muda junto.
 *
 * @returns {Promise<{ ok: true } | { erro: { status?: number, message?: string } }>}
 */
export function sondarMarcaDePlataforma() {
  return apiJson('/papeis/pendentes', undefined, 'Não foi possível confirmar a permissão.').then(
    () => ({ ok: true }),
    e => {
      const erro = /** @type {{ status?: unknown, message?: unknown }} */ (e ?? {})
      return {
        erro: {
          status: typeof erro.status === 'number' ? erro.status : undefined,
          message: typeof erro.message === 'string' ? erro.message : undefined,
        },
      }
    }
  )
}

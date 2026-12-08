import { apiJsonPublico } from './httpClient'

/**
 * Lista de escolas do cadastro (adapt2learn#119, roadmap R1: escola nova entra
 * sem deploy do frontend). `GET /schools` é aberta (o cadastro roda antes do
 * login) e devolve só id e nome das escolas ativas ou em piloto.
 *
 * Sem lista fixa de reserva, de propósito: se a chamada falhar, quem chama
 * mostra o erro. Uma lista embutida esconderia escola nova e mostraria escola
 * encerrada, sem ninguém perceber.
 *
 * @typedef {import('../types/contrato').RespostaDe<'/api/schools'>} ListaBruta
 * @typedef {{ id: string, nome: string }} Escola
 */

export const ERRO_AO_LISTAR_ESCOLAS = 'Não foi possível carregar a lista de escolas.'

/**
 * Só o que a tela usa, com tipo garantido: id não vazio, nome (o id, se faltar),
 * sem id repetido, na ordem em que a API devolveu.
 * @param {unknown} bruto
 * @returns {Escola[]}
 */
export function normalizarEscolas(bruto) {
  if (!Array.isArray(bruto)) return []
  const vistos = new Set()
  const escolas = []
  for (const item of bruto) {
    const id = typeof item?.id === 'string' ? item.id : ''
    if (!id.trim() || vistos.has(id)) continue
    vistos.add(id)
    const nome = typeof item.nome === 'string' && item.nome.trim() ? item.nome : id
    escolas.push({ id, nome })
  }
  return escolas
}

/** @returns {Promise<Escola[]>} */
export async function listarEscolas() {
  /** @type {ListaBruta} */
  const bruto = await apiJsonPublico('/schools', ERRO_AO_LISTAR_ESCOLAS)
  return normalizarEscolas(bruto)
}

/** @type {Promise<Escola[]> | null} */
let emAndamento = null

/**
 * A lista, buscada uma vez por carga da página e compartilhada por quem pedir
 * (cadastro, filtros e cartões do admin). Uma falha não fica guardada: o
 * próximo pedido tenta de novo.
 * @returns {Promise<Escola[]>}
 */
export function escolasDoCadastro() {
  if (!emAndamento) {
    emAndamento = listarEscolas().catch(err => {
      emAndamento = null
      throw err
    })
  }
  return emAndamento
}

/** Só para teste: esquece a lista guardada. */
export function esquecerEscolas() {
  emAndamento = null
}

// Regras da seção "O que os alunos veem" em Minha escola (front #145, parte A;
// adapt2learn#363). Fora do componente para serem testadas sem DOM.
//
// A seleção de cada tipo é `null` (todos, o padrão) ou uma lista de nomes.
// Lista vazia é o oposto de `null`: deixa os alunos sem nada daquele tipo, e
// por isso a tela recusa antes de gravar.
import { normalizeContentKey } from './contentOptions'

/** @typedef {'jogos' | 'disciplinas' | 'subareas'} TipoDaOferta */
/** @typedef {{ jogos: string[] | null, disciplinas: string[] | null, subareas: string[] | null }} SelecaoDaOferta */

export const TIPOS_DA_OFERTA = /** @type {const} */ (['jogos', 'disciplinas', 'subareas'])

export const FRASE_DO_ESTUDO =
  'Esta escola participa de um estudo: a oferta é definida pela equipe da pesquisa.'

/** @type {Readonly<SelecaoDaOferta>} */
export const TUDO_LIBERADO = Object.freeze({ jogos: null, disciplinas: null, subareas: null })

/**
 * Quem vê a seção e como: `oculta` (professor, aluno), `leitura` (escola com
 * estudo, salvo a marca platform_admin, que o backend deixa passar) ou
 * `edicao` (coordenação da escola).
 * @param {{ role?: unknown, platform_admin?: unknown } | null | undefined} perfil
 * @param {boolean} comEstudo
 * @returns {'oculta' | 'leitura' | 'edicao'}
 */
export function modoDaSecao(perfil, comEstudo) {
  const plataforma = perfil?.platform_admin === true
  if (perfil?.role !== 'school_admin' && !plataforma) return 'oculta'
  if (comEstudo && !plataforma) return 'leitura'
  return 'edicao'
}

/** Lista de textos sem vazio e sem repetir (acento e caixa não contam), na ordem em que vieram. */
function semRepetir(lista, chave) {
  const vistos = new Set()
  const saida = []
  for (const v of lista) {
    if (typeof v !== 'string' || !v.trim()) continue
    const k = chave(v.trim())
    if (vistos.has(k)) continue
    vistos.add(k)
    saida.push(v.trim())
  }
  return saida
}

const chaveDoTipo = {
  jogos: v => v,
  disciplinas: normalizeContentKey,
  subareas: normalizeContentKey,
}

/**
 * Lê a oferta configurada (resposta da rota da #363) como seleção. Campo
 * ausente ou que não é lista vira `null` (todos), como o backend lê.
 * @param {unknown} bruta
 * @returns {SelecaoDaOferta & { comEstudo: boolean }}
 */
export function normalizarOfertaConfigurada(bruta) {
  const o = /** @type {Record<string, unknown>} */ (bruta ?? {})
  /** @type {any} */
  const saida = { comEstudo: o.com_estudo === true }
  for (const tipo of TIPOS_DA_OFERTA) {
    const v = o[tipo]
    saida[tipo] = Array.isArray(v) ? semRepetir(v, chaveDoTipo[tipo]) : null
  }
  return saida
}

/**
 * Marca ou desmarca um item. Marcar a partir de "Todos" começa uma seleção
 * só com ele; o "Todos" é escolha à parte (`escolherTodos`).
 * @param {SelecaoDaOferta} selecao
 * @param {TipoDaOferta} tipo
 * @param {string} item
 * @returns {SelecaoDaOferta}
 */
export function alternarItem(selecao, tipo, item) {
  const atual = selecao[tipo] ?? []
  const k = chaveDoTipo[tipo](item)
  const tem = atual.some(v => chaveDoTipo[tipo](v) === k)
  const nova = tem ? atual.filter(v => chaveDoTipo[tipo](v) !== k) : [...atual, item]
  return { ...selecao, [tipo]: nova }
}

/**
 * "Todos" (`true`) ou começar a escolher (`false`, lista vazia até marcar).
 * @param {SelecaoDaOferta} selecao
 * @param {TipoDaOferta} tipo
 * @param {boolean} todos
 */
export function escolherTodos(selecao, tipo, todos) {
  return { ...selecao, [tipo]: todos ? null : [] }
}

/** `true` quando o item está liberado na seleção (com "Todos", sempre). */
export function estaMarcado(selecao, tipo, item) {
  const lista = selecao[tipo]
  if (lista === null) return true
  const k = chaveDoTipo[tipo](item)
  return lista.some(v => chaveDoTipo[tipo](v) === k)
}

const VAZIO = {
  jogos: 'Escolha pelo menos um jogo, ou marque "Todos". Sem jogo, os alunos não têm o que jogar.',
  disciplinas:
    'Escolha pelo menos uma disciplina, ou marque "Todas". Sem disciplina, os jogos ficam sem questões.',
  subareas:
    'Escolha pelo menos uma subárea, ou marque "Todas". Sem subárea, os jogos ficam sem questões.',
}

/**
 * O que impede gravar, em português, por tipo. Vazio = pode gravar.
 * @param {SelecaoDaOferta} selecao
 * @returns {Partial<Record<TipoDaOferta, string>>}
 */
export function problemasDaOferta(selecao) {
  /** @type {Partial<Record<TipoDaOferta, string>>} */
  const problemas = {}
  for (const tipo of TIPOS_DA_OFERTA) {
    if (Array.isArray(selecao[tipo]) && selecao[tipo].length === 0) problemas[tipo] = VAZIO[tipo]
  }
  return problemas
}

/**
 * O corpo do PUT: listas sem repetir, `null` para "Todos".
 * @param {SelecaoDaOferta} selecao
 * @returns {SelecaoDaOferta}
 */
export function ofertaParaGravar(selecao) {
  /** @type {any} */
  const corpo = {}
  for (const tipo of TIPOS_DA_OFERTA) {
    const v = selecao[tipo]
    corpo[tipo] = Array.isArray(v) ? semRepetir(v, chaveDoTipo[tipo]) : null
  }
  return corpo
}

const NOMES = {
  jogos: ['jogo', 'jogos', 'todos os jogos'],
  disciplinas: ['disciplina', 'disciplinas', 'todas as disciplinas'],
  subareas: ['subárea', 'subáreas', 'todas as subáreas'],
}

function trecho(tipo, lista) {
  const [um, varios, todos] = NOMES[tipo]
  if (lista === null) return todos
  return `${lista.length} ${lista.length === 1 ? um : varios}`
}

function juntar(partes) {
  if (partes.length <= 1) return partes.join('')
  return `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`
}

/**
 * A frase da confirmação, em linguagem simples:
 * "Os alunos da escola vão ver 3 jogos, 2 disciplinas e todas as subáreas."
 * @param {SelecaoDaOferta} selecao
 */
export function fraseDoEfeito(selecao) {
  const s = ofertaParaGravar(selecao)
  if (TIPOS_DA_OFERTA.every(t => s[t] === null)) {
    return 'Os alunos da escola vão ver todos os jogos e todo o conteúdo.'
  }
  return `Os alunos da escola vão ver ${juntar(TIPOS_DA_OFERTA.map(t => trecho(t, s[t])))}.`
}

/**
 * Nome do jogo para mostrar, nunca o id cru quando o catálogo o conhece.
 * @param {{ id: string, name?: string }[]} catalogo
 */
export function nomeDoJogo(catalogo, id) {
  const jogo = (catalogo ?? []).find(j => j?.id === id)
  return typeof jogo?.name === 'string' && jogo.name.trim() ? jogo.name.trim() : id
}

/** `true` quando a seleção mudou em relação à gravada (acento e caixa não contam). */
export function mudouAOferta(gravada, selecao) {
  const a = ofertaParaGravar(gravada)
  const b = ofertaParaGravar(selecao)
  return TIPOS_DA_OFERTA.some(tipo => {
    if (a[tipo] === null || b[tipo] === null) return a[tipo] !== b[tipo]
    const ka = new Set(a[tipo].map(chaveDoTipo[tipo]))
    const kb = new Set(b[tipo].map(chaveDoTipo[tipo]))
    return ka.size !== kb.size || [...ka].some(k => !kb.has(k))
  })
}

/**
 * Erro da gravação em português. 409 é escola com estudo (o detail do backend
 * começa por "Escola com estudo") ou outro conflito, cujo detail já vem em
 * português (cadastro inválido, edição concorrente); 403, conta sem
 * permissão; 422, o detalhe da validação do backend quando é texto.
 * @param {{ status?: number, detail?: unknown, message?: string } | null | undefined} erro
 */
export function mensagemDaOferta(erro) {
  const status = erro?.status
  const detalhe = typeof erro?.detail === 'string' ? erro.detail.trim() : ''
  if (status === 409) {
    return detalhe && !/^escola com estudo/i.test(detalhe) ? detalhe : FRASE_DO_ESTUDO
  }
  if (status === 403) return 'Só a coordenação da escola muda o que os alunos veem.'
  if (status === 422 && detalhe) return detalhe
  if (typeof status === 'number' && status >= 500) {
    return 'Não foi possível gravar agora. Tente de novo em instantes.'
  }
  return erro?.message || 'Não foi possível gravar a oferta.'
}

/**
 * As opções de cada tipo para a coordenação marcar: o catálogo da escola
 * (jogos de GET /games; disciplinas e subáreas dos documentos e do banco de
 * palavras) mais o que já está gravado e sumiu do catálogo, para poder ser
 * desmarcado. Subárea é uma lista só: na oferta ela vale para qualquer
 * disciplina. Ordem pt-BR, sem repetir (acento e caixa não contam).
 * @param {{ jogos: { id: string, name?: string }[], catalogo: { disciplines: string[], getSubareas: (d: string) => string[] } }} base
 * @param {SelecaoDaOferta} gravada
 * @returns {{ jogos: { id: string, nome: string }[], disciplinas: string[], subareas: string[] }}
 */
export function opcoesDaSecao(base, gravada) {
  const jogosDoCatalogo = (base?.jogos ?? []).filter(j => typeof j?.id === 'string' && j.id)
  const ids = semRepetir([...jogosDoCatalogo.map(j => j.id), ...(gravada?.jogos ?? [])], v => v)
  const jogos = ids
    .map(id => ({ id, nome: nomeDoJogo(jogosDoCatalogo, id) }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

  const disciplinasDoCatalogo = base?.catalogo?.disciplines ?? []
  const subareasDoCatalogo = disciplinasDoCatalogo.flatMap(d => base.catalogo.getSubareas(d))
  const ordenar = lista => lista.sort((a, b) => a.localeCompare(b, 'pt-BR'))
  return {
    jogos,
    disciplinas: ordenar(
      semRepetir([...disciplinasDoCatalogo, ...(gravada?.disciplinas ?? [])], normalizeContentKey)
    ),
    subareas: ordenar(
      semRepetir([...subareasDoCatalogo, ...(gravada?.subareas ?? [])], normalizeContentKey)
    ),
  }
}

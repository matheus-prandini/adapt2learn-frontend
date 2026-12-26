// Regras do E2E da homologação (front #82), fora do Playwright para serem
// testadas pelo vitest sem rede.

/** Parâmetros que os bundles externos leem da query string. Não renomear. */
export const PARAMETROS_DO_JOGO = Object.freeze([
  'user_id',
  'school_id',
  'game_id',
  'discipline',
  'subarea',
  'session_number',
])

/**
 * Confere a URL em que o jogo abriu: caminho dentro de /games/<id>/ e os seis
 * parâmetros preenchidos. Devolve a lista de problemas (vazia = ok). Nunca
 * devolve o valor de um parâmetro: o log do CI é público.
 * @param {string} url
 * @param {string} jogoId
 */
export function problemasDaUrlDoJogo(url, jogoId) {
  let u
  try {
    u = new URL(url)
  } catch {
    return ['a URL do jogo não é válida']
  }
  const problemas = []
  if (!u.pathname.startsWith(`/games/${jogoId}/`)) {
    problemas.push('o caminho não está em /games/<id do jogo>/')
  }
  for (const p of PARAMETROS_DO_JOGO) {
    if (!(u.searchParams.get(p) ?? '').trim()) problemas.push(`parâmetro ${p} vazio ou ausente`)
  }
  if (u.searchParams.get('game_id') && u.searchParams.get('game_id') !== jogoId) {
    problemas.push('game_id da query não é o jogo escolhido')
  }
  return problemas
}

const NUMERO = /^-?\d+([.,]\d+)?$/

/** Mesma régua da semente do backend: "12", "-3", "2,5" e 0.75 são; "doze" não. */
export function alternativaNumerica(valor) {
  if (typeof valor === 'boolean') return false
  if (typeof valor === 'number') return Number.isFinite(valor)
  return typeof valor === 'string' && NUMERO.test(valor.trim())
}

/**
 * Todas as alternativas que aparecem em qualquer lugar de um JSON (chave
 * `alternatives` ou `alternativas`), para conferir que são numéricas.
 * @param {unknown} json
 * @returns {unknown[]}
 */
export function alternativasNoJson(json) {
  const achadas = []
  const visitar = v => {
    if (Array.isArray(v)) return v.forEach(visitar)
    if (v && typeof v === 'object') {
      for (const [k, filho] of Object.entries(v)) {
        if ((k === 'alternatives' || k === 'alternativas') && Array.isArray(filho)) {
          achadas.push(...filho)
        } else visitar(filho)
      }
    }
  }
  visitar(json)
  return achadas
}

/**
 * O jogo do fluxo do aluno, a partir de `GET /api/games`. Precisa de id
 * alfanumérico, que é o que a serveGame aceita (o jogo da semente tem hífen e
 * daria 404). Com `preferido`, só ele; sem, o primeiro que serve.
 * @param {unknown} lista
 * @param {string} [preferido]
 * @returns {{ id: string, nome: string } | null}
 */
export function jogoParaOFluxo(lista, preferido) {
  const jogos = (Array.isArray(lista) ? lista : [])
    .map(g => ({ id: String(g?.id ?? g?._id ?? ''), nome: String(g?.name ?? ''), path: g?.path }))
    .filter(g => /^[A-Za-z0-9]{1,64}$/.test(g.id) && g.nome && typeof g.path === 'string')
  const escolhido = preferido ? jogos.find(g => g.id === preferido) : jogos[0]
  return escolhido ? { id: escolhido.id, nome: escolhido.nome } : null
}

const QUEM_ENTRA = new Set(['aluno', 'professor'])
const PARECE_EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g
const LIMITE_DO_TEXTO = 200

/**
 * Mensagem de erro quando o login do E2E para no alerta da tela (front #110).
 * O log do CI é público: sai só o papel ("aluno" ou "professor") e o texto do
 * alerta. Por garantia, o texto perde qualquer coisa com cara de e-mail, os
 * valores da própria conta (se a tela um dia os repetir) e o que passar de
 * 200 caracteres.
 * @param {string} quem
 * @param {unknown} textoDoAlerta
 * @param {{ email?: string, senha?: string }} [conta] só para apagar do texto
 */
export function motivoDoLoginQueFalhou(quem, textoDoAlerta, conta = {}) {
  const papel = QUEM_ENTRA.has(quem) ? quem : 'conta'
  let texto = typeof textoDoAlerta === 'string' ? textoDoAlerta : ''
  for (const segredo of [conta.senha, conta.email]) {
    if (typeof segredo === 'string' && segredo) texto = texto.split(segredo).join('[oculto]')
  }
  texto = texto.replace(PARECE_EMAIL, '[e-mail]').replace(/\s+/g, ' ').trim()
  if (texto.length > LIMITE_DO_TEXTO) texto = `${texto.slice(0, LIMITE_DO_TEXTO)}…`
  return `login de ${papel} falhou: ${texto || '(alerta sem texto)'}`
}

// --- Turma e código (front #129) ---

/** Prefixo das turmas que o E2E cria: é por ele que a limpeza as acha. */
export const PREFIXO_DA_TURMA_DO_E2E = 'E2E '

/**
 * Nome único por tentativa: o id do run do Actions com o número da tentativa,
 * ou a hora quando roda na mão. O id não muda num re-run, e a turma da
 * tentativa anterior ainda existe (#279). Fica dentro do limite de 80
 * caracteres do nome de turma.
 * @param {string | undefined} idDoRun
 * @param {string | undefined} tentativa
 * @param {number} [agora]
 */
export function nomeDaTurmaDoE2E(idDoRun, tentativa, agora = Date.now()) {
  const numeros = [idDoRun, tentativa].map(v => String(v ?? ''))
  const sufixo = numeros.every(n => /^[0-9]{1,30}$/.test(n)) ? numeros.join('-') : `local-${agora}`
  return `${PREFIXO_DA_TURMA_DO_E2E}${sufixo}`
}

/**
 * O código de 6 dígitos a partir do rótulo acessível do cartão
 * ("Código 0 4 8 2 1 3"). `null` quando não há código de 6 dígitos.
 * @param {unknown} rotulo
 */
export function codigoDoRotulo(rotulo) {
  if (typeof rotulo !== 'string') return null
  const digitos = rotulo.replace(/\D/g, '')
  return /^[0-9]{6}$/.test(digitos) ? digitos : null
}

/**
 * Um código de 6 dígitos diferente do certo: o último dígito avança um (9 vira
 * 0). Não é garantia de que nenhuma outra turma da homologação o tenha, mas a
 * chance é de uma em um milhão por turma ativa.
 * @param {string} certo
 */
export function codigoErradoPara(certo) {
  if (!/^[0-9]{6}$/.test(certo)) throw new Error('código certo inválido')
  const ultimo = (Number(certo[5]) + 1) % 10
  return `${certo.slice(0, 5)}${ultimo}`
}

// --- Oferta da escola (front #132) ---

/**
 * Os ids de jogo que a oferta permite, da resposta crua de
 * `GET /api/escola/oferta`. `null` quando a oferta não restringe jogos
 * (`restrita` falso, ou `jogos` nulo): aí qualquer jogo vale.
 * @param {unknown} bruta
 * @returns {string[] | null}
 */
export function jogosPermitidosPelaOferta(bruta) {
  const o = bruta && typeof bruta === 'object' ? /** @type {Record<string, unknown>} */ (bruta) : {}
  if (o.restrita !== true || !Array.isArray(o.jogos)) return null
  return o.jogos.map(j => String(j))
}

/**
 * O que está errado na lista de jogos do aluno diante da oferta: lista vazia,
 * ou jogo fora dela. Lista vazia é problema mesmo sem restrição, porque o
 * aluno ficaria sem nada para jogar.
 * @param {unknown} lista resposta de `GET /api/games`
 * @param {string[] | null} permitidos
 * @returns {string[]}
 */
export function problemasDaListaPelaOferta(lista, permitidos) {
  const ids = (Array.isArray(lista) ? lista : []).map(g => String(g?.id ?? g?._id ?? ''))
  if (ids.length === 0) return ['a lista de jogos veio vazia']
  if (permitidos === null) return []
  const ok = new Set(permitidos)
  return ids.filter(id => !ok.has(id)).map(id => `jogo fora da oferta na lista: ${id}`)
}

// --- Convite da coordenação (front #130) ---

/**
 * E-mail sintético e único por execução para o convite de professor: o id do
 * run do Actions, ou a hora quando roda na mão. Sempre no domínio da semente.
 * @param {string | undefined} idDoRun
 * @param {number} [agora]
 */
export function emailDoConviteDoE2E(idDoRun, agora = Date.now()) {
  const sufixo = /^[0-9]{1,30}$/.test(String(idDoRun ?? '')) ? String(idDoRun) : `local-${agora}`
  return `convite.e2e.${sufixo}@homologacao.example.com`
}

// --- Escola em piloto (front #131) ---

/** A escola de piloto que a semente grava inteira a cada execução (adapt2learn#353). */
export const ESCOLA_PILOTO_DA_SEMENTE = 'escola-sintetica-piloto'

/**
 * Data de assinatura no passado (ontem), no formato do campo de data.
 * @param {number} [agora]
 */
export function ontemNoCampoDeData(agora = Date.now()) {
  const d = new Date(agora - 24 * 60 * 60 * 1000)
  return d.toISOString().slice(0, 10)
}

// --- partida no jogo de mentira (front #202, adapt2learn#473) ---------------

/**
 * O jogo de mentira da semente que joga uma partida pela API. Id
 * alfanumérico, que é o que a serveGame aceita. `E2E_JOGO_PARTIDA_ID` troca.
 */
export const JOGO_DA_PARTIDA = 'jogoSinteticoHomologacao'

/**
 * O que a página do jogo de mentira mostra, combinado com a adapt2learn#473:
 * - `[data-testid="partida"]` com `data-estado` = `jogando` | `terminada` | `falhou`;
 * - um `[data-testid="chamada"]` por chamada à API, com `data-metodo`,
 *   `data-rota` (a rota do contrato, sem query) e `data-status` (HTTP, ou
 *   `erro` quando nem houve resposta);
 * - um `[data-testid="alternativa"]` por alternativa mostrada, com o texto dela;
 * - `[data-testid="alternativa-nao-numerica"]` quando alguma não é numérica.
 */
export const MARCAS_DA_PARTIDA = Object.freeze({
  partida: '[data-testid="partida"]',
  chamada: '[data-testid="chamada"]',
  alternativa: '[data-testid="alternativa"]',
  naoNumerica: '[data-testid="alternativa-nao-numerica"]',
})

/**
 * O que reprova a partida. Lista vazia: passou. As mensagens vão para o log
 * público do CI: só método, rota, status e contagem, nunca corpo nem uid.
 * @param {{
 *   estado: string | null,
 *   chamadas: { metodo?: string | null, rota?: string | null, status?: string | null }[],
 *   alternativas: string[],
 *   marcouNaoNumerica: boolean,
 * }} leitura
 * @returns {string[]}
 */
export function problemasDaPartida({ estado, chamadas, alternativas, marcouNaoNumerica }) {
  const problemas = []
  if (estado !== 'terminada') {
    problemas.push(
      estado === 'falhou'
        ? 'a partida terminou em falha'
        : `a partida não terminou no prazo (estado: ${estado ?? 'sem estado'})`
    )
  }
  const lista = Array.isArray(chamadas) ? chamadas : []
  if (lista.length === 0) problemas.push('o jogo não fez nenhuma chamada à API')
  for (const c of lista) {
    const n = Number(c?.status)
    if (!(Number.isInteger(n) && n >= 200 && n < 300)) {
      problemas.push(
        `${String(c?.metodo ?? '?').toUpperCase()} ${c?.rota ?? '?'} voltou ${c?.status ?? 'sem status'}`
      )
    }
  }
  const alts = Array.isArray(alternativas) ? alternativas : []
  if (alts.length === 0) problemas.push('o jogo não mostrou nenhuma alternativa')
  const comTexto = alts.filter(a => !alternativaNumerica(a)).length
  if (comTexto || marcouNaoNumerica) {
    problemas.push(`alternativa não numérica na partida (${Math.max(comTexto, 1)})`)
  }
  return problemas
}

// --- Mesa do professor (front #225, adapt2learn#575) -------------------------

/**
 * O que a semente grava para a mesa do professor (scripts/homologacao_sintetica.py
 * do backend): o documento classificado, com grafo, e a turma do 6º ano, cujos
 * códigos BNCC casam com os do documento. O job do E2E regrava os dois antes do
 * Playwright (scripts/preparar_mesa_do_professor.py).
 */
export const MESA_DA_SEMENTE = Object.freeze({
  documento: 'Números do 6º ano (sintético).txt',
  documentoId: 'sint-documento-mesa',
  turma: '6º A Sintético',
  // EF06MA01 tem as três dificuldades; EF06MA13, só a fácil; EF06MA03, nenhuma.
  habilidadeCheia: 'EF06MA01',
  habilidadeComBuraco: 'EF06MA13',
  habilidadeSemQuestao: 'EF06MA03',
  buracos: 5,
})

/** Marca que o E2E põe e tira do enunciado ao corrigir a questão. */
export const MARCA_DA_CORRECAO = ' (revisada)'

/** O enunciado com a marca alternada: tira se tem, põe se não tem. */
export function enunciadoAlternado(atual) {
  const texto = String(atual ?? '').trimEnd()
  return texto.endsWith(MARCA_DA_CORRECAO.trim())
    ? texto.slice(0, -MARCA_DA_CORRECAO.trim().length).trimEnd()
    : `${texto}${MARCA_DA_CORRECAO}`
}

/** O nível de Bloom alternado entre dois valores válidos (o valor do <select>). */
export function bloomAlternado(atual) {
  return atual === 'apply' ? 'understand' : 'apply'
}

/**
 * Se uma resposta da IA do professor deve PULAR o teste, e por quê; `null`
 * quando o teste deve seguir (2xx) ou falhar (outro status). A IA é externa e
 * gasta crédito: provedor fora (502/503/504), cota do professor (429) ou
 * orçamento da escola (409 `orcamento_esgotado`) não são defeito da
 * plataforma, e um teste que dependesse deles quebraria o lote à toa.
 * @param {number} status
 * @param {any} [corpo] o JSON da resposta, se houver
 */
export function motivoParaPularIa(status, corpo) {
  const motivo = corpo?.detail?.motivo
  if (status === 502 || status === 503 || status === 504) {
    return `a IA externa não respondeu (HTTP ${status}); o pedido não foi contado`
  }
  if (status === 429) return 'a cota de IA do professor sintético acabou hoje (HTTP 429)'
  if (status === 409 && motivo === 'orcamento_esgotado') {
    return 'o orçamento de IA da escola sintética está esgotado no mês (HTTP 409)'
  }
  return null
}

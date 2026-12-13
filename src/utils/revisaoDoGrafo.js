// Revisão do grafo BNCC (front #248; adapt2learn#645). Regras puras da tela,
// testadas sem DOM: progresso, próximo par sem resposta, filtro, validação da
// ligação faltante, teclas e o desenho do grafo por ano.
//
// Cegamento (não pode quebrar): nada aqui lê origem, justificativa, estado,
// marca de controle nem resposta de outro revisor. Os pares ficam na ordem
// que a rota devolve (embaralhada por revisor), e o grafo só desenha as
// ligações que o próprio revisor aceitou.

/** As decisões, na ordem dos botões e das teclas 1, 2 e 3. */
export const DECISOES = Object.freeze(['sim', 'nao', 'talvez'])

export const ROTULO_DA_DECISAO = Object.freeze({ sim: 'Sim', nao: 'Não', talvez: 'Talvez' })

export const FILTROS = Object.freeze(['todas', 'faltam', 'talvez'])

export const MOTIVO_MAX = 500

/** Tecla → decisão: '1' sim, '2' não, '3' talvez; outra tecla, null. */
export function decisaoDaTecla(tecla) {
  const i = ['1', '2', '3'].indexOf(String(tecla))
  return i < 0 ? null : DECISOES[i]
}

const respostaDe = (respostas, parId) => {
  const r = respostas && typeof respostas === 'object' ? respostas[parId] : undefined
  return r && DECISOES.includes(r.decisao) ? r : null
}

/** "36 de 101 respondidas", com os números à parte. */
export function progresso(pares, respostas) {
  const lista = Array.isArray(pares) ? pares : []
  const respondidas = lista.filter(p => respostaDe(respostas, p?.par_id)).length
  return {
    respondidas,
    total: lista.length,
    texto: `${respondidas} de ${lista.length} respondidas`,
  }
}

const CAMPOS_DE_TEXTO = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

/**
 * As teclas 1, 2 e 3 só valem fora de campo de texto: quem escreve o motivo
 * não pode responder sem querer.
 */
export function teclaVale(alvo) {
  if (!alvo) return true
  if (alvo.isContentEditable) return false
  return !CAMPOS_DE_TEXTO.has(String(alvo.tagName ?? '').toUpperCase())
}

/** No "Talvez", o motivo é sugerido, nunca obrigatório. */
export function motivoSugerido(decisao) {
  return decisao === 'talvez'
}

/**
 * O índice do próximo par sem resposta depois de `atual`, dando a volta; null
 * quando todos foram respondidos.
 */
export function proximoSemResposta(pares, respostas, atual = -1) {
  const lista = Array.isArray(pares) ? pares : []
  const n = lista.length
  for (let passo = 1; passo <= n; passo++) {
    const i = (((atual + passo) % n) + n) % n
    if (!respostaDe(respostas, lista[i]?.par_id)) return i
  }
  return null
}

/** Os pares do filtro, na ordem recebida (nunca reordena). */
export function filtrarPares(pares, respostas, filtro = 'todas') {
  const lista = Array.isArray(pares) ? pares : []
  if (filtro === 'faltam') return lista.filter(p => !respostaDe(respostas, p?.par_id))
  if (filtro === 'talvez') {
    return lista.filter(p => respostaDe(respostas, p?.par_id)?.decisao === 'talvez')
  }
  return lista
}

/** O detail.motivo do 422 da rota de faltantes, em português. */
export const MENSAGEM_DO_MOTIVO = Object.freeze({
  habilidade_fora_do_lote: 'Use só habilidades desta lista.',
  mesma_habilidade: 'Escolha duas habilidades diferentes.',
  par_ja_perguntado: 'Essa ligação já está na lista. Responda lá.',
  faltantes_demais: 'Você chegou ao limite de ligações acrescentadas.',
})

/** Mensagem para o erro da API ao acrescentar ligação; motivo desconhecido, genérica. */
export function mensagemDoErroDeFaltante(erro) {
  const motivo = erro?.detail?.motivo ?? erro?.body?.detail?.motivo
  if (motivo === 'lote_fechado') return MENSAGEM_LOTE_FECHADO
  if (motivo === 'viu_o_grafo') return MENSAGEM_VIU_O_GRAFO
  return MENSAGEM_DO_MOTIVO[motivo] ?? 'Não deu para acrescentar a ligação. Tente de novo.'
}

export const MENSAGEM_VIU_O_GRAFO =
  'Você já abriu o grafo completo deste recorte. A revisão cega é só para quem ainda não viu o grafo.'

export const MENSAGEM_LOTE_FECHADO =
  'Esta revisão já foi concluída. Os ajustes agora são feitos no grafo da escola.'

const motivoDoErro = erro => erro?.detail?.motivo

/** Por que o lote não abriu, para quem está na tela. */
export function mensagemDoErroDoLote(erro) {
  if (motivoDoErro(erro) === 'viu_o_grafo') return MENSAGEM_VIU_O_GRAFO
  if (erro?.status === 403) {
    return 'A revisão do grafo não está ligada para a sua conta. Fale com a administração da plataforma.'
  }
  if (erro?.status === 404) return 'Essa revisão não existe ou já foi encerrada.'
  return 'Não foi possível carregar a revisão. Confira a internet e tente de novo.'
}

/** Mensagem para o erro ao gravar uma resposta ou uma ligação faltante. */
export function mensagemDoErroDaResposta(erro) {
  if (motivoDoErro(erro) === 'lote_fechado') return MENSAGEM_LOTE_FECHADO
  if (motivoDoErro(erro) === 'viu_o_grafo') return MENSAGEM_VIU_O_GRAFO
  if (erro?.status === 409) {
    return 'Outra aba gravou ao mesmo tempo. Recarregue a página para ver a última resposta.'
  }
  if (erro?.status === 404) return 'Esse par não está mais no lote. Recarregue a página.'
  return 'Não deu para gravar a resposta. Tente de novo.'
}

/** Mensagem para o erro ao concluir a revisão. */
export function mensagemDoErroDoFechamento(erro) {
  const motivo = motivoDoErro(erro)
  if (motivo === 'faltam_respostas') {
    const n = Number(erro.detail.faltam)
    return Number.isInteger(n) && n > 0
      ? `Ainda ${n === 1 ? 'falta 1 ligação' : `faltam ${n} ligações`} para responder.`
      : 'Ainda faltam ligações para responder.'
  }
  if (motivo === 'lote_fechado') return MENSAGEM_LOTE_FECHADO
  if (motivo === 'viu_o_grafo') return MENSAGEM_VIU_O_GRAFO
  return 'Não deu para concluir a revisão. Tente de novo.'
}

/** O corpo do PUT: o tempo só vai quando foi medido. */
export function corpoDaResposta(decisao, motivo, tempoMs) {
  const corpo = { decisao }
  const m = motivoParaEnviar(motivo)
  if (m) corpo.motivo = m
  if (Number.isInteger(tempoMs) && tempoMs >= 0) corpo.tempo_ms = Math.min(tempoMs, TEMPO_MAX_MS)
  return corpo
}

/** O teto que o backend aceita (1 hora); acima disso o tempo vai no teto. */
export const TEMPO_MAX_MS = 3_600_000

/** O índice do par na lista, ou -1. */
export function indiceDoPar(pares, parId) {
  return (Array.isArray(pares) ? pares : []).findIndex(p => p?.par_id === parId)
}

/**
 * Para onde ir depois de responder `parAtual` (com `respostas` já atualizadas).
 * No filtro "talvez", o próximo talvez depois dele, na ordem da rota; nos
 * outros, o próximo sem resposta, dando a volta. null: não há para onde ir.
 */
export function proximoDepoisDeResponder(pares, respostas, filtro, parAtual) {
  const lista = Array.isArray(pares) ? pares : []
  const i = indiceDoPar(lista, parAtual)
  if (filtro === 'talvez') {
    const prox = lista.find(
      (p, k) => k > i && respostaDe(respostas, p?.par_id)?.decisao === 'talvez'
    )
    return prox ? prox.par_id : null
  }
  const k = proximoSemResposta(lista, respostas, i)
  return k === null ? null : lista[k].par_id
}

/** O par vizinho dentro do filtro (passo -1 ou +1), sem dar a volta; null na ponta. */
export function vizinhoNoFiltro(pares, respostas, filtro, parAtual, passo) {
  const lista = Array.isArray(pares) ? pares : []
  const visiveis = new Set(filtrarPares(lista, respostas, filtro).map(p => p?.par_id))
  const i = indiceDoPar(lista, parAtual)
  for (let k = i + passo; k >= 0 && k < lista.length; k += passo) {
    if (visiveis.has(lista[k]?.par_id)) return lista[k].par_id
  }
  return null
}

/**
 * Valida a ligação que falta, antes do POST (o backend recusa igual, com 422).
 * @returns {{ ok: true } | { ok: false, erro: string }}
 */
export function validarFaltante({ de, para } = {}, habilidades, pares, faltantes = []) {
  const codigos = new Set((Array.isArray(habilidades) ? habilidades : []).map(h => h?.codigo))
  if (!de || !para) return { ok: false, erro: 'Escolha as duas habilidades.' }
  if (!codigos.has(de) || !codigos.has(para)) {
    return { ok: false, erro: MENSAGEM_DO_MOTIVO.habilidade_fora_do_lote }
  }
  if (de === para) return { ok: false, erro: MENSAGEM_DO_MOTIVO.mesma_habilidade }
  const mesmo = p => p?.de === de && p?.para === para
  if ((Array.isArray(pares) ? pares : []).some(mesmo)) {
    return { ok: false, erro: MENSAGEM_DO_MOTIVO.par_ja_perguntado }
  }
  if ((Array.isArray(faltantes) ? faltantes : []).some(mesmo)) {
    return { ok: false, erro: 'Você já acrescentou esta ligação.' }
  }
  return { ok: true }
}

/** O motivo como vai no corpo: sem espaço nas pontas, até 500, vazio some. */
export function motivoParaEnviar(texto) {
  const t = String(texto ?? '').trim()
  return t ? t.slice(0, MOTIVO_MAX) : undefined
}

/**
 * As ligações que o próprio revisor aceitou: os pares com "sim" e as
 * faltantes que ele acrescentou. Nada mais entra no grafo.
 */
export function ligacoesAceitas(pares, respostas, faltantes = []) {
  const doPar = (Array.isArray(pares) ? pares : [])
    .filter(p => respostaDe(respostas, p?.par_id)?.decisao === 'sim')
    .map(p => ({ de: p.de, para: p.para }))
  const acrescentadas = (Array.isArray(faltantes) ? faltantes : [])
    .filter(f => f?.de && f?.para)
    .map(f => ({ de: f.de, para: f.para }))
  return [...doPar, ...acrescentadas]
}

/**
 * O resumo da tela de conclusão: só o que o próprio revisor fez. Nunca acerto,
 * concordância nem comparação com outro revisor.
 */
export function resumoDaRevisao(pares, respostas, faltantes = []) {
  const lista = Array.isArray(pares) ? pares : []
  const { respondidas, total } = progresso(lista, respostas)
  const talvez = lista.filter(p => respostaDe(respostas, p?.par_id)?.decisao === 'talvez').length
  const acrescentadas = (Array.isArray(faltantes) ? faltantes : []).filter(
    f => f?.de && f?.para
  ).length
  return { respondidas, total, talvez, acrescentadas, completa: total > 0 && respondidas === total }
}

/**
 * Para o celular (abaixo de 820 px, no lugar do grafo): as ligações aceitas
 * pelo revisor que tocam A ou B, sem repetir.
 */
export function ligacoesQueTocam(ligacoes, a, b) {
  const vistas = new Set()
  return (Array.isArray(ligacoes) ? ligacoes : []).filter(l => {
    if (!l || ![a, b].some(c => c && (l.de === c || l.para === c))) return false
    const chave = `${l.de}>${l.para}`
    if (vistas.has(chave)) return false
    vistas.add(chave)
    return true
  })
}

const semAcento = t =>
  String(t ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/**
 * A busca de "Faltou uma ligação?": habilidades que casam com o texto (código
 * ou enunciado, sem acento nem caixa), agrupadas por ano crescente.
 * @returns {{ ano: number, habilidades: object[] }[]}
 */
export function buscarPorAno(habilidades, busca = '') {
  const termo = semAcento(busca).trim()
  const lista = (Array.isArray(habilidades) ? habilidades : []).filter(
    h =>
      typeof h?.codigo === 'string' &&
      Number.isFinite(Number(h?.ano)) &&
      (!termo || semAcento(`${h.codigo} ${h.texto ?? ''}`).includes(termo))
  )
  const anos = [...new Set(lista.map(h => Number(h.ano)))].sort((a, b) => a - b)
  return anos.map(ano => ({
    ano,
    habilidades: lista
      .filter(h => Number(h.ano) === ano)
      .sort((a, b) => a.codigo.localeCompare(b.codigo)),
  }))
}

/**
 * O relógio do `tempo_ms` (adapt2learn#652): conta do momento em que o par
 * aparece pela primeira vez até a primeira decisão. Voltar ao par não
 * reinicia, e mudar a decisão depois manda o mesmo tempo da primeira.
 * O estado é um mapa `par_id → { inicio, decidido }`, sempre copiado.
 */
export function marcarExibicao(relogio, parId, agora) {
  const atual = relogio && typeof relogio === 'object' ? relogio : {}
  if (!parId || atual[parId]) return atual
  return { ...atual, [parId]: { inicio: agora, decidido: null } }
}

/**
 * Para o relógio do par na primeira decisão.
 * @returns {{ relogio: object, tempoMs: number | undefined }} undefined quando
 *   o par nunca foi marcado como exibido (aí o tempo não vai)
 */
export function pararNaDecisao(relogio, parId, agora) {
  const atual = relogio && typeof relogio === 'object' ? relogio : {}
  const r = atual[parId]
  if (!r || !Number.isFinite(r.inicio)) return { relogio: atual, tempoMs: undefined }
  if (Number.isFinite(r.decidido)) return { relogio: atual, tempoMs: r.decidido }
  const tempoMs = Math.max(0, Math.round(agora - r.inicio))
  return { relogio: { ...atual, [parId]: { ...r, decidido: tempoMs } }, tempoMs }
}

export const GRAFO = Object.freeze({ coluna: 110, linha: 34, margem: 24, raio: 14 })

/**
 * Posição de cada habilidade: uma coluna por ano (crescente) e, dentro do ano,
 * em ordem de código. É só a posição dos nós: não depende de par nenhum.
 * @returns {{ nos: { codigo: string, ano: number, x: number, y: number }[],
 *   largura: number, altura: number, anos: number[] }}
 */
export function layoutDoGrafo(habilidades) {
  const lista = (Array.isArray(habilidades) ? habilidades : []).filter(
    h => typeof h?.codigo === 'string' && Number.isFinite(Number(h?.ano))
  )
  const anos = [...new Set(lista.map(h => Number(h.ano)))].sort((a, b) => a - b)
  const nos = []
  let maisAlta = 0
  anos.forEach((ano, coluna) => {
    const doAno = lista
      .filter(h => Number(h.ano) === ano)
      .sort((a, b) => a.codigo.localeCompare(b.codigo))
    maisAlta = Math.max(maisAlta, doAno.length)
    doAno.forEach((h, linha) =>
      nos.push({
        codigo: h.codigo,
        ano,
        x: GRAFO.margem + coluna * GRAFO.coluna + GRAFO.raio,
        y: GRAFO.margem + linha * GRAFO.linha + GRAFO.raio,
      })
    )
  })
  return {
    nos,
    anos,
    largura: GRAFO.margem * 2 + Math.max(anos.length - 1, 0) * GRAFO.coluna + GRAFO.raio * 2,
    altura: GRAFO.margem * 2 + Math.max(maisAlta - 1, 0) * GRAFO.linha + GRAFO.raio * 2,
  }
}

/**
 * O que o grafo desenha (adapt2learn#652, conferência da pesquisa): os nós por
 * ano, com A e B destacados, e só as ligações que o revisor já aceitou. A
 * ligação do par da vez nunca é desenhada por ser o par da vez: ela só aparece
 * se o próprio revisor já a aceitou, como qualquer outra.
 */
export function desenhoDoGrafo(habilidades, aceitas, a, b) {
  const base = layoutDoGrafo(habilidades)
  const codigos = new Set(base.nos.map(n => n.codigo))
  const vistas = new Set()
  const arestas = (Array.isArray(aceitas) ? aceitas : []).filter(l => {
    if (!l || !codigos.has(l.de) || !codigos.has(l.para)) return false
    const chave = `${l.de}>${l.para}`
    if (vistas.has(chave)) return false
    vistas.add(chave)
    return true
  })
  const nos = base.nos.map(n => ({
    ...n,
    papel: n.codigo === a ? 'A' : n.codigo === b ? 'B' : null,
  }))
  return { ...base, nos, arestas: arestas.map(l => ({ de: l.de, para: l.para })) }
}

/**
 * Os textos fixos do grafo. Sem número de propósito: contar as respostas
 * "sim" sugere uma taxa ao revisor e enviesa a medida.
 */
export const TEXTOS_DO_GRAFO = Object.freeze({
  titulo: 'O que você já ligou',
  apoio: 'As ligações que você aceitou. A e B, da pergunta da vez, ficam em destaque.',
  rotulo: 'Grafo das ligações que você aceitou, com as habilidades em colunas por ano.',
})

/** Rótulo curto do nó: "EF03MA01" vira "03.01". */
export function rotuloCurto(codigo) {
  const m = /^EF(\d{2})MA(\d{2})$/.exec(String(codigo ?? ''))
  return m ? `${m[1]}.${m[2]}` : String(codigo ?? '')
}

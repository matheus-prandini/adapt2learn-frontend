// Grafo BNCC da escola (front #251; adapt2learn#653). Regras puras da tela,
// testadas sem DOM: estado e legenda de cada ligação, vizinhos antes e depois
// com a camada da escola aplicada, percurso (histórico), validação de
// acrescentar (mesma habilidade, já existe, ciclo), ações por ligação, filtro
// por ano e "só o percurso do foco", e navegação por setas.
//
// O grafo vem montado: a ligação "sugerida" ainda não foi revisada por
// especialista. O selo é o mesmo para todas e não diz de onde ela veio.

import { layoutDoGrafo } from './revisaoDoGrafo'

export { layoutDoGrafo }

export const MOTIVO_MAX = 500

/**
 * Os estados que a tela desenha, na ordem da legenda. Os três últimos só
 * aparecem no grafo da escola, por baixo do ajuste dela: a correção da
 * plataforma (adapt2learn#726), que vale para todas as escolas.
 */
export const ESTADOS = Object.freeze([
  'sugerida',
  'revisada',
  'acrescentada',
  'desligada',
  'da_plataforma',
  'fora_pela_plataforma',
  'conflito',
])

/**
 * A legenda: cada estado tem traço próprio além da cor, para não depender só
 * dela (critério de aceite da fe#251).
 */
export const LEGENDA = Object.freeze([
  { estado: 'sugerida', rotulo: 'sugerida automaticamente', traco: 'tracejado' },
  { estado: 'revisada', rotulo: 'revisada', traco: 'cheio' },
  { estado: 'acrescentada', rotulo: 'acrescentada pela escola', traco: 'cheio-com-ponto' },
  { estado: 'desligada', rotulo: 'desligada nesta escola', traco: 'pontilhado-riscado' },
  {
    estado: 'da_plataforma',
    rotulo: 'acrescentada pela plataforma',
    traco: 'cheio-com-quadrado',
  },
  {
    estado: 'fora_pela_plataforma',
    rotulo: 'desligada pela plataforma',
    traco: 'pontilhado-fino',
  },
  { estado: 'conflito', rotulo: 'em conflito com a plataforma', traco: 'tracejado-longo' },
])

/**
 * Na tela de admin, a camada que se edita é a da plataforma: o que ela
 * acrescenta ou desliga ocupa os estados "acrescentada" e "desligada".
 */
export const LEGENDA_DA_PLATAFORMA = Object.freeze([
  LEGENDA[0],
  LEGENDA[1],
  { estado: 'acrescentada', rotulo: 'acrescentada pela plataforma', traco: 'cheio-com-ponto' },
  { estado: 'desligada', rotulo: 'desligada pela plataforma', traco: 'pontilhado-riscado' },
])

/** A legenda da camada que a tela edita: `escola` (padrão) ou `plataforma`. */
export const legendaDaCamada = camadaEditada =>
  camadaEditada === 'plataforma' ? LEGENDA_DA_PLATAFORMA : LEGENDA

/** O rótulo do selo de cada estado, na camada que a tela edita. */
export function rotuloDoEstado(estado, camadaEditada) {
  if (estado === 'sugerida') return SELO_SUGERIDA
  return legendaDaCamada(camadaEditada).find(l => l.estado === estado)?.rotulo ?? estado
}

export const SELO_SUGERIDA = 'sugerida automaticamente'

export const AVISO_DO_TOPO =
  'O grafo vem montado; o sugerido ainda não foi revisado por especialista.'

export const AVISO_DO_TOPO_DA_PLATAFORMA =
  'O grafo vem montado e vale sem revisão. O que você corrigir aqui vale para todas as escolas, por baixo do ajuste de cada uma. O arquivo do grafo não muda: a pesquisa leva as correções para ele depois.'

export const AVISO_DE_ESTUDO =
  'Escola com estudo: suas mudanças ficam gravadas, mas não mudam as questões sem decisão de quem conduz o estudo.'

export const AVISO_DA_REVISAO_CEGA =
  'Abrir o grafo encerra sua participação na revisão cega deste recorte.'

/** As camadas em que a ligação não vale (ela aparece para poder religar). */
const CAMADAS_INATIVAS = new Set(['desligada_pela_escola', 'desligada_pela_plataforma', 'conflito'])

/**
 * O estado de uma ligação como a rota devolve. A camada que a tela edita
 * (`camadaEditada`: `escola`, padrão, ou `plataforma`) é "acrescentada" ou
 * "desligada"; no grafo da escola, a correção da plataforma por baixo tem
 * estado próprio; no resto vale o `estado` do base (`revisada`, ou `sugerida`
 * por padrão).
 */
export function estadoDaAresta(aresta, camadaEditada = 'escola') {
  const camada = aresta?.camada
  if (camadaEditada === 'plataforma') {
    if (camada === 'acrescentada_pela_plataforma') return 'acrescentada'
    if (camada === 'desligada_pela_plataforma') return 'desligada'
  } else {
    if (camada === 'acrescentada_pela_escola') return 'acrescentada'
    if (camada === 'desligada_pela_escola') return 'desligada'
    if (camada === 'acrescentada_pela_plataforma') return 'da_plataforma'
    if (camada === 'desligada_pela_plataforma') return 'fora_pela_plataforma'
    if (camada === 'conflito') return 'conflito'
  }
  return aresta?.estado === 'revisada' ? 'revisada' : 'sugerida'
}

/** Se a ligação vale (não está desligada em camada nenhuma, nem em conflito). */
export const arestaAtiva = aresta => !CAMADAS_INATIVAS.has(aresta?.camada)

const lista = v => (Array.isArray(v) ? v : [])

/** As ligações que valem: tudo menos as desligadas e as em conflito. */
export function arestasAtivas(arestas) {
  return lista(arestas).filter(a => a?.de && a?.para && arestaAtiva(a))
}

/**
 * Antes (o que prepara `codigo`) e depois (o que `codigo` prepara), com as
 * desligadas junto (para poder religar), em ordem de código.
 * @returns {{ antes: {codigo: string, estado: string, aresta: object}[],
 *   depois: {codigo: string, estado: string, aresta: object}[] }}
 */
export function vizinhos(arestas, codigo, camadaEditada = 'escola') {
  const antes = []
  const depois = []
  for (const a of lista(arestas)) {
    if (!a?.de || !a?.para || !codigo) continue
    const estado = estadoDaAresta(a, camadaEditada)
    if (a.para === codigo) antes.push({ codigo: a.de, estado, aresta: a })
    if (a.de === codigo) depois.push({ codigo: a.para, estado, aresta: a })
  }
  const ordem = (x, y) => x.codigo.localeCompare(y.codigo)
  return { antes: antes.sort(ordem), depois: depois.sort(ordem) }
}

/**
 * As ações de uma ligação. "Remover" na acrescentada pela camada que a tela
 * edita (e na da escola em conflito); "religar" na desligada, inclusive a que
 * a plataforma desligou (a escola a religa só para ela); nas outras,
 * "desligar".
 */
export function acoesDaAresta(aresta, camadaEditada = 'escola') {
  const estado = estadoDaAresta(aresta, camadaEditada)
  if (estado === 'acrescentada' || estado === 'conflito') return ['remover']
  if (estado === 'desligada' || estado === 'fora_pela_plataforma') return ['religar']
  return ['desligar']
}

export const ROTULO_DA_ACAO = Object.freeze({
  desligar: 'Desligar aqui',
  religar: 'Religar',
  remover: 'Remover',
  acrescentar: 'Acrescentar',
})

/** O motivo é obrigatório: devolve o texto limpo ou null. */
export function motivoValido(texto) {
  const t = String(texto ?? '').trim()
  return t ? t.slice(0, MOTIVO_MAX) : null
}

/** Põe `codigo` no percurso, sem repetir o último. */
export function irPara(percurso, codigo) {
  const p = lista(percurso)
  if (!codigo) return p
  return p[p.length - 1] === codigo ? p : [...p, codigo]
}

/** Volta um passo no percurso; o foco é o novo último (ou nenhum). */
export function voltarNoPercurso(percurso) {
  const p = lista(percurso)
  return p.length ? p.slice(0, -1) : p
}

export const focoDoPercurso = percurso => {
  const p = lista(percurso)
  return p.length ? p[p.length - 1] : null
}

/** Um caminho de `origem` a `destino` pelas ligações ativas, ou null. */
export function caminhoEntre(arestas, origem, destino) {
  const saidas = new Map()
  for (const a of arestasAtivas(arestas)) {
    if (!saidas.has(a.de)) saidas.set(a.de, [])
    saidas.get(a.de).push(a.para)
  }
  const anterior = new Map([[origem, null]])
  const fila = [origem]
  while (fila.length) {
    const atual = fila.shift()
    if (atual === destino) {
      const caminho = []
      for (let c = destino; c !== null; c = anterior.get(c)) caminho.unshift(c)
      return caminho
    }
    for (const prox of saidas.get(atual) ?? []) {
      if (!anterior.has(prox)) {
        anterior.set(prox, atual)
        fila.push(prox)
      }
    }
  }
  return null
}

/**
 * Valida "acrescentar ligação" antes do PUT (o backend recusa igual, com 422).
 * @returns {{ ok: true } | { ok: false, erro: string, ciclo?: string[] }}
 */
export function validarAcrescimo({ de, para } = {}, nos, arestas, camadaEditada = 'escola') {
  const codigos = new Set(lista(nos).map(n => n?.codigo))
  if (!de || !para) return { ok: false, erro: 'Escolha as duas habilidades.' }
  if (!codigos.has(de) || !codigos.has(para)) {
    return { ok: false, erro: 'Use só habilidades deste grafo.' }
  }
  if (de === para) return { ok: false, erro: 'Escolha duas habilidades diferentes.' }
  const mesma = lista(arestas).find(a => a?.de === de && a?.para === para)
  if (mesma) {
    const estado = estadoDaAresta(mesma, camadaEditada)
    if (estado === 'desligada') {
      const onde = camadaEditada === 'plataforma' ? 'pela plataforma' : 'nesta escola'
      return { ok: false, erro: `Essa ligação existe e está desligada ${onde}. Use "Religar".` }
    }
    if (estado === 'fora_pela_plataforma') {
      return {
        ok: false,
        erro: 'A plataforma desligou essa ligação. Use "Religar" para ela valer nesta escola.',
      }
    }
    if (estado === 'conflito') {
      return {
        ok: false,
        erro: 'A escola já acrescentou essa ligação, mas ela fecha um ciclo com uma correção da plataforma.',
      }
    }
    return { ok: false, erro: 'Essa ligação já está no grafo.' }
  }
  const volta = caminhoEntre(arestas, para, de)
  if (volta) {
    return {
      ok: false,
      erro: `Essa ligação fecharia um ciclo: ${[...volta, para].join(' → ')}.`,
      ciclo: [...volta, para],
    }
  }
  return { ok: true }
}

const TEXTOS_DO_422 = Object.freeze({
  habilidade_fora_do_grafo: 'Use só habilidades deste grafo.',
  mesma_habilidade: 'Escolha duas habilidades diferentes.',
  ja_no_grafo_base: 'Essa ligação já está no grafo.',
  ja_acrescentada: 'A escola já acrescentou essa ligação.',
  nao_esta_no_grafo_base: 'Essa ligação não é do grafo base: use "Remover".',
  ja_desligada: 'Essa ligação já está desligada nesta escola.',
  nao_esta_desligada: 'Essa ligação não está desligada.',
  nao_foi_acrescentada: 'Só dá para remover ligação que foi acrescentada aqui.',
  desligada_pela_plataforma:
    'A plataforma desligou essa ligação. Use "Religar" para ela valer nesta escola.',
  sem_motivo: 'Diga o motivo da mudança.',
  ciclo: 'Essa mudança fecharia um ciclo.',
  ano_fora_do_recorte: 'Esse ano não faz parte deste grafo.',
  versao_nao_anterior: 'Escolha uma versão anterior à atual.',
  versao_desconhecida: 'Essa versão não existe mais. Recarregue a trilha.',
})

/** Os erros do PUT e do "voltar", em português (o ciclo vem com o caminho). */
export function mensagemDoErroDoAjuste(erro) {
  const detail = erro?.detail
  const motivo = detail?.motivo
  if (motivo === 'ciclo' && Array.isArray(detail?.ciclo) && detail.ciclo.length) {
    return `Essa mudança fecharia um ciclo: ${detail.ciclo.join(' → ')}.`
  }
  if (TEXTOS_DO_422[motivo]) return TEXTOS_DO_422[motivo]
  if (erro?.status === 409) {
    return 'Alguém mudou o grafo ao mesmo tempo. Recarregue para ver a versão nova.'
  }
  if (erro?.status === 403) return 'Sua conta não pode fazer essa mudança neste grafo.'
  return 'Não deu para gravar a mudança. Tente de novo.'
}

/** Por que o grafo não abriu (o 409 da revisão cega é tratado à parte, com o aviso). */
export function mensagemDoErroDoGrafo(erro) {
  const motivo = erro?.detail?.motivo
  if (motivo === 'recurso_desligado') {
    return 'O grafo da escola não está ligado para a sua escola. Fale com a administração da plataforma.'
  }
  if (motivo === 'recorte_desconhecido') return 'Esse grafo não existe.'
  if (erro?.status === 403) return 'Sua conta não abre este grafo.'
  return 'Não foi possível carregar o grafo. Confira a internet e tente de novo.'
}

/** O 409 de quem tem lote cego aberto no recorte: pede o aviso antes de abrir. */
export function ehRevisaoCegaAberta(erro) {
  return erro?.status === 409 && erro?.detail?.motivo === 'revisao_cega_aberta'
}

/**
 * Quais nós e ligações ficam em destaque com o foco: o foco, quem o prepara e
 * quem ele prepara (as desligadas não contam). Sem foco, nada em destaque.
 */
export function destaqueDoFoco(arestas, foco) {
  const nos = new Set()
  const ligacoes = new Set()
  if (!foco) return { nos, ligacoes }
  nos.add(foco)
  for (const a of arestasAtivas(arestas)) {
    if (a.de === foco || a.para === foco) {
      nos.add(a.de)
      nos.add(a.para)
      ligacoes.add(`${a.de}>${a.para}`)
    }
  }
  return { nos, ligacoes }
}

/**
 * Os nós que o filtro deixa ver: os anos escolhidos (vazio = todos) e, com
 * "só o percurso do foco", só o foco e os vizinhos dele.
 */
export function nosVisiveis(nos, { anos = [], soPercurso = false, destaque } = {}) {
  const filtroDeAno = new Set(lista(anos).map(Number))
  return lista(nos).filter(n => {
    if (filtroDeAno.size && !filtroDeAno.has(Number(n?.ano))) return false
    if (soPercurso && destaque?.nos?.size) return destaque.nos.has(n.codigo)
    return true
  })
}

/**
 * Setas no grafo: cima e baixo na mesma coluna, esquerda e direita para a
 * coluna vizinha, na linha mais próxima. Sem vizinho, fica onde está.
 * @param {{codigo: string, x: number, y: number}[]} nos posições do layout
 */
export function vizinhoPorSeta(nos, codigo, tecla) {
  const todos = lista(nos)
  const atual = todos.find(n => n.codigo === codigo)
  if (!atual) return todos[0]?.codigo ?? null
  const colunas = [...new Set(todos.map(n => n.x))].sort((a, b) => a - b)
  const iCol = colunas.indexOf(atual.x)
  const daColuna = x => todos.filter(n => n.x === x).sort((a, b) => a.y - b.y)
  if (tecla === 'ArrowUp' || tecla === 'ArrowDown') {
    const col = daColuna(atual.x)
    const i = col.findIndex(n => n.codigo === codigo) + (tecla === 'ArrowUp' ? -1 : 1)
    return col[i]?.codigo ?? codigo
  }
  if (tecla === 'ArrowLeft' || tecla === 'ArrowRight') {
    const x = colunas[iCol + (tecla === 'ArrowLeft' ? -1 : 1)]
    if (x === undefined) return codigo
    const col = daColuna(x)
    const perto = col.reduce((m, n) => (Math.abs(n.y - atual.y) < Math.abs(m.y - atual.y) ? n : m))
    return perto.codigo
  }
  return codigo
}

/** O ano em que uma ligação mora na camada: o ano do destino (`para`). */
export function anoDaAresta(nos, para) {
  const no = lista(nos).find(n => n?.codigo === para)
  return no ? Number(no.ano) : null
}

const ROTULO_DA_MUDANCA = Object.freeze({
  acrescentar: 'acrescentou',
  desligar: 'desligou',
  religar: 'religou',
  remover: 'removeu',
  voltar: 'voltou à versão',
})

/** Uma linha da trilha em português, sem data (a tela formata a data). */
export function textoDaMudanca(m) {
  const quem = m?.alterado_por_nome || 'Alguém da equipe'
  if (m?.acao === 'voltar') {
    return `${quem} voltou o ${m.ano}º ano à versão ${m.para_versao ?? 0}`
  }
  const verbo = ROTULO_DA_MUDANCA[m?.acao] ?? 'mudou'
  return `${quem} ${verbo} ${m?.de} → ${m?.para}`
}

/**
 * O que volta atrás ao levar um ano à versão `versao`: as mudanças daquele
 * ano depois dela, da mais nova para a mais antiga (a trilha já vem assim).
 */
export function mudancasDesfeitas(mudancas, ano, versao) {
  const alvo = Number(versao)
  return lista(mudancas).filter(m => Number(m?.ano) === Number(ano) && Number(m?.versao) > alvo)
}

/** As versões a que um ano pode voltar: de 0 (sem camada) até a anterior à atual. */
export function versoesAnteriores(ementaVersao, ano) {
  const atual = Number(ementaVersao?.[ano] ?? ementaVersao?.[String(ano)] ?? 0)
  return Array.from({ length: Math.max(atual, 0) }, (_, i) => atual - 1 - i)
}

/**
 * Os grafos que a tela abre hoje. Não há rota que liste os recortes: quando
 * houver mais de um, esta lista vira chamada à API.
 */
export const RECORTES_DO_GRAFO = Object.freeze([
  { id: 'ma_ef_numeros_1a5', titulo: 'Matemática · Números, 1º ao 5º ano' },
])

/**
 * Regras do observador de rede dos jogos (adapt2learn#401). Puro, sem
 * Playwright: o teste de observação (`e2e/observar/rede-dos-jogos.obs.js`) só
 * liga estas funções aos eventos da página.
 *
 * A pergunta da #401: dois jogos têm `/api/logs` e `/api/rankings` no binário,
 * rotas que a plataforma não serve. O jogo chama de fato, ou é código morto?
 * A resposta sai abrindo o jogo na homologação como aluno sintético e anotando
 * o que ele pede à API: só método, caminho normalizado e status. Nada de corpo,
 * de query string nem de identificador (o caminho passa pelo mesmo normalizador
 * do medidor, e os valores da sessão viram `{param}`).
 *
 * Toda requisição a `/api/` fora da origem da homologação é **bloqueada** antes
 * de sair: um jogo com o host da produção embutido não pode escrever lá a
 * partir de um teste. Ela fica anotada como `bloqueada`.
 */
import { conferirComContrato, normalizarCaminho } from '../medir-caminhos-dos-jogos.mjs'

/** Host que é da produção: nada sai para lá, nem fora de `/api/`. */
const HOST_DA_PRODUCAO = /adapt2learn-api/i

/**
 * Os jogos pedidos, por id inteiro ou começo do id, achados na lista de
 * `GET /api/games`. Um prefixo que casa com mais de um jogo é erro: o
 * observador não escolhe por quem pediu.
 * @param {unknown} lista
 * @param {string[]} pedidos
 * @returns {{ achados: { pedido: string, id: string, caminho: string, path: string | null }[], faltando: string[], ambiguos: string[] }}
 */
export function jogosPedidos(lista, pedidos) {
  const jogos = (Array.isArray(lista) ? lista : [])
    .map(g => ({
      id: String(g?.id ?? g?._id ?? ''),
      caminho: typeof g?.caminho === 'string' && g.caminho ? g.caminho : g?.path,
      path: typeof g?.path === 'string' && g.path ? g.path : null,
    }))
    .filter(g => /^[A-Za-z0-9]{1,64}$/.test(g.id) && typeof g.caminho === 'string')
  const achados = []
  const faltando = []
  const ambiguos = []
  for (const bruto of pedidos) {
    const pedido = String(bruto).trim()
    if (!pedido) continue
    const casam = jogos.filter(g => g.id === pedido || g.id.startsWith(pedido))
    const exato = casam.find(g => g.id === pedido)
    const achado = exato ?? (casam.length === 1 ? casam[0] : null)
    if (achado) achados.push({ pedido, id: achado.id, caminho: achado.caminho, path: achado.path })
    else if (casam.length === 0) faltando.push(pedido)
    else ambiguos.push(pedido)
  }
  return { achados, faltando, ambiguos }
}

/**
 * O pedido que não está na lista do aluno, mas é um id inteiro de jogo (20
 * caracteres alfanuméricos, como o Firestore gera), abre pelo apelido
 * `games/<id>`: a oferta da escola sintética não precisa conter o jogo para
 * medir o que ele pede à API. Começo de id fora da lista continua faltando.
 * @param {string[]} faltando
 * @returns {{ pelaLista: false, pedido: string, id: string, caminho: string, path: string }[]}
 */
export function pedidosPeloApelido(faltando) {
  return faltando
    .filter(p => /^[A-Za-z0-9]{20}$/.test(p))
    .map(id => ({ pelaLista: false, pedido: id, id, caminho: `games/${id}`, path: `games/${id}` }))
}

/** Teto de uma linha de console no log. */
export const TETO_DA_LINHA = 160

/**
 * Redige uma linha de console do jogo antes de ela ir para o log público do
 * Actions: valores da sessão (uid, escola), query string, e o que tem cara de
 * segredo (chave `sk-…`, `Bearer …`, JWT, chave Google `AIza…`, e o valor de
 * `key`/`token`/`secret`/`password`/`senha`/`authorization` em `chave=valor`,
 * `chave: valor` ou JSON). Depois corta em {@link TETO_DA_LINHA}. Os jogos são
 * externos e um deles serve `openai.json`: na dúvida, redige.
 * @param {unknown} bruto
 * @param {string[]} [sensiveis]
 */
export function redigirLinha(bruto, sensiveis = []) {
  let t = String(bruto ?? '')
  for (const v of sensiveis) if (v) t = t.split(v).join('{param}')
  t = t
    .replace(/\?[^\s'"]*/g, '?…')
    .replace(/\bBearer\s+[^\s'",]+/gi, 'Bearer [redigido]')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]*)?/g, '[jwt redigido]')
    .replace(/\bsk-[A-Za-z0-9_-]{8,}/g, '[chave redigida]')
    .replace(/\bAIza[0-9A-Za-z_-]{20,}/g, '[chave redigida]')
    .replace(
      /(["']?\b[\w-]*(?:api[_-]?key|key|token|secret|password|senha|authorization)\b["']?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;}]+)/gi,
      '$1[redigido]'
    )
  return t.slice(0, TETO_DA_LINHA)
}

/** Lê a lista de pedidos do input (`a,b c`). */
export function listaDoInput(texto) {
  return String(texto ?? '')
    .split(/[\s,;]+/)
    .map(s => s.trim())
    .filter(Boolean)
}

/**
 * As origens da homologação: a do site e, quando a SPA chama o backend direto
 * (`VITE_API_BASE_URL`, o Cloud Run da homologação), a da API. Endereço vazio
 * ou inválido fica de fora.
 * @param {string | string[]} enderecos
 * @returns {string[]}
 */
export function origensDaHomologacao(enderecos) {
  return (Array.isArray(enderecos) ? enderecos : [enderecos])
    .map(e => {
      try {
        return new URL(String(e)).origin
      } catch {
        return null
      }
    })
    .filter(o => o && o !== 'null')
}

/**
 * `true` quando a requisição não pode sair: `/api/` numa origem que não é da
 * homologação (o site ou a API dela), ou qualquer coisa para um host da
 * produção.
 * @param {string} url
 * @param {string | string[]} origemDaHomologacao ex.: `https://x.web.app`, ou a lista com a API
 */
export function deveBloquear(url, origemDaHomologacao) {
  let u
  try {
    u = new URL(url)
  } catch {
    return false
  }
  if (HOST_DA_PRODUCAO.test(u.hostname)) return true
  return (
    u.pathname.startsWith('/api/') && !origensDaHomologacao(origemDaHomologacao).includes(u.origin)
  )
}

/**
 * Tira os valores da sessão (uid, escola) do caminho antes de normalizar. O
 * normalizador já troca id longo por `{param}`, e isto garante o resto.
 * @param {string} caminho
 * @param {string[]} sensiveis
 */
function semValoresDaSessao(caminho, sensiveis) {
  return caminho
    .split('/')
    .map(seg => {
      let s = seg
      try {
        s = decodeURIComponent(seg)
      } catch {
        // segmento com % solto: compara como veio
      }
      return sensiveis.some(v => v && s === v) ? '{param}' : seg
    })
    .join('/')
}

/**
 * Uma requisição vista, ou `null` quando não é da API.
 * @param {string} url
 * @param {string} metodo
 * @param {string | string[]} origemDaHomologacao
 * @param {string[]} [sensiveis] valores que nunca saem (uid, escola da conta)
 * @returns {{ metodo: string, caminho: string, via: 'homologacao' | 'bloqueada' } | null}
 */
export function registroDaRequisicao(url, metodo, origemDaHomologacao, sensiveis = []) {
  let u
  try {
    u = new URL(url)
  } catch {
    return null
  }
  if (!u.pathname.startsWith('/api/')) return null
  const caminho = normalizarCaminho(semValoresDaSessao(u.pathname, sensiveis))
  if (!caminho) return null
  return {
    metodo: String(metodo || 'GET').toUpperCase(),
    caminho,
    via: deveBloquear(url, origemDaHomologacao) ? 'bloqueada' : 'homologacao',
  }
}

/** Nomes em que um jogo pode mandar a escola (query ou corpo). */
export const CAMPOS_DE_ESCOLA = Object.freeze(['school_id', 'schoolId', 'schoolID', 'escola_id'])

/**
 * Os valores de escola que vêm num corpo: JSON (objeto, em qualquer nível, ou
 * lista) ou formulário `a=b&c=d`. Corpo que não é nenhum dos dois não traz.
 * @param {unknown} corpo
 * @returns {string[]}
 */
function escolasDoCorpo(corpo) {
  if (typeof corpo !== 'string' || !corpo) return []
  const achadas = []
  const visitar = (v, nivel) => {
    if (nivel > 6 || v === null || typeof v !== 'object') return
    if (Array.isArray(v)) return v.forEach(x => visitar(x, nivel + 1))
    for (const [k, x] of Object.entries(v)) {
      if (CAMPOS_DE_ESCOLA.includes(k) && (typeof x === 'string' || typeof x === 'number'))
        achadas.push(String(x))
      else visitar(x, nivel + 1)
    }
  }
  try {
    visitar(JSON.parse(corpo), 0)
    return achadas
  } catch {
    // não é JSON: tenta formulário
  }
  if (!/^[^\s{[]*=/.test(corpo)) return []
  const form = new URLSearchParams(corpo)
  for (const campo of CAMPOS_DE_ESCOLA) achadas.push(...form.getAll(campo))
  return achadas
}

/**
 * A escola que uma chamada do jogo manda, comparada com a escola da conta do
 * aluno (adapt2learn#118): só a **categoria**, nunca o valor.
 *
 * - `diferente`: algum `school_id` (query ou corpo) não é a escola do aluno;
 * - `vazia`: mandou o campo sem valor;
 * - `igual`: mandou, e é a escola do aluno;
 * - `null`: não mandou escola nenhuma.
 *
 * `diferente` vence `vazia`, que vence `igual`. É o que o backend contaria
 * como `escola_divergente` e o passo 2 da #118 recusaria (a comparação do
 * backend também é por igualdade exata do texto).
 * @param {string} url
 * @param {unknown} corpo o `postData()` da requisição, quando há
 * @param {string} escolaDoAluno
 * @returns {'igual' | 'diferente' | 'vazia' | null}
 */
export function escolaDaRequisicao(url, corpo, escolaDoAluno) {
  let u
  try {
    u = new URL(url)
  } catch {
    return null
  }
  const valores = []
  for (const campo of CAMPOS_DE_ESCOLA) valores.push(...u.searchParams.getAll(campo))
  valores.push(...escolasDoCorpo(corpo))
  if (valores.length === 0) return null
  const aluno = String(escolaDoAluno ?? '')
  if (valores.some(v => v !== '' && v !== aluno)) return 'diferente'
  if (valores.some(v => v === '')) return 'vazia'
  return 'igual'
}

/**
 * Junta os registros de um jogo: uma linha por método e caminho, com quantas
 * vezes, os status vistos e a conferência com o contrato.
 * @param {{ metodo: string, caminho: string, via: string, status?: number | string, escola?: string | null }[]} registros
 * @param {string[][]} rotas `rotasDoContrato(openapi)`
 */
export function agregar(registros, rotas = []) {
  /** @type {Map<string, { metodo: string, caminho: string, via: string, vezes: number, status: Set<string> }>} */
  const porChave = new Map()
  for (const r of registros) {
    const chave = `${r.metodo} ${r.caminho} ${r.via}`
    const item = porChave.get(chave) ?? {
      metodo: r.metodo,
      caminho: r.caminho,
      via: r.via,
      vezes: 0,
      status: new Set(),
      escola: {},
    }
    item.vezes += 1
    if (r.escola) item.escola[r.escola] = (item.escola[r.escola] ?? 0) + 1
    item.status.add(r.status === undefined ? 'sem resposta' : String(r.status))
    porChave.set(chave, item)
  }
  return [...porChave.values()]
    .sort((a, b) =>
      a.caminho === b.caminho ? (a.metodo < b.metodo ? -1 : 1) : a.caminho < b.caminho ? -1 : 1
    )
    .map(i => ({
      metodo: i.metodo,
      caminho: i.caminho,
      via: i.via,
      vezes: i.vezes,
      status: [...i.status].sort(),
      escola: i.escola,
      contrato: conferirComContrato(i.caminho, rotas).contrato,
    }))
}

/** Caminhos que a #401 procura. */
export const PROCURADOS = Object.freeze(['/api/logs', '/api/rankings', '/api/users'])

/** `true` quando o caminho é um dos procurados ou fica debaixo de um deles. */
export function ehProcurado(caminho) {
  return PROCURADOS.some(p => caminho === p || caminho.startsWith(`${p}/`))
}

/** Ordem fixa das categorias de escola no resumo. */
const ORDEM_DA_ESCOLA = ['diferente', 'vazia', 'igual']

/** `diferente 2, igual 5`, ou `—` quando a linha não mandou escola. */
export function textoDaEscola(escola) {
  const partes = ORDEM_DA_ESCOLA.filter(c => escola?.[c]).map(c => `${c} ${escola[c]}`)
  return partes.length ? partes.join(', ') : '—'
}

/**
 * Soma das categorias de escola das linhas de um ou mais jogos.
 * @param {{ escola?: Record<string, number> }[]} linhas
 */
export function somaDaEscola(linhas) {
  const soma = { diferente: 0, vazia: 0, igual: 0 }
  for (const l of linhas) for (const c of ORDEM_DA_ESCOLA) soma[c] += l.escola?.[c] ?? 0
  return soma
}

/**
 * O resumo em Markdown (resumo do run, log público): id do jogo, método,
 * caminho, via, vezes, status, escola (só a categoria) e contrato. Nada de
 * dado de aluno.
 * @param {{ id: string, segundos: number, carregou: boolean, linhas: ReturnType<typeof agregar> }[]} jogos
 */
export function relatorio(jogos) {
  const saida = ['## Rede dos jogos na homologação (adapt2learn#401, #118)', '']
  saida.push(
    'Só método, caminho normalizado, status e, na coluna escola, se o `school_id` que o jogo mandou (query ou corpo) é **igual** à escola da conta do aluno, **diferente**, **vazia**, ou não veio (—). Nunca o valor. Ausência de chamada num tempo de observação **não prova** código morto: a chamada pode depender de uma fase ou de um botão que o observador não alcança.',
    ''
  )
  const todas = jogos.flatMap(j => j.linhas)
  const total = somaDaEscola(todas)
  const comDiferente = jogos.filter(j => somaDaEscola(j.linhas).diferente > 0).map(j => j.id)
  saida.push(
    '### Escola enviada pelos jogos (adapt2learn#118)',
    '',
    `${jogos.length} jogo(s), ${jogos.filter(j => j.carregou).length} com canvas, ` +
      `${jogos.filter(j => j.linhas.length > 0).length} com alguma chamada à API. ` +
      `Chamadas com escola: diferente ${total.diferente}, vazia ${total.vazia}, igual ${total.igual}.`,
    comDiferente.length
      ? `**Jogos com escola diferente da do aluno: ${comDiferente.join(', ')}.**`
      : 'Nenhum jogo mandou escola diferente da do aluno.',
    ''
  )
  for (const j of jogos) {
    const procurados = j.linhas.filter(l => ehProcurado(l.caminho))
    saida.push(`### ${j.id}`, '')
    saida.push(
      `Observado por ${j.segundos} s. Canvas do jogo ${j.carregou ? 'apareceu' : '**não apareceu**'}. ` +
        (procurados.length
          ? `**Chamou ${[...new Set(procurados.map(l => l.caminho))].join(', ')}.**`
          : 'Nenhuma chamada a /api/logs, /api/rankings ou /api/users.'),
      ''
    )
    if (j.linhas.length === 0) {
      saida.push('Nenhuma chamada à API.', '')
      continue
    }
    saida.push(
      '| método | caminho | via | vezes | status | escola | contrato |',
      '| --- | --- | --- | --- | --- | --- | --- |'
    )
    for (const l of j.linhas) {
      saida.push(
        `| ${l.metodo} | \`${l.caminho}\` | ${l.via} | ${l.vezes} | ${l.status.join(', ')} | ${textoDaEscola(l.escola)} | ${l.contrato} |`
      )
    }
    saida.push('')
  }
  return saida.join('\n')
}

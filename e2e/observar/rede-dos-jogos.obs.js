// Observador de rede dos jogos (adapt2learn#401). NÃO é teste de regressão:
// não entra no job de E2E do lote (a config padrão só pega *.spec.js) e roda
// pelo workflow manual observar_rede_dos_jogos.yml, com a config
// playwright.observar.config.js.
//
// O aluno sintético entra, a lista de GET /api/games dá o caminho de cada jogo
// pedido, e o jogo abre com os seis parâmetros do contrato. Durante a
// observação o canvas recebe cliques (centro e faixa de baixo) e Enter a cada 10 s, para passar de
// tela de título. Cada requisição a /api/ vira método + caminho normalizado +
// status (regras em scripts/e2e/rede-dos-jogos.mjs), mais a categoria da
// escola que o jogo mandou (adapt2learn#118: igual, diferente ou vazia em
// relação à escola da conta). Nada de corpo, de query, de escola nem de uid
// sai no log ou no resumo.
//
// Requisição a /api/ fora da homologação (o site e a API dela, E2E_API_URL), ou
// a host da produção, é abortada antes de sair e anotada como "bloqueada".
import { appendFileSync, readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { entrar } from '../apoio.js'
import { caminhoParaAbrir } from '../../src/utils/urlDoJogo.js'
import { rotasDoContrato } from '../../scripts/medir-caminhos-dos-jogos.mjs'
import {
  agregar,
  deveBloquear,
  escolaDaRequisicao,
  jogosPedidos,
  listaDoInput,
  pedidosPeloApelido,
  redigirLinha,
  registroDaRequisicao,
  relatorio,
} from '../../scripts/e2e/rede-dos-jogos.mjs'

const PEDIDOS = listaDoInput(process.env.OBSERVAR_JOGOS)
/** Onde clicar no canvas a cada 10 s, em fração da largura e da altura. */
const PONTOS_DE_CLIQUE = [
  [0.5, 0.5],
  [0.5, 0.65],
  [0.5, 0.8],
  [0.3, 0.75],
  [0.7, 0.75],
]
const SEGUNDOS = Math.min(Math.max(Number(process.env.OBSERVAR_SEGUNDOS) || 90, 15), 300)

test('rede dos jogos pedidos, como aluno sintético', async ({ page, baseURL }) => {
  expect(PEDIDOS.length, 'OBSERVAR_JOGOS vazio: diga quais jogos observar').toBeGreaterThan(0)
  test.setTimeout((SEGUNDOS + 60) * 1000 * PEDIDOS.length + 120_000)
  // A SPA da homologação chama o Cloud Run dela direto (VITE_API_BASE_URL):
  // essa origem também é da homologação. Host da produção é recusado antes.
  const apiDaHomologacao = process.env.E2E_API_URL || ''
  expect(/adapt2learn-api/i.test(apiDaHomologacao), 'E2E_API_URL aponta para a produção').toBe(
    false
  )
  const origem = [baseURL, apiDaHomologacao].filter(Boolean)
  const rotas = rotasDoContrato(JSON.parse(readFileSync('contrato/openapi.json', 'utf8')))

  /** @type {{ metodo: string, caminho: string, via: string, status?: number | string }[] | null} */
  let registrosDoJogo = null
  const sensiveis = []
  const porRequisicao = new Map()

  await page.route('**/*', rota => {
    const url = rota.request().url()
    if (deveBloquear(url, origem)) return rota.abort('blockedbyclient')
    return rota.continue()
  })
  // Diagnóstico do login, só por host (público: está no bundle) e status.
  const porHost = new Map()
  const anotarHost = (url, marca) => {
    let host = '?'
    try {
      host = new URL(url).host
    } catch {
      // URL estranha: conta como '?'
    }
    const chave = `${host} ${marca}`
    porHost.set(chave, (porHost.get(chave) ?? 0) + 1)
  }
  page.on('request', req => anotarHost(req.url(), `pedido:${req.method()}`))
  page.on('response', resp => anotarHost(resp.url(), String(resp.status())))
  page.on('requestfailed', req => anotarHost(req.url(), `falhou:${req.failure()?.errorText ?? ''}`))
  const mostrarHosts = () =>
    console.log(
      'Requisições por host e status:\n' +
        [...porHost.entries()].map(([k, n]) => `  ${k} ×${n}`).join('\n')
    )

  // Console do jogo, para saber se o Unity rodou: por tipo, e até 8 erros por
  // jogo, passadas por redigirLinha (sessão, query e cara de segredo) antes do log.
  let consoleDoJogo = null
  page.on('console', msg => {
    if (!consoleDoJogo) return
    const tipo = msg.type()
    consoleDoJogo.porTipo[tipo] = (consoleDoJogo.porTipo[tipo] ?? 0) + 1
    const chave = /rank|leaderboard|\blogs?\b|\/api\/|http|server|score|pontua/i
    if (tipo === 'log' && consoleDoJogo.chave.length < 25 && chave.test(msg.text())) {
      consoleDoJogo.chave.push(redigirLinha(msg.text(), sensiveis))
    }
    if ((tipo === 'error' || tipo === 'warning') && consoleDoJogo.amostra.length < 8) {
      consoleDoJogo.amostra.push(`${tipo}: ${redigirLinha(msg.text(), sensiveis)}`)
    }
  })
  page.on('pageerror', erro => {
    if (consoleDoJogo && consoleDoJogo.amostra.length < 8) {
      consoleDoJogo.amostra.push(`pageerror: ${redigirLinha(erro?.message ?? erro, sensiveis)}`)
    }
  })

  page.on('request', req => {
    if (!registrosDoJogo) return
    const r = registroDaRequisicao(req.url(), req.method(), origem, sensiveis)
    if (!r) return
    // #118: só a categoria (igual, diferente, vazia ou nada) da escola que o
    // jogo mandou, comparada com a da conta. O valor nunca sai daqui.
    let corpo = null
    try {
      corpo = req.postData()
    } catch {
      // corpo binário ou ilegível: conta só a query
    }
    r.escola = escolaDaRequisicao(req.url(), corpo, String(perfil?.school_id ?? ''))
    registrosDoJogo.push(r)
    porRequisicao.set(req, r)
  })
  page.on('response', resp => {
    const r = porRequisicao.get(resp.request())
    if (r) r.status = resp.status()
  })
  page.on('requestfailed', req => {
    const r = porRequisicao.get(req)
    if (r && r.status === undefined) r.status = r.via === 'bloqueada' ? 'bloqueada' : 'falhou'
  })

  // O perfil fica só em memória: uid e escola vão para a URL do jogo (como na
  // plataforma) e para a lista do que nunca sai no resumo.
  const respostaDoMe = page.waitForResponse(
    r => new URL(r.url()).pathname === '/api/me' && r.request().method() === 'GET' && r.ok()
  )
  let perfil
  try {
    await entrar(page, 'aluno')
    perfil = await (await respostaDoMe).json()
  } catch (erro) {
    mostrarHosts()
    throw erro
  }
  sensiveis.push(String(perfil?.uid ?? ''), String(perfil?.school_id ?? ''))
  expect(perfil?.uid, 'o /me não trouxe o perfil do aluno').toBeTruthy()

  const listaDeJogos = page.waitForResponse(
    r => new URL(r.url()).pathname === '/api/games' && r.request().method() === 'GET'
  )
  await page.getByText('Jogar agora').click()
  const { achados, faltando, ambiguos } = jogosPedidos(await (await listaDeJogos).json(), PEDIDOS)
  expect(ambiguos, 'começo de id que casa com mais de um jogo').toEqual([])
  // Fora da lista do aluno (a oferta da escola sintética): id inteiro abre pelo
  // apelido; começo de id não dá para abrir.
  const peloApelido = pedidosPeloApelido(faltando)
  const semComoAbrir = faltando.filter(p => !peloApelido.some(a => a.pedido === p))
  expect(
    semComoAbrir,
    'fora da lista do aluno: passe o id inteiro para abrir pelo apelido'
  ).toEqual([])
  achados.push(...peloApelido)

  const resultados = []
  for (const jogo of achados) {
    registrosDoJogo = []
    consoleDoJogo = { porTipo: {}, amostra: [], chave: [] }
    porHost.clear()
    const qs = new URLSearchParams({
      user_id: String(perfil.uid),
      school_id: String(perfil.school_id ?? ''),
      game_id: jogo.id,
      discipline: 'Matemática',
      subarea: 'Números',
      session_number: '1',
    })
    // Como a SPA (caminhoParaAbrir): a pasta versionada só se responder; senão,
    // recua para o apelido. Sem isso, versão não copiada vira 404 e o jogo nem abre.
    const abrir =
      (await caminhoParaAbrir({ caminho: jogo.caminho, path: jogo.path ?? null }, async url => {
        const r = await page.request.head(url, { timeout: 5_000 }).catch(() => null)
        return Boolean(r?.ok())
      })) ?? jogo.caminho
    const recuou = abrir !== jogo.caminho
    await page.goto(`/${abrir.replace(/\/+$/, '')}/?${qs}`, {
      waitUntil: 'domcontentloaded',
    })
    const canvas = page.locator('canvas').first()
    const carregou = await canvas
      .waitFor({ state: 'visible', timeout: 45_000 })
      .then(() => true)
      .catch(() => false)
    const fim = Date.now() + SEGUNDOS * 1000
    while (Date.now() < fim) {
      await page.waitForTimeout(Math.min(10_000, Math.max(0, fim - Date.now())))
      if (carregou && Date.now() < fim) {
        // Centro e a faixa de baixo, onde os botões de "jogar" e de resposta
        // costumam ficar: alcança mais telas do que só o centro (#118).
        const caixa = await canvas.boundingBox().catch(() => null)
        const pontos = caixa
          ? PONTOS_DE_CLIQUE.map(([x, y]) => ({ x: caixa.width * x, y: caixa.height * y }))
          : [undefined]
        for (const position of pontos) {
          await canvas.click({ timeout: 5_000, position }).catch(() => {})
          await page.waitForTimeout(400)
        }
        await page.keyboard.press('Enter').catch(() => {})
      }
    }
    resultados.push({
      id:
        jogo.pelaLista === false
          ? `${jogo.id} (fora da lista do aluno, aberto pelo apelido)`
          : recuou
            ? `${jogo.id} (versão sem pasta própria, aberto pelo apelido)`
            : jogo.id,
      segundos: SEGUNDOS,
      carregou,
      linhas: agregar(registrosDoJogo, rotas),
    })
    registrosDoJogo = null
    console.log(`--- ${jogo.id}: console ${JSON.stringify(consoleDoJogo.porTipo)}`)
    for (const linha of consoleDoJogo.amostra) console.log(`    ${linha}`)
    for (const linha of consoleDoJogo.chave) console.log(`    log: ${linha}`)
    mostrarHosts()
    consoleDoJogo = null
  }

  const md = relatorio(resultados)
  console.log(md)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${md}\n`)
})

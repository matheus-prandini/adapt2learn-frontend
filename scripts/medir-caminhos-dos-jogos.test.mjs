import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { brotliCompressSync, gzipSync } from 'node:zlib'
import { spawnSync } from 'node:child_process'
import { afterEach, describe, expect, it } from 'vitest'

import {
  CLASSES_DA_ENTRADA,
  ROTULO_DO_CONTRATO,
  caminhosConferidos,
  conferirComContrato,
  rotasDoContrato,
  separarColados,
  METODO_NAO_INFERIDO,
  agregarCaminhos,
  caminhosDaApi,
  juntarCaminhos,
  metodoDaChamada,
  normalizarCaminho,
  relatorioDosCaminhos,
  chamadasComHost,
  classificarBinario,
  classificarTexto,
  compressaoDe,
  ehBinario,
  ehTexto,
  entradaDaApi,
  medirJogo,
  medirTodos,
  relatorio,
  relatorioDaEntrada,
  veredito,
  LEITURA_DO_USER_ID,
  leituraDoUserId,
  relatorioDoUserId,
  semComentarios,
  escolaDoTexto,
  origemDaEscola,
  ORIGEM_DA_ESCOLA,
  relatorioDaEscola,
} from './medir-caminhos-dos-jogos.mjs'

// Bundles sintéticos, no formato do template padrão do Unity WebGL.
const INDEX_RELATIVO = `<!DOCTYPE html><html><head>
<link rel="stylesheet" href="TemplateData/style.css"></head><body>
<canvas id="unity-canvas"></canvas>
<script>
  var buildUrl = "Build";
  var loaderUrl = buildUrl + "/jogo.loader.js";
  var config = { dataUrl: buildUrl + "/jogo.data.gz", streamingAssetsUrl: "StreamingAssets" };
  fetch("/api/word-challenges/next?game_id=x");
</script></body></html>`

const INDEX_ABSOLUTO = `<html><body><script>
  var buildUrl = "/games/jogoB/Build";
  var loaderUrl = buildUrl + "/jogo.loader.js";
</script></body></html>`

const pastas = []
function pastaTemp() {
  const p = mkdtempSync(join(tmpdir(), 'medir-jogos-'))
  pastas.push(p)
  return p
}
afterEach(() => {
  while (pastas.length) rmSync(pastas.pop(), { recursive: true, force: true })
})

function jogo(raiz, id, arquivos) {
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const caminho = join(raiz, id, nome)
    mkdirSync(join(caminho, '..'), { recursive: true })
    writeFileSync(caminho, conteudo)
  }
  return join(raiz, id)
}

describe('classificarTexto', () => {
  it('template padrão do Unity (relativo) não tem quebra nem conferir', () => {
    const achados = classificarTexto(INDEX_RELATIVO, { html: true })
    expect(achados.filter(a => a.tipo !== 'neutro')).toEqual([])
  })

  it('/api/ por caminho absoluto é neutro: a API não muda de lugar', () => {
    expect(classificarTexto('fetch("/api/igplato/answer")')).toEqual([
      { tipo: 'neutro', trecho: '/api/igplato/answer' },
    ])
  })

  it.each([
    ['"/games/jogoB/Build/x.loader.js"', '/games/jogoB/Build/x.loader.js'],
    ["'/Build/x.wasm'", '/Build/x.wasm'],
    ['`/StreamingAssets/a.json`', '/StreamingAssets/a.json'],
    ['url(/TemplateData/logo.png)', '/TemplateData/logo.png'],
    ['"/Build"', '/Build'],
  ])('%s é quebra', (texto, trecho) => {
    expect(classificarTexto(texto)).toEqual([{ tipo: 'quebra', trecho }])
  })

  it('/api/games/... não é confundido com /games/', () => {
    expect(classificarTexto('"/api/games/abc"').map(a => a.tipo)).toEqual(['neutro'])
  })

  it('nome parecido com as pastas do bundle não é quebra', () => {
    expect(classificarTexto('"/Builder/x"')).toEqual([])
  })

  it('<base href="/..."> no HTML é quebra; fora do HTML não é lido como tag', () => {
    const html = '<head><base href="/jogo/"></head>'
    expect(classificarTexto(html, { html: true })).toContainEqual({
      tipo: 'quebra',
      trecho: '/jogo/',
    })
    expect(classificarTexto(html)).toEqual([])
  })

  it('src/href absoluto que não é do bundle fica para conferir, só no HTML', () => {
    const html = '<link rel="icon" href="/favicon.ico"><script src="//cdn.exemplo/x.js"></script>'
    expect(classificarTexto(html, { html: true })).toEqual([
      { tipo: 'conferir', trecho: '/favicon.ico' },
    ])
  })

  it('mesmo trecho repetido conta uma vez, e trecho longo é cortado', () => {
    const longo = `/games/${'a'.repeat(300)}`
    const achados = classificarTexto(`"${longo}" "${longo}"`)
    expect(achados).toHaveLength(1)
    expect(achados[0].trecho.length).toBe(121)
    expect(achados[0].trecho.endsWith('…')).toBe(true)
  })
})

describe('compressaoDe e ehTexto', () => {
  it('tira .gz e .br e reconhece texto pela extensão de baixo', () => {
    expect(compressaoDe('Build/x.loader.js.gz').base).toBe('Build/x.loader.js')
    expect(compressaoDe('Build/x.framework.js.br').base).toBe('Build/x.framework.js')
    expect(compressaoDe('index.html').descomprime).toBeNull()
    expect(ehTexto('Build/x.framework.js.br')).toBe(true)
    expect(ehTexto('Build/x.wasm.gz')).toBe(false)
    expect(ehTexto('Build/x.data')).toBe(false)
    expect(ehTexto('README')).toBe(false)
  })
})

describe('medirJogo e veredito', () => {
  it('lê .gz e .br e acha o caminho absoluto dentro deles', () => {
    const raiz = pastaTemp()
    const p = jogo(raiz, 'jogoC', {
      'index.html': INDEX_RELATIVO,
      'Build/jogo.loader.js.gz': gzipSync('var u="/games/jogoC/Build/jogo.wasm";'),
      'Build/jogo.framework.js.br': brotliCompressSync('var s="/StreamingAssets/cfg.json";'),
      'Build/jogo.wasm.gz': gzipSync(Buffer.from([0, 1, 2, 3])),
    })
    const medida = medirJogo(p)
    expect(medida.lidos).toBe(3)
    expect(medida.ilegiveis).toEqual([])
    const quebras = medida.achados.filter(a => a.tipo === 'quebra')
    expect(quebras).toHaveLength(2)
    expect(quebras).toEqual(
      expect.arrayContaining([
        {
          arquivo: join('Build', 'jogo.framework.js.br'),
          tipo: 'quebra',
          trecho: '/StreamingAssets/cfg.json',
        },
        {
          arquivo: join('Build', 'jogo.loader.js.gz'),
          tipo: 'quebra',
          trecho: '/games/jogoC/Build/jogo.wasm',
        },
      ])
    )
    expect(veredito(medida)).toBe('quebra')
  })

  it('arquivo comprimido que não descomprime vira ilegível, não "relativo"', () => {
    const raiz = pastaTemp()
    const p = jogo(raiz, 'jogoD', { 'Build/x.loader.js.gz': 'isto não é gzip' })
    const medida = medirJogo(p)
    expect(medida).toMatchObject({ lidos: 0, ilegiveis: [join('Build', 'x.loader.js.gz')] })
    expect(veredito(medida)).toBe('sem-texto')
  })

  it('quebra vence conferir, que vence relativo', () => {
    expect(veredito({ lidos: 1, achados: [{ tipo: 'conferir' }, { tipo: 'quebra' }] })).toBe(
      'quebra'
    )
    expect(veredito({ lidos: 1, achados: [{ tipo: 'neutro' }, { tipo: 'conferir' }] })).toBe(
      'conferir'
    )
    expect(veredito({ lidos: 1, achados: [{ tipo: 'neutro' }] })).toBe('relativo')
    expect(veredito({ lidos: 0, achados: [] })).toBe('sem-texto')
  })
})

describe('binários (.data/.wasm): onde moram as strings do código do jogo', () => {
  // Strings como o IL2CPP as deixa: ASCII cercado de bytes não imprimíveis, sem aspas.
  const bin = (...partes) =>
    Buffer.concat(partes.flatMap(p => [Buffer.from([0, 7]), Buffer.from(p, 'latin1')]))

  it('caminho absoluto do bundle dentro do binário é quebra; /api/ é neutro', () => {
    const texto = bin('/games/jogoE/StreamingAssets/fase1.json', '/api/igplato/answer').toString(
      'latin1'
    )
    expect(classificarBinario(texto)).toEqual([
      { tipo: 'quebra', trecho: '/games/jogoE/StreamingAssets/fase1.json' },
      { tipo: 'neutro', trecho: '/api/igplato/answer' },
    ])
  })

  it('URL com domínio apontando para /games/ é quebra, no binário e no texto', () => {
    const url = 'https://exemplo.web.app/games/jogoE/Build/x.data'
    expect(classificarBinario(bin(url).toString('latin1'))).toContainEqual({
      tipo: 'quebra',
      trecho: url,
    })
    expect(classificarTexto(`"${url}"`)).toContainEqual({ tipo: 'quebra', trecho: url })
  })

  it('caminho de máquina de build e /api/games não contam como quebra', () => {
    const texto = bin('/home/ci/Build/Library/x.cs', 'C:/proj/Build/y', '/api/games/abc').toString(
      'latin1'
    )
    expect(classificarBinario(texto)).toEqual([{ tipo: 'neutro', trecho: '/api/games/abc' }])
  })

  it('medirJogo lê .data e .wasm (inclusive .br/.gz) e conta à parte', () => {
    const raiz = pastaTemp()
    const p = jogo(raiz, 'jogoE', {
      'index.html': INDEX_RELATIVO,
      'Build/jogo.data.br': brotliCompressSync(bin('/api/word-challenges/next')),
      'Build/jogo.wasm.gz': gzipSync(bin('/StreamingAssets/cfg.json')),
    })
    const medida = medirJogo(p)
    expect(medida.lidos).toBe(1)
    expect(medida.binarios).toBe(2)
    expect(medida.achados).toContainEqual({
      arquivo: join('Build', 'jogo.wasm.gz'),
      tipo: 'quebra',
      trecho: '/StreamingAssets/cfg.json',
    })
    expect(veredito(medida)).toBe('quebra')
    expect(ehBinario('Build/jogo.data')).toBe(true)
    expect(ehBinario('index.html')).toBe(false)
  })
})

describe('medirTodos e relatorio', () => {
  it('um veredito por jogo, em ordem, e o resumo conta cada um', () => {
    const raiz = pastaTemp()
    jogo(raiz, 'jogoB', { 'index.html': INDEX_ABSOLUTO })
    jogo(raiz, 'jogoA', { 'index.html': INDEX_RELATIVO, 'Build/jogo.data': 'binário' })
    writeFileSync(join(raiz, 'solto.txt'), '"/games/x"')
    const resultados = medirTodos(raiz)
    expect(resultados.map(r => [r.id, r.veredito])).toEqual([
      ['jogoA', 'relativo'],
      ['jogoB', 'quebra'],
    ])
    const texto = relatorio(resultados)
    expect(texto).toContain('| jogoA | relativo | 1 | 1 | 0 | 0 | 1 |')
    expect(texto).toContain('| jogoB | quebra | 1 | 0 | 1 | 0 | 0 |')
    expect(texto).toContain('- quebra: `/games/jogoB/Build` em `index.html`')
    expect(texto).toContain('Jogos: 2. quebra: 1. conferir: 0. relativo: 1. sem-texto: 0.')
    expect(texto).not.toContain('### jogoA')
  })
})

describe('linha de comando', () => {
  const script = join(import.meta.dirname, 'medir-caminhos-dos-jogos.mjs')
  const roda = (...args) =>
    spawnSync(process.execPath, [script, ...args], {
      encoding: 'utf8',
      env: { ...process.env, GITHUB_STEP_SUMMARY: '' },
    })

  it('sai 2 sem pasta e com pasta sem jogo', () => {
    expect(roda().status).toBe(2)
    expect(roda(pastaTemp()).status).toBe(2)
  })

  it('sai 0 depois de medir, mesmo com quebra: o veredito está na saída', () => {
    const raiz = pastaTemp()
    jogo(raiz, 'jogoB', { 'index.html': INDEX_ABSOLUTO })
    const r = roda(raiz)
    expect(r.status).toBe(0)
    expect(r.stdout).toContain('| jogoB | quebra |')
  })
})

// front #116 (ADR 0011 do backend): por onde o jogo chama a API. Binários
// sintéticos, no formato de string do IL2CPP (bytes soltos em volta, sem aspas).
const bin = (...strings) =>
  Buffer.concat(strings.flatMap(t => [Buffer.from([0, 7, 0x12]), Buffer.from(t, 'latin1')]))

describe('chamadasComHost', () => {
  it('separa run.app, Hosting e outro host; ignora URL sem /api que não é run.app', () => {
    const texto =
      'a "https://api-x7-uc.a.run.app/api/sessions" b https://jogo.web.app/api/eventos ' +
      'https://proj.firebaseapp.com/api/z https://unity3d.com/webgl https://meu.dominio.br/api/y ' +
      'http://localhost:8000/api/dev'
    expect(chamadasComHost(texto)).toEqual([
      { via: 'run-app', trecho: 'https://api-x7-uc.a.run.app/api/sessions' },
      { via: 'hosting', trecho: 'https://jogo.web.app/api/eventos' },
      { via: 'hosting', trecho: 'https://proj.firebaseapp.com/api/z' },
      { via: 'outro-host', trecho: 'https://meu.dominio.br/api/y' },
      { via: 'outro-host', trecho: 'http://localhost:8000/api/dev' },
    ])
  })

  it('host run.app sozinho conta: a base pode ser juntada ao caminho em runtime', () => {
    expect(chamadasComHost('\u0000https://api-x7-uc.a.run.app\u0000')).toEqual([
      { via: 'run-app', trecho: 'https://api-x7-uc.a.run.app' },
    ])
  })

  it('não confunde texto colado antes do esquema', () => {
    expect(chamadasComHost('xhttps://a.run.app/api/x')).toEqual([])
  })
})

describe('entradaDaApi', () => {
  it('as quatro classes', () => {
    expect(entradaDaApi({ api: [{ via: 'hosting' }] })).toBe('relativa')
    expect(entradaDaApi({ api: [{ via: 'run-app' }] })).toBe('absoluta')
    expect(entradaDaApi({ api: [{ via: 'outro-host' }] })).toBe('absoluta')
    expect(entradaDaApi({ api: [{ via: 'hosting' }, { via: 'run-app' }] })).toBe('as-duas')
    expect(entradaDaApi({ api: [] })).toBe('nenhuma')
    expect(entradaDaApi({})).toBe('nenhuma')
  })
})

describe('medirJogo + relatorioDaEntrada: as quatro classes com binário sintético', () => {
  function quatroJogos() {
    const raiz = pastaTemp()
    // relativa: /api solto no .data comprimido e no index (Unity padrão).
    jogo(raiz, 'jogoRelativo', {
      'index.html': INDEX_RELATIVO,
      'Build/jogo.data.gz': gzipSync(bin('/api/user_responses', 'Assets/x')),
    })
    // absoluta: só URL do Cloud Run no .wasm comprimido em brotli.
    jogo(raiz, 'jogoAbsoluto', {
      'index.html': '<html></html>',
      'Build/jogo.wasm.br': brotliCompressSync(
        bin('https://api-x7-uc.a.run.app/api/user_responses', 'UnityEngine')
      ),
    })
    // as-duas: base run.app e caminho /api em strings separadas.
    jogo(raiz, 'jogoAsDuas', {
      'index.html': '<html></html>',
      'Build/jogo.data': bin('https://api-x7-uc.a.run.app', '/api/igplato/answer'),
    })
    // nenhuma: não fala com a API.
    jogo(raiz, 'jogoSemApi', {
      'index.html': '<html></html>',
      'Build/jogo.data': bin('https://unity3d.com/webgl', 'Assets/y'),
    })
    return medirTodos(raiz)
  }

  it('classifica cada jogo', () => {
    const r = Object.fromEntries(quatroJogos().map(j => [j.id, j.entrada]))
    expect(r).toEqual({
      jogoAbsoluto: 'absoluta',
      jogoAsDuas: 'as-duas',
      jogoRelativo: 'relativa',
      jogoSemApi: 'nenhuma',
    })
  })

  it('resumo: contagem e ids por classe, e o que sai do Hosting listado', () => {
    const texto = relatorioDaEntrada(quatroJogos())
    expect(texto).toContain('| relativa | 1 | jogoRelativo |')
    expect(texto).toContain('| as-duas | 1 | jogoAsDuas |')
    expect(texto).toContain('| absoluta | 1 | jogoAbsoluto |')
    expect(texto).toContain('| nenhuma | 1 | jogoSemApi |')
    expect(texto).toContain(
      '- run-app: `https://api-x7-uc.a.run.app/api/user_responses` em `Build/jogo.wasm.br`'
    )
    expect(texto).toContain('2 jogo(s) chamam a API pela reescrita do Hosting: ela fica.')
    expect(CLASSES_DA_ENTRADA).toEqual(['relativa', 'as-duas', 'absoluta', 'nenhuma'])
  })

  it('zero pelo Hosting diz que nenhum usa a reescrita', () => {
    const raiz = pastaTemp()
    jogo(raiz, 'soRun', { 'Build/j.data': bin('https://a.run.app/api/x') })
    expect(relatorioDaEntrada(medirTodos(raiz))).toContain(
      'Nenhum jogo chama a API pela reescrita do Hosting.'
    )
  })

  it('o relatório geral leva a seção da entrada', () => {
    expect(relatorio(quatroJogos())).toContain('## Por onde os jogos chamam a API (ADR 0011)')
  })
})

describe('caminhos da API por jogo (#161, ADR 0012)', () => {
  describe('normalizarCaminho', () => {
    it('número, uuid, hex longo e id do Firestore viram {param}', () => {
      expect(normalizarCaminho('/api/sessions/42/answers')).toBe('/api/sessions/{param}/answers')
      expect(normalizarCaminho('/api/games/123e4567-e89b-12d3-a456-426614174000')).toBe(
        '/api/games/{param}'
      )
      expect(normalizarCaminho('/api/x/0123456789abcdef01')).toBe('/api/x/{param}')
      expect(normalizarCaminho('/api/games/aB3dE5gH7jK9mN1pQ3sT/deploys')).toBe(
        '/api/games/{param}/deploys'
      )
      expect(normalizarCaminho('/api/games/{game_id}')).toBe('/api/games/{param}')
    })

    it('nome de rota fica, mesmo longo, se não tiver dígito', () => {
      expect(normalizarCaminho('/api/word-challenges/responses')).toBe(
        '/api/word-challenges/responses'
      )
      expect(normalizarCaminho('/api/igplato/answer')).toBe('/api/igplato/answer')
    })

    it('tira query, fragmento, ponto final e barra repetida', () => {
      expect(normalizarCaminho('/api/word-challenges/next?game_id=x')).toBe(
        '/api/word-challenges/next'
      )
      expect(normalizarCaminho('/api//user_responses#a')).toBe('/api/user_responses')
      expect(normalizarCaminho('/api/puzzles.')).toBe('/api/puzzles')
    })

    it('termina em / quando o jogo completa em runtime: marca com …', () => {
      expect(normalizarCaminho('/api/sessions/')).toBe('/api/sessions/…')
      expect(normalizarCaminho('/api/')).toBe('/api/…')
    })

    it('controle negativo: o que não começa com /api/ não é caminho da API', () => {
      for (const bruto of ['/apis/x', '/home/api/x', 'api/x', '/games/x/api/y', '/API/x']) {
        expect(normalizarCaminho(bruto)).toBeNull()
      }
    })
  })

  describe('metodoDaChamada', () => {
    it('method explícito depois do caminho', () => {
      expect(metodoDaChamada('fetch("', '", { method: "POST", body })')).toBe('POST')
      expect(metodoDaChamada('fetch(`', "`, {headers: {}, method:'delete'})")).toBe('DELETE')
    })

    it('.post( / .get( logo antes do caminho', () => {
      expect(metodoDaChamada('axios.post("', '", dados)')).toBe('POST')
      expect(metodoDaChamada('$.get(', ')')).toBe('GET')
    })

    it('fetch sem method é GET', () => {
      expect(metodoDaChamada('fetch("', '").then(r => r.json())')).toBe('GET')
    })

    it('o method da chamada vizinha não conta', () => {
      expect(metodoDaChamada('fetch("', '"); fetch("/api/x", { method: "POST" })')).toBe('GET')
      expect(metodoDaChamada('fetch("', '") , fetch("/api/x", { method: "POST" })')).toBe('GET')
      expect(
        metodoDaChamada('var u = "', '"\n var v = "/api/x"; post({ method: "PUT" })')
      ).toBeNull()
    })

    it('sem pista, não inventa', () => {
      expect(metodoDaChamada('var u = "', '";')).toBeNull()
      expect(metodoDaChamada('', '')).toBeNull()
    })
  })

  describe('caminhosDaApi', () => {
    it('acha caminho solto e depois de host, com o método do texto', () => {
      const js = `fetch("/api/word-challenges/list") , fetch("/api/user_responses", { method: "POST", body: b });
        fetch("https://api-x.a.run.app/api/word-challenges/next?game_id=1");
        var base = "/api/sessions/";`
      expect(caminhosDaApi(js)).toEqual([
        { caminho: '/api/word-challenges/list', metodo: 'GET' },
        { caminho: '/api/user_responses', metodo: 'POST' },
        { caminho: '/api/word-challenges/next', metodo: 'GET' },
        { caminho: '/api/sessions/…', metodo: null },
      ])
    })

    it('no binário não infere método, mesmo com pista em volta', () => {
      const bin = 'POST\u0000/api/user_responses\u0000method:"POST"\u0000/api/igplato/answer\u0000'
      expect(caminhosDaApi(bin, { binario: true })).toEqual([
        { caminho: '/api/user_responses', metodo: null },
        { caminho: '/api/igplato/answer', metodo: null },
      ])
    })

    it('controle negativo: parecido com caminho, mas não é /api/ no começo', () => {
      const texto = '"/home/user/api/x" "/apis/y" "x/api/z" "/games/j/api/w" "/API/k"'
      expect(caminhosDaApi(texto)).toEqual([])
      expect(caminhosDaApi(texto, { binario: true })).toEqual([])
    })
  })

  it('juntarCaminhos: um por caminho, métodos em ordem fixa, vazio = não inferido', () => {
    expect(
      juntarCaminhos([
        { caminho: '/api/b', metodo: null },
        { caminho: '/api/a', metodo: 'POST' },
        { caminho: '/api/a', metodo: 'GET' },
        { caminho: '/api/a', metodo: null },
      ])
    ).toEqual([
      { caminho: '/api/a', metodos: ['GET', 'POST'] },
      { caminho: '/api/b', metodos: [] },
    ])
  })

  it('agregarCaminhos: caminho → quantos jogos, mais jogos primeiro', () => {
    const resultados = [
      {
        id: 'j1',
        caminhos: [
          { caminho: '/api/x', metodos: ['GET'] },
          { caminho: '/api/y', metodos: [] },
        ],
      },
      { id: 'j2', caminhos: [{ caminho: '/api/y', metodos: ['POST'] }] },
      { id: 'j3', caminhos: [] },
    ]
    expect(agregarCaminhos(resultados)).toEqual([
      { caminho: '/api/y', metodos: ['POST'], jogos: 2 },
      { caminho: '/api/x', metodos: ['GET'], jogos: 1 },
    ])
  })

  it('medirJogo lê o binário comprimido e o texto, e o relatório agrega', () => {
    const raiz = pastaTemp()
    jogo(raiz, 'jogoA', {
      'index.html': '<script>fetch("/api/word-challenges/next?game_id=x")</script>',
      'Build/jogo.data.gz': gzipSync(
        Buffer.from('\u0000/api/user_responses\u0000/api/sessions/7\u0000', 'latin1')
      ),
    })
    jogo(raiz, 'jogoB', {
      'Build/jogo.wasm.br': brotliCompressSync(
        Buffer.from('xx/api/user_responses\u0000', 'latin1')
      ),
      'index.html': '<p>sem api</p>',
    })
    jogo(raiz, 'jogoC', { 'index.html': '<p>nada</p>' })
    const resultados = medirTodos(raiz)
    expect(resultados.find(r => r.id === 'jogoA').caminhos).toEqual([
      { caminho: '/api/sessions/{param}', metodos: [], contrato: 'sem-contrato' },
      { caminho: '/api/user_responses', metodos: [], contrato: 'sem-contrato' },
      { caminho: '/api/word-challenges/next', metodos: ['GET'], contrato: 'sem-contrato' },
    ])
    // "xx/api/..." no binário tem letra colada antes: não conta.
    expect(resultados.find(r => r.id === 'jogoB').caminhos).toEqual([])

    const texto = relatorioDosCaminhos(resultados)
    expect(texto).toContain('| `/api/word-challenges/next` | GET | 1 | — |')
    expect(texto).toContain(`| \`/api/user_responses\` | ${METODO_NAO_INFERIDO} | 1 | — |`)
    expect(texto).toContain('- **jogoA**:')
    expect(texto).toContain('Jogos sem caminho: 2 (jogoB, jogoC).')
    expect(relatorio(resultados)).toContain('## Caminhos da API nos jogos (ADR 0012)')
  })

  it('sem caminho nenhum, diz isso em vez de uma tabela vazia', () => {
    expect(relatorioDosCaminhos([{ id: 'j', caminhos: [] }])).toContain(
      'Nenhum caminho `/api/…` achado nos jogos.'
    )
  })
})

describe('caminhos colados no binário (#167)', () => {
  it('separa caminho colado em URL, em outro /api/ e em string com ponto', () => {
    expect(separarColados('/api/events/gamehttps')).toEqual(['/api/events/game'])
    expect(separarColados('/api/puzzles/api/word-challenges/puzzles')).toEqual([
      '/api/puzzles',
      '/api/word-challenges/puzzles',
    ])
    expect(separarColados('/api/user_responses/configuration/system.runtime')).toEqual([
      '/api/user_responses/configuration',
    ])
    expect(separarColados('/api/word-challenges/next')).toEqual(['/api/word-challenges/next'])
  })

  it('caminhosDaApi separa só no binário; no texto o achado fica inteiro', () => {
    const colado = '\u0000/api/puzzles/api/word-challenges/next\u0000'
    expect(caminhosDaApi(colado, { binario: true }).map(c => c.caminho)).toEqual([
      '/api/puzzles',
      '/api/word-challenges/next',
    ])
    expect(caminhosDaApi(colado).map(c => c.caminho)).toEqual([
      '/api/puzzles/api/word-challenges/next',
    ])
  })
})

describe('conferência com o contrato (#167)', () => {
  const rotas = rotasDoContrato({
    paths: {
      '/api/events/game': {},
      '/api/puzzles': {},
      '/api/word-challenges/next': {},
      '/api/escola/jogos/{game_id}': {},
      '/healthz': {},
    },
  })

  it('lê só as rotas /api e troca parâmetro por *', () => {
    expect(rotas).toEqual([
      ['events', 'game'],
      ['puzzles'],
      ['word-challenges', 'next'],
      ['escola', 'jogos', '*'],
    ])
    expect(rotasDoContrato(null)).toEqual([])
    expect(rotasDoContrato({})).toEqual([])
  })

  it('confere, corta, recusa e fica neutro sem contrato', () => {
    expect(conferirComContrato('/api/events/game', rotas)).toEqual({
      caminho: '/api/events/game',
      contrato: 'confere',
    })
    expect(conferirComContrato('/api/escola/jogos/{param}', rotas).contrato).toBe('confere')
    expect(conferirComContrato('/api/puzzles/extra', rotas)).toEqual({
      caminho: '/api/puzzles',
      contrato: 'cortado',
    })
    expect(conferirComContrato('/api/nao-existe', rotas)).toEqual({
      caminho: '/api/nao-existe',
      contrato: 'fora',
    })
    expect(conferirComContrato('/api/events/game', [])).toEqual({
      caminho: '/api/events/game',
      contrato: 'sem-contrato',
    })
  })

  it('caminho terminado em … confere quando é começo de uma rota', () => {
    expect(conferirComContrato('/api/escola/jogos/…', rotas).contrato).toBe('confere')
    expect(conferirComContrato('/api/word-challenges/…', rotas).contrato).toBe('confere')
    expect(conferirComContrato('/api/outra/…', rotas).contrato).toBe('fora')
  })

  it('junta o que o corte unificou e guarda a pior marca', () => {
    const juntos = caminhosConferidos(
      [
        { caminho: '/api/puzzles', metodos: ['GET'] },
        { caminho: '/api/puzzles/extra', metodos: ['POST'] },
        { caminho: '/api/nao-existe', metodos: [] },
      ],
      rotas
    )
    expect(juntos).toEqual([
      { caminho: '/api/nao-existe', metodos: [], contrato: 'fora' },
      { caminho: '/api/puzzles', metodos: ['GET', 'POST'], contrato: 'cortado' },
    ])
  })

  it('o relatório mostra a coluna do contrato', () => {
    const texto = relatorioDosCaminhos([
      {
        id: 'jogoA',
        caminhos: [{ caminho: '/api/puzzles', metodos: ['GET'], contrato: 'cortado' }],
      },
    ])
    expect(texto).toContain('| caminho | método | jogos | contrato |')
    expect(texto).toContain(`| \`/api/puzzles\` | GET | 1 | ${ROTULO_DO_CONTRATO.cortado} |`)
  })
})

describe('medirTodos com o contrato (#167)', () => {
  it('o caso do QA: strings coladas no binário saem separadas e conferidas', () => {
    const raiz = pastaTemp()
    jogo(raiz, 'jogoA', {
      'Build/jogo.data.gz': gzipSync(
        Buffer.from(
          '\u0000/api/events/gamehttps://x\u0000/api/puzzles/api/word-challenges/next' +
            '\u0000/api/user_responses/configuration/system.runtime\u0000',
          'latin1'
        )
      ),
      'index.html': '<p>sem api</p>',
    })
    const rotas = rotasDoContrato({
      paths: {
        '/api/events/game': {},
        '/api/puzzles': {},
        '/api/word-challenges/next': {},
        '/api/user_responses': {},
      },
    })
    const [r] = medirTodos(raiz, { rotas })
    expect(r.caminhos).toEqual([
      { caminho: '/api/events/game', metodos: [], contrato: 'confere' },
      { caminho: '/api/puzzles', metodos: [], contrato: 'confere' },
      { caminho: '/api/user_responses', metodos: [], contrato: 'cortado' },
      { caminho: '/api/word-challenges/next', metodos: [], contrato: 'confere' },
    ])
  })
})

// front #203 (ADR 0016 do backend, passo 1): quais jogos leem user_id da URL.
// Textos sintéticos; nenhum valor de query.
describe('leituraDoUserId (#203)', () => {
  it('lê: user_id perto de URLSearchParams, location.search ou outro parâmetro', () => {
    expect(
      leituraDoUserId('const q = new URLSearchParams(location.search); q.get("user_id")')
    ).toBe('le')
    expect(leituraDoUserId('var u = getParam(window.location.href, "user_id")')).toBe('le')
    expect(leituraDoUserId('["user_id","school_id","game_id"].forEach(ler)')).toBe('le')
  })

  it('citado: user_id aparece sem leitura de query perto', () => {
    expect(leituraDoUserId('const corpo = { user_id: uid, acertos: 3 }')).toBe('citado')
    const longe = 'location.search;' + ' '.repeat(400) + 'enviar({ user_id: u })'
    expect(leituraDoUserId(longe)).toBe('citado')
  })

  it('não achado: sem user_id, ou só em comentário', () => {
    expect(leituraDoUserId('const q = new URLSearchParams(location.search)')).toBe('nada')
    expect(leituraDoUserId('// lê user_id da query\nconst q = location.search')).toBe('nada')
    expect(leituraDoUserId('/* user_id vem na URL */ new URLSearchParams(location.search)')).toBe(
      'nada'
    )
    expect(leituraDoUserId('<!-- user_id --><script>location.search</script>')).toBe('nada')
  })

  it('palavra inteira: user_identity ou my_user_id não contam', () => {
    expect(leituraDoUserId('location.search; user_identity; my_user_id')).toBe('nada')
  })

  it('binário: user_id perto de absoluteURL ou de outro parâmetro; comentário não se tira', () => {
    const b = (...t) => t.join('\u0000\u0007')
    expect(leituraDoUserId(b('absoluteURL', '?', 'user_id', '='), { binario: true })).toBe('le')
    expect(leituraDoUserId(b('user_id', 'school_id'), { binario: true })).toBe('le')
    expect(leituraDoUserId(b('user_id', 'Score'), { binario: true })).toBe('citado')
  })

  it('semComentarios mantém URL com //', () => {
    expect(semComentarios('a = "https://x.test/api" // nota')).toBe('a = "https://x.test/api" ')
  })
})

describe('medirJogo + relatorioDoUserId (#203)', () => {
  it('uma linha por jogo, o mais forte entre os arquivos, e o agregado de N', () => {
    const raiz = pastaTemp()
    jogo(raiz, 'jogoA', {
      'index.html': INDEX_RELATIVO,
      'Build/jogo.data': bin('absoluteURL', 'user_id'),
    })
    jogo(raiz, 'jogoB', { 'index.html': '<script>enviar({ user_id: u })</script>' })
    jogo(raiz, 'jogoC', { 'index.html': INDEX_ABSOLUTO })
    const resultados = medirTodos(raiz)
    expect(resultados.map(r => [r.id, r.userId])).toEqual([
      ['jogoA', 'le'],
      ['jogoB', 'citado'],
      ['jogoC', 'nada'],
    ])
    const texto = relatorioDoUserId(resultados)
    expect(texto).toContain(`| jogoA | ${LEITURA_DO_USER_ID.le} |`)
    expect(texto).toContain(`| jogoB | ${LEITURA_DO_USER_ID.citado} |`)
    expect(texto).toContain(`| jogoC | ${LEITURA_DO_USER_ID.nada} |`)
    expect(texto).toContain('Leem user_id: 1 de 3. Citam sem leitura perto: 1. Não achado: 1')
    expect(relatorio(resultados)).toContain('## Jogos que leem user_id da URL (ADR 0016)')
  })

  it('nenhum valor de query sai no resumo', () => {
    const raiz = pastaTemp()
    jogo(raiz, 'jogoA', {
      'index.html':
        '<script>var u = new URLSearchParams(location.search).get("user_id") || "valorSintetico123"</script>',
    })
    const texto = relatorio(medirTodos(raiz))
    expect(texto).toContain('| jogoA | lê |')
    expect(texto).not.toContain('valorSintetico123')
  })
})

describe('escolaDoTexto e origemDaEscola (adapt2learn#118)', () => {
  it('texto: lê da URL pelo URLSearchParams, como o template dos jogos', () => {
    const html =
      "const ps = new URLSearchParams(window.location.search);\nconst schoolId = String(ps.get('school_id') || '');"
    expect(escolaDoTexto(html)).toEqual({ manda: true, le: true })
    expect(escolaDoTexto('const q = params["school_id"]')).toEqual({ manda: true, le: true })
  })

  it('texto: cita a escola sem ler da URL', () => {
    expect(escolaDoTexto('enviar({ school_id: "ValorFixoSintetico" })')).toEqual({
      manda: true,
      le: false,
    })
  })

  it('texto: comentário não conta, e palavra inteira', () => {
    expect(escolaDoTexto('// get("school_id")\nvar x = 1')).toEqual({ manda: false, le: false })
    expect(escolaDoTexto('var my_school_identity = 1')).toEqual({ manda: false, le: false })
  })

  it('binário: escola perto de leitura de query ou de outro parâmetro da plataforma', () => {
    const b = (...t) => t.join('\u0000\u0007')
    expect(escolaDoTexto(b('absoluteURL', 'school_id='), { binario: true })).toEqual({
      manda: true,
      le: true,
    })
    expect(escolaDoTexto(b('SchoolId', 'Discipline', 'subarea'), { binario: true })).toEqual({
      manda: true,
      le: true,
    })
    expect(escolaDoTexto(b('schoolId', 'Score'), { binario: true })).toEqual({
      manda: true,
      le: false,
    })
    expect(escolaDoTexto(b('Score', 'Lives'), { binario: true })).toEqual({
      manda: false,
      le: false,
    })
  })

  it('a classe do jogo junta os arquivos', () => {
    expect(origemDaEscola([])).toBe('nao-manda')
    expect(origemDaEscola([{ manda: false, le: false }])).toBe('nao-manda')
    expect(
      origemDaEscola([
        { manda: true, le: false },
        { manda: true, le: true },
      ])
    ).toBe('da-url')
    expect(origemDaEscola([{ manda: true, le: false }])).toBe('manda-sem-url')
  })
})

describe('medirJogo + relatorioDaEscola (adapt2learn#118)', () => {
  it('uma linha por jogo e o agregado, sem valor de escola', () => {
    const raiz = pastaTemp()
    jogo(raiz, 'jogoA', {
      'index.html':
        "<script>const ps = new URLSearchParams(location.search); const s = ps.get('school_id') || 'escolaSinteticaPadrao'</script>",
      'Build/jogo.data': bin('SchoolId', 'GameId', 'school_id='),
    })
    jogo(raiz, 'jogoB', { 'Build/jogo.data': bin('school_id=', 'EscolaFixaSintetica') })
    jogo(raiz, 'jogoC', { 'index.html': INDEX_RELATIVO })
    const resultados = medirTodos(raiz)
    expect(resultados.map(r => [r.id, r.escola])).toEqual([
      ['jogoA', 'da-url'],
      ['jogoB', 'manda-sem-url'],
      ['jogoC', 'nao-manda'],
    ])
    const texto = relatorioDaEscola(resultados)
    expect(texto).toContain(`| jogoA | ${ORIGEM_DA_ESCOLA['da-url']} |`)
    expect(texto).toContain(`| jogoB | ${ORIGEM_DA_ESCOLA['manda-sem-url']} |`)
    expect(texto).toContain(`| jogoC | ${ORIGEM_DA_ESCOLA['nao-manda']} |`)
    expect(texto).toContain('Da URL da plataforma: 1 de 3. Mandam sem leitura da URL achada: 1')
    expect(texto).toContain('Não mandam: 1.')
    const tudo = relatorio(resultados)
    expect(tudo).toContain('## De onde os jogos tiram o school_id (adapt2learn#118)')
    expect(tudo).not.toContain('escolaSinteticaPadrao')
    expect(tudo).not.toContain('EscolaFixaSintetica')
  })
})

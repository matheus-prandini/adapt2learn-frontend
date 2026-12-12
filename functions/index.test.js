// #177: a serveGame entrega o arquivo em stream, sem baixar inteiro para a
// memória, e sem Content-Length acima do limite sem stream do Cloud Run.
// firebase-functions e firebase-admin são trocados por dublês no require.
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createRequire } from 'node:module'
import Module from 'node:module'
import { Readable, Writable } from 'node:stream'
import { gzipSync, gunzipSync } from 'node:zlib'

const require = createRequire(import.meta.url)
const { LIMITE_COM_TAMANHO } = require('./caminho.js')

let objetos = {}
let codificacoes = {}
let leituras = []
let baixouInteiro = false
let assinar = async () => ['https://storage.example.test/assinada']
let pedidosDeAssinatura = []

function carregarHandler() {
  const original = Module._load
  Module._load = function (pedido, ...resto) {
    if (pedido === 'firebase-functions') return { https: { onRequest: h => h } }
    if (pedido === 'firebase-admin') {
      return {
        initializeApp() {},
        storage: () => ({
          bucket: () => ({
            file: nome => ({
              exists: async () => [nome in objetos],
              getMetadata: async () => [
                { size: String(objetos[nome].length), contentType: '', contentEncoding: codificacoes[nome] },
              ],
              download: async () => {
                baixouInteiro = true
                return [objetos[nome]]
              },
              // Como o @google-cloud/storage: objeto em gzip sai descomprimido,
              // salvo com decompress: false.
              createReadStream: (opcoes = {}) => {
                leituras.push({ nome, opcoes })
                const cru = objetos[nome]
                const gzip = codificacoes[nome] === 'gzip' && opcoes.decompress !== false
                return Readable.from([gzip ? gunzipSync(cru) : cru])
              },
              getSignedUrl: async opcoes => {
                pedidosDeAssinatura.push({ nome, opcoes })
                return assinar(nome, opcoes)
              },
            }),
          }),
        }),
      }
    }
    return original.call(this, pedido, ...resto)
  }
  try {
    delete require.cache[require.resolve('./index.js')]
    return require('./index.js').serveGame
  } finally {
    Module._load = original
  }
}

function respostaFalsa() {
  const partes = []
  const res = new Writable({
    write(chunk, _enc, cb) {
      partes.push(chunk)
      cb()
    },
  })
  res.cabecalhos = {}
  res.codigo = 200
  res.setHeader = (k, v) => {
    res.cabecalhos[k.toLowerCase()] = String(v)
  }
  res.status = c => {
    res.codigo = c
    return res
  }
  res.send = b => {
    partes.push(Buffer.from(b))
    res.end()
    return res
  }
  res.redirect = (c, u) => {
    res.codigo = c
    res.cabecalhos.location = u
    res.end()
  }
  const fim = new Promise(r => res.on('finish', r))
  res.corpo = async () => {
    await fim
    return Buffer.concat(partes)
  }
  return res
}

const pedir = async (serveGame, caminho, method = 'GET', headers = {}) => {
  const res = respostaFalsa()
  await serveGame({ method, path: caminho, originalUrl: caminho, headers }, res)
  const corpo = await res.corpo()
  return { codigo: res.codigo, cabecalhos: res.cabecalhos, corpo }
}

describe('serveGame entrega em stream (#177)', () => {
  beforeEach(() => {
    objetos = {}
    baixouInteiro = false
  })

  it('arquivo acima do limite: inteiro, sem Content-Length e sem download()', async () => {
    const grande = Buffer.alloc(LIMITE_COM_TAMANHO + 10, 7)
    objetos['public/games/abc123/Build/build.wasm'] = grande
    const serveGame = carregarHandler()
    const r = await pedir(serveGame, '/games/abc123/Build/build.wasm')
    expect(r.codigo).toBe(200)
    expect(r.cabecalhos['content-type']).toBe('application/wasm')
    expect(r.cabecalhos['content-length']).toBeUndefined()
    expect(r.corpo.length).toBe(grande.length)
    expect(baixouInteiro).toBe(false)
  })

  it('arquivo pequeno vai com Content-Length; HEAD só com o tamanho', async () => {
    objetos['public/games/abc123/index.html'] = Buffer.from('<p>oi</p>')
    const serveGame = carregarHandler()
    const r = await pedir(serveGame, '/games/abc123/')
    expect(r.cabecalhos['content-length']).toBe('9')
    expect(r.corpo.toString()).toBe('<p>oi</p>')
    const h = await pedir(serveGame, '/games/abc123/', 'HEAD')
    expect(h.cabecalhos['content-length']).toBe('9')
    expect(h.corpo.length).toBe(0)
  })

  it('Referrer-Policy strict-origin-when-cross-origin em toda resposta: arquivo, HEAD, 404, 301 e 405 (#205)', async () => {
    objetos['public/games/abc123/index.html'] = Buffer.from('<p>oi</p>')
    objetos['public/games/abc123/20250713153206/index.html'] = Buffer.from('<p>v</p>')
    const serveGame = carregarHandler()
    const respostas = [
      await pedir(serveGame, '/games/abc123/'),
      await pedir(serveGame, '/games/abc123/20250713153206/'),
      await pedir(serveGame, '/games/abc123/', 'HEAD'),
      await pedir(serveGame, '/games/abc123/Build/nada.js'),
      await pedir(serveGame, '/games/abc123'),
      await pedir(serveGame, '/games/abc123/', 'POST'),
    ]
    expect(respostas.map(r => r.codigo)).toEqual([200, 200, 200, 404, 301, 405])
    for (const r of respostas) expect(r.cabecalhos['referrer-policy']).toBe('strict-origin-when-cross-origin')
  })

  it('o que não existe continua 404', async () => {
    const serveGame = carregarHandler()
    expect((await pedir(serveGame, '/games/abc123/Build/nada.js')).codigo).toBe(404)
  })
})

// #191: a resposta da function tem teto de 32 MB, com ou sem stream. Acima do
// limite, com a variável ligada, o navegador vai ao bucket por URL assinada.
describe('serveGame manda o arquivo grande ao bucket por URL assinada (#191)', () => {
  const WASM = 'public/games/abc123/20250713153206/Build/build.wasm'
  const URL_WASM = '/games/abc123/20250713153206/Build/build.wasm'
  const original = process.env.ARQUIVO_GRANDE_POR_URL_ASSINADA
  beforeEach(() => {
    objetos = {}
    baixouInteiro = false
    pedidosDeAssinatura = []
    assinar = async () => ['https://storage.example.test/assinada']
    process.env.ARQUIVO_GRANDE_POR_URL_ASSINADA = 'on'
  })
  afterEach(() => {
    if (original === undefined) delete process.env.ARQUIVO_GRANDE_POR_URL_ASSINADA
    else process.env.ARQUIVO_GRANDE_POR_URL_ASSINADA = original
  })

  it('ligado: wasm grande vira 302 para a URL assinada, sem cache, com o tipo certo', async () => {
    objetos[WASM] = Buffer.alloc(LIMITE_COM_TAMANHO + 1, 1)
    const r = await pedir(carregarHandler(), URL_WASM)
    expect(r.codigo).toBe(302)
    expect(r.cabecalhos.location).toBe('https://storage.example.test/assinada')
    expect(r.cabecalhos['cache-control']).toBe('no-store')
    expect(r.cabecalhos['referrer-policy']).toBe('strict-origin-when-cross-origin')
    expect(pedidosDeAssinatura).toHaveLength(1)
    const { nome, opcoes } = pedidosDeAssinatura[0]
    expect(nome).toBe(WASM)
    expect(opcoes).toMatchObject({ version: 'v4', action: 'read', responseType: 'application/wasm' })
    // fe#236: início fixo no dia (UTC), para a URL repetir e o navegador guardar.
    const dia = 24 * 60 * 60 * 1000
    expect(opcoes.accessibleAt % dia).toBe(0)
    expect(opcoes.accessibleAt).toBeLessThanOrEqual(Date.now())
    expect(opcoes.expires - opcoes.accessibleAt).toBe(2 * dia)
    expect(baixouInteiro).toBe(false)
  })

  it('sem permissão de assinar: cai no stream de antes, inteiro', async () => {
    const grande = Buffer.alloc(LIMITE_COM_TAMANHO + 1, 2)
    objetos[WASM] = grande
    assinar = async () => {
      throw new Error('Permission iam.serviceAccounts.signBlob denied')
    }
    const r = await pedir(carregarHandler(), URL_WASM)
    expect(r.codigo).toBe(200)
    expect(r.corpo.length).toBe(grande.length)
  })

  it('controle negativo: desligado, abaixo do limite, HEAD ou .gz do Unity não assinam', async () => {
    objetos[WASM] = Buffer.alloc(LIMITE_COM_TAMANHO + 1, 1)
    objetos['public/games/abc123/Build/build.wasm.gz'] = Buffer.alloc(LIMITE_COM_TAMANHO + 1, 3)
    objetos['public/games/abc123/Build/pequeno.wasm'] = Buffer.alloc(10, 4)
    const h = await pedir(carregarHandler(), URL_WASM, 'HEAD')
    expect(h.codigo).toBe(200)
    expect(h.cabecalhos['content-length']).toBe(String(LIMITE_COM_TAMANHO + 1))
    expect((await pedir(carregarHandler(), '/games/abc123/Build/build.wasm.gz')).codigo).toBe(200)
    expect((await pedir(carregarHandler(), '/games/abc123/Build/pequeno.wasm')).codigo).toBe(200)
    delete process.env.ARQUIVO_GRANDE_POR_URL_ASSINADA
    expect((await pedir(carregarHandler(), URL_WASM)).codigo).toBe(200)
    expect(pedidosDeAssinatura).toHaveLength(0)
  })
})

// fe#236: objeto gravado em gzip na publicação sai cru para quem aceita gzip.
describe('serveGame serve o gzip gravado (fe#236)', () => {
  const WASM = 'public/games/abc123/20250713153206/Build/build.wasm'
  const URL_WASM = '/games/abc123/20250713153206/Build/build.wasm'
  const original = Buffer.from('conteudo do build '.repeat(500))
  beforeEach(() => {
    objetos = { [WASM]: gzipSync(original, { level: 9 }) }
    codificacoes = { [WASM]: 'gzip' }
    leituras = []
    delete process.env.ARQUIVO_GRANDE_POR_URL_ASSINADA
  })
  afterEach(() => {
    codificacoes = {}
  })

  it('aceita gzip: bytes comprimidos crus, Content-Encoding, Vary, tamanho do comprimido, cache imutável', async () => {
    const r = await pedir(carregarHandler(), URL_WASM, 'GET', { 'accept-encoding': 'gzip, deflate, br' })
    expect(r.codigo).toBe(200)
    expect(r.cabecalhos['content-encoding']).toBe('gzip')
    expect(r.cabecalhos.vary).toBe('Accept-Encoding')
    expect(r.cabecalhos['content-type']).toBe('application/wasm')
    expect(r.cabecalhos['content-length']).toBe(String(objetos[WASM].length))
    expect(r.cabecalhos['cache-control']).toBe('public, max-age=31536000, immutable')
    expect(leituras[0].opcoes).toEqual({ decompress: false })
    // o que o navegador entrega ao jogo depois de descomprimir: os bytes do build
    expect(gunzipSync(r.corpo).equals(original)).toBe(true)
  })

  it('não aceita gzip: sai descomprimido, sem Content-Encoding, sem tamanho e sem cache', async () => {
    const r = await pedir(carregarHandler(), URL_WASM, 'GET', {})
    expect(r.codigo).toBe(200)
    expect(r.cabecalhos['content-encoding']).toBeUndefined()
    expect(r.cabecalhos['content-length']).toBeUndefined()
    expect(r.cabecalhos['cache-control']).toBe('no-store')
    expect(r.corpo.equals(original)).toBe(true)
  })

  it('toda resposta diz que esta serveGame serve gzip gravado (a cópia confere antes de gravar)', async () => {
    const serveGame = carregarHandler()
    for (const [caminho, metodo] of [
      [URL_WASM, 'GET'],
      ['/games/smokeservegame/nao-existe.txt', 'HEAD'],
      ['/games/abc123/', 'POST'],
    ]) {
      expect((await pedir(serveGame, caminho, metodo)).cabecalhos['x-servegame-gzip']).toBe('1')
    }
  })

  it('arquivo cru acima do teto sem URL assinada: stream sem cache, para o CDN não guardar um corte', async () => {
    codificacoes = {}
    objetos = { [WASM]: Buffer.alloc(LIMITE_COM_TAMANHO + 5, 9) }
    const r = await pedir(carregarHandler(), URL_WASM)
    expect(r.codigo).toBe(200)
    expect(r.cabecalhos['cache-control']).toBe('no-store')
    expect(r.corpo.length).toBe(LIMITE_COM_TAMANHO + 5)
  })
})

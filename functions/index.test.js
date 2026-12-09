// #177: a serveGame entrega o arquivo em stream, sem baixar inteiro para a
// memória, e sem Content-Length acima do limite sem stream do Cloud Run.
// firebase-functions e firebase-admin são trocados por dublês no require.
import { describe, it, expect, beforeEach } from 'vitest'
import { createRequire } from 'node:module'
import Module from 'node:module'
import { Readable, Writable } from 'node:stream'
import { gunzipSync } from 'node:zlib'

const require = createRequire(import.meta.url)
const { LIMITE_COM_TAMANHO } = require('./caminho.js')

let objetos = {}
let baixouInteiro = false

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
              getMetadata: async () => [{ size: String(objetos[nome].length), contentType: '' }],
              download: async () => {
                baixouInteiro = true
                return [objetos[nome]]
              },
              createReadStream: () => Readable.from([objetos[nome]]),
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

  it('arquivo acima do limite, cliente sem gzip: inteiro, sem Content-Length e sem download()', async () => {
    const grande = Buffer.alloc(LIMITE_COM_TAMANHO + 10, 7)
    objetos['public/games/abc123/Build/build.wasm'] = grande
    const serveGame = carregarHandler()
    const r = await pedir(serveGame, '/games/abc123/Build/build.wasm', 'GET', {
      'accept-encoding': 'identity',
    })
    expect(r.codigo).toBe(200)
    expect(r.cabecalhos['content-type']).toBe('application/wasm')
    expect(r.cabecalhos['content-length']).toBeUndefined()
    expect(r.cabecalhos['content-encoding']).toBeUndefined()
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

  it('o que não existe continua 404', async () => {
    const serveGame = carregarHandler()
    expect((await pedir(serveGame, '/games/abc123/Build/nada.js')).codigo).toBe(404)
  })
})

// #191: entre o Hosting e a function a resposta é cortada em 32 MiB mesmo em
// stream. Acima do limite, o que encolhe vai comprimido na hora.
describe('serveGame comprime na hora o que passa do limite (#191)', () => {
  beforeEach(() => {
    objetos = {}
    baixouInteiro = false
  })
  const WASM = 'public/games/abc123/20250713153206/Build/build.wasm'
  const URL_WASM = '/games/abc123/20250713153206/Build/build.wasm'

  it('wasm grande vai em gzip, bem abaixo de 32 MiB, e descomprime igual ao bucket', async () => {
    const grande = Buffer.alloc(LIMITE_COM_TAMANHO + 4096)
    for (let i = 0; i < grande.length; i += 4) grande.writeUInt32LE(i % 65521, i)
    objetos[WASM] = grande
    const serveGame = carregarHandler()
    const r = await pedir(serveGame, URL_WASM, 'GET', { 'accept-encoding': 'gzip, deflate, br' })
    expect(r.codigo).toBe(200)
    expect(r.cabecalhos['content-type']).toBe('application/wasm')
    expect(r.cabecalhos['content-encoding']).toBe('gzip')
    expect(r.cabecalhos.vary).toBe('Accept-Encoding')
    expect(r.cabecalhos['content-length']).toBeUndefined()
    expect(r.corpo.length).toBeLessThan(32 * 1024 * 1024)
    expect(gunzipSync(r.corpo).equals(grande)).toBe(true)
    expect(baixouInteiro).toBe(false)
  })

  it('sem Accept-Encoding também comprime (qualquer codificação serve)', async () => {
    objetos[WASM] = Buffer.alloc(LIMITE_COM_TAMANHO + 1, 1)
    const r = await pedir(carregarHandler(), URL_WASM)
    expect(r.cabecalhos['content-encoding']).toBe('gzip')
  })

  it('HEAD diz o mesmo que o GET: gzip e sem o tamanho cru', async () => {
    objetos[WASM] = Buffer.alloc(LIMITE_COM_TAMANHO + 1, 1)
    const h = await pedir(carregarHandler(), URL_WASM, 'HEAD')
    expect(h.cabecalhos['content-encoding']).toBe('gzip')
    expect(h.cabecalhos['content-length']).toBeUndefined()
    expect(h.corpo.length).toBe(0)
  })

  it('o .gz do Unity não é comprimido de novo', async () => {
    const gz = Buffer.alloc(LIMITE_COM_TAMANHO + 1, 3)
    objetos['public/games/abc123/Build/build.wasm.gz'] = gz
    const r = await pedir(carregarHandler(), '/games/abc123/Build/build.wasm.gz')
    expect(r.cabecalhos['content-encoding']).toBe('gzip')
    expect(r.corpo.equals(gz)).toBe(true)
  })

  it('controle negativo: abaixo do limite, nada muda (com tamanho, sem gzip)', async () => {
    objetos[WASM] = Buffer.alloc(1024, 5)
    const r = await pedir(carregarHandler(), URL_WASM, 'GET', { 'accept-encoding': 'gzip' })
    expect(r.cabecalhos['content-encoding']).toBeUndefined()
    expect(r.cabecalhos['content-length']).toBe('1024')
    expect(r.corpo.length).toBe(1024)
  })
})

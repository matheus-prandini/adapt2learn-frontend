// #177: a serveGame entrega o arquivo em stream, sem baixar inteiro para a
// memória, e sem Content-Length acima do limite sem stream do Cloud Run.
// firebase-functions e firebase-admin são trocados por dublês no require.
import { describe, it, expect, beforeEach } from 'vitest'
import { createRequire } from 'node:module'
import Module from 'node:module'
import { Readable, Writable } from 'node:stream'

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

const pedir = async (serveGame, caminho, method = 'GET') => {
  const res = respostaFalsa()
  await serveGame({ method, path: caminho, originalUrl: caminho }, res)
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

  it('o que não existe continua 404', async () => {
    const serveGame = carregarHandler()
    expect((await pedir(serveGame, '/games/abc123/Build/nada.js')).codigo).toBe(404)
  })
})

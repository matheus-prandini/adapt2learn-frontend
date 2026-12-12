import { describe, it, expect } from 'vitest'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  resolverCaminho,
  cabecalhos,
  informarTamanho,
  porUrlAssinada,
  planoDaEntrega,
  aceitaGzip,
  janelaDaUrlAssinada,
  LIMITE_COM_TAMANHO,
  CACHE_IMUTAVEL,
  CACHE_APELIDO,
} = require('./caminho.js')

const V = '20250713153206'

describe('resolverCaminho: o que é servido', () => {
  it('versão imutável: /games/{id}/{versao}/arquivo', () => {
    expect(resolverCaminho(`/games/abc123/${V}/Build/x.loader.js`)).toEqual({
      objeto: `public/games/abc123/${V}/Build/x.loader.js`,
      versionado: true,
      arquivo: 'Build/x.loader.js',
    })
  })

  it('apelido da versão padrão: /games/{id}/arquivo', () => {
    expect(resolverCaminho('/games/abc123/Build/x.wasm.br')).toEqual({
      objeto: 'public/games/abc123/Build/x.wasm.br',
      versionado: false,
      arquivo: 'Build/x.wasm.br',
    })
  })

  it('pasta do jogo abre o index.html, com e sem versão', () => {
    expect(resolverCaminho('/games/abc123/').objeto).toBe('public/games/abc123/index.html')
    expect(resolverCaminho(`/games/abc123/${V}/`).objeto).toBe(
      `public/games/abc123/${V}/index.html`
    )
    expect(resolverCaminho('/games/abc123/TemplateData/').objeto).toBe(
      'public/games/abc123/TemplateData/index.html'
    )
  })

  it('pasta do jogo sem a barra final redireciona para a com barra', () => {
    expect(resolverCaminho('/games/abc123')).toEqual({ redirecionar: '/games/abc123/' })
    expect(resolverCaminho(`/games/abc123/${V}`)).toEqual({
      redirecionar: `/games/abc123/${V}/`,
    })
  })

  it('número que não tem 14 dígitos é pasta do apelido, não versão', () => {
    expect(resolverCaminho('/games/abc123/2025/x.js')).toMatchObject({
      objeto: 'public/games/abc123/2025/x.js',
      versionado: false,
    })
  })
})

describe('resolverCaminho: o que é recusado (controle negativo)', () => {
  const recusados = [
    ['ZIP de deploy', `/games/abc123/deploys/${V}.zip`],
    ['pasta deploys mesmo sem zip', '/games/abc123/deploys/lista.json'],
    ['zip solto', '/games/abc123/pacote.zip'],
    ['zip na versão', `/games/abc123/${V}/x.ZIP`],
    ['subida de pasta', '/games/abc123/../outro/index.html'],
    ['subida escondida na versão', `/games/abc123/${V}/../../x`],
    ['ponto sozinho', '/games/abc123/./index.html'],
    ['arquivo oculto', '/games/abc123/.env'],
    ['barra dupla', '/games/abc123//index.html'],
    ['barra invertida', '/games/abc123/a\\b.js'],
    ['percent-encoding', '/games/abc123/%2e%2e/x'],
    ['id com caractere estranho', '/games/abc-123/index.html'],
    ['id vazio', '/games//index.html'],
    ['id longo demais', `/games/${'a'.repeat(65)}/index.html`],
    ['fora de /games', '/api/me'],
    ['raiz de /games', '/games/'],
    ['espaço no nome', '/games/abc123/meu arquivo.js'],
  ]
  it.each(recusados)('%s', (_nome, caminho) => {
    expect(resolverCaminho(caminho)).toBeNull()
  })

  it('valores que não são texto', () => {
    for (const v of [undefined, null, 42, {}]) expect(resolverCaminho(v)).toBeNull()
  })
})

describe('cabecalhos', () => {
  it('versão imutável vai com cache de um ano; apelido, com cache curto', () => {
    expect(cabecalhos('index.html', true)['Cache-Control']).toBe(CACHE_IMUTAVEL)
    expect(CACHE_IMUTAVEL).toMatch(/max-age=31536000/)
    expect(CACHE_IMUTAVEL).toMatch(/immutable/)
    expect(cabecalhos('index.html', false)['Cache-Control']).toBe(CACHE_APELIDO)
  })

  it('.br e .gz vão com Content-Encoding e o tipo da extensão de dentro', () => {
    expect(cabecalhos('Build/x.wasm.br', true)).toMatchObject({
      'Content-Type': 'application/wasm',
      'Content-Encoding': 'br',
    })
    expect(cabecalhos('Build/x.framework.js.gz', true)).toMatchObject({
      'Content-Type': 'application/javascript',
      'Content-Encoding': 'gzip',
    })
    expect(cabecalhos('Build/x.data.br', true)['Content-Type']).toBe('application/octet-stream')
  })

  it('sem compressão não há Content-Encoding', () => {
    const h = cabecalhos('Build/x.wasm', true)
    expect(h['Content-Type']).toBe('application/wasm')
    expect(h).not.toHaveProperty('Content-Encoding')
  })

  it('wasm é sempre application/wasm, mesmo com outro tipo no bucket', () => {
    expect(cabecalhos('x.wasm', true, 'application/octet-stream')['Content-Type']).toBe(
      'application/wasm'
    )
  })

  it('extensão desconhecida usa o tipo do bucket, ou octet-stream', () => {
    expect(cabecalhos('x.unityweb', true, 'application/x-foo')['Content-Type']).toBe(
      'application/x-foo'
    )
    expect(cabecalhos('x.unityweb', true)['Content-Type']).toBe('application/octet-stream')
  })

  it('comprimido de extensão desconhecida não herda o tipo do bucket (seria o do .br)', () => {
    expect(cabecalhos('x.unityweb.br', true, 'application/x-brotli')['Content-Type']).toBe(
      'application/octet-stream'
    )
  })

  it('sempre manda nosniff', () => {
    expect(cabecalhos('index.html', false)['X-Content-Type-Options']).toBe('nosniff')
  })

  it('Referrer-Policy strict-origin-when-cross-origin no apelido, na versão e no comprimido (#205)', () => {
    for (const [arq, versionado] of [
      ['index.html', false],
      ['Build/build.wasm', true],
      ['Build/build.data.gz', true],
    ]) {
      expect(cabecalhos(arq, versionado)['Referrer-Policy']).toBe('strict-origin-when-cross-origin')
    }
  })
})

// #177: arquivo grande do build (wasm/data sem compressão) dava 500 na
// homologação; acima de 32 MiB o Cloud Run só entrega em stream.
describe('informarTamanho: Content-Length só abaixo do limite sem stream', () => {
  it('pequeno vai com tamanho; o limite fica abaixo dos 32 MiB do Cloud Run', () => {
    expect(informarTamanho('1024')).toBe(true)
    expect(informarTamanho(0)).toBe(true)
    expect(informarTamanho(LIMITE_COM_TAMANHO)).toBe(true)
    expect(LIMITE_COM_TAMANHO).toBeLessThan(32 * 1024 * 1024)
  })

  it('grande, desconhecido ou inválido vai sem tamanho (chunked)', () => {
    expect(informarTamanho(LIMITE_COM_TAMANHO + 1)).toBe(false)
    expect(informarTamanho(String(60 * 1024 * 1024))).toBe(false)
    expect(informarTamanho(undefined)).toBe(false)
    expect(informarTamanho('abc')).toBe(false)
    expect(informarTamanho(-1)).toBe(false)
  })
})

describe('porUrlAssinada (#191)', () => {
  const acima = LIMITE_COM_TAMANHO + 1
  const wasm = cabecalhos('Build/build.wasm', true)
  it('acima do limite, GET, ligado e sem codificação: assina', () => {
    expect(porUrlAssinada({ tamanho: String(acima), ligado: 'on', cabecalhos: wasm })).toBe(true)
    expect(porUrlAssinada({ tamanho: acima, ligado: ' ON ', cabecalhos: wasm })).toBe(true)
  })
  it('controle negativo: desligado, no limite, HEAD, .br/.gz ou tamanho inválido: não', () => {
    expect(porUrlAssinada({ tamanho: acima, ligado: undefined, cabecalhos: wasm })).toBe(false)
    expect(porUrlAssinada({ tamanho: acima, ligado: 'true', cabecalhos: wasm })).toBe(false)
    expect(porUrlAssinada({ tamanho: LIMITE_COM_TAMANHO, ligado: 'on', cabecalhos: wasm })).toBe(false)
    expect(porUrlAssinada({ tamanho: acima, ligado: 'on', metodo: 'HEAD', cabecalhos: wasm })).toBe(false)
    const br = cabecalhos('Build/b.wasm.br', true)
    expect(porUrlAssinada({ tamanho: acima, ligado: 'on', cabecalhos: br })).toBe(false)
    expect(porUrlAssinada({ tamanho: 'x', ligado: 'on', cabecalhos: wasm })).toBe(false)
  })
})

// fe#236: objeto gravado em gzip na publicação, e o cache que o CDN guarda.
describe('planoDaEntrega (fe#236)', () => {
  const wasm = cabecalhos('Build/build.wasm', true)
  const br = cabecalhos('Build/build.wasm.br', true)
  const acima = LIMITE_COM_TAMANHO + 1

  it('gzip gravado e o pedido aceita: cru, com Content-Encoding, tamanho do comprimido e Vary', () => {
    expect(planoDaEntrega({ tamanho: '1000', codificacaoDoObjeto: 'gzip', aceitaGzip: true, cabecalhos: wasm })).toEqual({
      modo: 'cru',
      tamanho: 1000,
      contentEncoding: 'gzip',
      cache: null,
      vary: true,
    })
  })

  it('gzip gravado e o pedido não aceita: descomprimido, sem tamanho e sem cache', () => {
    expect(planoDaEntrega({ tamanho: 1000, codificacaoDoObjeto: 'gzip', aceitaGzip: false, cabecalhos: wasm })).toEqual({
      modo: 'descomprimido',
      tamanho: null,
      contentEncoding: null,
      cache: 'no-store',
      vary: true,
    })
  })

  it('sem aceitar gzip e com a URL assinada ligada: o Storage descomprime, sem teto', () => {
    expect(
      planoDaEntrega({ tamanho: 1000, codificacaoDoObjeto: 'gzip', aceitaGzip: false, ligado: 'on', cabecalhos: wasm }).modo
    ).toBe('assinada')
  })

  it('o CDN só guarda resposta inteira: stream acima do teto vai com no-store (12/12, arquivo cortado)', () => {
    expect(planoDaEntrega({ tamanho: acima, cabecalhos: wasm })).toEqual({
      modo: 'stream',
      tamanho: null,
      contentEncoding: null,
      cache: 'no-store',
      vary: false,
    })
    expect(planoDaEntrega({ tamanho: acima, codificacaoDoObjeto: 'gzip', aceitaGzip: true, cabecalhos: wasm }).cache).toBe(
      'no-store'
    )
    expect(planoDaEntrega({ tamanho: 10, cabecalhos: wasm })).toEqual({
      modo: 'inteiro',
      tamanho: 10,
      contentEncoding: null,
      cache: null,
      vary: false,
    })
  })

  it('acima do teto com a URL ligada: 302 sem cache, cru ou comprimido; nunca para .br/.gz do Unity nem HEAD', () => {
    expect(planoDaEntrega({ tamanho: acima, ligado: 'on', cabecalhos: wasm }).modo).toBe('assinada')
    expect(
      planoDaEntrega({ tamanho: acima, codificacaoDoObjeto: 'gzip', aceitaGzip: true, ligado: 'on', cabecalhos: wasm })
    ).toMatchObject({ modo: 'assinada', cache: 'no-store' })
    expect(planoDaEntrega({ tamanho: acima, ligado: 'on', cabecalhos: br })).toMatchObject({
      modo: 'stream',
      contentEncoding: 'br',
      cache: 'no-store',
    })
    expect(planoDaEntrega({ tamanho: acima, ligado: 'on', metodo: 'HEAD', cabecalhos: wasm })).toEqual({
      modo: 'head',
      tamanho: acima,
      contentEncoding: null,
      cache: null,
      vary: false,
    })
  })

  it('.gz do Unity gravado com contentEncoding não vira gzip duplo: segue o do Unity', () => {
    const gz = cabecalhos('Build/x.data.gz', true)
    expect(planoDaEntrega({ tamanho: 10, codificacaoDoObjeto: 'gzip', aceitaGzip: true, cabecalhos: gz })).toMatchObject({
      modo: 'inteiro',
      contentEncoding: 'gzip',
      vary: false,
    })
  })

  it('HEAD de objeto em gzip: tamanho do comprimido só para quem aceita', () => {
    expect(
      planoDaEntrega({ tamanho: 500, codificacaoDoObjeto: 'gzip', aceitaGzip: true, metodo: 'HEAD', cabecalhos: wasm })
    ).toMatchObject({ modo: 'head', tamanho: 500, contentEncoding: 'gzip' })
    expect(
      planoDaEntrega({ tamanho: 500, codificacaoDoObjeto: 'gzip', aceitaGzip: false, metodo: 'HEAD', cabecalhos: wasm })
    ).toMatchObject({ modo: 'head', tamanho: null, contentEncoding: null })
  })
})

describe('aceitaGzip e janelaDaUrlAssinada (fe#236)', () => {
  it('aceita gzip, br+gzip e *; recusa vazio, só br e gzip;q=0', () => {
    expect(aceitaGzip('gzip, deflate, br')).toBe(true)
    expect(aceitaGzip('br;q=1.0, gzip;q=0.8')).toBe(true)
    expect(aceitaGzip('*')).toBe(true)
    expect(aceitaGzip('')).toBe(false)
    expect(aceitaGzip(undefined)).toBe(false)
    expect(aceitaGzip('br')).toBe(false)
    expect(aceitaGzip('gzip;q=0')).toBe(false)
  })

  it('mesma URL no mesmo dia (UTC), válida até o fim do dia seguinte', () => {
    const dia = 24 * 60 * 60 * 1000
    const manha = Date.UTC(2026, 11, 12, 9, 0)
    const noite = Date.UTC(2026, 11, 12, 23, 59)
    expect(janelaDaUrlAssinada(manha)).toEqual(janelaDaUrlAssinada(noite))
    expect(janelaDaUrlAssinada(manha)).toEqual({
      accessibleAt: Date.UTC(2026, 11, 12),
      expires: Date.UTC(2026, 11, 12) + 2 * dia,
    })
    expect(janelaDaUrlAssinada(Date.UTC(2026, 11, 13, 0, 1)).accessibleAt).toBe(Date.UTC(2026, 11, 13))
  })
})

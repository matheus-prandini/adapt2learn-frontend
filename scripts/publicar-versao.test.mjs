import { describe, expect, it, vi } from 'vitest'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import {
  CACHE_DA_VERSAO,
  MARCADOR,
  argsDoComprimido,
  comprimivel,
  gzipDeterministico,
  hexParaBase64,
  principal,
  publicarVersao,
  resumoDaCompressao,
  serveGameServeGzip,
} from './publicar-versao.mjs'

const V = '20261117104309'
const DESTINO = `gs://b/public/games/Jogo1/${V}`

/** Uma pasta extraída sintética, como a do ZIP. */
function pastaDoJogo() {
  const raiz = mkdtempSync(join(tmpdir(), 'pub-'))
  const pasta = join(raiz, 'versao')
  const arquivos = {
    'index.html': '<html>jogo sintetico</html>'.repeat(20),
    'Build/build.wasm': 'wasm '.repeat(4000),
    'Build/build.data': 'data '.repeat(4000),
    'Build/build.framework.js': 'var x = 1;'.repeat(500),
    'Build/build.loader.js': 'loader();'.repeat(200),
    'TemplateData/logo.png': 'png-binario',
    'StreamingAssets/musica.bank': 'banco de audio',
    'StreamingAssets/cfg.json': '{"nivel":1}',
    'Build/x.wasm.br': 'ja comprimido pelo Unity',
    '.DS_Store': 'lixo',
  }
  for (const [rel, conteudo] of Object.entries(arquivos)) {
    mkdirSync(join(pasta, rel, '..'), { recursive: true })
    writeFileSync(join(pasta, rel), conteudo)
  }
  return { raiz, pasta, arquivos }
}

/** Grava o que seria rodado e o estado da pasta no momento do rsync. */
function rodarFalso(pasta) {
  const chamadas = []
  let noRsync = null
  const rodar = (cmd, args, opcoes) => {
    chamadas.push({ cmd, args, opcoes })
    if (args.includes('rsync')) {
      noRsync = []
      const andar = (dir, pre = '') => {
        for (const n of readdirSync(dir, { withFileTypes: true })) {
          if (n.isDirectory()) andar(join(dir, n.name), `${pre}${n.name}/`)
          else noRsync.push(`${pre}${n.name}`)
        }
      }
      andar(pasta)
      noRsync.sort()
    }
    // o gz tem de existir na hora do cp
    if (cmd === 'gcloud') chamadas.at(-1).bytes = readFileSync(args[2])
  }
  return { rodar, chamadas, rsync: () => noRsync }
}

describe('publicarVersao (fe#236)', () => {
  it('com --comprimir: wasm/data/js/json/html sobem em gzip com o md5 original; o resto pelo rsync', () => {
    const { raiz, pasta, arquivos } = pastaDoJogo()
    try {
      const f = rodarFalso(pasta)
      const { comprimidos } = publicarVersao({
        pasta,
        destino: DESTINO,
        versao: V,
        comprimir: true,
        rodar: f.rodar,
      })
      // pelo rsync: o que não é comprimível, sem o lixo
      expect(f.rsync()).toEqual([
        'Build/x.wasm.br',
        'StreamingAssets/cfg.json',
        'StreamingAssets/musica.bank',
        'TemplateData/logo.png',
      ])
      const rsync = f.chamadas.find(c => c.args.includes('rsync'))
      expect(rsync.args).toEqual([
        '-m',
        '-q',
        '-h',
        `Cache-Control:${CACHE_DA_VERSAO}`,
        'rsync',
        '-r',
        pasta,
        DESTINO,
      ])
      const cps = f.chamadas.filter(c => c.cmd === 'gcloud')
      expect(cps.map(c => c.args[3].replace(`${DESTINO}/`, '')).sort()).toEqual([
        'Build/build.data',
        'Build/build.framework.js',
        'Build/build.loader.js',
        'Build/build.wasm',
        'index.html',
      ])
      for (const c of cps) {
        const rel = c.args[3].replace(`${DESTINO}/`, '')
        const bruto = Buffer.from(arquivos[rel])
        // o navegador descomprime para os mesmos bytes do build
        expect(gunzipSync(c.bytes).equals(bruto)).toBe(true)
        expect(c.args).toContain('--content-encoding=gzip')
        expect(c.args).toContain(`--cache-control=${CACHE_DA_VERSAO}`)
        const md5 = createHash('md5').update(bruto).digest('hex')
        expect(c.args).toContain(
          `--custom-metadata=a2l-original-md5=${md5},a2l-original-tamanho=${bruto.length}`
        )
      }
      expect(cps.find(c => c.args[3].endsWith('build.wasm')).args).toContain(
        '--content-type=application/wasm'
      )
      // o marcador sobe por último
      const ultimo = f.chamadas.at(-1)
      expect(ultimo.args).toEqual(['-q', 'cp', '-', `${DESTINO}/${MARCADOR}`])
      expect(ultimo.opcoes.input).toBe(`${V}\n`)
      expect(comprimidos).toHaveLength(5)
      expect(comprimidos.every(c => c.depois < c.antes)).toBe(true)
    } finally {
      rmSync(raiz, { recursive: true, force: true })
    }
  })

  it('arquivo comprimível que cresceria no gzip (JSON minúsculo) sobe cru', () => {
    const { raiz, pasta } = pastaDoJogo()
    try {
      const f = rodarFalso(pasta)
      publicarVersao({ pasta, destino: DESTINO, versao: V, comprimir: true, rodar: f.rodar })
      expect(f.rsync()).toContain('StreamingAssets/cfg.json')
      expect(f.chamadas.some(c => c.cmd === 'gcloud' && c.args[3].endsWith('cfg.json'))).toBe(false)
    } finally {
      rmSync(raiz, { recursive: true, force: true })
    }
  })

  it('sem --comprimir: tudo pelo rsync como antes (com o Cache-Control da versão), sem gzip', () => {
    const { raiz, pasta } = pastaDoJogo()
    try {
      const f = rodarFalso(pasta)
      publicarVersao({ pasta, destino: DESTINO, versao: V, rodar: f.rodar })
      expect(f.chamadas.filter(c => c.cmd === 'gcloud')).toHaveLength(0)
      expect(f.rsync()).toHaveLength(9)
      expect(f.rsync()).not.toContain('.DS_Store')
      expect(existsSync(join(pasta, 'Build/build.wasm'))).toBe(true)
    } finally {
      rmSync(raiz, { recursive: true, force: true })
    }
  })
})

describe('regras puras (fe#236)', () => {
  it('comprimível: só as extensões que encolhem; .br/.gz do Unity, áudio e imagem não', () => {
    for (const n of [
      'index.html',
      'Build/a.wasm',
      'Build/a.data',
      'Build/a.js',
      'a.mjs',
      'x.json',
      'a.HTM',
    ]) {
      expect(comprimivel(n), n).toBe(true)
    }
    for (const n of [
      'Build/a.wasm.br',
      'Build/a.data.gz',
      'a.png',
      'a.bank',
      'a.mp3',
      '._a.js',
      '__MACOSX/a.js',
    ]) {
      expect(comprimivel(n), n).toBe(false)
    }
  })

  it('gzip determinístico (sem data no cabeçalho) e hex → base64 do md5', () => {
    const b = Buffer.from('igual '.repeat(100))
    expect(gzipDeterministico(b).equals(gzipDeterministico(b))).toBe(true)
    const hex = createHash('md5').update(b).digest('hex')
    expect(hexParaBase64(hex)).toBe(createHash('md5').update(b).digest('base64'))
    expect(hexParaBase64('zz')).toBeNull()
    expect(hexParaBase64(undefined)).toBeNull()
  })

  it('argsDoComprimido: o md5 vai em hex, sem caractere que o --custom-metadata quebre', () => {
    const a = argsDoComprimido('/tmp/x', DESTINO, 'Build/a.data', {
      md5: 'ab'.repeat(16),
      tamanho: 7,
    })
    expect(a.slice(0, 4)).toEqual(['storage', 'cp', '/tmp/x', `${DESTINO}/Build/a.data`])
    expect(a.find(x => x.startsWith('--custom-metadata='))).toMatch(
      /^--custom-metadata=[a-z0-9-]+=[0-9a-f]{32},[a-z0-9-]+=\d+$/
    )
  })

  it('resumo da compressão', () => {
    expect(resumoDaCompressao([])).toBe('nada comprimido')
    expect(
      resumoDaCompressao([
        { antes: 50e6, depois: 13e6 },
        { antes: 38e6, depois: 23e6 },
      ])
    ).toBe('2 arquivo(s) em gzip: 88.0 → 36.0 MB')
  })
})

describe('serveGameServeGzip: só grava gzip se a serveGame do site sabe servir', () => {
  const resp = valor => ({ headers: { get: h => (h === 'x-servegame-gzip' ? valor : null) } })
  it('com o cabeçalho: sim; sem, com erro ou com site fora do formato: não', async () => {
    const f = vi.fn(async () => resp('1'))
    expect(await serveGameServeGzip('https://s.web.app', { fetch: f })).toBe(true)
    expect(f.mock.calls[0][0]).toBe('https://s.web.app/games/smokeservegame/nao-existe.txt')
    expect(await serveGameServeGzip('https://s.web.app', { fetch: async () => resp(null) })).toBe(
      false
    )
    expect(
      await serveGameServeGzip('https://s.web.app', {
        fetch: async () => {
          throw new Error('rede')
        },
      })
    ).toBe(false)
    expect(await serveGameServeGzip('', { fetch: f })).toBe(false)
    expect(await serveGameServeGzip('http://s', { fetch: f })).toBe(false)
  })
})

describe('principal (o deploy_game.yml)', () => {
  const argv = pasta => [
    'node',
    'x',
    '--bucket',
    'b',
    '--id',
    'Jogo1',
    '--versao',
    V,
    '--pasta',
    pasta,
  ]
  const naoPublicada =
    (chamadas, extra = () => {}) =>
    (cmd, args, opcoes) => {
      chamadas.push({ cmd, args })
      if (args.includes('stat')) throw new Error('não existe')
      extra(cmd, args, opcoes)
    }

  it('não mexe na pasta de entrada: o apelido é sincronizado dela depois, com -d', async () => {
    const { raiz, pasta } = pastaDoJogo()
    try {
      const chamadas = []
      const ok = vi.fn(async () => ({ headers: { get: () => '1' } }))
      expect(
        await principal([...argv(pasta), '--comprimir', '--site', 'https://s.web.app'], {
          rodar: naoPublicada(chamadas),
          fetch: ok,
        })
      ).toBe(0)
      expect(chamadas.some(c => c.cmd === 'gcloud')).toBe(true)
      for (const rel of ['Build/build.wasm', 'index.html', '.DS_Store']) {
        expect(existsSync(join(pasta, rel)), rel).toBe(true)
      }
    } finally {
      rmSync(raiz, { recursive: true, force: true })
    }
  })

  it('--comprimir com a serveGame antiga: recusa sem escrever nada', async () => {
    const { raiz, pasta } = pastaDoJogo()
    try {
      const chamadas = []
      const velha = async () => ({ headers: { get: () => null } })
      expect(
        await principal([...argv(pasta), '--comprimir', '--site', 'https://s.web.app'], {
          rodar: naoPublicada(chamadas),
          fetch: velha,
        })
      ).toBe(1)
      expect(chamadas.map(c => c.args[1])).toEqual(['stat'])
    } finally {
      rmSync(raiz, { recursive: true, force: true })
    }
  })

  it('versão já publicada: não escreve; argumento ruim: 2', async () => {
    const { raiz, pasta } = pastaDoJogo()
    try {
      const chamadas = []
      expect(await principal(argv(pasta), { rodar: (cmd, args) => chamadas.push(args) })).toBe(0)
      expect(chamadas).toHaveLength(1)
      expect(
        await principal([
          'node',
          'x',
          '--bucket',
          'b',
          '--id',
          'a-b',
          '--versao',
          V,
          '--pasta',
          pasta,
        ])
      ).toBe(2)
    } finally {
      rmSync(raiz, { recursive: true, force: true })
    }
  })
})

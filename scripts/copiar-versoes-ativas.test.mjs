import { describe, expect, it, vi } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  extrairZip,
  lerObjetos,
  manifestoLocal,
  mesmoConteudo,
  planoDoJogo,
  processarJogo,
  resumo,
  separarPasta,
  versoesDosZips,
  decisaoDoPortao,
  medirPasta,
  ehLixoDeSistema,
  tirarLixoDeSistema,
  planoDeRecompressao,
  recomprimirJogo,
  versaoDaData,
} from './copiar-versoes-ativas.mjs'

const ID = 'Jogo1'
const V1 = '20250101000000'
const V2 = '20250601000000'
const V3 = '20251201000000'
const obj = (rel, tamanho = 10, md5 = `m-${rel}`) => ({
  nome: `public/games/${ID}/${rel}`,
  tamanho,
  md5,
})
const APELIDO = [obj('index.html', 100, 'a'), obj('Build/x.js', 200, 'b')]
const manifesto = arquivos =>
  new Map(arquivos.map(o => [o.nome.replace(`public/games/${ID}/`, ''), o]))
const IGUAL_AO_APELIDO = manifesto(APELIDO)
const OUTRO = manifesto([obj('index.html', 100, 'z'), obj('Build/x.js', 200, 'b')])

/** Mundo falso: grava tudo o que seria escrito. */
function mundoFalso({ pasta = APELIDO, zips = [], conteudo = {}, aplicar = false, medida } = {}) {
  const escritas = []
  return {
    escritas,
    mundo: {
      aplicar,
      listarPasta: () => pasta,
      listarZips: () => zips.map(v => `gs://b/games/${ID}/deploys/${v}.zip`),
      extrair: (_id, v) => `/tmp/${v}`,
      manifestoLocal: p => conteudo[p.split('/').pop()] ?? new Map(),
      medir: vi.fn(() => medida ?? { publica: true, motivo: 'caminhos relativos' }),
      jaPublicada: () => false,
      copiar: (p, id, v) => escritas.push({ p, id, v }),
      limpar: vi.fn(),
    },
  }
}

describe('lerObjetos', () => {
  it('aceita os dois jeitos de escrever os campos e tira o gs://bucket/', () => {
    expect(
      lerObjetos([
        { name: 'public/games/J/index.html', size: '12', md5_hash: 'x' },
        { url: 'gs://b/public/games/J/a.js', metadata: { size: 3, md5Hash: 'y' } },
        { storage_url: 'gs://b/public/games/J/', size: 0 },
      ])
    ).toEqual([
      {
        nome: 'public/games/J/index.html',
        tamanho: 12,
        md5: 'x',
        armazenado: 12,
        codificacao: null,
      },
      { nome: 'public/games/J/a.js', tamanho: 3, md5: 'y', armazenado: 3, codificacao: null },
    ])
  })
  it('composto sem md5 fica null; lixo vira lista vazia', () => {
    expect(lerObjetos([{ name: 'a', size: 1 }])[0].md5).toBeNull()
    expect(lerObjetos(null)).toEqual([])
  })
})

describe('separarPasta', () => {
  it('apelido de um lado, versões do outro, marcador fora do conteúdo', () => {
    const { apelido, versoes } = separarPasta(
      [...APELIDO, obj(`${V1}/index.html`), obj(`${V1}/.publicada`), obj(`${V2}/index.html`)],
      ID
    )
    expect([...apelido.keys()]).toEqual(['index.html', 'Build/x.js'])
    expect(versoes.get(V1).publicada).toBe(true)
    expect([...versoes.get(V1).arquivos.keys()]).toEqual(['index.html'])
    expect(versoes.get(V2).publicada).toBe(false)
  })
  it('pasta com 13 dígitos é do apelido, não versão', () => {
    const { apelido, versoes } = separarPasta([obj('2025010100000/x.js')], ID)
    expect(versoes.size).toBe(0)
    expect(apelido.has('2025010100000/x.js')).toBe(true)
  })
})

describe('mesmoConteudo', () => {
  it('iguais', () => {
    expect(mesmoConteudo(IGUAL_AO_APELIDO, manifesto(APELIDO))).toBe(true)
  })
  it('md5, tamanho ou conjunto diferentes: não', () => {
    expect(mesmoConteudo(IGUAL_AO_APELIDO, OUTRO)).toBe(false)
    expect(
      mesmoConteudo(IGUAL_AO_APELIDO, manifesto([obj('index.html', 101, 'a'), APELIDO[1]]))
    ).toBe(false)
    expect(mesmoConteudo(IGUAL_AO_APELIDO, manifesto([APELIDO[0]]))).toBe(false)
  })
  it('sem md5 de um lado, decide pelo tamanho; vazio nunca bate', () => {
    expect(
      mesmoConteudo(IGUAL_AO_APELIDO, manifesto(APELIDO.map(o => ({ ...o, md5: null }))))
    ).toBe(true)
    expect(mesmoConteudo(new Map(), new Map())).toBe(false)
  })
})

describe('versoesDosZips', () => {
  it('só 14 dígitos, da mais nova para a mais velha, sem repetir', () => {
    expect(
      versoesDosZips([
        `gs://b/games/${ID}/deploys/${V1}.zip`,
        `gs://b/games/${ID}/deploys/${V3}.zip`,
        `gs://b/games/${ID}/deploys/${V3}.zip`,
        `gs://b/games/${ID}/deploys/123.zip`,
        `gs://b/games/${ID}/deploys/${V2}.tar`,
      ])
    ).toEqual([V3, V1])
  })
})

describe('planoDoJogo', () => {
  const base = { id: ID, apelido: IGUAL_AO_APELIDO, versoes: new Map(), zips: [V3, V2] }
  it('id com hífen: pula (a serveGame recusaria)', () => {
    expect(planoDoJogo({ ...base, id: 'jogo-x' })).toEqual({ situacao: 'id-fora-do-padrao' })
  })
  it('sem apelido: pula', () => {
    expect(planoDoJogo({ ...base, apelido: new Map() }).situacao).toBe('sem-apelido')
  })
  it('versão publicada que bate: já copiada', () => {
    const versoes = new Map([[V2, { arquivos: IGUAL_AO_APELIDO, publicada: true }]])
    expect(planoDoJogo({ ...base, versoes })).toEqual({ situacao: 'ja-copiada', versao: V2 })
  })
  it('pasta que bate mas sem marcador não conta: volta a ser candidata', () => {
    const versoes = new Map([[V2, { arquivos: IGUAL_AO_APELIDO, publicada: false }]])
    expect(planoDoJogo({ ...base, versoes })).toEqual({
      situacao: 'procurar',
      candidatas: [V3, V2],
    })
  })
  it('versão publicada que não bate sai das candidatas (é imutável)', () => {
    const versoes = new Map([[V3, { arquivos: OUTRO, publicada: true }]])
    expect(planoDoJogo({ ...base, versoes })).toEqual({ situacao: 'procurar', candidatas: [V2] })
  })
})

describe('processarJogo', () => {
  it('ENSAIO é o padrão do mundo: acha, mede e não escreve nada', () => {
    const { mundo, escritas } = mundoFalso({ zips: [V2], conteudo: { [V2]: IGUAL_AO_APELIDO } })
    expect(processarJogo(ID, mundo)).toEqual({ id: ID, versao: V2, situacao: 'copiaria' })
    expect(escritas).toEqual([])
  })

  it('escolhe a que bate com o apelido, não a mais nova', () => {
    const { mundo, escritas } = mundoFalso({
      aplicar: true,
      zips: [V3, V2, V1],
      conteudo: { [V3]: OUTRO, [V2]: IGUAL_AO_APELIDO, [V1]: IGUAL_AO_APELIDO },
    })
    expect(processarJogo(ID, mundo)).toEqual({ id: ID, versao: V2, situacao: 'copiada' })
    expect(escritas).toEqual([{ p: `/tmp/${V2}`, id: ID, v: V2 }])
    // limpou as duas que baixou, e não baixou a terceira
    expect(mundo.limpar.mock.calls.map(c => c[0])).toEqual([`/tmp/${V3}`, `/tmp/${V2}`])
  })

  it('já publicada e igual: não baixa nem escreve', () => {
    const { mundo, escritas } = mundoFalso({
      aplicar: true,
      pasta: [
        ...APELIDO,
        obj(`${V2}/index.html`, 100, 'a'),
        obj(`${V2}/Build/x.js`, 200, 'b'),
        obj(`${V2}/.publicada`),
      ],
      zips: [V2],
    })
    const extrair = vi.spyOn(mundo, 'extrair')
    expect(processarJogo(ID, mundo)).toEqual({ id: ID, situacao: 'ja-copiada', versao: V2 })
    expect(extrair).not.toHaveBeenCalled()
    expect(escritas).toEqual([])
  })

  it('outra execução publicou no meio: não reescreve', () => {
    const { mundo, escritas } = mundoFalso({
      aplicar: true,
      zips: [V2],
      conteudo: { [V2]: IGUAL_AO_APELIDO },
    })
    mundo.jaPublicada = () => true
    expect(processarJogo(ID, mundo).situacao).toBe('ja-copiada')
    expect(escritas).toEqual([])
  })

  it('medição recusa (caminho absoluto): não copia, e diz por quê', () => {
    const { mundo, escritas } = mundoFalso({
      aplicar: true,
      zips: [V2],
      conteudo: { [V2]: IGUAL_AO_APELIDO },
      medida: { publica: false, motivo: 'pede arquivo por caminho absoluto' },
    })
    expect(processarJogo(ID, mundo)).toMatchObject({ situacao: 'recusada', versao: V2 })
    expect(escritas).toEqual([])
  })

  it('nenhuma bate: não copia nada', () => {
    const { mundo, escritas } = mundoFalso({ aplicar: true, zips: [V3], conteudo: { [V3]: OUTRO } })
    expect(processarJogo(ID, mundo)).toMatchObject({ situacao: 'sem-versao-que-bata' })
    expect(escritas).toEqual([])
  })

  it('limpa a pasta baixada mesmo quando algo falha', () => {
    const { mundo } = mundoFalso({ zips: [V2], conteudo: { [V2]: IGUAL_AO_APELIDO } })
    mundo.medir = () => {
      throw new Error('falhou')
    }
    expect(() => processarJogo(ID, mundo)).toThrow('falhou')
    expect(mundo.limpar).toHaveBeenCalledWith(`/tmp/${V2}`)
  })
})

describe('decisaoDoPortao (adapt2learn#469)', () => {
  const ok = { publica: true, motivo: 'caminhos relativos' }
  it('medição recusa: vale o motivo dela', () => {
    const recusa = { publica: false, motivo: 'pede arquivo por caminho absoluto' }
    expect(decisaoDoPortao(recusa, [])).toBe(recusa)
  })
  it('chave ou dado pessoal no que é servido: recusa, só com tipo e arquivo', () => {
    const r = decisaoDoPortao(ok, [
      { arquivo: 'StreamingAssets/a.json', campo: 'apiKey', tipo: 'chave' },
      { arquivo: 'StreamingAssets/b.json', campo: 'lista[*].email', tipo: 'dado pessoal' },
    ])
    expect(r).toEqual({
      publica: false,
      motivo: 'chave em `StreamingAssets/a.json`; dado pessoal em 1 arquivo',
    })
  })
  it('controle: nada achado, publica', () => {
    expect(decisaoDoPortao(ok, [])).toBe(ok)
  })
  it('na pasta extraída: a mesma versão com e sem o JSON servido', () => {
    const raiz = mkdtempSync(join(tmpdir(), 'portao-'))
    try {
      writeFileSync(join(raiz, 'index.html'), '<script src="Build/a.js"></script>')
      expect(medirPasta(raiz).publica).toBe(true)
      mkdirSync(join(raiz, 'StreamingAssets'))
      writeFileSync(
        join(raiz, 'StreamingAssets', 'cfg.json'),
        JSON.stringify({ apiKey: 'VALOR-FALSO-DE-TESTE' })
      )
      const r = medirPasta(raiz)
      expect(r).toEqual({ publica: false, motivo: 'chave em `StreamingAssets/cfg.json`' })
    } finally {
      rmSync(raiz, { recursive: true, force: true })
    }
  })
})

describe('resumo', () => {
  it('uma linha por jogo, diz se foi ensaio e conta as situações', () => {
    const texto = resumo(
      [
        { id: 'A1', versao: V2, situacao: 'copiaria' },
        { id: 'B2', situacao: 'ja-copiada', versao: V1 },
        { id: 'c-3', situacao: 'id-fora-do-padrao' },
      ],
      { aplicar: false }
    )
    expect(texto).toContain('ensaio (nada foi escrito)')
    expect(texto).toContain(`| A1 | ${V2} | copiaria (ensaio) |`)
    expect(texto).toContain('| c-3 | — | pulado: id fora do padrão da serveGame |')
    expect(texto).toContain('copiaria (ensaio): 1 · já copiada: 1')
    expect(resumo([], { aplicar: true })).toContain('APLICADA')
  })
})

describe('o código que escreve no bucket', () => {
  const fonte = readFileSync(new URL('./copiar-versoes-ativas.mjs', import.meta.url), 'utf8')
  it('nunca usa rsync -d, rm, nem delete', () => {
    // o único '-d' permitido é o destino do unzip
    expect(fonte).not.toMatch(/'rsync'[^\]]*'-d'/)
    expect(fonte.match(/'-d'/g)).toHaveLength(1)
    expect(fonte).toMatch(/'unzip', \[[^\]]*'-d', tmp\]/)
    expect(fonte).not.toMatch(/'rm'|storage', 'rm'|'delete'/)
  })
  it('o rsync é -r e o marcador sobe depois dele (scripts/publicar-versao.mjs)', () => {
    const pub = readFileSync(new URL('./publicar-versao.mjs', import.meta.url), 'utf8')
    const i = pub.search(/'rsync',\s*'-r'/)
    expect(i).toBeGreaterThan(-1)
    expect(pub).not.toMatch(/'rsync'[^\]]*'-d'/)
    expect(pub).not.toMatch(/'rm'|storage', 'rm'|'delete'/)
    expect(i).toBeLessThan(pub.indexOf('`${destino}/${MARCADOR}`'))
    expect(fonte).toContain('publicarVersao({ pasta, destino, versao, comprimir, rodar })')
  })
  it('só escreve com --aplicar', () => {
    expect(fonte).toMatch(/const aplicar = argv\.includes\('--aplicar'\)/)
  })
})

describe('extrairZip e manifestoLocal (com zip de verdade)', () => {
  it('acha a pasta do index.html, achata, e o md5 sai em base64 como o do GCS', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cva-'))
    try {
      const fonte = join(dir, 'fonte', 'MeuJogo', 'WebGL')
      mkdirSync(join(fonte, 'Build'), { recursive: true })
      writeFileSync(join(fonte, 'index.html'), '<html>sintetico</html>')
      writeFileSync(join(fonte, 'Build', 'x.js'), 'var a = 1')
      execFileSync('zip', ['-q', '-r', join(dir, 'deploy.zip'), 'MeuJogo'], {
        cwd: join(dir, 'fonte'),
      })
      const pasta = extrairZip(join(dir, 'deploy.zip'), join(dir, 'saida'))
      const m = manifestoLocal(pasta)
      expect([...m.keys()].sort()).toEqual(['Build/x.js', 'index.html'])
      expect(m.get('index.html')).toEqual({
        tamanho: 22,
        md5: createHash('md5').update('<html>sintetico</html>').digest('base64'),
      })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('zip sem index.html: erro, para o jogo virar erro no resumo', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cva-'))
    try {
      mkdirSync(join(dir, 'fonte'))
      writeFileSync(join(dir, 'fonte', 'leia.txt'), 'x')
      execFileSync('zip', ['-q', '-r', join(dir, 'deploy.zip'), 'leia.txt'], {
        cwd: join(dir, 'fonte'),
      })
      expect(() => extrairZip(join(dir, 'deploy.zip'), join(dir, 'saida'))).toThrow(
        'index.html não encontrado'
      )
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('lixo de sistema no ZIP (front #232)', () => {
  const COM_LIXO = manifesto([
    ...APELIDO,
    obj('.DS_Store', 6148, 'ds'),
    obj('Build/.DS_Store', 6148, 'ds2'),
    obj('__MACOSX/Build/._x.js', 4096, 'mac'),
    obj('Thumbs.db', 512, 'th'),
  ])

  it('quais nomes são lixo, e quais não são', () => {
    for (const n of [
      '.DS_Store',
      'Build/.DS_Store',
      '__MACOSX/index.html',
      'Build/._x.js',
      'Thumbs.db',
      'StreamingAssets/ehthumbs.db',
      'desktop.ini',
    ]) {
      expect(ehLixoDeSistema(n), n).toBe(true)
    }
    for (const n of [
      'index.html',
      'Build/x.js',
      'StreamingAssets/openai.json',
      'DS_Store',
      'Build/a.DS_Store',
      '__MACOSX',
      'Thumbs.db.js',
    ]) {
      expect(ehLixoDeSistema(n), n).toBe(false)
    }
  })

  it('apelido sem .DS_Store e ZIP com ele: bate, nos dois sentidos', () => {
    expect(mesmoConteudo(IGUAL_AO_APELIDO, COM_LIXO)).toBe(true)
    expect(mesmoConteudo(COM_LIXO, IGUAL_AO_APELIDO)).toBe(true)
  })

  it('processarJogo: ZIP com .DS_Store vira copiaria, não sem-versao-que-bata', () => {
    const { mundo } = mundoFalso({ zips: [V2], conteudo: { [V2]: COM_LIXO } })
    expect(processarJogo(ID, mundo)).toEqual({ id: ID, versao: V2, situacao: 'copiaria' })
  })

  it('a trava: versão copiada sem o lixo bate com apelido que o tem', () => {
    const pasta = [
      ...APELIDO,
      obj('.DS_Store', 6148, 'ds'),
      ...APELIDO.map(o => obj(`${V2}/${o.nome.split(`${ID}/`)[1]}`, o.tamanho, o.md5)),
      obj(`${V2}/.publicada`, 15, 'p'),
    ]
    const { apelido, versoes } = separarPasta(pasta, ID)
    expect(planoDoJogo({ id: ID, apelido, versoes, zips: [] })).toEqual({
      situacao: 'ja-copiada',
      versao: V2,
    })
  })

  it('não afrouxa: arquivo do jogo a menos ou diferente continua sem bater (#407)', () => {
    // O apelido limpo pela adapt2learn#407 perdeu StreamingAssets/openai.json.
    const zip = manifesto([
      ...APELIDO,
      obj('StreamingAssets/openai.json', 80, 'k'),
      obj('.DS_Store'),
    ])
    expect(mesmoConteudo(IGUAL_AO_APELIDO, zip)).toBe(false)
    expect(mesmoConteudo(manifesto([obj('.DS_Store')]), manifesto([obj('.DS_Store')]))).toBe(false)
    const outro = manifesto([obj('index.html', 100, 'z'), APELIDO[1], obj('.DS_Store')])
    expect(mesmoConteudo(IGUAL_AO_APELIDO, outro)).toBe(false)
  })

  it('com zip de verdade: acha o index.html fora do __MACOSX, e a cópia sai sem o lixo', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cva-lixo-'))
    try {
      const fonte = join(dir, 'fonte')
      mkdirSync(join(fonte, 'build', 'Build'), { recursive: true })
      mkdirSync(join(fonte, '__MACOSX', 'build'), { recursive: true })
      mkdirSync(join(fonte, 'build', 'StreamingAssets'), { recursive: true })
      writeFileSync(join(fonte, 'build', 'index.html'), '<html>sintetico</html>')
      writeFileSync(join(fonte, 'build', 'Build', 'x.js'), 'var a = 1')
      writeFileSync(join(fonte, 'build', 'StreamingAssets', 'cfg.json'), '{"nivel":1}')
      writeFileSync(join(fonte, 'build', '.DS_Store'), 'lixo')
      writeFileSync(join(fonte, 'build', 'Build', '.DS_Store'), 'lixo')
      writeFileSync(join(fonte, '__MACOSX', 'build', '._index.html'), 'lixo')
      execFileSync('zip', ['-q', '-r', join(dir, 'deploy.zip'), '__MACOSX', 'build'], {
        cwd: fonte,
      })
      const pasta = extrairZip(join(dir, 'deploy.zip'), join(dir, 'saida'))
      const antes = manifestoLocal(pasta)
      expect(antes.has('.DS_Store')).toBe(true)
      expect(mesmoConteudo(antes, manifestoLocal(pasta))).toBe(true)
      expect(tirarLixoDeSistema(pasta)).toEqual(['.DS_Store', 'Build/.DS_Store'])
      expect([...manifestoLocal(pasta).keys()].sort()).toEqual([
        'Build/x.js',
        'StreamingAssets/cfg.json',
        'index.html',
      ])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('a cópia tira o lixo antes do rsync, e os portões olham a pasta inteira', () => {
    const fonte = readFileSync(new URL('./copiar-versoes-ativas.mjs', import.meta.url), 'utf8')
    const pub = readFileSync(new URL('./publicar-versao.mjs', import.meta.url), 'utf8')
    const corpo = pub.slice(pub.indexOf('export function publicarVersao'))
    expect(corpo.indexOf('tirarLixoDeSistema(pasta)')).toBeGreaterThan(-1)
    expect(corpo.indexOf('tirarLixoDeSistema(pasta)')).toBeLessThan(corpo.indexOf("'rsync'"))
    // medir não passa pelo filtro: chave num JSON servido continua recusando
    expect(fonte).toMatch(/medir: medirPasta,/)
    expect(
      fonte.slice(fonte.indexOf('export function medirPasta'), fonte.indexOf('// --- o caminho'))
    ).not.toMatch(/Lixo/)
  })
})

// fe#236: versão gravada em gzip na publicação. A comparação com o apelido usa
// o md5 e o tamanho do arquivo original, gravados em metadado.
describe('versão gravada em gzip (fe#236)', () => {
  const b64 = conteudo => createHash('md5').update(conteudo).digest('base64')
  const hex = conteudo => createHash('md5').update(conteudo).digest('hex')
  const WASM = 'conteudo do wasm sintetico'

  it('lerObjetos: objeto em gzip vem com o tamanho e o md5 do original (dois formatos do gcloud)', () => {
    const [a, b] = lerObjetos([
      {
        name: `public/games/J/${V2}/Build/b.wasm`,
        size: '9',
        md5_hash: 'md5-do-comprimido',
        content_encoding: 'gzip',
        custom_fields: {
          'a2l-original-md5': hex(WASM),
          'a2l-original-tamanho': String(WASM.length),
        },
      },
      {
        url: `gs://b/public/games/J/${V2}/Build/c.wasm`,
        metadata: {
          size: '9',
          md5Hash: 'outro',
          contentEncoding: 'gzip',
          metadata: { 'a2l-original-md5': hex(WASM), 'a2l-original-tamanho': String(WASM.length) },
        },
      },
    ])
    for (const o of [a, b]) {
      expect(o).toMatchObject({
        tamanho: WASM.length,
        md5: b64(WASM),
        armazenado: 9,
        codificacao: 'gzip',
      })
    }
  })

  it('objeto em gzip sem o metadado não se compara (nunca compara comprimido com cru)', () => {
    const [o] = lerObjetos([{ name: 'a.wasm', size: 9, md5_hash: 'x', content_encoding: 'gzip' }])
    expect(o).toMatchObject({ tamanho: -1, md5: null })
  })

  it('a trava e a cópia: versão em gzip com o metadado bate com o apelido cru (ja-copiada)', () => {
    const objetos = lerObjetos([
      { name: `public/games/${ID}/index.html`, size: 3, md5_hash: b64('abc') },
      { name: `public/games/${ID}/Build/b.wasm`, size: WASM.length, md5_hash: b64(WASM) },
      { name: `public/games/${ID}/${V2}/index.html`, size: 3, md5_hash: b64('abc') },
      {
        name: `public/games/${ID}/${V2}/Build/b.wasm`,
        size: 9,
        md5_hash: 'md5-do-comprimido',
        content_encoding: 'gzip',
        custom_fields: {
          'a2l-original-md5': hex(WASM),
          'a2l-original-tamanho': String(WASM.length),
        },
      },
      { name: `public/games/${ID}/${V2}/.publicada`, size: 15 },
    ])
    const { apelido, versoes } = separarPasta(objetos, ID)
    expect(planoDoJogo({ id: ID, apelido, versoes, zips: [] })).toEqual({
      situacao: 'ja-copiada',
      versao: V2,
    })
    expect(versoes.get(V2).arquivos.get('Build/b.wasm')).toEqual({
      tamanho: WASM.length,
      md5: b64(WASM),
      armazenado: 9,
      codificacao: 'gzip',
    })
    // controle: com o md5 original de outro conteúdo, não bate
    objetos[3] = { ...objetos[3], md5: b64('outro build') }
    const outra = separarPasta(objetos, ID)
    expect(planoDoJogo({ id: ID, ...outra, zips: [] }).situacao).toBe('procurar')
  })

  it('planoDeRecompressao: só comprimível ainda cru', () => {
    const arquivos = new Map([
      ['index.html', { tamanho: 10, md5: 'a' }],
      ['Build/b.wasm', { tamanho: 100, md5: 'b' }],
      ['Build/c.data', { tamanho: 100, md5: 'c', armazenado: 40, codificacao: 'gzip' }],
      ['Build/d.wasm.br', { tamanho: 100, md5: 'd' }],
      ['StreamingAssets/m.bank', { tamanho: 100, md5: 'e' }],
    ])
    expect(planoDeRecompressao(arquivos)).toEqual([
      { rel: 'Build/b.wasm', tamanho: 100, md5: 'b' },
      { rel: 'index.html', tamanho: 10, md5: 'a' },
    ])
  })

  it('recomprimirJogo: ensaio lista, aplicar recomprime só a versão ativa já copiada', () => {
    const pasta = [
      ...APELIDO,
      obj(`${V2}/index.html`, 100, 'a'),
      obj(`${V2}/Build/x.js`, 200, 'b'),
      obj(`${V2}/.publicada`),
    ]
    const recomprimirArquivo = vi.fn((_id, _v, a) => ({ antes: a.tamanho, depois: a.tamanho / 4 }))
    const ensaio = recomprimirJogo(ID, {
      aplicar: false,
      listarPasta: () => pasta,
      recomprimirArquivo,
    })
    expect(ensaio).toMatchObject({ id: ID, versao: V2, situacao: 'recomprimiria' })
    expect(recomprimirArquivo).not.toHaveBeenCalled()
    const feito = recomprimirJogo(ID, {
      aplicar: true,
      listarPasta: () => pasta,
      recomprimirArquivo,
    })
    expect(feito).toMatchObject({ situacao: 'recomprimida', versao: V2 })
    expect(recomprimirArquivo.mock.calls.map(c => [c[1], c[2].rel])).toEqual([
      [V2, 'Build/x.js'],
      [V2, 'index.html'],
    ])
    // sem versão copiada: não mexe em nada
    const semCopia = recomprimirJogo(ID, {
      aplicar: true,
      listarPasta: () => APELIDO,
      recomprimirArquivo,
    })
    expect(semCopia.situacao).toBe('sem-versao-que-bata')
  })
})

describe('versão a partir do apelido, só homologação (sem ZIP)', () => {
  const NOVA = '20261212150000'
  const comApelido = (extra = {}) => {
    const f = mundoFalso({ zips: [], ...extra })
    Object.assign(f.mundo, {
      doApelido: true,
      versaoNova: () => NOVA,
      baixarApelido: () => '/tmp/apelido',
    })
    f.mundo.manifestoLocal = p => (p === '/tmp/apelido' ? IGUAL_AO_APELIDO : new Map())
    return f
  }

  it('sem a opção, segue sem versão (como antes)', () => {
    const { mundo, escritas } = mundoFalso({ aplicar: true })
    expect(processarJogo(ID, mundo)).toMatchObject({ situacao: 'sem-versao-que-bata' })
    expect(escritas).toEqual([])
  })

  it('ensaio: mede o apelido baixado, não escreve, e limpa', () => {
    const { mundo, escritas } = comApelido()
    expect(processarJogo(ID, mundo)).toEqual({
      id: ID,
      versao: NOVA,
      situacao: 'copiaria',
      detalhe: 'do apelido',
    })
    expect(mundo.medir).toHaveBeenCalledWith('/tmp/apelido')
    expect(escritas).toEqual([])
    expect(mundo.limpar).toHaveBeenCalledWith('/tmp/apelido')
  })

  it('aplicar: publica o apelido na versão nova', () => {
    const { mundo, escritas } = comApelido({ aplicar: true })
    expect(processarJogo(ID, mundo)).toMatchObject({ situacao: 'copiada', versao: NOVA })
    expect(escritas).toEqual([{ p: '/tmp/apelido', id: ID, v: NOVA }])
  })

  it('o portão recusa (chave ou dado pessoal): não publica', () => {
    const { mundo, escritas } = comApelido({
      aplicar: true,
      medida: { publica: false, motivo: 'chave em StreamingAssets/x.json' },
    })
    expect(processarJogo(ID, mundo)).toMatchObject({ situacao: 'recusada', versao: NOVA })
    expect(escritas).toEqual([])
  })

  it('o que baixou não bate com o bucket: não publica', () => {
    const { mundo, escritas } = comApelido({ aplicar: true })
    mundo.manifestoLocal = () => OUTRO
    expect(processarJogo(ID, mundo)).toMatchObject({
      situacao: 'sem-versao-que-bata',
      detalhe: 'o apelido baixado não bate com o bucket',
    })
    expect(mundo.medir).not.toHaveBeenCalled()
    expect(escritas).toEqual([])
  })

  it('um ZIP que bate ainda tem prioridade sobre o apelido', () => {
    const { mundo, escritas } = comApelido({
      aplicar: true,
      zips: [V2],
      conteudo: { [V2]: IGUAL_AO_APELIDO },
    })
    mundo.manifestoLocal = p => (p === `/tmp/${V2}` ? IGUAL_AO_APELIDO : new Map())
    expect(processarJogo(ID, mundo)).toMatchObject({ situacao: 'copiada', versao: V2 })
    expect(escritas).toEqual([{ p: `/tmp/${V2}`, id: ID, v: V2 }])
  })

  it('a versão nova é data e hora UTC em 14 dígitos', () => {
    expect(versaoDaData(new Date('2026-12-12T15:04:05.678Z'))).toBe('20261212150405')
  })

  it('o script recusa --do-apelido no bucket de produção e com --recomprimir', () => {
    const fonte = readFileSync(new URL('./copiar-versoes-ativas.mjs', import.meta.url), 'utf8')
    expect(fonte).toContain(
      "if (doApelido && (bucket.includes('adapt2learn-api') || recomprimir)) {"
    )
    expect(fonte).toMatch(/'rsync', '-r', '-x', '\^\[0-9\]\{14\}\/'/)
  })
})

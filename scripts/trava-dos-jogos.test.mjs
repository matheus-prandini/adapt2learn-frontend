import { describe, expect, it, vi } from 'vitest'
import { separarPasta } from './copiar-versoes-ativas.mjs'
import {
  LIMITE_DA_RESPOSTA,
  arquivoGrande,
  decisaoDosGrandes,
  grandeSaiPorUrlAssinada,
  urlDoArquivo,
  TENTATIVAS_DA_SONDA,
  decisaoDaTrava,
  resumoDaTrava,
  situacaoNoBucket,
  urlDaSonda,
  versaoAbre,
} from './trava-dos-jogos.mjs'

const V1 = '20250101000000'
const V2 = '20250601000000'
const obj = (id, rel, md5 = `m-${rel.replace(/^\d{14}\//, '')}`) => ({
  nome: `public/games/${id}/${rel}`,
  tamanho: 10,
  md5,
})
const pasta = (id, objetos) => ({ id, ...separarPasta(objetos, id) })

describe('situacaoNoBucket', () => {
  it('versão publicada igual ao apelido: já copiada, com a versão', () => {
    const p = pasta('Jogo1', [
      obj('Jogo1', 'index.html'),
      obj('Jogo1', `${V1}/index.html`),
      obj('Jogo1', `${V1}/.publicada`),
    ])
    expect(situacaoNoBucket(p)).toEqual({ situacao: 'ja-copiada', versao: V1 })
  })

  it('versão copiada sem marcador não conta (a cópia pode ter parado no meio)', () => {
    const p = pasta('Jogo1', [obj('Jogo1', 'index.html'), obj('Jogo1', `${V1}/index.html`)])
    expect(situacaoNoBucket(p).situacao).toBe('procurar')
  })

  it('publicada, mas outra versão (o apelido mudou depois): não está pronta', () => {
    const p = pasta('Jogo1', [
      obj('Jogo1', 'index.html', 'novo'),
      obj('Jogo1', `${V1}/index.html`, 'velho'),
      obj('Jogo1', `${V1}/.publicada`),
    ])
    expect(situacaoNoBucket(p).situacao).toBe('procurar')
  })

  it('sem apelido e id fora do padrão', () => {
    expect(situacaoNoBucket(pasta('Jogo1', [obj('Jogo1', `${V2}/index.html`)])).situacao).toBe(
      'sem-apelido'
    )
    expect(situacaoNoBucket(pasta('jogo-x', [obj('jogo-x', 'index.html')])).situacao).toBe(
      'id-fora-do-padrao'
    )
  })
})

describe('decisaoDaTrava', () => {
  it('libera quando todo jogo com apelido está copiado e abre pelo site', () => {
    const d = decisaoDaTrava([
      { id: 'A', situacao: 'ja-copiada', versao: V1, sonda: true },
      { id: 'B', situacao: 'ja-copiada', versao: V2, sonda: true },
      { id: 'C', situacao: 'sem-apelido' },
    ])
    expect(d).toEqual({ libera: true, bloqueios: [], prontos: 2, ignorados: 1 })
  })

  it('bloqueia o deploy inteiro por um jogo sem a versão copiada', () => {
    const d = decisaoDaTrava([
      { id: 'A', situacao: 'ja-copiada', versao: V1, sonda: true },
      { id: 'B', situacao: 'procurar' },
    ])
    expect(d.libera).toBe(false)
    expect(d.bloqueios).toEqual([
      { id: 'B', motivo: expect.stringContaining('copiar_versoes_ativas') },
    ])
  })

  it('copiada mas não abre pelo site (serveGame antiga): bloqueia', () => {
    for (const sonda of [false, null, undefined]) {
      const d = decisaoDaTrava([{ id: 'A', situacao: 'ja-copiada', versao: V1, sonda }])
      expect(d.libera).toBe(false)
      expect(d.bloqueios[0].motivo).toContain('serveGame versionada')
      expect(d.bloqueios[0].motivo).toContain(V1)
    }
  })

  it('id fora do padrão e erro bloqueiam', () => {
    const d = decisaoDaTrava([
      { id: 'jogo-x', situacao: 'id-fora-do-padrao' },
      { id: 'Z', situacao: 'erro', detalhe: 'timeout' },
      { id: 'Y', situacao: 'algo-novo' },
    ])
    expect(d.libera).toBe(false)
    expect(d.bloqueios.map(b => b.id)).toEqual(['jogo-x', 'Z', 'Y'])
    expect(d.bloqueios[1].motivo).toContain('timeout')
  })

  it('nenhum jogo listado bloqueia (é mais provável falta de leitura no bucket)', () => {
    expect(decisaoDaTrava([]).libera).toBe(false)
  })

  it('só jogos sem apelido: libera (não há jogo servido para quebrar)', () => {
    expect(decisaoDaTrava([{ id: 'C', situacao: 'sem-apelido' }]).libera).toBe(true)
  })
})

describe('resumoDaTrava', () => {
  it('diz LIBERADO ou BLOQUEADO e lista os bloqueios', () => {
    expect(resumoDaTrava({ libera: true, bloqueios: [], prontos: 3, ignorados: 0 })).toContain(
      'LIBERADO'
    )
    const t = resumoDaTrava({
      libera: false,
      bloqueios: [{ id: 'B', motivo: 'm' }],
      prontos: 1,
      ignorados: 0,
    })
    expect(t).toContain('BLOQUEADO')
    expect(t).toContain('| B | m |')
    expect(t).toContain('deploy_servegame.yml')
  })
})

describe('urlDaSonda', () => {
  it('monta a pasta da versão', () => {
    expect(urlDaSonda('https://adapt2learn-api.web.app', 'Jogo1', V1)).toBe(
      `https://adapt2learn-api.web.app/games/Jogo1/${V1}/`
    )
  })

  it('recusa site, id ou versão fora do formato', () => {
    expect(urlDaSonda('http://x.web.app', 'Jogo1', V1)).toBeNull()
    expect(urlDaSonda('https://x.web.app/', 'Jogo1', V1)).toBeNull()
    expect(urlDaSonda('https://x.web.app', 'jogo-1', V1)).toBeNull()
    expect(urlDaSonda('https://x.web.app', 'Jogo1', '2025')).toBeNull()
    expect(urlDaSonda('https://x.web.app', '../a', V1)).toBeNull()
  })
})

describe('versaoAbre', () => {
  const esperar = () => Promise.resolve()

  it('2xx abre, com HEAD e sem seguir redirecionamento', async () => {
    const f = vi.fn(async () => ({ status: 200 }))
    expect(await versaoAbre('https://x/games/A/1/', { fetch: f, esperar })).toBe(true)
    expect(f).toHaveBeenCalledTimes(1)
    expect(f.mock.calls[0][1]).toMatchObject({ method: 'HEAD', redirect: 'manual' })
  })

  it('404, redirecionamento e erro de rede não abrem, depois das tentativas', async () => {
    for (const resposta of [{ status: 404 }, { status: 302 }, { status: 500 }]) {
      const f = vi.fn(async () => resposta)
      expect(await versaoAbre('https://x/', { fetch: f, esperar })).toBe(false)
      expect(f).toHaveBeenCalledTimes(TENTATIVAS_DA_SONDA)
    }
    const falha = vi.fn(async () => {
      throw new Error('rede')
    })
    expect(await versaoAbre('https://x/', { fetch: falha, esperar })).toBe(false)
  })

  it('erro passageiro seguido de 200: abre', async () => {
    const f = vi
      .fn()
      .mockRejectedValueOnce(new Error('rede'))
      .mockResolvedValueOnce({ status: 200 })
    expect(await versaoAbre('https://x/', { fetch: f, esperar })).toBe(true)
  })
})

// fe#234: em produção, o build.wasm do Gael principal passa de 32 MiB e chegou
// cortado pela serveGame (sem URL assinada). O HEAD da pasta passava.
describe('arquivo grande (fe#234)', () => {
  const MIB = 1024 * 1024
  const arquivos = lista => new Map(lista.map(([n, t]) => [n, { tamanho: t, md5: 'x' }]))
  const esperar = () => Promise.resolve()
  const resposta = (status, location) => ({
    status,
    headers: { get: h => (h === 'location' ? (location ?? null) : null) },
    body: { cancel: vi.fn(async () => {}) },
  })

  it('arquivoGrande: o maior acima de 30 MiB, fora .br/.gz; nenhum = null', () => {
    expect(
      arquivoGrande(
        arquivos([
          ['index.html', 2000],
          ['Build/build.data', 40 * MIB],
          ['Build/build.wasm', 70 * MIB],
          ['Build/outro.wasm.br', 90 * MIB],
          ['Build/outro.data.gz', 90 * MIB],
        ])
      )
    ).toBe('Build/build.wasm')
    expect(arquivoGrande(arquivos([['Build/x.wasm', LIMITE_DA_RESPOSTA]]))).toBeNull()
    expect(arquivoGrande(arquivos([['Build/x.wasm', LIMITE_DA_RESPOSTA + 1]]))).toBe('Build/x.wasm')
    expect(arquivoGrande(new Map())).toBeNull()
  })

  it('arquivoGrande conta o tamanho no bucket: comprimido abaixo do teto sai pela function (fe#236)', () => {
    const m = new Map([
      ['Build/build.wasm', { tamanho: 70 * MIB, armazenado: 18 * MIB, codificacao: 'gzip' }],
      ['Build/build.data', { tamanho: 40 * MIB, armazenado: 31 * MIB, codificacao: 'gzip' }],
    ])
    expect(arquivoGrande(m)).toBe('Build/build.data')
    m.delete('Build/build.data')
    expect(arquivoGrande(m)).toBeNull()
  })

  it('urlDoArquivo: monta dentro da pasta da versão e recusa o que foge do formato', () => {
    expect(urlDoArquivo('https://s.web.app', 'A1', V1, 'Build/build.wasm')).toBe(
      `https://s.web.app/games/A1/${V1}/Build/build.wasm`
    )
    for (const ruim of ['../x', 'Build/../../x', 'a b', 'Build//x', '']) {
      expect(urlDoArquivo('https://s.web.app', 'A1', V1, ruim), ruim).toBeNull()
    }
    expect(urlDoArquivo('http://s', 'A1', V1, 'x')).toBeNull()
  })

  it('302 para o Storage: sai por URL assinada, com GET e sem seguir', async () => {
    const f = vi.fn(async () =>
      resposta(302, 'https://storage.googleapis.com/b/public/games/A/x?X-Goog-Signature=1')
    )
    expect(await grandeSaiPorUrlAssinada('https://x/', { fetch: f, esperar })).toBe(true)
    expect(f.mock.calls[0][1]).toMatchObject({ method: 'GET', redirect: 'manual' })
  })

  it('200 em stream (o corte de produção), 302 para outro lugar, 404 e erro: não', async () => {
    for (const r of [
      resposta(200),
      resposta(302, 'https://outro.example/x'),
      resposta(302),
      resposta(404),
    ]) {
      const f = vi.fn(async () => r)
      expect(await grandeSaiPorUrlAssinada('https://x/', { fetch: f, esperar })).toBe(false)
      expect(f).toHaveBeenCalledTimes(TENTATIVAS_DA_SONDA)
      expect(r.body.cancel).toHaveBeenCalled()
    }
    const falha = vi.fn(async () => {
      throw new Error('rede')
    })
    expect(await grandeSaiPorUrlAssinada('https://x/', { fetch: falha, esperar })).toBe(false)
  })

  it('a trava bloqueia versão que abre mas cujo arquivo grande não redireciona', () => {
    const d = decisaoDaTrava([
      { id: 'A', situacao: 'ja-copiada', versao: V1, sonda: true },
      {
        id: 'G',
        situacao: 'ja-copiada',
        versao: V2,
        sonda: true,
        grande: { arquivo: 'Build/build.wasm', ok: false },
      },
    ])
    expect(d.libera).toBe(false)
    expect(d.prontos).toBe(1)
    expect(d.bloqueios).toEqual([
      { id: 'G', motivo: expect.stringContaining('`Build/build.wasm`') },
    ])
    expect(d.bloqueios[0].motivo).toContain('SERVEGAME_URL_ASSINADA')
  })

  it('a trava libera quando o arquivo grande redireciona', () => {
    const d = decisaoDaTrava([
      {
        id: 'G',
        situacao: 'ja-copiada',
        versao: V2,
        sonda: true,
        grande: { arquivo: 'Build/build.wasm', ok: true },
      },
    ])
    expect(d).toEqual({ libera: true, bloqueios: [], prontos: 1, ignorados: 0 })
  })

  it('só os grandes (smoke do deploy_servegame): falha se um não redireciona', () => {
    expect(decisaoDosGrandes([])).toEqual({ libera: true, bloqueios: [], conferidos: 0 })
    const d = decisaoDosGrandes([
      { id: 'G', versao: V2, arquivo: 'Build/build.wasm', ok: false },
      { id: 'H', versao: V1, arquivo: 'Build/build.data', ok: true },
    ])
    expect(d.libera).toBe(false)
    expect(d.conferidos).toBe(2)
    expect(d.bloqueios.map(b => b.id)).toEqual(['G'])
  })
})

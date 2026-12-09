import { describe, expect, it, vi } from 'vitest'
import { separarPasta } from './copiar-versoes-ativas.mjs'
import {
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

import { describe, expect, it } from 'vitest'

import {
  SHA_DESCONHECIDO,
  backendTestado,
  lerShaDoBackend,
  marcar,
  mensagem,
  proximoNome,
  shaDaResposta,
  urlDaVersao,
} from './tag-da-homologacao.mjs'

const DIA = new Date('2026-12-09T15:00:00Z')
const SHA = 'a'.repeat(40)
const BACK = 'b'.repeat(40)

describe('nome da tag (mesmos casos da tag do backend)', () => {
  it('primeira do dia é 1, e segue a sequência', () => {
    expect(proximoNome([], DIA)).toBe('homolog-2026-12-09.1')
    expect(proximoNome(['homolog-2026-12-09.1', 'homolog-2026-12-09.2'], DIA)).toBe(
      'homolog-2026-12-09.3'
    )
  })
  it('virada de dia recomeça em 1', () => {
    expect(proximoNome(['homolog-2026-12-08.7'], DIA)).toBe('homolog-2026-12-09.1')
  })
  it('usa o maior, não a contagem', () => {
    expect(proximoNome(['homolog-2026-12-09.1', 'homolog-2026-12-09.5'], DIA)).toBe(
      'homolog-2026-12-09.6'
    )
  })
  it.each([
    'homolog-2026-12-09.0',
    'homolog-2026-12-09.01',
    'homolog-2026-12-09.x',
    'homolog-2026-12-09.2a',
    'v1.0',
  ])('nome fora do formato não conta: %s', estranha =>
    expect(proximoNome([estranha], DIA)).toBe('homolog-2026-12-09.1')
  )
  it('dez ordena como número', () => {
    const nove = Array.from({ length: 10 }, (_, i) => `homolog-2026-12-09.${i + 1}`)
    expect(proximoNome(nove, DIA)).toBe('homolog-2026-12-09.11')
  })
  it('mensagem em linhas, só sha e ids', () => {
    expect(mensagem({ runId: '123', tentativa: '2', backendSha: BACK }).split('\n')).toEqual([
      'Passou no deploy e no E2E da homologação.',
      'run_id=123',
      'run_attempt=2',
      `backend_sha=${BACK}`,
    ])
  })
})

describe('sha do backend que o E2E testou', () => {
  it('lê só sha de 40 hex da resposta', () => {
    expect(shaDaResposta({ sha: BACK.toUpperCase() })).toBe(BACK)
    expect(shaDaResposta({ sha: 'desconhecido' })).toBe(SHA_DESCONHECIDO)
    expect(shaDaResposta({ sha: 'abc' })).toBe(SHA_DESCONHECIDO)
    expect(shaDaResposta(null)).toBe(SHA_DESCONHECIDO)
  })
  it('antes e depois têm de ser o mesmo commit', () => {
    expect(backendTestado(BACK, BACK)).toBe(BACK)
    expect(backendTestado(BACK, 'c'.repeat(40))).toBe(SHA_DESCONHECIDO)
    expect(backendTestado(SHA_DESCONHECIDO, SHA_DESCONHECIDO)).toBe(SHA_DESCONHECIDO)
    expect(backendTestado(undefined, undefined)).toBe(SHA_DESCONHECIDO)
  })
  it('lê pela reescrita do Hosting; falha vira desconhecido', async () => {
    expect(urlDaVersao('https://homolog.exemplo.app')).toBe(
      'https://homolog.exemplo.app/api/versao'
    )
    expect(() => urlDaVersao('http://homolog.exemplo.app')).toThrow(/https/)
    const ok = async () => ({ ok: true, json: async () => ({ sha: BACK, construido_em: null }) })
    expect(await lerShaDoBackend('https://h.exemplo.app', { fetchFn: ok })).toBe(BACK)
    const erro500 = async () => ({ ok: false, json: async () => ({}) })
    expect(await lerShaDoBackend('https://h.exemplo.app', { fetchFn: erro500 })).toBe(
      SHA_DESCONHECIDO
    )
    const caiu = async () => {
      throw new Error('rede')
    }
    expect(await lerShaDoBackend('https://h.exemplo.app', { fetchFn: caiu })).toBe(SHA_DESCONHECIDO)
    expect(await lerShaDoBackend('http://h.exemplo.app', { fetchFn: ok })).toBe(SHA_DESCONHECIDO)
  })
})

/** git falso: guarda os comandos; `push` recusa nos nomes de `levados`. */
function gitFalso({ tags = [], noSha = [], levados = [] } = {}) {
  const chamadas = []
  const git = args => {
    chamadas.push(args)
    const [cmd] = args
    if (cmd === 'tag' && args[1] === '--points-at') return { codigo: 0, saida: noSha.join('\n') }
    if (cmd === 'tag' && args[1] === '--list') return { codigo: 0, saida: tags.join('\n') }
    if (cmd === 'tag' && args[1] === '-a') return { codigo: 0, saida: '' }
    if (cmd === 'push') {
      const nome = args[2].replace('refs/tags/', '')
      if (levados.includes(nome)) {
        tags.push(nome)
        return { codigo: 1, saida: '' }
      }
      return { codigo: 0, saida: '' }
    }
    return { codigo: 0, saida: '' }
  }
  return { git, chamadas }
}

const base = { sha: SHA, runId: '42', tentativa: '1', backendSha: BACK, hoje: DIA }

describe('marcar', () => {
  it('cria tag anotada no sha com run_id e backend_sha', () => {
    const { git, chamadas } = gitFalso()
    expect(marcar({ ...base, git })).toEqual({ nome: 'homolog-2026-12-09.1', motivo: 'criada' })
    const tag = chamadas.find(c => c[0] === 'tag' && c[1] === '-a')
    expect(tag.slice(0, 4)).toEqual(['tag', '-a', 'homolog-2026-12-09.1', SHA])
    expect(tag[5]).toContain(`backend_sha=${BACK}`)
    expect(tag[5]).toContain('run_id=42')
  })
  it('colisão tenta o próximo número', () => {
    const { git } = gitFalso({ levados: ['homolog-2026-12-09.1'] })
    expect(marcar({ ...base, git }).nome).toBe('homolog-2026-12-09.2')
  })
  it('sha já marcado não cria outra', () => {
    const { git, chamadas } = gitFalso({ noSha: ['homolog-2026-12-09.3'] })
    expect(marcar({ ...base, git })).toEqual({ nome: 'homolog-2026-12-09.3', motivo: 'já marcado' })
    expect(chamadas.some(c => c[1] === '-a')).toBe(false)
  })
  it('desiste depois do limite', () => {
    const levados = Array.from({ length: 9 }, (_, i) => `homolog-2026-12-09.${i + 1}`)
    const { git } = gitFalso({ levados })
    expect(() => marcar({ ...base, git, maxTentativas: 3 })).toThrow(/3 tentativas/)
  })
  it.each(['', 'abc', 'A'.repeat(40), `${SHA}0`])('sha inválido recusa antes do git: %s', ruim => {
    const { git, chamadas } = gitFalso()
    expect(() => marcar({ ...base, sha: ruim, git })).toThrow(/sha inválido/)
    expect(chamadas).toEqual([])
  })
  it('controle: backend desconhecido não cria tag nem toca no git', () => {
    const { git, chamadas } = gitFalso()
    expect(marcar({ ...base, backendSha: SHA_DESCONHECIDO, git }).nome).toBeNull()
    expect(marcar({ ...base, backendSha: undefined, git }).nome).toBeNull()
    expect(chamadas).toEqual([])
  })
  it('run_id que não é número recusa', () => {
    const { git } = gitFalso()
    expect(() => marcar({ ...base, runId: '1; rm', git })).toThrow(/números/)
  })
})

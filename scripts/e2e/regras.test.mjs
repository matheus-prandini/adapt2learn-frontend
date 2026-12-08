import { describe, expect, test } from 'vitest'
import {
  PARAMETROS_DO_JOGO,
  alternativaNumerica,
  alternativasNoJson,
  jogoParaOFluxo,
  problemasDaUrlDoJogo,
} from './regras.mjs'

const BASE = 'https://homologacao.exemplo.org'
const QUERY =
  'user_id=sint-aluno-1&school_id=escola-sintetica&game_id=AbC123&discipline=Matem%C3%A1tica&subarea=N%C3%BAmeros&session_number=2'

describe('problemasDaUrlDoJogo', () => {
  test('os seis parâmetros e o caminho certo: sem problema', () => {
    expect(problemasDaUrlDoJogo(`${BASE}/games/AbC123/20250713153206/?${QUERY}`, 'AbC123')).toEqual(
      []
    )
    expect(problemasDaUrlDoJogo(`${BASE}/games/AbC123/?${QUERY}`, 'AbC123')).toEqual([])
  })

  test('os nomes dos parâmetros são o contrato com os bundles', () => {
    expect(PARAMETROS_DO_JOGO).toEqual([
      'user_id',
      'school_id',
      'game_id',
      'discipline',
      'subarea',
      'session_number',
    ])
  })

  test.each(PARAMETROS_DO_JOGO)('falta %s: acusa', p => {
    const u = new URL(`${BASE}/games/AbC123/?${QUERY}`)
    u.searchParams.delete(p)
    expect(problemasDaUrlDoJogo(u.href, 'AbC123')).toContain(`parâmetro ${p} vazio ou ausente`)
  })

  test('parâmetro só com espaço conta como vazio', () => {
    const u = new URL(`${BASE}/games/AbC123/?${QUERY}`)
    u.searchParams.set('subarea', '  ')
    expect(problemasDaUrlDoJogo(u.href, 'AbC123')).toEqual(['parâmetro subarea vazio ou ausente'])
  })

  test('outro caminho ou outro jogo: acusa', () => {
    expect(problemasDaUrlDoJogo(`${BASE}/select?${QUERY}`, 'AbC123')).toContain(
      'o caminho não está em /games/<id do jogo>/'
    )
    expect(problemasDaUrlDoJogo(`${BASE}/games/AbC1234/?${QUERY}`, 'AbC123')).toContain(
      'o caminho não está em /games/<id do jogo>/'
    )
    expect(problemasDaUrlDoJogo(`${BASE}/games/Outro/?${QUERY}`, 'Outro')).toContain(
      'game_id da query não é o jogo escolhido'
    )
  })

  test('o problema nunca traz o valor do parâmetro (log público)', () => {
    const u = new URL(`${BASE}/games/X1/?${QUERY}`)
    const texto = problemasDaUrlDoJogo(u.href, 'AbC123').join(' ')
    expect(texto).not.toMatch(/sint-aluno-1|escola-sintetica/)
  })

  test('URL inválida', () => {
    expect(problemasDaUrlDoJogo('não é url', 'AbC123')).toEqual(['a URL do jogo não é válida'])
  })
})

describe('alternativaNumerica', () => {
  test.each([[12], [-3], [0.75], ['12'], ['-3'], ['2,5'], ['0.75'], [' 7 ']])('%j é', v => {
    expect(alternativaNumerica(v)).toBe(true)
  })
  test.each([['doze'], [''], [true], [null], [undefined], [NaN], ['1/2'], ['12a']])(
    '%j não é',
    v => {
      expect(alternativaNumerica(v)).toBe(false)
    }
  )
})

describe('alternativasNoJson', () => {
  test('acha em qualquer profundidade, nas duas grafias', () => {
    const json = {
      question: 'x',
      data: [{ alternatives: ['1', '2'] }, { inner: { alternativas: [3] } }],
    }
    expect(alternativasNoJson(json)).toEqual(['1', '2', 3])
  })
  test('sem alternativa: lista vazia', () => {
    expect(alternativasNoJson({ question: 'só enunciado' })).toEqual([])
    expect(alternativasNoJson(null)).toEqual([])
  })
})

describe('jogoParaOFluxo', () => {
  const LISTA = [
    {
      id: 'jogo-sintetico-homologacao',
      name: 'Jogo Sintético',
      path: 'games/jogo-sintetico-homologacao',
    },
    { id: 'AbC123', name: 'Jogo A', path: 'games/AbC123' },
    { id: 'Zz9', name: 'Jogo Z', path: 'games/Zz9' },
    { id: 'SemPath', name: 'Sem path' },
  ]
  test('pula o id com hífen, que a serveGame recusa', () => {
    expect(jogoParaOFluxo(LISTA)).toEqual({ id: 'AbC123', nome: 'Jogo A' })
  })
  test('o preferido, quando serve', () => {
    expect(jogoParaOFluxo(LISTA, 'Zz9')).toEqual({ id: 'Zz9', nome: 'Jogo Z' })
  })
  test('preferido que não existe ou não serve: null, sem cair em outro', () => {
    expect(jogoParaOFluxo(LISTA, 'NaoExiste')).toBeNull()
    expect(jogoParaOFluxo(LISTA, 'jogo-sintetico-homologacao')).toBeNull()
    expect(jogoParaOFluxo(LISTA, 'SemPath')).toBeNull()
  })
  test('lista torta: null', () => {
    expect(jogoParaOFluxo(null)).toBeNull()
    expect(jogoParaOFluxo([{ id: 'x' }])).toBeNull()
  })
})

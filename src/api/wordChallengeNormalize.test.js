import { describe, expect, it } from 'vitest'
import {
  normalizeWordChallengeItem,
  normalizeWordChallengeList,
  parsePedagogicalMeta,
  sortWordChallengesByDateDesc,
} from './wordChallengeNormalize'

// Este módulo existe para uma coisa: nenhuma forma que a API devolva pode
// chegar ao JSX e derrubar o render. Cada caso abaixo é uma forma que a API
// JÁ devolveu em algum momento — não hipótese.

describe('parsePedagogicalMeta', () => {
  it('ausente vira summary null e nenhum badge', () => {
    for (const vazio of [null, undefined, '']) {
      expect(parsePedagogicalMeta(vazio)).toEqual({ summary: null, badges: [] })
    }
  })

  it('string antiga continua sendo exibida como texto', () => {
    expect(parsePedagogicalMeta('anotação livre')).toEqual({
      summary: 'anotação livre',
      badges: [],
    })
  })

  it('objeto vira badges traduzidos, na ordem fixa da tela', () => {
    const { summary, badges } = parsePedagogicalMeta({
      source: 'ai',
      difficulty: 'hard',
      approval_status: 'pending',
      pipeline_version: 'v3',
    })

    expect(badges.map(b => b.key)).toEqual([
      'source',
      'difficulty',
      'approval_status',
      'pipeline_version',
    ])
    expect(badges.map(b => b.text)).toEqual(['Gerado por IA', 'Difícil', 'Pendente', 'v3'])
    expect(summary).toBe('Gerado por IA · Difícil · Pendente · v3')
  })

  // Valor novo no backend não pode virar badge vazio: aparece crua, feia e
  // visível, que é o comportamento que faz alguém notar e traduzir.
  it('valor sem tradução aparece cru em vez de sumir', () => {
    expect(parsePedagogicalMeta({ difficulty: 'expert' }).badges).toEqual([
      { key: 'difficulty', text: 'expert' },
    ])
  })

  it('objeto só com campos desconhecidos não produz summary falso', () => {
    expect(parsePedagogicalMeta({ foo: 'bar' })).toEqual({ summary: null, badges: [] })
  })

  it('tipo inesperado (número) é coagido, não ignorado', () => {
    expect(parsePedagogicalMeta(42)).toEqual({ summary: '42', badges: [] })
  })
})

describe('normalizeWordChallengeItem', () => {
  it('item nulo ou não-objeto vira a forma vazia completa', () => {
    for (const lixo of [null, undefined, 'texto', 7]) {
      const item = normalizeWordChallengeItem(lixo)
      expect(item.id).toBe('')
      expect(item.word).toBe('')
      expect(item.pedagogical_summary).toBeNull()
      expect(item.pedagogical_badges).toEqual([])
    }
  })

  it('aceita os dois nomes de id e de imagem que a API já usou', () => {
    expect(normalizeWordChallengeItem({ _id: 'abc', imageUrl: 'http://img/a.png' })).toMatchObject({
      id: 'abc',
      image_url: 'http://img/a.png',
    })
  })

  it('id numérico vira string — a tela usa como key de lista', () => {
    expect(normalizeWordChallengeItem({ id: 123 }).id).toBe('123')
  })

  it('campos opcionais com tipo errado somem em vez de vazar para o JSX', () => {
    const item = normalizeWordChallengeItem({ id: 'a', school_id: 42, discipline: null })
    expect(item.school_id).toBeUndefined()
    expect(item.discipline).toBeUndefined()
  })

  it('created_at aceita snake_case e camelCase', () => {
    expect(normalizeWordChallengeItem({ createdAt: '2026-03-02' }).created_at).toBe('2026-03-02')
  })
})

describe('normalizeWordChallengeList', () => {
  it('array direto', () => {
    expect(normalizeWordChallengeList([{ id: '1' }, { id: '2' }]).map(i => i.id)).toEqual([
      '1',
      '2',
    ])
  })

  it('aceita as quatro formas de envelope que a API já devolveu', () => {
    for (const chave of ['items', 'challenges', 'results', 'data']) {
      expect(normalizeWordChallengeList({ [chave]: [{ id: 'x' }] })).toHaveLength(1)
    }
  })

  it('qualquer outra coisa vira lista vazia, nunca undefined', () => {
    for (const lixo of [null, undefined, 'texto', 7, {}, { items: 'nao-array' }]) {
      expect(normalizeWordChallengeList(lixo)).toEqual([])
    }
  })
})

describe('sortWordChallengesByDateDesc', () => {
  const itens = [
    { id: 'antigo', created_at: '2026-01-01T00:00:00Z' },
    { id: 'novo', created_at: '2026-06-01T00:00:00Z' },
    { id: 'meio', created_at: '2026-03-01T00:00:00Z' },
  ]

  it('ordena do mais recente para o mais antigo', () => {
    expect(sortWordChallengesByDateDesc(itens).map(i => i.id)).toEqual(['novo', 'meio', 'antigo'])
  })

  it('não muta a lista recebida', () => {
    const copia = [...itens]
    sortWordChallengesByDateDesc(itens)
    expect(itens).toEqual(copia)
  })

  it('sem data ou com data inválida vai para o fim, sem NaN na comparação', () => {
    const ordenado = sortWordChallengesByDateDesc([
      { id: 'sem-data' },
      { id: 'lixo', created_at: 'não é data' },
      { id: 'com-data', created_at: '2026-01-01T00:00:00Z' },
    ])
    expect(ordenado[0].id).toBe('com-data')
    expect(ordenado.map(i => i.id)).toHaveLength(3)
  })

  it('não-array vira lista vazia', () => {
    expect(sortWordChallengesByDateDesc(null)).toEqual([])
  })
})

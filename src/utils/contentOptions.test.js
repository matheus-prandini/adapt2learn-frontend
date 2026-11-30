import {
  buildContentCatalog,
  buildDisciplineOptions,
  buildSubareaOptions,
  filterAllowedSubareas,
  getGameId,
  hasSubareaRestriction,
  normalizeContentKey,
} from './contentOptions'

const docs = [
  { discipline: 'Matemática', subarea: 'Geometria Plana' },
  { discipline: 'Matemática', subarea: 'Matematica Financeira' },
  { discipline: 'Matemática', subarea: '2º ano EM - Educação Financeira' },
  { discipline: 'Matemática', subarea: '2_ano_MP' },
]

describe('restrição de subárea por escola (allowlist vazia)', () => {
  const catalog = buildContentCatalog(docs, [])
  const subareas = catalog.getSubareas('Matemática')

  test('nenhuma escola está restrita — todas veem a lista completa', () => {
    expect(filterAllowedSubareas('Messias Pedreiro', subareas)).toEqual(subareas)
    expect(filterAllowedSubareas('Eseba', subareas)).toEqual(subareas)
    expect(filterAllowedSubareas(undefined, subareas)).toEqual(subareas)
  })

  test('hasSubareaRestriction reflete a allowlist', () => {
    expect(hasSubareaRestriction('Messias Pedreiro')).toBe(false)
    expect(hasSubareaRestriction('Eseba')).toBe(false)
    expect(hasSubareaRestriction(undefined)).toBe(false)
  })

  // A comparação por chave normalizada é o que fará a allowlist voltar a
  // casar com o school_id quando alguma escola for travada de novo.
  //
  // ATENÇÃO ao que ela normaliza de fato: caixa e espaço nas pontas, e a FORMA
  // do acento (NFC junta "e" + acento combinante num único ponto de código).
  // Ela NÃO remove acento — "matematica" e "matemática" seguem sendo chaves
  // diferentes. Ver o teste "acento não é removido" em buildContentCatalog.
  test('normalizeContentKey ignora caixa e espaço nas pontas', () => {
    expect(normalizeContentKey('  Messias Pedreiro ')).toBe('messias pedreiro')
    expect(normalizeContentKey('Geometria Plana')).toBe('geometria plana')
    expect(normalizeContentKey(undefined)).toBe('')
  })

  test('acento composto e pré-composto casam (é o que o NFC resolve)', () => {
    expect(normalizeContentKey('Matema\u0301tica')).toBe(normalizeContentKey('Matemática'))
  })
})

// O catálogo é o que o aluno vê em dois selects encadeados no GameSelect. Ele
// é montado de DUAS fontes (documentos do professor + banco de palavras), que
// grafam a mesma coisa de formas diferentes — daí a deduplicação por chave
// normalizada, mantendo a grafia da primeira ocorrência.
describe('buildContentCatalog', () => {
  const docs = [
    { discipline: 'Matemática', subarea: 'Geometria Plana' },
    { discipline: 'Português', subarea: 'Leitura' },
  ]
  const palavras = [
    { discipline: 'MATEMÁTICA', subarea: 'geometria plana' },
    { discipline: 'Português', subarea: 'Escrita' },
    { discipline: 'Artes', subarea: 'Desenho' },
  ]

  it('junta as duas fontes e deduplica ignorando caixa e acento', () => {
    const catalogo = buildContentCatalog(docs, palavras)
    expect(catalogo.disciplines).toEqual(['Artes', 'Matemática', 'Português'])
    expect(catalogo.getSubareas('Matemática')).toEqual(['Geometria Plana'])
  })

  // LACUNA CONHECIDA, fixada aqui de propósito para não mudar sozinha.
  //
  // normalizeContentKey faz NFC, que unifica a FORMA do acento, mas não o
  // REMOVE. Consequência prática: se o professor cadastrar o documento como
  // "Matematica" e o banco de palavras trouxer "Matemática", o aluno vê DUAS
  // disciplinas no mesmo select, cada uma com metade das subáreas.
  //
  // Não foi "consertado" junto com este teste porque mudar a chave muda o que
  // o aluno vê e o que a allowlist por escola casaria — é decisão de produto,
  // não de teste. Para fechar a lacuna: NFD + remover \p{Diacritic} em
  // normalizeContentKey, e então este teste passa a esperar uma disciplina só.
  it('acento não é removido — mesma palavra sem acento vira outra disciplina', () => {
    const catalogo = buildContentCatalog(
      [{ discipline: 'Matemática', subarea: 'Geometria' }],
      [{ discipline: 'Matematica', subarea: 'Álgebra' }]
    )
    expect(catalogo.disciplines).toEqual(['Matematica', 'Matemática'])
    expect(catalogo.getSubareas('Matemática')).toEqual(['Geometria'])
    expect(catalogo.getSubareas('Matematica')).toEqual(['Álgebra'])
  })

  it('mantém a grafia da primeira ocorrência, não a última', () => {
    expect(buildContentCatalog(docs, palavras).disciplines).toContain('Matemática')
    expect(buildContentCatalog(palavras, docs).disciplines).toContain('MATEMÁTICA')
  })

  it('ordena em pt-BR — acento não joga o item para o fim da lista', () => {
    const catalogo = buildContentCatalog(
      [
        { discipline: 'Ciências', subarea: 'Z' },
        { discipline: 'Artes', subarea: 'A' },
        { discipline: 'Álgebra', subarea: 'B' },
      ],
      []
    )
    expect(catalogo.disciplines).toEqual(['Álgebra', 'Artes', 'Ciências'])
  })

  it('disciplina em branco é ignorada, e subárea sem disciplina não cria órfã', () => {
    const catalogo = buildContentCatalog(
      [
        { discipline: '   ', subarea: 'Perdida' },
        { discipline: undefined, subarea: 'Também perdida' },
        { discipline: 'Matemática', subarea: '  ' },
      ],
      []
    )
    expect(catalogo.disciplines).toEqual(['Matemática'])
    expect(catalogo.getSubareas('Matemática')).toEqual([])
  })

  it('disciplina desconhecida devolve lista vazia, não undefined', () => {
    expect(buildContentCatalog(docs, []).getSubareas('Inexistente')).toEqual([])
  })

  it('sem fonte nenhuma não estoura', () => {
    const catalogo = buildContentCatalog()
    expect(catalogo.disciplines).toEqual([])
    expect(catalogo.getSubareas('Matemática')).toEqual([])
  })

  it('os atalhos concordam com o catálogo', () => {
    expect(buildDisciplineOptions(docs, palavras)).toEqual(
      buildContentCatalog(docs, palavras).disciplines
    )
    expect(buildSubareaOptions('Português', docs, palavras)).toEqual(['Escrita', 'Leitura'])
  })

  // O segundo select só abre depois do primeiro: sem disciplina escolhida a
  // resposta tem de ser vazia, não o catálogo inteiro.
  it('buildSubareaOptions sem disciplina devolve vazio', () => {
    for (const vazio of ['', '   ', undefined]) {
      expect(buildSubareaOptions(vazio, docs, palavras)).toEqual([])
    }
  })
})

describe('getGameId', () => {
  // A API já devolveu jogo com `id` e com `game_id`; o GameSelect usa o retorno
  // como key de lista e no corpo de POST /sessions.
  it('aceita os dois nomes e nunca devolve undefined', () => {
    expect(getGameId({ id: 'a' })).toBe('a')
    expect(getGameId({ game_id: 'b' })).toBe('b')
    expect(getGameId({ id: 'a', game_id: 'b' })).toBe('a')
    expect(getGameId({})).toBe('')
    expect(getGameId(null)).toBe('')
    expect(getGameId(undefined)).toBe('')
  })
})

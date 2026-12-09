import {
  buildContentCatalog,
  buildDisciplineOptions,
  buildSubareaOptions,
  getGameId,
  grafiaDoCatalogo,
  disciplinaEmTextoLivre,
  filtrarPelaOferta,
  normalizarOferta,
  normalizeContentKey,
  opcoesDaOferta,
  SEM_RESTRICAO,
  preferirGrafia,
} from './contentOptions'

const docs = [
  { discipline: 'Matemática', subarea: 'Geometria Plana' },
  { discipline: 'Matemática', subarea: 'Matematica Financeira' },
  { discipline: 'Matemática', subarea: '2º ano EM - Educação Financeira' },
  { discipline: 'Matemática', subarea: '2_ano_MP' },
]

describe('normalizeContentKey', () => {
  // A comparação por chave normalizada é o que fará a allowlist voltar a
  // casar com o school_id quando alguma escola for travada de novo.
  //
  // O que ela normaliza: caixa, espaço nas pontas e acento (desde a #9).
  // "matematica" e "matemática" são a mesma chave. O backend compara do mesmo
  // jeito; mudar um lado sem o outro esconde questões do aluno.
  test('normalizeContentKey ignora caixa e espaço nas pontas', () => {
    expect(normalizeContentKey('  Messias Pedreiro ')).toBe('messias pedreiro')
    expect(normalizeContentKey('Geometria Plana')).toBe('geometria plana')
    expect(normalizeContentKey(undefined)).toBe('')
  })

  test('acento composto e pré-composto casam', () => {
    expect(normalizeContentKey('Matema\u0301tica')).toBe(normalizeContentKey('Matemática'))
  })

  test('acento e cedilha não fazem chave nova (#9)', () => {
    expect(normalizeContentKey('Matemática')).toBe('matematica')
    expect(normalizeContentKey('Matematica')).toBe('matematica')
    expect(normalizeContentKey('CIÊNCIAS')).toBe('ciencias')
    expect(normalizeContentKey('Português')).toBe(normalizeContentKey('Portugues'))
    expect(normalizeContentKey('Função Afim')).toBe('funcao afim')
    expect(normalizeContentKey('Álgebra')).toBe('algebra')
  })

  test('espaço repetido no meio não faz chave nova', () => {
    expect(normalizeContentKey('Geometria  Plana')).toBe('geometria plana')
  })

  test('letras diferentes continuam diferentes', () => {
    expect(normalizeContentKey('Geometria Plana')).not.toBe(
      normalizeContentKey('Geometria Espacial')
    )
    expect(normalizeContentKey('Física')).not.toBe(normalizeContentKey('Química'))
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

  // Era a lacuna da #9: "Matematica" num lado e "Matemática" no outro viravam
  // duas disciplinas no select do aluno, cada uma com metade das subáreas.
  // Agora é uma só, e mostrada com acento.
  it('mesma palavra com e sem acento é uma disciplina só, com as subáreas das duas', () => {
    const catalogo = buildContentCatalog(
      [{ discipline: 'Matemática', subarea: 'Geometria' }],
      [{ discipline: 'Matematica', subarea: 'Álgebra' }]
    )
    expect(catalogo.disciplines).toEqual(['Matemática'])
    expect(catalogo.getSubareas('Matemática')).toEqual(['Álgebra', 'Geometria'])
    expect(catalogo.getSubareas('Matematica')).toEqual(['Álgebra', 'Geometria'])
  })

  it('a grafia com acento vence, venha antes ou depois', () => {
    const semAntes = buildContentCatalog(
      [{ discipline: 'Portugues', subarea: 'Funcao' }],
      [{ discipline: 'Português', subarea: 'Função' }]
    )
    expect(semAntes.disciplines).toEqual(['Português'])
    expect(semAntes.getSubareas('Português')).toEqual(['Função'])

    const comAntes = buildContentCatalog(
      [{ discipline: 'Português', subarea: 'Função' }],
      [{ discipline: 'Portugues', subarea: 'Funcao' }]
    )
    expect(comAntes.disciplines).toEqual(['Português'])
    expect(comAntes.getSubareas('Portugues')).toEqual(['Função'])
  })

  // Mudou de propósito com a #9: entre "Matemática" e "MATEMÁTICA" fica a de
  // caixa de título, venha antes ou depois. É a que o backend (adapt2learn#163)
  // acha a partir das outras grafias.
  it('prefere a caixa de título à toda maiúscula, venha antes ou depois', () => {
    expect(buildContentCatalog(docs, palavras).disciplines).toContain('Matemática')
    expect(buildContentCatalog(palavras, docs).disciplines).toContain('Matemática')
    expect(buildContentCatalog(palavras, docs).getSubareas('Matemática')).toEqual([
      'Geometria Plana',
    ])
  })

  it('no empate de qualidade, mantém a grafia da primeira ocorrência', () => {
    const a = buildContentCatalog([{ discipline: 'Geometria Plana', subarea: 'X' }], [])
    const b = buildContentCatalog(
      [
        { discipline: 'Geometria plana', subarea: 'X' },
        { discipline: 'Geometria Plana', subarea: 'X' },
      ],
      []
    )
    expect(a.disciplines).toEqual(['Geometria Plana'])
    expect(b.disciplines).toEqual(['Geometria plana'])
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

describe('preferirGrafia', () => {
  it('acento vale mais que caixa', () => {
    expect(preferirGrafia('Matematica', 'Matemática')).toBe('Matemática')
    expect(preferirGrafia('Matemática', 'Matematica')).toBe('Matemática')
    expect(preferirGrafia('Matematica', 'MATEMÁTICA')).toBe('MATEMÁTICA')
  })

  it('com o mesmo acento, a caixa de título vence a toda maiúscula ou toda minúscula', () => {
    expect(preferirGrafia('MATEMÁTICA', 'Matemática')).toBe('Matemática')
    expect(preferirGrafia('matemática', 'Matemática')).toBe('Matemática')
    expect(preferirGrafia('Matemática', 'MATEMÁTICA')).toBe('Matemática')
    expect(preferirGrafia('ARTES', 'Artes')).toBe('Artes')
  })

  it('empate mantém a atual', () => {
    expect(preferirGrafia('Geometria plana', 'Geometria Plana')).toBe('Geometria plana')
    expect(preferirGrafia('Artes', 'Artes')).toBe('Artes')
  })

  it('cedilha conta como acento', () => {
    expect(preferirGrafia('Funcao', 'Função')).toBe('Função')
  })
})

describe('grafiaDoCatalogo (disciplina digitada, #86)', () => {
  const opcoes = ['Matemática', 'Língua Portuguesa']

  it('devolve a grafia do catálogo quando a chave já existe', () => {
    expect(grafiaDoCatalogo('matematica', opcoes)).toBe('Matemática')
    expect(grafiaDoCatalogo('  LINGUA   portuguesa ', opcoes)).toBe('Língua Portuguesa')
  })

  it('disciplina nova sai com espaço limpo, sem mudar a grafia', () => {
    expect(grafiaDoCatalogo('  Ciências   da Natureza ', opcoes)).toBe('Ciências da Natureza')
  })

  it('catálogo vazio (escola nova) aceita o texto digitado', () => {
    expect(grafiaDoCatalogo('Matemática', [])).toBe('Matemática')
    expect(grafiaDoCatalogo('Matemática')).toBe('Matemática')
  })

  it('vazio, só espaço ou não-texto vira string vazia', () => {
    expect(grafiaDoCatalogo('', opcoes)).toBe('')
    expect(grafiaDoCatalogo('   ', opcoes)).toBe('')
    expect(grafiaDoCatalogo(undefined, opcoes)).toBe('')
    expect(grafiaDoCatalogo(42, opcoes)).toBe('')
  })

  it('não junta disciplinas diferentes que só começam igual', () => {
    expect(grafiaDoCatalogo('Matemática Financeira', opcoes)).toBe('Matemática Financeira')
  })
})

describe('disciplinaEmTextoLivre (#86)', () => {
  it('escola sem conteúdo abre o campo como texto', () => {
    expect(disciplinaEmTextoLivre({ opcoes: [] })).toBe(true)
  })

  it('com catálogo, fica no select até o professor pedir nova', () => {
    expect(disciplinaEmTextoLivre({ opcoes: ['Matemática'] })).toBe(false)
    expect(disciplinaEmTextoLivre({ opcoes: ['Matemática'], pediuNova: true })).toBe(true)
  })

  it('carregando, fica no select (desabilitado), sem piscar o campo de texto', () => {
    expect(disciplinaEmTextoLivre({ opcoes: [], carregando: true })).toBe(false)
    expect(disciplinaEmTextoLivre({ opcoes: [], carregando: true, pediuNova: true })).toBe(false)
  })
})

describe('oferta da escola (adapt2learn#291)', () => {
  const palavras = [
    { discipline: 'Português', subarea: 'Vocabulário' },
    { discipline: 'portugues', subarea: 'Ortografia' },
  ]
  const catalogo = buildContentCatalog(docs, palavras)

  describe('normalizarOferta', () => {
    it('sem restrição, resposta vazia ou estranha vira SEM_RESTRICAO', () => {
      expect(normalizarOferta({ restrita: false, disciplinas: ['X'] })).toBe(SEM_RESTRICAO)
      expect(normalizarOferta(null)).toBe(SEM_RESTRICAO)
      expect(normalizarOferta('restrita')).toBe(SEM_RESTRICAO)
      expect(normalizarOferta({ restrita: 'true' })).toBe(SEM_RESTRICAO)
    })
    it('restrita: lista vira lista (sem vazios), o resto vira null (= tudo)', () => {
      expect(
        normalizarOferta({ restrita: true, disciplinas: ['Matemática', '', 3], subareas: 'x' })
      ).toEqual({
        restrita: true,
        jogos: null,
        disciplinas: ['Matemática'],
        subareas: null,
        leituraEmVozAlta: false,
        recursosLigados: [],
      })
    })
    it('leitura em voz alta (#348): só true liga, com ou sem restrição', () => {
      expect(SEM_RESTRICAO.leituraEmVozAlta).toBe(false)
      expect(normalizarOferta({ restrita: false, leitura_em_voz_alta: true })).toEqual({
        ...SEM_RESTRICAO,
        leituraEmVozAlta: true,
      })
      expect(
        normalizarOferta({ restrita: true, disciplinas: ['A'], leitura_em_voz_alta: true })
          .leituraEmVozAlta
      ).toBe(true)
      // campo ausente (backend antes da #348) ou diferente de true: desligado
      expect(normalizarOferta({ restrita: false })).toBe(SEM_RESTRICAO)
      expect(normalizarOferta({ restrita: false, leitura_em_voz_alta: 'true' })).toBe(SEM_RESTRICAO)
      expect(normalizarOferta({ restrita: true, leitura_em_voz_alta: 1 }).leituraEmVozAlta).toBe(
        false
      )
    })
  })

  describe('filtrarPelaOferta', () => {
    it('null quer dizer tudo', () => {
      expect(filtrarPelaOferta(['A', 'B'], null)).toEqual(['A', 'B'])
    })
    it('casa sem acento nem caixa, como o backend', () => {
      expect(filtrarPelaOferta(['Matemática', 'Português'], ['MATEMATICA'])).toEqual(['Matemática'])
    })
    it('lista vazia restrita corta tudo (é o que a escola ofereceu)', () => {
      expect(filtrarPelaOferta(['A'], [])).toEqual([])
    })
  })

  describe('opcoesDaOferta', () => {
    it('sem restrição, o catálogo inteiro', () => {
      const r = opcoesDaOferta(catalogo, SEM_RESTRICAO, 'Matemática')
      expect(r.disciplinas).toEqual(catalogo.disciplines)
      expect(r.subareas).toEqual(catalogo.getSubareas('Matemática'))
    })

    it('restringe disciplina, inclusive a que só vem do banco de palavras', () => {
      const oferta = normalizarOferta({ restrita: true, disciplinas: ['matematica'] })
      const r = opcoesDaOferta(catalogo, oferta, 'Português')
      expect(r.disciplinas).toEqual(['Matemática'])
      // Disciplina fora da oferta não lista subárea, mesmo se ficou escolhida.
      expect(r.subareas).toEqual([])
    })

    it('restringe subárea do banco de palavras e esconde disciplina que fica vazia', () => {
      const oferta = normalizarOferta({ restrita: true, subareas: ['vocabulario'] })
      const r = opcoesDaOferta(catalogo, oferta, 'Português')
      expect(r.disciplinas).toEqual(['Português'])
      expect(r.subareas).toEqual(['Vocabulário'])
    })

    it('subárea da oferta com outra grafia casa', () => {
      const oferta = normalizarOferta({ restrita: true, subareas: ['GEOMETRIA  PLANA'] })
      expect(opcoesDaOferta(catalogo, oferta, 'matemática').subareas).toEqual(['Geometria Plana'])
    })

    it('sem disciplina escolhida, sem subárea', () => {
      expect(opcoesDaOferta(catalogo, SEM_RESTRICAO).subareas).toEqual([])
    })
  })
})

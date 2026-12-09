import { describe, expect, it } from 'vitest'
import {
  FRASE_DO_ESTUDO,
  TUDO_LIBERADO,
  alternarItem,
  escolherTodos,
  estaMarcado,
  fraseDoEfeito,
  mensagemDaOferta,
  modoDaSecao,
  mudouAOferta,
  nomeDoJogo,
  normalizarOfertaConfigurada,
  ofertaParaGravar,
  opcoesDaSecao,
  problemasDaOferta,
} from './ofertaDaCoordenacao'

describe('quem vê a seção', () => {
  it('só a coordenação edita; professor e aluno não veem', () => {
    expect(modoDaSecao({ role: 'school_admin' }, false)).toBe('edicao')
    expect(modoDaSecao({ role: 'teacher' }, false)).toBe('oculta')
    expect(modoDaSecao({ role: 'admin' }, false)).toBe('oculta')
    expect(modoDaSecao({ role: 'student' }, false)).toBe('oculta')
    expect(modoDaSecao(null, false)).toBe('oculta')
  })

  it('escola com estudo fica só para leitura, salvo a marca platform_admin', () => {
    expect(modoDaSecao({ role: 'school_admin' }, true)).toBe('leitura')
    expect(modoDaSecao({ role: 'teacher', platform_admin: true }, true)).toBe('edicao')
    expect(modoDaSecao({ role: 'school_admin', platform_admin: 'true' }, true)).toBe('leitura')
  })
})

describe('oferta configurada', () => {
  it('lista vira seleção sem repetir (acento e caixa não contam); o resto vira todos', () => {
    const o = normalizarOfertaConfigurada({
      jogos: ['g1', 'g1', 'g2', '', 7],
      disciplinas: ['Matemática', 'matematica', ' Ciências '],
      subareas: 'x',
      com_estudo: true,
    })
    expect(o).toEqual({
      jogos: ['g1', 'g2'],
      disciplinas: ['Matemática', 'Ciências'],
      subareas: null,
      comEstudo: true,
    })
  })

  it('resposta vazia é tudo liberado, sem estudo', () => {
    expect(normalizarOfertaConfigurada(null)).toEqual({ ...TUDO_LIBERADO, comEstudo: false })
  })
})

describe('marcar e desmarcar', () => {
  it('marcar a partir de "Todos" começa só com o item', () => {
    const s = alternarItem(TUDO_LIBERADO, 'jogos', 'g1')
    expect(s.jogos).toEqual(['g1'])
    expect(s.disciplinas).toBeNull()
  })

  it('desmarca pela chave sem acento', () => {
    const s = alternarItem(
      { ...TUDO_LIBERADO, disciplinas: ['Matemática'] },
      'disciplinas',
      'matematica'
    )
    expect(s.disciplinas).toEqual([])
  })

  it('"Todos" volta a null; desligar começa vazio', () => {
    const s = escolherTodos({ ...TUDO_LIBERADO, jogos: ['g1'] }, 'jogos', true)
    expect(s.jogos).toBeNull()
    expect(escolherTodos(TUDO_LIBERADO, 'jogos', false).jogos).toEqual([])
  })

  it('com "Todos" todo item está marcado', () => {
    expect(estaMarcado(TUDO_LIBERADO, 'subareas', 'Frações')).toBe(true)
    const s = { ...TUDO_LIBERADO, subareas: ['Frações'] }
    expect(estaMarcado(s, 'subareas', 'fracoes')).toBe(true)
    expect(estaMarcado(s, 'subareas', 'Geometria')).toBe(false)
  })
})

describe('lista vazia é recusada antes de gravar', () => {
  it('nenhum jogo deixa o aluno sem nada para jogar', () => {
    const p = problemasDaOferta({ ...TUDO_LIBERADO, jogos: [] })
    expect(Object.keys(p)).toEqual(['jogos'])
    expect(p.jogos).toMatch(/pelo menos um jogo/)
  })

  it('disciplina e subárea vazias também', () => {
    const p = problemasDaOferta({ jogos: ['g1'], disciplinas: [], subareas: [] })
    expect(Object.keys(p).sort()).toEqual(['disciplinas', 'subareas'])
  })

  it('"Todos" e seleção com item passam', () => {
    expect(problemasDaOferta(TUDO_LIBERADO)).toEqual({})
    expect(problemasDaOferta({ jogos: ['g1'], disciplinas: ['M'], subareas: null })).toEqual({})
  })
})

describe('corpo do PUT', () => {
  it('null para todos e listas sem repetir', () => {
    expect(
      ofertaParaGravar({ jogos: ['g1', 'g1'], disciplinas: null, subareas: ['Frações', 'fracoes'] })
    ).toEqual({ jogos: ['g1'], disciplinas: null, subareas: ['Frações'] })
  })
})

describe('frase da confirmação', () => {
  it('conta o que foi escolhido, em linguagem simples', () => {
    expect(fraseDoEfeito({ jogos: ['a', 'b', 'c'], disciplinas: ['M', 'C'], subareas: null })).toBe(
      'Os alunos da escola vão ver 3 jogos, 2 disciplinas e todas as subáreas.'
    )
  })

  it('singular', () => {
    expect(fraseDoEfeito({ jogos: ['a'], disciplinas: ['M'], subareas: ['F'] })).toBe(
      'Os alunos da escola vão ver 1 jogo, 1 disciplina e 1 subárea.'
    )
  })

  it('tudo liberado', () => {
    expect(fraseDoEfeito(TUDO_LIBERADO)).toBe(
      'Os alunos da escola vão ver todos os jogos e todo o conteúdo.'
    )
  })
})

describe('nome do jogo', () => {
  it('pelo catálogo; sem nome, o id', () => {
    const cat = [
      { id: 'g1', name: ' Labirinto ' },
      { id: 'g2', name: '' },
    ]
    expect(nomeDoJogo(cat, 'g1')).toBe('Labirinto')
    expect(nomeDoJogo(cat, 'g2')).toBe('g2')
    expect(nomeDoJogo(undefined, 'g3')).toBe('g3')
  })
})

describe('mudou a oferta?', () => {
  it('ordem, acento e caixa não contam', () => {
    const a = { jogos: ['g1', 'g2'], disciplinas: ['Matemática'], subareas: null }
    const b = { jogos: ['g2', 'g1'], disciplinas: ['matematica'], subareas: null }
    expect(mudouAOferta(a, b)).toBe(false)
  })

  it('todos ↔ lista e item a mais contam', () => {
    expect(mudouAOferta(TUDO_LIBERADO, { ...TUDO_LIBERADO, jogos: ['g1'] })).toBe(true)
    expect(
      mudouAOferta({ ...TUDO_LIBERADO, jogos: ['g1'] }, { ...TUDO_LIBERADO, jogos: ['g1', 'g2'] })
    ).toBe(true)
  })
})

describe('erros da gravação', () => {
  it('409 de escola com estudo é a frase do estudo; outro 409 mostra o detail', () => {
    const estudo = 'Escola com estudo vinculado: mudar a oferta muda o que um braço recebe'
    expect(mensagemDaOferta({ status: 409, detail: estudo })).toBe(FRASE_DO_ESTUDO)
    expect(mensagemDaOferta({ status: 409 })).toBe(FRASE_DO_ESTUDO)
    expect(
      mensagemDaOferta({ status: 409, detail: 'A escola mudou durante a edição; tente de novo' })
    ).toBe('A escola mudou durante a edição; tente de novo')
  })

  it('403, 422 com texto e 5xx em português', () => {
    expect(mensagemDaOferta({ status: 403 })).toMatch(/Só a coordenação/)
    expect(mensagemDaOferta({ status: 422, detail: ' jogo desconhecido ' })).toBe(
      'jogo desconhecido'
    )
    expect(mensagemDaOferta({ status: 422, detail: [{ msg: 'x' }], message: 'm' })).toBe('m')
    expect(mensagemDaOferta({ status: 503 })).toMatch(/Tente de novo/)
    expect(mensagemDaOferta(null)).toBe('Não foi possível gravar a oferta.')
  })
})

describe('opções da seção', () => {
  const catalogo = {
    disciplines: ['Matemática', 'Ciências'],
    getSubareas: d => (d === 'Matemática' ? ['Frações', 'Geometria'] : ['Geometria', 'Água']),
  }

  it('junta o catálogo com o gravado que sumiu dele, sem repetir, em ordem pt-BR', () => {
    const o = opcoesDaSecao(
      {
        jogos: [
          { id: 'g2', name: 'Zebra' },
          { id: 'g1', name: 'Abelha' },
        ],
        catalogo,
      },
      { jogos: ['g9'], disciplinas: ['matematica', 'Artes'], subareas: null }
    )
    expect(o.jogos).toEqual([
      { id: 'g1', nome: 'Abelha' },
      { id: 'g9', nome: 'g9' },
      { id: 'g2', nome: 'Zebra' },
    ])
    expect(o.disciplinas).toEqual(['Artes', 'Ciências', 'Matemática'])
    expect(o.subareas).toEqual(['Água', 'Frações', 'Geometria'])
  })

  it('sem catálogo, só o gravado', () => {
    expect(opcoesDaSecao(undefined, TUDO_LIBERADO)).toEqual({
      jogos: [],
      disciplinas: [],
      subareas: [],
    })
  })
})

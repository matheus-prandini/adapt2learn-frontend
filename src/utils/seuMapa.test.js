import { describe, expect, it } from 'vitest'
import { fraseDeAbertura, gruposDoMapa, normalizarMapa, trechosDoMapa } from './seuMapa'

const item = (codigo, nome) => ({ codigo, nome })
const CHEIO = {
  disponivel: true,
  vai_bem: [item('contagem', 'Contagem')],
  treinar_agora: [item('extensao_7_8', 'Palavras de 7 a 8 letras'), item('subtracao', 'Subtração')],
  avancando: [item('extensao_5_6', 'Palavras de 5 a 6 letras')],
  a_descobrir: [item('confusao_visual', 'Letras parecidas na forma')],
}

describe('normalizarMapa', () => {
  it.each([
    [null],
    [undefined],
    [{}],
    [{ ...CHEIO, disponivel: false }],
    [{ ...CHEIO, disponivel: 'true' }],
  ])('na dúvida, indisponível (%#)', bruto => {
    expect(normalizarMapa(bruto)).toBeNull()
  })
  it('só código e nome passam, mesmo que venha número', () => {
    const m = normalizarMapa({
      disponivel: true,
      treinar_agora: [{ ...item('adicao', ' Adição '), erros: 9, posicao: 1 }, { codigo: 'x' }],
    })
    expect(m.treinarAgora).toEqual([item('adicao', 'Adição')])
    expect(m.vaiBem).toEqual([])
  })
})

describe('gruposDoMapa', () => {
  it('a ordem da tela começa pelo que vai bem', () => {
    expect(gruposDoMapa(normalizarMapa(CHEIO)).map(g => g.titulo)).toEqual([
      'Você já vai bem',
      'Bom para treinar agora',
      'Você está avançando',
      'Ainda vamos descobrir',
    ])
  })
  it('grupo vazio não aparece', () => {
    const grupos = gruposDoMapa(normalizarMapa({ ...CHEIO, avancando: [], vai_bem: [] }))
    expect(grupos.map(g => g.id)).toEqual(['treinar', 'descobrir'])
  })
  it('a ordem dentro do grupo é a do backend, e palavra comprida tem dica própria', () => {
    const treinar = gruposDoMapa(normalizarMapa(CHEIO))[1]
    expect(treinar.itens.map(i => i.dica)).toEqual([
      'São palavras compridas. Vá com calma.',
      'Cada treino ajuda um pouco mais.',
    ])
  })
})

describe('fraseDeAbertura', () => {
  it('só aparece quando não há nada em "Você já vai bem"', () => {
    expect(fraseDeAbertura(gruposDoMapa(normalizarMapa(CHEIO)))).toBe('')
    const semVaiBem = gruposDoMapa(normalizarMapa({ ...CHEIO, vai_bem: [] }))
    expect(fraseDeAbertura(semVaiBem)).toBe('Você está aprendendo. Cada jogo ajuda!')
    expect(fraseDeAbertura([])).toMatch(/começa quando você joga/)
  })
})

describe('trechosDoMapa', () => {
  it('lê na ordem da tela, com a frase de abertura quando ela aparece', () => {
    const t = trechosDoMapa(gruposDoMapa(normalizarMapa({ ...CHEIO, vai_bem: [] })))
    expect(t.slice(0, 4)).toEqual([
      'Seu mapa',
      'Você está aprendendo. Cada jogo ajuda!',
      'Bom para treinar agora',
      'Palavras de 7 a 8 letras. São palavras compridas. Vá com calma.',
    ])
  })
  it('nenhum texto da tela fala em erro, dificuldade ou porcentagem', () => {
    const tudo = [...trechosDoMapa(gruposDoMapa(normalizarMapa(CHEIO))), ...trechosDoMapa([])].join(
      ' '
    )
    expect(tudo).not.toMatch(/err[oa]|dificuldade|%|º|ª|pior|fraco/i)
  })
})

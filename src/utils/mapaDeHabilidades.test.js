import { describe, expect, it } from 'vitest'
import {
  FAIXAS,
  areaDaHabilidade,
  faixaDoErro,
  linhasDoMapa,
  quadroDaSemana,
  semanasDoMapa,
  topoDoMapa,
} from './mapaDeHabilidades'

const h = (skill, erros, respostas, situacao, extra = {}) => ({
  skill,
  descricao: null,
  bncc: [],
  erros,
  respostas,
  situacao,
  ...extra,
})

/** Contraste WCAG entre duas cores #RRGGBB. */
function contraste(a, b) {
  const lum = hex => {
    const [r, g, bl] = [1, 3, 5]
      .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}
const branco = '#FFFFFF'

describe('faixas de erro', () => {
  it.each([
    [0, 5, 'ate-25'],
    [2, 8, 'ate-25'], // 25% exato
    [3, 8, 'ate-50'],
    [4, 8, 'ate-50'], // 50% exato
    [5, 8, 'ate-75'],
    [6, 8, 'ate-75'], // 75% exato
    [7, 8, 'mais-de-75'],
    [5, 5, 'mais-de-75'],
  ])('%i de %i fica em %s', (erros, respostas, id) => {
    expect(faixaDoErro(erros, respostas).id).toBe(id)
  })
  it('o número dentro do quadro tem contraste AA em toda faixa', () => {
    for (const f of FAIXAS) expect(contraste(f.fundo, f.texto), f.id).toBeGreaterThanOrEqual(4.5)
  })
  it('mais erros é sempre mais escuro', () => {
    const claridade = FAIXAS.map(f => contraste(branco, f.fundo))
    expect(claridade).toEqual([...claridade].sort((a, b) => a - b))
  })
})

describe('quadroDaSemana', () => {
  it('diz os erros, e não os acertos', () => {
    expect(quadroDaSemana({ acertos: 2, tentativas: 7 })).toMatchObject({
      tipo: 'com-cor',
      texto: '5 de 7',
      leitor: 'errou 5 de 7',
    })
  })
  it('4 respostas ficam sem cor; 5 ganham', () => {
    expect(quadroDaSemana({ acertos: 0, tentativas: 4 })).toMatchObject({
      tipo: 'poucas',
      texto: '4 de 4',
      faixa: null,
    })
    expect(quadroDaSemana({ acertos: 0, tentativas: 5 }).tipo).toBe('com-cor')
  })
  it('semana sem resposta', () => {
    expect(quadroDaSemana({ acertos: 0, tentativas: 0 })).toMatchObject({
      tipo: 'sem-respostas',
      leitor: 'sem respostas',
    })
  })
})

describe('linhasDoMapa', () => {
  const semana = (desde, habilidades) => ({ desde, ate: null, habilidades })
  const recentes = [
    h('adicao', 2, 20, 'vai_bem'),
    h('contagem', 11, 20, 'erra_mais_da_metade'),
    h('extensao_5_6', 8, 20, 'acompanhar'),
    h('extensao_7_8', 10, 16, 'erra_mais_da_metade'),
    h('confusao_visual', 3, 4, 'poucas_respostas'),
    h('subtracao', 15, 20, 'erra_mais_da_metade'),
  ]
  const mapa = { minimoDeRespostas: 10, recentes, maiores: [recentes[5], recentes[3]] }
  const semanas = [
    semana('2026-12-01T12:00:00Z', []),
    semana('2026-12-08T12:00:00Z', [{ skill: 'subtracao', acertos: 1, tentativas: 7 }]),
  ]
  const linhas = linhasDoMapa({ mapa, semanas })

  it('as duas do backend vêm primeiro, na ordem dele; as outras, por situação', () => {
    expect(linhas.map(l => [l.skill, l.situacaoRotulo])).toEqual([
      ['subtracao', '1ª dificuldade'],
      ['extensao_7_8', '2ª dificuldade'],
      ['contagem', 'Errou mais da metade'],
      ['extensao_5_6', 'Acompanhar'],
      ['adicao', 'Vai bem'],
      ['confusao_visual', 'Poucas respostas'],
    ])
  })
  it('entre as duas, a ordem é a do backend, mesmo que a proporção diga outra', () => {
    const trocadas = { ...mapa, maiores: [recentes[3], recentes[5]] }
    const [um, dois] = linhasDoMapa({ mapa: trocadas, semanas })
    expect([um.skill, dois.skill]).toEqual(['extensao_7_8', 'subtracao'])
  })
  it('a tela não recalcula a regra: vale o que o backend mandou', () => {
    const [so] = linhasDoMapa({
      mapa: { minimoDeRespostas: 10, recentes: [h('x', 20, 20, 'vai_bem')], maiores: [] },
      semanas: [],
    })
    expect(so.situacaoRotulo).toBe('Vai bem')
  })
  it('últimas respostas, com o mínimo do backend quando há poucas', () => {
    expect(linhas[0]).toMatchObject({ ultimas: '15 de 20', detalhe: '75% de erro' })
    expect(linhas[5]).toMatchObject({ ultimas: '3 de 4', detalhe: 'mínimo é 10' })
  })
  it('um quadro por semana, com buraco onde não jogou', () => {
    expect(linhas[0].quadros.map(q => q.texto)).toEqual(['–', '6 de 7'])
  })
  it('situação que a tela não conhece não derruba nem inventa', () => {
    const [so] = linhasDoMapa({
      mapa: { minimoDeRespostas: 10, recentes: [h('x', 1, 12, 'nova')], maiores: [] },
      semanas: [],
    })
    expect(so.situacaoRotulo).toBe('—')
  })
  it('a última coluna é "esta semana"', () => {
    expect(semanasDoMapa(semanas).map(s => s.curto)).toEqual(['01/12', 'esta semana'])
  })
})

describe('topoDoMapa', () => {
  const base = { minimoDeRespostas: 10 }
  const a = h('subtracao', 15, 20, 'erra_mais_da_metade', { bncc: ['EF01MA08'] })
  const b = h('extensao_7_8', 10, 16, 'erra_mais_da_metade', { bncc: ['EF01LP02'] })
  const bem = h('adicao', 1, 20, 'vai_bem')
  const pouca = h('contagem', 3, 3, 'poucas_respostas')

  it('duas: dois cartões e nenhum aviso', () => {
    const t = topoDoMapa({ ...base, recentes: [a, b, bem], maiores: [a, b] })
    expect(t.titulo).toBe('As duas maiores dificuldades do aluno')
    expect(t.cartoes.map(c => c.area)).toEqual(['Matemática', 'Leitura'])
    expect(t.aviso).toBeNull()
  })
  it('uma: um cartão, e o aviso não inventa a segunda', () => {
    const t = topoDoMapa({ ...base, recentes: [a, bem], maiores: [a] })
    expect(t.cartoes).toHaveLength(1)
    expect(t.aviso.titulo).toBe('Nenhuma outra por enquanto')
  })
  it('nenhuma habilidade com 10 respostas', () => {
    for (const recentes of [[pouca], []]) {
      const t = topoDoMapa({ ...base, recentes, maiores: [] })
      expect(t.aviso.titulo).toBe('Ainda não dá para dizer')
    }
  })
  it('com respostas suficientes e nenhuma dificuldade', () => {
    const t = topoDoMapa({ ...base, recentes: [bem, pouca], maiores: [] })
    expect(t.aviso.titulo).toBe('Nenhuma dificuldade a destacar')
  })
})

describe('areaDaHabilidade', () => {
  it.each([
    ['EF06MA07', [], 'Matemática'],
    ['EF67LP08', [], 'Língua Portuguesa'],
    ['contagem', ['EF01MA01'], 'Matemática'],
    ['contraste_facil', ['EF01LP10'], 'Leitura'],
    ['Geometria Plana', [], ''],
  ])('%s', (skill, bncc, area) => {
    expect(areaDaHabilidade({ skill, bncc })).toBe(area)
  })
})

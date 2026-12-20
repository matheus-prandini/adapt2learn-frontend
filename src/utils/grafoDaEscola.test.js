import { describe, expect, it } from 'vitest'
import {
  AVISO_DE_ESTUDO,
  ESTADOS,
  LEGENDA,
  LEGENDA_DA_PLATAFORMA,
  acoesDaAresta,
  arestaAtiva,
  legendaDaCamada,
  rotuloDoEstado,
  arestasAtivas,
  caminhoEntre,
  destaqueDoFoco,
  anoDaAresta,
  ehRevisaoCegaAberta,
  mensagemDoErroDoGrafo,
  mudancasDesfeitas,
  textoDaMudanca,
  versoesAnteriores,
  estadoDaAresta,
  focoDoPercurso,
  irPara,
  layoutDoGrafo,
  mensagemDoErroDoAjuste,
  motivoValido,
  nosVisiveis,
  validarAcrescimo,
  vizinhoPorSeta,
  vizinhos,
  voltarNoPercurso,
} from './grafoDaEscola'

// Grafo sintético: códigos no formato BNCC, textos inventados.
const NOS = [
  { codigo: 'EF01MA01', ano: 1, texto: 'Contar.' },
  { codigo: 'EF01MA02', ano: 1, texto: 'Comparar.' },
  { codigo: 'EF02MA01', ano: 2, texto: 'Ordenar.' },
  { codigo: 'EF02MA02', ano: 2, texto: 'Somar.' },
  { codigo: 'EF03MA01', ano: 3, texto: 'Multiplicar.' },
]
const ARESTAS = [
  { de: 'EF01MA01', para: 'EF01MA02', estado: 'revisada', camada: 'base' },
  { de: 'EF01MA02', para: 'EF02MA01', estado: 'sugerida', camada: 'base' },
  { de: 'EF02MA01', para: 'EF03MA01', estado: 'sugerida', camada: 'desligada_pela_escola' },
  { de: 'EF01MA01', para: 'EF02MA02', camada: 'acrescentada_pela_escola' },
  { de: 'EF02MA02', para: 'EF03MA01', estado: 'revisada' },
]

describe('estado e legenda', () => {
  it('a camada da escola manda; no base, revisada ou sugerida', () => {
    expect(ARESTAS.map(estadoDaAresta)).toEqual([
      'revisada',
      'sugerida',
      'desligada',
      'acrescentada',
      'revisada',
    ])
    expect(estadoDaAresta({ estado: 'qualquer' })).toBe('sugerida')
    expect(estadoDaAresta(undefined)).toBe('sugerida')
  })
  it('a legenda cobre os quatro estados, cada um com traço próprio', () => {
    expect(LEGENDA.map(l => l.estado)).toEqual([...ESTADOS])
    expect(new Set(LEGENDA.map(l => l.traco)).size).toBe(ESTADOS.length)
    expect(LEGENDA[0].rotulo).toBe('sugerida automaticamente')
  })
  it('o aviso de estudo não fala em coordenação do estudo', () => {
    expect(AVISO_DE_ESTUDO).toMatch(/quem conduz o estudo/)
    expect(AVISO_DE_ESTUDO).not.toMatch(/coordenação do estudo/)
  })
})

describe('vizinhos e ações', () => {
  it('antes e depois com a camada aplicada, desligadas junto', () => {
    const v = vizinhos(ARESTAS, 'EF02MA01')
    expect(v.antes.map(x => [x.codigo, x.estado])).toEqual([['EF01MA02', 'sugerida']])
    expect(v.depois.map(x => [x.codigo, x.estado])).toEqual([['EF03MA01', 'desligada']])
    expect(vizinhos(ARESTAS, 'EF01MA01').depois.map(x => x.codigo)).toEqual([
      'EF01MA02',
      'EF02MA02',
    ])
    expect(vizinhos(null, 'EF01MA01')).toEqual({ antes: [], depois: [] })
    expect(vizinhos(ARESTAS, null)).toEqual({ antes: [], depois: [] })
  })
  it('remover só na acrescentada; no base, desligar ou religar', () => {
    expect(ARESTAS.map(acoesDaAresta)).toEqual([
      ['desligar'],
      ['desligar'],
      ['religar'],
      ['remover'],
      ['desligar'],
    ])
  })
  it('ativas tiram as desligadas e as incompletas', () => {
    expect(arestasAtivas([...ARESTAS, { de: 'X' }])).toHaveLength(4)
  })
})

describe('motivo', () => {
  it('obrigatório, sem espaço nas pontas, até 500', () => {
    expect(motivoValido('  ementa nossa ')).toBe('ementa nossa')
    expect(motivoValido('   ')).toBeNull()
    expect(motivoValido(undefined)).toBeNull()
    expect(motivoValido('x'.repeat(600))).toHaveLength(500)
  })
})

describe('percurso', () => {
  it('anda, não repete o último e volta', () => {
    let p = irPara([], 'EF01MA01')
    p = irPara(p, 'EF01MA01')
    p = irPara(p, 'EF02MA01')
    expect(p).toEqual(['EF01MA01', 'EF02MA01'])
    expect(focoDoPercurso(p)).toBe('EF02MA01')
    p = voltarNoPercurso(p)
    expect(focoDoPercurso(p)).toBe('EF01MA01')
    expect(focoDoPercurso(voltarNoPercurso(voltarNoPercurso(p)))).toBeNull()
    expect(irPara(undefined, null)).toEqual([])
  })
})

describe('validarAcrescimo', () => {
  it('aceita ligação nova sem ciclo', () => {
    expect(validarAcrescimo({ de: 'EF01MA02', para: 'EF02MA02' }, NOS, ARESTAS)).toEqual({
      ok: true,
    })
  })
  it('recusa incompleta, fora do grafo, mesma, existente e desligada', () => {
    const erro = e => validarAcrescimo(e, NOS, ARESTAS).erro
    expect(erro({})).toBe('Escolha as duas habilidades.')
    expect(erro({ de: 'EF01MA01', para: 'EF09MA99' })).toBe('Use só habilidades deste grafo.')
    expect(erro({ de: 'EF01MA01', para: 'EF01MA01' })).toBe('Escolha duas habilidades diferentes.')
    expect(erro({ de: 'EF01MA01', para: 'EF01MA02' })).toBe('Essa ligação já está no grafo.')
    expect(erro({ de: 'EF02MA01', para: 'EF03MA01' })).toMatch(/Religar/)
  })
  it('recusa ciclo e mostra o caminho', () => {
    const r = validarAcrescimo({ de: 'EF02MA01', para: 'EF01MA01' }, NOS, ARESTAS)
    expect(r.ok).toBe(false)
    expect(r.ciclo).toEqual(['EF01MA01', 'EF01MA02', 'EF02MA01', 'EF01MA01'])
    expect(r.erro).toMatch(/ciclo: EF01MA01 → EF01MA02 → EF02MA01 → EF01MA01/)
  })
  it('a ligação desligada não conta para o ciclo', () => {
    expect(validarAcrescimo({ de: 'EF03MA01', para: 'EF02MA01' }, NOS, ARESTAS).ok).toBe(true)
  })
  it('caminhoEntre acha ou devolve null', () => {
    expect(caminhoEntre(ARESTAS, 'EF01MA01', 'EF03MA01')).toEqual([
      'EF01MA01',
      'EF02MA02',
      'EF03MA01',
    ])
    expect(caminhoEntre(ARESTAS, 'EF03MA01', 'EF01MA01')).toBeNull()
  })
})

describe('mensagens de erro', () => {
  it('traduz os motivos do 422, com o ciclo quando vem', () => {
    expect(
      mensagemDoErroDoAjuste({
        status: 422,
        detail: { motivo: 'ciclo', ciclo: ['EF01MA01', 'EF02MA01', 'EF01MA01'] },
      })
    ).toBe('Essa mudança fecharia um ciclo: EF01MA01 → EF02MA01 → EF01MA01.')
    expect(mensagemDoErroDoAjuste({ status: 422, detail: { motivo: 'ciclo' } })).toMatch(/ciclo\./)
    expect(mensagemDoErroDoAjuste({ detail: { motivo: 'sem_motivo' } })).toMatch(/motivo/)
    expect(mensagemDoErroDoAjuste({ detail: { motivo: 'nao_foi_acrescentada' } })).toMatch(
      /remover/
    )
    expect(mensagemDoErroDoAjuste({ status: 409 })).toMatch(/Recarregue/)
    expect(mensagemDoErroDoAjuste({ status: 403 })).toMatch(/não pode/)
    expect(mensagemDoErroDoAjuste(new Error('rede'))).toMatch(/Tente de novo/)
  })
  it('do GET: recurso, recorte, 403 e rede', () => {
    expect(mensagemDoErroDoGrafo({ status: 404, detail: { motivo: 'recurso_desligado' } })).toMatch(
      /não está ligado/
    )
    expect(
      mensagemDoErroDoGrafo({ status: 404, detail: { motivo: 'recorte_desconhecido' } })
    ).toMatch(/não existe/)
    expect(mensagemDoErroDoGrafo({ status: 403 })).toMatch(/não abre/)
    expect(mensagemDoErroDoGrafo(undefined)).toMatch(/tente de novo/)
  })
  it('reconhece o 409 da revisão cega aberta', () => {
    expect(ehRevisaoCegaAberta({ status: 409, detail: { motivo: 'revisao_cega_aberta' } })).toBe(
      true
    )
    expect(ehRevisaoCegaAberta({ status: 409, detail: { motivo: 'outro' } })).toBe(false)
    expect(ehRevisaoCegaAberta(null)).toBe(false)
  })
})

describe('foco e filtro', () => {
  it('destaca o foco e os vizinhos ativos', () => {
    const d = destaqueDoFoco(ARESTAS, 'EF02MA01')
    expect([...d.nos].sort()).toEqual(['EF01MA02', 'EF02MA01'])
    expect([...d.ligacoes]).toEqual(['EF01MA02>EF02MA01'])
    expect(destaqueDoFoco(ARESTAS, null).nos.size).toBe(0)
  })
  it('filtra por ano e por percurso', () => {
    const d = destaqueDoFoco(ARESTAS, 'EF02MA01')
    expect(nosVisiveis(NOS, { anos: [1] }).map(n => n.codigo)).toEqual(['EF01MA01', 'EF01MA02'])
    expect(nosVisiveis(NOS, { soPercurso: true, destaque: d }).map(n => n.codigo)).toEqual([
      'EF01MA02',
      'EF02MA01',
    ])
    expect(nosVisiveis(NOS, { soPercurso: true, destaque: destaqueDoFoco(ARESTAS, null) })).toEqual(
      NOS
    )
    expect(nosVisiveis(NOS)).toEqual(NOS)
  })
})

describe('vizinhoPorSeta', () => {
  const { nos } = layoutDoGrafo(NOS)
  it('cima e baixo na coluna, lados na coluna vizinha', () => {
    expect(vizinhoPorSeta(nos, 'EF01MA01', 'ArrowDown')).toBe('EF01MA02')
    expect(vizinhoPorSeta(nos, 'EF01MA01', 'ArrowUp')).toBe('EF01MA01')
    expect(vizinhoPorSeta(nos, 'EF01MA02', 'ArrowRight')).toBe('EF02MA02')
    expect(vizinhoPorSeta(nos, 'EF03MA01', 'ArrowRight')).toBe('EF03MA01')
    expect(vizinhoPorSeta(nos, 'EF02MA01', 'ArrowLeft')).toBe('EF01MA01')
    expect(vizinhoPorSeta(nos, 'EF02MA01', 'Enter')).toBe('EF02MA01')
  })
  it('sem foco, vai para o primeiro nó', () => {
    expect(vizinhoPorSeta(nos, null, 'ArrowDown')).toBe(nos[0].codigo)
    expect(vizinhoPorSeta([], null, 'ArrowDown')).toBeNull()
  })
})

describe('trilha e versões', () => {
  const TRILHA = [
    {
      ano: 2,
      versao: 3,
      acao: 'desligar',
      de: 'EF01MA02',
      para: 'EF02MA01',
      alterado_por_nome: 'Prof. Sintético',
    },
    { ano: 3, versao: 1, acao: 'acrescentar', de: 'EF02MA02', para: 'EF03MA01' },
    { ano: 2, versao: 2, acao: 'voltar', para_versao: 0, alterado_por_nome: 'Coord. Sintética' },
    { ano: 2, versao: 1, acao: 'acrescentar', de: 'EF01MA01', para: 'EF02MA02' },
  ]
  it('a ligação mora no ano do destino', () => {
    expect(anoDaAresta(NOS, 'EF02MA01')).toBe(2)
    expect(anoDaAresta(NOS, 'EF09MA99')).toBeNull()
  })
  it('texto de cada mudança', () => {
    expect(textoDaMudanca(TRILHA[0])).toBe('Prof. Sintético desligou EF01MA02 → EF02MA01')
    expect(textoDaMudanca(TRILHA[2])).toBe('Coord. Sintética voltou o 2º ano à versão 0')
    expect(textoDaMudanca(TRILHA[1])).toBe('Alguém da equipe acrescentou EF02MA02 → EF03MA01')
  })
  it('o que volta atrás ao levar um ano a uma versão', () => {
    expect(mudancasDesfeitas(TRILHA, 2, 1).map(m => m.versao)).toEqual([3, 2])
    expect(mudancasDesfeitas(TRILHA, 2, 0).map(m => m.versao)).toEqual([3, 2, 1])
    expect(mudancasDesfeitas(TRILHA, 3, 1)).toEqual([])
    expect(mudancasDesfeitas(null, 2, 0)).toEqual([])
  })
  it('versões anteriores, da mais nova até 0', () => {
    expect(versoesAnteriores({ 2: 3 }, 2)).toEqual([2, 1, 0])
    expect(versoesAnteriores({ 2: 3 }, '2')).toEqual([2, 1, 0])
    expect(versoesAnteriores({}, 1)).toEqual([])
    expect(versoesAnteriores(undefined, 1)).toEqual([])
  })
})

// adapt2learn#726: a correção da plataforma, por baixo do ajuste da escola.
const DA_PLATAFORMA = [
  {
    de: 'EF01MA01',
    para: 'EF01MA02',
    estado: 'sugerida',
    camada: 'desligada_pela_plataforma',
    pela_plataforma: 'desligada',
    motivo_da_plataforma: 'não prepara',
  },
  {
    de: 'EF01MA02',
    para: 'EF02MA02',
    camada: 'acrescentada_pela_plataforma',
    pela_plataforma: 'acrescentada',
  },
  { de: 'EF02MA02', para: 'EF01MA01', camada: 'conflito', motivo: 'usamos' },
  {
    de: 'EF02MA01',
    para: 'EF03MA01',
    camada: 'desligada_pela_escola',
    pela_plataforma: 'acrescentada',
  },
]

describe('a correção da plataforma no grafo da escola', () => {
  it('cada camada da plataforma tem estado, legenda e traço próprios', () => {
    expect(DA_PLATAFORMA.map(a => estadoDaAresta(a))).toEqual([
      'fora_pela_plataforma',
      'da_plataforma',
      'conflito',
      'desligada',
    ])
    expect(new Set(LEGENDA.map(l => l.traco)).size).toBe(LEGENDA.length)
    expect(rotuloDoEstado('fora_pela_plataforma')).toBe('desligada pela plataforma')
    expect(rotuloDoEstado('sugerida', 'plataforma')).toBe('sugerida automaticamente')
  })
  it('a desligada pela plataforma e a em conflito não valem', () => {
    expect(arestasAtivas(DA_PLATAFORMA).map(a => `${a.de}>${a.para}`)).toEqual([
      'EF01MA02>EF02MA02',
    ])
    expect(arestaAtiva(DA_PLATAFORMA[1])).toBe(true)
    expect(arestaAtiva(DA_PLATAFORMA[2])).toBe(false)
    expect(caminhoEntre(DA_PLATAFORMA, 'EF01MA01', 'EF01MA02')).toBeNull()
  })
  it('a escola religa o que a plataforma desligou, desliga o que ela acrescentou e remove o conflito', () => {
    expect(DA_PLATAFORMA.map(a => acoesDaAresta(a))).toEqual([
      ['religar'],
      ['desligar'],
      ['remover'],
      ['religar'],
    ])
  })
  it('acrescentar o que a plataforma desligou pede "Religar"', () => {
    const r = validarAcrescimo({ de: 'EF01MA01', para: 'EF01MA02' }, NOS, DA_PLATAFORMA)
    expect(r.ok).toBe(false)
    expect(r.erro).toMatch(/plataforma desligou/)
    expect(validarAcrescimo({ de: 'EF02MA02', para: 'EF01MA01' }, NOS, DA_PLATAFORMA).erro).toMatch(
      /ciclo com uma correção da plataforma/
    )
    expect(
      mensagemDoErroDoAjuste({ status: 422, detail: { motivo: 'desligada_pela_plataforma' } })
    ).toMatch(/Religar/)
  })
})

describe('na tela da plataforma, a camada editada é a dela', () => {
  const NA_PLATAFORMA = [
    { de: 'EF01MA01', para: 'EF01MA02', estado: 'revisada', camada: 'base' },
    { de: 'EF01MA02', para: 'EF02MA01', estado: 'sugerida', camada: 'desligada_pela_plataforma' },
    { de: 'EF01MA01', para: 'EF02MA02', camada: 'acrescentada_pela_plataforma', motivo: 'x' },
  ]
  it('acrescentada e desligada são as da plataforma, com a legenda dela', () => {
    expect(NA_PLATAFORMA.map(a => estadoDaAresta(a, 'plataforma'))).toEqual([
      'revisada',
      'desligada',
      'acrescentada',
    ])
    expect(NA_PLATAFORMA.map(a => acoesDaAresta(a, 'plataforma'))).toEqual([
      ['desligar'],
      ['religar'],
      ['remover'],
    ])
    expect(LEGENDA_DA_PLATAFORMA.map(l => l.estado)).toEqual([
      'sugerida',
      'revisada',
      'acrescentada',
      'desligada',
    ])
    expect(legendaDaCamada('plataforma')).toBe(LEGENDA_DA_PLATAFORMA)
    expect(legendaDaCamada()).toBe(LEGENDA)
    expect(rotuloDoEstado('acrescentada', 'plataforma')).toBe('acrescentada pela plataforma')
    expect(rotuloDoEstado('acrescentada')).toBe('acrescentada pela escola')
  })
  it('vizinhos e validação usam a camada da plataforma', () => {
    const { depois } = vizinhos(NA_PLATAFORMA, 'EF01MA02', 'plataforma')
    expect(depois.map(d => d.estado)).toEqual(['desligada'])
    expect(
      validarAcrescimo({ de: 'EF01MA02', para: 'EF02MA01' }, NOS, NA_PLATAFORMA, 'plataforma').erro
    ).toBe('Essa ligação existe e está desligada pela plataforma. Use "Religar".')
  })
})

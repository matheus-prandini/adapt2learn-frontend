import { describe, expect, it } from 'vitest'
import {
  AVISO_DE_ESTUDO,
  ESTADOS,
  LEGENDA,
  acoesDaAresta,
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

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  DECISOES,
  GRAFO,
  MOTIVO_MAX,
  buscarPorAno,
  TEXTOS_DO_GRAFO,
  corpoDaResposta,
  decisaoDaTecla,
  mensagemDoErroDoFechamento,
  desenhoDoGrafo,
  filtrarPares,
  layoutDoGrafo,
  marcarExibicao,
  pararNaDecisao,
  indiceDoPar,
  mensagemDoErroDaResposta,
  mensagemDoErroDeFaltante,
  mensagemDoErroDoLote,
  proximoDepoisDeResponder,
  vizinhoNoFiltro,
  ligacoesAceitas,
  ligacoesQueTocam,
  motivoParaEnviar,
  motivoSugerido,
  progresso,
  proximoSemResposta,
  resumoDaRevisao,
  rotuloCurto,
  teclaVale,
  validarFaltante,
} from './revisaoDoGrafo'

// Habilidades e pares sintéticos (códigos no formato BNCC, textos inventados).
const HABS = [
  { codigo: 'EF02MA01', ano: 2, texto: 'Comparar números até centenas.' },
  { codigo: 'EF01MA02', ano: 1, texto: 'Contar de maneira exata.' },
  { codigo: 'EF01MA01', ano: 1, texto: 'Usar números como indicador de quantidade.' },
  { codigo: 'EF03MA01', ano: 3, texto: 'Ler e escrever números até milhar; função do zero.' },
]
const PARES = [
  { par_id: 'p3', de: 'EF02MA01', para: 'EF03MA01' },
  { par_id: 'p1', de: 'EF01MA01', para: 'EF01MA02' },
  { par_id: 'p2', de: 'EF01MA02', para: 'EF02MA01' },
]

describe('decisaoDaTecla', () => {
  it('1, 2 e 3 viram sim, não e talvez; o resto, null', () => {
    expect(['1', '2', '3'].map(decisaoDaTecla)).toEqual(DECISOES)
    expect(decisaoDaTecla(1)).toBe('sim')
    for (const t of ['0', '4', 'a', 'Enter', '', undefined, null]) {
      expect(decisaoDaTecla(t)).toBeNull()
    }
  })
})

describe('teclaVale', () => {
  it('vale fora de campo de texto', () => {
    expect(teclaVale(null)).toBe(true)
    expect(teclaVale({ tagName: 'BUTTON' })).toBe(true)
    expect(teclaVale({ tagName: 'body' })).toBe(true)
  })
  it('não vale no motivo, na busca nem em editor', () => {
    expect(teclaVale({ tagName: 'TEXTAREA' })).toBe(false)
    expect(teclaVale({ tagName: 'input' })).toBe(false)
    expect(teclaVale({ tagName: 'SELECT' })).toBe(false)
    expect(teclaVale({ tagName: 'DIV', isContentEditable: true })).toBe(false)
  })
})

describe('motivoSugerido', () => {
  it('só no talvez', () => {
    expect(motivoSugerido('talvez')).toBe(true)
    expect(motivoSugerido('sim')).toBe(false)
    expect(motivoSugerido('nao')).toBe(false)
    expect(motivoSugerido(undefined)).toBe(false)
  })
})

describe('progresso', () => {
  it('conta só decisões válidas', () => {
    const r = { p1: { decisao: 'sim' }, p2: { decisao: 'outra' }, x: { decisao: 'nao' } }
    expect(progresso(PARES, r)).toEqual({
      respondidas: 1,
      total: 3,
      texto: '1 de 3 respondidas',
    })
  })
  it('aguenta entrada vazia ou estranha', () => {
    expect(progresso(undefined, undefined).texto).toBe('0 de 0 respondidas')
    expect(progresso(PARES, null).respondidas).toBe(0)
    expect(progresso([null, ...PARES], { p1: { decisao: 'nao' } }).total).toBe(4)
  })
})

describe('proximoSemResposta', () => {
  it('anda para frente e dá a volta', () => {
    const r = { p3: { decisao: 'sim' } }
    expect(proximoSemResposta(PARES, r)).toBe(1)
    expect(proximoSemResposta(PARES, r, 1)).toBe(2)
    expect(proximoSemResposta(PARES, r, 2)).toBe(1)
  })
  it('null quando tudo foi respondido ou não há pares', () => {
    const r = { p1: { decisao: 'sim' }, p2: { decisao: 'nao' }, p3: { decisao: 'talvez' } }
    expect(proximoSemResposta(PARES, r, 0)).toBeNull()
    expect(proximoSemResposta([], {})).toBeNull()
    expect(proximoSemResposta(undefined, {})).toBeNull()
  })
  it('o próprio atual conta por último', () => {
    expect(proximoSemResposta(PARES, { p1: { decisao: 'sim' }, p2: { decisao: 'sim' } }, 0)).toBe(0)
  })
})

describe('navegação por par', () => {
  it('indiceDoPar acha ou devolve -1', () => {
    expect(indiceDoPar(PARES, 'p1')).toBe(1)
    expect(indiceDoPar(PARES, 'zz')).toBe(-1)
    expect(indiceDoPar(null, 'p1')).toBe(-1)
  })
  it('depois de responder: próximo sem resposta, dando a volta', () => {
    expect(proximoDepoisDeResponder(PARES, { p1: { decisao: 'sim' } }, 'todas', 'p1')).toBe('p2')
    expect(
      proximoDepoisDeResponder(
        PARES,
        { p2: { decisao: 'sim' }, p3: { decisao: 'nao' } },
        'faltam',
        'p2'
      )
    ).toBe('p1')
    const tudo = { p1: { decisao: 'sim' }, p2: { decisao: 'nao' }, p3: { decisao: 'nao' } }
    expect(proximoDepoisDeResponder(PARES, tudo, 'todas', 'p2')).toBeNull()
  })
  it('no filtro talvez: o próximo talvez depois do atual, sem dar a volta', () => {
    const r = { p3: { decisao: 'talvez' }, p1: { decisao: 'sim' }, p2: { decisao: 'talvez' } }
    expect(proximoDepoisDeResponder(PARES, r, 'talvez', 'p1')).toBe('p2')
    expect(proximoDepoisDeResponder(PARES, r, 'talvez', 'p2')).toBeNull()
  })
  it('vizinho dentro do filtro, nas duas direções', () => {
    const r = { p1: { decisao: 'sim' } }
    expect(vizinhoNoFiltro(PARES, r, 'todas', 'p1', 1)).toBe('p2')
    expect(vizinhoNoFiltro(PARES, r, 'todas', 'p1', -1)).toBe('p3')
    expect(vizinhoNoFiltro(PARES, r, 'faltam', 'p3', 1)).toBe('p2')
    expect(vizinhoNoFiltro(PARES, r, 'faltam', 'p2', 1)).toBeNull()
    expect(vizinhoNoFiltro(PARES, r, 'talvez', 'p3', 1)).toBeNull()
  })
})

describe('corpoDaResposta', () => {
  it('manda o tempo medido, no teto de 1 hora, e o motivo só quando há', () => {
    expect(corpoDaResposta('sim', '  ', 1234)).toEqual({ decisao: 'sim', tempo_ms: 1234 })
    expect(corpoDaResposta('talvez', 'depende', 0)).toEqual({
      decisao: 'talvez',
      motivo: 'depende',
      tempo_ms: 0,
    })
    expect(corpoDaResposta('nao', '', 9_999_999).tempo_ms).toBe(3_600_000)
    expect(corpoDaResposta('nao', '', undefined)).toEqual({ decisao: 'nao' })
    expect(corpoDaResposta('nao', '', 1.5)).toEqual({ decisao: 'nao' })
  })
})

describe('mensagens de erro', () => {
  it('409 de quem viu o grafo e de lote fechado', () => {
    const viu = { status: 409, detail: { motivo: 'viu_o_grafo' } }
    const fechado = { status: 409, detail: { motivo: 'lote_fechado' } }
    expect(mensagemDoErroDoLote(viu)).toMatch(/já abriu o grafo completo/)
    expect(mensagemDoErroDaResposta(viu)).toMatch(/já abriu o grafo completo/)
    expect(mensagemDoErroDaResposta(fechado)).toMatch(/já foi concluída/)
  })
  it('do fechamento, com quantas faltam', () => {
    const faltam = n => ({ status: 409, detail: { motivo: 'faltam_respostas', faltam: n } })
    expect(mensagemDoErroDoFechamento(faltam(3))).toBe('Ainda faltam 3 ligações para responder.')
    expect(mensagemDoErroDoFechamento(faltam(1))).toBe('Ainda falta 1 ligação para responder.')
    expect(mensagemDoErroDoFechamento(faltam(undefined))).toMatch(/Ainda faltam ligações/)
    expect(mensagemDoErroDoFechamento({ detail: { motivo: 'lote_fechado' } })).toMatch(/concluída/)
    expect(mensagemDoErroDoFechamento({ detail: { motivo: 'viu_o_grafo' } })).toMatch(/abriu/)
    expect(mensagemDoErroDoFechamento(new Error('rede'))).toMatch(/Tente de novo/)
  })
  it('do lote, por status', () => {
    expect(mensagemDoErroDoLote({ status: 403 })).toMatch(/não está ligada/)
    expect(mensagemDoErroDoLote({ status: 404 })).toMatch(/não existe/)
    expect(mensagemDoErroDoLote(new Error('rede'))).toMatch(/tente de novo/)
  })
  it('da resposta, por status', () => {
    expect(mensagemDoErroDaResposta({ status: 409 })).toMatch(/Outra aba/)
    expect(mensagemDoErroDaResposta({ status: 404 })).toMatch(/Recarregue/)
    expect(mensagemDoErroDaResposta(undefined)).toMatch(/Tente de novo/)
  })
})

describe('filtrarPares', () => {
  const r = { p3: { decisao: 'talvez' }, p2: { decisao: 'sim' } }
  it('todas devolve a lista na ordem da rota', () => {
    expect(filtrarPares(PARES, r)).toBe(PARES)
    expect(filtrarPares(PARES, r, 'desconhecido')).toBe(PARES)
  })
  it('faltam e talvez mantêm a ordem recebida', () => {
    expect(filtrarPares(PARES, r, 'faltam').map(p => p.par_id)).toEqual(['p1'])
    expect(filtrarPares(PARES, r, 'talvez').map(p => p.par_id)).toEqual(['p3'])
    const todasTalvez = { p1: { decisao: 'talvez' }, p3: { decisao: 'talvez' } }
    expect(filtrarPares(PARES, todasTalvez, 'talvez').map(p => p.par_id)).toEqual(['p3', 'p1'])
  })
  it('lista ausente vira vazia', () => {
    expect(filtrarPares(null, r, 'faltam')).toEqual([])
  })
})

describe('validarFaltante', () => {
  it('aceita ligação nova entre habilidades da lista', () => {
    expect(validarFaltante({ de: 'EF01MA01', para: 'EF03MA01' }, HABS, PARES, [])).toEqual({
      ok: true,
    })
  })
  it('recusa com a mensagem certa, sem dizer resposta de ninguém', () => {
    const casos = [
      [{}, 'Escolha as duas habilidades.'],
      [{ de: 'EF01MA01' }, 'Escolha as duas habilidades.'],
      [{ de: 'EF01MA01', para: 'EF09MA99' }, 'Use só habilidades desta lista.'],
      [{ de: 'EF01MA01', para: 'EF01MA01' }, 'Escolha duas habilidades diferentes.'],
      [{ de: 'EF01MA01', para: 'EF01MA02' }, 'Essa ligação já está na lista. Responda lá.'],
      [{ de: 'EF01MA02', para: 'EF03MA01' }, 'Você já acrescentou esta ligação.'],
    ]
    const faltantes = [{ id: 'f1', de: 'EF01MA02', para: 'EF03MA01' }]
    for (const [entrada, erro] of casos) {
      expect(validarFaltante(entrada, HABS, PARES, faltantes)).toEqual({ ok: false, erro })
    }
  })
  it('a direção conta: B→A não é A→B', () => {
    expect(validarFaltante({ de: 'EF01MA02', para: 'EF01MA01' }, HABS, PARES).ok).toBe(true)
  })
  it('sem argumento nem listas, recusa', () => {
    expect(validarFaltante(undefined, null, null, null).ok).toBe(false)
  })
})

describe('mensagemDoErroDeFaltante', () => {
  it('traduz cada motivo do 422 e cai na genérica', () => {
    expect(mensagemDoErroDeFaltante({ detail: { motivo: 'par_ja_perguntado' } })).toBe(
      'Essa ligação já está na lista. Responda lá.'
    )
    expect(mensagemDoErroDeFaltante({ body: { detail: { motivo: 'faltantes_demais' } } })).toMatch(
      /limite/
    )
    expect(mensagemDoErroDeFaltante({ detail: { motivo: 'outro' } })).toMatch(/Tente de novo/)
    expect(mensagemDoErroDeFaltante(undefined)).toMatch(/Tente de novo/)
  })
})

describe('motivoParaEnviar', () => {
  it('corta as pontas, limita e some quando vazio', () => {
    expect(motivoParaEnviar('  depende do ano  ')).toBe('depende do ano')
    expect(motivoParaEnviar('   ')).toBeUndefined()
    expect(motivoParaEnviar(undefined)).toBeUndefined()
    expect(motivoParaEnviar('x'.repeat(MOTIVO_MAX + 20))).toHaveLength(MOTIVO_MAX)
  })
})

describe('ligacoesAceitas', () => {
  it('só os "sim" do revisor e as faltantes dele', () => {
    const r = { p1: { decisao: 'sim' }, p2: { decisao: 'talvez' }, p3: { decisao: 'nao' } }
    const faltantes = [{ id: 'f1', de: 'EF01MA01', para: 'EF03MA01' }, { id: 'f2' }]
    expect(ligacoesAceitas(PARES, r, faltantes)).toEqual([
      { de: 'EF01MA01', para: 'EF01MA02' },
      { de: 'EF01MA01', para: 'EF03MA01' },
    ])
  })
  it('não copia campo nenhum além de de e para', () => {
    const pares = [{ par_id: 'p1', de: 'A', para: 'B', extra: 'x' }]
    expect(ligacoesAceitas(pares, { p1: { decisao: 'sim' } })).toEqual([{ de: 'A', para: 'B' }])
    expect(ligacoesAceitas(null, null, null)).toEqual([])
  })
})

describe('resumoDaRevisao', () => {
  it('conta só o que o revisor fez', () => {
    const r = { p1: { decisao: 'talvez' }, p2: { decisao: 'sim' }, p3: { decisao: 'talvez' } }
    const faltantes = [{ de: 'EF01MA01', para: 'EF03MA01' }, {}]
    const resumo = resumoDaRevisao(PARES, r, faltantes)
    expect(resumo).toEqual({
      respondidas: 3,
      total: 3,
      talvez: 2,
      acrescentadas: 1,
      completa: true,
    })
    // Nada de acerto, concordância ou comparação.
    expect(Object.keys(resumo).sort()).toEqual(
      ['acrescentadas', 'completa', 'respondidas', 'talvez', 'total'].sort()
    )
  })
  it('incompleta enquanto falta par, e lista vazia nunca está completa', () => {
    expect(resumoDaRevisao(PARES, { p1: { decisao: 'sim' } }).completa).toBe(false)
    expect(resumoDaRevisao([], {}).completa).toBe(false)
    expect(resumoDaRevisao(undefined, undefined, undefined).acrescentadas).toBe(0)
  })
})

describe('ligacoesQueTocam', () => {
  const ligacoes = [
    { de: 'EF01MA01', para: 'EF01MA02' },
    { de: 'EF02MA01', para: 'EF03MA01' },
    { de: 'EF01MA01', para: 'EF01MA02' },
    { de: 'EF01MA02', para: 'EF02MA01' },
    null,
  ]
  it('as que tocam A ou B, sem repetir, na ordem', () => {
    expect(ligacoesQueTocam(ligacoes, 'EF01MA01', 'EF03MA01')).toEqual([
      { de: 'EF01MA01', para: 'EF01MA02' },
      { de: 'EF02MA01', para: 'EF03MA01' },
    ])
  })
  it('sem A nem B, nada', () => {
    expect(ligacoesQueTocam(ligacoes, undefined, undefined)).toEqual([])
    expect(ligacoesQueTocam(null, 'EF01MA01', 'EF01MA02')).toEqual([])
  })
})

describe('buscarPorAno', () => {
  it('sem busca, todas agrupadas por ano e ordenadas por código', () => {
    const grupos = buscarPorAno(HABS)
    expect(grupos.map(g => g.ano)).toEqual([1, 2, 3])
    expect(grupos[0].habilidades.map(h => h.codigo)).toEqual(['EF01MA01', 'EF01MA02'])
  })
  it('casa código e texto sem acento nem caixa', () => {
    expect(buscarPorAno(HABS, 'FUNCAO').flatMap(g => g.habilidades.map(h => h.codigo))).toEqual([
      'EF03MA01',
    ])
    expect(buscarPorAno(HABS, ' ef01ma0').map(g => g.ano)).toEqual([1])
    expect(buscarPorAno(HABS, 'nada disso')).toEqual([])
  })
  it('ignora habilidade sem código ou ano', () => {
    expect(buscarPorAno([{ codigo: 'X' }, { ano: 2 }, null])).toEqual([])
  })
})

describe('relógio do tempo_ms', () => {
  it('começa quando o par aparece e para na primeira decisão', () => {
    let r = marcarExibicao({}, 'p1', 1000)
    const parada = pararNaDecisao(r, 'p1', 4500)
    expect(parada.tempoMs).toBe(3500)
    r = parada.relogio
    expect(r.p1).toEqual({ inicio: 1000, decidido: 3500 })
  })
  it('voltar ao par não reinicia, e a segunda decisão repete o primeiro tempo', () => {
    let r = marcarExibicao({}, 'p1', 1000)
    r = marcarExibicao(r, 'p2', 2000)
    r = marcarExibicao(r, 'p1', 9000)
    expect(r.p1.inicio).toBe(1000)
    r = pararNaDecisao(r, 'p1', 3000).relogio
    r = marcarExibicao(r, 'p1', 20000)
    expect(pararNaDecisao(r, 'p1', 30000).tempoMs).toBe(2000)
  })
  it('não muda o mapa recebido', () => {
    const r = marcarExibicao({}, 'p1', 0)
    const antes = JSON.stringify(r)
    pararNaDecisao(r, 'p1', 10)
    marcarExibicao(r, 'p2', 10)
    expect(JSON.stringify(r)).toBe(antes)
  })
  it('par nunca exibido não manda tempo; relógio que volta não dá negativo', () => {
    expect(pararNaDecisao({}, 'p9', 10).tempoMs).toBeUndefined()
    expect(pararNaDecisao(null, 'p9', 10).relogio).toEqual({})
    expect(marcarExibicao(undefined, undefined, 1)).toEqual({})
    const r = marcarExibicao({}, 'p1', 5000)
    expect(pararNaDecisao(r, 'p1', 4000).tempoMs).toBe(0)
  })
})

describe('layoutDoGrafo', () => {
  it('uma coluna por ano, em ordem de código dentro do ano', () => {
    const { nos, anos, largura, altura } = layoutDoGrafo(HABS)
    expect(anos).toEqual([1, 2, 3])
    const pos = Object.fromEntries(nos.map(n => [n.codigo, n]))
    expect(pos.EF01MA01.x).toBe(pos.EF01MA02.x)
    expect(pos.EF01MA01.y).toBeLessThan(pos.EF01MA02.y)
    expect(pos.EF02MA01.x - pos.EF01MA01.x).toBe(GRAFO.coluna)
    expect(pos.EF03MA01.x - pos.EF02MA01.x).toBe(GRAFO.coluna)
    expect(largura).toBe(GRAFO.margem * 2 + 2 * GRAFO.coluna + GRAFO.raio * 2)
    expect(altura).toBe(GRAFO.margem * 2 + GRAFO.linha + GRAFO.raio * 2)
    for (const n of nos) {
      expect(n.x + GRAFO.raio).toBeLessThanOrEqual(largura)
      expect(n.y + GRAFO.raio).toBeLessThanOrEqual(altura)
    }
  })
  it('não depende da ordem de entrada', () => {
    expect(layoutDoGrafo([...HABS].reverse())).toEqual(layoutDoGrafo(HABS))
  })
  it('vazio ou inválido não quebra', () => {
    const vazio = layoutDoGrafo(undefined)
    expect(vazio.nos).toEqual([])
    expect(vazio.largura).toBe(GRAFO.margem * 2 + GRAFO.raio * 2)
    expect(layoutDoGrafo([{ codigo: 'A', ano: 'x' }, { ano: 1 }]).nos).toEqual([])
  })
})

describe('desenhoDoGrafo', () => {
  it('sem resposta, não há aresta entre A e B: só os dois nós em destaque', () => {
    const d = desenhoDoGrafo(HABS, [], 'EF01MA01', 'EF01MA02')
    expect(d.arestas).toEqual([])
    const papeis = Object.fromEntries(d.nos.map(n => [n.codigo, n.papel]))
    expect(papeis).toEqual({
      EF01MA01: 'A',
      EF01MA02: 'B',
      EF02MA01: null,
      EF03MA01: null,
    })
  })
  it('desenha só as aceitas, sem repetir e sem código fora do lote', () => {
    const r = { p1: { decisao: 'talvez' }, p2: { decisao: 'sim' }, p3: { decisao: 'nao' } }
    const aceitas = [
      ...ligacoesAceitas(PARES, r),
      { de: 'EF01MA02', para: 'EF02MA01' },
      { de: 'EF01MA01', para: 'EF09MA99' },
    ]
    const d = desenhoDoGrafo(HABS, aceitas, 'EF02MA01', 'EF03MA01')
    expect(d.arestas).toEqual([{ de: 'EF01MA02', para: 'EF02MA01' }])
    expect(d.arestas.some(l => l.de === 'EF02MA01' && l.para === 'EF03MA01')).toBe(false)
  })
  it('a aresta A→B só aparece depois de o revisor dizer sim', () => {
    const r = { p3: { decisao: 'sim' } }
    const d = desenhoDoGrafo(HABS, ligacoesAceitas(PARES, r), 'EF02MA01', 'EF03MA01')
    expect(d.arestas).toEqual([{ de: 'EF02MA01', para: 'EF03MA01' }])
  })
  it('nenhum texto do grafo conta respostas', () => {
    for (const texto of Object.values(TEXTOS_DO_GRAFO)) expect(texto).not.toMatch(/\d/)
  })
})

describe('rotuloCurto', () => {
  it('encurta código de Matemática do EF; o resto passa igual', () => {
    expect(rotuloCurto('EF03MA01')).toBe('03.01')
    expect(rotuloCurto('EF15LP01')).toBe('EF15LP01')
    expect(rotuloCurto(undefined)).toBe('')
  })
})

describe('cegamento', () => {
  it.each([
    './revisaoDoGrafo.js',
    '../pages/teacher/RevisaoDoGrafo.jsx',
    '../pages/teacher/CartoesDaRevisaoDoGrafo.jsx',
    '../api/grafoBnccRevisaoApi.js',
  ])('%s não lê origem, controle nem resposta de outro revisor', arquivo => {
    const fonte = readFileSync(new URL(arquivo, import.meta.url), 'utf8')
    const codigo = fonte.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')
    for (const proibido of [
      'origem',
      'justificativa',
      'controle',
      'outros_revisores',
      'concordancia',
      'acerto',
    ]) {
      expect(codigo).not.toMatch(new RegExp(proibido, 'i'))
    }
  })
})

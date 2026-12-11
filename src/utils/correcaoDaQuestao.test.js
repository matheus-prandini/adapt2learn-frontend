import { describe, it, expect } from 'vitest'
import {
  normalizarNumero,
  ehNumero,
  rascunhoDoExemplo,
  validarRascunho,
  primeiroCampoComErro,
  corpoDaCorrecao,
  mudou,
  mensagemDoErro,
  formulaLegivel,
} from './correcaoDaQuestao'

// Questões sintéticas: nenhum dado de aluno.
const exemplo = {
  id: 'q-sintetica-1',
  question: 'Uma caixa tem 3 fileiras de 4 lápis. Quantos lápis há?',
  math_reasoning: '3 vezes 4',
  math_formula: { operacao: '3 * 4' },
  math_solution: '12',
  alternatives: ['10', '12', '14', '7'],
}

describe('normalizarNumero: a mesma régua do backend', () => {
  it('aceita inteiro, negativo e decimal com vírgula ou ponto', () => {
    expect(normalizarNumero('12')).toBe('12')
    expect(normalizarNumero(' -3 ')).toBe('-3')
    expect(normalizarNumero('- 3')).toBe('-3')
    expect(normalizarNumero('3,5')).toBe('3.5')
    expect(normalizarNumero('3.5')).toBe('3.5')
  })
  it('com vírgula, o ponto é separador de milhar', () => {
    expect(normalizarNumero('1.012,50')).toBe('1012.50')
  })
  it('recusa texto, vazio, sinal de mais e mais de uma vírgula', () => {
    for (const v of ['doze', '', '   ', '+3', '1,2,3', '3 cm', '1/2', null, undefined]) {
      expect(ehNumero(v)).toBe(false)
    }
  })
})

describe('rascunhoDoExemplo', () => {
  it('marca como correta a alternativa igual a math_solution', () => {
    const r = rascunhoDoExemplo(exemplo)
    expect(r.correta).toBe(1)
    expect(r.enunciado).toBe(exemplo.question)
    expect(r.alternativas).toEqual(['10', '12', '14', '7'])
    expect(r.explicacao).toBe('3 vezes 4')
  })
  it('casa pelo valor quando a grafia difere ("12" e "12,0")', () => {
    expect(rascunhoDoExemplo({ ...exemplo, math_solution: '12,0' }).correta).toBe(1)
  })
  it('sem solução igual, nenhuma vem marcada', () => {
    expect(rascunhoDoExemplo({ ...exemplo, math_solution: '99' }).correta).toBe(-1)
  })
  it('converte alternativa numérica para texto e aguenta exemplo vazio', () => {
    expect(rascunhoDoExemplo({ alternatives: [1, 2.5] }).alternativas).toEqual(['1', '2.5'])
    expect(rascunhoDoExemplo(null)).toEqual({
      enunciado: '',
      alternativas: ['', ''],
      correta: -1,
      explicacao: '',
    })
  })
})

describe('validarRascunho', () => {
  const base = rascunhoDoExemplo(exemplo)
  it('aceita a questão como veio', () => {
    expect(validarRascunho(base).ok).toBe(true)
  })
  it('recusa alternativa em texto (o jogo a esconderia sem erro)', () => {
    const { ok, erros } = validarRascunho({ ...base, alternativas: ['10', 'doze', '14', '7'] })
    expect(ok).toBe(false)
    expect(erros.alternativas[1]).toMatch(/só número/)
    expect(primeiroCampoComErro(erros)).toBe('alternativa-1')
  })
  it('recusa repetida pelo valor e aponta qual é a igual', () => {
    const { erros } = validarRascunho({ ...base, alternativas: ['10', '12', '12,0', '7'] })
    expect(erros.alternativas[2]).toBe('Igual à alternativa 2.')
  })
  it('exige enunciado e uma correta', () => {
    const { erros } = validarRascunho({ ...base, enunciado: '  ', correta: -1 })
    expect(erros.enunciado).toBeTruthy()
    expect(erros.correta).toBeTruthy()
    expect(primeiroCampoComErro(erros)).toBe('enunciado')
    expect(primeiroCampoComErro(validarRascunho({ ...base, correta: 9 }).erros)).toBe('correta-0')
  })
  it('alternativa vazia é erro', () => {
    expect(
      validarRascunho({ ...base, alternativas: ['10', '', '14', '7'] }).erros.alternativas[1]
    ).toBe('Preencha esta alternativa.')
  })
})

describe('corpoDaCorrecao e mudou', () => {
  it('manda o corpo no formato do contrato, sem tirar nem pôr alternativa', () => {
    const r = { ...rascunhoDoExemplo(exemplo), alternativas: [' 10 ', '12', '14', '3,5'] }
    expect(corpoDaCorrecao(r)).toEqual({
      question: exemplo.question,
      alternatives: ['10', '12', '14', '3,5'],
      correta: 1,
      math_reasoning: '3 vezes 4',
    })
  })
  it('detecta mudança, e espaço nas pontas não conta', () => {
    const r = rascunhoDoExemplo(exemplo)
    expect(mudou(r, { ...r, enunciado: `${r.enunciado}  ` })).toBe(false)
    expect(mudou(r, { ...r, correta: 0 })).toBe(true)
  })
})

describe('mensagemDoErro', () => {
  it('409 mostra o motivo do backend; sem motivo, explica o estudo', () => {
    expect(
      mensagemDoErro({ status: 409, detail: 'Esta questão faz parte de um estudo em andamento.' })
    ).toBe('Esta questão faz parte de um estudo em andamento.')
    expect(mensagemDoErro({ status: 409, message: 'x' })).toMatch(/estudo/)
  })
  it('422 com detail em texto mostra o motivo do backend', () => {
    expect(mensagemDoErro({ status: 422, detail: 'A alternativa 2 não é um número.' })).toBe(
      'A alternativa 2 não é um número.'
    )
  })
  it('422 padrão do FastAPI (lista) vira frase', () => {
    expect(mensagemDoErro({ status: 422, detail: [{ msg: 'Field required' }] })).toBe(
      'A questão foi recusada: Field required'
    )
  })
  it('outros erros usam a mensagem, ou uma genérica', () => {
    expect(mensagemDoErro({ status: 403 })).toMatch(/permissão/)
    expect(mensagemDoErro({ status: 404 })).toMatch(/não existe/)
    expect(mensagemDoErro({ status: 500, message: 'Servidor fora' })).toBe('Servidor fora')
    expect(mensagemDoErro(null)).toMatch(/Não foi possível/)
  })
})

describe('formulaLegivel: nada de JSON cru', () => {
  it('texto, objeto, lista e vazio', () => {
    expect(formulaLegivel(' a = b * c ')).toBe('a = b * c')
    expect(formulaLegivel({ operacao: '3 * 4', resultado: 12 })).toBe(
      'operacao: 3 * 4\nresultado: 12'
    )
    expect(formulaLegivel(['x = 2', '', { y: 3 }])).toBe('x = 2\ny: 3')
    expect(formulaLegivel(null)).toBe('')
    expect(formulaLegivel({})).toBe('')
  })
})

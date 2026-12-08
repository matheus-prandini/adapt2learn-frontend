import { describe, expect, it } from 'vitest'
import {
  codigoParaProjetar,
  nomeDeTurmaValido,
  ordemDasTurmas,
  situacaoDoCodigo,
} from './codigoDaTurma'

describe('codigoParaProjetar', () => {
  it('separa em dois grupos de três, mantendo o zero à esquerda', () => {
    expect(codigoParaProjetar('048213')).toBe('048 213')
    expect(codigoParaProjetar('000000')).toBe('000 000')
  })
  it.each([null, undefined, '', '48213', '0482130', '04a213', 482130])(
    'código inválido vira travessão: %j',
    c => {
      expect(codigoParaProjetar(c)).toBe('—')
    }
  )
})

describe('situacaoDoCodigo', () => {
  const agora = new Date('2026-12-08T15:00:00Z')
  it('sem código pede um novo', () => {
    expect(situacaoDoCodigo(null, null, agora).tipo).toBe('sem-codigo')
  })
  it('válido mostra a data em horário de Brasília', () => {
    expect(situacaoDoCodigo('048213', '2027-01-07T02:00:00Z', agora)).toEqual({
      tipo: 'valido',
      texto: 'Vale até 06/01/2027.',
    })
  })
  it('a três dias ou menos, avisa que vence logo', () => {
    expect(situacaoDoCodigo('048213', '2026-12-11T15:00:00Z', agora)).toEqual({
      tipo: 'vence-logo',
      texto: 'Vence logo: vale até 11/12/2026.',
    })
    expect(situacaoDoCodigo('048213', '2026-12-11T15:00:01Z', agora).tipo).toBe('valido')
  })
  it('vencido pede código novo', () => {
    expect(situacaoDoCodigo('048213', '2026-12-08T15:00:00Z', agora)).toEqual({
      tipo: 'expirado',
      texto: 'Expirou em 08/12/2026. Gere um código novo.',
    })
  })
  it('código sem validade legível conta como ativo', () => {
    expect(situacaoDoCodigo('048213', 'amanhã', agora).tipo).toBe('valido')
  })
})

describe('nomeDeTurmaValido', () => {
  it.each([
    ['7º A', true],
    ['  7º A  ', true],
    ['', false],
    ['   ', false],
    ['x'.repeat(80), true],
    ['x'.repeat(81), false],
    [null, false],
  ])('%j → %s', (nome, ok) => {
    expect(nomeDeTurmaValido(nome)).toBe(ok)
  })
})

describe('ordemDasTurmas', () => {
  it('ativas primeiro, depois nome em ordem natural, sem mexer na lista original', () => {
    const lista = [
      { nome: '9º A', ativa: true },
      { nome: 'Antiga', ativa: false },
      { nome: '10º A', ativa: true },
      { nome: '6º B', ativa: true },
    ]
    expect(ordemDasTurmas(lista).map(t => t.nome)).toEqual(['6º B', '9º A', '10º A', 'Antiga'])
    expect(lista[0].nome).toBe('9º A')
  })
})

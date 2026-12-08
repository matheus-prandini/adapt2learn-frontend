import { describe, expect, it } from 'vitest'
import contrato from '../../contrato/openapi.json'
import {
  mensagemDaPromocao,
  ordemDaEquipe,
  podePromover,
  rotuloDoEstado,
  rotuloDoPapel,
} from './equipeDaEscola'

describe('rotuloDoPapel', () => {
  it.each([
    ['teacher', 'Professor(a)'],
    ['teacher_pending', 'Professor(a) pendente'],
    ['school_admin', 'Coordenação'],
    ['admin', 'Administração'],
    ['outro', 'outro'],
    ['', '—'],
    [null, '—'],
  ])('%j → %j', (papel, rotulo) => {
    expect(rotuloDoPapel(papel)).toBe(rotulo)
  })
})

describe('rotuloDoEstado', () => {
  it('cobre os dois estados do contrato', () => {
    const doContrato = contrato.components.schemas.MembroDaEquipe.properties.estado.enum
    expect(doContrato).toEqual(['pendente', 'ativo'])
    expect(rotuloDoEstado('pendente')).toBe('Esperando aprovação')
    expect(rotuloDoEstado('ativo')).toBe('Ativo')
  })
})

describe('podePromover', () => {
  it('só professor ativo', () => {
    expect(podePromover({ papel: 'teacher', estado: 'ativo' })).toBe(true)
    expect(podePromover({ papel: 'teacher_pending', estado: 'pendente' })).toBe(false)
    expect(podePromover({ papel: 'teacher', estado: 'pendente' })).toBe(false)
    expect(podePromover({ papel: 'school_admin', estado: 'ativo' })).toBe(false)
    expect(podePromover({ papel: 'admin', estado: 'ativo' })).toBe(false)
    expect(podePromover(null)).toBe(false)
  })
})

describe('ordemDaEquipe', () => {
  it('coordenação, administração, professores, pendentes; nome em ordem pt-BR', () => {
    const m = (nome, papel) => ({ uid: nome, nome, papel })
    const ordem = ordemDaEquipe([
      m('Bia', 'teacher_pending'),
      m('Ana', 'teacher'),
      m('Zé', 'school_admin'),
      m('Ávila', 'teacher'),
      m('Caio', 'admin'),
    ]).map(x => x.nome)
    expect(ordem).toEqual(['Zé', 'Caio', 'Ana', 'Ávila', 'Bia'])
  })
  it('não altera a lista original', () => {
    const lista = [
      { nome: 'B', papel: 'teacher' },
      { nome: 'A', papel: 'teacher' },
    ]
    ordemDaEquipe(lista)
    expect(lista[0].nome).toBe('B')
  })
})

describe('mensagemDaPromocao', () => {
  it.each([
    [{ status: 403 }, 'Só o administrador da plataforma promove a coordenação.'],
    [{ status: 404 }, 'Conta não encontrada.'],
    [{ status: 422 }, 'Escreva um motivo de 3 a 500 caracteres.'],
    [{ status: 500, message: 'Erro no servidor.' }, 'Erro no servidor.'],
    [null, 'Não foi possível promover.'],
  ])('%j', (erro, msg) => {
    expect(mensagemDaPromocao(erro)).toBe(msg)
  })
})

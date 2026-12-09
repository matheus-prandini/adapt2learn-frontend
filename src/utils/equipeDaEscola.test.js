import { describe, expect, it } from 'vitest'
import contrato from '../../contrato/openapi.json'
import {
  coordenacaoVeEquipe,
  mensagemDaPromocao,
  ordemAlfabetica,
  quantosPendentes,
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

describe('coordenacaoVeEquipe (front #111)', () => {
  it('só school_admin; professor, aluno e admin não', () => {
    expect(coordenacaoVeEquipe({ role: 'school_admin' })).toBe(true)
    for (const role of ['teacher', 'student', 'admin', 'teacher_pending', undefined]) {
      expect(coordenacaoVeEquipe({ role })).toBe(false)
    }
    expect(coordenacaoVeEquipe(null)).toBe(false)
  })
})

describe('ordemAlfabetica (front #111)', () => {
  it('pt-BR, sem caixa nem acento; sem nome no fim; não muda a lista', () => {
    const lista = [{ nome: 'bruno' }, { nome: null }, { nome: 'Álvaro' }, { nome: 'Carla' }]
    expect(ordemAlfabetica(lista).map(c => c.nome)).toEqual(['Álvaro', 'bruno', 'Carla', null])
    expect(lista[0].nome).toBe('bruno')
  })
})

describe('quantosPendentes (front #111)', () => {
  it('conta só pendente', () => {
    expect(
      quantosPendentes([{ estado: 'pendente' }, { estado: 'ativo' }, { estado: 'pendente' }])
    ).toBe(2)
    expect(quantosPendentes([])).toBe(0)
    expect(quantosPendentes(null)).toBe(0)
  })
  it('o schema ColegaDaEquipe do contrato não tem e-mail nem uid', () => {
    const props = Object.keys(contrato.components.schemas.ColegaDaEquipe.properties)
    expect(props.sort()).toEqual(['estado', 'name', 'papel'])
  })
})

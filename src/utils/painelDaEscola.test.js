import { describe, expect, it } from 'vitest'
import { recursoLigado } from './recursos'
import {
  AVISO_DE_LEITURA_CORTADA,
  RECURSO,
  deTantos,
  linhaDaTurma,
  mensagemDoPainel,
  minutosLegiveis,
  resumoDoPainel,
  veUsoDaEscola,
} from './painelDaEscola'

// Dado sintético: turmas e números inventados, sem aluno nenhum (a rota é só agregada).
const turma = (extra = {}) => ({
  class_id: 't1',
  nome: '7º ano B',
  alunos: 10,
  ativos_7_dias: 6,
  ativos_28_dias: 9,
  minutos_na_semana: 75,
  bateram_a_meta: 3,
  semana: { acertos: 14, tentativas: 20 },
  semana_anterior: { acertos: 10, tentativas: 20 },
  com_trava: 2,
  ...extra,
})

const painel = (extra = {}) => ({
  janela_em_dias: 7,
  janela_longa_em_dias: 28,
  erros_seguidos_para_destaque: 3,
  turmas: [turma(), turma({ class_id: 't2', nome: '8º ano A', ativos_7_dias: 0 })],
  total: {
    alunos_cadastrados: 25,
    ativos_7_dias: 6,
    ativos_28_dias: 12,
    turmas_sem_uso_na_semana: [{ class_id: 't2', nome: '8º ano A' }],
  },
  leitura_cortada: false,
  meta_semanal_minutos: 60,
  semana_desde: '2026-12-07T03:00:00Z',
  ...extra,
})

describe('quem vê a seção', () => {
  const ligado = { recursos_ligados: [RECURSO] }
  it('coordenação com o recurso ligado', () => {
    expect(veUsoDaEscola({ role: 'school_admin', ...ligado }, recursoLigado)).toBe(true)
    expect(veUsoDaEscola({ role: 'teacher', platform_admin: true, ...ligado }, recursoLigado)).toBe(
      true
    )
  })
  it('professor não vê', () => {
    expect(veUsoDaEscola({ role: 'teacher', ...ligado }, recursoLigado)).toBe(false)
  })
  it('recurso desligado: some, até para a coordenação', () => {
    expect(veUsoDaEscola({ role: 'school_admin', recursos_ligados: [] }, recursoLigado)).toBe(false)
    expect(veUsoDaEscola({ role: 'school_admin' }, recursoLigado)).toBe(false)
    expect(veUsoDaEscola(null, recursoLigado)).toBe(false)
  })
})

describe('textos', () => {
  it('deTantos com e sem base', () => {
    expect(deTantos(3, 10)).toBe('3 de 10 (30%)')
    expect(deTantos(0, 0)).toBe('0 de 0')
    expect(deTantos(undefined, 4)).toBe('0 de 4 (0%)')
  })
  it('minutos legíveis', () => {
    expect(minutosLegiveis(0)).toBe('0 min')
    expect(minutosLegiveis(45)).toBe('45 min')
    expect(minutosLegiveis(65)).toBe('1 h 05 min')
    expect(minutosLegiveis(null)).toBe('0 min')
  })
})

describe('linha da turma', () => {
  it('monta os textos e a seta de subiu', () => {
    const l = linhaDaTurma(turma(), true)
    expect(l).toMatchObject({
      classId: 't1',
      nome: '7º ano B',
      ativos7: '6 de 10 (60%)',
      ativos28: '9 de 10 (90%)',
      minutos: '1 h 15 min',
      meta: '3 de 10 (30%)',
      acerto: '14 de 20 (70%)',
      comTrava: 2,
      semUso: false,
    })
    expect(l.tendencia).toMatchObject({ direcao: 'subiu', pontos: 20 })
  })
  it('seta de caiu e sem base', () => {
    const caiu = linhaDaTurma(
      turma({
        semana: { acertos: 5, tentativas: 20 },
        semana_anterior: { acertos: 15, tentativas: 20 },
      }),
      true
    )
    expect(caiu.tendencia.direcao).toBe('caiu')
    const pouca = linhaDaTurma(turma({ semana_anterior: { acertos: 1, tentativas: 2 } }), true)
    expect(pouca.tendencia.direcao).toBe('sem-base')
  })
  it('turma sem uso: sem acerto, sem seta, marcada', () => {
    const l = linhaDaTurma(
      turma({
        ativos_7_dias: 0,
        minutos_na_semana: 0,
        semana: { acertos: 0, tentativas: 0 },
        com_trava: 0,
      }),
      true
    )
    expect(l.semUso).toBe(true)
    expect(l.acerto).toBe('—')
    expect(l.tendencia).toBeNull()
  })
  it('meta ausente: null, mesmo que venha número', () => {
    expect(linhaDaTurma(turma({ bateram_a_meta: null }), false).meta).toBeNull()
    expect(linhaDaTurma(turma(), false).meta).toBeNull()
  })
  it('linha estranha não derruba', () => {
    expect(linhaDaTurma({}, true)).toMatchObject({
      nome: 'Turma sem nome',
      alunos: 0,
      acerto: '—',
      semUso: true,
      meta: null,
    })
  })
})

describe('resumo do painel', () => {
  it('total e turmas sem uso primeiro', () => {
    const r = resumoDoPainel(painel())
    expect(r.turmas.map(t => t.classId)).toEqual(['t2', 't1'])
    expect(r).toMatchObject({
      comMeta: true,
      metaMinutos: 60,
      cadastrados: 25,
      ativos7: '6 de 25 (24%)',
      ativos28: '12 de 25 (48%)',
      turmasSemUso: ['8º ano A'],
      leituraCortada: false,
    })
  })
  it('escola sem meta', () => {
    const r = resumoDoPainel(
      painel({
        meta_semanal_minutos: null,
        turmas: [turma({ bateram_a_meta: null })],
      })
    )
    expect(r.comMeta).toBe(false)
    expect(r.metaMinutos).toBeNull()
    expect(r.turmas[0].meta).toBeNull()
  })
  it('leitura cortada liga o aviso', () => {
    expect(resumoDoPainel(painel({ leitura_cortada: true })).leituraCortada).toBe(true)
    expect(AVISO_DE_LEITURA_CORTADA).toMatch(/incompletos/)
  })
  it('resposta vazia ou estranha', () => {
    expect(resumoDoPainel(null)).toMatchObject({
      turmas: [],
      cadastrados: 0,
      ativos7: '0 de 0',
      turmasSemUso: [],
      leituraCortada: false,
    })
  })
})

describe('erro da leitura', () => {
  it('404 (recurso desligado) some, 403 explica, o resto mostra a mensagem', () => {
    expect(mensagemDoPainel({ status: 404 })).toBeNull()
    expect(mensagemDoPainel({ status: 403 })).toMatch(/coordenação/)
    expect(mensagemDoPainel({ status: 500, message: 'fora' })).toBe('fora')
    expect(mensagemDoPainel(undefined)).toMatch(/Não foi possível/)
  })
})

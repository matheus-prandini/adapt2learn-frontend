import { describe, it, expect } from 'vitest'
import {
  MINIMO_PARA_COMPARAR,
  tendencia,
  ultimasDuas,
  naSemana,
  tendenciasDoPainel,
  rotuloDaSemana,
  inicioDaSemana,
  quandoLegivel,
  faixaDoAcerto,
  serieDaHabilidade,
  ordemDasHabilidades,
  totaisDaFicha,
  estadoDaFicha,
  caminhoDaFicha,
} from './evolucaoDoAluno'

// Dados sintéticos: nenhum nome nem identificador real.
const c = (acertos, tentativas) => ({ acertos, tentativas })

describe('tendencia', () => {
  it('subiu e caiu, com o texto que o leitor de tela lê', () => {
    expect(tendencia(c(8, 10), c(5, 10))).toEqual({
      direcao: 'subiu',
      pontos: 30,
      texto: 'subiu 30 pontos desde a semana anterior',
    })
    expect(tendencia(c(4, 10), c(6, 10)).direcao).toBe('caiu')
    expect(tendencia(c(4, 10), c(6, 10)).texto).toBe('caiu 20 pontos desde a semana anterior')
  })
  it('diferença pequena é estável', () => {
    expect(tendencia(c(7, 10), c(14, 20)).direcao).toBe('estavel')
    expect(tendencia(c(73, 100), c(70, 100)).direcao).toBe('estavel')
  })
  it('pouca amostra em qualquer uma das semanas não inventa tendência', () => {
    const pouco = MINIMO_PARA_COMPARAR - 1
    expect(tendencia(c(pouco, pouco), c(0, 10)).direcao).toBe('sem-base')
    expect(tendencia(c(10, 10), c(0, pouco)).direcao).toBe('sem-base')
    expect(tendencia(c(10, 10), c(0, 0)).direcao).toBe('sem-base')
    expect(tendencia(c(10, 10), null).direcao).toBe('sem-base')
  })
  it('sem tentativa na semana atual, nada a mostrar', () => {
    expect(tendencia(c(0, 0), c(5, 10))).toBeNull()
    expect(tendencia(null, null)).toBeNull()
  })
})

describe('evolução do painel', () => {
  const evolucao = [
    { tentativas: 10, acertos: 5, habilidades: [{ skill: 'EF06MA01', ...c(5, 10) }] },
    {
      tentativas: 20,
      acertos: 16,
      habilidades: [
        { skill: 'EF06MA01', ...c(9, 10) },
        { skill: 'EF06MA02', ...c(7, 10) },
      ],
    },
  ]
  it('ultimasDuas e naSemana', () => {
    expect(ultimasDuas(evolucao).atual).toBe(evolucao[1])
    expect(ultimasDuas([evolucao[0]])).toEqual({ atual: evolucao[0], anterior: null })
    expect(ultimasDuas(undefined)).toEqual({ atual: null, anterior: null })
    expect(naSemana(evolucao[0], 'EF06MA02')).toEqual(c(0, 0))
  })
  it('turma e habilidade, com base só onde há amostra', () => {
    const t = tendenciasDoPainel(evolucao)
    expect(t.turma.direcao).toBe('subiu')
    expect(t.porHabilidade('EF06MA01').direcao).toBe('subiu')
    expect(t.porHabilidade('EF06MA02').direcao).toBe('sem-base')
    expect(t.porHabilidade('EF06MA99')).toBeNull()
  })
  it('sem evolução (backend antigo), sem seta', () => {
    const t = tendenciasDoPainel([])
    expect(t.turma).toBeNull()
    expect(t.porHabilidade('EF06MA01')).toBeNull()
  })
})

describe('rótulos de data, no horário de Brasília', () => {
  it('semana móvel com fim exclusivo', () => {
    expect(rotuloDaSemana('2026-11-28T03:00:00Z', '2026-12-05T03:00:00Z')).toBe('28/11 a 04/12')
    expect(rotuloDaSemana('2026-11-28T03:00:00Z', null)).toBe('desde 28/11')
    expect(rotuloDaSemana(null, null)).toBe('semana')
    expect(inicioDaSemana('2026-11-28T03:00:00Z')).toBe('28/11')
    expect(inicioDaSemana('lixo')).toBe('—')
  })
  it('quandoLegivel', () => {
    expect(quandoLegivel('2026-12-05T17:32:00Z')).toBe('05/12, 14:32')
    expect(quandoLegivel(null)).toBe('—')
  })
})

describe('ficha', () => {
  const semanas = [
    {
      desde: '2026-11-21T03:00:00Z',
      ate: '2026-11-28T03:00:00Z',
      ...c(0, 0),
      tempoRespondendoMs: 0,
      habilidades: [],
    },
    {
      desde: '2026-11-28T03:00:00Z',
      ate: '2026-12-05T03:00:00Z',
      ...c(6, 8),
      tempoRespondendoMs: 120000,
      habilidades: [{ skill: 'EF06MA01', ...c(6, 8) }],
    },
  ]
  it('faixaDoAcerto', () => {
    expect([null, 0, 49, 50, 74, 75, 100].map(faixaDoAcerto)).toEqual([
      'vazio',
      'baixo',
      'baixo',
      'medio',
      'medio',
      'alto',
      'alto',
    ])
  })
  it('serieDaHabilidade marca a semana sem jogo como vazia', () => {
    const s = serieDaHabilidade(semanas, 'EF06MA01')
    expect(s.map(x => x.faixa)).toEqual(['vazio', 'alto'])
    expect(s[1]).toMatchObject({
      acertos: 6,
      tentativas: 8,
      percentual: 75,
      rotulo: '28/11 a 04/12',
    })
  })
  it('ordemDasHabilidades: travada, depois menor acerto, sem tentativa no fim', () => {
    const hs = [
      { skill: 'A', ...c(9, 10) },
      { skill: 'B', ...c(2, 10) },
      { skill: 'C', ...c(0, 0) },
      { skill: 'D', ...c(8, 10) },
    ]
    expect(ordemDasHabilidades(hs, [{ skill: 'D' }]).map(h => h.skill)).toEqual([
      'D',
      'B',
      'A',
      'C',
    ])
  })
  it('totaisDaFicha', () => {
    expect(totaisDaFicha(semanas)).toEqual({
      acertos: 6,
      tentativas: 8,
      tempoRespondendoMs: 120000,
      semanasComJogo: 1,
      percentual: 75,
    })
  })
  it('estadoDaFicha', () => {
    expect(estadoDaFicha({ carregando: true })).toBe('carregando')
    expect(estadoDaFicha({ erro: { status: 404 } })).toBe('nao-encontrado')
    expect(estadoDaFicha({ erro: { status: 403 } })).toBe('sem-acesso')
    expect(estadoDaFicha({ erro: { status: 500 } })).toBe('erro')
    expect(estadoDaFicha({ ficha: { semanas: [semanas[0]] } })).toBe('nunca-jogou')
    expect(estadoDaFicha({ ficha: { semanas } })).toBe('ok')
  })
  it('caminhoDaFicha escapa os identificadores', () => {
    expect(caminhoDaFicha('turma 1', 'a/b')).toBe('/turma/turma%201/aluno/a%2Fb')
  })
})

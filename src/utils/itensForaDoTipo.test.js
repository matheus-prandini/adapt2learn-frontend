import { avisoDosItensForaDoTipo } from './itensForaDoTipo'

const base = {
  game_id: 'JogoSintetico01',
  discipline: 'Matemática',
  subarea: 'Frações',
  alternativas_aceitas: ['numerica'],
  total: 10,
  servem: 7,
  fora_do_tipo: 3,
  por_tipo: { numerica: 7, texto: 3, sem_tipo: 0 },
  corta: true,
  teto_atingido: false,
}

describe('avisoDosItensForaDoTipo (#184)', () => {
  test('N > 0: diz quantos e o que fazer', () => {
    expect(avisoDosItensForaDoTipo(base)).toBe(
      '3 itens desta subárea não servem a este jogo (tipo de alternativa). ' +
        'O aluno não recebe esses itens aqui: envie outro documento ou escolha outro jogo.'
    )
  })

  test('singular com 1', () => {
    expect(avisoDosItensForaDoTipo({ ...base, fora_do_tipo: 1 })).toMatch(
      /^1 item desta subárea não serve a este jogo/
    )
  })

  test('teto atingido: a contagem é um piso', () => {
    expect(avisoDosItensForaDoTipo({ ...base, teto_atingido: true })).toMatch(/^Pelo menos 3 itens/)
  })

  test('0, ausente, negativo, fracionário ou texto: nada', () => {
    expect(avisoDosItensForaDoTipo({ ...base, fora_do_tipo: 0 })).toBeNull()
    const { fora_do_tipo: _, ...semCampo } = base
    expect(avisoDosItensForaDoTipo(semCampo)).toBeNull()
    expect(avisoDosItensForaDoTipo({ ...base, fora_do_tipo: -2 })).toBeNull()
    expect(avisoDosItensForaDoTipo({ ...base, fora_do_tipo: 1.5 })).toBeNull()
    expect(avisoDosItensForaDoTipo({ ...base, fora_do_tipo: '3' })).toBeNull()
  })

  test('escola com estudo (corta false) ou sem o campo: nada', () => {
    expect(avisoDosItensForaDoTipo({ ...base, corta: false })).toBeNull()
    const { corta: _, ...semCorta } = base
    expect(avisoDosItensForaDoTipo(semCorta)).toBeNull()
  })

  test('sem resposta: nada', () => {
    expect(avisoDosItensForaDoTipo(null)).toBeNull()
    expect(avisoDosItensForaDoTipo(undefined)).toBeNull()
    expect(avisoDosItensForaDoTipo('erro')).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import { descreverGerador, linhaDoGerador } from './geradorDoDocumento'

describe('descreverGerador (adapt2learn#285)', () => {
  it('documento antigo ou em processamento, sem os campos, mostra "—"', () => {
    expect(descreverGerador({})).toEqual({ rotulo: '—', motivo: null })
    expect(descreverGerador(undefined)).toEqual({ rotulo: '—', motivo: null })
    expect(descreverGerador(null)).toEqual({ rotulo: '—', motivo: null })
    expect(linhaDoGerador({ filename: 'a.pdf' })).toBe('Gerador: —')
  })

  it('valor desconhecido ou de outro tipo também vira "—"', () => {
    expect(descreverGerador({ gerador: 'outro' }).rotulo).toBe('—')
    expect(descreverGerador({ gerador: 1 }).rotulo).toBe('—')
    expect(descreverGerador({ gerador: 'toString' }).rotulo).toBe('—')
  })

  it('pedagógico não mostra motivo, mesmo se vier um', () => {
    expect(
      descreverGerador({ gerador: 'pedagogico', motivo_do_legado: 'falha_no_modelo' })
    ).toEqual({ rotulo: 'Pedagógico', motivo: null })
  })

  it('traduz os seis códigos de motivo', () => {
    const esperado = {
      sem_trechos_pedagogicos: 'o texto não rendeu trechos de conteúdo',
      sem_planos_de_questao: 'não saiu nenhum plano de questão do conteúdo',
      todas_reprovadas_na_validacao: 'todas as questões foram reprovadas na conferência automática',
      falha_no_modelo: 'o serviço de IA falhou',
      falha_na_geracao_pedagogica: 'o gerador pedagógico falhou',
      erro_inesperado: 'erro inesperado',
    }
    for (const [codigo, texto] of Object.entries(esperado)) {
      expect(descreverGerador({ gerador: 'legado', motivo_do_legado: codigo })).toEqual({
        rotulo: 'Gerador antigo',
        motivo: texto,
      })
    }
  })

  it('misto mostra o motivo também', () => {
    expect(linhaDoGerador({ gerador: 'misto', motivo_do_legado: 'falha_no_modelo' })).toBe(
      'Gerador: Misto (pedagógico e antigo) (o serviço de IA falhou)'
    )
  })

  it('legado sem motivo mostra só o gerador', () => {
    expect(linhaDoGerador({ gerador: 'legado' })).toBe('Gerador: Gerador antigo')
    expect(linhaDoGerador({ gerador: 'legado', motivo_do_legado: '' })).toBe(
      'Gerador: Gerador antigo'
    )
  })

  it('código novo não aparece cru na tela', () => {
    expect(
      descreverGerador({ gerador: 'legado', motivo_do_legado: 'codigo_que_ainda_nao_existe' })
        .motivo
    ).toBe('motivo não informado')
    expect(descreverGerador({ gerador: 'legado', motivo_do_legado: 'constructor' }).motivo).toBe(
      'motivo não informado'
    )
  })
})

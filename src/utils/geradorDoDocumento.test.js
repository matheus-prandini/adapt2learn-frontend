import { describe, expect, it } from 'vitest'
import {
  CONSELHO_DA_FALHA_DO_MODELO,
  CONVITE_A_COMPLETAR,
  CONVITE_A_REVISAR,
  FALHA_GENERICA,
  conselhoDoGerador,
  descreverGerador,
  linhaDaFalha,
  linhaDaIa,
  linhaDaInterrupcao,
  linhaDoGerador,
} from './geradorDoDocumento'

describe('descreverGerador (adapt2learn#285, #155)', () => {
  it('documento antigo ou em processamento, sem os campos, mostra "—"', () => {
    expect(descreverGerador({})).toEqual({ rotulo: '—', motivo: null, revisar: false })
    expect(descreverGerador(undefined)).toEqual({ rotulo: '—', motivo: null, revisar: false })
    expect(descreverGerador(null)).toEqual({ rotulo: '—', motivo: null, revisar: false })
    expect(linhaDoGerador({ filename: 'a.pdf' })).toBe('Origem das questões: —')
  })

  it('valor desconhecido ou de outro tipo também vira "—"', () => {
    expect(descreverGerador({ gerador: 'outro' }).rotulo).toBe('—')
    expect(descreverGerador({ gerador: 1 }).rotulo).toBe('—')
    expect(descreverGerador({ gerador: 'toString' }).rotulo).toBe('—')
  })

  it('a partir do conteúdo não mostra motivo nem pede revisão, mesmo se vier um motivo', () => {
    expect(
      descreverGerador({ gerador: 'pedagogico', motivo_do_legado: 'falha_no_modelo' })
    ).toEqual({ rotulo: 'Questões geradas a partir do conteúdo', motivo: null, revisar: false })
    expect(linhaDoGerador({ gerador: 'pedagogico' })).toBe('Questões geradas a partir do conteúdo.')
  })

  it('traduz os seis códigos de motivo', () => {
    const esperado = {
      sem_trechos_pedagogicos: 'o modo principal não achou trechos de conteúdo no texto',
      sem_planos_de_questao: 'o modo principal não conseguiu planejar questões',
      todas_reprovadas_na_validacao: 'nenhuma passou na conferência do modo principal',
      falha_no_modelo: 'o serviço de IA falhou no modo principal',
      falha_na_geracao_pedagogica: 'o modo principal falhou',
      erro_inesperado: 'o modo principal teve um erro inesperado',
    }
    for (const [codigo, texto] of Object.entries(esperado)) {
      expect(descreverGerador({ gerador: 'legado', motivo_do_legado: codigo })).toEqual({
        rotulo: 'Questões geradas pelo modo simples',
        motivo: texto,
        revisar: true,
      })
    }
  })

  it('modo simples por reprovação: a frase pedida na #155, com o convite a revisar', () => {
    expect(
      linhaDoGerador({ gerador: 'legado', motivo_do_legado: 'todas_reprovadas_na_validacao' })
    ).toBe(
      'Questões geradas pelo modo simples: nenhuma passou na conferência do modo principal. Vale revisar as questões.'
    )
  })

  it('misto mostra o motivo e também pede revisão', () => {
    expect(linhaDoGerador({ gerador: 'misto', motivo_do_legado: 'falha_no_modelo' })).toBe(
      `Parte das questões geradas pelo modo simples: o serviço de IA falhou no modo principal. ${CONVITE_A_REVISAR}`
    )
  })

  it('modo simples sem motivo ainda pede revisão', () => {
    expect(linhaDoGerador({ gerador: 'legado' })).toBe(
      'Questões geradas pelo modo simples. Vale revisar as questões.'
    )
    expect(linhaDoGerador({ gerador: 'legado', motivo_do_legado: '' })).toBe(
      'Questões geradas pelo modo simples. Vale revisar as questões.'
    )
  })

  it('código novo não aparece cru na tela', () => {
    expect(
      descreverGerador({ gerador: 'legado', motivo_do_legado: 'codigo_que_ainda_nao_existe' })
        .motivo
    ).toBe('o modo principal não conseguiu gerar')
    expect(descreverGerador({ gerador: 'legado', motivo_do_legado: 'constructor' }).motivo).toBe(
      'o modo principal não conseguiu gerar'
    )
  })

  it('nenhuma linha usa o jargão antigo', () => {
    const docs = [
      { gerador: 'pedagogico' },
      { gerador: 'legado', motivo_do_legado: 'falha_na_geracao_pedagogica' },
      { gerador: 'misto', motivo_do_legado: 'sem_trechos_pedagogicos' },
      {},
    ]
    for (const d of docs) {
      expect(linhaDoGerador(d)).not.toMatch(/Gerador|antigo|[Pp]edag[óo]gic|legado/)
    }
  })
})

describe('linhaDaInterrupcao (adapt2learn#402)', () => {
  it('documento não interrompido não mostra aviso', () => {
    expect(linhaDaInterrupcao({})).toBeNull()
    expect(linhaDaInterrupcao(null)).toBeNull()
    expect(linhaDaInterrupcao(undefined)).toBeNull()
    expect(linhaDaInterrupcao({ interrompido: false })).toBeNull()
    expect(linhaDaInterrupcao({ interrompido: 'true' })).toBeNull()
  })

  it('prazo esgotado, com as questões que ficaram', () => {
    expect(
      linhaDaInterrupcao({
        interrompido: true,
        motivo_da_interrupcao: 'prazo_esgotado',
        questoes_ao_interromper: 8,
      })
    ).toBe(
      `Geração interrompida: o tempo de processamento acabou. 8 questões foram geradas. ${CONVITE_A_COMPLETAR}`
    )
  })

  it('singular, zero e tentativas esgotadas', () => {
    expect(
      linhaDaInterrupcao({
        interrompido: true,
        motivo_da_interrupcao: 'tentativas_esgotadas',
        questoes_ao_interromper: 1,
      })
    ).toBe(
      `Geração interrompida: o processamento parou no meio. 1 questão foi gerada. ${CONVITE_A_COMPLETAR}`
    )
    expect(linhaDaInterrupcao({ interrompido: true, questoes_ao_interromper: 0 })).toContain(
      'Nenhuma questão foi gerada.'
    )
  })

  it('código desconhecido nunca aparece cru, e contagem estranha some', () => {
    const linha = linhaDaInterrupcao({
      interrompido: true,
      motivo_da_interrupcao: 'codigo_novo',
      questoes_ao_interromper: '8',
    })
    expect(linha).toBe(
      `Geração interrompida: o processamento parou no meio. ${CONVITE_A_COMPLETAR}`
    )
    expect(linha).not.toContain('codigo_novo')
    expect(
      linhaDaInterrupcao({ interrompido: true, motivo_da_interrupcao: 'toString' })
    ).not.toContain('toString')
    expect(linhaDaInterrupcao({ interrompido: true, questoes_ao_interromper: -1 })).not.toMatch(
      /questão|questões/
    )
  })
})

describe('falha do serviço de IA e documento que falhou (adapt2learn#821)', () => {
  it('os dois códigos novos dão o texto e o conselho de avisar a coordenação', () => {
    expect(
      linhaDoGerador({ gerador: 'legado', motivo_do_legado: 'falha_passageira_do_modelo' })
    ).toBe(
      `Questões geradas pelo modo simples: o serviço de IA não respondeu a tempo, mesmo tentando de novo. ${CONSELHO_DA_FALHA_DO_MODELO}`
    )
    expect(
      linhaDoGerador({ gerador: 'legado', motivo_do_legado: 'falha_de_configuracao_do_modelo' })
    ).toBe(
      `Questões geradas pelo modo simples: a configuração do modelo de IA não funcionou. ${CONSELHO_DA_FALHA_DO_MODELO}`
    )
  })

  it('os outros motivos e o código desconhecido seguem com o convite de antes', () => {
    expect(conselhoDoGerador({ motivo_do_legado: 'falha_no_modelo' })).toBe(CONVITE_A_REVISAR)
    expect(conselhoDoGerador({ motivo_do_legado: 'codigo_novo' })).toBe(CONVITE_A_REVISAR)
    expect(conselhoDoGerador(undefined)).toBe(CONVITE_A_REVISAR)
  })

  it('falhou com o modelo da escola dá o texto de falha, sem questões', () => {
    const linha = linhaDaFalha({ falhou: true, motivo_da_falha: 'modelo_da_escola_nao_gerou' })
    expect(linha).toMatch(/modelo de IA escolhido pela escola/)
    expect(linha).toMatch(/Nenhuma questão foi criada/)
  })

  it('falhou com motivo desconhecido ou sem motivo dá o texto genérico', () => {
    expect(linhaDaFalha({ falhou: true, motivo_da_falha: 'codigo_novo' })).toBe(FALHA_GENERICA)
    expect(linhaDaFalha({ falhou: true, motivo_da_falha: 'constructor' })).toBe(FALHA_GENERICA)
    expect(linhaDaFalha({ falhou: true })).toBe(FALHA_GENERICA)
  })

  it('sem falhou (backend antigo ou documento bom), nada muda', () => {
    expect(linhaDaFalha({})).toBeNull()
    expect(
      linhaDaFalha({ falhou: false, motivo_da_falha: 'modelo_da_escola_nao_gerou' })
    ).toBeNull()
    expect(linhaDaFalha(null)).toBeNull()
  })
})

describe('a IA que criou as questões (adapt2learn#849)', () => {
  it('só avisa quando não foi a esperada', () => {
    expect(linhaDaIa({ aviso_da_ia: 'reserva' })).toContain('IA de reserva')
    expect(linhaDaIa({ aviso_da_ia: 'escolha_fora_da_lista' })).toContain('saiu da lista')
    for (const doc of [null, {}, { aviso_da_ia: 'novo' }, { aviso_da_ia: 'reserva', falhou: true }])
      expect(linhaDaIa(doc)).toBeNull()
  })
  it('a IA e a reserva fora do ar têm texto próprio', () => {
    expect(linhaDaFalha({ falhou: true, motivo_da_falha: 'ia_e_reserva_nao_geraram' })).toContain(
      'a de reserva também não respondeu'
    )
  })
})

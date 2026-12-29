import { describe, expect, it, vi } from 'vitest'
import {
  ESPERA_SEM_OCIOSO_MS,
  TELAS_DO_ALUNO,
  adiantarNoOcioso,
  telasParaAdiantar,
} from './preCarga'

describe('telasParaAdiantar', () => {
  it('conta de aluno: relatório, questionário e mapa, nesta ordem', () => {
    expect(telasParaAdiantar({ role: 'student' })).toEqual(['report', 'questionnaire', 'mapa'])
    expect(TELAS_DO_ALUNO).not.toContain('register')
  })

  it.each(['teacher', 'teacher_pending', 'admin', 'school_admin', 'platform_admin', undefined])(
    'papel %s não adianta nada',
    role => {
      expect(telasParaAdiantar({ role })).toEqual([])
    }
  )

  it('sem perfil (carregando, deslogado, erro no /me) não adianta nada', () => {
    expect(telasParaAdiantar(null)).toEqual([])
    expect(telasParaAdiantar(undefined)).toEqual([])
  })

  it('economia de dados ligada no aparelho: nada; desligada ou desconhecida: segue', () => {
    expect(telasParaAdiantar({ role: 'student' }, { saveData: true })).toEqual([])
    expect(telasParaAdiantar({ role: 'student' }, { saveData: false })).toEqual(TELAS_DO_ALUNO)
    expect(telasParaAdiantar({ role: 'student' }, undefined)).toEqual(TELAS_DO_ALUNO)
  })
})

/** Janela falsa: guarda o que foi marcado e só roda quando o teste manda. */
function janelaFalsa({ ocioso = true } = {}) {
  const marcados = new Map()
  let id = 0
  const marcar = fn => (marcados.set(++id, fn), id)
  const janela = {
    setTimeout: vi.fn(marcar),
    clearTimeout: vi.fn(n => marcados.delete(n)),
  }
  if (ocioso) {
    janela.requestIdleCallback = vi.fn(marcar)
    janela.cancelIdleCallback = vi.fn(n => marcados.delete(n))
  }
  const ficarOcioso = async () => {
    const prontos = [...marcados.values()]
    marcados.clear()
    await Promise.all(prontos.map(fn => fn()))
  }
  return { janela, marcados, ficarOcioso }
}
const naRede = async () => true

describe('adiantarNoOcioso', () => {
  it('nada baixa na hora: só quando o navegador fica ocioso, uma tela por vez', async () => {
    const { janela, ficarOcioso } = janelaFalsa()
    const ordem = []
    const telas = ['a', 'b'].map(t => async () => ordem.push(t))
    adiantarNoOcioso(telas, janela, naRede)
    expect(ordem).toEqual([])
    await ficarOcioso()
    expect(ordem).toEqual(['a'])
    await ficarOcioso()
    expect(ordem).toEqual(['a', 'b'])
    await ficarOcioso()
    expect(ordem).toEqual(['a', 'b'])
    expect(janela.setTimeout).not.toHaveBeenCalled()
  })

  it('sem requestIdleCallback (Safari) usa setTimeout com espera', async () => {
    const { janela, ficarOcioso } = janelaFalsa({ ocioso: false })
    const tela = vi.fn(async () => {})
    adiantarNoOcioso([tela], janela, naRede)
    expect(janela.setTimeout).toHaveBeenCalledWith(expect.any(Function), ESPERA_SEM_OCIOSO_MS)
    expect(tela).not.toHaveBeenCalled()
    await ficarOcioso()
    expect(tela).toHaveBeenCalledTimes(1)
  })

  it('falha no import não escapa e para a fila', async () => {
    const { janela, marcados, ficarOcioso } = janelaFalsa()
    const seguinte = vi.fn(async () => {})
    adiantarNoOcioso([() => Promise.reject(new Error('rede'))].concat(seguinte), janela, naRede)
    await expect(ficarOcioso()).resolves.toBeUndefined()
    expect(marcados.size).toBe(0)
    expect(seguinte).not.toHaveBeenCalled()
  })

  // O navegador antigo guarda a falha do import(): com a rede caída, o import
  // não pode nem começar.
  it.each([
    ['rejeita', () => Promise.reject(new Error('rede'))],
    ['responde com erro', async () => false],
  ])('rede que %s: nenhum import começa', async (_, conferir) => {
    const { janela, marcados, ficarOcioso } = janelaFalsa()
    const tela = vi.fn(async () => {})
    adiantarNoOcioso([tela], janela, conferir)
    await expect(ficarOcioso()).resolves.toBeUndefined()
    expect(tela).not.toHaveBeenCalled()
    expect(marcados.size).toBe(0)
  })

  it.each([true, false])('cancelar antes do ocioso: nada baixa (ocioso: %s)', async ocioso => {
    const { janela, ficarOcioso } = janelaFalsa({ ocioso })
    const tela = vi.fn(async () => {})
    adiantarNoOcioso([tela], janela, naRede)()
    await ficarOcioso()
    expect(tela).not.toHaveBeenCalled()
  })

  it('cancelar enquanto confere a rede ou baixa: o resto não segue', async () => {
    const { janela, marcados, ficarOcioso } = janelaFalsa()
    const tela = vi.fn(async () => {})
    let cancelar = adiantarNoOcioso([tela], janela, async () => (cancelar(), true))
    await ficarOcioso()
    expect(tela).not.toHaveBeenCalled()

    cancelar = adiantarNoOcioso([async () => cancelar(), tela], janela, naRede)
    await ficarOcioso()
    expect(tela).not.toHaveBeenCalled()
    expect(marcados.size).toBe(0)
  })

  it('lista vazia não marca nada', () => {
    const { janela } = janelaFalsa()
    adiantarNoOcioso([], janela, naRede)()
    expect(janela.requestIdleCallback).not.toHaveBeenCalled()
  })
})

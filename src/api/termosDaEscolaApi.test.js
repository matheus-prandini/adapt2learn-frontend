import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ativarEscola,
  lerTermosDaMinhaEscola,
  listarEscolasDaPlataforma,
  normalizarEscola,
  normalizarTermos,
  registrarTermos,
} from './termosDaEscolaApi'

vi.mock('../firebase', () => ({ auth: { currentUser: null } }))
const { apiJsonFalso } = vi.hoisted(() => ({ apiJsonFalso: vi.fn() }))
vi.mock('./httpClient', async importOriginal => ({
  ...(await importOriginal()),
  apiJson: apiJsonFalso,
}))

beforeEach(() => {
  apiJsonFalso.mockReset()
})

// Escolas sintéticas.
const TERMOS = {
  versao_contrato: 'v2026.1',
  assinado_em: '2026-11-20',
  aviso_aos_responsaveis: true,
  registrado_por: 'uid-sintetico-plataforma',
  registrado_em: '2026-11-21T10:00:00Z',
}
const ESCOLA = {
  id: 'escolaSintetica',
  nome: 'Escola Sintética',
  estado: 'piloto',
  versao: 3,
  oferta: [],
  uso_em_pesquisa: false,
  estudo_id: null,
  termos: null,
  termos_pendentes: ['contrato (versão e data de assinatura)', 'aviso aos responsáveis'],
}

describe('normalizarTermos', () => {
  it('versão, data e aviso; quem registrou não sai', () => {
    expect(normalizarTermos(TERMOS)).toEqual({
      versaoContrato: 'v2026.1',
      assinadoEm: '2026-11-20',
      avisoAosResponsaveis: true,
    })
  })
  it('sem versão ou com data fora do formato vira null', () => {
    expect(normalizarTermos(null)).toBeNull()
    expect(normalizarTermos({ ...TERMOS, versao_contrato: '  ' })).toBeNull()
    expect(normalizarTermos({ ...TERMOS, assinado_em: '20/11/2026' })).toBeNull()
  })
  it('aviso só é verdadeiro com true', () => {
    expect(
      normalizarTermos({ ...TERMOS, aviso_aos_responsaveis: 'sim' }).avisoAosResponsaveis
    ).toBe(false)
  })
})

describe('normalizarEscola', () => {
  it('escola pendente', () => {
    expect(normalizarEscola(ESCOLA)).toEqual({
      id: 'escolaSintetica',
      nome: 'Escola Sintética',
      estado: 'piloto',
      versao: 3,
      estudoId: null,
      termos: null,
      pendentes: ['contrato (versão e data de assinatura)', 'aviso aos responsáveis'],
      recursos: {},
    })
  })
  it('recursos: só nome → booleano (#188)', () => {
    expect(
      normalizarEscola({ ...ESCOLA, recursos: { ia_nos_jogos: true, outro: 'sim', x: false } })
        .recursos
    ).toEqual({ ia_nos_jogos: true, x: false })
    expect(normalizarEscola({ ...ESCOLA, recursos: ['ia_nos_jogos'] }).recursos).toEqual({})
  })
  it('escola com termos e sem pendência (backend antigo sem termos_pendentes)', () => {
    const { termos_pendentes: _, ...semCampo } = ESCOLA
    const e = normalizarEscola({ ...semCampo, estado: 'ativa', termos: TERMOS })
    expect(e.pendentes).toEqual([])
    expect(e.termos.versaoContrato).toBe('v2026.1')
    expect(JSON.stringify(e)).not.toContain('uid-sintetico-plataforma')
  })
  it('sem id ou nome sai; estado desconhecido vira piloto', () => {
    expect(normalizarEscola({ nome: 'x' })).toBeNull()
    expect(normalizarEscola({ id: 'x' })).toBeNull()
    expect(normalizarEscola({ ...ESCOLA, estado: 'outro' }).estado).toBe('piloto')
  })
})

describe('chamadas', () => {
  it('listarEscolasDaPlataforma: GET /plataforma/escolas, descarta lixo', async () => {
    apiJsonFalso.mockResolvedValue([ESCOLA, { nome: 'sem id' }])
    const lista = await listarEscolasDaPlataforma()
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/plataforma/escolas')
    expect(lista.map(e => e.id)).toEqual(['escolaSintetica'])
  })

  it('listarEscolasDaPlataforma: resposta que não é lista vira []', async () => {
    apiJsonFalso.mockResolvedValue({ detail: 'x' })
    expect(await listarEscolasDaPlataforma()).toEqual([])
  })

  it('registrarTermos: PATCH com termos no formato do contrato e texto aparado', async () => {
    apiJsonFalso.mockResolvedValue({ escola: { ...ESCOLA, termos: TERMOS, termos_pendentes: [] } })
    const e = await registrarTermos('escola/com barra', {
      versaoContrato: ' v2026.1 ',
      assinadoEm: '2026-11-20',
      avisoAosResponsaveis: true,
      motivo: '  contrato assinado ',
    })
    const [caminho, opcoes] = apiJsonFalso.mock.calls[0]
    expect(caminho).toBe('/schools/escola%2Fcom%20barra')
    expect(opcoes.method).toBe('PATCH')
    expect(JSON.parse(opcoes.body)).toEqual({
      termos: {
        versao_contrato: 'v2026.1',
        assinado_em: '2026-11-20',
        aviso_aos_responsaveis: true,
      },
      motivo: 'contrato assinado',
    })
    expect(e.pendentes).toEqual([])
  })

  it('ativarEscola: PATCH só com estado e motivo; o 409 sobe com o detail', async () => {
    const erro = Object.assign(new Error('x'), { status: 409, detail: 'Para ficar ativa…' })
    apiJsonFalso.mockRejectedValue(erro)
    await expect(ativarEscola('escolaSintetica', ' ok ')).rejects.toBe(erro)
    expect(JSON.parse(apiJsonFalso.mock.calls[0][1].body)).toEqual({
      estado: 'ativa',
      motivo: 'ok',
    })
  })

  it('lerTermosDaMinhaEscola: registrado e não registrado', async () => {
    apiJsonFalso.mockResolvedValue({
      registrado: true,
      versao_contrato: 'v1',
      assinado_em: '2026-10-01',
      aviso_aos_responsaveis: false,
    })
    expect(await lerTermosDaMinhaEscola()).toEqual({
      registrado: true,
      versaoContrato: 'v1',
      assinadoEm: '2026-10-01',
      avisoAosResponsaveis: false,
    })
    expect(apiJsonFalso.mock.calls[0][0]).toBe('/escola/termos')
    apiJsonFalso.mockResolvedValue({
      registrado: false,
      versao_contrato: null,
      assinado_em: null,
      aviso_aos_responsaveis: null,
    })
    expect(await lerTermosDaMinhaEscola()).toEqual({ registrado: false })
  })
})

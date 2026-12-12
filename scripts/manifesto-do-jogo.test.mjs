import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { afterEach, describe, expect, it } from 'vitest'

import {
  alternativasDoManifesto,
  avisoDasAlternativas,
  avisoDaAdaptacao,
  ROTA_DO_PLANO,
  lerAlternativasAceitas,
  conferirManifesto,
  operacoesDoRecorte,
  resumoDoManifesto,
  validarPeloEsquema,
} from './manifesto-do-jogo.mjs'

const esquema = JSON.parse(
  readFileSync(new URL('../contrato/game.schema.json', import.meta.url), 'utf8')
)
const recorte = JSON.parse(
  readFileSync(new URL('../contrato/jogo.openapi.json', import.meta.url), 'utf8')
)

const ID = 'jogoSintetico01'
const VERSAO = '20261209120000'
const valido = () => ({
  id: ID,
  versao: VERSAO,
  parametros_lidos: ['user_id', 'game_id', 'session_number'],
  operacoes: ['POST /api/igplato/answer', 'POST /api/events/game'],
  eventos: ['inicio', 'fim'],
  alternativas: 'numerica',
})
const conferir = (obj, extra = {}) =>
  conferirManifesto({
    texto: typeof obj === 'string' ? obj : JSON.stringify(obj),
    esquema,
    recorte,
    gameId: ID,
    versao: VERSAO,
    ...extra,
  })

describe('manifesto da versão (#162, ADR 0012 passo 4)', () => {
  it('manifesto completo e coerente é válido', () => {
    expect(conferir(valido())).toEqual({ situacao: 'valido', erros: [] })
    expect(conferir({ ...valido(), sdk: '1.2.0' }).situacao).toBe('valido')
  })

  it('sem manifesto: ausente, publica com aviso', () => {
    expect(conferir(null, { texto: null })).toEqual({ situacao: 'ausente', erros: [] })
  })

  it('controle: alternativa em texto recusa', () => {
    const r = conferir({ ...valido(), alternativas: 'texto' })
    expect(r.situacao).toBe('invalido')
    expect(r.erros.join('\n')).toMatch(/alternativas: não casa com nenhuma/)
  })

  it('alternativas na forma nova (lista, backend #428) e na antiga', () => {
    expect(conferir({ ...valido(), alternativas: ['numerica'] }).situacao).toBe('valido')
    expect(conferir({ ...valido(), alternativas: ['numerica', 'texto'] }).situacao).toBe('valido')
    expect(conferir({ ...valido(), alternativas: [] }).situacao).toBe('invalido')
    expect(conferir({ ...valido(), alternativas: ['libras'] }).situacao).toBe('invalido')
    expect(conferir({ ...valido(), alternativas: ['texto', 'texto'] }).situacao).toBe('invalido')
  })

  it('anyOf, const, minItems e maxItems', () => {
    const umOuOutro = { anyOf: [{ const: 'a' }, { type: 'array', minItems: 1, maxItems: 2 }] }
    expect(validarPeloEsquema('a', umOuOutro)).toEqual([])
    expect(validarPeloEsquema(['x'], umOuOutro)).toEqual([])
    expect(validarPeloEsquema('b', umOuOutro)[0]).toMatch(/nenhuma das 2 formas/)
    expect(validarPeloEsquema([], umOuOutro)).toHaveLength(1)
    expect(validarPeloEsquema([1, 2, 3], umOuOutro)).toHaveLength(1)
    expect(validarPeloEsquema(1, { const: 1 })).toEqual([])
    expect(validarPeloEsquema('1', { const: 1 })).toEqual(['(raiz): tem de ser 1'])
    // palavra desconhecida dentro do anyOf também recusa
    expect(validarPeloEsquema('a', { anyOf: [{ format: 'x' }] })[0]).toMatch(/nenhuma/)
  })

  it('controle: operação fora do recorte recusa', () => {
    const r = conferir({ ...valido(), operacoes: ['GET /api/rankings'] })
    expect(r.situacao).toBe('invalido')
    expect(r.erros.join('\n')).toMatch(/fora do recorte dos jogos/)
  })

  it('id e versão têm de bater com os inputs do deploy', () => {
    const r = conferir({ ...valido(), id: 'outroJogo', versao: '20250101000000' })
    expect(r.situacao).toBe('invalido')
    expect(r.erros.some(e => e.startsWith('id:'))).toBe(true)
    expect(r.erros.some(e => e.startsWith('versao:'))).toBe(true)
  })

  it('JSON quebrado, campo faltando, campo a mais e repetido recusam', () => {
    expect(conferir('{ não é json').situacao).toBe('invalido')
    const { eventos: _, ...semEventos } = valido()
    expect(conferir(semEventos).erros).toContain('(raiz): falta o campo eventos')
    expect(conferir({ ...valido(), extra: 1 }).erros).toContain(
      'extra: campo não previsto no esquema'
    )
    expect(conferir({ ...valido(), eventos: ['a', 'a'] }).erros.join()).toMatch(/item repetido/)
    expect(conferir({ ...valido(), parametros_lidos: ['uid'] }).situacao).toBe('invalido')
    expect(conferir({ ...valido(), eventos: [''] }).erros.join()).toMatch(/menor que 1/)
    expect(conferir([]).situacao).toBe('invalido')
  })

  it('id com formato errado recusa pelo pattern', () => {
    const r = conferir({ ...valido(), id: 'jogo-com-hifen' }, { gameId: 'jogo-com-hifen' })
    expect(r.erros.join()).toMatch(/não segue o formato/)
  })

  it('falha fechada: palavra de esquema desconhecida vira erro', () => {
    expect(validarPeloEsquema('x', { type: 'string', format: 'uri' })).toEqual([
      '(raiz): palavra do esquema não suportada pelo validador: format',
    ])
    // E o esquema copiado do backend só usa palavras conhecidas.
    expect(validarPeloEsquema(valido(), esquema)).toEqual([])
  })

  it('maxLength conta caractere, não byte', () => {
    expect(validarPeloEsquema('ãã', { type: 'string', maxLength: 2 })).toEqual([])
    expect(validarPeloEsquema('ããã', { type: 'string', maxLength: 2 })).toHaveLength(1)
  })

  it('operações do recorte em "MÉTODO /caminho", e recorte vazio recusa', () => {
    const ops = operacoesDoRecorte(recorte)
    expect(ops.has('POST /api/igplato/answer')).toBe(true)
    expect(ops.has('GET /api/igplato/answer')).toBe(false)
    expect(operacoesDoRecorte(null).size).toBe(0)
    expect(conferir(valido(), { recorte: {} }).erros).toContain(
      'recorte dos jogos vazio ou ilegível'
    )
  })

  it('o enum do esquema e o recorte dizem as mesmas operações', () => {
    expect(new Set(esquema.properties.operacoes.items.enum)).toEqual(operacoesDoRecorte(recorte))
  })

  it('resumo diz o que aconteceu', () => {
    const alvo = { gameId: ID, versao: VERSAO }
    expect(resumoDoManifesto({ situacao: 'ausente', erros: [] }, alvo)).toMatch(/Sem manifesto/)
    expect(resumoDoManifesto({ situacao: 'valido', erros: [] }, alvo)).toMatch(/válido/)
    expect(resumoDoManifesto({ situacao: 'invalido', erros: ['x: y'] }, alvo)).toMatch(/- x: y/)
  })
})

describe('seção ia do manifesto (#186, ADR 0015 passo 1)', () => {
  const comIa = agentes => ({
    ...valido(),
    operacoes: [...valido().operacoes, 'POST /api/jogos/{game_id}/ia/{agente}'],
    ia: { agentes },
  })
  const agente = (extra = {}) => ({ id: 'tutor-01', instrucoes: 'Ajude com frações.', ...extra })

  it('personagem completo e a rota da IA no recorte: válido', () => {
    const r = conferir(
      comIa([agente({ max_tokens: 4096, resposta_de_recusa: 'Vamos voltar ao jogo.' })])
    )
    expect(r).toEqual({ situacao: 'valido', erros: [] })
  })

  it('max_tokens fora de 1..4096 ou fracionário recusa', () => {
    expect(conferir(comIa([agente({ max_tokens: 0 })])).erros.join('\n')).toMatch(
      /max_tokens: menor que 1/
    )
    expect(conferir(comIa([agente({ max_tokens: 4097 })])).erros.join('\n')).toMatch(
      /max_tokens: maior que 4096/
    )
    expect(conferir(comIa([agente({ max_tokens: 1.5 })])).situacao).toBe('invalido')
  })

  it('id fora do formato, campo a mais, sem instruções ou lista vazia recusa', () => {
    expect(conferir(comIa([agente({ id: 'Tutor' })])).situacao).toBe('invalido')
    expect(conferir(comIa([agente({ chave: 'x' })])).erros.join('\n')).toMatch(
      /chave: campo não previsto/
    )
    expect(conferir(comIa([{ id: 'tutor' }])).erros.join('\n')).toMatch(/falta o campo instrucoes/)
    expect(conferir(comIa([])).situacao).toBe('invalido')
  })

  it('id de personagem repetido recusa (o esquema sozinho não pega)', () => {
    const repetidos = comIa([agente(), agente({ instrucoes: 'Outro.' })])
    expect(validarPeloEsquema(repetidos, esquema)).toEqual([])
    expect(conferir(repetidos).erros).toEqual(['ia.agentes[1].id: "tutor-01" repetido'])
  })

  it('o validador sabe minimum e maximum, e recusa palavra que não conhece', () => {
    expect(validarPeloEsquema(5, { type: 'integer', minimum: 1, maximum: 4 })).toEqual([
      '(raiz): maior que 4',
    ])
    expect(validarPeloEsquema(1, { exclusiveMinimum: 0 })[0]).toMatch(/não suportada/)
  })
})

describe('linha de comando', () => {
  const pastas = []
  afterEach(() => {
    while (pastas.length) rmSync(pastas.pop(), { recursive: true, force: true })
  })
  const rodar = (conteudo, args = ['--id', ID, '--versao', VERSAO]) =>
    executar(conteudo, args).status
  const executar = (conteudo, args) => {
    const pasta = mkdtempSync(join(tmpdir(), 'manifesto-'))
    pastas.push(pasta)
    mkdirSync(pasta, { recursive: true })
    writeFileSync(join(pasta, 'index.html'), '<p/>')
    if (conteudo !== undefined) writeFileSync(join(pasta, 'game.json'), conteudo)
    const script = new URL('./manifesto-do-jogo.mjs', import.meta.url).pathname
    return spawnSync(process.execPath, [script, pasta, ...args], {
      encoding: 'utf8',
      env: { ...process.env, GITHUB_STEP_SUMMARY: '' },
    })
  }

  it('sai 0 válido, 0 ausente, 1 inválido, 2 sem argumentos', () => {
    expect(rodar(JSON.stringify(valido()))).toBe(0)
    expect(rodar(undefined)).toBe(0)
    expect(rodar(JSON.stringify({ ...valido(), alternativas: 'texto' }))).toBe(1)
    expect(rodar(JSON.stringify(valido()), [])).toBe(2)
  })

  const base = ['--id', ID, '--versao', VERSAO]
  it('tipo de alternativa divergente do cadastro: avisa e publica (#183)', () => {
    const texto = JSON.stringify({ ...valido(), alternativas: ['numerica', 'texto'] })
    const r = executar(texto, [...base, '--alternativas-aceitas', 'numerica'])
    expect(r.status).toBe(0)
    expect(r.stdout).toMatch(/::warning title=Tipo de alternativa::/)
  })
  it('controle negativo: igual ao cadastro (ou ao padrão), sem aviso', () => {
    const r = executar(JSON.stringify(valido()), base)
    expect(r.status).toBe(0)
    expect(r.stdout).not.toMatch(/Tipo de alternativa/)
  })
  it('input de alternativas_aceitas desconhecido: uso errado (2)', () => {
    expect(rodar(JSON.stringify(valido()), [...base, '--alternativas-aceitas', 'libras'])).toBe(2)
  })
})

describe('tipo de alternativa: manifesto x cadastro (#183)', () => {
  it('lerAlternativasAceitas: vazio é o padrão, ordem e repetição não importam', () => {
    expect(lerAlternativasAceitas(undefined)).toEqual(['numerica'])
    expect(lerAlternativasAceitas(' ')).toEqual(['numerica'])
    expect(lerAlternativasAceitas('texto, numerica,texto')).toEqual(['numerica', 'texto'])
    expect(lerAlternativasAceitas('numerica,libras')).toBeNull()
  })
  it('alternativasDoManifesto: forma antiga, lista e ausente', () => {
    expect(alternativasDoManifesto({ alternativas: 'numerica' })).toEqual(['numerica'])
    expect(alternativasDoManifesto({ alternativas: ['texto', 'numerica'] })).toEqual([
      'numerica',
      'texto',
    ])
    expect(alternativasDoManifesto({})).toBeNull()
    expect(alternativasDoManifesto(null)).toBeNull()
  })
  it('avisoDasAlternativas: só quando divergem', () => {
    expect(
      avisoDasAlternativas({ manifesto: { alternativas: 'numerica' }, aceitas: ['numerica'] })
    ).toBeNull()
    expect(avisoDasAlternativas({ manifesto: {}, aceitas: ['texto'] })).toBeNull()
    expect(
      avisoDasAlternativas({ manifesto: { alternativas: ['texto'] }, aceitas: ['numerica'] })
    ).toMatch(/\["texto"\].*\["numerica"\]/)
    expect(
      avisoDasAlternativas({
        manifesto: { alternativas: ['texto', 'numerica'] },
        aceitas: ['numerica', 'texto'],
      })
    ).toBeNull()
  })
})

describe('adaptação por bloco sem a rota do plano (front #242, ADR 0021 passo 4)', () => {
  const comBloco = (operacoes = valido().operacoes) => ({
    ...valido(),
    adaptacao: ['offline', 'bloco'],
    operacoes,
  })

  it('bloco sem a operação: avisa', () => {
    expect(avisoDaAdaptacao({ manifesto: comBloco() })).toMatch(
      /adaptacao "bloco".*GET \/api\/study\/session-plan/
    )
    expect(avisoDaAdaptacao({ manifesto: { adaptacao: ['bloco'] } })).not.toBeNull()
  })
  it('bloco com a operação: sem aviso', () => {
    const m = comBloco([...valido().operacoes, ROTA_DO_PLANO])
    expect(avisoDaAdaptacao({ manifesto: m })).toBeNull()
  })
  it('sem adaptacao (vale offline) ou só offline: sem aviso', () => {
    expect(avisoDaAdaptacao({ manifesto: valido() })).toBeNull()
    expect(avisoDaAdaptacao({ manifesto: { ...valido(), adaptacao: ['offline'] } })).toBeNull()
  })
  it('a rota do aviso é a que o recorte e o esquema aceitam', () => {
    expect(operacoesDoRecorte(recorte)).toContain(ROTA_DO_PLANO)
    expect(conferir(comBloco([...valido().operacoes, ROTA_DO_PLANO])).situacao).toBe('valido')
  })
  it('adaptacao fora de offline/bloco, vazia ou repetida: o esquema recusa', () => {
    for (const adaptacao of [['online'], [], ['bloco', 'bloco'], 'bloco']) {
      const r = conferir({ ...valido(), adaptacao })
      expect(r.situacao, JSON.stringify(adaptacao)).toBe('invalido')
      expect(r.erros.join('\n')).toMatch(/adaptacao/)
    }
  })
  it('linha de comando: avisa e publica (0); com a rota, sem aviso', () => {
    const script = new URL('./manifesto-do-jogo.mjs', import.meta.url).pathname
    const rodar = manifesto => {
      const pasta = mkdtempSync(join(tmpdir(), 'manifesto-'))
      try {
        writeFileSync(join(pasta, 'index.html'), '<p/>')
        writeFileSync(join(pasta, 'game.json'), JSON.stringify(manifesto))
        return spawnSync(process.execPath, [script, pasta, '--id', ID, '--versao', VERSAO], {
          encoding: 'utf8',
          env: { ...process.env, GITHUB_STEP_SUMMARY: '' },
        })
      } finally {
        rmSync(pasta, { recursive: true, force: true })
      }
    }
    const sem = rodar(comBloco())
    expect(sem.status).toBe(0)
    expect(sem.stdout).toMatch(/::warning title=Adaptação por bloco::/)
    const com = rodar(comBloco([...valido().operacoes, ROTA_DO_PLANO]))
    expect(com.status).toBe(0)
    expect(com.stdout).not.toMatch(/Adaptação por bloco/)
  })
})

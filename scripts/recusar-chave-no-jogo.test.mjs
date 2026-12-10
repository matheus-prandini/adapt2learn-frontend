import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { afterEach, describe, expect, it } from 'vitest'

import {
  chavesNoJson,
  chavesNoTexto,
  dadosPessoaisNoJson,
  dadosPessoaisNoTexto,
  ehCampoDeChave,
  motivoCurto,
  procurarChaves,
  procurarNoQueEServido,
  resumoDasChaves,
  tipoDeDadoPessoal,
} from './recusar-chave-no-jogo.mjs'

// Valor obviamente falso: nada aqui é chave de verdade.
const FALSO = 'VALOR-FALSO-DE-TESTE'

const pastas = []
afterEach(() => {
  while (pastas.length) rmSync(pastas.pop(), { recursive: true, force: true })
})
const versao = arquivos => {
  const raiz = mkdtempSync(join(tmpdir(), 'chave-'))
  pastas.push(raiz)
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    mkdirSync(dirname(join(raiz, nome)), { recursive: true })
    writeFileSync(join(raiz, nome), conteudo)
  }
  return raiz
}

describe('nome de campo de chave (#186, ADR 0015)', () => {
  it('reconhece os nomes da issue e as variações comuns', () => {
    for (const n of [
      'api_key',
      'apiKey',
      'key',
      'secret',
      'token',
      'openaiApiKey',
      'OPENAI_API_KEY',
      'clientSecret',
      'access-token',
    ])
      expect(ehCampoDeChave(n), n).toBe(true)
  })
  it('não pega nome que só contém as letras', () => {
    for (const n of ['monkey', 'keyboard', 'tokens', 'tokenizer', 'model', 'secretaria_nome'])
      expect(ehCampoDeChave(n), n).toBe(false)
  })
})

describe('campos de chave com valor', () => {
  it('acha em qualquer nível, e diz só o caminho', () => {
    const achados = chavesNoJson({
      openai: { apiKey: FALSO },
      lista: [{ token: FALSO }],
      key: FALSO,
    })
    expect(achados).toEqual(['openai.apiKey', 'lista[0].token', 'key'])
    expect(achados.join()).not.toContain(FALSO)
  })
  it('controle: vazio, nulo, número e campo ausente passam', () => {
    expect(
      chavesNoJson({ apiKey: '', token: '   ', secret: null, max_token: 200, model: 'x' })
    ).toEqual([])
  })
  it('JSON quebrado ainda é conferido pelo texto', () => {
    expect(chavesNoTexto(`{ "api_key": "${FALSO}", `)).toEqual(['api_key'])
    expect(chavesNoTexto('{ "api_key": "", ')).toEqual([])
  })
})

describe('na pasta da versão', () => {
  it('recusa JSON de StreamingAssets com chave; fora dela não olha', () => {
    const raiz = versao({
      'StreamingAssets/openai.json': JSON.stringify({ apiKey: FALSO, model: 'x' }),
      'StreamingAssets/config/sub.json': JSON.stringify({ nada: 1 }),
      'Build/build.json': JSON.stringify({ token: FALSO }),
      'index.html': '<p/>',
    })
    expect(procurarChaves(raiz)).toEqual([
      { arquivo: 'StreamingAssets/openai.json', campo: 'apiKey' },
    ])
  })
  it('controle: a mesma fixture sem o campo passa', () => {
    const raiz = versao({ 'StreamingAssets/openai.json': JSON.stringify({ model: 'x' }) })
    expect(procurarChaves(raiz)).toEqual([])
  })
  it('resumo e saída do comando não mostram o valor', () => {
    const raiz = versao({ 'StreamingAssets/openai.json': JSON.stringify({ apiKey: FALSO }) })
    expect(resumoDasChaves(procurarChaves(raiz))).not.toContain(FALSO)
    const script = new URL('./recusar-chave-no-jogo.mjs', import.meta.url).pathname
    const r = spawnSync(process.execPath, [script, raiz], {
      encoding: 'utf8',
      env: { ...process.env, GITHUB_STEP_SUMMARY: '' },
    })
    expect(r.status).toBe(1)
    expect(r.stdout + r.stderr).not.toContain(FALSO)
    expect(r.stdout).toContain('`StreamingAssets/openai.json`: campo `apiKey`')
    const limpa = versao({ 'index.html': '<p/>' })
    expect(spawnSync(process.execPath, [script, limpa]).status).toBe(0)
    expect(spawnSync(process.execPath, [script]).status).toBe(2)
  })
})

// Registros obviamente sintéticos: nenhum dado de pessoa real.
const PESSOA = (i = 1) => ({
  name: `Pessoa Sintetica ${i}`,
  email: `sintetico${i}@exemplo.invalid`,
  birthday: '2000-01-01',
  code: `COD${i}`,
})

describe('dado pessoal em StreamingAssets (adapt2learn#469)', () => {
  it('reconhece e-mail com cara de e-mail, nascimento e documento', () => {
    expect(tipoDeDadoPessoal('email', 'a@b.invalid')).toBe('email')
    expect(tipoDeDadoPessoal('E-mail', 'a@b.invalid')).toBe('email')
    expect(tipoDeDadoPessoal('data_nascimento', '2000-01-01')).toBe('nascimento')
    expect(tipoDeDadoPessoal('birthDate', '2000-01-01')).toBe('nascimento')
    expect(tipoDeDadoPessoal('cpf', '000.000.000-00')).toBe('documento')
    expect(tipoDeDadoPessoal('telefone', 99999999)).toBe('documento')
  })

  it('controle: nome de campo parecido, vazio ou valor que não é e-mail passa', () => {
    expect(tipoDeDadoPessoal('email', '')).toBeNull()
    expect(tipoDeDadoPessoal('email', 'Digite seu e-mail')).toBeNull()
    expect(tipoDeDadoPessoal('birthday', null)).toBeNull()
    expect(tipoDeDadoPessoal('mailbox', 'a@b.invalid')).toBeNull()
    expect(tipoDeDadoPessoal('nascimentoDoSol', 'x')).toBeNull()
    expect(tipoDeDadoPessoal('name', 'Pessoa')).toBeNull()
  })

  it('lista de pessoas: cada campo uma vez, sem índice e sem valor', () => {
    const lista = { Users: [PESSOA(1), PESSOA(2), PESSOA(3)] }
    const achados = dadosPessoaisNoJson(lista)
    expect(achados.sort()).toEqual(['Users[*].birthday', 'Users[*].email', 'Users[*].name'])
    expect(achados.join()).not.toMatch(/Sintetica|exemplo\.invalid|2000/)
  })

  it('lista na raiz também é pega', () => {
    expect(dadosPessoaisNoTexto(JSON.stringify([PESSOA()])).sort()).toEqual([
      '[*].birthday',
      '[*].email',
      '[*].name',
    ])
  })

  it('controle: nome sozinho (personagem, item, fase) passa', () => {
    const jogo = {
      personagens: [{ name: 'Mago', nivel: 3 }, { nome: 'Dragão' }],
      fases: [{ name: 'Floresta', id: 1 }],
      contato: { mail: 'texto' },
    }
    expect(dadosPessoaisNoJson(jogo)).toEqual([])
  })

  it('na pasta: recusa com o tipo; o resumo diz campo e contagem, nunca o arquivo', () => {
    const raiz = versao({
      'StreamingAssets/Dados/pessoas.json': JSON.stringify({ lista: [PESSOA(1), PESSOA(2)] }),
      'StreamingAssets/Outros/copia.json': JSON.stringify({ lista: [PESSOA(3)] }),
      'StreamingAssets/fases.json': JSON.stringify([{ name: 'Fase 1' }]),
      'Build/fora.json': JSON.stringify([PESSOA(9)]),
    })
    const achados = procurarNoQueEServido(raiz)
    expect(achados).toHaveLength(6)
    expect(new Set(achados.map(a => a.tipo))).toEqual(new Set(['dado pessoal']))
    const resumo = resumoDasChaves(achados)
    expect(resumo).toContain('- dado pessoal: campo `lista[*].email` (em 2 arquivos)')
    expect(motivoCurto(achados)).toBe('dado pessoal em 2 arquivos')
    const texto = resumo + motivoCurto(achados)
    expect(texto).not.toMatch(/pessoas|copia|Dados|Outros|\.json/)
    expect(texto).not.toMatch(/Sintetica|exemplo\.invalid|2000-01-01|COD1/)
  })

  it('o comando recusa (saída 1) e não mostra valor', () => {
    const raiz = versao({ 'StreamingAssets/a.json': JSON.stringify([PESSOA()]) })
    const script = new URL('./recusar-chave-no-jogo.mjs', import.meta.url).pathname
    const r = spawnSync(process.execPath, [script, raiz], {
      encoding: 'utf8',
      env: { ...process.env, GITHUB_STEP_SUMMARY: '' },
    })
    expect(r.status).toBe(1)
    expect(r.stdout + r.stderr).not.toMatch(/Sintetica|exemplo\.invalid|2000-01-01/)
    expect(r.stdout + r.stderr).not.toContain('a.json')
  })

  it('chave e dado pessoal juntos: os dois aparecem', () => {
    const raiz = versao({
      'StreamingAssets/a.json': JSON.stringify({ apiKey: FALSO, pessoas: [PESSOA()] }),
    })
    const tipos = procurarNoQueEServido(raiz).map(a => a.tipo)
    expect(tipos).toContain('chave')
    expect(tipos).toContain('dado pessoal')
    expect(procurarChaves(raiz)).toEqual([{ arquivo: 'StreamingAssets/a.json', campo: 'apiKey' }])
    expect(motivoCurto(procurarNoQueEServido(raiz))).toBe(
      'chave em `StreamingAssets/a.json`; dado pessoal em 1 arquivo'
    )
  })
})

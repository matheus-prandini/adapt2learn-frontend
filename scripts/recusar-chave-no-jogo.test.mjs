import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { afterEach, describe, expect, it } from 'vitest'

import {
  chavesNoJson,
  chavesNoTexto,
  ehCampoDeChave,
  procurarChaves,
  resumoDasChaves,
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

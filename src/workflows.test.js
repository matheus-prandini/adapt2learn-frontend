/**
 * Workflows do GitHub Actions: os valores de `inputs` e de `github.event`
 * entram nos comandos só por variável de ambiente, e o deploy de jogo confere
 * o formato dos inputs antes de qualquer outro passo.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const PASTA = path.join(path.dirname(fileURLToPath(import.meta.url)), '../.github/workflows')
const WORKFLOWS = fs
  .readdirSync(PASTA)
  .filter(f => /\.ya?ml$/.test(f))
  .map(nome => [nome, fs.readFileSync(path.join(PASTA, nome), 'utf8')])

const DEPLOY_GAME = fs.readFileSync(path.join(PASTA, 'deploy_game.yml'), 'utf8')

/** Corpo do `run: |` do passo `name`, sem a indentação do YAML. */
function scriptDoPasso(yaml, nome) {
  const inicio = yaml.indexOf(`- name: ${nome}`)
  if (inicio === -1) throw new Error(`passo "${nome}" não encontrado`)
  const linhas = yaml.slice(inicio).split('\n')
  const iRun = linhas.findIndex(l => /^\s+run: \|\s*$/.test(l))
  const indent = linhas[iRun + 1].match(/^\s*/)[0]
  const corpo = []
  for (const l of linhas.slice(iRun + 1)) {
    if (l.trim() !== '' && !l.startsWith(indent)) break
    corpo.push(l.slice(indent.length))
  }
  return corpo.join('\n')
}

const validar = (gameId, version) =>
  spawnSync('bash', ['-e', '-c', scriptDoPasso(DEPLOY_GAME, 'Validate inputs')], {
    env: { PATH: process.env.PATH, GAME_ID: gameId, VERSION: version },
    encoding: 'utf8',
  }).status

describe('workflows: inputs só por variável de ambiente', () => {
  test('há workflows para conferir', () => {
    expect(WORKFLOWS.length).toBeGreaterThan(0)
  })

  test.each(WORKFLOWS)(
    '%s: ${{ inputs / github.event }} só aparece como valor de env',
    (_nome, yaml) => {
      const linhas = yaml.split('\n').filter(l => /\$\{\{[^}]*\b(inputs|github\.event)\b/.test(l))
      for (const l of linhas) expect(l).toMatch(/^\s+[A-Z][A-Z0-9_]*:\s*\$\{\{[^}]*\}\}\s*$/)
    }
  )
})

describe('deploy_game.yml', () => {
  test('o primeiro passo valida os inputs', () => {
    const passos = [...DEPLOY_GAME.matchAll(/^\s+- name: (.+)$/gm)].map(m => m[1])
    expect(passos[0]).toBe('Validate inputs')
  })

  test('GAME_ID e VERSION só aparecem entre aspas nos comandos', () => {
    const usos = DEPLOY_GAME.split('\n').filter(
      l => /\$(GAME_ID|VERSION)\b/.test(l) && !/^\s+(GAME_ID|VERSION):/.test(l)
    )
    expect(usos.length).toBeGreaterThan(0)
    for (const l of usos) {
      for (const m of l.matchAll(/\$(GAME_ID|VERSION)\b/g)) {
        const antes = l.slice(0, m.index)
        // número ímpar de aspas duplas antes do uso: está dentro de uma string
        expect((antes.match(/"/g) || []).length % 2).toBe(1)
      }
    }
  })

  test('aceita o formato que o backend gera', () => {
    expect(validar('fx3YwKli0BtfsG2OBZwv', '20250713153206')).toBe(0)
  })

  test.each([
    ['', '20250713153206', 'game_id vazio'],
    ['a b', '20250713153206', 'espaço'],
    ['abc;x', '20250713153206', 'ponto e vírgula'],
    ['../x', '20250713153206', 'barra e ponto'],
    ['abc\ndef', '20250713153206', 'quebra de linha'],
    ['a'.repeat(65), '20250713153206', 'game_id com 65 caracteres'],
    ['abc', '', 'version vazia'],
    ['abc', '2025071315320', '13 dígitos'],
    ['abc', '202507131532060', '15 dígitos'],
    ['abc', '2025071315320x', 'letra'],
    ['abc', '$(echo x)', 'texto que não é número'],
    ['abc', '20250713153206\nx', 'quebra de linha'],
  ])('recusa game_id=%j version=%j (%s)', (gameId, version) => {
    expect(validar(gameId, version)).toBe(1)
  })
})

describe('deploys de produção: autenticação no GCP', () => {
  const DEPLOYS = ['sync_deploy.yml', 'deploy_game.yml'].map(nome => [
    nome,
    fs.readFileSync(path.join(PASTA, nome), 'utf8'),
  ])

  /** Os passos `google-github-actions/auth`, com o `if` de cada um. */
  const passosDeAuth = yaml =>
    yaml
      .split(/\n(?=\s+- (?:name|uses):)/)
      .filter(p => p.includes('google-github-actions/auth@'))
      .map(p => (p.match(/^\s+if: (.+)$/m) || [])[1])

  test.each(DEPLOYS)('%s: WIF e chave são excludentes pela mesma variable', (_nome, yaml) => {
    expect(passosDeAuth(yaml)).toEqual([
      "vars.GCP_WIF_PROVIDER != ''",
      "vars.GCP_WIF_PROVIDER == ''",
    ])
  })

  test.each(DEPLOYS)('%s: o passo WIF usa as duas variables', (_nome, yaml) => {
    expect(yaml).toContain('workload_identity_provider: ${{ vars.GCP_WIF_PROVIDER }}')
    expect(yaml).toContain('service_account: ${{ vars.GCP_DEPLOY_SA }}')
    expect(yaml).toMatch(/id-token: '?write'?/)
  })
})

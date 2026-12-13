/**
 * Workflows do GitHub Actions: os valores de `inputs` e de `github.event`
 * entram nos comandos só por variável de ambiente, e o deploy de jogo confere
 * o formato dos inputs antes de qualquer outro passo.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import crypto from 'node:crypto'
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
  // O job `paridade` do sync_deploy (adapt2learn#589) entra nos DOIS projetos,
  // só para ler, com auth próprio; o teste dele mora em
  // scripts/paridade-de-ambientes.test.mjs. Aqui vale o auth do deploy.
  const semParidade = yaml => yaml.replace(/\n {2}paridade:\n[\s\S]*?(?=\n {2}[a-z-]+:\n)/, '\n')
  const DEPLOYS = ['sync_deploy.yml', 'deploy_game.yml'].map(nome => [
    nome,
    semParidade(fs.readFileSync(path.join(PASTA, nome), 'utf8')),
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

// ADR 0009 do backend (#184 passo 3): versão imutável no bucket, apelido sem
// apagar as versões, e o Hosting sem as pastas de versão.
describe('deploy_game.yml: versão imutável e apelido', () => {
  const passos = DEPLOY_GAME.split(/\n(?=\s+- name:)/)
  const passo = nome => passos.find(p => p.includes(`- name: ${nome}`)) || ''
  const ordem = nome => passos.findIndex(p => p.includes(`- name: ${nome}`))

  test('mede os caminhos antes de qualquer envio ao bucket', () => {
    expect(ordem('Medir caminhos da versão')).toBeGreaterThan(-1)
    expect(ordem('Medir caminhos da versão')).toBeLessThan(
      ordem('Sync versioned game to GCS (imutável)')
    )
    expect(ordem('Medir caminhos da versão')).toBeLessThan(
      ordem('Sync alias (versão padrão) to GCS')
    )
    expect(passo('Medir caminhos da versão')).toContain('scripts/recusar-caminho-absoluto.mjs')
  })

  // ADR 0012 passo 4 (#162): manifesto inválido recusa antes de publicar.
  test('confere o game.json antes de qualquer envio ao bucket, sem continue-on-error', () => {
    const nome = 'Conferir o manifesto da versão (game.json)'
    expect(ordem(nome)).toBeGreaterThan(-1)
    expect(ordem(nome)).toBeLessThan(ordem('Sync versioned game to GCS (imutável)'))
    expect(ordem(nome)).toBeLessThan(ordem('Sync alias (versão padrão) to GCS'))
    const p = passo(nome)
    expect(p).toContain('node scripts/manifesto-do-jogo.mjs "$RUNNER_TEMP/jogo/versao"')
    expect(p).toContain('--id "$GAME_ID" --versao "$VERSION"')
    expect(p).not.toContain('continue-on-error')
  })

  // ADR 0014 passo 2 (#183): o cadastro do jogo chega por input, por env, e
  // tem o formato conferido antes de tudo.
  test('alternativas_aceitas: input com padrão numerica, por env, validado e passado ao manifesto', () => {
    expect(DEPLOY_GAME).toMatch(/alternativas_aceitas:\n(?: {8}.+\n)*? {8}default: 'numerica'/)
    expect(DEPLOY_GAME).toContain(
      'ALTERNATIVAS_ACEITAS: ${{ github.event.inputs.alternativas_aceitas }}'
    )
    expect(passo('Validate inputs')).toContain(
      '"$ALTERNATIVAS_ACEITAS" =~ ^((numerica|texto)(,(numerica|texto))*)?$'
    )
    expect(passo('Conferir o manifesto da versão (game.json)')).toContain(
      '--alternativas-aceitas "$ALTERNATIVAS_ACEITAS"'
    )
  })

  // ADR 0015 passo 1 (#186): chave em StreamingAssets recusa antes de publicar.
  test('recusa chave em StreamingAssets antes de qualquer envio, sem continue-on-error', () => {
    const nome = 'Recusar chave ou dado pessoal em StreamingAssets'
    expect(ordem(nome)).toBeGreaterThan(-1)
    expect(ordem(nome)).toBeLessThan(ordem('Sync versioned game to GCS (imutável)'))
    expect(ordem(nome)).toBeLessThan(ordem('Sync alias (versão padrão) to GCS'))
    expect(passo(nome)).toContain(
      'node scripts/recusar-chave-no-jogo.mjs "$RUNNER_TEMP/jogo/versao"'
    )
    expect(passo(nome)).not.toContain('continue-on-error')
  })

  // fe#236: a escrita da versão é do scripts/publicar-versao.mjs (sem -d, stat
  // antes, marcador por último, numa cópia da pasta: publicar-versao.test.mjs).
  test('a versão vai para public/games/<id>/<versao> pelo publicar-versao, comprimindo só com a variable', () => {
    const p = passo('Sync versioned game to GCS (imutável)')
    expect(p).toContain(
      'node scripts/publicar-versao.mjs --bucket adapt2learn-api.firebasestorage.app'
    )
    expect(p).toContain('--id "$GAME_ID" --versao "$VERSION" --pasta "$RUNNER_TEMP/jogo/versao"')
    expect(p).toContain('COMPRIMIR: ${{ vars.JOGOS_COMPRIMIDOS }}')
    expect(p).toContain(
      'if [ "$COMPRIMIR" = "on" ]; then extra=(--comprimir --site https://adapt2learn-api.web.app); fi'
    )
    expect(p).not.toContain('gsutil -m rsync -r "$RUNNER_TEMP')
  })

  test('o apelido usa -d, mas deixa as pastas de versão de fora', () => {
    const p = passo('Sync alias (versão padrão) to GCS')
    expect(p).toMatch(/rsync -d -r -x '\^\[0-9\]\{14\}\/'/)
  })

  // #184 passo 4 (ADR 0009 §4): publicar um jogo não builda nem republica a
  // SPA, salvo enquanto a produção ainda serve os jogos pelo Hosting (a trava
  // não passa): aí os estáticos ficam na frente do rewrite, e o Hosting precisa
  // do apelido novo, como antes da #81.
  test('o build e o Hosting só rodam quando a trava não passa', () => {
    const condicionais = [
      'Sync all public/games from GCS (regime antigo)',
      'Install & Build frontend (regime antigo)',
      'Deploy to Firebase Hosting (regime antigo)',
    ]
    for (const nome of condicionais) {
      expect(passo(nome)).toContain("if: steps.trava.outputs.pronta != 'true'")
    }
    const comBuild = passos.filter(p =>
      /npm run build|firebase-tools[^\n]*deploy|rsync[^\n]*public\/games$/m.test(p)
    )
    expect(comBuild.length).toBeGreaterThan(0)
    for (const p of comBuild) expect(p).toContain("if: steps.trava.outputs.pronta != 'true'")
  })

  test('a trava roda depois do apelido no bucket, e saída inesperada falha', () => {
    const p = passo('Trava dos jogos (a produção já serve os jogos do bucket?)')
    expect(p).toContain(
      'node scripts/trava-dos-jogos.mjs --bucket adapt2learn-api.firebasestorage.app'
    )
    expect(p).toContain('0) echo "pronta=true"')
    expect(p).toContain('1) echo "pronta=false"')
    expect(p).toMatch(/\*\) echo "::error::[^\n]*exit 1/)
    expect(ordem('Trava dos jogos (a produção já serve os jogos do bucket?)')).toBeGreaterThan(
      ordem('Sync alias (versão padrão) to GCS')
    )
    expect(ordem('Deploy to Firebase Hosting (regime antigo)')).toBeGreaterThan(
      ordem('Trava dos jogos (a produção já serve os jogos do bucket?)')
    )
  })
})

// #184 passo 4 (ADR 0009 §4): os jogos saem do build; /games/** cai sempre na
// serveGame, que serve do bucket.
describe('sync e homologação: o Hosting não leva jogo nenhum', () => {
  test.each([['sync_deploy.yml'], ['deploy_homologacao.yml']])(
    '%s não traz public/games do bucket',
    nome => {
      const yaml = fs.readFileSync(path.join(PASTA, nome), 'utf8')
      expect(yaml).not.toMatch(/rsync[^\n]*public\/games/)
      expect(yaml).not.toMatch(/mkdir -p public\/games/)
      expect(yaml).toMatch(/npm run build/)
    }
  )

  test('o firebase.json manda /games/** para a serveGame', () => {
    const fb = JSON.parse(fs.readFileSync(path.join(PASTA, '..', '..', 'firebase.json'), 'utf8'))
    expect(fb.hosting.rewrites).toContainEqual({ source: '/games/**', function: 'serveGame' })
  })

  test('o padrão de exclusão casa a pasta de versão e não o apelido', () => {
    const re = /^[^/]+\/[0-9]{14}\//
    expect(re.test('abc/20250713153206/Build/x.js')).toBe(true)
    expect(re.test('abc/Build/x.js')).toBe(false)
    expect(re.test('abc/2025/x.js')).toBe(false)
    expect(/^[0-9]{14}\//.test('20250713153206/index.html')).toBe(true)
    expect(/^[0-9]{14}\//.test('Build/x.js')).toBe(false)
  })
})

describe('deploy_servegame.yml: o código que vai ao ar é o revisado', () => {
  const yaml = fs.readFileSync(path.join(PASTA, 'deploy_servegame.yml'), 'utf8')
  const sha = arquivo =>
    crypto
      .createHash('sha256')
      .update(fs.readFileSync(path.join(PASTA, '..', '..', 'functions', arquivo)))
      .digest('hex')

  test.each([
    ['HASH_DO_AR', 'index.js'],
    ['HASH_DO_CAMINHO', 'caminho.js'],
  ])('%s é o sha256 de functions/%s', (variavel, arquivo) => {
    const m = yaml.match(new RegExp(`${variavel}: ([0-9a-f]{64})`))
    expect(m?.[1]).toBe(sha(arquivo))
  })

  test('a serveGame que vai ao ar diz que serve gzip gravado (fe#236)', () => {
    const index = fs.readFileSync(path.join(PASTA, '..', '..', 'functions', 'index.js'), 'utf8')
    expect(index).toContain('res.setHeader("X-ServeGame-Gzip", "1")')
  })

  test('o smoke usa um id no formato aceito, para chegar ao bucket', () => {
    const m = yaml.match(/\/games\/([^/]+)\/nao-existe\.txt/)
    expect(m?.[1]).toMatch(/^[A-Za-z0-9]{1,64}$/)
  })
  // fe#234: o build.wasm do Gael passa de 32 MiB e chegou cortado em produção.
  test('URL assinada por variable, sem apagar as outras variáveis da function', () => {
    expect(yaml).toContain('URL_ASSINADA: ${{ vars.SERVEGAME_URL_ASSINADA }}')
    expect(yaml).toContain('--update-env-vars "ARQUIVO_GRANDE_POR_URL_ASSINADA=${URL_ASSINADA}"')
    const semComentario = yaml.replace(/^\s*#.*$/gm, '')
    expect(semComentario).not.toMatch(/--set-env-vars|--clear-env-vars|--remove-env-vars/)
    // vazia: não passa nada; só on/off
    expect(yaml).toMatch(/if \[ -n "\$URL_ASSINADA" \]/)
    expect(yaml).toMatch(/on\|off\)/)
  })

  test('smoke de arquivo grande depois do deploy', () => {
    const i = yaml.indexOf('--so-arquivos-grandes')
    expect(i).toBeGreaterThan(yaml.indexOf('Deploy serveGame (produção'))
    expect(yaml).toContain('node scripts/trava-dos-jogos.mjs --bucket "$BUCKET" --site "$SITE"')
  })
})

// front #82: E2E da homologação, depois do deploy, desligado por variable, sem
// trace (repositório público) e nunca contra a produção.
describe('deploy_homologacao.yml: job e2e (homologação)', () => {
  const yaml = fs.readFileSync(path.join(PASTA, 'deploy_homologacao.yml'), 'utf8')
  const job = yaml.slice(yaml.indexOf('\n  e2e:'))

  test('existe, depende do deploy e só roda com STAGING_E2E=on', () => {
    expect(job).toContain('name: e2e (homologação)')
    expect(job).toMatch(/needs: \[deploy\]/)
    expect(job).toContain("vars.STAGING_E2E == 'on'")
    expect(job).toContain("needs.deploy.result == 'success'")
    expect(job).toContain('environment: homologacao')
  })

  test('roda sem trace e, em falha, sobe só as capturas .png', () => {
    expect(job).toContain('npx playwright test --trace off')
    expect(job).toMatch(/if: failure\(\)\s+uses: actions\/upload-artifact/)
    // O error-context.md e o relatório HTML guardam o valor do campo de senha.
    expect(job).toMatch(/path: test-results\/\*\*\/\*\.png/)
    expect(job).not.toMatch(/playwright-report|error-context/)
  })

  test('recusa alvo de produção antes de rodar', () => {
    expect(job).toContain('*adapt2learn-api*')
    expect(job.indexOf('Conferir o alvo')).toBeLessThan(job.indexOf('npx playwright test'))
  })

  test('as senhas só entram por secrets, no env', () => {
    expect(job).toContain('E2E_ALUNO_SENHA: ${{ secrets.HOMOLOG_SENHA_ALUNO }}')
    expect(job).toContain('E2E_PROFESSOR_SENHA: ${{ secrets.HOMOLOG_SENHA_PROFESSOR }}')
    expect(job).toContain('E2E_COORDENACAO_SENHA: ${{ secrets.HOMOLOG_SENHA_COORDENACAO }}')
    expect(job).toContain('E2E_ADMIN_SENHA: ${{ secrets.HOMOLOG_SENHA_ADMIN }}')
    expect(job).not.toMatch(/echo[^\n]*\$\{?E2E_\w*SENHA/)
  })

  test('aquece o backend antes do Playwright e depois de conferir o alvo (#114)', () => {
    const aquece = job.indexOf('node scripts/e2e/aquecer.mjs')
    expect(aquece).toBeGreaterThan(job.indexOf('Conferir o alvo'))
    expect(aquece).toBeLessThan(job.indexOf('npx playwright test'))
  })

  test('devolve a semente antes do Playwright, com os scripts do backend (#195, #225)', () => {
    const reset = job.indexOf('Aluno sem escola e escola de piloto de volta à semente')
    expect(reset).toBeGreaterThan(job.indexOf('Conferir o alvo'))
    expect(reset).toBeLessThan(job.indexOf('npx playwright test'))
    const script = scriptDoPasso(job, 'Aluno sem escola e escola de piloto de volta à semente')
    expect(script).toContain('python -m scripts.resetar_aluno_sem_escola')
    expect(script).toContain('python -m scripts.resetar_escola_piloto')
    // #225: a mesa do professor e as 8 semanas das turmas, contadas de agora.
    expect(script).toContain('python -m scripts.preparar_mesa_do_professor')
    // Recusa a produção antes de instalar e rodar qualquer coisa.
    expect(script).toMatch(/''\|adapt2learn-api\)[^\n]*exit 1/)
    expect(script.indexOf('adapt2learn-api')).toBeLessThan(script.indexOf('uv venv'))
  })

  test('o checkout do backend traz o que os scripts da semente leem fora de scripts/ (#227)', () => {
    // perfil_da_semente monta o plano inteiro, que lê data/simulacao/itens.json:
    // sem a pasta, o reset morre com FileNotFoundError e o E2E nem começa.
    const checkout = job.slice(job.indexOf('repository: matheus-prandini/adapt2learn'))
    const pastas = /sparse-checkout: \|\n((?:\s+[\w/.-]+\n)+)/.exec(checkout)
    expect(pastas, 'sparse-checkout do backend').not.toBeNull()
    const lista = pastas[1].trim().split(/\s+/)
    expect(lista).toEqual(expect.arrayContaining(['scripts', 'app/core', 'data/simulacao']))
  })

  test('o token do backend entra só no checkout, sem ficar no git (#195)', () => {
    const usos = job.match(/secrets\.BACKEND_LEITURA_TOKEN/g) ?? []
    // Um no checkout; o outro só diz se o secret existe.
    expect(usos).toHaveLength(2)
    expect(job).toContain("TEM_LEITURA_DO_BACKEND: ${{ secrets.BACKEND_LEITURA_TOKEN != '' }}")
    const checkout = job.slice(job.indexOf('Scripts de reset da semente (backend)'))
    expect(checkout.slice(0, 500)).toMatch(/token: \$\{\{ secrets\.BACKEND_LEITURA_TOKEN \}\}/)
    expect(checkout.slice(0, 500)).toContain('persist-credentials: false')
    // Sem o secret, avisa e segue: o resto do E2E roda.
    expect(job).toContain("if: env.TEM_LEITURA_DO_BACKEND != 'true'")
  })

  test('o reset entra no GCP pela conta da homologação, nunca da produção (#195)', () => {
    expect(job).toMatch(/permissions:\s+contents: read\s+(#[^\n]*\n\s+)*id-token: write/)
    const auth = job.slice(job.indexOf('Entrar no GCP da homologação (reset da semente)'))
    expect(auth.slice(0, 400)).toContain('vars.STAGING_WIF_PROVIDER')
    expect(auth.slice(0, 400)).toContain('vars.STAGING_DEPLOY_SA')
    expect(auth.slice(0, 400)).not.toMatch(/vars\.(GCP_|PROD_)/)
  })

  test('o job de PR (ci.yml) não roda o Playwright', () => {
    const ci = fs.readFileSync(path.join(PASTA, 'ci.yml'), 'utf8')
    expect(ci).not.toMatch(/playwright/i)
  })
})

describe('playwright.config.js', () => {
  const cfg = fs.readFileSync(path.join(PASTA, '..', '..', 'playwright.config.js'), 'utf8')
  test('um worker, sem trace nem vídeo, captura só em falha, só e2e/*.spec.js', () => {
    expect(cfg).toMatch(/workers: 1/)
    expect(cfg).toMatch(/trace: 'off'/)
    expect(cfg).toMatch(/video: 'off'/)
    expect(cfg).toMatch(/screenshot: 'only-on-failure'/)
    expect(cfg).toMatch(/testDir: 'e2e'/)
    expect(cfg).toMatch(/testMatch: '\*\*\/\*\.spec\.js'/)
  })
  test('sem relatório HTML (copiaria o valor do campo de senha)', () => {
    expect(cfg).toMatch(/reporter: \[\['list'\]\]/)
    expect(cfg).not.toMatch(/'html'/)
  })
})

// front #84: cópia das versões ativas, de uma vez. Ensaio por padrão, produção
// só por escolha explícita, nunca apaga.
describe('copiar_versoes_ativas.yml', () => {
  const yaml = fs.readFileSync(path.join(PASTA, 'copiar_versoes_ativas.yml'), 'utf8')

  test('só manual', () => {
    expect(yaml).toMatch(/^on:\n {2}workflow_dispatch:/m)
    expect(yaml).not.toMatch(/schedule:|push:|pull_request:/)
  })

  test('o padrão é ensaio na homologação', () => {
    expect(yaml).toMatch(/aplicar:[\s\S]*?type: boolean\s+default: false/)
    expect(yaml).toMatch(/ambiente:[\s\S]*?default: homologacao/)
  })

  test('--aplicar só quando o input é exatamente true', () => {
    expect(yaml).toContain('true) modo="--aplicar"')
    expect(yaml).toContain('false) modo="" ;;')
  })

  test('a homologação recusa bucket de produção', () => {
    expect(yaml).toContain('*adapt2learn-api*) echo "::error::O bucket da homologação aponta')
  })

  test('não escreve no bucket por conta própria: só o script, que não usa -d', () => {
    expect(yaml).not.toMatch(/gsutil|gcloud storage (cp|rsync|rm)/)
    expect(yaml).toContain('node scripts/copiar-versoes-ativas.mjs --bucket "$BUCKET" $MODO')
  })
  test('do_apelido: desligado por padrão, só na homologação, jogo só com letras e números', () => {
    expect(yaml).toMatch(/do_apelido:[\s\S]*?type: boolean\s+default: false/)
    expect(yaml).toContain('if [ "$AMBIENTE" != "homologacao" ]; then')
    expect(yaml).toContain('modo="$modo --do-apelido"')
    expect(yaml).toContain('[[ "$JOGO" =~ ^[A-Za-z0-9]{1,64}$ ]]')
    // o id vem por env, nunca interpolado direto no script
    expect(yaml).toContain('JOGO: ${{ github.event.inputs.jogo }}')
    expect(yaml).not.toMatch(/run:[\s\S]*\$\{\{ github\.event\.inputs\.jogo \}\}/)
  })
})

describe('sync_deploy.yml: trava dos jogos (#184 passo 4)', () => {
  const yaml = fs.readFileSync(path.join(PASTA, 'sync_deploy.yml'), 'utf8')
  const passo =
    'node scripts/trava-dos-jogos.mjs --bucket adapt2learn-api.firebasestorage.app --site https://adapt2learn-api.web.app'

  test('a trava roda no deploy de produção, sem if que a pule', () => {
    expect(yaml).toContain(passo)
    const bloco = yaml.slice(yaml.lastIndexOf('- name:', yaml.indexOf(passo)), yaml.indexOf(passo))
    expect(bloco).not.toMatch(/\bif:|continue-on-error/)
  })

  test('a trava vem antes do deploy no Hosting', () => {
    expect(yaml.indexOf(passo)).toBeGreaterThan(-1)
    expect(yaml.indexOf(passo)).toBeLessThan(yaml.indexOf('firebase-tools@'))
  })
})

// #181 (ADR 0013 do backend, passo 4b): produção só por tag conferida, e o
// build é do sha da tag, nunca da ponta da main.
describe('sync_deploy.yml: produção só por tag conferida (#181)', () => {
  const yaml = fs.readFileSync(path.join(PASTA, 'sync_deploy.yml'), 'utf8')
  const jobs = yaml.split(/\n(?= {2}[a-z][a-z0-9-]*:\n)/)
  const job = nome => jobs.find(j => j.startsWith(`  ${nome}:`)) || ''

  test('o Run workflow exige a tag', () => {
    expect(yaml).toMatch(
      /workflow_dispatch:\n {4}inputs:\n {6}tag:\n(?: {8}.+\n)*? {8}required: true/
    )
  })

  test('a tag chega ao conferidor por env, na main, antes de qualquer build', () => {
    const t = job('tag')
    expect(t).toContain('TAG_PEDIDA: ${{ inputs.tag }}')
    expect(t).toContain('run: node scripts/promover-por-tag.mjs')
    expect(t).toContain("if: github.ref == 'refs/heads/main'")
    expect(t).not.toMatch(/npm (ci|run build)|firebase-tools|id-token/)
  })

  test('o conferidor só lê: contents e actions read', () => {
    const t = job('tag')
    expect(t).toMatch(/permissions:\n {6}contents: read\n {6}actions: read\n/)
  })

  test('nenhum checkout de produção pega a ponta: build no sha da tag, conferidor só scripts/', () => {
    const b = job('build-deploy')
    expect(b).toMatch(/needs: \[tag, paridade\]/)
    expect(b).toContain("if: needs.tag.outputs.publicar == 'true' && needs.tag.outputs.sha != ''")
    const checkouts = yaml
      .split(/\n(?=\s+- (?:name|uses):)/)
      .filter(p => p.includes('actions/checkout@'))
    // tag (scripts), paridade (scripts daqui e do backend) e o build (sha da tag).
    expect(checkouts).toHaveLength(4)
    for (const c of checkouts) {
      const doBuild = c.includes('ref: ${{ needs.tag.outputs.sha }}')
      const soScripts = /sparse-checkout: scripts\s*$/.test(c)
      expect(doBuild || soScripts).toBe(true)
    }
    expect(b).toContain('ref: ${{ needs.tag.outputs.sha }}')
  })

  test('a versão do build é a da tag, e a trava vem antes do build', () => {
    const b = job('build-deploy')
    expect(b).toMatch(
      /A2L_VERSAO_SHA: \$\{\{ needs\.tag\.outputs\.sha \}\}\n {8}run: npm run build/
    )
    expect(b.indexOf('scripts/trava-dos-jogos.mjs')).toBeGreaterThan(-1)
    expect(b.indexOf('scripts/trava-dos-jogos.mjs')).toBeLessThan(b.indexOf('npm run build'))
  })

  test('o aviso de "homologação em outra versão" saiu: a tag já prova', () => {
    expect(yaml).not.toContain('o-que-publicar.mjs')
    expect(yaml).not.toContain('HOMOLOGACAO_CONFIGURADA')
  })
})

// #191: a variável que liga a URL assinada chega à function da homologação
// por env, e vazia mantém o stream.
describe('deploy_homologacao.yml: URL assinada da serveGame (#191)', () => {
  const yaml = fs.readFileSync(path.join(PASTA, 'deploy_homologacao.yml'), 'utf8')
  test('a variable entra por env e vai no --set-env-vars da function', () => {
    expect(yaml).toContain('URL_ASSINADA: ${{ vars.STAGING_SERVEGAME_URL_ASSINADA }}')
    expect(yaml).toContain('@ARQUIVO_GRANDE_POR_URL_ASSINADA=${URL_ASSINADA}"')
  })
})

describe('deploy_homologacao.yml: cópia das versões ativas (#184 passo 4)', () => {
  const yaml = fs.readFileSync(path.join(PASTA, 'deploy_homologacao.yml'), 'utf8')
  const passo = 'node scripts/copiar-versoes-ativas.mjs --bucket "$BUCKET" --aplicar'

  test('copia no lote da homologação, antes do Hosting e do E2E', () => {
    expect(yaml).toContain(passo)
    expect(yaml.indexOf(passo)).toBeLessThan(yaml.indexOf('name: Deploy Hosting (homologação)'))
    expect(yaml.indexOf(passo)).toBeLessThan(yaml.indexOf('e2e:'))
  })

  test('recusa bucket vazio ou de produção no próprio passo', () => {
    const bloco = yaml.slice(yaml.indexOf('name: Copiar as versões ativas'), yaml.indexOf(passo))
    expect(bloco).toContain(
      '\'\'|*adapt2learn-api*) echo "::error::Bucket da cópia não é o da homologação."; exit 1'
    )
  })

  test('o BUCKET do job é o da homologação, nunca uma constante', () => {
    expect(yaml).toMatch(/^ {6}BUCKET: \$\{\{ vars\.STAGING_STORAGE_BUCKET \}\}$/m)
  })

  test('produção não copia sozinha', () => {
    const prod = fs.readFileSync(path.join(PASTA, 'sync_deploy.yml'), 'utf8')
    expect(prod).not.toContain('copiar-versoes-ativas.mjs')
  })
})

describe('medir_jogos.yml (#161)', () => {
  const yaml = fs.readFileSync(path.join(PASTA, 'medir_jogos.yml'), 'utf8')

  test('só manual, e o padrão é a homologação', () => {
    expect(yaml).toMatch(/^on:\n {2}workflow_dispatch:/m)
    expect(yaml).not.toMatch(/schedule:|push:|pull_request:/)
    expect(yaml).toMatch(/ambiente:[\s\S]*?default: homologacao/)
  })

  test('a homologação recusa bucket de produção e lê do bucket escolhido', () => {
    expect(yaml).toContain('*adapt2learn-api*) echo "::error::O bucket da homologação aponta')
    expect(yaml).toContain('"gs://$BUCKET/public/games"')
  })

  test('só lê o bucket: rsync para o disco, nada de escrita', () => {
    expect(yaml).toMatch(
      /gsutil -m rsync -r \\\n\s+"gs:\/\/\$BUCKET\/public\/games" \\\n\s+"\$RUNNER_TEMP\/jogos"/
    )
    expect(yaml).not.toMatch(/gsutil (-m )?(cp|rm|mv)|gcloud storage (cp|rm|mv)|rsync[^\n]*-d\b/)
  })

  test('cada ambiente autentica com a sua conta', () => {
    expect(yaml).toContain("if: github.event.inputs.ambiente == 'homologacao'")
    expect(yaml).toContain('workload_identity_provider: ${{ vars.STAGING_WIF_PROVIDER }}')
    expect(yaml).toMatch(
      /if: github\.event\.inputs\.ambiente == 'producao' && vars\.GCP_WIF_PROVIDER != ''/
    )
  })
})

describe('faixa de homologação (#154)', () => {
  it('só o deploy da homologação define VITE_AMBIENTE, e com o valor da faixa', () => {
    const definem = WORKFLOWS.filter(([, yaml]) => /\bVITE_AMBIENTE\s*:/.test(yaml)).map(
      ([nome]) => nome
    )
    expect(definem).toEqual(['deploy_homologacao.yml'])
    const [, yaml] = WORKFLOWS.find(([nome]) => nome === 'deploy_homologacao.yml')
    expect(yaml).toMatch(/^\s+VITE_AMBIENTE: homologacao\s*$/m)
  })
  it('o deploy de produção não define VITE_AMBIENTE', () => {
    const [, yaml] = WORKFLOWS.find(([nome]) => nome === 'sync_deploy.yml')
    expect(yaml).not.toMatch(/VITE_AMBIENTE/)
  })
})

// #180 (ADR 0013 do backend, passo 3): tag homolog-* só com deploy e E2E
// verdes, com o sha do backend que o E2E testou; só esse job escreve.
describe('deploy_homologacao.yml: tag da homologação', () => {
  const yaml = fs.readFileSync(path.join(PASTA, 'deploy_homologacao.yml'), 'utf8')
  const jobs = yaml.split(/\n(?= {2}[a-z][a-z0-9-]*:\n)/)
  const job = nome => jobs.find(j => j.startsWith(`  ${nome}:`)) || ''

  test('roda depois do deploy e do e2e, só com os dois success, na main', () => {
    const j = job('tag-homologacao')
    expect(j).toContain('needs: [deploy, e2e]')
    expect(j).toContain("needs.deploy.result == 'success'")
    expect(j).toContain("needs.e2e.result == 'success'")
    expect(j).toContain("github.ref == 'refs/heads/main'")
  })

  test('só o job da tag tem contents: write', () => {
    const comEscrita = jobs
      .filter(j => /contents:\s*write/.test(j.replace(/^\s*#.*$/gm, '')))
      .map(j => j.match(/^ {2}([a-z0-9-]+):/)?.[1])
    expect(comEscrita).toEqual(['tag-homologacao'])
    expect(yaml.match(/^permissions:\n {2}contents: read/m)).not.toBeNull()
  })

  test('o e2e lê o sha do backend antes e depois, e entrega o testado', () => {
    const e2e = job('e2e')
    const antes = e2e.indexOf('Versão do backend antes do E2E')
    const playwright = e2e.indexOf('npx playwright test')
    const depois = e2e.indexOf('Versão do backend depois do E2E')
    expect(antes).toBeGreaterThan(-1)
    expect(antes).toBeLessThan(playwright)
    expect(depois).toBeGreaterThan(playwright)
    expect(e2e).toContain('--antes "$ANTES"')
    expect(e2e).toContain('backend_sha: ${{ steps.backend_depois.outputs.backend_testado }}')
  })

  test('a tag vai no sha do run, com o sha do backend por env', () => {
    const j = job('tag-homologacao')
    expect(j).toContain('BACKEND_SHA: ${{ needs.e2e.outputs.backend_sha }}')
    expect(j).toContain('marcar --sha "$GITHUB_SHA"')
    expect(j).toContain('--backend-sha "$BACKEND_SHA"')
    expect(j).toContain('fetch-depth: 0')
  })
})

// fe#236: gravar em gzip é opcional por ambiente, e recomprimir é um modo do
// workflow manual, com ensaio por padrão.
describe('copiar_versoes_ativas.yml e o lote da homologação: gzip (fe#236)', () => {
  const copiar = fs.readFileSync(path.join(PASTA, 'copiar_versoes_ativas.yml'), 'utf8')
  const homolog = fs.readFileSync(path.join(PASTA, 'deploy_homologacao.yml'), 'utf8')

  test('recomprimir é input desmarcado por padrão, e passa o site para a conferência', () => {
    expect(copiar).toMatch(
      /recomprimir:\n\s+description:[^\n]+\n\s+required: false\n\s+type: boolean\n\s+default: false/
    )
    expect(copiar).toContain('modo="$modo --recomprimir --site $site"')
    expect(copiar).toContain('modo="$modo --comprimir --site $site"')
    expect(copiar).toContain('COMPRIMIR_PRODUCAO: ${{ vars.JOGOS_COMPRIMIDOS }}')
    expect(copiar).toContain('COMPRIMIR_HOMOLOGACAO: ${{ vars.STAGING_JOGOS_COMPRIMIDOS }}')
  })

  test('a homologação comprime só com STAGING_JOGOS_COMPRIMIDOS=on, depois do deploy da serveGame', () => {
    expect(homolog).toContain('COMPRIMIR: ${{ vars.STAGING_JOGOS_COMPRIMIDOS }}')
    expect(homolog).toContain('extra=(--comprimir --site "https://${PROJECT_ID}.web.app")')
    expect(homolog.indexOf('Deploy serveGame (homologação)')).toBeLessThan(
      homolog.indexOf('node scripts/copiar-versoes-ativas.mjs --bucket "$BUCKET" --aplicar')
    )
  })
})

describe('triagem.yml (#257, par de adapt2learn#667)', () => {
  const TRIAGEM = fs.readFileSync(path.join(PASTA, 'triagem.yml'), 'utf8')

  test('roda na abertura e na reabertura de issue, com o script, sem segredo', () => {
    expect(TRIAGEM).toContain('types: [opened, reopened]')
    expect(TRIAGEM).toContain('scripts/triagem-por-evento.mjs')
    expect(TRIAGEM).toContain('issues: write')
    expect(TRIAGEM).not.toMatch(/secrets\./)
    expect(TRIAGEM).not.toMatch(/pull_request/)
  })
})

describe('linha-thread.yml (#256, par de adapt2learn#659)', () => {
  const LINHA = fs.readFileSync(path.join(PASTA, 'linha-thread.yml'), 'utf8')

  test('os quatro jobs, e merge-autonomo só sem escala-matheus', () => {
    for (const job of ['pr:', 'auditoria:', 'liberacao:', 'merge-autonomo:']) {
      expect(LINHA).toContain(`\n  ${job}`)
    }
    expect(LINHA).toMatch(/!contains\([^)]*'escala-matheus'\)/)
    expect(LINHA).toContain('scripts/linha-thread.mjs')
  })

  test('nenhum segredo, e só os jobs que escrevem pedem escrita', () => {
    expect(LINHA).not.toMatch(/secrets\./)
    const jobs = LINHA.split(/\n(?= {2}[a-z-]+:\n)/)
    const comEscrita = jobs.filter(j => /: write/.test(j)).map(j => j.trim().split(':')[0])
    expect(comEscrita.sort()).toEqual(['liberacao', 'merge-autonomo'])
  })

  test('os jobs que escrevem não fazem checkout do código da PR', () => {
    const job = nome => LINHA.slice(LINHA.indexOf(`\n  ${nome}:`) + 1).split(/\n {2}[a-z-]+:\n/)[0]
    expect(job('merge-autonomo')).not.toContain('actions/checkout')
    // liberação roda em evento de issue (código da main), nunca de PR.
    expect(job('liberacao')).toMatch(/github\.event_name == 'issues'/)
  })
})

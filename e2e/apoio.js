// Apoio dos testes E2E da homologação (front #82). Só contas sintéticas da
// semente do backend (scripts/homologacao_sintetica.py); as senhas vêm do
// ambiente (secrets do environment `homologacao`) e nunca são impressas.
import { expect, test } from '@playwright/test'
import { jogoParaOFluxo, motivoDoLoginQueFalhou } from '../scripts/e2e/regras.mjs'

const DOMINIO = 'homologacao.example.com'

export const CONTAS = {
  aluno: {
    email: process.env.E2E_ALUNO_EMAIL || `aluno1.sintetico@${DOMINIO}`,
    senha: process.env.E2E_ALUNO_SENHA || '',
    senhaEm: 'E2E_ALUNO_SENHA',
  },
  // Aluno da escola com oferta restrita a um jogo (front #132, adapt2learn#353).
  // Mesma senha do aluno 1: a semente usa o mesmo secret para os dois.
  alunoDaOferta: {
    email: process.env.E2E_ALUNO_DA_OFERTA_EMAIL || `aluno.oferta.sintetico@${DOMINIO}`,
    senha: process.env.E2E_ALUNO_SENHA || '',
    senhaEm: 'E2E_ALUNO_SENHA',
  },
  // Aluno sem escola (front #136, adapt2learn#353): entra pela primeira vez
  // por código de turma. O smoke do backend devolve o perfil dele ao da
  // semente a cada lote (scripts/resetar_aluno_sem_escola.py).
  alunoSemEscola: {
    email: process.env.E2E_ALUNO_SEM_ESCOLA_EMAIL || `aluno-sem-escola@${DOMINIO}`,
    senha: process.env.E2E_ALUNO_SENHA || '',
    senhaEm: 'E2E_ALUNO_SENHA',
  },
  professor: {
    email: process.env.E2E_PROFESSOR_EMAIL || `professor.sintetico@${DOMINIO}`,
    senha: process.env.E2E_PROFESSOR_SENHA || '',
    senhaEm: 'E2E_PROFESSOR_SENHA',
  },
  // Coordenação (school_admin) da escola sintética (front #130/#133, adapt2learn#353).
  coordenacao: {
    email: process.env.E2E_COORDENACAO_EMAIL || `coordenacao.sintetica@${DOMINIO}`,
    senha: process.env.E2E_COORDENACAO_SENHA || '',
    senhaEm: 'E2E_COORDENACAO_SENHA',
  },
  // Admin da plataforma: papel admin com a marca platform_admin (front #131).
  admin: {
    email: process.env.E2E_ADMIN_EMAIL || `admin.sintetico@${DOMINIO}`,
    senha: process.env.E2E_ADMIN_SENHA || '',
    senhaEm: 'E2E_ADMIN_SENHA',
  },
}

/** Recusa conta fora do domínio sintético: o E2E nunca entra como gente real. */
function conferirConta(conta, quem) {
  if (!conta.email.endsWith(`@${DOMINIO}`)) {
    throw new Error(`a conta de ${quem} do E2E tem de ser @${DOMINIO} (sintética)`)
  }
  if (!conta.senha) {
    throw new Error(`falta a senha de ${quem} (${conta.senhaEm})`)
  }
}

/** Entra por e-mail e senha e espera o painel inicial. */
export async function entrar(page, quem) {
  const conta = CONTAS[quem]
  conferirConta(conta, quem)
  await page.goto('/login')
  await page.getByRole('tab', { name: 'E-mail' }).click()
  await page.locator('input[type="email"]').fill(conta.email)
  await page.locator('input[type="password"]').fill(conta.senha)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  // O que vier primeiro: o painel ou o alerta de erro da tela de login (front
  // #110). Com o alerta, o teste falha com o texto dele no log, para não
  // depender da captura .png. Só o papel e o texto do alerta saem: nunca o
  // e-mail nem a senha (o log é público).
  const painel = page.getByRole('heading', { name: /^Olá,/ })
  const alerta = page.getByRole('alert')
  await expect(painel.or(alerta).first()).toBeVisible()
  if (await alerta.first().isVisible()) {
    const texto = await alerta.first().innerText()
    throw new Error(motivoDoLoginQueFalhou(quem, texto, conta))
  }
  await expect(painel).toBeVisible()
}

/** Escolhe a opção pelo texto, se existir; senão a primeira de verdade. */
export async function escolherOpcao(select, preferida) {
  await expect(select).toBeEnabled()
  const opcoes = await select
    .locator('option')
    .evaluateAll(os => os.map(o => ({ valor: o.value, texto: o.textContent?.trim() ?? '' })))
  const validas = opcoes.filter(o => o.valor && !o.valor.startsWith('__'))
  expect(validas.length, 'o select não tem nenhuma opção').toBeGreaterThan(0)
  const alvo = validas.find(o => o.texto === preferida) ?? validas[0]
  await select.selectOption(alvo.valor)
  return alvo.texto
}

/**
 * Do painel até o jogo aberto, pelo caminho normal do aluno (já logado):
 * Jogar agora, escolha do jogo, disciplina e subárea se pedir, aquecimento se
 * houver. Com `preferido`, só aquele jogo; sem, o primeiro que a serveGame
 * aceita. Devolve null se o jogo não está na lista. `exemplos` são as
 * respostas de /api/warmup_example vistas no caminho.
 * @param {import('@playwright/test').Page} page
 * @param {string} [preferido]
 */
export async function abrirJogo(page, preferido) {
  const listaDeJogos = page.waitForResponse(
    r => new URL(r.url()).pathname === '/api/games' && r.request().method() === 'GET'
  )
  await page.getByText('Jogar agora').click()
  await expect(page).toHaveURL(/\/select$/)
  const jogo = jogoParaOFluxo(await (await listaDeJogos).json(), preferido)
  if (!jogo) return null

  await page.getByRole('button', { name: jogo.nome }).click()

  const disciplina = page.getByLabel('Disciplina')
  if (await disciplina.isVisible()) {
    await escolherOpcao(disciplina, 'Matemática')
    await escolherOpcao(page.getByLabel('Subárea'), 'Números')
  }

  // O aquecimento, quando o jogo tem, pede um exemplo; toda alternativa que
  // venha nele tem de ser numérica (os jogos não renderizam texto).
  const exemplos = []
  page.on('response', async r => {
    if (new URL(r.url()).pathname === '/api/warmup_example' && r.ok()) {
      exemplos.push(await r.json().catch(() => null))
    }
  })

  const aberturaDoJogo = page.waitForResponse(
    r =>
      r.request().isNavigationRequest() &&
      r.frame() === page.mainFrame() &&
      new URL(r.url()).pathname.startsWith(`/games/${jogo.id}/`),
    { timeout: 60_000 }
  )
  await page.getByRole('button', { name: 'Iniciar jogo' }).click()

  await test.step('aquecimento, se houver', async () => {
    const concluir = page.getByRole('button', { name: 'Concluir e jogar' })
    const pular = page.getByRole('button', { name: 'Pular aquecimento e jogar' })
    const noJogo = page.waitForURL(url => new URL(url).pathname.startsWith('/games/'), {
      timeout: 30_000,
    })
    // Quem não ganha a corrida é descartado em silêncio (sem rejeição solta).
    const primeiro = await Promise.race([
      concluir
        .waitFor({ timeout: 30_000 })
        .then(() => 'concluir')
        .catch(() => null),
      pular
        .waitFor({ timeout: 30_000 })
        .then(() => 'pular')
        .catch(() => null),
      noJogo.then(() => 'jogo').catch(() => null),
    ])
    expect(primeiro, 'nem aquecimento nem jogo depois de Iniciar').not.toBeNull()
    if (primeiro === 'concluir') await concluir.click()
    if (primeiro === 'pular') await pular.click()
  })

  const resposta = await aberturaDoJogo
  return { jogo, resposta, exemplos }
}

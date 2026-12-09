// Fluxo 1 (front #82): o aluno sintético entra, escolhe um jogo, passa pelo
// aquecimento e abre o jogo pela serveGame com os seis parâmetros na query.
//
// O jogo precisa ter id alfanumérico (o que a serveGame aceita): o da semente
// tem hífen e daria 404. `E2E_JOGO_ID` fixa um jogo real publicado na
// homologação; sem ela, vai o primeiro que serve.
import { expect, test } from '@playwright/test'
import { entrar, escolherOpcao } from './apoio.js'
import {
  alternativaNumerica,
  alternativasNoJson,
  jogoParaOFluxo,
  problemasDaUrlDoJogo,
} from '../scripts/e2e/regras.mjs'

test.describe('aluno até o jogo', () => {
  test('login, jogo, aquecimento e o jogo aberto com os seis parâmetros', async ({ page }) => {
    await entrar(page, 'aluno')

    const listaDeJogos = page.waitForResponse(
      r => new URL(r.url()).pathname === '/api/games' && r.request().method() === 'GET'
    )
    await page.getByText('Jogar agora').click()
    await expect(page).toHaveURL(/\/select$/)
    const jogo = jogoParaOFluxo(await (await listaDeJogos).json(), process.env.E2E_JOGO_ID)
    expect(jogo, 'nenhum jogo com id alfanumérico e path na homologação').not.toBeNull()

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
    expect(resposta.status(), 'a página do jogo respondeu com erro').toBeLessThan(400)
    // A URL da própria navegação, não page.url(): a resposta chega antes de a
    // navegação efetivar, e page.url() ainda pode ser o /warmup (front #120).
    expect(problemasDaUrlDoJogo(resposta.url(), jogo.id)).toEqual([])

    const alternativas = exemplos.flatMap(e => alternativasNoJson(e))
    const comTexto = alternativas.filter(a => !alternativaNumerica(a))
    expect(comTexto.length, 'alternativa com texto no aquecimento').toBe(0)
  })
})

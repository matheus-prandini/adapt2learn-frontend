// Fluxo 1 (front #82): o aluno sintético entra, escolhe um jogo e vai
// direto para ele pela serveGame com os seis parâmetros na query.
//
// O jogo precisa ter id alfanumérico (o que a serveGame aceita): o da semente
// tem hífen e daria 404. `E2E_JOGO_ID` fixa um jogo real publicado na
// homologação; sem ela, vai o primeiro que serve.
import { expect, test } from './rastreio.js'
import { abrirJogo, entrar } from './apoio.js'
import { problemasDaUrlDoJogo } from '../scripts/e2e/regras.mjs'

test.describe('aluno até o jogo', () => {
  test('login, escolha e o jogo aberto direto, com os seis parâmetros', async ({ page }) => {
    await entrar(page, 'aluno')

    const aberto = await abrirJogo(page, process.env.E2E_JOGO_ID)
    expect(aberto, 'nenhum jogo com id alfanumérico e path na homologação').not.toBeNull()
    const { jogo, resposta } = aberto
    expect(resposta.status(), 'a página do jogo respondeu com erro').toBeLessThan(400)
    // A URL da própria navegação, não page.url(): a resposta chega antes de a
    // navegação efetivar, e page.url() ainda pode ser o /select (front #120).
    expect(problemasDaUrlDoJogo(resposta.url(), jogo.id)).toEqual([])
  })
})

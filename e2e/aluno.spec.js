// Fluxo 1 (front #82): o aluno sintético entra, escolhe um jogo, passa pelo
// aquecimento e abre o jogo pela serveGame com os seis parâmetros na query.
//
// O jogo precisa ter id alfanumérico (o que a serveGame aceita): o da semente
// tem hífen e daria 404. `E2E_JOGO_ID` fixa um jogo real publicado na
// homologação; sem ela, vai o primeiro que serve.
import { expect, test } from '@playwright/test'
import { abrirJogo, entrar } from './apoio.js'
import {
  alternativaNumerica,
  alternativasNoJson,
  problemasDaUrlDoJogo,
} from '../scripts/e2e/regras.mjs'

test.describe('aluno até o jogo', () => {
  test('login, jogo, aquecimento e o jogo aberto com os seis parâmetros', async ({ page }) => {
    await entrar(page, 'aluno')

    const aberto = await abrirJogo(page, process.env.E2E_JOGO_ID)
    expect(aberto, 'nenhum jogo com id alfanumérico e path na homologação').not.toBeNull()
    const { jogo, resposta, exemplos } = aberto
    expect(resposta.status(), 'a página do jogo respondeu com erro').toBeLessThan(400)
    // A URL da própria navegação, não page.url(): a resposta chega antes de a
    // navegação efetivar, e page.url() ainda pode ser o /warmup (front #120).
    expect(problemasDaUrlDoJogo(resposta.url(), jogo.id)).toEqual([])

    const alternativas = exemplos.flatMap(e => alternativasNoJson(e))
    const comTexto = alternativas.filter(a => !alternativaNumerica(a))
    expect(comTexto.length, 'alternativa com texto no aquecimento').toBe(0)
  })
})

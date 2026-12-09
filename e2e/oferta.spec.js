// Fluxo 5 (front #132): o aluno da escola com oferta restrita vê só os jogos
// da oferta. A semente do backend (adapt2learn#353) grava a escola com a
// oferta de um jogo e um segundo jogo que fica de fora: sem ele, a lista
// filtrada e a completa seriam iguais e o teste não veria o filtro.
import { expect, test } from '@playwright/test'
import { entrar } from './apoio.js'
import { jogosPermitidosPelaOferta, problemasDaListaPelaOferta } from '../scripts/e2e/regras.mjs'

const NOME_FORA_DA_OFERTA =
  process.env.E2E_JOGO_FORA_DA_OFERTA_NOME || 'Jogo Sintético Fora da Oferta'

const daApi = (caminho, r) =>
  new URL(r.url()).pathname === caminho && r.request().method() === 'GET' && r.ok()

test.describe('oferta da escola', () => {
  test('o aluno vê só os jogos da oferta da escola dele', async ({ page }) => {
    await entrar(page, 'alunoDaOferta')

    const respostaDaOferta = page.waitForResponse(r => daApi('/api/escola/oferta', r))
    const respostaDosJogos = page.waitForResponse(r => daApi('/api/games', r))
    await page.getByText('Jogar agora').click()
    await expect(page).toHaveURL(/\/select$/)

    const oferta = await (await respostaDaOferta).json()
    const jogos = await (await respostaDosJogos).json()
    const permitidos = jogosPermitidosPelaOferta(oferta)
    expect(permitidos, 'a escola da semente devia ter a oferta restrita a jogos').not.toBeNull()
    expect(problemasDaListaPelaOferta(jogos, permitidos)).toEqual([])

    // A grade na tela bate com a lista: cada jogo permitido aparece, e o de
    // fora não.
    for (const jogo of jogos) {
      await expect(page.getByRole('button', { name: String(jogo.name) })).toHaveCount(1)
    }
    await expect(page.getByRole('button', { name: NOME_FORA_DA_OFERTA })).toHaveCount(0)

    // Quando a oferta também restringe disciplina, o seletor só mostra as
    // permitidas. A escola da semente restringe só jogos; o ramo fica pronto
    // para quando a semente restringir disciplina.
    if (Array.isArray(oferta.disciplinas)) {
      await page.getByRole('button', { name: String(jogos[0].name) }).click()
      const opcoes = await page
        .getByLabel('Disciplina')
        .locator('option')
        .evaluateAll(os => os.map(o => ({ valor: o.value, texto: o.textContent?.trim() ?? '' })))
      const mostradas = opcoes.filter(o => o.valor && !o.valor.startsWith('__')).map(o => o.texto)
      const chave = t =>
        t
          .normalize('NFD')
          .replace(/\p{Diacritic}/gu, '')
          .toLowerCase()
          .trim()
      const permitidas = new Set(oferta.disciplinas.map(chave))
      expect(mostradas.filter(t => !permitidas.has(chave(t)))).toEqual([])
    }
  })
})

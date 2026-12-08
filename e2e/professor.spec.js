// Fluxo 2 (front #82): o professor sintético abre a área de criação e vê o
// banco de desafios de palavras da escola sintética. Nada de upload nem de
// geração com IA.
import { expect, test } from '@playwright/test'
import { entrar, escolherOpcao } from './apoio.js'

test.describe('professor', () => {
  test('área de criação carrega e lista os desafios de palavras da escola', async ({ page }) => {
    await entrar(page, 'professor')

    await page.getByText('Área de criação').click()
    await expect(page).toHaveURL(/\/creation$/)

    await page.getByRole('tab', { name: 'Desafios de palavras' }).click()

    await escolherOpcao(page.getByLabel('Disciplina'), 'Matemática')
    const lista = page.waitForResponse(
      r => r.url().includes('/api/word-challenges/list') && r.request().method() === 'GET'
    )
    await escolherOpcao(page.getByLabel('Subárea'), 'Números')
    const resposta = await lista
    expect(resposta.status(), 'GET /word-challenges/list').toBe(200)

    await expect(page.getByText('Nenhum desafio nesta combinação')).toHaveCount(0)
    await expect(page.locator('article').first()).toBeVisible()
  })
})

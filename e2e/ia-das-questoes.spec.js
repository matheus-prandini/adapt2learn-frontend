// A IA que cria as questões (adapt2learn#849): só leitura. Nada é gravado,
// porque a config vale para todas as escolas da homologação.
import { expect, test } from './rastreio.js'
import { entrar } from './apoio.js'

const caminhoDe = r => new URL(r.url()).pathname

test('o admin vê as IAs aprovadas e o que o automático usa', async ({ page }) => {
  await entrar(page, 'admin')
  const leitura = page.waitForResponse(r => caminhoDe(r) === '/api/plataforma/ia-das-questoes')
  await page.goto('/admin?aba=ia-questoes')
  expect((await leitura).status(), 'GET /plataforma/ia-das-questoes').toBe(200)
  await expect(page.getByRole('heading', { name: 'IAs aprovadas' })).toBeVisible()
  await expect(page.getByLabel('O automático usa')).toHaveCount(3)
})

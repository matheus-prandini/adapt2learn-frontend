// Fluxo 3 (front #82): o aluno que digita /creation ou /admin não vê essas
// telas. O PrivateRoute manda para o início, com um aviso neutro (front #150);
// quem recusa de verdade é a API.
import { expect, test } from '@playwright/test'
import { entrar } from './apoio.js'

test.describe('guarda de papel', () => {
  test('aluno não abre a área de criação nem a administração', async ({ page }) => {
    await entrar(page, 'aluno')

    for (const rota of ['/creation', '/admin', '/turma']) {
      await test.step(`aluno em ${rota}`, async () => {
        await page.goto(rota)
        await expect(page).toHaveURL(url => new URL(url).pathname === '/')
        await expect(page.getByRole('heading', { name: /^Olá,/ })).toBeVisible()
        await expect(
          page.getByText('Esta área é de outro perfil. Você voltou ao painel.')
        ).toBeVisible()
        await expect(page.getByText('Área de criação')).toHaveCount(0)
        await expect(page.getByText('Administração')).toHaveCount(0)
      })
    }
  })
})

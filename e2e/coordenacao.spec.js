// Coordenação na "Minha escola" (front #130): vê a equipe, convida um e-mail
// sintético único por execução e remove o convite, para não acumular. O
// convite removido sai da lista, também depois de recarregar (adapt2learn#303:
// o backend marca o convite como revogado e não o devolve mais).
import { expect, test } from '@playwright/test'
import { entrar } from './apoio.js'
import { emailDoConviteDoE2E } from '../scripts/e2e/regras.mjs'

test.describe('coordenação', () => {
  test('vê a equipe, convida e remove o convite', async ({ page }) => {
    const email = emailDoConviteDoE2E(process.env.GITHUB_RUN_ID)
    await entrar(page, 'coordenacao')

    await page.getByRole('heading', { name: 'Minha escola', exact: true }).click()
    await expect(page).toHaveURL(url => new URL(url).pathname === '/escola')
    await expect(page.getByRole('heading', { name: 'Minha escola', level: 1 })).toBeVisible()

    await test.step('a equipe carrega, com o professor sintético', async () => {
      const equipe = page
        .locator('table')
        .filter({ has: page.getByRole('columnheader', { name: 'Papel', exact: true }) })
      await expect(
        equipe.getByRole('cell', { name: 'Professor Sintético', exact: true })
      ).toBeVisible()
    })

    const linha = page.getByRole('row').filter({ hasText: email })

    await test.step('convida um e-mail sintético e vê o convite com a validade', async () => {
      const campo = page.getByLabel('E-mail do professor')
      await campo.fill(email)
      const resposta = page.waitForResponse(
        r =>
          /\/api\/schools\/[^/]+\/invites$/.test(new URL(r.url()).pathname) &&
          r.request().method() === 'POST'
      )
      await page.getByRole('button', { name: 'Convidar', exact: true }).click()
      expect((await resposta).status(), 'POST /schools/{id}/invites').toBeLessThan(300)
      await expect(linha).toHaveCount(1)
      await expect(linha.getByText(/^Vale até \d{2}\/\d{2}\/\d{4}$/)).toBeVisible()
    })

    await test.step('remove o convite pela confirmação', async () => {
      await linha.getByRole('button', { name: `Remover o convite de ${email}` }).click()
      const dialogo = page.getByRole('alertdialog')
      await expect(dialogo).toContainText(email)
      const resposta = page.waitForResponse(
        r => new URL(r.url()).pathname.includes('/invites/') && r.request().method() === 'DELETE'
      )
      await dialogo.getByRole('button', { name: 'Remover', exact: true }).click()
      expect((await resposta).status(), 'DELETE /schools/{id}/invites/{email}').toBeLessThan(300)
      await expect(dialogo).toHaveCount(0)
      await expect(linha).toHaveCount(0)
    })

    await test.step('recarregada, a lista continua sem o convite', async () => {
      await page.reload()
      await expect(page.getByLabel('E-mail do professor')).toBeVisible()
      // A lista é carregada à parte: espera o fim do carregamento antes de contar.
      await expect(page.getByText('Carregando convites…')).toHaveCount(0)
      await expect(page.getByRole('row').filter({ hasText: email })).toHaveCount(0)
    })
  })
})

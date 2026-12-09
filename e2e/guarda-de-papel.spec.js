// Guarda de papel (front #82 e #133). O PrivateRoute manda quem não tem o
// papel para o início, com um aviso neutro (front #150); quem recusa de
// verdade é a API.
import { expect, test } from '@playwright/test'
import { entrar } from './apoio.js'

const AVISO = 'Esta área é de outro perfil. Você voltou ao painel.'

/** Abre a rota e confere que voltou ao painel, com o aviso e sem a tela recusada. */
async function barradoEm(page, rota, tituloRecusado) {
  await page.goto(rota)
  await expect(page).toHaveURL(url => new URL(url).pathname === '/')
  await expect(page.getByRole('heading', { name: /^Olá,/ })).toBeVisible()
  await expect(page.getByText(AVISO)).toBeVisible()
  await expect(page.getByRole('heading', { name: tituloRecusado, exact: true })).toHaveCount(0)
}

/** Abre a rota e confere que a tela abriu, pelo título. */
async function entraEm(page, rota, titulo) {
  await page.goto(rota)
  await expect(page).toHaveURL(url => new URL(url).pathname === rota)
  await expect(page.getByRole('heading', { name: titulo, level: 1 })).toBeVisible()
  await expect(page.getByText(AVISO)).toHaveCount(0)
}

test.describe('guarda de papel', () => {
  test('aluno não abre a área de criação nem a administração', async ({ page }) => {
    await entrar(page, 'aluno')

    for (const rota of ['/creation', '/admin', '/turma']) {
      await test.step(`aluno em ${rota}`, async () => {
        await page.goto(rota)
        await expect(page).toHaveURL(url => new URL(url).pathname === '/')
        await expect(page.getByRole('heading', { name: /^Olá,/ })).toBeVisible()
        await expect(page.getByText(AVISO)).toBeVisible()
        await expect(page.getByText('Área de criação')).toHaveCount(0)
        await expect(page.getByText('Administração')).toHaveCount(0)
      })
    }
  })

  // front #133: a coordenação entra na turma, nas turmas e na escola, e não
  // na área de criação nem na administração.
  test('coordenação abre turma e escola, e não a criação nem a administração', async ({ page }) => {
    await entrar(page, 'coordenacao')

    await test.step('coordenação em /creation', () =>
      barradoEm(page, '/creation', 'Área de criação'))
    await test.step('coordenação em /admin', () =>
      barradoEm(page, '/admin', 'Painel de administração'))
    await test.step('coordenação em /turma', () => entraEm(page, '/turma', 'Minha turma'))
    await test.step('coordenação em /turmas', () => entraEm(page, '/turmas', 'Minhas turmas'))
    await test.step('coordenação em /escola', () => entraEm(page, '/escola', 'Minha escola'))
  })

  test('professor não vê "Minha escola" nem entra em /escola', async ({ page }) => {
    await entrar(page, 'professor')

    await test.step('o painel do professor não tem o cartão "Minha escola"', async () => {
      await expect(page.getByRole('heading', { name: 'Minha escola', exact: true })).toHaveCount(0)
    })
    await test.step('professor em /escola', () => barradoEm(page, '/escola', 'Minha escola'))
  })
})

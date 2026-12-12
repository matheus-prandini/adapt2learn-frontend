// Cota de IA do professor (front #223, adapt2learn#554): o admin da plataforma
// vê o teto na aba "IA do professor" da Administração, e a coordenação vê a
// cota da escola em Minha escola e não passa do teto. Nada é gravado: a cota é
// configuração que vale para todos os testes de IA, e mudar o teto ou a cota
// da escola sintética no meio do lote mudaria o que os outros testes veem.
import { expect, test } from '@playwright/test'
import { entrar } from './apoio.js'

const caminhoDe = r => new URL(r.url()).pathname

test.describe('cota de IA do professor', () => {
  test('o admin vê o teto da plataforma', async ({ page }) => {
    await entrar(page, 'admin')
    const leitura = page.waitForResponse(
      r => caminhoDe(r) === '/api/plataforma/ia-do-professor' && r.request().method() === 'GET'
    )
    await page.goto('/admin?aba=ia-professor')
    expect((await leitura).status(), 'GET /plataforma/ia-do-professor').toBe(200)
    await expect(page.getByText('IA do professor: cota da plataforma')).toBeVisible()
    const campo = page.getByLabel('Pedidos de IA por professor por dia')
    await expect(campo).toBeVisible()
    await expect(campo).toHaveValue(/^\d+$/)
    await expect(page.getByRole('button', { name: 'Gravar cota' })).toBeEnabled()
  })

  test('a coordenação vê a cota da escola e não passa do teto', async ({ page }) => {
    await entrar(page, 'coordenacao')
    const leitura = page.waitForResponse(
      r => caminhoDe(r) === '/api/escola/ia-do-professor' && r.request().method() === 'GET'
    )
    await page.goto('/escola')
    expect((await leitura).status(), 'GET /escola/ia-do-professor').toBe(200)
    const cartao = page
      .locator('.a2l-card')
      .filter({ has: page.getByRole('heading', { name: 'IA do professor', exact: true }) })
    await expect(cartao, 'a cota não aparece: ia_do_professor desligado na escola?').toBeVisible()
    const resumo = cartao.getByText(/teto da plataforma: (\d+)/)
    await expect(resumo).toBeVisible()
    const teto = Number((await resumo.innerText()).match(/teto da plataforma: (\d+)/)[1])

    // Acima do teto, a tela recusa antes de pedir: nenhum PUT sai.
    let gravou = false
    page.on('request', r => {
      if (caminhoDe(r) === '/api/escola/ia-do-professor' && r.method() === 'PUT') gravou = true
    })
    await cartao.getByLabel('Pedidos de IA por professor por dia').fill(String(teto + 1))
    await cartao.getByRole('button', { name: 'Gravar cota' }).click()
    await expect(cartao.getByRole('alert')).toContainText('A escola só pode apertar')
    expect(gravou, 'a tela mandou gravar uma cota acima do teto').toBe(false)
  })
})

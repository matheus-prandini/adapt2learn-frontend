// "Uso da escola" em Minha escola (front #244, adapt2learn#618): a coordenação
// sintética vê o uso e o acerto por turma, com as turmas da semente, e nenhum
// aluno na seção (só números). Nada é gravado. Depende do recurso
// `painel_da_escola`, que a semente liga em toda escola sintética.
import { expect, test } from '@playwright/test'
import { entrar } from './apoio.js'

const caminhoDe = r => new URL(r.url()).pathname

test.describe('uso da escola', () => {
  test('a coordenação vê o uso por turma', async ({ page }) => {
    await entrar(page, 'coordenacao')
    const leitura = page.waitForResponse(
      r => caminhoDe(r) === '/api/escola/painel' && r.request().method() === 'GET'
    )
    await page.goto('/escola')
    expect((await leitura).status(), 'GET /escola/painel').toBe(200)

    const secao = page.getByTestId('uso-da-escola')
    await expect(secao, 'a seção não aparece: painel_da_escola desligado?').toBeVisible()
    await expect(secao.getByText('Ativos na semana')).toBeVisible()
    for (const turma of ['6º A Sintético', '7º B Sintético']) {
      await expect(
        secao.getByRole('link', { name: `Abrir o painel da turma ${turma}` })
      ).toBeVisible()
    }
    await expect(secao.getByRole('columnheader', { name: 'Acerto' })).toBeVisible()
  })

  test('o professor não vê a seção', async ({ page }) => {
    let pediu = false
    page.on('request', r => {
      if (caminhoDe(r) === '/api/escola/painel') pediu = true
    })
    await entrar(page, 'professor')
    await page.goto('/turma')
    await expect(page.getByRole('heading', { name: 'Minha turma', level: 1 })).toBeVisible()
    await expect(page.getByTestId('uso-da-escola')).toHaveCount(0)
    expect(pediu, 'a tela do professor pediu o painel da escola').toBe(false)
  })
})

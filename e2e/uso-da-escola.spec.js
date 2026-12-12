// "Uso da escola" em Minha escola (front #244, adapt2learn#618): a coordenação
// sintética vê o uso e o acerto por turma, com as turmas da semente, e nenhum
// aluno na seção (só números). Nada é gravado. Depende do recurso
// `painel_da_escola`, que a semente liga em toda escola sintética; sem ele, ou
// sem a rota no backend da homologação, o teste é pulado com aviso.
import { expect, test } from '@playwright/test'
import { entrar } from './apoio.js'

const caminhoDe = r => new URL(r.url()).pathname
const RECURSO = 'painel_da_escola'

test.describe('uso da escola', () => {
  test('a coordenação vê o uso por turma', async ({ page }) => {
    // O recurso é ligado pela semente, que roda à mão, e a rota só existe com
    // o backend da adapt2learn#619 na homologação: sem um dos dois, o teste é
    // pulado com aviso, para não segurar a tag do lote.
    let perfil = null
    page.on('response', async r => {
      if (caminhoDe(r) === '/api/me' && r.ok()) perfil = await r.json().catch(() => perfil)
    })
    await entrar(page, 'coordenacao')
    const leitura = page
      .waitForResponse(
        r => caminhoDe(r) === '/api/escola/painel' && r.request().method() === 'GET',
        { timeout: 15_000 }
      )
      .catch(() => null)
    await page.goto('/escola')
    await expect(page.getByRole('heading', { name: 'Minha escola', level: 1 })).toBeVisible()
    await expect.poll(() => perfil, { message: 'GET /me não respondeu' }).not.toBeNull()

    const ligados = Array.isArray(perfil.recursos_ligados) ? perfil.recursos_ligados : []
    if (!ligados.includes(RECURSO)) {
      test.info().annotations.push({
        type: 'aviso',
        description: `${RECURSO} desligado na escola da coordenação sintética: rode a semente da homologação depois do backend da adapt2learn#619`,
      })
      test.skip(true, `${RECURSO} desligado`)
      return
    }
    const resposta = await leitura
    expect(resposta, 'o recurso está ligado e a tela não pediu GET /escola/painel').not.toBeNull()
    if (resposta.status() === 404) {
      test.info().annotations.push({
        type: 'aviso',
        description:
          'GET /escola/painel respondeu 404: o backend da adapt2learn#619 ainda não está na homologação',
      })
      test.skip(true, 'painel da escola ausente no backend')
      return
    }
    expect(resposta.status(), 'GET /escola/painel').toBe(200)

    const secao = page.getByTestId('uso-da-escola')
    await expect(secao).toBeVisible()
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

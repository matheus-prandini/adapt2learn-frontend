// Admin da plataforma em Administração → Escolas (front #131): na escola de
// piloto da semente, a ativação sem termos é recusada; com contrato e aviso
// registrados, a escola fica Ativa. Só essa escola é tocada.
//
// A semente grava a escola de piloto inteira (adapt2learn#353): ela volta a
// "Piloto" e sem termos a cada execução da semente. Se o teste a achar já
// ativa ou com termos, falha dizendo isso, sem pular.
import { expect, test } from '@playwright/test'
import { entrar } from './apoio.js'
import { ESCOLA_PILOTO_DA_SEMENTE, ontemNoCampoDeData } from '../scripts/e2e/regras.mjs'

test.describe('admin da plataforma', () => {
  test('ativar a escola em piloto pede os termos, e com eles ela fica ativa', async ({ page }) => {
    await entrar(page, 'admin')
    await page.goto('/admin?aba=escolas')

    const linha = page
      .getByRole('row')
      .filter({ has: page.getByText(ESCOLA_PILOTO_DA_SEMENTE, { exact: true }) })
    await expect(linha).toHaveCount(1)
    const nome = (await linha.locator('strong').first().innerText()).trim()
    // O nome acessível do botão é o aria-label ("Registrar contrato e aviso
    // de …"); o texto visível troca de "Registrar termos" para "Atualizar
    // termos" quando a escola já tem o registro.
    const botaoDosTermos = linha.getByRole('button', {
      name: `Registrar contrato e aviso de ${nome}`,
    })

    // O estado das outras escolas antes, para conferir que nenhuma mudou.
    const situacoes = async () =>
      page
        .getByRole('row')
        .filter({ hasNot: page.getByText(ESCOLA_PILOTO_DA_SEMENTE, { exact: true }) })
        .evaluateAll(linhas =>
          linhas
            .map(l => [l.querySelector('.a2l-hint')?.textContent, l.cells[1]?.textContent])
            .filter(([id]) => id)
            .map(([id, s]) => `${id}=${s?.trim()}`)
            .sort()
        )
    const antes = await situacoes()

    await test.step('a escola de piloto está como a semente deixou', async () => {
      const situacao = (await linha.locator('td').nth(1).innerText()).trim()
      const temTermos = (await botaoDosTermos.innerText()).includes('Atualizar termos')
      if (situacao !== 'Piloto' || temTermos > 0) {
        throw new Error(
          `a escola de piloto está "${situacao}"${temTermos ? ', com termos' : ''}: ` +
            'rode a semente da homologação (semear-homologacao.yml) para voltá-la a Piloto sem termos'
        )
      }
    })

    await test.step('ativar sem termos é recusado', async () => {
      await linha.getByRole('button', { name: `Ativar ${nome}` }).click()
      const dialogo = page.getByRole('dialog', { name: `Ativar ${nome}` })
      await dialogo.getByLabel('Motivo (vai para a auditoria)').fill('E2E: tentativa sem termos')
      const resposta = page.waitForResponse(
        r =>
          /\/api\/schools\/[^/]+$/.test(new URL(r.url()).pathname) &&
          r.request().method() === 'PATCH'
      )
      await dialogo.getByRole('button', { name: 'Ativar', exact: true }).click()
      expect((await resposta).status(), 'PATCH sem termos').toBe(409)
      await expect(dialogo.getByRole('alert')).toContainText('Para ficar ativa')
      await dialogo.getByRole('button', { name: 'Cancelar' }).click()
      await expect(dialogo).toHaveCount(0)
      await expect(linha.locator('td').nth(1)).toHaveText('Piloto')
    })

    await test.step('registra contrato e aviso', async () => {
      await botaoDosTermos.click()
      const dialogo = page.getByRole('dialog', { name: `Contrato e aviso: ${nome}` })
      await dialogo.getByLabel('Versão do contrato').fill('v-e2e')
      await dialogo.getByLabel('Data da assinatura').fill(ontemNoCampoDeData())
      // O checkbox do Switch é invisível (opacity 0, 0×0): clica-se o rótulo,
      // como a pessoa faz, e confere-se o estado.
      const aviso = dialogo.getByLabel('Aviso aos responsáveis feito')
      await dialogo.getByText('Aviso aos responsáveis feito', { exact: true }).click()
      await expect(aviso).toBeChecked()
      await dialogo.getByLabel('Motivo (vai para a auditoria)').fill('E2E: termos sintéticos')
      const resposta = page.waitForResponse(
        r =>
          /\/api\/schools\/[^/]+$/.test(new URL(r.url()).pathname) &&
          r.request().method() === 'PATCH'
      )
      await dialogo.getByRole('button', { name: 'Registrar', exact: true }).click()
      expect((await resposta).status(), 'PATCH dos termos').toBeLessThan(300)
      await expect(dialogo).toHaveCount(0)
      await expect(botaoDosTermos).toHaveText('Atualizar termos')
    })

    await test.step('com os termos, a escola fica ativa', async () => {
      await linha.getByRole('button', { name: `Ativar ${nome}` }).click()
      const dialogo = page.getByRole('dialog', { name: `Ativar ${nome}` })
      await dialogo.getByLabel('Motivo (vai para a auditoria)').fill('E2E: termos registrados')
      const resposta = page.waitForResponse(
        r =>
          /\/api\/schools\/[^/]+$/.test(new URL(r.url()).pathname) &&
          r.request().method() === 'PATCH'
      )
      await dialogo.getByRole('button', { name: 'Ativar', exact: true }).click()
      expect((await resposta).status(), 'PATCH da ativação').toBeLessThan(300)
      await expect(dialogo).toHaveCount(0)
      await expect(linha.locator('td').nth(1)).toHaveText('Ativa')
    })

    await test.step('nenhuma outra escola mudou de situação', async () => {
      await page.reload()
      await expect(linha.locator('td').nth(1)).toHaveText('Ativa')
      expect(await situacoes()).toEqual(antes)
    })
  })
})

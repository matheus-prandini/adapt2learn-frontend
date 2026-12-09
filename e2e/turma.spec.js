// Fluxo 4 (front #129): o professor sintético cria uma turma, gera o código e o
// aluno sintético entra com ele. Antes, um código errado tem de mostrar o erro
// abaixo do campo. A turma é da escola sintética, a mesma do aluno: o aluno não
// troca de escola.
//
// Não há rota para desativar turma (a API tem só criar, listar, trocar código e
// painel). Cada execução deixa uma turma com o prefixo "E2E " na escola
// sintética, e a limpeza fica com o backend (ver a PR).
import { expect, test } from '@playwright/test'
import { entrar } from './apoio.js'
import { codigoDoRotulo, codigoErradoPara, nomeDaTurmaDoE2E } from '../scripts/e2e/regras.mjs'

test.describe('turma', () => {
  test('professor cria a turma e o aluno entra com o código', async ({ browser }) => {
    const nome = nomeDaTurmaDoE2E(process.env.GITHUB_RUN_ID)

    // Professor e aluno em contextos separados: sessões do Firebase separadas.
    const contextoDoProfessor = await browser.newContext()
    const contextoDoAluno = await browser.newContext()
    try {
      const professor = await contextoDoProfessor.newPage()
      await entrar(professor, 'professor')

      await professor.getByText('Turmas e códigos').click()
      await expect(professor).toHaveURL(/\/turmas$/)

      await test.step('cria a turma', async () => {
        await professor.getByLabel('Nome da turma').fill(nome)
        const criada = professor.waitForResponse(
          r => new URL(r.url()).pathname === '/api/classes' && r.request().method() === 'POST'
        )
        await professor.getByRole('button', { name: 'Criar turma' }).click()
        expect((await criada).status(), 'POST /classes').toBeLessThan(300)
      })

      const cartao = professor
        .locator('.a2l-card')
        .filter({ has: professor.getByRole('heading', { name: nome, exact: true }) })
      await expect(cartao).toHaveCount(1)

      const codigo = await test.step('gera o código novo e lê os 6 dígitos', async () => {
        await cartao.getByRole('button', { name: 'Gerar código novo' }).click()
        const dialogo = professor.getByRole('alertdialog')
        const trocado = professor.waitForResponse(r =>
          /^\/api\/classes\/[^/]+\/codigo$/.test(new URL(r.url()).pathname)
        )
        await dialogo.getByRole('button', { name: 'Gerar código novo' }).click()
        expect((await trocado).status(), 'POST /classes/{id}/codigo').toBeLessThan(300)
        await expect(dialogo).toHaveCount(0)
        const rotulo = cartao.locator('[aria-label^="Código "]')
        await expect(rotulo).toBeVisible()
        const lido = codigoDoRotulo(await rotulo.getAttribute('aria-label'))
        expect(lido, 'o cartão da turma não mostra um código de 6 dígitos').not.toBeNull()
        return /** @type {string} */ (lido)
      })

      const aluno = await contextoDoAluno.newPage()
      await entrar(aluno, 'aluno')
      const campo = aluno.getByLabel('Código da turma')
      const formulario = aluno.locator('form').filter({ has: campo })
      const botao = formulario.getByRole('button', { name: 'Entrar', exact: true })

      await test.step('código errado: o erro aparece abaixo do campo', async () => {
        await campo.fill(codigoErradoPara(codigo))
        await botao.click()
        await expect(formulario.getByRole('alert')).toHaveText(
          'Código não encontrado. Confira com o professor.'
        )
      })

      await test.step('código certo: o aluno está na turma', async () => {
        await campo.fill(codigo)
        await botao.click()
        await expect(formulario.getByText(`Pronto! Você está na turma ${nome}.`)).toBeVisible()
      })
    } finally {
      await contextoDoAluno.close()
      await contextoDoProfessor.close()
    }
  })
})

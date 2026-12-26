// Fluxo 4 (front #129): o professor sintético cria uma turma, gera o código e o
// aluno sintético entra com ele. Antes, um código errado tem de mostrar o erro
// abaixo do campo. A turma é da escola sintética, a mesma do aluno: o aluno não
// troca de escola.
//
// Não há rota para desativar turma (a API tem só criar, listar, trocar código e
// painel). Cada execução deixa uma turma com o prefixo "E2E " na escola
// sintética; a semente do backend desativa as de mais de 24 h (adapt2learn#356).
//
// O mesmo código serve ao aluno sem escola (front #136), que entra pela
// primeira vez por ele.
import { expect, test } from './rastreio.js'
import { entrar } from './apoio.js'
import { EXPLICACAO_SEM_ESCOLA } from '../src/utils/entradaNaTurma.js'
import { codigoDoRotulo, codigoErradoPara, nomeDaTurmaDoE2E } from '../scripts/e2e/regras.mjs'

test.describe('turma', () => {
  test('professor cria a turma e o aluno entra com o código', async ({ browser }) => {
    const nome = nomeDaTurmaDoE2E(process.env.GITHUB_RUN_ID, process.env.GITHUB_RUN_ATTEMPT)

    // Professor e aluno em contextos separados: sessões do Firebase separadas.
    const contextoDoProfessor = await browser.newContext()
    const contextoDoAluno = await browser.newContext()
    const contextoDoAlunoSemEscola = await browser.newContext()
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

      // O aluno sintético já entrou em turmas de execuções anteriores. Com a
      // turma no /me (front #136, adapt2learn#354), o painel diz em que turma
      // ele está e o código fica atrás de "Trocar de turma".
      await test.step('abre o código (atrás de "Trocar de turma", se já tem turma)', async () => {
        const trocar = aluno.getByRole('button', { name: 'Trocar de turma' })
        await expect(campo.or(trocar).first()).toBeVisible()
        if (await trocar.isVisible()) await trocar.click()
        await expect(campo).toBeVisible()
      })

      await test.step('código errado: o erro aparece abaixo do campo', async () => {
        await campo.fill(codigoErradoPara(codigo))
        await botao.click()
        await expect(formulario.getByRole('alert')).toHaveText(
          'Código não encontrado. Confira com o professor.'
        )
      })

      await test.step('código certo: o aluno está na turma', async () => {
        const resposta = aluno.waitForResponse(
          r =>
            new URL(r.url()).pathname === '/api/classes/entrar' && r.request().method() === 'POST'
        )
        await campo.fill(codigo)
        await botao.click()
        expect((await resposta).status(), 'POST /classes/entrar').toBeLessThan(300)
        // Sem turma antes, o cartão do código some ao entrar (o perfil recarrega
        // e o painel toma o lugar); trocando, ele fica com o "Pronto!". O estado
        // que dura é o do /me: na tela nova, o painel diz qual é a turma.
        await aluno.goto('/')
        await expect(aluno.getByText(`Você está na turma ${nome}`, { exact: true })).toBeVisible()
        await expect(aluno.getByRole('button', { name: 'Trocar de turma' })).toBeVisible()
      })

      // Aluno sem escola (front #136): em /select, o campo do código vem com
      // foco no lugar do aviso de "sem escola". Com o código aceito, a grade
      // de jogos carrega na mesma tela, sem recarregar a página, e o painel
      // passa a dizer em que turma ele está (adapt2learn#354).
      const semEscola = await contextoDoAlunoSemEscola.newPage()
      await entrar(semEscola, 'alunoSemEscola')
      await test.step('aluno sem escola: o código da turma no lugar dos jogos', async () => {
        await semEscola.goto('/select')
        await expect(semEscola.getByRole('heading', { name: 'Escolha um jogo' })).toBeVisible()
        const campoSemEscola = semEscola.getByLabel('Código da turma')
        const temCampo = await campoSemEscola
          .waitFor({ timeout: 15_000 })
          .then(() => true)
          .catch(() => false)
        if (!temCampo) {
          throw new Error(
            'o aluno sem escola não viu o campo do código: a conta já tem escola, ' +
              'e o reset do smoke da homologação (resetar_aluno_sem_escola) não rodou'
          )
        }
        await expect(campoSemEscola).toBeFocused()
        await expect(semEscola.getByText(/Fale com o administrador/)).toHaveCount(0)
        // #220 (AL2): a frase acima do campo diz o que fazer.
        await expect(semEscola.getByText(EXPLICACAO_SEM_ESCOLA, { exact: true })).toBeVisible()
      })

      await test.step('aluno sem escola: entra e vê a grade, sem recarregar', async () => {
        // Marca na janela: some se a página recarregar (F5 ou navegação completa).
        await semEscola.evaluate(() => {
          window.__e2eSemRecarga = true
        })
        const campoSemEscola = semEscola.getByLabel('Código da turma')
        await campoSemEscola.fill(codigo)
        await semEscola
          .locator('form')
          .filter({ has: campoSemEscola })
          .getByRole('button', { name: 'Entrar', exact: true })
          .click()
        await expect(semEscola.getByLabel('Código da turma')).toHaveCount(0)
        await expect(semEscola.getByRole('heading', { name: 'Escolha um jogo' })).toBeVisible()
        await expect(semEscola.locator('[role="button"].a2l-card').first()).toBeVisible()
        const semRecarga = await semEscola.evaluate(() => window.__e2eSemRecarga === true)
        expect(semRecarga, 'a tela recarregou para mostrar os jogos').toBe(true)
      })

      await test.step('aluno sem escola: o painel mostra a turma', async () => {
        await semEscola.goto('/')
        await expect(
          semEscola.getByText(`Você está na turma ${nome}`, { exact: true })
        ).toBeVisible()
        await expect(semEscola.getByRole('button', { name: 'Trocar de turma' })).toBeVisible()
      })
    } finally {
      await contextoDoAlunoSemEscola.close()
      await contextoDoAluno.close()
      await contextoDoProfessor.close()
    }
  })
})

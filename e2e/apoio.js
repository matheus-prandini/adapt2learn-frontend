// Apoio dos testes E2E da homologação (front #82). Só contas sintéticas da
// semente do backend (scripts/homologacao_sintetica.py); as senhas vêm do
// ambiente (secrets do environment `homologacao`) e nunca são impressas.
import { expect } from '@playwright/test'

const DOMINIO = 'homologacao.example.com'

export const CONTAS = {
  aluno: {
    email: process.env.E2E_ALUNO_EMAIL || `aluno1.sintetico@${DOMINIO}`,
    senha: process.env.E2E_ALUNO_SENHA || '',
  },
  professor: {
    email: process.env.E2E_PROFESSOR_EMAIL || `professor.sintetico@${DOMINIO}`,
    senha: process.env.E2E_PROFESSOR_SENHA || '',
  },
}

/** Recusa conta fora do domínio sintético: o E2E nunca entra como gente real. */
function conferirConta(conta, quem) {
  if (!conta.email.endsWith(`@${DOMINIO}`)) {
    throw new Error(`a conta de ${quem} do E2E tem de ser @${DOMINIO} (sintética)`)
  }
  if (!conta.senha) {
    throw new Error(`falta a senha de ${quem} (E2E_${quem.toUpperCase()}_SENHA)`)
  }
}

/** Entra por e-mail e senha e espera o painel inicial. */
export async function entrar(page, quem) {
  const conta = CONTAS[quem]
  conferirConta(conta, quem)
  await page.goto('/login')
  await page.getByRole('tab', { name: 'E-mail' }).click()
  await page.locator('input[type="email"]').fill(conta.email)
  await page.locator('input[type="password"]').fill(conta.senha)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('heading', { name: /^Olá,/ })).toBeVisible()
}

/** Escolhe a opção pelo texto, se existir; senão a primeira de verdade. */
export async function escolherOpcao(select, preferida) {
  await expect(select).toBeEnabled()
  const opcoes = await select
    .locator('option')
    .evaluateAll(os => os.map(o => ({ valor: o.value, texto: o.textContent?.trim() ?? '' })))
  const validas = opcoes.filter(o => o.valor && !o.valor.startsWith('__'))
  expect(validas.length, 'o select não tem nenhuma opção').toBeGreaterThan(0)
  const alvo = validas.find(o => o.texto === preferida) ?? validas[0]
  await select.selectOption(alvo.valor)
  return alvo.texto
}

// E2E contra a HOMOLOGAÇÃO (front #82). Testa o que está publicado lá, não o
// diff: por isso fica fora do ci.yml e roda no job `e2e (homologação)` do
// deploy_homologacao.yml, depois do deploy. O vitest não carrega estes testes
// (o include dele é src/, scripts/ e functions/, e aqui os arquivos são
// *.spec.js em e2e/).
//
// Só dado sintético da semente do backend (scripts/homologacao_sintetica.py):
// contas em homologacao.example.com, senhas por variável de ambiente.
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.spec.js',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  // Só a lista no log. Sem relatório HTML: ele e o error-context.md copiam o
  // retrato da página, que inclui o valor do campo de senha (conferido em
  // 08/12). Em falha, o CI sobe só as capturas de tela (.png).
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL,
    // Sem trace: guardaria o token e a senha da conta sintética, e o repositório
    // é público. Em falha ficam a captura de tela e o relatório.
    trace: 'off',
    screenshot: 'only-on-failure',
    video: 'off',
    locale: 'pt-BR',
    actionTimeout: 20_000,
    navigationTimeout: 45_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})

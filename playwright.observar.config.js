// Config do observador de rede dos jogos (adapt2learn#401): a mesma da
// homologação, só com os *.obs.js de e2e/observar/. Fica separada para o job
// de E2E do lote nunca rodar a observação, que é longa e não tem veredito.
import { defineConfig } from '@playwright/test'
import base from './playwright.config.js'

export default defineConfig({
  ...base,
  testDir: 'e2e/observar',
  testMatch: '**/*.obs.js',
  use: {
    ...base.use,
    screenshot: 'off',
    // WebGL do Unity no Chromium sem tela: o SwiftShader precisa ser liberado.
    launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] },
  },
})

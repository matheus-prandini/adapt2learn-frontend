import { defineConfig } from 'vitest/config'
import { loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { iconesPorTela } from './scripts/icones-por-tela.mjs'
import { reactRouterDeProducao } from './scripts/react-router-producao.mjs'
import { fileURLToPath } from 'node:url'
import { execSync } from 'node:child_process'

/**
 * Versão do build (front #154): sha curto do commit (GITHUB_SHA no CI, git
 * na máquina) e a hora do build em ISO. Vai para import.meta.env, para o
 * <meta name="version"> e, só na homologação, para a faixa do topo.
 */
function versaoDoBuild() {
  let sha = (process.env.A2L_VERSAO_SHA || process.env.GITHUB_SHA || '').slice(0, 7)
  if (!sha) {
    try {
      sha = execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
        .toString()
        .trim()
    } catch {
      sha = ''
    }
  }
  return { versao: /^[0-9a-f]{7}$/.test(sha) ? sha : '', buildEm: new Date().toISOString() }
}

/** Build de produção do react-router 7 (ver `resolve` abaixo). */
export const REACT_ROUTER_PRODUCAO = fileURLToPath(
  new URL('./node_modules/react-router/dist/production/index.mjs', import.meta.url)
)

// Em produção o Firebase Hosting reescreve /api/** para o Cloud Run e
// /games/** para a function serveGame (firebase.json). Em desenvolvimento
// esses rewrites não existem: o proxy abaixo os replica, e como a requisição
// sai do Node (server-to-server) não há preflight nem CORS.
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiTarget =
    env.DEV_PROXY_API_TARGET || 'https://adapt2learn-895112363610.us-central1.run.app'
  const gamesTarget = env.DEV_PROXY_GAMES_TARGET || 'https://adapt2learn-api.web.app'
  const { versao, buildEm } = versaoDoBuild()
  const linhaDaVersao = versao ? `${versao} ${buildEm}` : buildEm

  return {
    // Só no build: o react-router 7 de produção, sem o que o aluno não usa (front #118).
    // E um módulo por ícone, para o aluno não baixar os do admin (front #284).
    plugins: [
      react(),
      reactRouterDeProducao(),
      iconesPorTela(),
      {
        name: 'a2l-versao-no-html',
        transformIndexHtml: () => [
          { tag: 'meta', attrs: { name: 'version', content: linhaDaVersao }, injectTo: 'head' },
        ],
      },
    ],

    define: {
      'import.meta.env.VITE_VERSAO': JSON.stringify(versao),
      'import.meta.env.VITE_BUILD_EM': JSON.stringify(buildEm),
    },

    // O package.json do react-router 7 só aponta para dist/development (não há
    // condição "production" nos exports), e esse build vai inteiro para o
    // bundle do aluno: avisos de desenvolvimento, mensagens longas de
    // invariant. O pacote traz o build de produção ao lado; no build, o
    // apelido troca um pelo outro (front #118). No dev server e no vitest
    // segue o de desenvolvimento, com os avisos.
    resolve:
      command === 'build'
        ? { alias: [{ find: /^react-router$/, replacement: REACT_ROUTER_PRODUCAO }] }
        : {},

    // Mesmo diretório que o CRA usava — firebase.json aponta para "build".
    build: {
      outDir: 'build',
      // Sem isto o Vite emite sintaxe "baseline widely available" (class fields,
      // `||=`), que iPads em iOS ≤14.4 e Chromes ≤84 rejeitam com tela branca —
      // dispositivos comuns em escola. Rebaixa só a sintaxe (não faz polyfill).
      target: ['chrome80', 'safari13.1', 'firefox78', 'edge80'],
      // O chunk do Admin (MUI + Recharts + date pickers) passa de 500 kB minificado,
      // mas é carregado sob demanda só por professor/admin — o aviso seria ruído no CI.
      chunkSizeWarningLimit: 800,
    },

    server: {
      port: 3000,
      strictPort: true,
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true, // o Cloud Run roteia pelo header Host
          // Cold start do Cloud Run leva ~10s; o padrão devolvia 504 antes.
          timeout: 120_000,
          proxyTimeout: 120_000,
        },
        '/games': { target: gamesTarget, changeOrigin: true },
      },
    },

    preview: { port: 3000 },

    test: {
      environment: 'node',
      globals: true,
      include: ['src/**/*.test.{js,jsx}', 'scripts/**/*.test.mjs', 'functions/**/*.test.js'],
    },
  }
})

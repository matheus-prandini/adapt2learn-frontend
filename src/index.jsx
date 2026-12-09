import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App'
import AppProviders from './AppProviders'
import './styles/global.css'
import { linhaDaVersao } from './utils/ambiente'
import FaixaSeHomologacao from './components/FaixaSeHomologacao'

// Versão do build (front #154): para relato de bug, sem nada visível ao aluno
// em produção. Na homologação, a faixa do topo mostra a mesma versão.
const build = { versao: import.meta.env.VITE_VERSAO, buildEm: import.meta.env.VITE_BUILD_EM }
console.info(`Adapt2Learn ${linhaDaVersao(build)}`)

ReactDOM.createRoot(document.getElementById('root')).render(
  <AppProviders>
    <FaixaSeHomologacao ambiente={import.meta.env.VITE_AMBIENTE} {...build} />
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </AppProviders>
)

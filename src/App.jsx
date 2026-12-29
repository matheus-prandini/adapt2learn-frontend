import React, { Suspense, lazy, useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import GameSelect from './pages/GameSelect'
import PrivateRoute from './components/PrivateRoute'
import { Loader } from './components/ui'
import { TEACHER_ROLES, useProfile } from './auth/ProfileContext'
import { PAPEIS_DO_PAINEL } from './auth/papeisDoPainel'
import { PAPEIS_DA_ESCOLA } from './auth/papeisDaEscola'
import { adiantarNoOcioso, telasParaAdiantar } from './utils/preCarga'

// As telas de professor/admin carregam MUI, Recharts, react-select e
// react-dropzone. O aluno nunca abre nenhuma delas — então nenhuma entra no
// bundle inicial.
//
// Do aluno, só é eager o caminho de entrada: Login, Dashboard e GameSelect. As
// outras telas dele são lazy (front #282 e #284), porque primeiro paint rápido
// em escola com internet ruim é o que importa.
const importarRegister = () => import('./pages/Register')
const importarReport = () => import('./pages/Report')
const importarQuestionnaire = () => import('./pages/Questionnaire')
const importarSeuMapa = () => import('./pages/SeuMapa')
const Register = lazy(importarRegister)
const Report = lazy(importarReport)
const Questionnaire = lazy(importarQuestionnaire)
const SeuMapa = lazy(importarSeuMapa)

// Quem chega direto numa delas (o jogo abre /report) não espera em fila: a tela
// baixa enquanto o PrivateRoute confere a conta. O relatório já traz o
// questionário, que é o passo seguinte. Falha aqui não importa: o lazy tenta.
const ADIANTAR = {
  '/register': [importarRegister],
  '/report': [importarReport, importarQuestionnaire],
  '/questionnaire': [importarQuestionnaire],
}
ADIANTAR[window.location.pathname]?.forEach(importar => importar().catch(() => {}))

// Quem entra pelo painel recebe as telas seguintes com o navegador ocioso (front
// #287). A regra de quem, o quê e quando está em utils/preCarga.js.
const IMPORTADORES = {
  report: importarReport,
  questionnaire: importarQuestionnaire,
  mapa: importarSeuMapa,
}

function usePreCargaDoAluno() {
  const { profile } = useProfile()
  useEffect(
    () =>
      adiantarNoOcioso(
        telasParaAdiantar(profile, navigator.connection).map(tela => IMPORTADORES[tela])
      ),
    [profile]
  )
}

const TeacherCreation = lazy(() => import('./pages/TeacherCreation'))
const Admin = lazy(() => import('./pages/Admin'))
const GameDetails = lazy(() => import('./pages/GameDetails'))
const NewGameForm = lazy(() => import('./pages/NewGameForm'))
const PainelDaTurma = lazy(() => import('./pages/teacher/PainelDaTurma'))
const FichaDoAluno = lazy(() => import('./pages/teacher/FichaDoAluno'))
const ExplorarDocumento = lazy(() => import('./pages/teacher/ExplorarDocumento'))
const BnccDoAno = lazy(() => import('./pages/teacher/BnccDoAno'))
const MinhaEscola = lazy(() => import('./pages/teacher/MinhaEscola'))
const MinhasTurmas = lazy(() => import('./pages/teacher/MinhasTurmas'))
const RevisaoDoGrafo = lazy(() => import('./pages/teacher/RevisaoDoGrafo'))
const GrafoDaEscola = lazy(() => import('./pages/teacher/GrafoDaEscola'))
const GrafoDaPlataforma = lazy(() => import('./pages/admin/GrafoDaPlataforma'))

// Toda rota autenticada passa pelo PrivateRoute; as de professor/admin também
// exigem papel.
const Private = ({ children }) => <PrivateRoute>{children}</PrivateRoute>
const Staff = ({ children }) => <PrivateRoute roles={TEACHER_ROLES}>{children}</PrivateRoute>
// A tela da turma inclui o school_admin, que não entra na área de criação.
const Equipe = ({ children }) => <PrivateRoute roles={PAPEIS_DO_PAINEL}>{children}</PrivateRoute>
// Professores pendentes e convites: coordenação da escola e admin.
const Coordenacao = ({ children }) => (
  <PrivateRoute roles={PAPEIS_DA_ESCOLA}>{children}</PrivateRoute>
)

export default function App() {
  usePreCargaDoAluno()
  return (
    <Suspense fallback={<Loader label="Carregando…" />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        <Route
          path="/"
          element={
            <Private>
              <Dashboard />
            </Private>
          }
        />
        <Route
          path="/select"
          element={
            <Private>
              <GameSelect />
            </Private>
          }
        />
        <Route
          path="/mapa"
          element={
            <Private>
              <SeuMapa />
            </Private>
          }
        />
        <Route
          path="/report"
          element={
            <Private>
              <Report />
            </Private>
          }
        />
        <Route
          path="/questionnaire"
          element={
            <Private>
              <Questionnaire />
            </Private>
          }
        />

        <Route
          path="/creation"
          element={
            <Staff>
              <TeacherCreation />
            </Staff>
          }
        />
        <Route
          path="/creation/documento/:docId/explorar"
          element={
            <Staff>
              <ExplorarDocumento />
            </Staff>
          }
        />
        <Route
          path="/bncc"
          element={
            <Equipe>
              <BnccDoAno />
            </Equipe>
          }
        />
        <Route
          path="/turma"
          element={
            <Equipe>
              <PainelDaTurma />
            </Equipe>
          }
        />
        <Route
          path="/turma/:classId/aluno/:alunoId"
          element={
            <Equipe>
              <FichaDoAluno />
            </Equipe>
          }
        />
        <Route
          path="/escola"
          element={
            <Coordenacao>
              <MinhaEscola />
            </Coordenacao>
          }
        />
        <Route
          path="/turmas"
          element={
            <Equipe>
              <MinhasTurmas />
            </Equipe>
          }
        />
        <Route
          path="/grafo-bncc/revisao/:lote"
          element={
            <Staff>
              <RevisaoDoGrafo />
            </Staff>
          }
        />
        <Route
          path="/grafo-bncc/escola/:recorte"
          element={
            <Equipe>
              <GrafoDaEscola />
            </Equipe>
          }
        />
        <Route
          path="/admin"
          element={
            <Staff>
              <Admin />
            </Staff>
          }
        />
        <Route
          path="/admin/grafo-bncc/:recorte"
          element={
            <Staff>
              <GrafoDaPlataforma />
            </Staff>
          }
        />
        <Route
          path="/admin/games/new"
          element={
            <Staff>
              <NewGameForm />
            </Staff>
          }
        />
        <Route
          path="/admin/games/:id"
          element={
            <Staff>
              <GameDetails />
            </Staff>
          }
        />

        {/* Aliases antigos — os jogos (bundles externos) podem apontar para eles. */}
        <Route path="/dashboard" element={<Navigate to="/" replace />} />
        <Route path="/documents" element={<Navigate to="/creation" replace />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}

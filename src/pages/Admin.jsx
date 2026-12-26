import React, { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { toast } from 'react-toastify'
import {
  LuChartColumn,
  LuUsers,
  LuGamepad2,
  LuTarget,
  LuSettings,
  LuActivity,
  LuUserCheck,
  LuListChecks,
  LuSchool,
  LuSparkles,
  LuBot,
  LuFlaskConical,
} from 'react-icons/lu'
import { listGamesWithIcons } from '../api/games'
import { useProfile } from '../auth/ProfileContext'
import { AppShell, PageHead, Tabs, Alert, Loader } from '../components/ui'
import PersonalizationPanel from '../components/PersonalizationPanel'
import MetricsTab from './admin/MetricsTab'
import StudentsTab from './admin/StudentsTab'
import SessionsTab from './admin/SessionsTab'
import GamesTab from './admin/GamesTab'
import { useAcessoAoCatalogo } from '../auth/useAcessoAoCatalogo'
import AdaptacaoTab from './admin/AdaptacaoTab'
import ProfessoresTab from './admin/ProfessoresTab'
import EquipeTab from './admin/EquipeTab'
import EscolasTab from './admin/EscolasTab'
import CustoDeIaTab from './admin/CustoDeIaTab'
import IaDosJogosTab from './admin/IaDosJogosTab'
import IaDoProfessorTab from './admin/IaDoProfessorTab'
import IaDasQuestoesTab from './admin/IaDasQuestoesTab'
import SimulacaoTab from './admin/SimulacaoTab'
import { veCustoDeIa } from '../utils/custoDeIa'
import { escolaInicial } from './admin/escolaInicial'
import { useEscolas } from '../hooks/useEscolas'
import { abaInicial, abasVisiveis } from '../auth/abasDoAdmin'
import { recursoLigado } from '../utils/recursos'
import CartoesDaRevisaoDoGrafo from './teacher/CartoesDaRevisaoDoGrafo'
import CartoesDoGrafoDaPlataforma from './admin/CartoesDoGrafoDaPlataforma'

const ADMIN_TABS = [
  { id: 'metrics', label: 'Métricas', icon: <LuChartColumn size={16} /> },
  { id: 'students', label: 'Alunos', icon: <LuUsers size={16} /> },
  { id: 'sessions', label: 'Sessões', icon: <LuTarget size={16} /> },
  { id: 'games', label: 'Jogos', icon: <LuGamepad2 size={16} /> },
  { id: 'personalization', label: 'Personalização', icon: <LuSettings size={16} /> },
  { id: 'adaptacao', label: 'Adaptação', icon: <LuActivity size={16} /> },
  { id: 'professores', label: 'Professores', icon: <LuUserCheck size={16} /> },
  { id: 'equipe', label: 'Equipe', icon: <LuSchool size={16} /> },
  { id: 'escolas', label: 'Escolas', icon: <LuListChecks size={16} /> },
  // Só para a marca platform_admin (front #124, ABAS_DA_PLATAFORMA); a API recusa os demais.
  { id: 'custo-ia', label: 'Custo de IA', icon: <LuSparkles size={16} /> },
  { id: 'ia-jogos', label: 'IA dos jogos', icon: <LuBot size={16} /> },
  { id: 'ia-professor', label: 'IA do professor', icon: <LuSparkles size={16} /> },
  { id: 'ia-questoes', label: 'IA das questões', icon: <LuSparkles size={16} /> },
  // Alunos simulados (fe#266): a API só existe na homologação; fora dela a aba explica.
  { id: 'simulacao', label: 'Simulação', icon: <LuFlaskConical size={16} /> },
]

/**
 * Casca do painel: abas, filtros compartilhados e a lista de jogos (usada por
 * três abas). Cada aba é dona dos próprios dados em pages/admin/*.
 *
 * Uma aba monta na primeira visita e depois só alterna com `hidden`: voltar a
 * ela não refaz requests nem perde filtros/seleções. Nada carrega antes de ser
 * visto pela primeira vez.
 */
export default function Admin() {
  const catalogo = useAcessoAoCatalogo()
  // #141: cada conta vê só as abas que a API abre para ela, e o endereço
  // (?aba=) abre uma aba direto. Aba escondida cai na primeira visível, com aviso.
  // useLocation/useNavigate, e não useSearchParams: esses dois já estão no
  // bundle do aluno, e useSearchParams puxaria ~0,9 kB a mais para ele.
  const { search } = useLocation()
  const navigate = useNavigate()
  const inicio = abaInicial({
    pedida: new URLSearchParams(search).get('aba'),
    marca: catalogo.marca,
  })
  const itens = useMemo(() => {
    const visiveis = abasVisiveis(catalogo.marca)
    return ADMIN_TABS.filter(t => visiveis.includes(t.id))
  }, [catalogo.marca])

  const [escolhida, setEscolhida] = useState(/** @type {string | null} */ (null))
  const activeTab = escolhida && itens.some(t => t.id === escolhida) ? escolhida : inicio.aba
  const [visited, setVisited] = useState(() => new Set())
  const visitadas = visited.has(activeTab) ? visited : new Set(visited).add(activeTab)

  const selectTab = id => {
    setEscolhida(id)
    setVisited(prev => (prev.has(id) ? prev : new Set(prev).add(id)))
    navigate({ search: `?aba=${encodeURIComponent(id)}` }, { replace: true })
  }

  const { profile } = useProfile()
  const { escolas } = useEscolas()
  const [selectedSchool, setSelectedSchool] = useState(() => escolaInicial(profile))
  // A lista vem da API (#33): quando chega, o admin abre na primeira escola.
  useEffect(() => {
    if (!selectedSchool && escolas.length) setSelectedSchool(escolaInicial(profile, escolas))
  }, [escolas, profile, selectedSchool])
  const [sessionGameNames, setSessionGameNames] = useState([])

  const [games, setGames] = useState([])
  const [loadingGames, setLoadingGames] = useState(true)

  useEffect(() => {
    let cancelled = false
    listGamesWithIcons()
      .then(list => {
        if (!cancelled) setGames(list)
      })
      .catch(err => {
        if (!cancelled) toast.error(err.message)
      })
      .finally(() => {
        if (!cancelled) setLoadingGames(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const panel = (id, node) =>
    visitadas.has(id) ? (
      <div key={id} hidden={activeTab !== id}>
        {node}
      </div>
    ) : null

  return (
    <AppShell width="xl" back={-1}>
      <PageHead
        className="a2l-anim-in"
        eyebrow={
          <>
            <LuSettings size={13} /> Administração
          </>
        }
        title="Painel de administração"
        subtitle="Métricas de uso, alunos, sessões, jogos e configuração do estudo adaptativo."
      />

      {(catalogo.marca === 'sim' || recursoLigado('revisao_grafo_bncc', profile)) && (
        <CartoesDaRevisaoDoGrafo style={{ marginBottom: 16 }} />
      )}
      {catalogo.marca === 'sim' && <CartoesDoGrafoDaPlataforma style={{ marginBottom: 16 }} />}

      {inicio.esperar && !escolhida ? (
        <Loader label="Conferindo o acesso…" />
      ) : (
        <>
          {inicio.aviso && !escolhida && (
            <Alert tone="info" style={{ marginBottom: 16 }}>
              {inicio.aviso}
            </Alert>
          )}
          <Tabs
            className="a2l-anim-in a2l-delay-1"
            value={activeTab}
            onChange={selectTab}
            items={itens}
          />
        </>
      )}

      <div
        style={{ paddingTop: 26 }}
        className="a2l-anim-in a2l-delay-2"
        hidden={inicio.esperar && !escolhida}
      >
        {panel('metrics', <MetricsTab games={games} />)}
        {panel(
          'students',
          <StudentsTab school={selectedSchool} onSchoolChange={setSelectedSchool} />
        )}
        {panel(
          'sessions',
          <SessionsTab
            school={selectedSchool}
            onSchoolChange={setSelectedSchool}
            games={games}
            gameNames={sessionGameNames}
            onGameNamesChange={setSessionGameNames}
          />
        )}
        {panel(
          'games',
          <GamesTab
            games={games}
            loading={loadingGames}
            onRemoved={id => setGames(prev => prev.filter(g => g.id !== id))}
            podeAlterar={catalogo.podeAlterar}
            aviso={catalogo.aviso}
          />
        )}
        {panel('personalization', <PersonalizationPanel />)}
        {panel('adaptacao', <AdaptacaoTab />)}
        {panel('professores', <ProfessoresTab />)}
        {panel('equipe', <EquipeTab school={selectedSchool} onSchoolChange={setSelectedSchool} />)}
        {panel('escolas', <EscolasTab />)}
        {veCustoDeIa(profile) && panel('custo-ia', <CustoDeIaTab />)}
        {veCustoDeIa(profile) && panel('ia-jogos', <IaDosJogosTab />)}
        {veCustoDeIa(profile) && panel('ia-professor', <IaDoProfessorTab />)}
        {veCustoDeIa(profile) && panel('ia-questoes', <IaDasQuestoesTab />)}
        {veCustoDeIa(profile) && panel('simulacao', <SimulacaoTab />)}
      </div>
    </AppShell>
  )
}

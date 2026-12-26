// src/pages/Dashboard.js
import React, { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import {
  LuGamepad2,
  LuPencilRuler,
  LuSettings,
  LuLogOut,
  LuArrowRight,
  LuSparkles,
  LuUsers,
  LuTarget,
  LuSchool,
  LuKeyRound,
  LuBookOpen,
  LuMap,
} from 'react-icons/lu'
import {
  AppShell,
  UserChip,
  Card,
  Button,
  PageHead,
  Badge,
  Alert,
  Progress,
} from '../components/ui'
import { useProfile } from '../auth/ProfileContext'
import { TEXTO_DE_ESPERA, avisoAoBarrar } from '../utils/orientacaoDaEquipe'
import { meuProgressoNaMeta } from '../api/metaSemanalApi'
import { meuMapa } from '../api/mapaDoAlunoApi'
import { barraDaMeta } from '../utils/metaSemanal'
import { podeVerPainelDaTurma } from '../auth/papeisDoPainel'
import { podeGerirEscola } from '../auth/papeisDaEscola'
import EntrarNaTurma from '../components/EntrarNaTurma'
import { EXPLICACAO_SEM_ESCOLA, situacaoDaTurma, turmaDoPerfil } from '../utils/entradaNaTurma'

const ROLE_LABEL = {
  student: 'Aluno(a)',
  teacher: 'Professor(a)',
  teacher_pending: 'Professor(a) em aprovação',
  admin: 'Administrador(a)',
  school_admin: 'Coordenação da escola',
}

/**
 * Meta semanal do próprio aluno (#53). Só para conta de aluno, e só quando o
 * backend diz que a meta está ligada. Falha de rede some em silêncio: a meta
 * nunca atrapalha o caminho até o jogo.
 */
function useMetaDoAluno(ehAluno) {
  const [barra, setBarra] = useState(null)
  useEffect(() => {
    if (!ehAluno) return undefined
    let vivo = true
    meuProgressoNaMeta()
      .then(p => {
        if (vivo) setBarra(barraDaMeta(p))
      })
      .catch(() => {})
    return () => {
      vivo = false
    }
  }, [ehAluno])
  return barra
}

/**
 * Se "Seu mapa" aparece (#282): só para conta de aluno, com o recurso ligado e
 * o mapa disponível. Enquanto a resposta não chega, ou se ela falhar, não.
 */
function useTemMapa(ehAluno) {
  const [tem, setTem] = useState(false)
  useEffect(() => {
    if (!ehAluno) return undefined
    let vivo = true
    meuMapa()
      .then(mapa => {
        if (vivo) setTem(mapa !== null)
      })
      .catch(() => {})
    return () => {
      vivo = false
    }
  }, [ehAluno])
  return tem
}

export default function Dashboard() {
  // Perfil e sessão vêm do ProfileProvider; o PrivateRoute já garantiu ambos.
  const { profile, displayName, isTeacher, isPendingTeacher, signOut, refresh } = useProfile()
  const [trocandoDeTurma, setTrocandoDeTurma] = useState(false)
  const situacaoTurma = situacaoDaTurma(profile)
  const navigate = useNavigate()
  const location = useLocation()
  // O aviso de quem foi barrado por papel aparece uma vez: guardado aqui e
  // tirado do histórico, para não voltar num F5 (front #150).
  const [aviso] = useState(() => avisoAoBarrar(location.state))
  useEffect(() => {
    if (aviso) navigate('.', { replace: true, state: null })
  }, [aviso, navigate])
  const meta = useMetaDoAluno(profile?.role === 'student')
  const temMapa = useTemMapa(profile?.role === 'student')

  const firstName = (displayName || 'Amigo').split(' ')[0]

  const handleLogout = async () => {
    await signOut()
    navigate('/login')
  }

  return (
    <AppShell
      width="lg"
      actions={
        <>
          <UserChip name={displayName} role={ROLE_LABEL[profile?.role]} />
          <Button variant="ghost" size="sm" onClick={handleLogout} aria-label="Sair" title="Sair">
            <LuLogOut size={17} />
          </Button>
        </>
      }
    >
      <PageHead
        className="a2l-anim-in"
        eyebrow={
          <>
            <LuSparkles size={13} /> Seu painel
          </>
        }
        hero
        title={`Olá, ${firstName}!`}
        subtitle="Escolha por onde continuar hoje."
      />

      {aviso && (
        <Alert tone="info" style={{ marginBottom: 16 }}>
          {aviso}
        </Alert>
      )}

      {/* Ação principal: jogar. Ocupa a largura toda e domina a hierarquia. */}
      <Card
        hero
        interactive
        className="a2l-anim-in a2l-delay-1"
        onClick={() => navigate('/select')}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 20,
          marginBottom: 20,
          flexWrap: 'wrap',
        }}
      >
        <span className="a2l-icon-chip a2l-icon-chip--lg a2l-icon-chip--solid">
          <LuGamepad2 size={26} />
        </span>
        <div style={{ flex: '1 1 220px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 style={{ fontSize: 'var(--a2l-text-xl)' }}>Jogar agora</h2>
            <Badge tone="mint">Adaptativo</Badge>
          </div>
          <p style={{ color: 'var(--a2l-ink-500)', marginTop: 6 }}>
            Atividades que se ajustam ao seu ritmo, jogo a jogo.
          </p>
        </div>
        <Button variant="primary" size="lg" iconRight={<LuArrowRight size={18} />} tabIndex={-1}>
          Começar
        </Button>
      </Card>

      {meta && (
        <Card className="a2l-anim-in a2l-delay-2" style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
            <span className="a2l-icon-chip a2l-icon-chip--brand" aria-hidden="true">
              <LuTarget size={20} />
            </span>
            <h2 style={{ fontSize: 'var(--a2l-text-lg)', flex: 1 }}>Meta da semana</h2>
            <span style={{ fontWeight: 700 }} aria-hidden="true">
              {meta.rotulo}
            </span>
          </div>
          <Progress
            value={meta.valor}
            max={meta.max}
            solid
            ariaLabel="Meta da semana"
            valueText={meta.textoParaLeitor}
          />
        </Card>
      )}

      {temMapa && (
        <Card
          interactive
          className="a2l-anim-in a2l-delay-2"
          onClick={() => navigate('/mapa')}
          style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}
        >
          <span className="a2l-icon-chip a2l-icon-chip--mint" aria-hidden="true">
            <LuMap size={20} />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={{ fontSize: 'var(--a2l-text-lg)' }}>Seu mapa</h2>
            <p style={{ color: 'var(--a2l-ink-500)', marginTop: 4 }}>
              Veja o que você já faz bem e o que treinar.
            </p>
          </div>
          <LuArrowRight size={18} aria-hidden="true" />
        </Card>
      )}

      {/* Entrar na turma com o código do professor (#34). Só conta de aluno:
          o backend recusa as outras. Ao entrar, o perfil é recarregado, porque
          a escola do aluno passa a ser a da turma. Com a turma no /me (#136,
          adapt2learn#354), o painel diz qual é, e o código fica atrás de
          "Trocar de turma"; sem o campo, o cartão fica aberto como antes. */}
      {situacaoTurma === 'com-turma' && !trocandoDeTurma && (
        <Card className="a2l-anim-in a2l-delay-2" style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span className="a2l-icon-chip a2l-icon-chip--brand" aria-hidden="true">
              <LuUsers size={20} />
            </span>
            <p
              style={{
                flex: '1 1 180px',
                fontSize: 'var(--a2l-text-lg)',
                fontWeight: 600,
                color: 'var(--a2l-ink-900)',
              }}
            >
              Você está na turma {turmaDoPerfil(profile)?.nome}
            </p>
            <Button
              variant="secondary"
              onClick={() => setTrocandoDeTurma(true)}
              style={{ minHeight: 44 }}
            >
              Trocar de turma
            </Button>
          </div>
        </Card>
      )}
      {(situacaoTurma === 'sem-turma' ||
        situacaoTurma === 'sem-escola' ||
        (situacaoTurma === 'com-turma' && trocandoDeTurma)) && (
        <EntrarNaTurma
          aoEntrar={refresh}
          explicacao={situacaoTurma === 'sem-escola' ? EXPLICACAO_SEM_ESCOLA : ''}
          focarAoAbrir={trocandoDeTurma}
        />
      )}

      {isPendingTeacher && (
        <Alert tone="info" className="a2l-anim-in a2l-delay-2">
          {TEXTO_DE_ESPERA}
        </Alert>
      )}

      {podeVerPainelDaTurma(profile?.role) && (
        <div className="a2l-grid a2l-grid--2 a2l-anim-in a2l-delay-2" style={{ marginBottom: 20 }}>
          <Card interactive onClick={() => navigate('/turma')}>
            <span className="a2l-icon-chip a2l-icon-chip--brand">
              <LuUsers size={20} />
            </span>
            <h3 style={{ fontSize: 'var(--a2l-text-lg)', marginTop: 14 }}>Minha turma</h3>
            <p
              style={{
                color: 'var(--a2l-ink-500)',
                marginTop: 6,
                fontSize: 'var(--a2l-text-base)',
              }}
            >
              Quem jogou na semana, quanto acertou e quem precisa de ajuda.
            </p>
          </Card>
          <Card interactive onClick={() => navigate('/turmas')}>
            <span className="a2l-icon-chip a2l-icon-chip--mint">
              <LuKeyRound size={20} />
            </span>
            <h3 style={{ fontSize: 'var(--a2l-text-lg)', marginTop: 14 }}>Turmas e códigos</h3>
            <p
              style={{
                color: 'var(--a2l-ink-500)',
                marginTop: 6,
                fontSize: 'var(--a2l-text-base)',
              }}
            >
              Crie turmas e mostre o código para os alunos entrarem.
            </p>
          </Card>
          <Card interactive onClick={() => navigate('/bncc')}>
            <span className="a2l-icon-chip a2l-icon-chip--sun">
              <LuBookOpen size={20} />
            </span>
            <h3 style={{ fontSize: 'var(--a2l-text-lg)', marginTop: 14 }}>BNCC do ano</h3>
            <p
              style={{
                color: 'var(--a2l-ink-500)',
                marginTop: 6,
                fontSize: 'var(--a2l-text-base)',
              }}
            >
              As habilidades do ano, com as questões que você já tem e o acerto da turma.
            </p>
          </Card>
        </div>
      )}

      {podeGerirEscola(profile) && (
        <Card
          interactive
          className="a2l-anim-in a2l-delay-2"
          style={{ marginBottom: 20 }}
          onClick={() => navigate('/escola')}
        >
          <span className="a2l-icon-chip a2l-icon-chip--sun">
            <LuSchool size={20} />
          </span>
          <h3 style={{ fontSize: 'var(--a2l-text-lg)', marginTop: 14 }}>Minha escola</h3>
          <p
            style={{ color: 'var(--a2l-ink-500)', marginTop: 6, fontSize: 'var(--a2l-text-base)' }}
          >
            Equipe, contrato, o que os alunos veem, professores pendentes e convites da escola.
          </p>
        </Card>
      )}

      {isTeacher && (
        <div className="a2l-grid a2l-grid--2 a2l-anim-in a2l-delay-2">
          <Card interactive onClick={() => navigate('/creation')}>
            <span className="a2l-icon-chip a2l-icon-chip--mint">
              <LuPencilRuler size={20} />
            </span>
            <h3 style={{ fontSize: 'var(--a2l-text-lg)', marginTop: 14 }}>Área de criação</h3>
            <p
              style={{
                color: 'var(--a2l-ink-500)',
                marginTop: 6,
                fontSize: 'var(--a2l-text-base)',
              }}
            >
              Envie documentos e monte desafios de palavras para suas turmas.
            </p>
          </Card>

          <Card interactive onClick={() => navigate('/admin')}>
            <span className="a2l-icon-chip a2l-icon-chip--sun">
              <LuSettings size={20} />
            </span>
            <h3 style={{ fontSize: 'var(--a2l-text-lg)', marginTop: 14 }}>Administração</h3>
            <p
              style={{
                color: 'var(--a2l-ink-500)',
                marginTop: 6,
                fontSize: 'var(--a2l-text-base)',
              }}
            >
              Métricas de uso, alunos, sessões e configuração dos jogos.
            </p>
          </Card>
        </div>
      )}
    </AppShell>
  )
}

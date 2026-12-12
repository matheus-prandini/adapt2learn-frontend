import React, { useEffect, useRef, useState } from 'react'
import {
  LuUsers,
  LuUserCheck,
  LuUserX,
  LuTriangleAlert,
  LuTarget,
  LuChevronRight,
} from 'react-icons/lu'
import { listarTurmas, painelDaTurma } from '../../api/turmasApi'
import { useProfile } from '../../auth/ProfileContext'
import { habilidadesParaSugerir, podeSugerir } from '../../utils/sugestaoDeAtividade'
import SugestaoDeAtividade from './SugestaoDeAtividade'
import ComoAplicar from './ComoAplicar'
import { iaLigada } from '../../utils/iaDoProfessor'
import { guardarUltimaTurma, lerUltimaTurma, turmaParaAbrir } from '../../utils/orientacaoDaEquipe'
import { celulaDaMeta, podeMudarMeta } from '../../utils/metaDaEscola'
import LinkInterno from '../../components/LinkInterno'
import {
  destaques,
  estadoDoPainel,
  nomeDoAluno,
  ordemDosAlunos,
  percentual,
  rotuloDeAcerto,
  tempoLegivel,
} from '../../utils/painelDaTurma'
import { caminhoDaFicha, tendenciasDoPainel, ultimasDuas } from '../../utils/evolucaoDoAluno'
import { NomeDaHabilidade, SetaDaTendencia, Tabela } from './painelVisual'
import {
  Alert,
  AppShell,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  Loader,
  PageHead,
  Stat,
} from '../../components/ui'

/**
 * "Minha turma" (front #52, adapt2learn#150). Lazy: fica fora do bundle do
 * aluno. As regras (ordem, destaque, rótulos, estado) estão em
 * utils/painelDaTurma.js, testadas sem DOM. O identificador do aluno serve só
 * de chave do React; na tela aparece o nome.
 */
/** localStorage, ou nada onde o navegador o nega. */
function armazenamento() {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export default function PainelDaTurma() {
  const [turmas, setTurmas] = useState(null)
  const [erroTurmas, setErroTurmas] = useState(null)
  const [turmaId, setTurmaId] = useState('')
  const [painel, setPainel] = useState(null)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState(null)
  const [tentativa, setTentativa] = useState(0)
  const vivo = useRef(true)
  const { profile } = useProfile()

  useEffect(() => {
    vivo.current = true
    return () => {
      vivo.current = false
    }
  }, [])

  useEffect(() => {
    listarTurmas()
      .then(lista => {
        if (!vivo.current) return
        const ativas = lista.filter(t => t.ativa)
        setTurmas(ativas)
        // Nunca abre vazia (front #150): a última vista neste aparelho ou a mais recente.
        setTurmaId(turmaParaAbrir(ativas, lerUltimaTurma(armazenamento())))
      })
      .catch(err => {
        if (vivo.current) setErroTurmas(err?.message || 'Não foi possível carregar as turmas.')
      })
  }, [])

  useEffect(() => {
    if (!turmaId) return undefined
    guardarUltimaTurma(armazenamento(), turmaId)
    let cancelado = false
    setCarregando(true)
    setErro(null)
    setPainel(null)
    painelDaTurma(turmaId, { semanas: 2 })
      .then(p => {
        if (!cancelado) setPainel(p)
      })
      .catch(err => {
        if (!cancelado) setErro(err?.message || 'Não foi possível carregar o painel da turma.')
      })
      .finally(() => {
        if (!cancelado) setCarregando(false)
      })
    return () => {
      cancelado = true
    }
  }, [turmaId, tentativa])

  return (
    <AppShell width="lg" back="/">
      <PageHead
        title="Minha turma"
        subtitle="Quem jogou nos últimos dias, quanto acertou e onde está travando."
      />

      {erroTurmas && <Alert tone="error">{erroTurmas}</Alert>}
      {!erroTurmas && turmas === null && <Loader label="Carregando turmas…" />}
      {turmas && turmas.length === 0 && (
        <EmptyState
          icon={<LuUsers size={24} />}
          title="Nenhuma turma ativa"
          description="Quando a escola cadastrar uma turma com você, ela aparece aqui."
        />
      )}

      {turmas && turmas.length > 1 && (
        <Field label="Turma" style={{ maxWidth: 360, marginBottom: 20 }}>
          <select value={turmaId} onChange={e => setTurmaId(e.target.value)}>
            {turmas.map(t => (
              <option key={t.id} value={t.id}>
                {t.serie ? `${t.nome} (${t.serie})` : t.nome}
              </option>
            ))}
          </select>
        </Field>
      )}

      {/* A meta é da escola: muda em Minha escola (front #145); aqui fica só a leitura. */}
      {podeMudarMeta(profile) && (
        <p style={{ margin: '0 0 20px', color: 'var(--a2l-ink-600)' }}>
          A meta semanal da escola agora fica em{' '}
          <LinkInterno to="/escola">Minha escola</LinkInterno>.
        </p>
      )}

      {turmaId && (
        <ConteudoDoPainel
          turmaId={turmaId}
          estado={estadoDoPainel({ carregando, erro, painel })}
          painel={painel}
          erro={erro}
          tentarDeNovo={() => setTentativa(n => n + 1)}
        />
      )}
    </AppShell>
  )
}

function ConteudoDoPainel({ turmaId, estado, painel, erro, tentarDeNovo }) {
  const { profile } = useProfile()
  if (estado === 'carregando') return <Loader label="Carregando o painel…" />
  if (estado === 'erro') {
    return (
      <Alert tone="error">
        {erro}{' '}
        <Button variant="ghost" size="sm" onClick={tentarDeNovo}>
          Tentar de novo
        </Button>
      </Alert>
    )
  }
  if (estado === 'sem-alunos') {
    return (
      <EmptyState
        icon={<LuUsers size={24} />}
        title="Esta turma ainda não tem alunos"
        description="Os alunos entram com o código da turma."
      />
    )
  }

  const janela = `nos últimos ${painel.janelaEmDias} dias`
  const travados = destaques(painel)
  const paraSugerir = habilidadesParaSugerir(travados)
  const alunos = ordemDosAlunos(painel.alunos, painel.errosParaDestaque)
  const comMeta = painel.metaSemanalMinutos !== null
  // Seta subiu/caiu (front #211): última semana contra a anterior. Sem
  // `evolucao` (backend anterior à #536), não há seta e a tela é a de antes.
  const tendencias = tendenciasDoPainel(painel.evolucao)
  const { atual } = ultimasDuas(painel.evolucao)
  const acertoDaTurma = atual
    ? { acertos: atual.acertos, tentativas: atual.tentativas }
    : painel.habilidadesDaTurma.reduce(
        (acc, h) => ({
          acertos: acc.acertos + h.acertos,
          tentativas: acc.tentativas + h.tentativas,
        }),
        { acertos: 0, tentativas: 0 }
      )
  const pctDaTurma = percentual(acertoDaTurma.acertos, acertoDaTurma.tentativas)

  return (
    <>
      {painel.leituraCortada && (
        <Alert tone="warning" style={{ marginBottom: 16 }}>
          A turma teve muita atividade {janela}, e o painel mostra só uma parte dela. Os números
          podem estar abaixo do real.
        </Alert>
      )}

      <div className="a2l-grid a2l-grid--stats" style={{ marginBottom: 20 }}>
        <Stat
          icon={<LuUserCheck size={16} />}
          label="Jogaram"
          value={painel.jogaram}
          foot={janela}
          tone="mint"
        />
        <Stat
          icon={<LuUserX size={16} />}
          label="Não jogaram"
          value={painel.naoJogaram}
          foot={janela}
          tone="neutral"
        />
        <Stat
          icon={<LuTarget size={16} />}
          label="Acerto da turma"
          value={
            <span
              style={{ display: 'inline-flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}
            >
              {pctDaTurma === null ? '—' : `${pctDaTurma}%`}
              <SetaDaTendencia t={tendencias.turma} />
            </span>
          }
          foot={
            tendencias.turma?.direcao === 'sem-base'
              ? `${janela} · ${tendencias.turma.texto}`
              : tendencias.turma
                ? `${janela} · comparado à semana anterior`
                : janela
          }
          tone="brand"
        />
        <Stat
          icon={<LuTriangleAlert size={16} />}
          label="Precisam de ajuda"
          value={new Set(travados.map(t => t.alunoId)).size}
          foot={`${painel.errosParaDestaque} erros seguidos ou mais`}
          tone="sun"
        />
      </div>

      {estado === 'ninguem-jogou' && (
        <EmptyState
          icon={<LuUsers size={24} />}
          title={`Ninguém jogou ${janela}`}
          description="Quando os alunos jogarem, os acertos e o tempo aparecem aqui."
        />
      )}

      {travados.length > 0 && (
        <Card style={{ marginBottom: 20 }}>
          <CardHeader
            icon={<LuTriangleAlert size={18} />}
            tone="sun"
            title="Precisam de ajuda"
            subtitle={`Terminaram a semana errando a mesma habilidade ${painel.errosParaDestaque} vezes seguidas ou mais.`}
          />
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 }}>
            {travados.map(t => (
              <li key={`${t.alunoId}-${t.skill}`}>
                <LinkInterno to={caminhoDaFicha(turmaId, t.alunoId)}>{t.nome}</LinkInterno>:{' '}
                <NomeDaHabilidade h={t} /> ({t.errosSeguidos} erros seguidos)
              </li>
            ))}
          </ul>
          {paraSugerir.map(h => (
            <SugestaoDeAtividade
              key={`${turmaId}-${h.skill}`}
              turmaId={turmaId}
              skill={h.skill}
              alunos={h.alunos}
            />
          ))}
        </Card>
      )}

      {painel.habilidadesDaTurma.length > 0 && (
        <Card style={{ marginBottom: 20 }}>
          <CardHeader title="Acerto da turma por habilidade" subtitle={janela} />
          <Tabela
            cabecalho={[
              'Habilidade',
              'Acertos',
              ...(painel.evolucao.length > 1 ? ['Desde a semana anterior'] : []),
            ]}
            linhas={painel.habilidadesDaTurma.map(h => ({
              chave: h.skill,
              celulas: [
                <NomeDaHabilidade key="h" h={h} />,
                rotuloDeAcerto(h),
                ...(painel.evolucao.length > 1
                  ? [
                      <SetaDaTendencia
                        key="t"
                        t={tendencias.porHabilidade(h.skill)}
                        mostrarSemBase
                      />,
                    ]
                  : []),
              ],
            }))}
          />
        </Card>
      )}

      {iaLigada(profile) && (
        <ComoAplicar
          key={turmaId}
          turmaId={turmaId}
          habilidades={painel.habilidadesDaTurma.map(h => h.skill).filter(podeSugerir)}
        />
      )}

      <Card>
        <CardHeader
          title="Alunos"
          subtitle="Quem precisa de ajuda aparece primeiro, depois quem não jogou. Toque no nome para ver as últimas 8 semanas."
        />
        <Tabela
          cabecalho={[
            'Aluno',
            'Jogou?',
            'Tempo respondendo',
            ...(comMeta ? ['Meta da semana'] : []),
            'Acerto por habilidade',
          ]}
          linhas={alunos.map(a => ({
            chave: a.alunoId,
            celulas: [
              <LinkInterno
                key="n"
                to={caminhoDaFicha(turmaId, a.alunoId)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                }}
              >
                {nomeDoAluno(a)}
                <LuChevronRight size={14} aria-hidden="true" />
              </LinkInterno>,
              a.jogou ? <Badge tone="mint">Sim</Badge> : <Badge tone="neutral">Não</Badge>,
              tempoLegivel(a.tempoRespondendoMs),
              ...(comMeta ? [<CelulaDaMeta key="meta" celula={celulaDaMeta(a.meta)} />] : []),
              a.habilidades.length ? (
                <ul
                  key="h"
                  style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 6 }}
                >
                  {a.habilidades.map(h => (
                    <li key={h.skill}>
                      <NomeDaHabilidade h={h} />: {rotuloDeAcerto(h)}
                    </li>
                  ))}
                </ul>
              ) : (
                '—'
              ),
            ],
          }))}
        />
      </Card>
    </>
  )
}

function CelulaDaMeta({ celula }) {
  if (!celula) return '—'
  return celula.abaixo ? (
    <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      {celula.texto} <Badge tone="sun">Abaixo da meta</Badge>
    </span>
  ) : (
    <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      {celula.texto} <Badge tone="success">Cumpriu</Badge>
    </span>
  )
}

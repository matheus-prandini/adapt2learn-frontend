import React, { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import {
  LuTarget,
  LuClock,
  LuCalendar,
  LuTriangleAlert,
  LuHistory,
  LuChartColumn,
  LuUserX,
  LuCheck,
  LuX,
} from 'react-icons/lu'
import { fichaDoAluno } from '../../api/turmasApi'
import { nomeDoAluno, percentual, rotuloDeAcerto, tempoLegivel } from '../../utils/painelDaTurma'
import {
  estadoDaFicha,
  ordemDasHabilidades,
  quandoLegivel,
  serieDaHabilidade,
  tendencia,
  totaisDaFicha,
  ultimasDuas,
  naSemana,
} from '../../utils/evolucaoDoAluno'
import {
  GraficoSemanal,
  MiniBarras,
  NomeDaHabilidade,
  SetaDaTendencia,
  Tabela,
} from './painelVisual'
import { MaioresDificuldades, MapaDeHabilidades } from './MapaDeHabilidades'
import {
  Alert,
  AppShell,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Loader,
  PageHead,
  Stat,
} from '../../components/ui'

/**
 * Ficha do aluno para o professor (front #211, adapt2learn#536): 8 semanas
 * de evolução por habilidade e as últimas tentativas. Lazy, fora do bundle do
 * aluno. Sem braço, grupo nem estudo (o backend não manda, e a normalização
 * em api/turmasApi.js não deixa passar). As regras estão em
 * utils/evolucaoDoAluno.js, testadas sem DOM.
 */
export default function FichaDoAluno() {
  const { classId = '', alunoId = '' } = useParams()
  const [ficha, setFicha] = useState(null)
  const [erro, setErro] = useState(null)
  const [carregando, setCarregando] = useState(true)
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    let cancelado = false
    setCarregando(true)
    setErro(null)
    fichaDoAluno(classId, alunoId)
      .then(f => {
        if (!cancelado) setFicha(f)
      })
      .catch(err => {
        if (!cancelado) setErro(err || new Error('Não foi possível carregar a ficha do aluno.'))
      })
      .finally(() => {
        if (!cancelado) setCarregando(false)
      })
    return () => {
      cancelado = true
    }
  }, [classId, alunoId, tentativa])

  const estado = estadoDaFicha({ carregando, erro, ficha })
  const titulo = ficha ? nomeDoAluno(ficha) : 'Ficha do aluno'

  return (
    <AppShell width="lg" back="/turma">
      <PageHead
        title={titulo}
        subtitle="As últimas 8 semanas de jogo, semana a semana. Cada semana são 7 dias, e a mais recente fica à direita."
      />
      <Conteudo
        estado={estado}
        ficha={ficha}
        erro={erro}
        tentarDeNovo={() => setTentativa(n => n + 1)}
      />
    </AppShell>
  )
}

const RECENTES_DE_INICIO = 10

function Conteudo({ estado, ficha, erro, tentarDeNovo }) {
  const [todasRecentes, setTodasRecentes] = useState(false)
  if (estado === 'carregando') return <Loader label="Carregando a ficha…" />
  if (estado === 'nao-encontrado') {
    return (
      <EmptyState
        icon={<LuUserX size={24} />}
        title="Aluno não encontrado nesta turma"
        description="Ele pode ter saído da turma. Volte ao painel e escolha outro aluno."
      />
    )
  }
  if (estado === 'sem-acesso') {
    return <Alert tone="error">Você não tem acesso a esta turma.</Alert>
  }
  if (estado === 'erro') {
    return (
      <Alert tone="error">
        {erro?.message || 'Não foi possível carregar a ficha do aluno.'}{' '}
        <Button variant="ghost" size="sm" onClick={tentarDeNovo}>
          Tentar de novo
        </Button>
      </Alert>
    )
  }
  if (estado === 'nunca-jogou') {
    return (
      <EmptyState
        icon={<LuCalendar size={24} />}
        title="Nenhum jogo nas últimas 8 semanas"
        description="Quando este aluno jogar, a evolução dele aparece aqui, semana a semana."
      />
    )
  }

  const totais = totaisDaFicha(ficha.semanas)
  const { atual, anterior } = ultimasDuas(ficha.semanas)
  const daSemana = tendencia(atual, anterior)
  const pAtual = atual ? percentual(atual.acertos, atual.tentativas) : null
  const limite = ficha.errosParaDestaque
  const travadas = ficha.travadoEm.filter(t => t.errosSeguidos >= limite)
  const habilidades = ordemDasHabilidades(ficha.habilidades, travadas)
  const travadaSet = new Set(travadas.map(t => t.skill))

  return (
    <>
      {ficha.leituraCortada && (
        <Alert tone="warning" style={{ marginBottom: 16 }}>
          Este aluno teve muita atividade no período, e a ficha mostra só uma parte dela. Os números
          podem estar abaixo do real.
        </Alert>
      )}

      {ficha.mapa && <MaioresDificuldades mapa={ficha.mapa} travadas={travadas} />}

      <div className="a2l-grid a2l-grid--stats" style={{ marginBottom: 20 }}>
        <Stat
          icon={<LuTarget size={16} />}
          label="Acerto nas 8 semanas"
          value={totais.percentual === null ? '—' : `${totais.percentual}%`}
          foot={`${totais.acertos} de ${totais.tentativas} tentativas`}
        />
        <Stat
          icon={<LuChartColumn size={16} />}
          label="Esta semana"
          value={
            <span
              style={{ display: 'inline-flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}
            >
              {pAtual === null ? '—' : `${pAtual}%`}
              <SetaDaTendencia t={daSemana} />
            </span>
          }
          foot={
            pAtual === null
              ? 'não jogou esta semana'
              : daSemana?.direcao === 'sem-base'
                ? daSemana.texto
                : 'comparado à semana anterior'
          }
          tone="mint"
        />
        <Stat
          icon={<LuClock size={16} />}
          label="Tempo respondendo"
          value={tempoLegivel(totais.tempoRespondendoMs)}
          foot="soma das 8 semanas"
          tone="neutral"
        />
        <Stat
          icon={<LuCalendar size={16} />}
          label="Semanas com jogo"
          value={`${totais.semanasComJogo} de ${ficha.semanas.length}`}
          tone="neutral"
        />
      </div>

      {travadas.length > 0 && (
        <Card style={{ marginBottom: 20 }}>
          <CardHeader
            icon={<LuTriangleAlert size={18} />}
            tone="sun"
            title="Precisa de ajuda"
            subtitle={`Terminou o período errando a mesma habilidade ${limite} vezes seguidas ou mais.`}
          />
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 }}>
            {travadas.map(t => (
              <li key={t.skill}>
                <NomeDaHabilidade h={t} /> ({t.errosSeguidos} erros seguidos)
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card style={{ marginBottom: 20 }}>
        <CardHeader
          icon={<LuChartColumn size={18} />}
          title="Acerto por semana"
          subtitle="Quanto acertou em cada semana. A semana com contorno é a atual."
        />
        <GraficoSemanal semanas={ficha.semanas} />
      </Card>

      {ficha.mapa?.recentes.length > 0 && <MapaDeHabilidades ficha={ficha} travadas={travadas} />}

      {/* Backend anterior à adapt2learn#896: a tabela de antes. */}
      {!ficha.mapa && habilidades.length > 0 && (
        <Card style={{ marginBottom: 20 }}>
          <CardHeader
            icon={<LuTarget size={18} />}
            title="Por habilidade"
            subtitle="As que pedem atenção aparecem primeiro. Cada barrinha é uma semana."
          />
          <Tabela
            legenda="Acerto por habilidade nas 8 semanas"
            cabecalho={[
              'Habilidade',
              'Semana a semana',
              'Nas 8 semanas',
              'Desde a semana anterior',
            ]}
            linhas={habilidades.map(h => ({
              chave: h.skill,
              celulas: [
                <span key="n" style={{ display: 'grid', gap: 4 }}>
                  <NomeDaHabilidade h={h} />
                  {travadaSet.has(h.skill) && (
                    <span>
                      <Badge tone="sun">Travado</Badge>
                    </span>
                  )}
                </span>,
                <MiniBarras key="b" serie={serieDaHabilidade(ficha.semanas, h.skill)} />,
                rotuloDeAcerto(h),
                <SetaDaTendencia
                  key="t"
                  t={tendencia(naSemana(atual, h.skill), anterior && naSemana(anterior, h.skill))}
                  mostrarSemBase
                />,
              ],
            }))}
          />
        </Card>
      )}

      <Card>
        <CardHeader
          icon={<LuHistory size={18} />}
          title="Tentativas recentes"
          subtitle="Da mais nova para a mais antiga."
        />
        {ficha.recentes.length === 0 ? (
          <p style={{ color: 'var(--a2l-ink-500)', margin: 0 }}>Nenhuma tentativa registrada.</p>
        ) : (
          <Tabela
            legenda="Tentativas recentes do aluno"
            cabecalho={['Quando', 'Jogo', 'Habilidade', 'Resultado', 'Tempo']}
            linhas={(todasRecentes
              ? ficha.recentes
              : ficha.recentes.slice(0, RECENTES_DE_INICIO)
            ).map((r, i) => ({
              chave: `${r.quando}-${i}`,
              celulas: [
                <span key="q" style={{ whiteSpace: 'nowrap' }}>
                  {quandoLegivel(r.quando)}
                </span>,
                r.jogo || '—',
                r.skill ? <NomeDaHabilidade key="h" h={r} /> : '—',
                r.acertou ? (
                  <Badge key="r" tone="success" icon={<LuCheck size={12} aria-hidden="true" />}>
                    Acertou
                  </Badge>
                ) : (
                  <Badge key="r" tone="danger" icon={<LuX size={12} aria-hidden="true" />}>
                    Errou
                  </Badge>
                ),
                r.tempoMs === null ? '—' : segundos(r.tempoMs),
              ],
            }))}
          />
        )}
        {ficha.recentes.length > RECENTES_DE_INICIO && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setTodasRecentes(v => !v)}
            aria-expanded={todasRecentes}
            style={{ marginTop: 12 }}
          >
            {todasRecentes
              ? 'Mostrar só as 10 mais recentes'
              : `Mostrar todas as ${ficha.recentes.length}`}
          </Button>
        )}
      </Card>
    </>
  )
}

function segundos(ms) {
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s} s`
  const m = Math.floor(s / 60)
  const resto = s % 60
  return resto ? `${m} min ${resto} s` : `${m} min`
}

import React, { useEffect, useRef, useState } from 'react'
import { LuChartColumn, LuUserCheck, LuUsers, LuTriangleAlert } from 'react-icons/lu'
import { lerPainelDaEscola } from '../../api/painelDaEscolaApi'
import {
  AVISO_DE_LEITURA_CORTADA,
  mensagemDoPainel,
  resumoDoPainel,
} from '../../utils/painelDaEscola'
import { guardarUltimaTurma } from '../../utils/orientacaoDaEquipe'
import LinkInterno from '../../components/LinkInterno'
import { SetaDaTendencia, Tabela } from './painelVisual'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Loader,
  Stat,
} from '../../components/ui'

/** localStorage, ou nada onde o navegador o nega. */
function armazenamento() {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/**
 * "Uso da escola" em Minha escola (front #244; adapt2learn#618): a
 * coordenação vê, turma por turma, quem está usando, quanto, e se o acerto
 * subiu ou caiu. Só números agregados; cada turma leva ao painel dela (que
 * abre pela última turma vista neste aparelho). Quem decide se a seção
 * aparece é MinhaEscola (`veUsoDaEscola`); 404 do backend (recurso desligado)
 * também a esconde.
 */
export default function UsoDaEscola() {
  const [painel, setPainel] = useState(undefined)
  const [erro, setErro] = useState(null)
  const [tentativa, setTentativa] = useState(0)
  const vivo = useRef(true)

  useEffect(() => {
    vivo.current = true
    setErro(null)
    setPainel(undefined)
    lerPainelDaEscola()
      .then(p => vivo.current && setPainel(p))
      .catch(err => {
        if (!vivo.current) return
        const msg = mensagemDoPainel(err)
        if (msg === null) setPainel(null)
        else setErro(msg)
      })
    return () => {
      vivo.current = false
    }
  }, [tentativa])

  if (painel === null) return null

  return (
    <Card style={{ marginBottom: 20 }}>
      <section aria-labelledby="uso-da-escola" data-testid="uso-da-escola">
        <CardHeader
          icon={<LuChartColumn size={18} />}
          title={<span id="uso-da-escola">Uso da escola</span>}
          subtitle="Quem está usando, quanto, e se o acerto está subindo, turma por turma."
        />
        {erro && (
          <Alert tone="error">
            {erro}{' '}
            <Button variant="ghost" size="sm" onClick={() => setTentativa(n => n + 1)}>
              Tentar de novo
            </Button>
          </Alert>
        )}
        {!erro && painel === undefined && <Loader label="Carregando o uso da escola…" />}
        {painel && <Conteudo resumo={resumoDoPainel(painel)} />}
      </section>
    </Card>
  )
}

function Conteudo({ resumo }) {
  return (
    <>
      {resumo.leituraCortada && (
        <Alert tone="warning" style={{ marginBottom: 14 }}>
          {AVISO_DE_LEITURA_CORTADA}
        </Alert>
      )}
      <div className="a2l-grid a2l-grid--stats" style={{ marginBottom: 16 }}>
        <Stat
          icon={<LuUserCheck size={16} />}
          label="Ativos na semana"
          value={resumo.ativos7}
          foot="alunos que jogaram nos últimos 7 dias"
          tone="mint"
        />
        <Stat
          icon={<LuUsers size={16} />}
          label="Ativos no mês"
          value={resumo.ativos28}
          foot="nos últimos 28 dias"
          tone="brand"
        />
        <Stat
          icon={<LuTriangleAlert size={16} />}
          label="Turmas sem uso"
          value={resumo.turmasSemUso.length}
          foot="nenhum aluno jogou nos últimos 7 dias"
          tone={resumo.turmasSemUso.length ? 'sun' : 'neutral'}
        />
      </div>
      {resumo.turmasSemUso.length > 0 && (
        <Alert tone="info" style={{ marginBottom: 14 }}>
          Sem uso na semana: {resumo.turmasSemUso.join(', ')}.
        </Alert>
      )}
      {resumo.turmas.length === 0 ? (
        <EmptyState
          icon={<LuUsers size={22} />}
          title="Nenhuma turma ativa"
          description="Quando a escola criar turmas, o uso de cada uma aparece aqui."
        />
      ) : (
        <Tabela
          legenda="Uso e acerto por turma nos últimos 7 dias"
          cabecalho={[
            'Turma',
            'Ativos (7 dias)',
            'Ativos (28 dias)',
            'Tempo respondendo',
            ...(resumo.comMeta ? [`Bateram a meta (${resumo.metaMinutos} min)`] : []),
            'Acerto',
            'Com trava',
          ]}
          linhas={resumo.turmas.map(t => ({
            chave: t.classId,
            celulas: [
              <span key="n" style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                <LinkInterno
                  to="/turma"
                  onClick={() => guardarUltimaTurma(armazenamento(), t.classId)}
                  aria-label={`Abrir o painel da turma ${t.nome}`}
                >
                  {t.nome}
                </LinkInterno>
                {t.semUso && <Badge tone="neutral">sem uso</Badge>}
              </span>,
              t.ativos7,
              t.ativos28,
              t.minutos,
              ...(resumo.comMeta ? [t.meta ?? '—'] : []),
              <span key="a" style={{ display: 'inline-flex', gap: 8, flexWrap: 'wrap' }}>
                {t.acerto}
                <SetaDaTendencia t={t.tendencia} />
              </span>,
              t.comTrava,
            ],
          }))}
        />
      )}
      <p className="a2l-hint" style={{ marginTop: 10 }}>
        Só números da turma, sem aluno. Para ver cada aluno, abra o painel da turma pelo nome dela.
      </p>
    </>
  )
}

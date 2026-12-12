import React, { useEffect, useMemo, useState } from 'react'
import { useLocation, useParams } from 'react-router'
import { LuGrid3X3, LuCircleDashed, LuTags, LuNetwork, LuUsers, LuX, LuInfo } from 'react-icons/lu'
import { explorarDocumento, listarExemplos } from '../../api/questoesDoDocumentoApi'
import { listarTurmas } from '../../api/turmasApi'
import { lerJogosDaEscola } from '../../api/versaoDosJogosApi'
import {
  ROTULO_DA_DIFICULDADE,
  acertoDaTurma,
  ehTurmaNaoEncontrada,
  estadoDaExploracao,
  ordemDasLinhas,
  questoesDaCelula,
  resumoDaExploracao,
} from '../../utils/exploracaoDoDocumento'
import GradeDoDocumento from './GradeDoDocumento'
import GerarParaCelula from './GerarParaCelula'
import PerguntarAoDocumento from './PerguntarAoDocumento'
import { useProfile } from '../../auth/ProfileContext'
import { iaLigada } from '../../utils/iaDoProfessor'
import MapaDeConceitos from './MapaDeConceitos'
import QuestaoGerada from './QuestaoGerada'
import {
  Alert,
  AppShell,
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
 * Explorar o documento (front #215, adapt2learn#546): numa tela, como o
 * documento do professor se encaixa na BNCC. Grade habilidade × dificuldade
 * (célula vazia é buraco), conceitos do mapa, e o acerto da turma escolhida.
 * Lazy, só para TEACHER_ROLES. Sem IA nova: tudo vem de uma leitura.
 *
 * `painelLateral` e `acoesDaCelulaVazia` são os pontos de extensão da mesa
 * por IA. Sem eles, e com o recurso `ia_do_professor` ligado na escola (front
 * #217), o painel é "Perguntar ao documento" e a célula vazia ganha "Gerar"
 * (só em escola sem estudo: com estudo, o backend recusa e o botão some).
 */
export default function ExplorarDocumento({ painelLateral = null, acoesDaCelulaVazia } = {}) {
  const { docId = '' } = useParams()
  const location = useLocation()
  const nomeDoArquivo = location.state?.filename || ''

  const [turmas, setTurmas] = useState([])
  const [turmaId, setTurmaId] = useState('')
  const [avisoTurma, setAvisoTurma] = useState('')
  const [exploracao, setExploracao] = useState(null)
  const [erro, setErro] = useState(null)
  const [carregando, setCarregando] = useState(true)
  const [tentativa, setTentativa] = useState(0)
  const [exemplos, setExemplos] = useState(null)
  const [selecionada, setSelecionada] = useState(null)
  const [mapaAberto, setMapaAberto] = useState(false)
  const [comEstudo, setComEstudo] = useState(null)
  const [avisoIa, setAvisoIa] = useState('')
  const { profile } = useProfile()
  const comIa = iaLigada(profile)
  const painel = painelLateral ?? (comIa ? <PerguntarAoDocumento docId={docId} /> : null)
  const acoes =
    acoesDaCelulaVazia ??
    (comIa && comEstudo === false
      ? (h, dificuldade) => (
          <GerarParaCelula
            docId={docId}
            habilidade={h.codigo}
            dificuldade={dificuldade}
            onConcluida={(g, resumo) => {
              setAvisoIa(`${h.codigo}: ${resumo}`)
              if (g.criadas > 0) {
                setExemplos(null)
                setTentativa(n => n + 1)
              }
            }}
          />
        )
      : undefined)

  useEffect(() => {
    let cancelado = false
    listarTurmas()
      .then(l => {
        if (!cancelado) setTurmas(l.filter(t => t.ativa))
      })
      .catch(() => {})
    lerJogosDaEscola()
      .then(r => {
        if (!cancelado) setComEstudo(r?.comEstudo === true)
      })
      .catch(() => {})
    return () => {
      cancelado = true
    }
  }, [])

  useEffect(() => {
    let cancelado = false
    setCarregando(true)
    setErro(null)
    explorarDocumento(docId, { classId: turmaId || null })
      .then(e => {
        if (!cancelado) setExploracao(e)
      })
      .catch(err => {
        if (cancelado) return
        // Turma de outro professor ou que saiu: volta à grade sem turma.
        if (turmaId && ehTurmaNaoEncontrada(err)) {
          setAvisoTurma('Não foi possível ver o acerto dessa turma. A grade aparece sem ela.')
          setTurmaId('')
          return
        }
        setErro(err || new Error('Não foi possível montar a grade do documento.'))
      })
      .finally(() => {
        if (!cancelado) setCarregando(false)
      })
    return () => {
      cancelado = true
    }
  }, [docId, turmaId, tentativa])

  // As questões entram só quando o professor abre uma célula.
  useEffect(() => {
    if (!selecionada || exemplos !== null) return undefined
    let cancelado = false
    listarExemplos(docId)
      .then(l => {
        if (!cancelado) setExemplos(l)
      })
      .catch(() => {
        if (!cancelado) setExemplos([])
      })
    return () => {
      cancelado = true
    }
  }, [selecionada, exemplos, docId])

  const estado = estadoDaExploracao({ carregando: carregando && !exploracao, erro, exploracao })
  const linhas = useMemo(
    () => (exploracao ? ordemDasLinhas(exploracao.habilidades) : []),
    [exploracao]
  )

  return (
    <AppShell width="xl" back="/creation">
      <PageHead
        title="Explorar o documento"
        subtitle={
          nomeDoArquivo
            ? `${nomeDoArquivo}: que habilidades da BNCC ele cobre, quantas questões há em cada dificuldade e onde faltam.`
            : 'Que habilidades da BNCC o documento cobre, quantas questões há em cada dificuldade e onde faltam.'
        }
      />

      {estado === 'carregando' && <Loader label="Montando a grade…" />}
      {estado === 'nao-encontrado' && (
        <EmptyState
          icon={<LuGrid3X3 size={24} />}
          title="Documento não encontrado"
          description="Ele pode ter sido excluído, ou ser de outra conta."
        />
      )}
      {estado === 'erro' && (
        <Alert tone="error">
          {erro?.message || 'Não foi possível montar a grade do documento.'}{' '}
          <Button variant="ghost" size="sm" onClick={() => setTentativa(n => n + 1)}>
            Tentar de novo
          </Button>
        </Alert>
      )}
      {estado === 'sem-classificacao' && (
        <EmptyState
          icon={<LuTags size={24} />}
          title="Este documento ainda não tem grade"
          description={exploracao.explicacao}
        />
      )}
      {estado === 'vazio' && (
        <EmptyState
          icon={<LuGrid3X3 size={24} />}
          title="Nenhuma habilidade da BNCC encontrada"
          description="As questões deste documento não trazem código da BNCC."
        />
      )}

      {avisoIa && (
        <Alert tone="info" style={{ marginBottom: 12 }}>
          {avisoIa}
        </Alert>
      )}

      {estado === 'ok' && (
        <Conteudo
          exploracao={exploracao}
          linhas={linhas}
          docId={docId}
          turmas={turmas}
          turmaId={turmaId}
          setTurmaId={id => {
            setAvisoTurma('')
            setTurmaId(id)
          }}
          avisoTurma={avisoTurma}
          atualizando={carregando}
          selecionada={selecionada}
          setSelecionada={setSelecionada}
          exemplos={exemplos}
          setExemplos={setExemplos}
          mapaAberto={mapaAberto}
          setMapaAberto={setMapaAberto}
          comEstudo={comEstudo}
          painelLateral={painel}
          acoesDaCelulaVazia={acoes}
        />
      )}
    </AppShell>
  )
}

function Conteudo({
  exploracao,
  linhas,
  docId,
  turmas,
  turmaId,
  setTurmaId,
  avisoTurma,
  atualizando,
  selecionada,
  setSelecionada,
  exemplos,
  setExemplos,
  mapaAberto,
  setMapaAberto,
  comEstudo,
  painelLateral,
  acoesDaCelulaVazia,
}) {
  const resumo = resumoDaExploracao(exploracao)
  const t = exploracao.turma
  const linhaSel = selecionada ? linhas.find(h => h.codigo === selecionada.codigo) : null

  return (
    // Com o painel lateral, duas colunas que viram uma no celular (flex-wrap).
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'flex-start' }}>
      <div style={{ minWidth: 0, flex: '999 1 620px' }}>
        <div className="a2l-grid a2l-grid--stats" style={{ marginBottom: 16 }}>
          <Stat icon={<LuTags size={16} />} label="Questões na grade" value={resumo.questoes} />
          <Stat
            icon={<LuGrid3X3 size={16} />}
            label="Habilidades da BNCC"
            value={resumo.habilidades}
            tone="mint"
          />
          <Stat
            icon={<LuCircleDashed size={16} />}
            label="Buracos"
            value={resumo.buracos}
            foot="células sem questão"
            tone={resumo.buracos ? 'sun' : 'neutral'}
          />
        </div>

        {resumo.avisos.map(a => (
          <p
            key={a}
            className="a2l-hint"
            style={{ margin: '0 0 8px', display: 'flex', gap: 6, alignItems: 'flex-start' }}
          >
            <LuInfo size={14} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
            {a}
          </p>
        ))}

        <div
          style={{
            display: 'flex',
            gap: 12,
            alignItems: 'flex-end',
            flexWrap: 'wrap',
            margin: '12px 0 16px',
          }}
        >
          <Field
            label="Ver o acerto de uma turma"
            hint="Últimos 7 dias nos jogos, nas habilidades que casam com as do documento."
            style={{ minWidth: 260, flex: '0 1 360px', marginBottom: 0 }}
          >
            <select value={turmaId} onChange={e => setTurmaId(e.target.value)}>
              <option value="">Sem turma</option>
              {turmas.map(tu => (
                <option key={tu.id} value={tu.id}>
                  {tu.serie ? `${tu.nome} (${tu.serie})` : tu.nome}
                </option>
              ))}
            </select>
          </Field>
          {exploracao.temMapa && (
            <Button
              variant={mapaAberto ? 'secondary' : 'ghost'}
              icon={<LuNetwork size={16} />}
              onClick={() => setMapaAberto(v => !v)}
              aria-expanded={mapaAberto}
            >
              {mapaAberto ? 'Esconder mapa de conceitos' : 'Ver mapa de conceitos'}
            </Button>
          )}
          {atualizando && <Loader label="Atualizando…" />}
        </div>

        {avisoTurma && (
          <Alert tone="warning" style={{ marginBottom: 12 }}>
            {avisoTurma}
          </Alert>
        )}
        {t?.leituraCortada && (
          <Alert tone="warning" style={{ marginBottom: 12 }}>
            A turma teve muita atividade nos últimos {t.janelaEmDias} dias, e os números mostram só
            uma parte dela. Podem estar abaixo do real.
          </Alert>
        )}

        {mapaAberto && (
          <MapaDeConceitos doc={{ id: docId }} onFechar={() => setMapaAberto(false)} />
        )}

        <Card flush style={{ padding: 0 }}>
          <GradeDoDocumento
            exploracao={exploracao}
            linhas={linhas}
            selecionada={selecionada}
            onSelecionar={sel =>
              setSelecionada(atual =>
                atual?.codigo === sel.codigo && atual?.dificuldade === sel.dificuldade ? null : sel
              )
            }
            acoesDaCelulaVazia={acoesDaCelulaVazia}
          />
        </Card>

        {linhaSel && (
          <QuestoesDaCelula
            docId={docId}
            linha={linhaSel}
            dificuldade={selecionada.dificuldade}
            exemplos={exemplos}
            comEstudo={comEstudo}
            onFechar={() => setSelecionada(null)}
            onAtualizada={novo =>
              setExemplos(prev => (prev ? prev.map(e => (e.id === novo.id ? novo : e)) : prev))
            }
          />
        )}

        {t && t.foraDoDocumento.length > 0 && (
          <Card style={{ marginTop: 20 }}>
            <CardHeader
              icon={<LuUsers size={18} />}
              title="A turma praticou, mas este documento não cobre"
              subtitle={`Habilidades que a turma ${t.nome} praticou nos jogos nos últimos ${t.janelaEmDias} dias e que não aparecem neste documento.`}
            />
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 10 }}>
              {t.foraDoDocumento.map(f => (
                <li key={f.codigo} style={{ display: 'grid', gap: 2 }}>
                  <span>
                    <strong>{f.codigo}</strong>
                    {f.descricao ? ` · ${f.descricao}` : ''}
                  </span>
                  <span className="a2l-hint" style={{ margin: 0 }}>
                    {acertoDaTurma(f).texto}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>

      {painelLateral && <aside style={{ minWidth: 0, flex: '1 1 300px' }}>{painelLateral}</aside>}
    </div>
  )
}

function QuestoesDaCelula({
  docId,
  linha,
  dificuldade,
  exemplos,
  comEstudo,
  onFechar,
  onAtualizada,
}) {
  const ids = linha.celulas[dificuldade]
  const titulo = `${linha.codigo} · ${ROTULO_DA_DIFICULDADE[dificuldade]}`
  return (
    <section aria-label={`Questões de ${titulo}`} className="a2l-anim-in" style={{ marginTop: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <h3 style={{ fontSize: 'var(--a2l-text-lg)', flex: 1, margin: 0 }}>
          Questões de <span style={{ color: 'var(--a2l-brand-600)' }}>{titulo}</span>
        </h3>
        <Button
          variant="ghost"
          size="sm"
          icon={<LuX size={14} />}
          onClick={onFechar}
          aria-label="Fechar as questões da célula"
        />
      </div>
      {exemplos === null ? (
        <Loader label="Carregando as questões…" />
      ) : (
        <ListaDaCelula
          ids={ids}
          exemplos={exemplos}
          docId={docId}
          comEstudo={comEstudo}
          onAtualizada={onAtualizada}
        />
      )}
    </section>
  )
}

function ListaDaCelula({ ids, exemplos, docId, comEstudo, onAtualizada }) {
  const { questoes, faltando } = questoesDaCelula(ids, exemplos)
  return (
    <div className="a2l-stack" style={{ gap: 10 }}>
      {questoes.map(ex => (
        <QuestaoGerada
          key={ex.id}
          docId={docId}
          exemplo={ex}
          comEstudo={comEstudo}
          onAtualizada={onAtualizada}
        />
      ))}
      {faltando > 0 && (
        <p className="a2l-hint" style={{ margin: 0 }}>
          {faltando === 1
            ? '1 questão desta célula não foi encontrada (pode ter sido excluída). Recarregue a página.'
            : `${faltando} questões desta célula não foram encontradas (podem ter sido excluídas). Recarregue a página.`}
        </p>
      )}
    </div>
  )
}

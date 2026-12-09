import React, { useEffect, useRef, useState } from 'react'
import { LuUsers, LuUserCheck, LuUserX, LuTriangleAlert, LuTarget } from 'react-icons/lu'
import { listarTurmas, painelDaTurma } from '../../api/turmasApi'
import { gravarMetaDaEscola, lerMetaDaEscola } from '../../api/metaDaEscolaApi'
import { useProfile } from '../../auth/ProfileContext'
import { habilidadesParaSugerir } from '../../utils/sugestaoDeAtividade'
import SugestaoDeAtividade from './SugestaoDeAtividade'
import { guardarUltimaTurma, lerUltimaTurma, turmaParaAbrir } from '../../utils/orientacaoDaEquipe'
import { celulaDaMeta, lerCampoDeMinutos, podeMudarMeta } from '../../utils/metaDaEscola'
import {
  destaques,
  estadoDoPainel,
  nomeDoAluno,
  ordemDosAlunos,
  rotuloDeAcerto,
  rotuloDaHabilidade,
  tempoLegivel,
} from '../../utils/painelDaTurma'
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
    painelDaTurma(turmaId)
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

      {podeMudarMeta(profile) && <MetaDaEscola aoGravar={() => setTentativa(n => n + 1)} />}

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
                <strong>{t.nome}</strong>: <NomeDaHabilidade h={t} /> ({t.errosSeguidos} erros
                seguidos)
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
            cabecalho={['Habilidade', 'Acertos']}
            linhas={painel.habilidadesDaTurma.map(h => ({
              chave: h.skill,
              celulas: [<NomeDaHabilidade key="h" h={h} />, rotuloDeAcerto(h)],
            }))}
          />
        </Card>
      )}

      <Card>
        <CardHeader
          title="Alunos"
          subtitle={`Quem precisa de ajuda aparece primeiro, depois quem não jogou.`}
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
              nomeDoAluno(a),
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

/**
 * Nome da habilidade (front #137): a descrição em até duas linhas, com o
 * código BNCC menor ao lado; sem descrição, só o código. O texto inteiro fica
 * no `title` e no DOM (o leitor de tela lê tudo; o corte é só visual).
 */
function NomeDaHabilidade({ h }) {
  const r = rotuloDaHabilidade(h)
  if (!r.codigo) return <span>{r.principal}</span>
  return (
    <span title={r.completo}>
      <span
        style={{
          display: '-webkit-inline-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
          verticalAlign: 'bottom',
        }}
      >
        {r.principal}
      </span>{' '}
      <span
        style={{
          fontSize: 'var(--a2l-text-sm)',
          color: 'var(--a2l-ink-500)',
          whiteSpace: 'nowrap',
        }}
      >
        · {r.codigo}
      </span>
    </span>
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

/**
 * A coordenação liga, muda ou desliga a meta semanal da escola (#53). Só
 * aparece para quem o backend deixa gravar; escola com estudo recebe 409 de
 * lá, e a mensagem do backend aparece aqui.
 */
function MetaDaEscola({ aoGravar }) {
  const [atual, setAtual] = useState(undefined)
  const [campo, setCampo] = useState('')
  const [erro, setErro] = useState(null)
  const [aviso, setAviso] = useState(null)
  const [gravando, setGravando] = useState(false)

  useEffect(() => {
    let vivo = true
    lerMetaDaEscola()
      .then(m => {
        if (!vivo) return
        setAtual(m)
        setCampo(m === null ? '' : String(m))
      })
      .catch(err => {
        if (vivo) setErro(err?.message || 'Não foi possível ler a meta.')
      })
    return () => {
      vivo = false
    }
  }, [])

  const gravar = async e => {
    e.preventDefault()
    setAviso(null)
    const lido = lerCampoDeMinutos(campo)
    if (!lido.ok) {
      setErro(lido.erro)
      return
    }
    setErro(null)
    setGravando(true)
    try {
      const m = await gravarMetaDaEscola(lido.minutos)
      setAtual(m)
      setCampo(m === null ? '' : String(m))
      setAviso(m === null ? 'Meta desligada.' : `Meta gravada: ${m} minutos por semana.`)
      aoGravar()
    } catch (err) {
      setErro(err?.message || 'Não foi possível gravar a meta.')
    } finally {
      setGravando(false)
    }
  }

  return (
    <Card style={{ marginBottom: 20 }}>
      <CardHeader
        icon={<LuTarget size={18} />}
        title="Meta semanal da escola"
        subtitle={
          atual === undefined
            ? 'Carregando…'
            : atual === null
              ? 'Desligada. Os alunos não veem meta nenhuma.'
              : `Ligada: ${atual} minutos de prática por aluno, por semana.`
        }
      />
      <form
        onSubmit={gravar}
        style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}
      >
        <Field
          label="Minutos por semana"
          hint="Deixe vazio para desligar. Cada aluno vê só o próprio progresso, sem ranking."
          error={erro}
          style={{ maxWidth: 280 }}
        >
          <input
            type="text"
            inputMode="numeric"
            value={campo}
            onChange={e => setCampo(e.target.value)}
            disabled={atual === undefined || gravando}
          />
        </Field>
        <Button type="submit" variant="primary" disabled={atual === undefined || gravando}>
          {gravando ? 'Gravando…' : 'Gravar'}
        </Button>
      </form>
      {aviso && (
        <Alert tone="success" style={{ marginTop: 12 }}>
          {aviso}
        </Alert>
      )}
    </Card>
  )
}

function Tabela({ cabecalho, linhas }) {
  return (
    <div className="a2l-table-wrap">
      <table className="a2l-table">
        <thead>
          <tr>
            {cabecalho.map(c => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map(l => (
            <tr key={l.chave}>
              {l.celulas.map((c, i) => (
                <td key={i}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

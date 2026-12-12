import React, { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { LuBookOpen, LuCopy, LuCheck, LuSearch, LuTags, LuUsers, LuFileText } from 'react-icons/lu'
import { lerBnccDoAno } from '../../api/bnccDoAnoApi'
import { listarTurmas } from '../../api/turmasApi'
import { useProfile } from '../../auth/ProfileContext'
import LinkInterno from '../../components/LinkInterno'
import { acertoDaTurma, ehTurmaNaoEncontrada } from '../../utils/exploracaoDoDocumento'
import { iaLigada } from '../../utils/iaDoProfessor'
import {
  ANOS_DA_BNCC,
  DISCIPLINAS_DA_BNCC,
  anosDaHabilidade,
  filtrarGrupos,
  filtroInicial,
  resumoDoAno,
  rotuloDeQuestoes,
} from '../../utils/bnccDoAno'
import ComoAplicar from './ComoAplicar'
import {
  Alert,
  AppShell,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Loader,
  PageHead,
  Stat,
} from '../../components/ui'

/**
 * BNCC do ano (front #219, adapt2learn#559): o professor percorre a BNCC do
 * ano que ensina, com o texto oficial, agrupada por unidade temática ou campo
 * de atuação. Com uma turma, cada habilidade mostra as questões que a escola
 * já tem e o acerto da turma, com link para a mesa do documento e, com a IA do
 * professor ligada, o roteiro "Como aplicar". Lazy, só para a equipe. Sem IA
 * nova: tudo vem de uma leitura.
 */
export default function BnccDoAno() {
  const [params, setParams] = useSearchParams()
  const filtro = filtroInicial({ ano: params.get('ano'), disciplina: params.get('disciplina') })
  const turmaId = params.get('turma') || ''

  const [turmas, setTurmas] = useState([])
  const [bncc, setBncc] = useState(null)
  const [erro, setErro] = useState(null)
  const [carregando, setCarregando] = useState(true)
  const [tentativa, setTentativa] = useState(0)
  const [avisoTurma, setAvisoTurma] = useState('')
  const [busca, setBusca] = useState('')
  const [soSemQuestao, setSoSemQuestao] = useState(false)
  const { profile } = useProfile()
  const comIa = iaLigada(profile)

  function mudar(campo, valor) {
    const novo = new URLSearchParams(params)
    if (valor) novo.set(campo, valor)
    else novo.delete(campo)
    setParams(novo, { replace: true })
  }

  useEffect(() => {
    let cancelado = false
    listarTurmas()
      .then(l => {
        if (!cancelado) setTurmas(l.filter(t => t.ativa))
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
    lerBnccDoAno({ ano: filtro.ano, disciplina: filtro.disciplina, classId: turmaId || null })
      .then(b => {
        if (!cancelado) setBncc(b)
      })
      .catch(err => {
        if (cancelado) return
        // Turma de outro professor ou que saiu: segue sem turma.
        if (turmaId && ehTurmaNaoEncontrada(err)) {
          setAvisoTurma('Não foi possível ver essa turma. A BNCC aparece sem os números dela.')
          mudar('turma', '')
          return
        }
        setErro(err || new Error('Não foi possível carregar a BNCC do ano.'))
      })
      .finally(() => {
        if (!cancelado) setCarregando(false)
      })
    return () => {
      cancelado = true
    }
    // `mudar` lê os params do render; o efeito depende só do filtro.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtro.ano, filtro.disciplina, turmaId, tentativa])

  const comTurma = Boolean(bncc?.turma)
  const grupos = useMemo(
    () =>
      bncc ? filtrarGrupos(bncc.grupos, busca, { soSemQuestao: comTurma && soSemQuestao }) : [],
    [bncc, busca, soSemQuestao, comTurma]
  )
  const resumo = bncc ? resumoDoAno(bncc.grupos, comTurma) : null

  return (
    <AppShell width="xl" back="/">
      <PageHead
        title="BNCC do ano"
        subtitle="As habilidades da BNCC do ano que você ensina, com o texto oficial. Escolha uma turma para ver as questões que a escola já tem e como a turma está em cada uma."
      />

      <Card style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
          <Field label="Ano" style={{ minWidth: 160 }}>
            <select value={filtro.ano} onChange={e => mudar('ano', e.target.value)}>
              {ANOS_DA_BNCC.map(a => (
                <option key={a.valor} value={a.valor}>
                  {a.rotulo}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Disciplina" style={{ minWidth: 200 }}>
            <select value={filtro.disciplina} onChange={e => mudar('disciplina', e.target.value)}>
              {DISCIPLINAS_DA_BNCC.map(d => (
                <option key={d.valor} value={d.valor}>
                  {d.rotulo}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Turma" style={{ minWidth: 220 }}>
            <select
              value={turmaId}
              onChange={e => {
                setAvisoTurma('')
                mudar('turma', e.target.value)
              }}
            >
              <option value="">Sem turma (só a BNCC)</option>
              {turmas.map(t => (
                <option key={t.id} value={t.id}>
                  {t.serie ? `${t.nome} (${t.serie})` : t.nome}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Buscar por código ou palavra" style={{ flex: '1 1 240px' }}>
            <input
              type="search"
              value={busca}
              onChange={e => setBusca(e.target.value)}
              placeholder="EF06MA07, frações, leitura…"
            />
          </Field>
        </div>
        {comTurma && (
          <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center', marginTop: 12 }}>
            <input
              type="checkbox"
              checked={soSemQuestao}
              onChange={e => setSoSemQuestao(e.target.checked)}
            />
            Só as habilidades sem questão nos documentos da escola
          </label>
        )}
      </Card>

      {avisoTurma && (
        <Alert tone="info" style={{ marginBottom: 12 }}>
          {avisoTurma}
        </Alert>
      )}

      {carregando && !bncc && <Loader label="Carregando a BNCC…" />}
      {erro && (
        <Alert tone="error">
          {erro.message || 'Não foi possível carregar a BNCC do ano.'}{' '}
          <Button variant="ghost" size="sm" onClick={() => setTentativa(n => n + 1)}>
            Tentar de novo
          </Button>
        </Alert>
      )}

      {bncc && !erro && (
        <>
          <div className="a2l-grid a2l-grid--stats" style={{ marginBottom: 16 }}>
            <Stat
              icon={<LuBookOpen size={16} />}
              label="Habilidades do ano"
              value={resumo.habilidades}
            />
            {comTurma && (
              <Stat
                icon={<LuTags size={16} />}
                label="Com questão na escola"
                value={resumo.comQuestao}
                tone="mint"
              />
            )}
            {comTurma && (
              <Stat
                icon={<LuUsers size={16} />}
                label={`Praticadas pela turma (${bncc.turma.janelaEmDias} dias)`}
                value={resumo.praticadas}
                tone="sun"
              />
            )}
          </div>

          {bncc.turma?.leituraCortada && (
            <Alert tone="info" style={{ marginBottom: 12 }}>
              A turma tem muitas tentativas na semana: os números podem estar incompletos.
            </Alert>
          )}

          {carregando && <Loader label="Atualizando…" />}

          {grupos.length === 0 ? (
            <EmptyState
              icon={<LuSearch size={24} />}
              title="Nenhuma habilidade encontrada"
              description={
                busca
                  ? 'Tente outra palavra ou o código da habilidade.'
                  : 'Não há habilidade da BNCC para esse filtro.'
              }
            />
          ) : (
            grupos.map(g => (
              <section key={g.nome} style={{ marginBottom: 24 }}>
                <h2 style={{ fontSize: 'var(--a2l-text-lg)', margin: '0 0 10px' }}>
                  {g.nome}{' '}
                  <span style={{ color: 'var(--a2l-ink-500)', fontWeight: 400 }}>
                    ({g.habilidades.length})
                  </span>
                </h2>
                <div style={{ display: 'grid', gap: 10 }}>
                  {g.habilidades.map(h => (
                    <Habilidade
                      key={h.codigo}
                      h={h}
                      turmaId={comTurma ? bncc.turma.classId : ''}
                      comIa={comIa}
                    />
                  ))}
                </div>
              </section>
            ))
          )}

          {bncc.fonte && (
            <p style={{ color: 'var(--a2l-ink-500)', fontSize: 'var(--a2l-text-xs)' }}>
              Texto oficial da BNCC homologada. {bncc.fonte}
            </p>
          )}
        </>
      )}
    </AppShell>
  )
}

function CopiarCodigo({ codigo }) {
  const [copiado, setCopiado] = useState(false)
  async function copiar() {
    try {
      await navigator.clipboard.writeText(codigo)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 1500)
    } catch {
      setCopiado(false)
    }
  }
  return (
    <button
      type="button"
      onClick={copiar}
      aria-label={copiado ? `Código ${codigo} copiado` : `Copiar o código ${codigo}`}
      title="Copiar o código"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        border: 0,
        background: 'transparent',
        cursor: 'pointer',
        padding: 0,
      }}
    >
      <Badge tone="brand" style={{ userSelect: 'all' }}>
        {codigo}
      </Badge>
      {copiado ? <LuCheck size={14} aria-hidden="true" /> : <LuCopy size={14} aria-hidden="true" />}
    </button>
  )
}

function Habilidade({ h, turmaId, comIa }) {
  const [comoAplicarAberto, setComoAplicarAberto] = useState(false)
  const anos = anosDaHabilidade(h.anos)
  const a = turmaId ? acertoDaTurma(h.acertoTurma) : null

  return (
    <Card>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <CopiarCodigo codigo={h.codigo} />
        {anos && (
          <span style={{ color: 'var(--a2l-ink-500)', fontSize: 'var(--a2l-text-sm)' }}>
            {anos}
          </span>
        )}
        {h.praticaDeLinguagem && <Badge tone="neutral">{h.praticaDeLinguagem}</Badge>}
      </div>
      <p style={{ margin: '8px 0 6px', color: 'var(--a2l-ink-800)' }}>{h.texto}</p>
      {h.objetosDeConhecimento.length > 0 && (
        <p style={{ margin: 0, color: 'var(--a2l-ink-500)', fontSize: 'var(--a2l-text-sm)' }}>
          Objeto de conhecimento: {h.objetosDeConhecimento.join('; ')}
        </p>
      )}

      {turmaId && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 16,
            marginTop: 10,
            paddingTop: 10,
            borderTop: '1px solid var(--a2l-line)',
            fontSize: 'var(--a2l-text-sm)',
          }}
        >
          <span>
            <strong>{rotuloDeQuestoes(h.questoes ?? 0)}</strong> nos documentos da escola
          </span>
          <span>
            Turma: <strong>{a.texto}</strong>
            {a.percentual !== null && ` · ${a.rotulo}`}
          </span>
          {h.documentos && h.documentos.length > 0 && (
            <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 8 }}>
              {h.documentos.map(d => (
                <LinkInterno
                  key={d.documentId}
                  to={`/creation/documento/${encodeURIComponent(d.documentId)}/explorar`}
                >
                  <LuFileText size={14} aria-hidden="true" /> {d.nome || 'Documento'} (
                  {rotuloDeQuestoes(d.questoes)})
                </LinkInterno>
              ))}
            </span>
          )}
          {comIa && (
            <Button variant="ghost" size="sm" onClick={() => setComoAplicarAberto(v => !v)}>
              {comoAplicarAberto ? 'Fechar o roteiro' : 'Como aplicar'}
            </Button>
          )}
        </div>
      )}
      {turmaId && comIa && comoAplicarAberto && (
        <div style={{ marginTop: 12 }}>
          <ComoAplicar turmaId={turmaId} habilidades={[h.codigo]} />
        </div>
      )}
    </Card>
  )
}

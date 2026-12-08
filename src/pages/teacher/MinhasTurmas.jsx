import React, { useEffect, useRef, useState } from 'react'
import { toast } from 'react-toastify'
import { LuPlus, LuRefreshCw, LuMonitor, LuUsers, LuX } from 'react-icons/lu'
import { criarTurma, gerarCodigoNovo, listarTurmas } from '../../api/turmasApi'
import { GRADE_OPTIONS } from '../../constants/schools'
import {
  codigoParaProjetar,
  nomeDeTurmaValido,
  ordemDasTurmas,
  situacaoDoCodigo,
} from '../../utils/codigoDaTurma'
import {
  Alert,
  AppShell,
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  EmptyState,
  Field,
  Loader,
  PageHead,
} from '../../components/ui'

/**
 * "Minhas turmas" (front #34, adapt2learn#122): criar turma, ver o código em
 * fonte grande para projetar na sala e gerar um código novo. Lazy: fica fora do
 * bundle do aluno. A escola é a do token: o backend não aceita outra.
 */
export default function MinhasTurmas() {
  const [turmas, setTurmas] = useState(null)
  const [erro, setErro] = useState(null)
  const [nome, setNome] = useState('')
  const [serie, setSerie] = useState('')
  const [criando, setCriando] = useState(false)
  const [trocando, setTrocando] = useState(null) // turma cujo código vai ser trocado
  const [ocupado, setOcupado] = useState(false)
  const [projetada, setProjetada] = useState(null)
  const vivo = useRef(true)

  useEffect(() => {
    vivo.current = true
    listarTurmas()
      .then(lista => vivo.current && setTurmas(lista))
      .catch(err => vivo.current && setErro(err?.message || 'Não foi possível carregar as turmas.'))
    return () => {
      vivo.current = false
    }
  }, [])

  async function criar(e) {
    e.preventDefault()
    if (!nomeDeTurmaValido(nome)) return
    setCriando(true)
    try {
      const turma = await criarTurma({ nome, serie })
      if (!vivo.current) return
      setTurmas(prev => [turma, ...(prev || [])])
      setNome('')
      setSerie('')
      toast.success(`Turma ${turma.nome} criada.`)
    } catch (err) {
      toast.error(err.message)
    } finally {
      if (vivo.current) setCriando(false)
    }
  }

  async function confirmarCodigoNovo() {
    const turma = trocando
    setOcupado(true)
    try {
      const novo = await gerarCodigoNovo(turma.id)
      if (!vivo.current) return
      setTurmas(prev => prev.map(t => (t.id === turma.id ? { ...t, ...novo } : t)))
      toast.success('Código novo gerado. O anterior já não vale.')
    } catch (err) {
      toast.error(err.message)
    } finally {
      if (vivo.current) {
        setOcupado(false)
        setTrocando(null)
      }
    }
  }

  return (
    <AppShell width="lg" back="/">
      <ConfirmDialog
        open={!!trocando}
        title="Gerar código novo"
        message={
          trocando
            ? `O código atual da turma ${trocando.nome} deixa de valer na hora. Alunos que ainda não entraram vão precisar do código novo.`
            : ''
        }
        confirmLabel="Gerar código novo"
        busy={ocupado}
        onConfirm={confirmarCodigoNovo}
        onCancel={() => setTrocando(null)}
      />
      {projetada && <CodigoProjetado turma={projetada} fechar={() => setProjetada(null)} />}

      <PageHead
        title="Minhas turmas"
        subtitle="Crie a turma e mostre o código para os alunos entrarem."
      />

      <Card style={{ marginBottom: 20 }}>
        <CardHeader title="Nova turma" />
        <form
          onSubmit={criar}
          style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' }}
        >
          <Field label="Nome da turma" style={{ flex: '2 1 220px' }}>
            <input
              required
              maxLength={80}
              placeholder="ex.: 7º ano B"
              value={nome}
              onChange={e => setNome(e.target.value)}
            />
          </Field>
          <Field label="Série (opcional)" style={{ flex: '1 1 180px' }}>
            <select value={serie} onChange={e => setSerie(e.target.value)}>
              <option value="">Sem série</option>
              {GRADE_OPTIONS.map(g => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </Field>
          <Button
            type="submit"
            icon={<LuPlus size={16} />}
            loading={criando}
            disabled={!nomeDeTurmaValido(nome) || criando}
          >
            Criar turma
          </Button>
        </form>
      </Card>

      {erro && <Alert tone="error">{erro}</Alert>}
      {!erro && turmas === null && <Loader label="Carregando turmas…" />}
      {turmas && turmas.length === 0 && (
        <EmptyState
          icon={<LuUsers size={24} />}
          title="Nenhuma turma ainda"
          description="Crie a primeira turma acima. O código aparece aqui."
        />
      )}

      {turmas && turmas.length > 0 && (
        <div className="a2l-grid a2l-grid--2">
          {ordemDasTurmas(turmas).map(t => (
            <CartaoDaTurma
              key={t.id}
              turma={t}
              projetar={() => setProjetada(t)}
              trocarCodigo={() => setTrocando(t)}
            />
          ))}
        </div>
      )}
    </AppShell>
  )
}

const estiloDoCodigo = {
  fontFamily: 'var(--a2l-font-mono)',
  fontWeight: 800,
  letterSpacing: '0.08em',
  color: 'var(--a2l-ink-900)',
  lineHeight: 1.1,
}

function CartaoDaTurma({ turma, projetar, trocarCodigo }) {
  const situacao = situacaoDoCodigo(turma.codigo, turma.codigoExpiraEm)
  const temCodigo = situacao.tipo === 'valido' || situacao.tipo === 'vence-logo'
  return (
    <Card>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <h3 style={{ fontSize: 'var(--a2l-text-lg)', margin: 0 }}>{turma.nome}</h3>
        {turma.serie && <Badge tone="neutral">{turma.serie}</Badge>}
        {!turma.ativa && <Badge tone="neutral">Inativa</Badge>}
      </div>
      <p className="a2l-label" style={{ marginTop: 16 }}>
        Código da turma
      </p>
      <p
        style={{ ...estiloDoCodigo, fontSize: 'clamp(2.25rem, 6vw, 3rem)', margin: '4px 0 0' }}
        aria-label={temCodigo ? `Código ${turma.codigo.split('').join(' ')}` : undefined}
      >
        {temCodigo ? codigoParaProjetar(turma.codigo) : '—'}
      </p>
      <p
        className="a2l-hint"
        style={
          situacao.tipo === 'expirado' || situacao.tipo === 'vence-logo'
            ? { color: 'var(--a2l-danger)' }
            : undefined
        }
      >
        {situacao.texto}
      </p>
      <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
        {temCodigo && (
          <Button variant="secondary" size="sm" icon={<LuMonitor size={15} />} onClick={projetar}>
            Projetar
          </Button>
        )}
        <Button variant="ghost" size="sm" icon={<LuRefreshCw size={15} />} onClick={trocarCodigo}>
          Gerar código novo
        </Button>
      </div>
    </Card>
  )
}

/** O código em tela cheia, para projetar na sala. Fecha com Esc ou no botão. */
function CodigoProjetado({ turma, fechar }) {
  const caixa = useRef(null)
  useEffect(() => {
    caixa.current?.querySelector('button')?.focus()
    const aoTeclar = e => e.key === 'Escape' && fechar()
    document.addEventListener('keydown', aoTeclar)
    return () => document.removeEventListener('keydown', aoTeclar)
  }, [fechar])
  return (
    <div
      ref={caixa}
      role="dialog"
      aria-modal="true"
      aria-label={`Código da turma ${turma.nome}`}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'var(--a2l-surface)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 24,
        padding: 24,
        textAlign: 'center',
      }}
    >
      <p style={{ fontSize: 'clamp(1.5rem, 4vw, 2.5rem)', fontWeight: 700, margin: 0 }}>
        {turma.nome}
      </p>
      <p style={{ fontSize: 'clamp(1.25rem, 3vw, 2rem)', margin: 0, color: 'var(--a2l-ink-700)' }}>
        Entre na turma com o código:
      </p>
      <p style={{ ...estiloDoCodigo, fontSize: 'clamp(4rem, 16vw, 12rem)', margin: 0 }}>
        {codigoParaProjetar(turma.codigo)}
      </p>
      <Button variant="secondary" icon={<LuX size={16} />} onClick={fechar}>
        Fechar
      </Button>
    </div>
  )
}

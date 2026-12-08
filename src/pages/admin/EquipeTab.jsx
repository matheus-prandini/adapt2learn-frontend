import React, { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'react-toastify'
import { LuInbox, LuLock, LuSchool } from 'react-icons/lu'
import { listarEquipe, promoverACoordenacao } from '../../api/equipeApi'
import { motivoValido } from '../../api/papeis'
import { estadoDeAcesso } from '../../utils/acessoRestrito'
import {
  mensagemDaPromocao,
  ordemDaEquipe,
  podePromover,
  rotuloDoEstado,
  rotuloDoPapel,
} from '../../utils/equipeDaEscola'
import { Alert, Badge, Button, Card, EmptyState, Field, Loader } from '../../components/ui'
import SchoolSelect from './SchoolSelect'
import SectionTitle from './SectionTitle'

const TOM_DO_PAPEL = {
  school_admin: 'brand',
  admin: 'brand',
  teacher: 'success',
  teacher_pending: 'neutral',
}

/**
 * Equipe da escola escolhida (front #108, adapt2learn#316): professores,
 * pendentes e coordenação, com "Promover a coordenação" para professor já
 * aprovado. Só a marca platform_admin vê; para os demais o backend responde
 * 403 e a aba explica, sem tratar como erro.
 */
export default function EquipeTab({ school, onSchoolChange }) {
  const [membros, setMembros] = useState(null)
  const [acesso, setAcesso] = useState({ tipo: 'ok' })
  const [alvo, setAlvo] = useState(null)
  const vivo = useRef(true)

  const carregar = useCallback(() => {
    if (!school) {
      setMembros([])
      return
    }
    setMembros(null)
    setAcesso({ tipo: 'ok' })
    listarEquipe(school)
      .then(lista => vivo.current && setMembros(lista))
      .catch(erro => {
        if (!vivo.current) return
        setAcesso(estadoDeAcesso({ erro }, 'Não foi possível carregar a equipe da escola.'))
        setMembros([])
      })
  }, [school])

  useEffect(() => {
    vivo.current = true
    carregar()
    return () => {
      vivo.current = false
    }
  }, [carregar])

  function promovido(uid) {
    setMembros(prev => (prev || []).map(m => (m.uid === uid ? { ...m, papel: 'school_admin' } : m)))
  }

  let corpo
  if (acesso.tipo === 'sem-permissao') {
    corpo = (
      <Card quiet>
        <EmptyState
          icon={<LuLock size={22} />}
          title="Só o administrador da plataforma vê a equipe das escolas"
        />
      </Card>
    )
  } else if (acesso.tipo === 'erro') {
    corpo = (
      <Alert tone="error">
        {acesso.mensagem}{' '}
        <Button variant="ghost" size="sm" onClick={carregar}>
          Tentar de novo
        </Button>
      </Alert>
    )
  } else if (membros === null) {
    corpo = <Loader label="Carregando a equipe…" />
  } else if (membros.length === 0) {
    corpo = (
      <Card quiet>
        <EmptyState
          icon={<LuInbox size={22} />}
          title={school ? 'Nenhum professor nesta escola' : 'Escolha uma escola'}
        />
      </Card>
    )
  } else {
    corpo = (
      <div className="a2l-table-wrap">
        <table className="a2l-table">
          <thead>
            <tr>
              <th>Nome</th>
              <th>E-mail</th>
              <th>Papel</th>
              <th>Situação</th>
              <th aria-label="Ações" />
            </tr>
          </thead>
          <tbody>
            {ordemDaEquipe(membros).map(m => (
              <tr key={m.uid}>
                <td>{m.nome || '—'}</td>
                <td>{m.email || '—'}</td>
                <td>
                  <Badge tone={TOM_DO_PAPEL[m.papel] || 'neutral'}>{rotuloDoPapel(m.papel)}</Badge>
                </td>
                <td>{rotuloDoEstado(m.estado)}</td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  {podePromover(m) && (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<LuSchool size={15} />}
                      aria-label={`Promover ${m.nome || m.email || 'esta conta'} a coordenação`}
                      onClick={() => setAlvo(m)}
                    >
                      Promover a coordenação
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <>
      <SectionTitle>Equipe da escola</SectionTitle>
      <div className="a2l-filters">
        <SchoolSelect value={school} onChange={onSchoolChange} />
      </div>
      <p className="a2l-hint" style={{ margin: '10px 0 14px' }}>
        Pendentes se aprovam na aba Professores. Aqui, um professor já aprovado pode virar
        coordenação da escola, que aprova professores e convida por e-mail.
      </p>
      {corpo}
      {alvo && (
        <DialogoDePromocao
          membro={alvo}
          onFechar={() => setAlvo(null)}
          onPromovido={uid => {
            promovido(uid)
            setAlvo(null)
          }}
        />
      )}
    </>
  )
}

function DialogoDePromocao({ membro, onFechar, onPromovido }) {
  const [motivo, setMotivo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const vivo = useRef(true)
  useEffect(
    () => () => {
      vivo.current = false
    },
    []
  )

  useEffect(() => {
    const onKey = e => {
      if (e.key === 'Escape' && !enviando) onFechar()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [enviando, onFechar])

  async function confirmar(e) {
    e.preventDefault()
    if (!motivoValido(motivo) || enviando) return
    setEnviando(true)
    setErro('')
    try {
      await promoverACoordenacao(membro.uid, motivo)
      if (!vivo.current) return
      toast.success('Promovido a coordenação.')
      onPromovido(membro.uid)
    } catch (err) {
      if (vivo.current) setErro(mensagemDaPromocao(err))
    } finally {
      if (vivo.current) setEnviando(false)
    }
  }

  return (
    <div
      className="a2l-overlay"
      role="presentation"
      onMouseDown={e => {
        if (e.target === e.currentTarget && !enviando) onFechar()
      }}
    >
      <form
        className="a2l-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="a2l-promover-titulo"
        onSubmit={confirmar}
      >
        <h2 id="a2l-promover-titulo" style={{ fontSize: 'var(--a2l-text-lg)' }}>
          Promover a coordenação
        </h2>
        <p style={{ color: 'var(--a2l-ink-500)', marginTop: 8, lineHeight: 1.55 }}>
          {membro.nome || membro.email || 'Esta conta'} passa a aprovar professores e a convidar por
          e-mail nesta escola.
        </p>
        <Field
          label="Motivo (vai para a auditoria)"
          hint="De 3 a 500 caracteres."
          error={erro}
          style={{ marginTop: 16 }}
        >
          <input
            autoFocus
            maxLength={500}
            placeholder="ex.: direção confirmou por ofício"
            value={motivo}
            onChange={e => {
              setMotivo(e.target.value)
              setErro('')
            }}
          />
        </Field>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 22 }}>
          <Button type="button" variant="secondary" onClick={onFechar} disabled={enviando}>
            Cancelar
          </Button>
          <Button type="submit" loading={enviando} disabled={!motivoValido(motivo) || enviando}>
            Promover
          </Button>
        </div>
      </form>
    </div>
  )
}

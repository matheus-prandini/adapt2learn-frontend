import React, { useCallback, useEffect, useState } from 'react'
import { toast } from 'react-toastify'
import { LuInbox, LuLock } from 'react-icons/lu'
import {
  PAPEL_APROVADO,
  PAPEL_RECUSADO,
  concederPapel,
  estadoDosPendentes,
  listarProfessoresPendentes,
  motivoValido,
} from '../../api/papeis'
import { Alert, Button, Card, EmptyState, Loader } from '../../components/ui'
import SectionTitle from './SectionTitle'

/**
 * Professores que se cadastraram e esperam aprovação (`teacher_pending`).
 * Vê a lista quem tem a marca platform_admin (todas as escolas) e o
 * school_admin (só a escola dele, adapt2learn#121). Para os demais o backend
 * responde 403 e a aba explica, sem tratar como erro. Quem recusa é a API.
 * Usada na aba Professores do /admin e na tela "Minha escola" (/escola).
 */
export default function ProfessoresTab() {
  const [estado, setEstado] = useState(null)
  const [motivos, setMotivos] = useState({})
  const [enviando, setEnviando] = useState(null)

  const carregar = useCallback(async cancelado => {
    try {
      const lista = await listarProfessoresPendentes()
      if (!cancelado()) setEstado(estadoDosPendentes({ lista }))
    } catch (erro) {
      if (!cancelado()) setEstado(estadoDosPendentes({ erro }))
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    carregar(() => cancelled)
    return () => {
      cancelled = true
    }
  }, [carregar])

  async function decidir(uid, papel) {
    const motivo = (motivos[uid] || '').trim()
    setEnviando(uid)
    try {
      await concederPapel(uid, { papel, motivo })
      toast.success(
        papel === PAPEL_APROVADO ? 'Professor aprovado.' : 'Cadastro mantido como aluno.'
      )
      setEstado(prev =>
        estadoDosPendentes({ lista: (prev?.itens || []).filter(p => p.uid !== uid) })
      )
    } catch (err) {
      toast.error(err.message)
    } finally {
      setEnviando(null)
    }
  }

  let corpo
  if (!estado) {
    corpo = <Loader label="Carregando professores pendentes…" />
  } else if (estado.tipo === 'sem-permissao') {
    corpo = (
      <Card quiet>
        <EmptyState
          icon={<LuLock size={22} />}
          title="Só a coordenação da escola ou o administrador da plataforma aprova professores"
        />
      </Card>
    )
  } else if (estado.tipo === 'erro') {
    corpo = <Alert tone="error">{estado.mensagem}</Alert>
  } else if (estado.tipo === 'vazio') {
    corpo = (
      <Card quiet>
        <EmptyState icon={<LuInbox size={22} />} title="Nenhum professor esperando aprovação" />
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
              <th>Escola</th>
              <th>Motivo (vai para a auditoria)</th>
              <th aria-label="Ações" />
            </tr>
          </thead>
          <tbody>
            {estado.itens.map(p => {
              const motivo = motivos[p.uid] || ''
              const pronto = motivoValido(motivo) && enviando === null
              return (
                <tr key={p.uid}>
                  <td>{p.name || '—'}</td>
                  <td>{p.mail || '—'}</td>
                  <td>{p.school_id || '—'}</td>
                  <td>
                    <input
                      className="a2l-input"
                      aria-label={`Motivo da decisão sobre ${p.name || p.mail || 'este cadastro'}`}
                      placeholder="ex.: confirmado com a escola"
                      maxLength={500}
                      value={motivo}
                      onChange={e => setMotivos(prev => ({ ...prev, [p.uid]: e.target.value }))}
                    />
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <Button
                      size="sm"
                      disabled={!pronto}
                      loading={enviando === p.uid}
                      onClick={() => decidir(p.uid, PAPEL_APROVADO)}
                    >
                      Aprovar
                    </Button>{' '}
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={!pronto}
                      onClick={() => decidir(p.uid, PAPEL_RECUSADO)}
                    >
                      Manter como aluno
                    </Button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <>
      <SectionTitle>Professores pendentes</SectionTitle>
      {corpo}
    </>
  )
}

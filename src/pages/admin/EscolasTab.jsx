import React, { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'react-toastify'
import { LuCircleCheck, LuInbox, LuListChecks, LuLock, LuSchool } from 'react-icons/lu'
import {
  ativarEscola,
  listarEscolasDaPlataforma,
  registrarTermos,
} from '../../api/termosDaEscolaApi'
import { estadoDeAcesso } from '../../utils/acessoRestrito'
import {
  ROTULO_DO_ESTADO,
  dataBr,
  hojeLocal,
  mensagemDaAlteracao,
  ordemDasEscolas,
  podeAtivar,
  problemasDosTermos,
  quantasPendentes,
  rotuloDoAviso,
} from '../../utils/termosDaEscola'
import { Alert, Badge, Button, Card, EmptyState, Field, Loader, Switch } from '../../components/ui'
import SectionTitle from './SectionTitle'

const TOM_DO_ESTADO = { ativa: 'success', piloto: 'neutral', encerrada: 'neutral' }

/**
 * Escolas da plataforma e o registro de contrato e aviso aos responsáveis
 * (front #119, adapt2learn#333). Mostra primeiro quem está com registro
 * pendente e o que falta; o admin registra os termos e ativa a escola. Só a
 * marca platform_admin vê: para os demais o backend responde 403, e a aba
 * explica sem tratar como erro.
 */
export default function EscolasTab() {
  const [escolas, setEscolas] = useState(null)
  const [acesso, setAcesso] = useState({ tipo: 'ok' })
  const [dialogo, setDialogo] = useState(null) // { tipo: 'termos' | 'ativar', escola }
  const vivo = useRef(true)

  const carregar = useCallback(() => {
    setEscolas(null)
    setAcesso({ tipo: 'ok' })
    listarEscolasDaPlataforma()
      .then(lista => vivo.current && setEscolas(lista))
      .catch(erro => {
        if (!vivo.current) return
        setAcesso(estadoDeAcesso({ erro }, 'Não foi possível carregar as escolas.'))
        setEscolas([])
      })
  }, [])

  useEffect(() => {
    vivo.current = true
    carregar()
    return () => {
      vivo.current = false
    }
  }, [carregar])

  function trocar(escolaNova) {
    if (!escolaNova) return carregar()
    setEscolas(prev => (prev || []).map(e => (e.id === escolaNova.id ? escolaNova : e)))
  }

  const pendentes = quantasPendentes(escolas)
  let corpo
  if (acesso.tipo === 'sem-permissao') {
    corpo = (
      <Card quiet>
        <EmptyState
          icon={<LuLock size={22} />}
          title="Só o administrador da plataforma vê o cadastro das escolas"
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
  } else if (escolas === null) {
    corpo = <Loader label="Carregando as escolas…" />
  } else if (escolas.length === 0) {
    corpo = (
      <Card quiet>
        <EmptyState icon={<LuInbox size={22} />} title="Nenhuma escola cadastrada" />
      </Card>
    )
  } else {
    corpo = (
      <>
        {pendentes > 0 ? (
          <Alert tone="warning" style={{ marginBottom: 14 }}>
            {pendentes === 1
              ? '1 escola está com registro pendente.'
              : `${pendentes} escolas estão com registro pendente.`}{' '}
            Sem contrato e aviso aos responsáveis registrados, a escola não pode ficar ativa.
          </Alert>
        ) : (
          <Alert tone="success" style={{ marginBottom: 14 }}>
            Todas as escolas têm contrato e aviso registrados.
          </Alert>
        )}
        <div className="a2l-table-wrap">
          <table className="a2l-table">
            <thead>
              <tr>
                <th>Escola</th>
                <th>Situação</th>
                <th>Contrato e aviso</th>
                <th aria-label="Ações" />
              </tr>
            </thead>
            <tbody>
              {ordemDasEscolas(escolas).map(e => (
                <tr key={e.id}>
                  <td>
                    <strong>{e.nome}</strong>
                    <div className="a2l-hint">{e.id}</div>
                  </td>
                  <td>
                    <Badge tone={TOM_DO_ESTADO[e.estado]}>{ROTULO_DO_ESTADO[e.estado]}</Badge>
                  </td>
                  <td>
                    <ResumoDosTermos escola={e} />
                  </td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<LuListChecks size={15} />}
                      aria-label={`Registrar contrato e aviso de ${e.nome}`}
                      onClick={() => setDialogo({ tipo: 'termos', escola: e })}
                    >
                      {e.termos ? 'Atualizar termos' : 'Registrar termos'}
                    </Button>{' '}
                    {podeAtivar(e) && (
                      <Button
                        size="sm"
                        icon={<LuCircleCheck size={15} />}
                        aria-label={`Ativar ${e.nome}`}
                        onClick={() => setDialogo({ tipo: 'ativar', escola: e })}
                      >
                        Ativar
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    )
  }

  return (
    <>
      <SectionTitle>Escolas</SectionTitle>
      <p className="a2l-hint" style={{ margin: '0 0 14px' }}>
        Para ficar ativa, a escola precisa do contrato registrado (versão e data da assinatura) e do
        aviso aos responsáveis feito. Aqui só se registram versão, data e se o aviso foi feito:
        nenhum documento e nenhum dado de aluno.
      </p>
      {corpo}
      {dialogo?.tipo === 'termos' && (
        <DialogoDosTermos
          escola={dialogo.escola}
          onFechar={() => setDialogo(null)}
          onFeito={nova => {
            trocar(nova)
            setDialogo(null)
          }}
        />
      )}
      {dialogo?.tipo === 'ativar' && (
        <DialogoDeAtivacao
          escola={dialogo.escola}
          onFechar={() => setDialogo(null)}
          onFeito={nova => {
            trocar(nova)
            setDialogo(null)
          }}
        />
      )}
    </>
  )
}

function ResumoDosTermos({ escola }) {
  const t = escola.termos
  return (
    <div style={{ lineHeight: 1.5 }}>
      {t ? (
        <div>
          Contrato {t.versaoContrato}, assinado em {dataBr(t.assinadoEm)}
          <div className="a2l-hint">{rotuloDoAviso(t.avisoAosResponsaveis)}</div>
        </div>
      ) : (
        <div>Sem registro</div>
      )}
      {escola.pendentes.length > 0 && (
        <div style={{ marginTop: 4 }}>
          <Badge tone="sun">Pendente</Badge>{' '}
          <span className="a2l-hint">Falta: {escola.pendentes.join('; ')}</span>
        </div>
      )}
    </div>
  )
}

/** Casca dos dois diálogos: Esc e clique fora fecham, salvo durante o envio. */
function Dialogo({ titulo, idTitulo, enviando, onFechar, onEnviar, children }) {
  useEffect(() => {
    const onKey = e => {
      if (e.key === 'Escape' && !enviando) onFechar()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [enviando, onFechar])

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
        aria-labelledby={idTitulo}
        // A validação é a nossa, em português (a do navegador barraria a data
        // futura pelo `max` sem dizer por quê).
        noValidate
        onSubmit={onEnviar}
      >
        <h2 id={idTitulo} style={{ fontSize: 'var(--a2l-text-lg)' }}>
          {titulo}
        </h2>
        {children}
      </form>
    </div>
  )
}

function useVivo() {
  const vivo = useRef(true)
  useEffect(
    () => () => {
      vivo.current = false
    },
    []
  )
  return vivo
}

function DialogoDosTermos({ escola, onFechar, onFeito }) {
  const hoje = hojeLocal()
  const [form, setForm] = useState(() => ({
    versaoContrato: escola.termos?.versaoContrato ?? '',
    assinadoEm: escola.termos?.assinadoEm ?? '',
    avisoAosResponsaveis: escola.termos?.avisoAosResponsaveis ?? false,
    motivo: '',
  }))
  const [tocado, setTocado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const vivo = useVivo()
  const problemas = problemasDosTermos(form, hoje)
  const valido = Object.keys(problemas).length === 0
  const mostra = campo => (tocado ? problemas[campo] : undefined)
  const muda = campo => valor => {
    setForm(f => ({ ...f, [campo]: valor }))
    setErro('')
  }

  async function enviar(e) {
    e.preventDefault()
    setTocado(true)
    if (!valido || enviando) return
    setEnviando(true)
    setErro('')
    try {
      const nova = await registrarTermos(escola.id, form)
      if (!vivo.current) return
      toast.success('Termos registrados.')
      onFeito(nova)
    } catch (err) {
      if (vivo.current) setErro(mensagemDaAlteracao(err))
    } finally {
      if (vivo.current) setEnviando(false)
    }
  }

  return (
    <Dialogo
      titulo={`Contrato e aviso: ${escola.nome}`}
      idTitulo="a2l-termos-titulo"
      enviando={enviando}
      onFechar={onFechar}
      onEnviar={enviar}
    >
      <p style={{ color: 'var(--a2l-ink-500)', marginTop: 8, lineHeight: 1.55 }}>
        Registre a versão do contrato que a escola assinou e se o aviso aos responsáveis foi feito.
        O registro não se apaga: uma versão nova substitui a anterior.
      </p>
      <Field label="Versão do contrato" error={mostra('versaoContrato')} style={{ marginTop: 16 }}>
        <input
          autoFocus
          maxLength={50}
          placeholder="ex.: v2026.1"
          value={form.versaoContrato}
          onChange={e => muda('versaoContrato')(e.target.value)}
        />
      </Field>
      <Field label="Data da assinatura" error={mostra('assinadoEm')} style={{ marginTop: 14 }}>
        <input
          type="date"
          max={hoje}
          value={form.assinadoEm}
          onChange={e => muda('assinadoEm')(e.target.value)}
        />
      </Field>
      <div style={{ marginTop: 16 }}>
        <Switch
          checked={form.avisoAosResponsaveis}
          onChange={e => muda('avisoAosResponsaveis')(e.target.checked)}
          label="Aviso aos responsáveis feito"
          hint="Sem o aviso, a escola fica com registro pendente e não pode ser ativada."
        />
      </div>
      <Field
        label="Motivo (vai para a auditoria)"
        hint="De 3 a 500 caracteres."
        error={mostra('motivo') || erro}
        style={{ marginTop: 16 }}
      >
        <input
          maxLength={500}
          placeholder="ex.: contrato assinado pela direção"
          value={form.motivo}
          onChange={e => muda('motivo')(e.target.value)}
        />
      </Field>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 22 }}>
        <Button type="button" variant="secondary" onClick={onFechar} disabled={enviando}>
          Cancelar
        </Button>
        <Button type="submit" loading={enviando} disabled={enviando}>
          Registrar
        </Button>
      </div>
    </Dialogo>
  )
}

function DialogoDeAtivacao({ escola, onFechar, onFeito }) {
  const [motivo, setMotivo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const vivo = useVivo()
  const motivoOk = motivo.trim().length >= 3 && motivo.trim().length <= 500

  async function enviar(e) {
    e.preventDefault()
    if (!motivoOk || enviando) return
    setEnviando(true)
    setErro('')
    try {
      const nova = await ativarEscola(escola.id, motivo)
      if (!vivo.current) return
      toast.success(`${escola.nome} está ativa.`)
      onFeito(nova)
    } catch (err) {
      if (vivo.current) setErro(mensagemDaAlteracao(err))
    } finally {
      if (vivo.current) setEnviando(false)
    }
  }

  return (
    <Dialogo
      titulo={`Ativar ${escola.nome}`}
      idTitulo="a2l-ativar-titulo"
      enviando={enviando}
      onFechar={onFechar}
      onEnviar={enviar}
    >
      <p style={{ color: 'var(--a2l-ink-500)', marginTop: 8, lineHeight: 1.55 }}>
        Ativa, a escola sai do piloto e passa a valer para todos os seus alunos e professores.
      </p>
      {escola.pendentes.length > 0 && (
        <Alert tone="warning" style={{ marginTop: 12 }}>
          Ainda falta registrar: {escola.pendentes.join('; ')}. Sem isso, a ativação é recusada.
        </Alert>
      )}
      {erro && (
        <Alert tone="error" style={{ marginTop: 12 }}>
          {erro}
        </Alert>
      )}
      <Field
        label="Motivo (vai para a auditoria)"
        hint="De 3 a 500 caracteres."
        style={{ marginTop: 16 }}
      >
        <input
          autoFocus
          maxLength={500}
          placeholder="ex.: piloto concluído, contrato assinado"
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
        <Button
          type="submit"
          icon={<LuSchool size={15} />}
          loading={enviando}
          disabled={!motivoOk || enviando}
        >
          Ativar
        </Button>
      </div>
    </Dialogo>
  )
}

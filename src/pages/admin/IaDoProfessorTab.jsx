import React, { useCallback, useEffect, useRef, useState } from 'react'
import { LuLock } from 'react-icons/lu'
import { gravarCotaDaPlataforma, lerCotaDaPlataforma } from '../../api/cotaDaIaDoProfessorApi'
import { estadoDeAcesso } from '../../utils/acessoRestrito'
import {
  COTA_MAX,
  TEXTO_DA_ORIGEM,
  campoDe,
  configDaPlataforma,
  desligaTudo,
  mensagemDaCota,
  pedidos,
} from '../../utils/cotaDaIaDoProfessor'
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  Loader,
} from '../../components/ui'
import SectionTitle from './SectionTitle'

/**
 * "IA do professor" (front #221; adapt2learn#554): o teto diário de pedidos de
 * IA por professor, somando perguntar ao documento, gerar questões e como
 * aplicar. Vale para toda escola, e cada escola só aperta (em Minha escola).
 * Só a marca platform_admin vê a aba; a API recusa os demais com 403.
 */
export default function IaDoProfessorTab() {
  const [resposta, setResposta] = useState(null)
  const [texto, setTexto] = useState('')
  const [erroDoCampo, setErroDoCampo] = useState(null)
  const [acesso, setAcesso] = useState({ tipo: 'ok' })
  const [erro, setErro] = useState(null)
  const [aviso, setAviso] = useState(null)
  const [gravando, setGravando] = useState(false)
  const [confirmarZero, setConfirmarZero] = useState(null)
  const vivo = useRef(true)

  const aplicar = r => {
    setResposta(r)
    setTexto(campoDe(r?.config?.cota_diaria))
    setErroDoCampo(null)
  }

  const carregar = useCallback(() => {
    setAcesso({ tipo: 'ok' })
    setResposta(null)
    lerCotaDaPlataforma()
      .then(r => vivo.current && aplicar(r))
      .catch(e => {
        if (vivo.current) {
          setAcesso(estadoDeAcesso({ erro: e }, 'Não foi possível ler a cota de IA do professor.'))
        }
      })
  }, [])

  useEffect(() => {
    vivo.current = true
    carregar()
    return () => {
      vivo.current = false
    }
  }, [carregar])

  const enviar = async config => {
    setConfirmarZero(null)
    setGravando(true)
    try {
      const r = await gravarCotaDaPlataforma(config)
      if (!vivo.current) return
      aplicar(r)
      setAviso(
        desligaTudo(config)
          ? 'Cota gravada em 0: nenhum professor faz pedido de IA até ela subir.'
          : `Cota gravada: até ${pedidos(config.cota_diaria)} por professor por dia, a partir do próximo pedido.`
      )
    } catch (err) {
      if (vivo.current) setErro(mensagemDaCota(err, 'Não foi possível gravar.'))
    } finally {
      if (vivo.current) setGravando(false)
    }
  }

  const gravar = e => {
    e.preventDefault()
    setAviso(null)
    setErro(null)
    const montada = configDaPlataforma(texto)
    if (!montada.ok) {
      setErroDoCampo(montada.erro)
      return
    }
    setErroDoCampo(null)
    if (desligaTudo(montada.config)) {
      setConfirmarZero(montada.config)
      return
    }
    enviar(montada.config)
  }

  let corpo
  if (acesso.tipo === 'sem-permissao') {
    corpo = (
      <Card quiet>
        <EmptyState
          icon={<LuLock size={22} />}
          title="Só o administrador da plataforma configura a cota de IA do professor"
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
  } else if (!resposta) {
    corpo = <Loader label="Carregando a cota de IA do professor…" />
  } else {
    corpo = (
      <Card>
        <form onSubmit={gravar} noValidate>
          <p style={{ margin: '0 0 6px' }}>
            {resposta.origem === 'documento_invalido' && <Badge tone="sun">Atenção</Badge>}{' '}
            {TEXTO_DA_ORIGEM[resposta.origem] ?? ''}
            {resposta.versao ? ` Versão ${resposta.versao}.` : ''}
          </p>
          <p className="a2l-hint" style={{ margin: '0 0 16px' }}>
            Este número é o teto: cada escola só pode apertar, em Minha escola. Em 0, nenhum
            professor faz pedido de IA.
          </p>
          <div style={{ maxWidth: 320 }}>
            <Field
              label="Pedidos de IA por professor por dia"
              hint={`Soma perguntar ao documento, gerar questões e como aplicar. De 0 até ${COTA_MAX.toLocaleString('pt-BR')}.`}
              error={erroDoCampo}
              anunciarErro
            >
              <input
                type="text"
                inputMode="numeric"
                value={texto}
                onChange={ev => setTexto(ev.target.value)}
              />
            </Field>
          </div>
          {erro && (
            <Alert tone="error" style={{ marginTop: 16 }}>
              {erro}
            </Alert>
          )}
          {aviso && (
            <Alert tone="success" style={{ marginTop: 16 }}>
              {aviso}
            </Alert>
          )}
          <div style={{ marginTop: 18 }}>
            <Button type="submit" loading={gravando} disabled={gravando}>
              Gravar cota
            </Button>
          </div>
        </form>
      </Card>
    )
  }

  return (
    <>
      <SectionTitle>IA do professor: cota da plataforma</SectionTitle>
      <p className="a2l-hint" style={{ margin: '0 0 14px' }}>
        Quantos pedidos de IA cada professor faz por dia na mesa do professor. Só vale nas escolas
        com a IA do professor ligada.
      </p>
      {corpo}
      <ConfirmDialog
        open={confirmarZero !== null}
        title="Desligar a IA de todos os professores?"
        message="Com a cota em 0, nenhum professor de nenhuma escola faz pedido de IA até ela subir de novo."
        confirmLabel="Gravar 0"
        tone="danger"
        busy={gravando}
        onConfirm={() => confirmarZero && enviar(confirmarZero)}
        onCancel={() => setConfirmarZero(null)}
      />
    </>
  )
}

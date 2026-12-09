import React, { useCallback, useEffect, useRef, useState } from 'react'
import { LuLock } from 'react-icons/lu'
import {
  gravarConfigDaPlataforma,
  gravarRecursosDaEscola,
  lerConfigDaPlataforma,
} from '../../api/iaDosJogosApi'
import { listarEscolasDaPlataforma } from '../../api/termosDaEscolaApi'
import { estadoDeAcesso } from '../../utils/acessoRestrito'
import {
  CAMPOS_DA_PLATAFORMA,
  RECURSO_IA,
  TEXTO_DA_ORIGEM,
  configDoFormulario,
  formularioDe,
  mensagemDoErro,
  recursosComIa,
  resumoDaModeracao,
} from '../../utils/iaDosJogos'
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  Loader,
  Switch,
} from '../../components/ui'
import SectionTitle from './SectionTitle'

/**
 * "IA dos jogos" (front #188; ADR 0015 §8, adapt2learn#436): os padrões da
 * plataforma, que são o teto de toda escola, e em que escolas a conversa do
 * personagem está ligada (recurso `ia_nos_jogos`). Só a marca platform_admin
 * vê a aba; a API recusa os demais com 403. O ajuste de cada escola é da
 * coordenação dela, em Minha escola.
 */
export default function IaDosJogosTab() {
  return (
    <>
      <PadroesDaPlataforma />
      <div style={{ height: 28 }} />
      <EscolasComIa />
    </>
  )
}

function PadroesDaPlataforma() {
  const [resposta, setResposta] = useState(null)
  const [form, setForm] = useState({})
  const [errosDosCampos, setErrosDosCampos] = useState({})
  const [acesso, setAcesso] = useState({ tipo: 'ok' })
  const [erro, setErro] = useState(null)
  const [aviso, setAviso] = useState(null)
  const [gravando, setGravando] = useState(false)
  const vivo = useRef(true)

  const aplicar = r => {
    setResposta(r)
    setForm(formularioDe(r?.config, CAMPOS_DA_PLATAFORMA))
    setErrosDosCampos({})
  }

  const carregar = useCallback(() => {
    setAcesso({ tipo: 'ok' })
    setResposta(null)
    lerConfigDaPlataforma()
      .then(r => vivo.current && aplicar(r))
      .catch(e => {
        if (vivo.current) {
          setAcesso(estadoDeAcesso({ erro: e }, 'Não foi possível ler a config da IA dos jogos.'))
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

  const gravar = async e => {
    e.preventDefault()
    setAviso(null)
    setErro(null)
    const montada = configDoFormulario(resposta?.config, form)
    if (!montada.ok) {
      setErrosDosCampos(montada.erros)
      return
    }
    setErrosDosCampos({})
    setGravando(true)
    try {
      const r = await gravarConfigDaPlataforma(montada.config)
      if (!vivo.current) return
      aplicar(r)
      setAviso('Padrões gravados. Valem para toda escola na próxima fala.')
    } catch (err) {
      if (vivo.current) setErro(mensagemDoErro(err, 'Não foi possível gravar.'))
    } finally {
      if (vivo.current) setGravando(false)
    }
  }

  let corpo
  if (acesso.tipo === 'sem-permissao') {
    corpo = (
      <Card quiet>
        <EmptyState
          icon={<LuLock size={22} />}
          title="Só o administrador da plataforma configura a IA dos jogos"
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
    corpo = <Loader label="Carregando a config da IA dos jogos…" />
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
            Estes números são o teto: cada escola só pode apertar. Moderação:{' '}
            {resumoDaModeracao(resposta.config)}.
          </p>
          <div
            style={{
              display: 'grid',
              gap: 16,
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            }}
          >
            {CAMPOS_DA_PLATAFORMA.map(c => (
              <Field
                key={c.caminho}
                label={c.rotulo}
                optional={Boolean(c.opcional)}
                hint={c.opcional ? `Vazio: ${c.opcional}.` : undefined}
                error={errosDosCampos[c.caminho]}
                anunciarErro
              >
                <input
                  type="text"
                  inputMode={c.decimal ? 'decimal' : 'numeric'}
                  value={form[c.caminho] ?? ''}
                  onChange={ev => setForm(f => ({ ...f, [c.caminho]: ev.target.value }))}
                />
              </Field>
            ))}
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
              Gravar padrões
            </Button>
          </div>
        </form>
      </Card>
    )
  }

  return (
    <>
      <SectionTitle>IA dos jogos: padrões da plataforma</SectionTitle>
      <p className="a2l-hint" style={{ margin: '0 0 14px' }}>
        Limites e filtro da conversa do personagem de IA dos jogos. O prefixo de segurança, as
        frases de aliciamento e as categorias da moderação não se editam por aqui.
      </p>
      {corpo}
    </>
  )
}

function EscolasComIa() {
  const [escolas, setEscolas] = useState(null)
  const [erro, setErro] = useState(null)
  const [motivo, setMotivo] = useState('')
  const [pedido, setPedido] = useState(null)
  const [enviando, setEnviando] = useState(false)
  const [erroDaMudanca, setErroDaMudanca] = useState(null)
  const vivo = useRef(true)

  const carregar = useCallback(() => {
    setErro(null)
    listarEscolasDaPlataforma()
      .then(l => vivo.current && setEscolas(l))
      .catch(e => vivo.current && setErro(e?.status === 403 ? null : e?.message || 'Falhou.'))
  }, [])

  useEffect(() => {
    vivo.current = true
    carregar()
    return () => {
      vivo.current = false
    }
  }, [carregar])

  const motivoOk = motivo.trim().length >= 3 && motivo.trim().length <= 500

  const confirmar = async () => {
    if (!pedido || enviando) return
    setEnviando(true)
    setErroDaMudanca(null)
    try {
      await gravarRecursosDaEscola(
        pedido.escola.id,
        recursosComIa(pedido.escola.recursos, pedido.ligar),
        motivo
      )
      if (!vivo.current) return
      setPedido(null)
      setMotivo('')
      carregar()
    } catch (err) {
      if (vivo.current) setErroDaMudanca(mensagemDoErro(err, 'Não foi possível alterar a escola.'))
    } finally {
      if (vivo.current) setEnviando(false)
    }
  }

  let corpo
  if (erro) {
    corpo = <Alert tone="error">{erro}</Alert>
  } else if (escolas === null) {
    corpo = <Loader label="Carregando as escolas…" />
  } else if (escolas.length === 0) {
    corpo = <Alert tone="info">Nenhuma escola cadastrada.</Alert>
  } else {
    corpo = (
      <Card>
        <Field
          label="Motivo da mudança"
          hint="Vai para o histórico da escola. De 3 a 500 caracteres."
        >
          <input type="text" value={motivo} onChange={e => setMotivo(e.target.value)} />
        </Field>
        <ul style={{ listStyle: 'none', padding: 0, margin: '16px 0 0', display: 'grid', gap: 12 }}>
          {escolas.map(escola => {
            const ligada = escola.recursos?.[RECURSO_IA] === true
            return (
              <li key={escola.id}>
                <Switch
                  checked={ligada}
                  disabled={!motivoOk || enviando}
                  onChange={() => {
                    setErroDaMudanca(null)
                    setPedido({ escola, ligar: !ligada })
                  }}
                  label={escola.nome}
                  hint={[
                    ligada ? 'Conversa ligada' : 'Conversa desligada',
                    escola.estudoId ? 'escola com estudo' : null,
                    escola.estado === 'piloto' ? 'piloto' : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                />
              </li>
            )
          })}
        </ul>
        {!motivoOk && (
          <p className="a2l-hint" style={{ marginTop: 12 }}>
            Escreva o motivo para poder ligar ou desligar.
          </p>
        )}
      </Card>
    )
  }

  return (
    <>
      <SectionTitle>Escolas com a conversa ligada</SectionTitle>
      <p className="a2l-hint" style={{ margin: '0 0 14px' }}>
        A conversa com o personagem de IA só existe na escola com o recurso ligado. Ligar numa
        escola de verdade pede orçamento definido, retenção zero e acordo com o jogo (ADR 0015,
        passo 6).
      </p>
      {corpo}
      <ConfirmDialog
        open={pedido !== null}
        title={pedido?.ligar ? 'Ligar a IA dos jogos?' : 'Desligar a IA dos jogos?'}
        message={
          pedido
            ? `${pedido.escola.nome}: ${
                pedido.ligar
                  ? 'os alunos passam a conversar com o personagem de IA nos jogos que têm um.'
                  : 'a conversa com o personagem de IA para na próxima fala.'
              }${erroDaMudanca ? ` ${erroDaMudanca}` : ''}`
            : ''
        }
        confirmLabel={pedido?.ligar ? 'Ligar' : 'Desligar'}
        tone={pedido?.ligar ? 'primary' : 'danger'}
        busy={enviando}
        onConfirm={confirmar}
        onCancel={() => setPedido(null)}
      />
    </>
  )
}

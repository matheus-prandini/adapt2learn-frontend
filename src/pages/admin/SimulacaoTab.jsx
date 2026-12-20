import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { LuFlaskConical, LuInbox, LuLock } from 'react-icons/lu'
import { lerRodadaDaSimulacao, listarRodadasDaSimulacao } from '../../api/simulacaoApi'
import { estadoDeAcesso } from '../../utils/acessoRestrito'
import {
  escreverEndereco,
  lerEndereco,
  nomeDoMetodo,
  quandoCurto,
  tituloDaRodada,
} from '../../utils/simulacao'
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Field,
  Loader,
  SegmentedControl,
} from '../../components/ui'
import VisaoGeral from './simulacao/VisaoGeral'
import Debug from './simulacao/Debug'
import './simulacao/simulacao.css'

const VISTAS = [
  { id: 'geral', label: 'Visão geral' },
  { id: 'debug', label: 'Debug' },
]

/** 404 da lista quer dizer que a rota não está ligada neste ambiente. */
function estadoDaCarga(erro, mensagem) {
  if (erro?.status === 404) return { tipo: 'desligada' }
  return estadoDeAcesso({ erro }, mensagem)
}

/**
 * Comparação dos diagnósticos com alunos simulados (fe#266, adapt2learn#725).
 * Só platform_admin e só na homologação (fora dela a API responde 404). Só
 * dado sintético. A régua chega gravada pela rodada: a tela só conta e mostra.
 * O endereço guarda a rodada, a vista, o perfil e a sessão abertos, para dar
 * para colar o link de uma sessão no chat.
 */
export default function SimulacaoTab() {
  const { search } = useLocation()
  const navigate = useNavigate()
  const endereco = lerEndereco(search)
  const mudar = useCallback(
    mudanca => navigate({ search: escreverEndereco(search, mudanca) }, { replace: true }),
    [navigate, search]
  )

  const [resumos, setResumos] = useState(/** @type {any[] | null} */ (null))
  const [acesso, setAcesso] = useState({ tipo: 'ok' })
  const [rodada, setRodada] = useState(/** @type {any} */ (null))
  const [erroDaRodada, setErroDaRodada] = useState(/** @type {string | null} */ (null))
  const pedido = useRef(0)

  const carregarLista = useCallback(() => {
    setResumos(null)
    setAcesso({ tipo: 'ok' })
    listarRodadasDaSimulacao()
      .then(setResumos)
      .catch(erro =>
        setAcesso(estadoDaCarga(erro, 'Não foi possível carregar as rodadas da simulação.'))
      )
  }, [])
  useEffect(carregarLista, [carregarLista])

  const runId = resumos?.some(r => r.runId === endereco.rodada)
    ? endereco.rodada
    : (resumos?.[0]?.runId ?? null)

  useEffect(() => {
    if (!runId) return undefined
    const meu = ++pedido.current
    setRodada(null)
    setErroDaRodada(null)
    lerRodadaDaSimulacao(runId)
      .then(r => meu === pedido.current && setRodada(r))
      .catch(e => meu === pedido.current && setErroDaRodada(e.message || 'Falha ao carregar.'))
    return () => {
      pedido.current += 1
    }
  }, [runId])

  if (acesso.tipo === 'desligada') {
    return (
      <Card quiet>
        <EmptyState
          icon={<LuFlaskConical size={22} />}
          title="A comparação da simulação só existe na homologação"
          description="Os alunos simulados rodam na homologação, e é lá que esta aba mostra as rodadas."
        />
      </Card>
    )
  }
  if (acesso.tipo === 'sem-permissao') {
    return (
      <Card quiet>
        <EmptyState
          icon={<LuLock size={22} />}
          title="Só o administrador da plataforma vê a simulação"
        />
      </Card>
    )
  }
  if (acesso.tipo === 'erro') {
    return (
      <Alert tone="error">
        {acesso.mensagem}{' '}
        <Button variant="ghost" size="sm" onClick={carregarLista}>
          Tentar de novo
        </Button>
      </Alert>
    )
  }
  if (resumos === null) return <Loader label="Carregando as rodadas…" />
  if (resumos.length === 0) {
    return (
      <Card quiet>
        <EmptyState
          icon={<LuInbox size={22} />}
          title="Nenhuma rodada de comparação gravada ainda"
          description="Uma rodada entra aqui quando compara dois ou mais diagnósticos no catálogo."
        />
      </Card>
    )
  }

  return (
    <>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          marginBottom: 14,
        }}
      >
        <div style={{ minWidth: 260, maxWidth: 460, flex: '1 1 260px' }}>
          <Field label="Rodada">
            <select
              value={runId ?? ''}
              onChange={e => mudar({ rodada: e.target.value, perfil: 0, sessao: 0 })}
            >
              {resumos.map(r => (
                <option key={r.runId} value={r.runId}>
                  {r.rotulo || r.runId} · {r.metodos.map(m => nomeDoMetodo(m.id)).join(' × ')}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <SegmentedControl
          items={VISTAS}
          value={endereco.vista}
          onChange={vista => mudar({ vista })}
        />
      </div>

      {erroDaRodada ? (
        <Alert tone="error">{erroDaRodada}</Alert>
      ) : rodada === null ? (
        <Loader label="Carregando a rodada…" />
      ) : (
        <>
          <p className="a2l-hint" style={{ margin: '0 0 4px' }}>
            Alunos simulados · homologação · dado sintético
          </p>
          <h2 className="sim-titulo">{tituloDaRodada(rodada)}</h2>
          <p className="a2l-hint" style={{ margin: '0 0 18px' }}>
            Rodada {rodada.rotulo}, {quandoCurto(rodada.quando)}
            {rodada.tag ? `, backend ${rodada.tag}` : ''}.{' '}
            {rodada.metodos.map(m => nomeDoMetodo(m.id)).join(', ')} sobre os mesmos{' '}
            {rodada.perfis.length} perfis de aluno simulado, {rodada.repeticoes} sessões cada.
          </p>
          {endereco.vista === 'debug' ? (
            <Debug rodada={rodada} endereco={endereco} mudar={mudar} />
          ) : (
            <VisaoGeral
              rodada={rodada}
              resumos={resumos}
              abrir={(perfil, sessao) => mudar({ vista: 'debug', perfil, sessao })}
              trocarRodada={id => mudar({ rodada: id, perfil: 0, sessao: 0 })}
            />
          )}
        </>
      )}
    </>
  )
}

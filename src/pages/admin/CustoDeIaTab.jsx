import React, { useCallback, useEffect, useRef, useState } from 'react'
import { LuInbox, LuLock } from 'react-icons/lu'
import { lerCustoDeIa } from '../../api/custoDeIaApi'
import { listarEscolasDaPlataforma } from '../../api/termosDaEscolaApi'
import { estadoDeAcesso } from '../../utils/acessoRestrito'
import {
  dolares,
  linhasDoCusto,
  mesCorrente,
  mesValido,
  nomeDoMes,
  porAlunoAtivo,
  totalDoMes,
} from '../../utils/custoDeIa'
import { Alert, Badge, Button, Card, EmptyState, Field, Loader } from '../../components/ui'
import RastreioDeIa from './RastreioDeIa'
import SectionTitle from './SectionTitle'

const TOM_DA_VARIACAO = { sobe: 'sun', desce: 'success', igual: 'neutral', novo: 'brand' }

/**
 * Custo de IA por escola no mês, comparado com o anterior (front #124,
 * adapt2learn#290). Só agregado: a API não devolve nada de aluno, e a tela
 * não acrescenta. Só a marca platform_admin vê a aba; o backend recusa os
 * demais com 403 de qualquer jeito.
 */
export default function CustoDeIaTab() {
  const [mes, setMes] = useState(() => mesCorrente())
  const [dados, setDados] = useState(null)
  const [nomes, setNomes] = useState(() => new Map())
  const [acesso, setAcesso] = useState({ tipo: 'ok' })
  const pedido = useRef(0)

  const carregar = useCallback(() => {
    if (!mesValido(mes)) return
    const meu = ++pedido.current
    setDados(null)
    setAcesso({ tipo: 'ok' })
    lerCustoDeIa(mes)
      .then(r => meu === pedido.current && setDados(r))
      .catch(erro => {
        if (meu !== pedido.current) return
        setAcesso(estadoDeAcesso({ erro }, 'Não foi possível carregar o custo de IA.'))
      })
  }, [mes])

  useEffect(() => {
    carregar()
    return () => {
      pedido.current += 1
    }
  }, [carregar])

  // Nomes das escolas, uma vez. Sem eles, a linha mostra o id.
  useEffect(() => {
    let vivo = true
    listarEscolasDaPlataforma()
      .then(lista => vivo && setNomes(new Map(lista.map(e => [e.id, e.nome]))))
      .catch(() => {})
    return () => {
      vivo = false
    }
  }, [])

  const linhas = dados ? linhasDoCusto(dados, mes, nomes) : []
  const anterior = dados?.meses?.[1]

  let corpo
  if (!mesValido(mes)) {
    corpo = <Alert tone="info">Escolha um mês.</Alert>
  } else if (acesso.tipo === 'sem-permissao') {
    corpo = (
      <Card quiet>
        <EmptyState
          icon={<LuLock size={22} />}
          title="Só o administrador da plataforma vê o custo de IA"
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
  } else if (dados === null) {
    corpo = <Loader label="Carregando o custo de IA…" />
  } else if (linhas.length === 0) {
    corpo = (
      <Card quiet>
        <EmptyState
          icon={<LuInbox size={22} />}
          title={`Nenhum gasto de IA em ${nomeDoMes(mes)} nem no mês anterior`}
        />
      </Card>
    )
  } else {
    corpo = (
      <>
        <p style={{ margin: '0 0 12px' }}>
          Total em {nomeDoMes(mes)}: <strong>{dolares(totalDoMes(linhas))}</strong>
        </p>
        <div className="a2l-table-wrap">
          <table className="a2l-table">
            <thead>
              <tr>
                <th>Escola</th>
                <th>Custo (US$)</th>
                <th>Chamadas</th>
                <th>Alunos ativos</th>
                <th>Custo por aluno ativo</th>
                <th>Tarefa que mais gasta</th>
                <th>Contra {anterior ? nomeDoMes(anterior) : 'o mês anterior'}</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map(l => (
                <tr
                  key={l.schoolId}
                  style={
                    l.semEscola ? { boxShadow: 'inset 4px 0 0 var(--a2l-sun-500)' } : undefined
                  }
                >
                  <td>
                    <strong>{l.nome}</strong>
                    {l.semEscola ? (
                      <div className="a2l-hint">
                        <Badge tone="sun">Atenção</Badge> Chamada que perdeu a escola no caminho.
                      </div>
                    ) : (
                      l.nome !== l.schoolId && <div className="a2l-hint">{l.schoolId}</div>
                    )}
                  </td>
                  <td>
                    {dolares(l.custoUsd)}
                    {l.custoSubestimado && (
                      <div className="a2l-hint">
                        Subestimado: {l.chamadasSemCusto}{' '}
                        {l.chamadasSemCusto === 1 ? 'chamada' : 'chamadas'} sem preço conhecido.
                      </div>
                    )}
                  </td>
                  <td>{l.chamadas.toLocaleString('pt-BR')}</td>
                  <td>{l.alunosAtivos.toLocaleString('pt-BR')}</td>
                  <td>{porAlunoAtivo(l.custoPorAlunoAtivo)}</td>
                  <td>{l.tarefaQueMaisGasta || '—'}</td>
                  <td>
                    <Badge tone={TOM_DA_VARIACAO[l.variacao.direcao]}>{l.variacao.texto}</Badge>
                    {l.custoAnterior !== null && (
                      <div className="a2l-hint">antes: {dolares(l.custoAnterior)}</div>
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
      <SectionTitle>Custo de IA por escola</SectionTitle>
      <p className="a2l-hint" style={{ margin: '0 0 14px' }}>
        Estimativa pela tabela de preços do provedor, por mês (horário de Brasília). Só números
        agregados por escola.
      </p>
      <div style={{ marginBottom: 14, maxWidth: 220 }}>
        <Field label="Mês">
          <input
            type="month"
            value={mes}
            max={mesCorrente()}
            onChange={e => setMes(e.target.value)}
          />
        </Field>
      </div>
      {corpo}
      {mesValido(mes) && acesso.tipo !== 'sem-permissao' && <RastreioDeIa mes={mes} />}
    </>
  )
}

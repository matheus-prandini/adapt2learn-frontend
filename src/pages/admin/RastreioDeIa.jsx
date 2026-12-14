import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LuChevronRight, LuInbox } from 'react-icons/lu'
import { lerRastreioDaQuery } from '../../api/rastreioDeIaApi'
import { dolares, nomeDoMes } from '../../utils/custoDeIa'
import {
  NOME_DO_NIVEL,
  abre,
  abrir,
  consultaDaTrilha,
  inteiroBr,
  latencia,
  percentual,
  queryDaConsulta,
  rotulosDaTrilha,
  somaConfere,
  voltar,
} from '../../utils/rastreioDeIa'
import { Alert, Badge, Button, Card, EmptyState, Loader } from '../../components/ui'
import SectionTitle from './SectionTitle'

const DICA_DO_NIVEL = {
  cenario:
    'Cada cenário de teste (simulação de alunos, E2E, moderação…). Chamadas sem rótulo aparecem como sem_rotulo.',
  rodada: 'Cada execução do cenário (o id do run no GitHub).',
  etapa: 'Cada passo da rodada: perfil e repetição na simulação, nome do teste no E2E.',
  tarefa: 'Cada tarefa de IA da plataforma (diagnóstico, geração, relevância…).',
  chamada: 'Cada chamada ao provedor. Um crew aparece junto e abre nas chamadas internas.',
}

/**
 * Rastreio do custo de IA da homologação, do cenário de teste até a chamada
 * (fe#263, adapt2learn#687). Uma tabela que desce um nível por clique, com
 * uma trilha para voltar. Só números e rótulos de teste: nada de aluno.
 *
 * @param {{ mes: string }} props
 */
export default function RastreioDeIa({ mes }) {
  const [trilha, setTrilha] = useState([])
  const [dados, setDados] = useState(null)
  const [erro, setErro] = useState(null)
  const pedido = useRef(0)
  const consulta = consultaDaTrilha(trilha)
  const query = useMemo(() => queryDaConsulta(mes, consultaDaTrilha(trilha)), [mes, trilha])

  // Trocar o mês volta ao topo: a rodada de um mês não existe no outro.
  useEffect(() => {
    setTrilha([])
  }, [mes])

  const carregar = useCallback(() => {
    const meu = ++pedido.current
    setDados(null)
    setErro(null)
    lerRastreioDaQuery(query)
      .then(r => meu === pedido.current && setDados(r))
      .catch(
        e =>
          meu === pedido.current && setErro(e?.message || 'Não foi possível carregar o rastreio.')
      )
  }, [query])

  useEffect(() => {
    carregar()
    return () => {
      pedido.current += 1
    }
  }, [carregar])

  const rotulos = rotulosDaTrilha(trilha)
  const nivelDaTabela = consulta.filtros.pai ? 'chamada' : consulta.nivel
  const naChamada = nivelDaTabela === 'chamada'

  let corpo
  if (erro) {
    corpo = (
      <Alert tone="error">
        {erro}{' '}
        <Button variant="ghost" size="sm" onClick={carregar}>
          Tentar de novo
        </Button>
      </Alert>
    )
  } else if (dados === null) {
    corpo = <Loader label="Carregando o rastreio…" />
  } else if (dados.itens.length === 0) {
    corpo = (
      <Card quiet>
        <EmptyState
          icon={<LuInbox size={22} />}
          title={`Nenhuma chamada rastreada aqui em ${nomeDoMes(mes)}`}
          description="O rastreio grava só na homologação."
        />
      </Card>
    )
  } else {
    const confere = somaConfere(dados.total, dados.itens)
    corpo = (
      <>
        <p style={{ margin: '0 0 12px' }}>
          Total deste nível: <strong>{dolares(dados.total.custoUsd)}</strong> em{' '}
          {inteiroBr(dados.total.chamadas)} {dados.total.chamadas === 1 ? 'chamada' : 'chamadas'}
          {dados.total.chamadasComErro > 0 && (
            <>
              {' '}
              · <Badge tone="danger">{dados.total.chamadasComErro} com erro</Badge>
            </>
          )}
        </p>
        {dados.truncado && (
          <Alert tone="warning">
            Passou do teto de linhas lidas: os números são de uma parte do mês. Desça um nível.
          </Alert>
        )}
        {!confere && (
          <Alert tone="warning">A soma das linhas não bate com o total deste nível.</Alert>
        )}
        <div className="a2l-table-wrap">
          <table className="a2l-table">
            <thead>
              <tr>
                <th>{NOME_DO_NIVEL[nivelDaTabela]}</th>
                <th>Custo (US$)</th>
                <th>% do nível</th>
                <th>Chamadas</th>
                <th>Tokens (entrada · cache · saída)</th>
                <th>{naChamada ? 'Latência' : 'Latência média'}</th>
                {naChamada && <th>Resultado</th>}
              </tr>
            </thead>
            <tbody>
              {dados.itens.map(item => {
                const clicavel = abre(nivelDaTabela, item)
                return (
                  <tr key={`${item.tipo}-${item.chave}`}>
                    <td>
                      {clicavel ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setTrilha(t => abrir(t, item))}
                          aria-label={`Abrir ${item.tipo === 'kickoff' ? 'o crew' : item.chave}`}
                        >
                          <strong>
                            {item.tipo === 'kickoff' ? `Crew ${item.chave}` : item.chave}
                          </strong>
                          <LuChevronRight size={14} aria-hidden="true" />
                        </Button>
                      ) : (
                        <strong>
                          {item.em ? new Date(item.em).toLocaleString('pt-BR') : item.chave}
                        </strong>
                      )}
                      {(item.tipo !== 'grupo' || naChamada) && (
                        <div className="a2l-hint">
                          {[item.tarefa, item.modelos.join(', ')].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </td>
                    <td>
                      {dolares(item.custoUsd)}
                      {item.chamadasSemCusto > 0 && (
                        <div className="a2l-hint">{item.chamadasSemCusto} sem preço conhecido</div>
                      )}
                    </td>
                    <td>{percentual(item.percentualDoPai)}</td>
                    <td>{inteiroBr(item.chamadas)}</td>
                    <td>
                      {inteiroBr(item.tokensEntrada)} · {inteiroBr(item.tokensCache)} ·{' '}
                      {inteiroBr(item.tokensSaida)}
                    </td>
                    <td>{latencia(item.latenciaMediaMs)}</td>
                    {naChamada && (
                      <td>
                        {item.tipo === 'kickoff' ? (
                          item.chamadasComErro > 0 ? (
                            <Badge tone="danger">{item.chamadasComErro} com erro</Badge>
                          ) : (
                            <Badge tone="success">ok</Badge>
                          )
                        ) : item.sucesso === false ? (
                          <Badge tone="danger">{item.erro || 'erro'}</Badge>
                        ) : (
                          <Badge tone="success">ok</Badge>
                        )}
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </>
    )
  }

  return (
    <section aria-label="Rastreio por cenário de teste" style={{ marginTop: 28 }}>
      <SectionTitle>Rastreio por cenário de teste</SectionTitle>
      <p className="a2l-hint" style={{ margin: '0 0 10px' }}>
        Só homologação. {DICA_DO_NIVEL[nivelDaTabela]}
      </p>
      <nav aria-label="Trilha do rastreio" style={{ marginBottom: 12 }}>
        <ol
          style={{
            listStyle: 'none',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 4,
            padding: 0,
            margin: 0,
            alignItems: 'center',
          }}
        >
          {rotulos.map((rotulo, i) => {
            const atual = i === rotulos.length - 1
            return (
              <li key={rotulo + i} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                {i > 0 && <LuChevronRight size={14} aria-hidden="true" />}
                {atual ? (
                  <span aria-current="location">
                    <strong>{rotulo}</strong>
                  </span>
                ) : (
                  <Button variant="ghost" size="sm" onClick={() => setTrilha(t => voltar(t, i))}>
                    {rotulo}
                  </Button>
                )}
              </li>
            )
          })}
        </ol>
      </nav>
      {corpo}
    </section>
  )
}

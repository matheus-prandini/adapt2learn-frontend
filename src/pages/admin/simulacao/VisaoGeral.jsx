import React from 'react'
import { LuChevronRight } from 'react-icons/lu'
import { Badge, Card } from '../../../components/ui'
import SectionTitle from '../SectionTitle'
import {
  VERSOES,
  contasDoPerfil,
  dolaresPorSessao,
  fracao,
  linhaDoHistorico,
  nomeDoMetodo,
  ondeDiscordam,
  percentual,
  pesoDaCelula,
  placar,
  quandoCurto,
  resumoDoDiagnostico,
} from '../../../utils/simulacao'

/** "(−33 pontos)" contra o primeiro método; vazio no primeiro. */
function pontos(delta) {
  if (delta === null || delta === undefined) return ''
  if (delta === 0) return ' (igual)'
  return ` (${delta > 0 ? '+' : '−'}${Math.abs(delta)} pontos)`
}

function Barra({ valor, cor }) {
  return (
    <div className="sim-barra" aria-hidden="true">
      <span style={{ width: `${valor}%`, background: cor }} />
    </div>
  )
}

function Numero({ contagem, tom, cor, rotulo, delta, comoFracao = false }) {
  const pct = percentual(contagem)
  return (
    <>
      <div className="sim-linha-num">
        <span className={`sim-num sim-num--${tom}`}>
          {comoFracao ? fracao(contagem) : `${pct}%`}
        </span>
        {!comoFracao && <span>{fracao(contagem)}</span>}
      </div>
      <div className="a2l-hint">
        {rotulo}
        {pontos(delta)}
      </div>
      <Barra valor={pct} cor={cor} />
    </>
  )
}

function Placar({ rodada }) {
  return (
    <section>
      <SectionTitle>Placar da rodada</SectionTitle>
      <p className="a2l-hint" style={{ margin: '0 0 14px' }}>
        Cada método leu as mesmas respostas dos mesmos alunos simulados. “Achou” conta as sessões em
        que o diagnóstico citou todas as fraquezas plantadas; “alarme falso” conta as sessões em que
        ele apontou alguma dificuldade que o aluno não tem. O selo diz se a diferença para o
        primeiro método passa do acaso (McNemar, p &lt; 0,05).
      </p>
      <div className="sim-grade">
        {placar(rodada).map(m => (
          <Card key={m.id}>
            <div className="sim-linha-num" style={{ marginBottom: 8 }}>
              <h4 style={{ margin: 0, fontSize: 'var(--a2l-text-lg)' }}>{m.nome}</h4>
              <span className="a2l-hint">{dolaresPorSessao(m.custoPorSessao)}</span>
            </div>
            <Numero
              contagem={m.falsoSem}
              tom="falso"
              cor="var(--a2l-danger)"
              rotulo="sessões com alarme falso sem evidência"
              delta={m.delta?.falsoSem}
            />
            <Numero
              contagem={m.falsoCom}
              tom="evid"
              cor="var(--a2l-info)"
              rotulo="sessões só com sinal com evidência (errou metade ou mais na sessão)"
              comoFracao
            />
            {m.achou && (
              <Numero
                contagem={m.achou}
                tom="achou"
                cor="var(--a2l-success)"
                rotulo="achou todas as fraquezas"
                delta={m.delta?.achou}
              />
            )}
            <div className="a2l-hint">
              Régua oficial (soma dos dois): {fracao(m.falso)}
              {pontos(m.delta?.falso)}
            </div>
            <div className="sim-selos">
              {m.referencia && <Badge tone="neutral">referência</Badge>}
              {m.selos.map(s => (
                <Badge key={s.metrica} tone={s.real ? 'success' : 'neutral'}>
                  {s.metrica}: {s.real ? 'diferença real' : 'empate'}
                </Badge>
              ))}
              {m.semTeste && <Badge tone="neutral">sem teste estatístico gravado</Badge>}
            </div>
          </Card>
        ))}
      </div>
      {rodada.estatistica?.leitura && (
        <p className="a2l-hint" style={{ marginTop: 10 }}>
          {rodada.estatistica.leitura}
        </p>
      )}
    </section>
  )
}

function Mapa({ rodada, abrir }) {
  const nome = h => rodada.habilidades[h] ?? h
  return (
    <section className="sim-secao">
      <SectionTitle>Por perfil de aluno</SectionTitle>
      <p className="a2l-hint" style={{ margin: '0 0 14px' }}>
        Quantas sessões de cada perfil tiveram alarme falso (o fundo fica mais vermelho quanto mais
        alarme falso sem evidência) e, quando há fraqueza plantada, em quantas o método a achou.
        Clique numa célula para abrir essas sessões no Debug.
      </p>
      <div className="a2l-table-wrap">
        <table className="a2l-table sim-mapa">
          <thead>
            <tr>
              <th>Perfil</th>
              {rodada.metodos.map(m => (
                <th key={m.id}>{nomeDoMetodo(m.id)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rodada.perfis.map((perfil, p) => (
              <tr key={perfil.id}>
                <td style={{ minWidth: 200 }}>
                  <strong>{perfil.id}</strong> {perfil.nome}
                  <div className="a2l-hint">
                    {perfil.controle || perfil.plantadas.length === 0
                      ? 'Controle, sem fraqueza'
                      : `Fraqueza: ${perfil.plantadas.map(nome).join(', ')}`}
                  </div>
                </td>
                {rodada.metodos.map((m, i) => {
                  const c = contasDoPerfil(perfil, i)
                  const peso = pesoDaCelula(c)
                  return (
                    <td key={m.id} style={{ minWidth: 140 }}>
                      <button
                        type="button"
                        className="sim-celula"
                        style={{
                          background: `color-mix(in srgb, var(--a2l-danger) ${Math.round(
                            6 + peso * 44
                          )}%, var(--a2l-surface))`,
                        }}
                        onClick={() => abrir(p, 0)}
                        aria-label={`Abrir ${perfil.id} com ${nomeDoMetodo(m.id)} no Debug`}
                      >
                        <strong>
                          {c.falsoSem}/{c.n}
                        </strong>
                        <div>alarme falso</div>
                        {c.falsoCom > 0 && (
                          <div className="sim-evid">+{c.falsoCom} com evidência</div>
                        )}
                        {c.comPlantada > 0 && (
                          <div>
                            achou {c.achou}/{c.comPlantada}
                          </div>
                        )}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function ItemDaDiscordancia({ item, rodada, abrir }) {
  const nome = h => rodada.habilidades[h] ?? h
  const primeiro = nomeDoMetodo(rodada.metodos[0].id)
  const ultimo = nomeDoMetodo(rodada.metodos.at(-1).id)
  return (
    <button type="button" className="sim-item" onClick={() => abrir(item.p, item.s)}>
      <div className="sim-linha-num">
        <span>
          <strong>
            {item.perfil.id} · {item.perfil.nome}
          </strong>
          , sessão {item.s + 1}
        </span>
        <LuChevronRight size={16} aria-hidden="true" />
      </div>
      <div className="a2l-hint">
        {primeiro}: {resumoDoDiagnostico(item.primeiro, nome)}
      </div>
      <div className="a2l-hint">
        {ultimo}: {resumoDoDiagnostico(item.ultimo, nome)}
      </div>
    </button>
  )
}

function Discordancias({ rodada, abrir }) {
  if (rodada.metodos.length < 2) return null
  const { melhor, pior } = ondeDiscordam(rodada)
  const primeiro = nomeDoMetodo(rodada.metodos[0].id)
  const ultimo = nomeDoMetodo(rodada.metodos.at(-1).id)
  const coluna = (titulo, itens) => (
    <div>
      <h4 style={{ margin: '0 0 8px' }}>
        {titulo} ({itens.length})
      </h4>
      {itens.length === 0 ? (
        <p className="a2l-hint">Nenhuma sessão.</p>
      ) : (
        <div className="sim-lista">
          {itens.map(item => (
            <ItemDaDiscordancia
              key={`${item.p}-${item.s}`}
              item={item}
              rodada={rodada}
              abrir={abrir}
            />
          ))}
        </div>
      )}
    </div>
  )
  return (
    <section className="sim-secao">
      <SectionTitle>
        Onde {ultimo} e {primeiro} discordam
      </SectionTitle>
      <p className="a2l-hint" style={{ margin: '0 0 14px' }}>
        {melhor.length} sessões em que {ultimo} foi melhor que {primeiro} e {pior.length} em que foi
        pior. Melhor quer dizer menos alarme falso sem evidência ou achar uma fraqueza que o outro
        deixou passar. Clique para abrir no Debug.
      </p>
      <div className="sim-grade">
        {coluna(`${ultimo} melhor`, melhor)}
        {coluna(`${ultimo} pior`, pior)}
      </div>
    </section>
  )
}

function Historico({ resumos, atual, trocarRodada }) {
  const linhas = resumos.map(linhaDoHistorico)
  const celula = v => {
    if (!v) return null
    const falso = v.falsoSem ?? v.falso
    return (
      <div style={{ minWidth: 110 }}>
        {falso && (
          <>
            <div className="a2l-hint">
              falso{v.falsoSem ? ' sem evidência' : ''} {percentual(falso)}%
            </div>
            <Barra valor={percentual(falso)} cor="var(--a2l-danger)" />
          </>
        )}
        {v.achou && (
          <>
            <div className="a2l-hint">achou {percentual(v.achou)}%</div>
            <Barra valor={percentual(v.achou)} cor="var(--a2l-success)" />
          </>
        )}
      </div>
    )
  }
  return (
    <section className="sim-secao">
      <SectionTitle>Histórico das comparações</SectionTitle>
      <p className="a2l-hint" style={{ margin: '0 0 14px' }}>
        Todas as rodadas de comparação gravadas. Mais sessões dão números mais firmes. Clique numa
        linha para abri-la.
      </p>
      <div className="a2l-table-wrap">
        <table className="a2l-table">
          <thead>
            <tr>
              <th>Rodada</th>
              <th>Sessões</th>
              {VERSOES.map(v => (
                <th key={v}>{v}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.map(l => (
              <tr
                key={l.runId}
                onClick={() => trocarRodada(l.runId)}
                style={{
                  cursor: 'pointer',
                  ...(l.runId === atual ? { background: 'var(--a2l-surface-2)' } : {}),
                }}
              >
                <td>
                  <button
                    type="button"
                    className="sim-link"
                    onClick={e => {
                      e.stopPropagation()
                      trocarRodada(l.runId)
                    }}
                    style={{ background: 'none', border: 0, padding: 0, font: 'inherit' }}
                  >
                    <strong>{l.rotulo || l.runId}</strong>
                  </button>
                  <div className="a2l-hint">{quandoCurto(l.quando)}</div>
                </td>
                <td>{l.sessoes}</td>
                {VERSOES.map(v => (
                  <td key={v}>{celula(l.porVersao[v])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function ComoARéguaDecide() {
  return (
    <section className="sim-secao">
      <SectionTitle>Como a régua decide</SectionTitle>
      <ul className="a2l-hint" style={{ margin: 0, paddingLeft: 20, lineHeight: 1.6 }}>
        <li>
          <strong>Achou:</strong> o título ou a descrição de algum insight cita cada habilidade
          plantada como fraqueza.
        </li>
        <li>
          <strong>Alarme falso:</strong> cita uma habilidade que não foi plantada. Nos perfis de
          controle, qualquer habilidade citada conta.
        </li>
        <li>
          <strong>Dois tipos de alarme falso:</strong> <em>sem evidência</em>, quando o aluno
          acertou mais da metade daquela habilidade na sessão e o método inventou a dificuldade; e{' '}
          <em>sinal com evidência</em>, quando o aluno errou metade ou mais (por azar ou
          desatenção), e apontar é uma leitura defensável dos dados. A régua oficial e o teste
          estatístico ainda somam os dois.
        </li>
        <li>
          A recomendação de treino fica de fora da conta, porque cita exercícios de qualquer coisa.
        </li>
        <li>
          Quem decide se um texto cita uma habilidade é uma lista de palavras por habilidade, sem
          acento e sem maiúsculas. Ela erra para os dois lados, e por isso o Debug mostra os textos
          inteiros.
        </li>
        <li>
          A régua roda uma vez, quando a rodada termina, e esta tela mostra o que ela gravou: não
          recalcula nada.
        </li>
      </ul>
    </section>
  )
}

/** A Visão geral da aba Simulação (fe#266): placar, mapa, discordâncias e histórico. */
export default function VisaoGeral({ rodada, resumos, abrir, trocarRodada }) {
  return (
    <>
      <Placar rodada={rodada} />
      <Mapa rodada={rodada} abrir={abrir} />
      <Discordancias rodada={rodada} abrir={abrir} />
      <Historico resumos={resumos} atual={rodada.runId} trocarRodada={trocarRodada} />
      <ComoARéguaDecide />
      {rodada.aviso && (
        <p className="a2l-hint" style={{ marginTop: 24 }}>
          {rodada.aviso}
        </p>
      )}
    </>
  )
}

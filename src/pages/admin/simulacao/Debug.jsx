import React from 'react'
import { Badge, Field } from '../../../components/ui'
import {
  MOTIVOS,
  discordam,
  estadoDoMetodo,
  insightsDaHabilidade,
  insightsSemHabilidade,
  nomeDoMetodo,
  respostasDaHabilidade,
  statusDaHabilidade,
  temAtribuicao,
} from '../../../utils/simulacao'

const ROTULO_DO_ESTADO = {
  falso: 'alarme falso sem evidência',
  perdeu: 'deixou passar a fraqueza',
  evidencia: 'só sinal com evidência',
  certo: 'certo',
}
const TOM_DO_BADGE = {
  falso: 'danger',
  evidencia: 'brand',
  acertou: 'success',
  citou: 'neutral',
  perdeu: 'sun',
  'nao-citou': 'neutral',
}

function Bolinhas({ sessao, metodos }) {
  return (
    <span className="sim-bolinhas">
      {sessao.diags.map((d, i) => {
        const e = estadoDoMetodo(d)
        return (
          <span
            key={metodos[i].id}
            className={`sim-bolinha sim-tom-${e}`}
            title={`${nomeDoMetodo(metodos[i].id)}: ${ROTULO_DO_ESTADO[e]}`}
          />
        )
      })}
    </span>
  )
}

function Insight({ i }) {
  return (
    <div style={{ marginTop: 6 }}>
      <strong>{i.area}</strong>
      {i.erro && <p>{i.erro}</p>}
      {i.rec && (
        <p className="a2l-hint">
          <strong>Recomendou:</strong> {i.rec}
        </p>
      )}
    </div>
  )
}

function Respostas({ respostas }) {
  if (respostas === null) {
    return <p className="a2l-hint">Respostas não gravadas nesta rodada (rodada antiga).</p>
  }
  if (respostas.length === 0) return <p className="a2l-hint">Nenhuma pergunta desta habilidade.</p>
  return (
    <div className="a2l-table-wrap">
      <table className="a2l-table">
        <thead>
          <tr>
            <th>Pergunta</th>
            <th>Alternativas</th>
            <th>Respondeu</th>
            <th>Tempo</th>
            <th>Por quê</th>
          </tr>
        </thead>
        <tbody>
          {respostas.map((r, k) => (
            <tr key={`${r.item}-${k}`}>
              <td>{r.enunciado}</td>
              <td>
                {r.alternativas.map(a => (
                  <span
                    key={a}
                    className={`sim-alt ${
                      a === r.escolhida ? (r.acertou ? 'sim-alt--certa' : 'sim-alt--errada') : ''
                    }`}
                  >
                    {a}
                  </span>
                ))}
              </td>
              <td className={r.acertou ? 'sim-certo' : 'sim-errado'}>
                {r.escolhida} {r.acertou ? '✓' : '✗'}
                <span className="sim-sr">{r.acertou ? ' (certo)' : ' (errado)'}</span>
              </td>
              <td>{r.tempoS.toFixed(1)} s</td>
              <td>{MOTIVOS[r.motivo] ?? r.motivo}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function BlocoDaHabilidade({ h, rodada, perfil, sessao }) {
  const plantada = perfil.plantadas.includes(h)
  return (
    <div className={`sim-bloco ${plantada ? 'sim-bloco--plantada' : ''}`}>
      <div className="sim-bloco__cabeca">
        <span>
          <strong>{rodada.habilidades[h] ?? h}</strong>
          {sessao.acertos[h] && <span className="a2l-hint"> · acertou {sessao.acertos[h]}</span>}
        </span>
        {plantada && <Badge tone="danger">fraqueza plantada</Badge>}
      </div>
      <div className="sim-bloco__corpo">
        <Respostas respostas={respostasDaHabilidade(sessao, h)} />
        <div className="sim-metodos">
          {sessao.diags.map((d, i) => {
            const st = statusDaHabilidade(d, h, plantada)
            const textos = insightsDaHabilidade(d, h)
            return (
              <div key={rodada.metodos[i].id} className={`sim-metodo sim-metodo--${st.tom}`}>
                <div className="sim-linha-num">
                  <strong>{nomeDoMetodo(rodada.metodos[i].id)}</strong>
                  <Badge tone={TOM_DO_BADGE[st.tom]}>{st.rotulo}</Badge>
                </div>
                {st.tom === 'evidencia' && d.cauteloso && (
                  <p className="a2l-hint">
                    {d.cauteloso.includes(h) ? 'Falou com cautela.' : 'Falou sem cautela.'}
                  </p>
                )}
                {textos === null ? (
                  st.tom === 'nao-citou' || st.tom === 'perdeu' ? (
                    <p className="a2l-hint">
                      <em>Não falou desta habilidade.</em>
                    </p>
                  ) : (
                    <p className="a2l-hint">Os textos deste método estão no fim da sessão.</p>
                  )
                ) : textos.length === 0 ? (
                  <p className="a2l-hint">
                    <em>Não falou desta habilidade.</em>
                  </p>
                ) : (
                  textos.map((t, k) => <Insight key={k} i={t} />)
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/** O resto dos textos: os que não citam habilidade, ou todos se a rodada não gravou a atribuição. */
function TextosAParte({ rodada, sessao }) {
  const colunas = sessao.diags.map((d, i) => ({
    id: rodada.metodos[i].id,
    textos: temAtribuicao(d) ? insightsSemHabilidade(d) : d.insights,
    todos: !temAtribuicao(d),
  }))
  if (colunas.every(c => c.textos.length === 0)) return null
  return (
    <div className="sim-bloco">
      <div className="sim-bloco__cabeca">
        <strong>
          {colunas.some(c => c.todos)
            ? 'Textos de cada método'
            : 'Textos que não citam nenhuma habilidade da lista'}
        </strong>
      </div>
      <div className="sim-bloco__corpo">
        <div className="sim-metodos">
          {colunas.map(c => (
            <div key={c.id} className="sim-metodo">
              <strong>{nomeDoMetodo(c.id)}</strong>
              {c.textos.length === 0 ? (
                <p className="a2l-hint">
                  <em>Nenhum.</em>
                </p>
              ) : (
                c.textos.map((t, k) => <Insight key={k} i={t} />)
              )}
            </div>
          ))}
        </div>
        {colunas.some(c => c.todos) && (
          <p className="a2l-hint" style={{ marginTop: 8 }}>
            Esta rodada não gravou qual habilidade cada texto cita, então eles aparecem inteiros
            aqui.
          </p>
        )}
      </div>
    </div>
  )
}

/**
 * O Debug da aba Simulação (fe#266): uma sessão de um perfil, pergunta por
 * pergunta, e o que cada método disse de cada habilidade.
 */
export default function Debug({ rodada, endereco, mudar }) {
  const p = Math.min(endereco.perfil, rodada.perfis.length - 1)
  const perfil = rodada.perfis[p]
  if (!perfil) return <p className="a2l-hint">Esta rodada não tem perfis.</p>
  const visiveis = perfil.sessoes
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => !endereco.discordam || discordam(s))
  const escolhida = visiveis.find(v => v.i === endereco.sessao) ?? visiveis[0] ?? null
  // As habilidades desta sessão, na ordem da rodada (o perfil pode não ter todas).
  const daSessao = new Set(Object.keys(escolhida?.s.acertos ?? {}))
  const habilidades = Object.keys(rodada.habilidades).filter(h => !daSessao.size || daSessao.has(h))

  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-end' }}>
        <div style={{ minWidth: 260 }}>
          <Field label="Perfil">
            <select value={p} onChange={e => mudar({ perfil: Number(e.target.value), sessao: 0 })}>
              {rodada.perfis.map((x, i) => (
                <option key={x.id} value={i}>
                  {x.id} · {x.nome}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', paddingBottom: 10 }}>
          <input
            type="checkbox"
            checked={endereco.discordam}
            onChange={e => mudar({ discordam: e.target.checked })}
          />
          Só sessões em que os métodos discordam
        </label>
      </div>
      <p className="a2l-hint" style={{ margin: '10px 0 0' }}>
        Cada bolinha embaixo do número da sessão é um método, na ordem do placar:{' '}
        <span className="sim-legenda">
          <span className="sim-bolinha sim-tom-falso" /> alarme falso sem evidência
        </span>
        <span className="sim-legenda">
          <span className="sim-bolinha sim-tom-perdeu" /> deixou passar a fraqueza
        </span>
        <span className="sim-legenda">
          <span className="sim-bolinha sim-tom-evidencia" /> só sinal com evidência
        </span>
        <span className="sim-legenda">
          <span className="sim-bolinha sim-tom-certo" /> certo
        </span>
      </p>
      <div className="sim-sessoes" role="group" aria-label="Sessões">
        {visiveis.map(({ s, i }) => (
          <button
            key={i}
            type="button"
            className="sim-sessao"
            aria-pressed={escolhida?.i === i}
            onClick={() => mudar({ sessao: i })}
          >
            {i + 1}
            <Bolinhas sessao={s} metodos={rodada.metodos} />
          </button>
        ))}
      </div>
      {escolhida === null ? (
        <p className="a2l-hint">Nenhuma sessão deste perfil em que os métodos discordam.</p>
      ) : (
        <>
          <div className="sim-grade">
            <div className="sim-metodo">
              <strong>
                {perfil.id} · {perfil.nome}, sessão {escolhida.i + 1}
              </strong>
              <p>
                {perfil.plantadas.length
                  ? `Fraqueza plantada: ${perfil.plantadas
                      .map(h => rodada.habilidades[h] ?? h)
                      .join(', ')}`
                  : 'Controle, sem fraqueza'}
                {perfil.padrao ? ` · ${perfil.padrao}` : ''}
              </p>
            </div>
            {escolhida.s.diags.map((d, i) => {
              const e = estadoDoMetodo(d)
              return (
                <div key={rodada.metodos[i].id} className="sim-metodo">
                  <strong>{nomeDoMetodo(rodada.metodos[i].id)}</strong>
                  <div className="sim-selos">
                    {d.achou !== null && (
                      <Badge tone={d.achou ? 'success' : 'sun'}>
                        {d.achou ? 'achou' : 'deixou passar'}
                      </Badge>
                    )}
                    {d.falsoSem.length > 0 && (
                      <Badge tone="danger" className="sim-quebra">
                        alarme falso: {d.falsoSem.map(h => rodada.habilidades[h] ?? h).join(', ')}
                      </Badge>
                    )}
                    {d.falsoCom.length > 0 && (
                      <Badge tone="brand" className="sim-quebra">
                        com evidência: {d.falsoCom.map(h => rodada.habilidades[h] ?? h).join(', ')}
                      </Badge>
                    )}
                    {e !== 'falso' && d.falso.length === 0 && (
                      <Badge tone="success">sem alarme falso</Badge>
                    )}
                  </div>
                  <p className="a2l-hint">
                    {d.insights.length} {d.insights.length === 1 ? 'insight' : 'insights'}
                  </p>
                </div>
              )
            })}
          </div>
          {habilidades.map(h => (
            <BlocoDaHabilidade key={h} h={h} rodada={rodada} perfil={perfil} sessao={escolhida.s} />
          ))}
          <TextosAParte rodada={rodada} sessao={escolhida.s} />
        </>
      )}
    </>
  )
}

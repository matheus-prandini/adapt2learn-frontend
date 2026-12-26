import React from 'react'
import { LuLayoutGrid } from 'react-icons/lu'
import { Badge, Card, CardHeader } from '../../components/ui'
import { FAIXAS, linhasDoMapa, semanasDoMapa, topoDoMapa } from '../../utils/mapaDeHabilidades'
import { NomeDaHabilidade } from './painelVisual'
import { soLeitor } from './soLeitor'

/**
 * As maiores dificuldades do aluno e o mapa de habilidades da ficha (front
 * #281, adapt2learn#896). Lazy, só do professor. As faixas, a ordem e os
 * textos estão em utils/mapaDeHabilidades.js; a regra é do backend.
 */

const COR_DA_DIFICULDADE = FAIXAS[3]

/** Hachura de "menos de 5 respostas": segue o tema, porque não é cor de erro. */
const HACHURA = {
  background:
    'repeating-linear-gradient(135deg, var(--a2l-surface) 0 5px, var(--a2l-line-soft) 5px 10px)',
  border: '1px solid var(--a2l-ink-300)',
  color: 'var(--a2l-ink-700)',
}
const TRACEJADO = {
  background: 'transparent',
  border: '1px dashed var(--a2l-ink-300)',
  color: 'var(--a2l-ink-500)',
}
const corDaFaixa = f => ({
  background: f.fundo,
  color: f.texto,
  border: '1px solid var(--a2l-line)',
})

/** @param {{ mapa: NonNullable<ReturnType<typeof import('../../api/turmasApi').normalizarFicha>['mapa']>, travadas: { skill: string, errosSeguidos: number }[] }} props */
export function MaioresDificuldades({ mapa, travadas }) {
  const { titulo, cartoes, aviso } = topoDoMapa(mapa)
  const seguidos = new Map(travadas.map(t => [t.skill, t.errosSeguidos]))
  return (
    <section aria-labelledby="maiores-dificuldades" style={{ marginBottom: 20 }}>
      <h2
        id="maiores-dificuldades"
        style={{ fontSize: 'var(--a2l-text-xl)', margin: '0 0 12px', color: 'var(--a2l-ink-900)' }}
      >
        {titulo}
      </h2>
      <div className="a2l-grid a2l-grid--2">
        {cartoes.map((h, i) => (
          <Card key={h.skill} style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
            <span
              aria-hidden="true"
              style={{
                flex: 'none',
                width: 44,
                height: 44,
                borderRadius: 'var(--a2l-radius)',
                display: 'grid',
                placeItems: 'center',
                fontFamily: 'var(--a2l-font-display)',
                fontWeight: 800,
                fontSize: 'var(--a2l-text-xl)',
                background: COR_DA_DIFICULDADE.fundo,
                color: COR_DA_DIFICULDADE.texto,
              }}
            >
              {i + 1}
            </span>
            <div style={{ minWidth: 0 }}>
              <h3 style={{ fontSize: 'var(--a2l-text-lg)', margin: 0 }}>
                <NomeDaHabilidade h={h} />
              </h3>
              <p style={{ margin: '6px 0 0', color: 'var(--a2l-ink-800)' }}>
                Errou{' '}
                <strong>
                  {h.erros} das últimas {h.respostas}
                </strong>{' '}
                respostas
              </p>
              <p
                style={{
                  margin: '4px 0 0',
                  color: 'var(--a2l-ink-600)',
                  fontSize: 'var(--a2l-text-sm)',
                }}
              >
                {[
                  h.area,
                  seguidos.has(h.skill) && `Errou as ${seguidos.get(h.skill)} últimas seguidas`,
                ]
                  .filter(Boolean)
                  .join('. ')}
              </p>
            </div>
          </Card>
        ))}
        {aviso && (
          <Card style={{ borderStyle: 'dashed', borderColor: 'var(--a2l-ink-400)' }}>
            <h3 style={{ fontSize: 'var(--a2l-text-lg)', margin: 0 }}>{aviso.titulo}</h3>
            <p style={{ margin: '6px 0 0', color: 'var(--a2l-ink-700)' }}>{aviso.texto}</p>
          </Card>
        )}
      </div>
    </section>
  )
}

const TOM_DA_SITUACAO = {
  dificuldade: { background: COR_DA_DIFICULDADE.fundo, color: COR_DA_DIFICULDADE.texto },
  acompanhar: { background: 'var(--a2l-sun-100)', color: 'var(--a2l-ink-800)' },
  'vai-bem': { background: 'var(--a2l-mint-50)', color: 'var(--a2l-mint-700)' },
  poucas: { border: '1px dashed var(--a2l-ink-400)', color: 'var(--a2l-ink-600)' },
}

/** O mapa tem 11 colunas: padding menor para a situação caber sem rolar no computador. */
const COLUNA_ESTREITA = { padding: '11px 8px' }

function Situacao({ tom, children }) {
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '4px 10px',
        borderRadius: 999,
        fontSize: 'var(--a2l-text-sm)',
        fontWeight: 700,
        whiteSpace: 'nowrap',
        ...TOM_DA_SITUACAO[tom],
      }}
    >
      {children}
    </span>
  )
}

function Quadro({ q }) {
  const cor = q.tipo === 'com-cor' ? corDaFaixa(q.faixa) : q.tipo === 'poucas' ? HACHURA : TRACEJADO
  return (
    <span
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 52,
        height: 44,
        borderRadius: 'var(--a2l-radius-sm)',
        fontSize: 'var(--a2l-text-sm)',
        fontWeight: 600,
        whiteSpace: 'nowrap',
        ...cor,
      }}
    >
      <span aria-hidden="true">{q.texto}</span>
      <span style={soLeitor}>{q.leitor}</span>
    </span>
  )
}

function ItemDaLegenda({ estilo, children }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <span
        aria-hidden="true"
        style={{ width: 22, height: 16, borderRadius: 4, boxSizing: 'border-box', ...estilo }}
      />
      {children}
    </span>
  )
}

/** @param {{ ficha: ReturnType<typeof import('../../api/turmasApi').normalizarFicha>, travadas: { skill: string, errosSeguidos: number }[] }} props */
export function MapaDeHabilidades({ ficha, travadas }) {
  const linhas = linhasDoMapa(ficha)
  const semanas = semanasDoMapa(ficha.semanas)
  const seguidos = new Map(travadas.map(t => [t.skill, t.errosSeguidos]))
  // O th de linha em .a2l-table herda o estilo do cabeçalho: aqui ele é texto.
  const thDaLinha = {
    textTransform: 'none',
    letterSpacing: 'normal',
    whiteSpace: 'normal',
    fontFamily: 'inherit',
    fontSize: 'var(--a2l-text-base)',
    fontWeight: 600,
    color: 'var(--a2l-ink-900)',
    background: 'transparent',
    minWidth: 150,
    padding: '11px 8px 11px 14px',
  }
  return (
    <Card style={{ marginBottom: 20 }}>
      <CardHeader
        icon={<LuLayoutGrid size={18} />}
        title="Mapa de habilidades"
        subtitle="Cada quadro diz quantas respostas o aluno errou naquela semana. Quanto mais escuro, mais erros."
      />
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '10px 20px',
          marginBottom: 14,
          fontSize: 'var(--a2l-text-sm)',
          color: 'var(--a2l-ink-700)',
        }}
      >
        {FAIXAS.map(f => (
          <ItemDaLegenda key={f.id} estilo={corDaFaixa(f)}>
            {f.rotulo}
          </ItemDaLegenda>
        ))}
        <ItemDaLegenda estilo={HACHURA}>menos de 5 respostas na semana</ItemDaLegenda>
        <ItemDaLegenda estilo={TRACEJADO}>não respondeu</ItemDaLegenda>
      </div>
      {/* Rola dentro da própria caixa; focável, para rolar também pelo teclado.
          `relative` prende aqui os textos de leitor de tela, que são absolutos:
          sem isso eles escapam da caixa e a página inteira rola no celular. */}
      <div
        className="a2l-table-wrap"
        style={{ position: 'relative' }}
        role="region"
        aria-label="Mapa de habilidades, semana a semana"
        tabIndex={0}
      >
        <table className="a2l-table">
          <caption style={soLeitor}>
            Erros por habilidade em cada semana, da mais antiga para a mais recente
          </caption>
          <thead>
            <tr>
              <th scope="col">Habilidade</th>
              {semanas.map(s => (
                <th
                  key={s.chave}
                  scope="col"
                  title={s.completo}
                  style={{
                    textAlign: 'center',
                    padding: '11px 2px',
                    textTransform: 'none',
                    whiteSpace: 'normal',
                  }}
                >
                  {s.curto}
                </th>
              ))}
              <th scope="col" style={{ ...COLUNA_ESTREITA, whiteSpace: 'normal' }}>
                Últimas respostas
              </th>
              <th scope="col" style={COLUNA_ESTREITA}>
                Situação
              </th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l, n) => (
              <tr key={l.skill}>
                <th
                  scope="row"
                  style={{
                    ...thDaLinha,
                    borderBottom:
                      n === linhas.length - 1 ? 'none' : '1px solid var(--a2l-line-soft)',
                  }}
                >
                  <NomeDaHabilidade h={l} />
                  {l.area && (
                    <span
                      style={{
                        display: 'block',
                        fontWeight: 400,
                        fontSize: 'var(--a2l-text-sm)',
                        color: 'var(--a2l-ink-500)',
                      }}
                    >
                      {l.area}
                    </span>
                  )}
                  {seguidos.has(l.skill) && (
                    <span style={{ display: 'block', marginTop: 4 }}>
                      <Badge tone="sun">Travado: {seguidos.get(l.skill)} erros seguidos</Badge>
                    </span>
                  )}
                </th>
                {l.quadros.map((q, i) => (
                  <td key={semanas[i].chave} style={{ padding: '4px 2px' }}>
                    <Quadro q={q} />
                  </td>
                ))}
                <td style={{ ...COLUNA_ESTREITA, whiteSpace: 'nowrap' }}>
                  <strong>
                    <span style={soLeitor}>errou </span>
                    {l.ultimas}
                  </strong>
                  <span
                    style={{
                      display: 'block',
                      fontSize: 'var(--a2l-text-sm)',
                      color: 'var(--a2l-ink-500)',
                    }}
                  >
                    {l.detalhe}
                  </span>
                </td>
                <td style={COLUNA_ESTREITA}>
                  <Situacao tom={l.situacaoTom}>{l.situacaoRotulo}</Situacao>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

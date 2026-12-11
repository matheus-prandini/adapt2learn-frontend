import React, { useEffect, useState } from 'react'
import { LuNetwork, LuArrowDown, LuX } from 'react-icons/lu'
import { mapaDoDocumento } from '../../api/questoesDoDocumentoApi'
import { Alert, Badge, Button, EmptyState, Loader } from '../../components/ui'

/**
 * Mapa de conceitos do documento (adapt2learn#540): uma lista em camadas, de
 * quem não tem pré-requisito até o conceito mais avançado. Lista e não
 * desenho de grafo de propósito: lê em celular e por leitor de tela. Só
 * leitura: editar o grafo muda o método (fora da #540).
 */
export default function MapaDeConceitos({ doc, onFechar }) {
  const [mapa, setMapa] = useState(undefined)
  const [erro, setErro] = useState('')

  useEffect(() => {
    let cancelado = false
    setMapa(undefined)
    setErro('')
    mapaDoDocumento(doc.id)
      .then(m => {
        if (!cancelado) setMapa(m)
      })
      .catch(err => {
        if (!cancelado) setErro(err?.message || 'Não foi possível carregar o mapa de conceitos.')
      })
    return () => {
      cancelado = true
    }
  }, [doc.id])

  return (
    <section
      className="a2l-anim-in"
      aria-labelledby="mapa-titulo"
      style={{
        border: '1px solid var(--a2l-line-soft)',
        borderRadius: 'var(--a2l-radius-lg)',
        background: 'var(--a2l-surface)',
        padding: 18,
        marginBottom: 18,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 12 }}>
        <LuNetwork
          size={20}
          aria-hidden="true"
          style={{ color: 'var(--a2l-brand-600)', marginTop: 2 }}
        />
        <div style={{ flex: 1 }}>
          <h4 id="mapa-titulo" style={{ fontSize: 'var(--a2l-text-md)', margin: 0 }}>
            Mapa de conceitos
          </h4>
          <p className="a2l-hint" style={{ margin: '2px 0 0' }}>
            O que a plataforma entendeu do documento: os conceitos, em ordem do mais básico ao mais
            avançado, e o que precisa vir antes de cada um. É daqui que saem as questões.
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          icon={<LuX size={14} />}
          onClick={onFechar}
          aria-label="Fechar mapa de conceitos"
        />
      </div>

      {erro && <Alert tone="error">{erro}</Alert>}
      {!erro && mapa === undefined && <Loader label="Carregando o mapa…" />}
      {mapa === null && (
        <EmptyState
          icon={<LuNetwork size={22} />}
          title="Este documento não tem mapa de conceitos"
          description="Documentos gerados pelo gerador simples, ou enviados antes do mapa existir, não têm."
        />
      )}
      {mapa && mapa.totalDeConceitos === 0 && (
        <EmptyState icon={<LuNetwork size={22} />} title="O mapa deste documento está vazio" />
      )}
      {mapa && mapa.totalDeConceitos > 0 && (
        <>
          <p
            style={{
              margin: '0 0 12px',
              fontSize: 'var(--a2l-text-sm)',
              color: 'var(--a2l-ink-600)',
            }}
          >
            {mapa.totalDeConceitos} {mapa.totalDeConceitos === 1 ? 'conceito' : 'conceitos'} em{' '}
            {mapa.camadas.length} {mapa.camadas.length === 1 ? 'etapa' : 'etapas'}
            {mapa.totalDePrerequisitos > 0 &&
              `, ${mapa.totalDePrerequisitos} ligações de pré-requisito`}
            .
          </p>
          <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 6 }}>
            {mapa.camadas.map((camada, i) => (
              <li key={i}>
                {i > 0 && (
                  <div
                    aria-hidden="true"
                    style={{
                      display: 'flex',
                      justifyContent: 'center',
                      color: 'var(--a2l-ink-400)',
                      margin: '2px 0 8px',
                    }}
                  >
                    <LuArrowDown size={18} />
                  </div>
                )}
                <h5
                  style={{
                    margin: '0 0 8px',
                    fontSize: 'var(--a2l-text-xs)',
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                    color: 'var(--a2l-ink-500)',
                  }}
                >
                  Etapa {i + 1}
                  {i === 0 ? ' · ponto de partida' : ''}
                </h5>
                <ul
                  style={{
                    listStyle: 'none',
                    padding: 0,
                    margin: 0,
                    display: 'grid',
                    gap: 10,
                    gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                  }}
                >
                  {camada.map(c => (
                    <li
                      key={c.id}
                      style={{
                        border: '1px solid var(--a2l-line-soft)',
                        borderLeft: '4px solid var(--a2l-brand-400)',
                        borderRadius: 'var(--a2l-radius-md)',
                        background: 'var(--a2l-surface-2)',
                        padding: '10px 12px',
                      }}
                    >
                      <strong style={{ color: 'var(--a2l-ink-900)' }}>{c.nome}</strong>
                      <div
                        style={{
                          fontSize: 'var(--a2l-text-sm)',
                          color: 'var(--a2l-ink-600)',
                          marginTop: 4,
                        }}
                      >
                        {c.requer.length ? (
                          <>Precisa antes: {c.requer.join(', ')}</>
                        ) : (
                          'Sem pré-requisito'
                        )}
                      </div>
                      {c.habilidades.length > 0 && (
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 8 }}>
                          {c.habilidades.map(h => (
                            <Badge key={h.codigo} tone="brand" title={h.descricao || h.codigo}>
                              {h.codigo}
                            </Badge>
                          ))}
                        </div>
                      )}
                      {c.trechos.length > 0 && (
                        <details style={{ marginTop: 8 }}>
                          <summary
                            style={{
                              cursor: 'pointer',
                              fontSize: 'var(--a2l-text-sm)',
                              color: 'var(--a2l-brand-600)',
                              fontWeight: 600,
                            }}
                          >
                            {c.trechos.length === 1
                              ? 'Trecho que explica'
                              : `${c.trechos.length} trechos que explicam`}
                          </summary>
                          <ul
                            style={{
                              margin: '6px 0 0',
                              paddingLeft: 18,
                              fontSize: 'var(--a2l-text-sm)',
                              color: 'var(--a2l-ink-600)',
                              display: 'grid',
                              gap: 4,
                            }}
                          >
                            {c.trechos.map((t, j) => (
                              <li key={j}>“{t}”</li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  )
}

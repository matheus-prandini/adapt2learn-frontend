import React, { useMemo, useState } from 'react'
import { LuCheck } from 'react-icons/lu'
import { buscarPorAno } from '../../utils/revisaoDoGrafo'
import { Field } from '../../components/ui'

const anoDe = ano => `${ano}º ano`

/**
 * Escolher uma habilidade por busca (código ou palavra, sem acento), com a
 * lista agrupada por ano. Usada na revisão do grafo (fe#248) e no grafo da
 * escola (fe#251).
 */
export default function EscolhaDeHabilidade({ rotulo, habilidades, valor, onEscolher }) {
  const [busca, setBusca] = useState('')
  const grupos = useMemo(() => buscarPorAno(habilidades, busca), [habilidades, busca])
  return (
    <div style={{ minWidth: 0 }}>
      <Field label={rotulo}>
        <input
          type="search"
          value={busca}
          onChange={e => setBusca(e.target.value)}
          placeholder="Código ou palavra"
        />
      </Field>
      <div
        role="group"
        aria-label={`Habilidades para ${rotulo}, por ano`}
        style={{
          maxHeight: 220,
          overflowY: 'auto',
          border: '1px solid var(--a2l-line)',
          borderRadius: 'var(--a2l-radius-sm)',
          marginTop: 6,
        }}
      >
        {grupos.length === 0 && (
          <p style={{ margin: 10, color: 'var(--a2l-ink-500)', fontSize: 'var(--a2l-text-sm)' }}>
            Nenhuma habilidade com esse texto.
          </p>
        )}
        {grupos.map(g => (
          <div key={g.ano}>
            <div
              style={{
                padding: '6px 10px',
                fontSize: 'var(--a2l-text-xs)',
                fontWeight: 700,
                color: 'var(--a2l-ink-600)',
                background: 'var(--a2l-surface-2)',
              }}
            >
              {anoDe(g.ano)}
            </div>
            {g.habilidades.map(h => {
              const escolhida = h.codigo === valor
              return (
                <button
                  key={h.codigo}
                  type="button"
                  aria-pressed={escolhida}
                  onClick={() => onEscolher(h.codigo)}
                  style={{
                    display: 'flex',
                    gap: 8,
                    width: '100%',
                    minHeight: 44,
                    alignItems: 'flex-start',
                    textAlign: 'left',
                    padding: '8px 10px',
                    border: 0,
                    borderLeft: `4px solid ${escolhida ? 'var(--a2l-brand-600)' : 'transparent'}`,
                    background: escolhida ? 'var(--a2l-brand-50)' : 'transparent',
                    color: 'var(--a2l-ink-800)',
                    cursor: 'pointer',
                    fontSize: 'var(--a2l-text-sm)',
                  }}
                >
                  {escolhida ? (
                    <LuCheck size={16} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} />
                  ) : (
                    <span style={{ width: 16, flex: 'none' }} aria-hidden="true" />
                  )}
                  <span>
                    <strong>{h.codigo}</strong> · {h.texto}
                  </span>
                </button>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

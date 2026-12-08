import React from 'react'
import Select from 'react-select'
import { useEscolas } from '../../hooks/useEscolas'

/** Seletor de escola compartilhado pelas abas de alunos e sessões. A lista vem
 * de GET /schools (#33); se ela não vier, o seletor diz isso, sem lista fixa. */
export default function SchoolSelect({ value, onChange, minWidth = 220 }) {
  const { escolas, carregando, erro } = useEscolas()
  const options = escolas.map(e => ({ value: e.id, label: e.nome }))
  return (
    <div>
      <Select
        classNamePrefix="a2l-select"
        options={options}
        value={options.find(o => o.value === value) ?? null}
        onChange={opt => onChange(opt?.value ?? '')}
        isLoading={carregando}
        placeholder={erro ? 'Escolas indisponíveis' : 'Escola'}
        aria-label="Escola"
        styles={{ container: base => ({ ...base, minWidth }) }}
      />
      {erro && (
        <p className="a2l-hint" role="alert" style={{ color: 'var(--a2l-danger)', marginTop: 6 }}>
          {erro}
        </p>
      )}
    </div>
  )
}

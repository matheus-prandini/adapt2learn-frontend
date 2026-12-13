import React, { useEffect, useState } from 'react'
import { LuGitBranch } from 'react-icons/lu'
import { listarLotesDeRevisao } from '../../api/grafoBnccRevisaoApi'
import LinkInterno from '../../components/LinkInterno'
import { Card } from '../../components/ui'

/**
 * Entrada da revisão do grafo BNCC (front #248) na área do professor e na
 * Administração. Quem decide se a conta revisa é a API: com 403, erro ou
 * nenhum lote, nada aparece. Mostra só a contagem do próprio revisor.
 */
export default function CartoesDaRevisaoDoGrafo({ style }) {
  const [lotes, setLotes] = useState([])
  useEffect(() => {
    let cancelado = false
    listarLotesDeRevisao()
      .then(r => {
        if (cancelado) return
        // Quem já viu o grafo do recorte sem fechar o lote não revisa mais às cegas.
        const todos = Array.isArray(r?.lotes) ? r.lotes : []
        setLotes(todos.filter(l => l.fechado || !l.viu_o_grafo))
      })
      .catch(() => {})
    return () => {
      cancelado = true
    }
  }, [])
  if (lotes.length === 0) return null
  return (
    <div style={{ display: 'grid', gap: 12, ...style }}>
      {lotes.map(l => (
        <Card key={l.lote}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <LuGitBranch size={20} aria-hidden="true" />
            <div style={{ flex: '1 1 220px' }}>
              <strong>Revisão do grafo BNCC: {l.titulo}</strong>
              <div style={{ color: 'var(--a2l-ink-500)', fontSize: 'var(--a2l-text-sm)' }}>
                {l.fechado ? 'Concluída' : `${l.respondidas} de ${l.total_pares} respondidas`}
              </div>
            </div>
            <LinkInterno
              to={`/grafo-bncc/revisao/${encodeURIComponent(l.lote)}`}
              className="a2l-btn a2l-btn--primary"
            >
              {l.fechado
                ? 'Ver o resumo'
                : l.respondidas > 0
                  ? 'Continuar a revisão'
                  : 'Começar a revisão'}
            </LinkInterno>
          </div>
        </Card>
      ))}
    </div>
  )
}

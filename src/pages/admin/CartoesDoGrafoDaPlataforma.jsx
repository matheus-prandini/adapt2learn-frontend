import React from 'react'
import { LuNetwork } from 'react-icons/lu'
import LinkInterno from '../../components/LinkInterno'
import { Card } from '../../components/ui'
import { RECORTES_DO_GRAFO } from '../../utils/grafoDaEscola'

/**
 * Entrada da tela "Grafo da plataforma" (adapt2learn#726) no painel de
 * administração. Quem decide se aparece é quem chama, pela marca
 * `platform_admin`; a API recusa de novo os demais.
 */
export default function CartoesDoGrafoDaPlataforma({ style }) {
  return (
    <div style={{ display: 'grid', gap: 12, ...style }}>
      {RECORTES_DO_GRAFO.map(r => (
        <Card key={r.id}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <LuNetwork size={20} aria-hidden="true" />
            <div style={{ flex: '1 1 220px' }}>
              <strong>Corrigir o grafo: {r.titulo}</strong>
              <div style={{ color: 'var(--a2l-ink-500)', fontSize: 'var(--a2l-text-sm)' }}>
                Desligue, religue ou acrescente uma ligação. Vale para todas as escolas.
              </div>
            </div>
            <LinkInterno
              to={`/admin/grafo-bncc/${encodeURIComponent(r.id)}`}
              className="a2l-btn a2l-btn--secondary"
            >
              Abrir o grafo
            </LinkInterno>
          </div>
        </Card>
      ))}
    </div>
  )
}

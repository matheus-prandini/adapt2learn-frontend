import React from 'react'
import { LuNetwork } from 'react-icons/lu'
import LinkInterno from '../../components/LinkInterno'
import { Card } from '../../components/ui'
import { RECORTES_DO_GRAFO } from '../../utils/grafoDaEscola'

/**
 * Entrada da tela "Grafo da escola" (front #251) na área do professor e em
 * "Minha escola". Quem decide se aparece é quem chama, pelo recurso
 * `grafo_bncc_escola`; a API recusa de novo se ele estiver desligado.
 */
export default function CartoesDoGrafoDaEscola({ style }) {
  return (
    <div style={{ display: 'grid', gap: 12, ...style }}>
      {RECORTES_DO_GRAFO.map(r => (
        <Card key={r.id}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <LuNetwork size={20} aria-hidden="true" />
            <div style={{ flex: '1 1 220px' }}>
              <strong>Grafo da escola: {r.titulo}</strong>
              <div style={{ color: 'var(--a2l-ink-500)', fontSize: 'var(--a2l-text-sm)' }}>
                Veja o que vem antes e depois de cada habilidade e ajuste para a sua escola.
              </div>
            </div>
            <LinkInterno
              to={`/grafo-bncc/escola/${encodeURIComponent(r.id)}`}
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

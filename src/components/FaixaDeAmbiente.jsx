import React, { useEffect } from 'react'
import { textoDaFaixa } from '../utils/faixaDeAmbiente'

const ALTURA = 24

/**
 * Faixa do topo na homologação (front #154). Só é montada quando
 * VITE_AMBIENTE=homologacao (ver src/index.jsx). Fica no fluxo da página, e
 * não por cima: não cobre conteúdo nem o topo do AppShell. Não recebe foco.
 * Cores fixas, iguais nos dois temas: #1F1A00 sobre #FFD84D dá 12,6:1.
 */
export default function FaixaDeAmbiente({ versao, buildEm }) {
  const texto = textoDaFaixa({ versao, buildEm })
  // O botão de tema flutuante (login e cadastro) desce a altura da faixa,
  // para não ficar por cima dela (.a2l-theme-float em global.css).
  useEffect(() => {
    const raiz = document.documentElement
    raiz.style.setProperty('--a2l-faixa', `${ALTURA}px`)
    return () => raiz.style.removeProperty('--a2l-faixa')
  }, [])
  return (
    <div
      data-faixa-ambiente
      title={texto}
      style={{
        boxSizing: 'border-box',
        height: ALTURA,
        background: '#FFD84D',
        color: '#1F1A00',
        fontSize: 12,
        lineHeight: `${ALTURA}px`,
        fontWeight: 600,
        padding: '0 8px',
        textAlign: 'center',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      }}
    >
      {texto}
    </div>
  )
}

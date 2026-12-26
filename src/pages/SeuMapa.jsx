import React, { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { LuCheck, LuGamepad2, LuSearch, LuTarget, LuTrendingUp } from 'react-icons/lu'
import { AppShell, Button, Card, Loader, PageHead } from '../components/ui'
import BotaoOuvir from '../components/BotaoOuvir'
import { useProfile } from '../auth/ProfileContext'
import { useLeituraEmVozAlta } from '../hooks/useLeituraEmVozAlta'
import { meuMapa } from '../api/mapaDoAlunoApi'
import { fraseDeAbertura, gruposDoMapa, trechosDoMapa } from '../utils/seuMapa'

/**
 * "Seu mapa": o que o aluno já faz bem e o que vale treinar (front #282,
 * adapt2learn#897). Sem número de erro, percentual, posição nem vermelho.
 * Indisponível (escola com estudo, recurso desligado, falha) volta ao painel
 * sem mensagem. Textos e grupos em utils/seuMapa.js.
 */

const VISUAL = {
  'vai-bem': { Icone: LuCheck, fundo: 'var(--a2l-mint-100)', cor: 'var(--a2l-mint-700)' },
  treinar: { Icone: LuTarget, fundo: 'var(--a2l-brand-100)', cor: 'var(--a2l-brand-700)' },
  avancando: { Icone: LuTrendingUp, fundo: 'var(--a2l-surface)', cor: 'var(--a2l-brand-700)' },
  descobrir: { Icone: LuSearch, fundo: 'var(--a2l-surface)', cor: 'var(--a2l-ink-600)' },
}

export default function SeuMapa() {
  const { profile } = useProfile()
  const ehAluno = profile?.role === 'student'
  // undefined: carregando; null: indisponível.
  const [mapa, setMapa] = useState(undefined)
  const { voz } = useLeituraEmVozAlta(Boolean(mapa))

  useEffect(() => {
    if (!ehAluno) return undefined
    let vivo = true
    meuMapa()
      .catch(() => null)
      .then(m => {
        if (vivo) setMapa(m)
      })
    return () => {
      vivo = false
    }
  }, [ehAluno])

  if ((profile && !ehAluno) || mapa === null) return <Navigate to="/" replace />
  if (mapa === undefined) {
    return (
      <AppShell width="sm" back="/">
        <Loader label="Abrindo seu mapa…" />
      </AppShell>
    )
  }

  const grupos = gruposDoMapa(mapa)
  const abertura = fraseDeAbertura(grupos)
  const temTreino = grupos.some(g => g.id === 'treinar')

  return (
    <AppShell width="sm" back="/">
      <PageHead
        title="Seu mapa"
        subtitle={abertura || undefined}
        action={<BotaoOuvir trechos={trechosDoMapa(grupos)} voz={voz} rotulo="Ouvir" />}
      />
      <div style={{ display: 'grid', gap: 28 }}>
        {grupos.map(g => (
          <Grupo key={g.id} grupo={g}>
            {g.id === 'treinar' && <EscolherJogo />}
          </Grupo>
        ))}
        {!temTreino && <EscolherJogo />}
      </div>
    </AppShell>
  )
}

function EscolherJogo() {
  const navigate = useNavigate()
  return (
    <Button
      size="lg"
      block
      icon={<LuGamepad2 size={20} aria-hidden="true" />}
      onClick={() => navigate('/select')}
      style={{ minHeight: 54 }}
    >
      Escolher um jogo
    </Button>
  )
}

function Grupo({ grupo, children }) {
  const { Icone, fundo, cor } = VISUAL[grupo.id]
  const emBlocos = grupo.id === 'vai-bem'
  return (
    <section aria-labelledby={`mapa-${grupo.id}`} style={{ display: 'grid', gap: 12 }}>
      <h2 id={`mapa-${grupo.id}`} style={{ fontSize: 'var(--a2l-text-lg)', margin: 0 }}>
        {grupo.titulo}
      </h2>
      <ul
        style={{
          listStyle: 'none',
          margin: 0,
          padding: 0,
          display: 'grid',
          gap: 10,
          gridTemplateColumns: emBlocos ? 'repeat(auto-fill, minmax(140px, 1fr))' : '1fr',
        }}
      >
        {grupo.itens.map(h => (
          <Card
            as="li"
            key={h.codigo || h.nome}
            style={{
              background: fundo,
              padding: 16,
              display: 'flex',
              gap: 12,
              flexDirection: emBlocos ? 'column' : 'row',
              alignItems: emBlocos ? 'flex-start' : 'center',
            }}
          >
            <Icone size={22} aria-hidden="true" style={{ flex: 'none', color: cor }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 17, color: 'var(--a2l-ink-900)' }}>
                {h.nome}
              </div>
              {h.dica && <div style={{ color: 'var(--a2l-ink-700)' }}>{h.dica}</div>}
            </div>
          </Card>
        ))}
      </ul>
      {children}
    </section>
  )
}

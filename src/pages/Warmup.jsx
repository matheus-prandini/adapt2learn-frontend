// src/pages/Warmup.js
import React, { useState, useEffect } from 'react'
import { useLocation } from 'react-router'
import { LuBookOpen, LuCheck, LuSkipForward, LuLightbulb } from 'react-icons/lu'
import { toast } from 'react-toastify'
import { AppShell, Card, Button, Alert, Loader, PageHead, Badge } from '../components/ui'
import { useProfile } from '../auth/ProfileContext'
import { apiJson, jsonBody } from '../api/httpClient'
import { parametrosDoJogo, parametrosParaOJogo, urlDoJogo } from '../utils/urlDoJogo'
import { parametrosLidosDoJogo } from '../utils/sondaDoJogo'
import { numeroDaSessao } from '../utils/numeroDaSessao'
import { acoesDoAquecimento, enunciadoDoExemplo } from '../utils/acoesDoAquecimento'
import { trechosParaLer } from '../utils/leituraEmVozAlta'
import { useLeituraEmVozAlta, pararLeitura } from '../hooks/useLeituraEmVozAlta'
import BotaoOuvir from '../components/BotaoOuvir'

export default function Warmup() {
  const { profile } = useProfile()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [example, setExample] = useState(null)
  const [error, setError] = useState('')
  const [falhouAoGravar, setFalhouAoGravar] = useState(false)
  const { search } = useLocation()
  const leitura = useLeituraEmVozAlta(Boolean(profile))

  // parâmetros da URL
  const params = new URLSearchParams(search)
  const discipline = params.get('discipline') || ''
  const subarea = params.get('subarea') || ''
  const sessionNumber = params.get('session_number') || ''
  const gameId = params.get('game_id') || ''
  const gamePath = params.get('game_path') || ''
  // null quando a URL não traz uma sessão válida: o aquecimento não é gravado
  // numa sessão que não existe (#88). Jogar continua possível pelo botão de pular.
  const sessao = numeroDaSessao(sessionNumber)

  // Redireciona para o jogo (bundle externo — navegação completa, não SPA)
  // O manifesto da versão diz se o jogo lê o user_id (ADR 0016, front #204);
  // na dúvida, vão os seis parâmetros.
  const redirectToGame = async () => {
    if (!profile) return
    const parametrosLidos = await parametrosLidosDoJogo(gamePath)
    const url = urlDoJogo(
      gamePath,
      parametrosParaOJogo(
        parametrosDoJogo({
          user_id: profile.uid,
          school_id: profile.school_id,
          game_id: gameId,
          discipline,
          subarea,
          session_number: sessionNumber,
        }),
        parametrosLidos
      )
    )
    if (!url) {
      toast.error('Não foi possível abrir o jogo. Volte e escolha o jogo de novo.')
      return
    }
    pararLeitura()
    window.location.href = url
  }

  useEffect(() => {
    let cancelled = false
    if (sessao === null) {
      setError('Não identificamos a sua sessão, então o aquecimento não pode ser salvo.')
      setLoading(false)
      return undefined
    }
    ;(async () => {
      try {
        const qs = new URLSearchParams({ discipline, subarea, session_number: sessionNumber })
        const ex = await apiJson(
          `/warmup_example?${qs}`,
          undefined,
          'Não foi possível carregar o aquecimento.'
        )
        if (!cancelled) setExample(ex)
      } catch (err) {
        console.error(err)
        if (!cancelled) setError('Não foi possível carregar o aquecimento.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [discipline, subarea, sessionNumber, sessao])

  if (loading) return <Loader label="Preparando seu aquecimento…" />

  const enunciado = enunciadoDoExemplo(example)
  const acoes = acoesDoAquecimento({
    erroAoCarregar: error,
    falhouAoGravar,
    semEnunciado: !enunciado,
  })

  const onFinish = async () => {
    if (!example || !enunciado || !profile || sessao === null) return
    setSaving(true)
    try {
      await apiJson(
        '/warmup_responses',
        {
          method: 'POST',
          ...jsonBody([
            {
              example_id: example.example_id,
              session_number: sessao,
              messages: [
                { role: 'system', content: '' },
                { role: 'user', content: example.question },
                { role: 'assistant', content: '' },
              ],
            },
          ]),
        },
        'Erro ao salvar aquecimento.'
      )
      await redirectToGame()
    } catch (err) {
      console.error(err)
      setFalhouAoGravar(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <AppShell width="md" back={-1}>
      <PageHead
        className="a2l-anim-in"
        eyebrow={
          <>
            <LuBookOpen size={13} /> Antes de jogar
          </>
        }
        title="Aquecimento"
        subtitle="Leia com calma. Pensar no exemplo antes de começar ajuda a fixar o raciocínio."
      />

      {!acoes.podeConcluir ? (
        <div className="a2l-stack a2l-anim-in" style={{ gap: 16 }}>
          <Alert tone={error ? 'error' : 'info'}>{acoes.aviso}</Alert>
          <Button variant="secondary" icon={<LuSkipForward size={17} />} onClick={redirectToGame}>
            Pular aquecimento e jogar
          </Button>
        </div>
      ) : (
        <div className="a2l-stack a2l-anim-in a2l-delay-1" style={{ gap: 20 }}>
          <Card hero>
            <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
              <span className="a2l-icon-chip a2l-icon-chip--sun">
                <LuLightbulb size={20} />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                  {discipline && <Badge tone="brand">{discipline}</Badge>}
                  {subarea && <Badge tone="mint">{subarea}</Badge>}
                </div>
                <p
                  style={{
                    fontFamily: 'var(--a2l-font-display)',
                    fontSize: 'var(--a2l-text-lg)',
                    lineHeight: 1.6,
                    color: 'var(--a2l-ink-900)',
                    fontWeight: 600,
                  }}
                >
                  {example.question}
                </p>
                {leitura.visivel && (
                  <BotaoOuvir
                    trechos={trechosParaLer(enunciado)}
                    voz={leitura.voz}
                    style={{ marginTop: 14 }}
                  />
                )}
              </div>
            </div>
          </Card>

          <Button
            size="lg"
            variant="accent"
            icon={<LuCheck size={18} />}
            onClick={onFinish}
            loading={saving}
            disabled={saving}
          >
            {saving ? 'Salvando…' : falhouAoGravar ? 'Tentar salvar de novo' : 'Concluir e jogar'}
          </Button>

          {acoes.podePular && (
            <>
              <Alert tone="warning">{acoes.aviso}</Alert>
              <Button
                variant="secondary"
                icon={<LuSkipForward size={17} />}
                onClick={redirectToGame}
                disabled={saving}
              >
                Pular aquecimento e jogar
              </Button>
            </>
          )}
        </div>
      )}
    </AppShell>
  )
}

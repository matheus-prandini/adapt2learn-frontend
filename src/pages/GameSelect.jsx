// src/pages/GameSelect.js
import React, { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router'
import { LuGamepad2, LuPlay, LuRepeat, LuTarget, LuInbox } from 'react-icons/lu'
import { toast } from 'react-toastify'
import { apiJson, jsonBody } from '../api/httpClient'
import { logPlatformEvent } from '../api/events'
import { listGamesWithIcons } from '../api/games'
import { aberturaDoJogo, caminhoParaAbrir } from '../utils/urlDoJogo'
import { parametrosLidosDoJogo, pastaDoJogoResponde } from '../utils/sondaDoJogo'
import { useProfile } from '../auth/ProfileContext'
import { listWordChallengesForSchool } from '../api/wordChallengesApi'
import { lerOfertaDaEscola } from '../api/ofertaDaEscolaApi'
import { apoioDaEscolha } from '../utils/errosDaEscolha'
import { orientacaoSemEscola } from '../utils/entradaNaTurma'
import EntrarNaTurma from '../components/EntrarNaTurma'
import {
  buildContentCatalog,
  getGameId,
  opcoesDaOferta,
  SEM_RESTRICAO,
} from '../utils/contentOptions'
import {
  AppShell,
  Card,
  Button,
  Field,
  Alert,
  Loader,
  PageHead,
  EmptyState,
} from '../components/ui'

export default function GameSelect() {
  const { profile, refresh } = useProfile()
  const schoolId = profile?.school_id
  const [docsList, setDocsList] = useState([])
  const [gamesList, setGamesList] = useState([])
  const [selectedGame, setSelectedGame] = useState(null)
  const [wordChallengesList, setWordChallengesList] = useState([])
  const [oferta, setOferta] = useState(SEM_RESTRICAO)
  const [optionsError, setOptionsError] = useState('')
  const [discipline, setDiscipline] = useState('')
  const [subarea, setSubarea] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadingSession, setLoadingSession] = useState(false)
  // #140: o erro só aparece depois de o aluno agir (sair de um campo vazio
  // ou tentar iniciar), nunca na abertura.
  const [tocados, setTocados] = useState({ disciplina: false, subarea: false })
  const [tentouIniciar, setTentouIniciar] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  const selectedGameId = selectedGame ? getGameId(selectedGame) : ''

  useEffect(() => {
    if (!schoolId) {
      // Sem escola não há o que buscar — mas o Loader não pode ficar para sempre.
      setLoading(false)
      return undefined
    }
    let cancelled = false
    // A escola pode chegar depois (aluno sem escola que entrou pelo código, #136):
    // o Loader volta enquanto a grade carrega, em vez de uma lista vazia.
    setLoading(true)
    setError('')
    ;(async () => {
      try {
        // Quatro chamadas independentes: em paralelo, não em fila. A oferta
        // nunca rejeita (sem a rota, segue sem restrição).
        const [docs, games, wordItems, ofertaDaEscola] = await Promise.all([
          apiJson(`/documents/school/${schoolId}`, undefined, 'Falha ao carregar documentos'),
          listGamesWithIcons(),
          listWordChallengesForSchool(schoolId).catch(wordErr => {
            console.error(wordErr)
            if (!cancelled)
              setOptionsError('Não foi possível carregar opções de desafios de palavras.')
            return []
          }),
          lerOfertaDaEscola(),
        ])
        if (cancelled) return
        setOferta(ofertaDaEscola)
        setDocsList(docs)
        setGamesList(games)
        setWordChallengesList(wordItems)
      } catch (err) {
        console.error(err)
        if (!cancelled) setError(err.message)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [schoolId])

  const contentCatalog = useMemo(
    () => buildContentCatalog(docsList, wordChallengesList),
    [docsList, wordChallengesList]
  )

  // A oferta da escola (adapt2learn#291) corta disciplinas e subáreas. Os
  // documentos já chegam filtrados do backend; o banco de palavras não, e é
  // por isso que o corte é feito aqui no catálogo inteiro.
  const { disciplinas: disciplineOptions, subareas: subareaOptions } = useMemo(
    () => opcoesDaOferta(contentCatalog, oferta, discipline),
    [contentCatalog, oferta, discipline]
  )

  // Com uma única opção disponível, pré-seleciona — menos chance de o aluno
  // escolher errado (ou não escolher) durante a aplicação.
  useEffect(() => {
    if (!discipline && disciplineOptions.length === 1) {
      setDiscipline(disciplineOptions[0])
      setSubarea('')
    }
  }, [discipline, disciplineOptions])

  useEffect(() => {
    if (discipline && !subarea && subareaOptions.length === 1) {
      setSubarea(subareaOptions[0])
    }
  }, [discipline, subarea, subareaOptions])

  if (loading) return <Loader label="Carregando os jogos…" />
  const semEscola = orientacaoSemEscola(profile)
  if (semEscola?.tipo === 'codigo') {
    // #136: o código da turma define a escola. Aceito o código, o perfil é
    // recarregado, o school_id chega e a grade de jogos carrega aqui mesmo.
    return (
      <AppShell width="md" back="/">
        <PageHead title="Escolha um jogo" />
        <EntrarNaTurma aoEntrar={refresh} explicacao={semEscola.texto} focarAoAbrir />
      </AppShell>
    )
  }
  if (semEscola) {
    // #220 (AL2): quem não é aluno não entra por código; o texto diz o caminho real.
    return (
      <AppShell width="md" back="/">
        <Alert tone="info">{semEscola.texto}</Alert>
      </AppShell>
    )
  }
  if (error) {
    return (
      <AppShell width="md" back="/">
        <Alert tone="error">{error}</Alert>
      </AppShell>
    )
  }

  async function createSession(gameId) {
    const { session_number } = await apiJson(
      '/sessions',
      {
        method: 'POST',
        ...jsonBody({ game_id: gameId, discipline, subarea }),
      },
      'Não foi possível criar a sessão.'
    )
    return session_number
  }

  const onStart = async () => {
    if (selectedGame?.has_options && (!discipline || !subarea)) {
      setTentouIniciar(true)
      return
    }
    setLoadingSession(true)
    // Escolhe o caminho antes de criar a sessão, para não deixar sessão órfã: a
    // versão da escola (`caminho`) quando está publicada, senão o apelido.
    const caminhoDoJogo = await caminhoParaAbrir(selectedGame, pastaDoJogoResponde)
    if (!caminhoDoJogo) {
      setLoadingSession(false)
      toast.error('Este jogo está com o endereço inválido. Fale com o professor.')
      return
    }
    try {
      const sessionNumber = await createSession(selectedGameId)

      logPlatformEvent(
        'game_start',
        { discipline, subarea, session_number: sessionNumber },
        { game_id: selectedGameId }
      )

      const comAquecimento = selectedGame.has_warmup && profile.group !== 'grupo3'
      // Sem aquecimento, o manifesto da versão diz se o jogo lê o user_id
      // (ADR 0016); com aquecimento, a tela /warmup faz a mesma leitura.
      const parametrosLidos = comAquecimento ? null : await parametrosLidosDoJogo(caminhoDoJogo)
      const abertura = aberturaDoJogo({
        caminho: caminhoDoJogo,
        comAquecimento,
        parametrosLidos,
        parametros: {
          user_id: profile.uid,
          school_id: profile.school_id,
          game_id: selectedGameId,
          discipline,
          subarea,
          session_number: sessionNumber,
        },
      })

      if (abertura.para === 'aquecimento') {
        navigate(abertura.url)
      } else if (abertura.url) {
        window.location.href = abertura.url
      } else {
        toast.error('Não foi possível abrir o jogo. Escolha o jogo de novo.')
      }
    } catch (err) {
      console.error(err)
      toast.error('Erro ao iniciar sessão: ' + err.message)
    } finally {
      setLoadingSession(false)
    }
  }

  const onGameSelect = g => {
    setSelectedGame(g)
    setDiscipline('')
    setSubarea('')
    setOptionsError('')
  }

  const handleDisciplineChange = value => {
    setDiscipline(value)
    setSubarea('')
    // Subárea nova começa sem erro: o aluno ainda não teve chance de escolher.
    setTocados(t => ({ ...t, subarea: false }))
  }

  const trocarJogo = () => {
    setSelectedGame(null)
    setTocados({ disciplina: false, subarea: false })
    setTentouIniciar(false)
  }

  const missingOptions = selectedGame?.has_options && (!discipline || !subarea)
  const apoio = apoioDaEscolha({ disciplina: discipline, subarea, tocados, tentouIniciar })

  return (
    <AppShell width="lg" back="/" backLabel="Painel">
      {!selectedGame ? (
        <>
          <PageHead
            className="a2l-anim-in"
            eyebrow={
              <>
                <LuGamepad2 size={13} /> Biblioteca
              </>
            }
            title="Escolha um jogo"
            subtitle="Cada jogo trabalha habilidades diferentes. Toque em um para começar."
          />

          {gamesList.length === 0 ? (
            <Card>
              <EmptyState
                icon={<LuInbox size={24} />}
                title="Nenhum jogo disponível"
                description="Peça ao seu professor para liberar jogos para a sua escola."
              />
            </Card>
          ) : (
            <div className="a2l-grid a2l-grid--cards a2l-anim-in a2l-delay-1">
              {gamesList.map(game => (
                <Card
                  key={getGameId(game)}
                  interactive
                  onClick={() => onGameSelect(game)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && onGameSelect(game)}
                  style={{ textAlign: 'center', padding: 20 }}
                >
                  <div
                    style={{
                      height: 96,
                      display: 'grid',
                      placeItems: 'center',
                      borderRadius: 'var(--a2l-radius-md)',
                      background:
                        'linear-gradient(160deg, var(--a2l-brand-50), var(--a2l-mint-50))',
                      marginBottom: 14,
                    }}
                  >
                    {game.iconUrl ? (
                      <img
                        src={game.iconUrl}
                        alt=""
                        style={{ width: 72, height: 72, objectFit: 'contain' }}
                      />
                    ) : (
                      <LuGamepad2 size={34} style={{ color: 'var(--a2l-brand-400)' }} />
                    )}
                  </div>
                  <div
                    style={{
                      fontFamily: 'var(--a2l-font-display)',
                      fontWeight: 700,
                      color: 'var(--a2l-ink-900)',
                    }}
                  >
                    {game.name}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      ) : (
        <div style={{ maxWidth: 620, margin: '0 auto' }}>
          <PageHead
            className="a2l-anim-in"
            eyebrow={
              <>
                <LuTarget size={13} /> Preparar sessão
              </>
            }
            title={selectedGame.name}
            subtitle={
              selectedGame.has_options
                ? 'Escolha o conteúdo que você quer praticar agora.'
                : 'Tudo pronto — é só começar.'
            }
            action={
              <Button variant="ghost" size="sm" icon={<LuRepeat size={15} />} onClick={trocarJogo}>
                Trocar jogo
              </Button>
            }
          />

          <Card hero className="a2l-anim-in a2l-delay-1">
            {selectedGame.has_options && (
              <div className="a2l-stack" style={{ gap: 18, marginBottom: 22 }}>
                {optionsError && <Alert tone="warning">{optionsError}</Alert>}

                <div className="a2l-grid a2l-grid--2">
                  <Field
                    label="Disciplina"
                    required
                    error={apoio.disciplina.erro}
                    hint={apoio.disciplina.ajuda}
                    anunciarErro
                  >
                    <select
                      value={discipline}
                      onChange={e => handleDisciplineChange(e.target.value)}
                      onBlur={() => setTocados(t => ({ ...t, disciplina: true }))}
                      disabled={loading}
                      required
                    >
                      <option value="">Selecione…</option>
                      {disciplineOptions.map(d => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field
                    label="Subárea"
                    required
                    error={apoio.subarea.erro}
                    hint={apoio.subarea.ajuda}
                    anunciarErro
                  >
                    <select
                      value={subarea}
                      onChange={e => setSubarea(e.target.value)}
                      onBlur={() => setTocados(t => ({ ...t, subarea: true }))}
                      disabled={!discipline || loading}
                      required
                    >
                      <option value="">
                        {discipline
                          ? subareaOptions.length > 0
                            ? 'Selecione…'
                            : 'Nenhuma subárea cadastrada'
                          : 'Escolha a disciplina primeiro'}
                      </option>
                      {subareaOptions.map(s => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>

                {!loading && disciplineOptions.length === 0 && (
                  <Alert tone="warning">
                    Nenhum conteúdo cadastrado para esta escola. Peça ao professor para enviar
                    documentos ou criar desafios de palavras.
                  </Alert>
                )}
                {!loading && discipline && subareaOptions.length === 0 && (
                  <Alert tone="warning">
                    Não há subáreas cadastradas para &quot;{discipline}&quot;.
                  </Alert>
                )}
              </div>
            )}

            <Button
              size="lg"
              block
              variant="accent"
              icon={<LuPlay size={18} />}
              onClick={onStart}
              loading={loadingSession}
              disabled={loadingSession || loading || missingOptions}
            >
              {loadingSession ? 'Preparando…' : 'Iniciar jogo'}
            </Button>
          </Card>
        </div>
      )}
    </AppShell>
  )
}

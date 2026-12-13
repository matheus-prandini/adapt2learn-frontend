import React, { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router'
import { LuFolderOpen, LuType, LuPencilRuler } from 'react-icons/lu'
import { apiJson } from '../api/httpClient'
import { useProfile } from '../auth/ProfileContext'
import { orientacaoSemEscola } from '../utils/entradaNaTurma'
import { listWordChallengesForSchool } from '../api/wordChallengesApi'
import { buildContentCatalog, grafiaDoCatalogo } from '../utils/contentOptions'
import { lerItensDoJogoPorTipo } from '../api/itensPorTipoApi'
import { avisoDosItensForaDoTipo } from '../utils/itensForaDoTipo'
import DocumentsSection from './teacher/DocumentsSection'
import WordChallengesSection from './teacher/WordChallengesSection'
import ContentContextFields from './teacher/ContentContextFields'
import CartoesDaRevisaoDoGrafo from './teacher/CartoesDaRevisaoDoGrafo'
import CartoesDoGrafoDaEscola from './teacher/CartoesDoGrafoDaEscola'
import { recursoLigado } from '../utils/recursos'
import { AppShell, Card, Loader, PageHead, Tabs, Alert } from '../components/ui'

const TABS = [
  { id: 'documents', label: 'Documentos', icon: <LuFolderOpen size={16} /> },
  { id: 'words', label: 'Desafios de palavras', icon: <LuType size={16} /> },
]

export default function TeacherCreation() {
  // Papel já validado pelo PrivateRoute roles={TEACHER_ROLES}.
  const { profile } = useProfile()
  const schoolId = profile?.school_id
  const [games, setGames] = useState([])
  const [docsList, setDocsList] = useState([])
  const [wordChallengesList, setWordChallengesList] = useState([])
  const [loadingContentOptions, setLoadingContentOptions] = useState(false)
  const [gameId, setGameId] = useState('')
  const [discipline, setDiscipline] = useState('')
  const [subarea, setSubarea] = useState('')
  const [subareaIsCustom, setSubareaIsCustom] = useState(false)
  const [disciplineIsCustom, setDisciplineIsCustom] = useState(false)
  const [activeTab, setActiveTab] = useState('documents')
  const [loading, setLoading] = useState(true)
  const [avisoDoTipo, setAvisoDoTipo] = useState(null)
  const [rodadaDoCatalogo, setRodadaDoCatalogo] = useState(0)
  const navigate = useNavigate()

  useEffect(() => {
    if (!schoolId) {
      setLoading(false)
      return undefined
    }
    let cancelled = false
    ;(async () => {
      try {
        const [gamesList, docs] = await Promise.all([
          apiJson('/games', undefined, 'Não foi possível carregar jogos.'),
          apiJson(
            `/documents/school/${schoolId}`,
            undefined,
            'Não foi possível carregar documentos.'
          ),
        ])
        if (cancelled) return
        setGames(gamesList)
        if (gamesList.length === 1) setGameId(gamesList[0].id)
        setDocsList(docs)

        try {
          const wordItems = await listWordChallengesForSchool(schoolId)
          if (!cancelled) setWordChallengesList(wordItems)
        } catch (wordErr) {
          console.error(wordErr)
        }
      } catch (err) {
        console.error(err)
        if (!cancelled) navigate('/')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [schoolId, navigate])

  const refreshContentCatalog = useCallback(async () => {
    if (!schoolId) return

    setLoadingContentOptions(true)
    try {
      const [docs, wordItems] = await Promise.all([
        apiJson(
          `/documents/school/${schoolId}`,
          undefined,
          'Não foi possível carregar documentos.'
        ),
        listWordChallengesForSchool(schoolId),
      ])
      setDocsList(docs)
      setWordChallengesList(wordItems)
    } catch (err) {
      console.error(err)
    } finally {
      setLoadingContentOptions(false)
      setRodadaDoCatalogo(n => n + 1)
    }
  }, [schoolId])

  const contentCatalog = buildContentCatalog(docsList, wordChallengesList)
  const disciplineOptions = contentCatalog.disciplines
  // Disciplina e subárea digitadas (escola nova ou "+ Nova…") seguem a grafia
  // do catálogo quando a chave já existe: "matematica" vira "Matemática" (#86).
  const disciplinaEfetiva = grafiaDoCatalogo(discipline, disciplineOptions)
  const subareaOptions = contentCatalog.getSubareas(disciplinaEfetiva)
  const subareaEfetiva = grafiaDoCatalogo(subarea, subareaOptions)

  // Quantos itens da subárea o jogo não desenha pelo tipo de alternativa
  // (#184). Espera a digitação parar e recomeça quando o catálogo recarrega
  // (documento novo muda a conta). Sem contagem, sem aviso.
  useEffect(() => {
    setAvisoDoTipo(null)
    if (!gameId || !disciplinaEfetiva || !subareaEfetiva) return undefined
    let vivo = true
    const espera = setTimeout(async () => {
      const contagem = await lerItensDoJogoPorTipo(gameId, {
        discipline: disciplinaEfetiva,
        subarea: subareaEfetiva,
      })
      if (vivo) setAvisoDoTipo(avisoDosItensForaDoTipo(contagem))
    }, 400)
    return () => {
      vivo = false
      clearTimeout(espera)
    }
  }, [gameId, disciplinaEfetiva, subareaEfetiva, rodadaDoCatalogo])

  const handleGameChange = newGameId => {
    setGameId(newGameId)
    setDiscipline('')
    setSubarea('')
    setSubareaIsCustom(false)
    setDisciplineIsCustom(false)
  }

  const handleDisciplineChange = value => {
    setDiscipline(value)
    setSubarea('')
    setSubareaIsCustom(false)
  }

  if (loading) {
    return <Loader label="Carregando a área do professor…" />
  }

  const semEscola = orientacaoSemEscola(profile)
  if (semEscola) {
    // #220 (AL2): o texto diz o caminho real (convite ou aprovação da coordenação).
    return (
      <AppShell width="md" back="/">
        <Alert tone="info">{semEscola.texto}</Alert>
      </AppShell>
    )
  }

  return (
    <AppShell width="xl" back="/" backLabel="Painel">
      <PageHead
        className="a2l-anim-in"
        eyebrow={
          <>
            <LuPencilRuler size={13} /> Área do professor
          </>
        }
        title="Área de criação"
        subtitle="Cadastre conteúdo para os jogos: documentos com questões de matemática ou desafios de palavra + imagem."
      />

      {recursoLigado('revisao_grafo_bncc', profile) && (
        <CartoesDaRevisaoDoGrafo style={{ marginBottom: 16 }} />
      )}
      {recursoLigado('grafo_bncc_escola', profile) && (
        <CartoesDoGrafoDaEscola style={{ marginBottom: 16 }} />
      )}

      <div className="a2l-anim-in a2l-delay-1">
        <ContentContextFields
          games={games}
          gameId={gameId}
          onGameChange={handleGameChange}
          discipline={discipline}
          onDisciplineChange={handleDisciplineChange}
          disciplineIsCustom={disciplineIsCustom}
          onDisciplineCustomModeChange={setDisciplineIsCustom}
          subarea={subarea}
          onSubareaChange={setSubarea}
          subareaIsCustom={subareaIsCustom}
          onSubareaCustomModeChange={setSubareaIsCustom}
          disciplineOptions={disciplineOptions}
          subareaOptions={subareaOptions}
          loadingOptions={loadingContentOptions}
          avisoDoTipo={avisoDoTipo}
        />
      </div>

      <Card flush className="a2l-anim-in a2l-delay-2">
        <Tabs items={TABS} value={activeTab} onChange={setActiveTab} />
        <div style={{ padding: 24 }}>
          {activeTab === 'documents' && (
            <DocumentsSection
              discipline={disciplinaEfetiva}
              subarea={subareaEfetiva}
              onContentChanged={refreshContentCatalog}
            />
          )}
          {activeTab === 'words' && (
            <WordChallengesSection
              schoolId={schoolId}
              discipline={disciplinaEfetiva}
              subarea={subareaEfetiva}
              onContentChanged={refreshContentCatalog}
            />
          )}
        </div>
      </Card>
    </AppShell>
  )
}

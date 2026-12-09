import React, { useState, useEffect, useCallback } from 'react'
import { useParams } from 'react-router'
import { storage } from '../firebase'
import { apiJson, jsonBody } from '../api/httpClient'
import { pollAte } from '../utils/polling'
import {
  TIPOS_DE_ALTERNATIVA,
  alternarAlternativa,
  alternativasDoJogo,
  camposDaEdicao,
  problemaDasAlternativas,
  rotuloDasAlternativas,
} from '../utils/edicaoDoJogo'
import { getDownloadURL, ref as storageRef } from 'firebase/storage'
import axios from 'axios'
import { useDropzone } from 'react-dropzone'
import { toast } from 'react-toastify'
import { LuPackage, LuUpload, LuPencil, LuCheck, LuX, LuImage } from 'react-icons/lu'
import {
  Alert,
  AppShell,
  Card,
  Button,
  Badge,
  Loader,
  PageHead,
  ConfirmDialog,
} from '../components/ui'
import { useAcessoAoCatalogo } from '../auth/useAcessoAoCatalogo'

// Depois de um deploy, a tela espera a versão aparecer na lista e depois
// ficar ativa. O workflow de deploy pode falhar: cada espera tem prazo.
const DEPLOY_INTERVALO_MS = 5000
const DEPLOY_PRAZO_MS = 10 * 60 * 1000
const AVISO_PRAZO_DEPLOY =
  'O deploy não terminou no tempo esperado. Confira o histórico ou tente de novo.'

// Modal de confirmação para ativar versão
export default function GameDetails() {
  // Sem a marca platform_admin a tela é só leitura (adapt2learn#180).
  const catalogo = useAcessoAoCatalogo()
  const { id: gameId } = useParams()

  // Estado principal
  const [gameInfo, setGameInfo] = useState(null)
  const [iconUrl, setIconUrl] = useState(null)
  const [deploys, setDeploys] = useState([])
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)

  // Modo de edição
  const [isEditing, setIsEditing] = useState(false)
  const [editName, setEditName] = useState('')
  const [editHasOptions, setEditHasOptions] = useState(false)
  const [editHasWarmup, setEditHasWarmup] = useState(false)
  const [editAlternativas, setEditAlternativas] = useState(['numerica'])
  const [newIconFile, setNewIconFile] = useState(null)

  // Polling
  const [confirmingVersion, setConfirmingVersion] = useState(null)
  const [listPollVersion, setListPollVersion] = useState(null)
  const [gamePollVersion, setGamePollVersion] = useState(null)

  // Dropzone para .zip
  const { getRootProps, getInputProps, isDragActive, acceptedFiles } = useDropzone({
    accept: { 'application/zip': ['.zip'] },
    multiple: false,
    maxSize: 200 * 1024 * 1024,
    onDropRejected: errs => errs.forEach(e => toast.error(e.errors[0].message)),
  })
  const file = acceptedFiles[0] || null

  // Buscar meta do jogo
  // silencioso: o erro sobe para quem chama em vez de virar toast (o polling
  // avisa uma vez por sequência de falhas, não a cada tentativa).
  const fetchGame = useCallback(
    async ({ silencioso = false } = {}) => {
      try {
        const list = await apiJson('/games', undefined, 'Erro ao carregar jogo')
        const g = list.find(x => x.id === gameId)
        if (!g) throw new Error('Jogo não encontrado.')
        // Só o jogo: os campos da edição saem dele ao entrar na edição, não
        // aqui, senão o polling de ativação desfaz a digitação (#48).
        setGameInfo(g)
        return g
      } catch (err) {
        if (silencioso) throw err
        toast.error(err.message)
      }
    },
    [gameId]
  )

  // Buscar ícone
  useEffect(() => {
    if (gameInfo?.icon_url) {
      getDownloadURL(storageRef(storage, gameInfo.icon_url))
        .then(url => setIconUrl(url))
        .catch(() => {})
    }
  }, [gameInfo])

  // Buscar histórico de deploys
  const fetchDeploys = useCallback(
    async ({ silencioso = false } = {}) => {
      try {
        const data = await apiJson(`/games/${gameId}/deploys`, undefined, 'Erro ao buscar deploys')
        setDeploys(data)
        return data
      } catch (err) {
        if (silencioso) throw err
        toast.error(err.message)
        return []
      }
    },
    [gameId]
  )

  // Inicialização — o PrivateRoute já garantiu usuário autenticado.
  useEffect(() => {
    fetchGame()
    fetchDeploys()
  }, [fetchGame, fetchDeploys])

  // Poll: novo deploy adicionado. Cancelado no cleanup (sair da tela ou novo
  // deploy), com prazo, e com um aviso só por sequência de falhas.
  useEffect(() => {
    if (!listPollVersion) return
    const ctl = new AbortController()
    ;(async () => {
      const r = await pollAte({
        tentar: () => fetchDeploys({ silencioso: true }),
        pronto: data => data.some(d => d.version === listPollVersion),
        intervaloMs: DEPLOY_INTERVALO_MS,
        prazoMs: DEPLOY_PRAZO_MS,
        signal: ctl.signal,
        aoFalhar: err => toast.error(err.message),
      })
      if (r.fim === 'cancelado') return
      setListPollVersion(null)
      if (r.fim === 'pronto') {
        toast.success(`Deploy ${listPollVersion} adicionado!`)
        setGamePollVersion(listPollVersion)
      } else {
        toast.warn(AVISO_PRAZO_DEPLOY)
      }
    })()
    return () => ctl.abort()
  }, [listPollVersion, fetchDeploys])

  // Poll: ativação. Mesmas regras.
  useEffect(() => {
    if (!gamePollVersion) return
    const ctl = new AbortController()
    ;(async () => {
      const r = await pollAte({
        tentar: () => fetchGame({ silencioso: true }),
        pronto: g => g?.active_version === gamePollVersion,
        intervaloMs: DEPLOY_INTERVALO_MS,
        prazoMs: DEPLOY_PRAZO_MS,
        signal: ctl.signal,
        aoFalhar: err => toast.error(err.message),
      })
      if (r.fim === 'cancelado') return
      setGamePollVersion(null)
      if (r.fim === 'pronto') toast.success(`Versão ${gamePollVersion} ativa!`)
      else toast.warn(AVISO_PRAZO_DEPLOY)
    })()
    return () => ctl.abort()
  }, [gamePollVersion, fetchGame])

  // Novo deploy
  const handleDeploy = async () => {
    if (!file) return toast.warn('Selecione um .zip válido.')
    setLoading(true)
    setUploadProgress(0)
    try {
      const { upload_url, version } = await apiJson(
        `/games/${gameId}/deploys/upload-url?filename=${encodeURIComponent(file.name)}`,
        undefined,
        'Não foi possível obter URL de upload'
      )
      await axios.put(upload_url, file, {
        headers: { 'Content-Type': 'application/zip' },
        onUploadProgress: evt => setUploadProgress(Math.round((evt.loaded * 100) / evt.total)),
      })
      await apiJson(
        `/games/${gameId}/deploys/register`,
        {
          method: 'POST',
          ...jsonBody({ version, download_url: upload_url, notes }),
        },
        'Falha ao registrar deploy'
      )
      toast.info('Deploy registrado!')
      setListPollVersion(version)
      setNotes('')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setLoading(false)
      setUploadProgress(0)
    }
  }

  // Ativar manual
  const confirmActivate = v => setConfirmingVersion(v)
  const onConfirmActivate = async () => {
    const version = confirmingVersion
    setConfirmingVersion(null)
    try {
      await apiJson(`/games/${gameId}/activate/${version}`, { method: 'POST' }, 'Falha ao ativar')
      setGameInfo(p => ({ ...p, active_version: version }))
      toast.info(`Versão ${version} ativada.`)
    } catch (err) {
      toast.error(err.message)
    }
  }

  // Edição de infos
  const handleEditToggle = () => {
    if (!isEditing) {
      const campos = camposDaEdicao(gameInfo)
      setEditName(campos.name)
      setEditHasOptions(campos.hasOptions)
      setEditHasWarmup(campos.hasWarmup)
      setEditAlternativas(campos.alternativasAceitas)
    }
    setIsEditing(!isEditing)
  }
  const problemaAlternativas = problemaDasAlternativas(editAlternativas)
  const handleSaveInfo = async () => {
    if (problemaAlternativas) return
    try {
      let iconPath = gameInfo.icon_url

      // Se tiver novo ícone, sobe pelo endpoint de upload
      if (newIconFile) {
        // 1) Pede URL de upload
        const {
          upload_url: iconUploadUrl,
          object_path,
          mime_type,
        } = await apiJson(
          `/games/${gameId}/icon/upload-url?filename=${encodeURIComponent(newIconFile.name)}`,
          undefined,
          'Erro ao obter URL do ícone'
        )

        // 2) Upload direto para o storage via PUT
        await axios.put(iconUploadUrl, newIconFile, {
          headers: { 'Content-Type': mime_type },
          onUploadProgress: evt => setUploadProgress(Math.round((evt.loaded * 100) / evt.total)),
        })

        iconPath = object_path
      }

      // Atualiza os outros campos
      await apiJson(
        `/games/${gameId}`,
        {
          method: 'PATCH',
          ...jsonBody({
            name: editName,
            has_options: editHasOptions,
            has_warmup: editHasWarmup,
            alternativas_aceitas: editAlternativas,
            icon_url: iconPath,
          }),
        },
        'Falha ao salvar informações'
      )
      toast.success('Informações atualizadas')
      setIsEditing(false)
      setNewIconFile(null)
      await fetchGame()
    } catch (e) {
      toast.error(e.message)
    }
  }

  if (gameInfo === null) {
    return <Loader />
  }

  return (
    <AppShell width="lg" back={-1}>
      <ConfirmDialog
        open={!!confirmingVersion}
        title="Ativar versão"
        message={`A versão ${confirmingVersion} passará a ser servida aos alunos. Deseja continuar?`}
        confirmLabel="Ativar"
        onConfirm={onConfirmActivate}
        onCancel={() => setConfirmingVersion(null)}
      />

      <PageHead
        className="a2l-anim-in"
        eyebrow={
          <>
            <LuPackage size={13} /> Administração
          </>
        }
        title="Detalhes do jogo"
        subtitle="Informações, histórico de versões e publicação de novos builds."
      />

      {catalogo.aviso && (
        <Alert tone="info" className="a2l-anim-in" style={{ marginBottom: 20 }}>
          {catalogo.aviso}
        </Alert>
      )}

      {/* Informações do Jogo */}
      <Card hero className="a2l-anim-in a2l-delay-1" style={{ marginBottom: 20 }}>
        <h3 style={{ fontSize: 'var(--a2l-text-lg)', marginBottom: 18 }}>Informações do jogo</h3>
        {gameInfo ? (
          <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            {newIconFile ? (
              <img
                src={URL.createObjectURL(newIconFile)}
                alt="Pré-visualização do ícone"
                style={styles.icon}
              />
            ) : iconUrl ? (
              <img src={iconUrl} alt="Ícone do jogo" style={styles.icon} />
            ) : (
              <div style={styles.iconPlaceholder}>
                <LuImage size={24} />
              </div>
            )}

            <div style={{ flex: '1 1 260px', minWidth: 0 }}>
              {!isEditing ? (
                <dl style={styles.infoList}>
                  <div style={styles.infoRow}>
                    <dt style={styles.infoKey}>Nome</dt>
                    <dd style={styles.infoVal}>{gameInfo.name}</dd>
                  </div>
                  <div style={styles.infoRow}>
                    <dt style={styles.infoKey}>ID</dt>
                    <dd
                      style={{
                        ...styles.infoVal,
                        fontFamily: 'var(--a2l-font-mono)',
                        fontSize: 'var(--a2l-text-sm)',
                      }}
                    >
                      {gameId}
                    </dd>
                  </div>
                  <div style={styles.infoRow}>
                    <dt style={styles.infoKey}>Opções</dt>
                    <dd style={styles.infoVal}>
                      <Badge tone={gameInfo.has_options ? 'success' : 'neutral'}>
                        {gameInfo.has_options ? 'Sim' : 'Não'}
                      </Badge>
                    </dd>
                  </div>
                  <div style={styles.infoRow}>
                    <dt style={styles.infoKey}>Alternativas</dt>
                    <dd style={styles.infoVal}>
                      <Badge tone="neutral">
                        {rotuloDasAlternativas(alternativasDoJogo(gameInfo))}
                      </Badge>
                    </dd>
                  </div>
                  <div style={styles.infoRow}>
                    <dt style={styles.infoKey}>Aquecimento</dt>
                    <dd style={styles.infoVal}>
                      <Badge tone={gameInfo.has_warmup ? 'success' : 'neutral'}>
                        {gameInfo.has_warmup ? 'Sim' : 'Não'}
                      </Badge>
                    </dd>
                  </div>
                  <div style={styles.infoRow}>
                    <dt style={styles.infoKey}>Versão ativa</dt>
                    <dd style={styles.infoVal}>
                      <Badge tone={gameInfo.active_version ? 'brand' : 'neutral'}>
                        {gameInfo.active_version || 'Nenhuma'}
                      </Badge>
                    </dd>
                  </div>
                </dl>
              ) : (
                <div className="a2l-stack" style={{ gap: 14 }}>
                  <div className="a2l-field">
                    <span className="a2l-label">Nome</span>
                    <input
                      className="a2l-input"
                      value={editName}
                      onChange={e => setEditName(e.target.value)}
                    />
                  </div>
                  <label className="a2l-option" style={{ maxWidth: 320 }}>
                    <input
                      className="a2l-check"
                      type="checkbox"
                      checked={editHasOptions}
                      onChange={e => setEditHasOptions(e.target.checked)}
                    />
                    Precisa de opções
                  </label>
                  <fieldset
                    aria-invalid={problemaAlternativas ? true : undefined}
                    aria-describedby={
                      problemaAlternativas ? 'alternativas-erro' : 'alternativas-ajuda'
                    }
                    style={{ border: 'none', margin: 0, padding: 0, maxWidth: 420 }}
                  >
                    <legend className="a2l-label">Tipo de alternativa que o jogo desenha</legend>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 6 }}>
                      {TIPOS_DE_ALTERNATIVA.map(tipo => (
                        <label key={tipo.valor} className="a2l-option">
                          <input
                            className="a2l-check"
                            type="checkbox"
                            checked={editAlternativas.includes(tipo.valor)}
                            onChange={e =>
                              setEditAlternativas(
                                alternarAlternativa(editAlternativas, tipo.valor, e.target.checked)
                              )
                            }
                          />
                          {tipo.rotulo}
                        </label>
                      ))}
                    </div>
                    <p
                      id="alternativas-ajuda"
                      style={{
                        margin: '6px 0 0',
                        color: 'var(--a2l-ink-600)',
                        fontSize: 'var(--a2l-text-sm)',
                      }}
                    >
                      A plataforma só entrega ao jogo itens deste tipo. Marque texto só se o jogo
                      desenha alternativa com texto.
                    </p>
                    {problemaAlternativas && (
                      <p
                        id="alternativas-erro"
                        role="alert"
                        style={{
                          margin: '6px 0 0',
                          color: 'var(--a2l-alert-error-fg)',
                          fontSize: 'var(--a2l-text-sm)',
                        }}
                      >
                        {problemaAlternativas}
                      </p>
                    )}
                  </fieldset>
                  <label className="a2l-option" style={{ maxWidth: 320 }}>
                    <input
                      className="a2l-check"
                      type="checkbox"
                      checked={editHasWarmup}
                      onChange={e => setEditHasWarmup(e.target.checked)}
                    />
                    Possui aquecimento
                  </label>
                  <div className="a2l-field">
                    <span className="a2l-label">Ícone</span>
                    <input
                      className="a2l-file"
                      type="file"
                      accept="image/*"
                      onChange={e => setNewIconFile(e.target.files[0] || null)}
                    />
                  </div>
                </div>
              )}

              {catalogo.podeAlterar && (
                <div style={{ display: 'flex', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
                  <Button
                    onClick={isEditing ? handleSaveInfo : handleEditToggle}
                    disabled={isEditing && Boolean(problemaAlternativas)}
                    icon={isEditing ? <LuCheck size={16} /> : <LuPencil size={15} />}
                  >
                    {isEditing ? 'Salvar' : 'Editar'}
                  </Button>
                  {isEditing && (
                    <Button variant="secondary" icon={<LuX size={16} />} onClick={handleEditToggle}>
                      Cancelar
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <Loader label="Carregando informações…" />
        )}
      </Card>

      {/* Histórico de Deploys */}
      <Card className="a2l-anim-in a2l-delay-2" style={{ marginBottom: 20 }}>
        <h3 style={{ fontSize: 'var(--a2l-text-lg)', marginBottom: 16 }}>Histórico de deploys</h3>
        <div className="a2l-table-wrap">
          <table className="a2l-table">
            <thead>
              <tr>
                <th>Versão</th>
                <th>Data</th>
                <th>Quem</th>
                <th>Notas</th>
                <th>Ação</th>
              </tr>
            </thead>
            <tbody>
              {deploys.map(d => (
                <tr key={d.id}>
                  <td
                    style={{ fontFamily: 'var(--a2l-font-mono)', fontSize: 'var(--a2l-text-sm)' }}
                  >
                    {d.version}
                  </td>
                  <td>{new Date(d.deployed_at).toLocaleString('pt-BR')}</td>
                  <td>{d.deployed_by_name || d.deployed_by}</td>
                  <td>{d.notes || '–'}</td>
                  <td>
                    {gameInfo.active_version === d.version ? (
                      <Badge tone="success" icon={<LuCheck size={12} />}>
                        Ativa
                      </Badge>
                    ) : catalogo.podeAlterar ? (
                      <Button variant="soft" size="sm" onClick={() => confirmActivate(d.version)}>
                        Ativar
                      </Button>
                    ) : (
                      '–'
                    )}
                  </td>
                </tr>
              ))}
              {!deploys.length && (
                <tr>
                  <td
                    colSpan={5}
                    style={{ padding: 28, textAlign: 'center', color: 'var(--a2l-ink-400)' }}
                  >
                    Nenhum deploy encontrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Novo Deploy */}
      {catalogo.podeAlterar && (
        <Card className="a2l-anim-in a2l-delay-3">
          <h3 style={{ fontSize: 'var(--a2l-text-lg)', marginBottom: 16 }}>Novo deploy</h3>

          <div
            {...getRootProps()}
            className="a2l-dropzone"
            data-active={isDragActive || undefined}
            data-filled={file ? true : undefined}
          >
            <input {...getInputProps()} />
            <LuUpload size={20} />
            <span>
              {file
                ? `${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`
                : 'Arraste e solte seu .zip aqui, ou clique para selecionar'}
            </span>
          </div>

          {uploadProgress > 0 && (
            <div style={{ marginTop: 14 }}>
              <div className="a2l-progress">
                <div className="a2l-progress__bar" style={{ width: `${uploadProgress}%` }} />
              </div>
              <span className="a2l-hint" style={{ marginTop: 6, display: 'block' }}>
                Enviando… {uploadProgress}%
              </span>
            </div>
          )}

          <textarea
            className="a2l-input"
            placeholder="Notas sobre esta versão"
            disabled={loading}
            value={notes}
            onChange={e => setNotes(e.target.value)}
            style={{ marginTop: 16 }}
          />

          <Button
            onClick={handleDeploy}
            loading={loading}
            disabled={loading || !file}
            icon={<LuUpload size={17} />}
            style={{ marginTop: 16 }}
          >
            {loading ? 'Enviando…' : 'Fazer deploy'}
          </Button>
        </Card>
      )}
    </AppShell>
  )
}

const styles = {
  icon: {
    width: 76,
    height: 76,
    borderRadius: 'var(--a2l-radius-md)',
    objectFit: 'cover',
    border: '1px solid var(--a2l-line)',
    flex: 'none',
  },
  iconPlaceholder: {
    width: 76,
    height: 76,
    borderRadius: 'var(--a2l-radius-md)',
    background: 'var(--a2l-surface-2)',
    border: '1px solid var(--a2l-line)',
    display: 'grid',
    placeItems: 'center',
    color: 'var(--a2l-ink-400)',
    flex: 'none',
  },
  infoList: { margin: 0, display: 'flex', flexDirection: 'column', gap: 10 },
  infoRow: { display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' },
  infoKey: {
    minWidth: 120,
    fontFamily: 'var(--a2l-font-display)',
    fontWeight: 700,
    fontSize: 'var(--a2l-text-xs)',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    color: 'var(--a2l-ink-500)',
  },
  infoVal: { margin: 0, color: 'var(--a2l-ink-900)', fontWeight: 600 },
}

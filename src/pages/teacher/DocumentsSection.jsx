import React, { useState, useEffect, useRef, useCallback } from 'react'
import {
  LuUpload,
  LuFileText,
  LuSparkles,
  LuTrash2,
  LuInbox,
  LuRefreshCw,
  LuNetwork,
  LuGrid3X3,
  LuListChecks,
} from 'react-icons/lu'
import { useNavigate } from 'react-router'
import { toast } from 'react-toastify'
import { apiFetch, parseJsonOrThrow } from '../../api/httpClient'
import { pollAte } from '../../utils/polling'
import { listarExemplos as buscarExemplos } from '../../api/questoesDoDocumentoApi'
import { lerJogosDaEscola } from '../../api/versaoDosJogosApi'
import QuestaoGerada from './QuestaoGerada'
import MapaDeConceitos from './MapaDeConceitos'
import ContagemDeSilabas from './ContagemDeSilabas'
import { useProfile } from '../../auth/ProfileContext'
import { recursoLigado } from '../../utils/recursos'
import { mostraBotaoDaContagem, RECURSO_DA_CONTAGEM } from '../../utils/contagemDeSilabas'
import {
  linhaDaFalha,
  linhaDaIa,
  linhaDaInterrupcao,
  linhaDoGerador,
} from '../../utils/geradorDoDocumento'
import { enviarDocumento, lerIaDaEscola } from '../../api/iaDasQuestoesApi'
import { opcoesDoEnvio, rotuloDoAutoNoEnvio } from '../../utils/iaDasQuestoes'
import {
  Card,
  Button,
  Field,
  Alert,
  Badge,
  EmptyState,
  Loader,
  ConfirmDialog,
} from '../../components/ui'

const allowedExtensions = ['.txt', '.pdf']

// A geração de exemplos roda em segundo plano no backend (LLM) e leva mais
// que alguns segundos: a lista é consultada até aparecer exemplo novo.
const EXEMPLOS_INTERVALO_MS = 5000
const EXEMPLOS_PRAZO_MS = 3 * 60 * 1000

function isAllowedDocumentFile(f) {
  if (!f?.name) return false
  const lower = f.name.toLowerCase()
  return allowedExtensions.some(ext => lower.endsWith(ext))
}

export default function DocumentsSection({ discipline = '', subarea = '', onContentChanged }) {
  const [file, setFile] = useState(null)
  const [status, setStatus] = useState('')
  const [docs, setDocs] = useState([])
  const [examples, setExamples] = useState([])
  const [selectedDoc, setSelectedDoc] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadingEx, setLoadingEx] = useState(false)
  const [pendingDelete, setPendingDelete] = useState(null) // question_id aguardando confirmação
  const [deleting, setDeleting] = useState(false)
  const [pendingDeleteDoc, setPendingDeleteDoc] = useState(null) // documento aguardando confirmação
  const [deletingDoc, setDeletingDoc] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [gerandoEx, setGerandoEx] = useState(false)
  const [avisoEx, setAvisoEx] = useState('')
  const [mapaAberto, setMapaAberto] = useState(false)
  const navigate = useNavigate()
  // Escola com estudo (adapt2learn#537/#539): corrigir e ajustar ficam
  // desligados com a explicação. null = não se sabe (erro ou rota ausente):
  // os botões ficam ligados e o 409 do backend explica.
  const [comEstudo, setComEstudo] = useState(null)
  const { profile } = useProfile()
  // Contagem de sílabas (front #250): painel aberto, e oculto de vez quando o
  // backend diz recurso desligado ou escola com estudo.
  const [contagemAberta, setContagemAberta] = useState(false)
  const [contagemOculta, setContagemOculta] = useState(false)
  const ocultarContagem = useCallback(() => {
    setContagemOculta(true)
    setContagemAberta(false)
  }, [])

  // A IA deste documento (adapt2learn#849): só aparece se a plataforma deixou o
  // professor escolher. Sem resposta, o envio segue com a IA da escola.
  const [iaDaEscola, setIaDaEscola] = useState(null)
  const [iaEscolhida, setIaEscolhida] = useState('')

  // Trava de envio duplo: o ref barra o segundo clique antes do re-render.
  const enviandoRef = useRef(false)
  // Só a resposta do último documento clicado entra na tela.
  const ultimaCargaEx = useRef(0)
  // Geração de exemplos em andamento: { ctl, docId }.
  const geracaoEx = useRef(null)

  useEffect(() => () => geracaoEx.current?.ctl.abort(), [])

  useEffect(() => {
    let cancelado = false
    lerJogosDaEscola()
      .then(r => {
        if (!cancelado) setComEstudo(r?.comEstudo === true)
      })
      .catch(() => {})
    return () => {
      cancelado = true
    }
  }, [])

  useEffect(() => {
    let cancelado = false
    lerIaDaEscola()
      .then(r => {
        if (!cancelado) setIaDaEscola(r)
      })
      .catch(() => {})
    return () => {
      cancelado = true
    }
  }, [])

  const loadDocs = async () => {
    const res = await apiFetch('/documents')
    const data = await parseJsonOrThrow(res, 'Não foi possível carregar documentos.')
    setDocs(data)
  }

  useEffect(() => {
    ;(async () => {
      try {
        await loadDocs()
      } catch (err) {
        console.error(err)
        setStatus(err.message)
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  const handleFileChange = e => {
    const f = e.target.files?.[0]
    if (f && !isAllowedDocumentFile(f)) {
      setStatus('Use apenas arquivo .txt ou .pdf.')
      e.target.value = ''
      setFile(null)
      return
    }
    setFile(f || null)
    if (f) setStatus('')
  }

  const handleUpload = async e => {
    e.preventDefault()
    if (!file || !discipline || !subarea) return
    if (!isAllowedDocumentFile(file)) {
      setStatus('Use apenas arquivo .txt ou .pdf.')
      return
    }
    if (enviandoRef.current) return
    enviandoRef.current = true
    setEnviando(true)
    setStatus('Enviando...')
    try {
      const j = await enviarDocumento({ file, discipline, subarea, ia: iaEscolhida })
      setStatus(j.status || 'Upload completo!')
      await loadDocs()
      onContentChanged?.()
      setFile(null)
    } catch (err) {
      console.error(err)
      setStatus(err.message || 'Erro ao enviar')
    } finally {
      enviandoRef.current = false
      setEnviando(false)
    }
  }

  const loadExamples = async doc => {
    const carga = ++ultimaCargaEx.current
    // Trocar de documento encerra a espera pela geração do anterior.
    if (geracaoEx.current && geracaoEx.current.docId !== doc.id) {
      geracaoEx.current.ctl.abort()
      geracaoEx.current = null
      setGerandoEx(false)
      setAvisoEx('')
    }
    if (selectedDoc?.id !== doc.id) {
      setMapaAberto(false)
      setContagemAberta(false)
    }
    setSelectedDoc(doc)
    setExamples([])
    setLoadingEx(true)
    try {
      const lista = await buscarExemplos(doc.id)
      if (carga !== ultimaCargaEx.current) return
      setExamples(lista)
    } catch (err) {
      if (carga !== ultimaCargaEx.current) return
      console.error(err)
      setStatus(err.message)
    } finally {
      if (carga === ultimaCargaEx.current) setLoadingEx(false)
    }
  }

  const confirmDeleteExample = async () => {
    if (!selectedDoc || !pendingDelete) return
    const questionId = pendingDelete
    setDeleting(true)
    try {
      const res = await apiFetch(
        `/documents/${selectedDoc.id}/examples/${questionId}?phase=session`,
        { method: 'DELETE' }
      )
      if (res.status !== 204) throw new Error('Erro ao remover exemplo')
      setExamples(prev => prev.filter(e => e.id !== questionId))
      setPendingDelete(null)
      toast.success('Exemplo removido')
    } catch (err) {
      console.error(err)
      toast.error(err.message || 'Erro ao remover exemplo')
    } finally {
      setDeleting(false)
    }
  }

  // Só sai documento vazio, e quem decide isso é o backend: com questão
  // gerada ele responde 409 em vez de apagar.
  const confirmDeleteDocument = async () => {
    if (!pendingDeleteDoc) return
    const doc = pendingDeleteDoc
    setDeletingDoc(true)
    try {
      const res = await apiFetch(`/documents/${doc.id}`, { method: 'DELETE' })
      await parseJsonOrThrow(res, 'Erro ao excluir documento.')
      setDocs(prev => prev.filter(d => d.id !== doc.id))
      if (selectedDoc?.id === doc.id) {
        setSelectedDoc(null)
        setExamples([])
      }
      toast.success('Documento excluído')
      // As opções de disciplina/subárea são montadas a partir dos documentos.
      onContentChanged?.()
    } catch (err) {
      console.error(err)
      // A mensagem do 409 cita a collection; para o professor isso não diz nada.
      toast.error(
        err.status === 409
          ? 'Este documento já tem questões geradas. Remova as questões antes de excluí-lo.'
          : err.message || 'Erro ao excluir documento'
      )
    } finally {
      setDeletingDoc(false)
      setPendingDeleteDoc(null)
    }
  }

  const generateExamples = async () => {
    if (!selectedDoc || geracaoEx.current) return
    const doc = selectedDoc
    const antes = examples.length
    const ctl = new AbortController()
    geracaoEx.current = { ctl, docId: doc.id }
    setGerandoEx(true)
    setAvisoEx('Agendando geração de exemplos…')
    try {
      const res = await apiFetch('/examples', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          discipline: doc.discipline,
          subarea: doc.subarea,
          filename: doc.filename,
        }),
      })
      await parseJsonOrThrow(res, 'Erro ao agendar exemplos.')
      if (ctl.signal.aborted) return
      setAvisoEx('Gerando exemplos… a lista atualiza sozinha quando ficarem prontos.')

      const r = await pollAte({
        tentar: () => buscarExemplos(doc.id),
        pronto: lista => lista.length > antes,
        intervaloMs: EXEMPLOS_INTERVALO_MS,
        prazoMs: EXEMPLOS_PRAZO_MS,
        signal: ctl.signal,
        aoFalhar: err => setAvisoEx(err.message || 'Erro ao consultar exemplos.'),
      })
      if (r.fim === 'cancelado') return
      if (r.ultimo) setExamples(r.ultimo)
      setAvisoEx(
        r.fim === 'pronto'
          ? ''
          : 'A geração ainda não terminou. Abra o documento de novo em alguns minutos.'
      )
    } catch (err) {
      if (ctl.signal.aborted) return
      console.error(err)
      setAvisoEx(err.message || 'Erro ao agendar exemplos')
    } finally {
      if (geracaoEx.current?.ctl === ctl) {
        geracaoEx.current = null
        setGerandoEx(false)
      }
    }
  }

  if (loading) return <Loader label="Carregando documentos…" />

  const contextReady = discipline && subarea
  const iasDoEnvio = opcoesDoEnvio(iaDaEscola)
  const comContagem =
    !!selectedDoc &&
    !contagemOculta &&
    mostraBotaoDaContagem({
      recursoLigado: recursoLigado(RECURSO_DA_CONTAGEM, profile),
      comEstudo,
      disciplina: selectedDoc.discipline,
    })

  const recarregarExemplos = async () => {
    if (!selectedDoc) return
    // Trocar de documento no meio descarta esta resposta (mesmo guarda de loadExamples).
    const carga = ultimaCargaEx.current
    try {
      const lista = await buscarExemplos(selectedDoc.id)
      if (carga === ultimaCargaEx.current) setExamples(lista)
    } catch (err) {
      console.error(err)
    }
  }

  return (
    <div className="a2l-stack" style={{ gap: 32 }}>
      <section>
        <h3 style={{ fontSize: 'var(--a2l-text-lg)', marginBottom: 6 }}>Enviar documento</h3>
        <p className="a2l-hint" style={{ marginBottom: 16 }}>
          Envie PDF ou TXT para gerar questões de matemática. O processamento acontece em segundo
          plano.
        </p>

        <Card quiet as="form" onSubmit={handleUpload} style={{ padding: 20 }}>
          {contextReady ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
                marginBottom: 16,
              }}
            >
              <span className="a2l-eyebrow-sm">Enviando para</span>
              <Badge tone="brand">{discipline}</Badge>
              <Badge tone="mint">{subarea}</Badge>
            </div>
          ) : (
            <Alert tone="warning" style={{ marginBottom: 16 }}>
              Selecione disciplina e subárea no contexto acima antes de enviar.
            </Alert>
          )}

          <Field label="Arquivo (.txt ou .pdf)" required>
            <input
              type="file"
              accept=".txt,.pdf,text/plain,application/pdf"
              onChange={handleFileChange}
              required
              className="a2l-file"
            />
          </Field>

          {iasDoEnvio.length > 0 && (
            <Field
              label="IA que cria as questões"
              hint={
                iasDoEnvio.find(o => o.modelo === iaEscolhida)?.texto ||
                'Vale só para este documento.'
              }
              style={{ marginTop: 16, maxWidth: 420 }}
            >
              <select value={iaEscolhida} onChange={e => setIaEscolhida(e.target.value)}>
                <option value="">{rotuloDoAutoNoEnvio(iaDaEscola)}</option>
                {iasDoEnvio.map(o => (
                  <option key={o.modelo} value={o.modelo}>
                    {`${o.rotulo} (qualidade ${Math.round(o.nota)} de 100)`}
                  </option>
                ))}
              </select>
            </Field>
          )}

          <Button
            type="submit"
            icon={<LuUpload size={17} />}
            disabled={!file || !contextReady || enviando}
            style={{ marginTop: 16 }}
          >
            {enviando ? 'Enviando…' : 'Enviar documento'}
          </Button>

          {!!status && (
            <p className="a2l-hint" style={{ marginTop: 12 }}>
              {status}
            </p>
          )}
        </Card>
      </section>

      <section>
        <h3 style={{ fontSize: 'var(--a2l-text-lg)', marginBottom: 14 }}>Seus documentos</h3>
        {docs.length === 0 ? (
          <Card quiet>
            <EmptyState
              icon={<LuInbox size={22} />}
              title="Nenhum documento enviado"
              description="Envie um PDF ou TXT acima para gerar questões automaticamente."
            />
          </Card>
        ) : (
          <div className="a2l-grid a2l-grid--wide">
            {docs.map(d => (
              <Card
                key={d.id}
                interactive
                selected={selectedDoc?.id === d.id}
                onClick={() => loadExamples(d)}
                role="button"
                tabIndex={0}
                onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && loadExamples(d)}
                style={{ padding: 16 }}
              >
                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <span
                    className="a2l-icon-chip a2l-icon-chip--neutral"
                    style={{ width: 34, height: 34, borderRadius: 11 }}
                  >
                    <LuFileText size={17} />
                  </span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontFamily: 'var(--a2l-font-display)',
                        fontWeight: 700,
                        color: 'var(--a2l-ink-900)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                      title={d.filename}
                    >
                      {d.filename}
                    </div>
                    <div className="a2l-hint" style={{ marginTop: 2 }}>
                      {new Date(d.created_at).toLocaleString('pt-BR')}
                    </div>
                    {linhaDaFalha(d) ? (
                      <div
                        className="a2l-hint"
                        role="status"
                        style={{ marginTop: 2, color: 'var(--a2l-danger)' }}
                      >
                        {linhaDaFalha(d)}
                      </div>
                    ) : (
                      <div className="a2l-hint" style={{ marginTop: 2 }}>
                        {linhaDoGerador(d)}
                      </div>
                    )}
                    {linhaDaIa(d) && (
                      <div
                        className="a2l-hint"
                        style={{ marginTop: 6, color: 'var(--a2l-sun-700)' }}
                      >
                        {linhaDaIa(d)}
                      </div>
                    )}
                    {linhaDaInterrupcao(d) && (
                      <div
                        className="a2l-hint"
                        style={{ marginTop: 6, color: 'var(--a2l-sun-700)' }}
                      >
                        {linhaDaInterrupcao(d)}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
                      <Badge tone="neutral">{d.discipline}</Badge>
                      <Badge tone="neutral">{d.subarea}</Badge>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<LuTrash2 size={14} />}
                    aria-label={`Excluir ${d.filename}`}
                    title="Excluir documento (só sem questões geradas)"
                    onClick={e => {
                      e.stopPropagation()
                      setPendingDeleteDoc(d)
                    }}
                    onKeyDown={e => e.stopPropagation()}
                    style={{ color: 'var(--a2l-danger)', flexShrink: 0 }}
                  />
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {selectedDoc && (
        <section className="a2l-anim-in">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
              marginBottom: 14,
            }}
          >
            <h3 style={{ fontSize: 'var(--a2l-text-lg)', flex: 1, minWidth: 200 }}>
              Exemplos de{' '}
              <span style={{ color: 'var(--a2l-brand-600)' }}>{selectedDoc.filename}</span>
            </h3>
            <Button
              variant="ghost"
              size="sm"
              icon={<LuGrid3X3 size={14} />}
              onClick={() =>
                navigate(`/creation/documento/${encodeURIComponent(selectedDoc.id)}/explorar`, {
                  state: { filename: selectedDoc.filename },
                })
              }
            >
              Explorar
            </Button>
            <Button
              variant={mapaAberto ? 'secondary' : 'ghost'}
              size="sm"
              icon={<LuNetwork size={14} />}
              onClick={() => setMapaAberto(v => !v)}
              aria-expanded={mapaAberto}
            >
              Mapa de conceitos
            </Button>
            {comContagem && (
              <Button
                variant={contagemAberta ? 'secondary' : 'ghost'}
                size="sm"
                icon={<LuListChecks size={14} />}
                onClick={() => setContagemAberta(v => !v)}
                aria-expanded={contagemAberta}
              >
                Contagem de sílabas
              </Button>
            )}
            <Button
              variant="soft"
              size="sm"
              icon={loadingEx || gerandoEx ? <LuRefreshCw size={14} /> : <LuSparkles size={14} />}
              onClick={generateExamples}
              disabled={loadingEx || gerandoEx}
            >
              {gerandoEx ? 'Gerando…' : 'Gerar mais exemplos'}
            </Button>
          </div>

          {mapaAberto && (
            <MapaDeConceitos doc={selectedDoc} onFechar={() => setMapaAberto(false)} />
          )}

          {comContagem && contagemAberta && (
            <ContagemDeSilabas
              key={selectedDoc.id}
              docId={selectedDoc.id}
              onGravado={recarregarExemplos}
              onOcultar={ocultarContagem}
              onFechar={() => setContagemAberta(false)}
            />
          )}

          {!!avisoEx && (
            <p className="a2l-hint" role="status" style={{ marginBottom: 12 }}>
              {avisoEx}
            </p>
          )}

          {loadingEx ? (
            <Loader label="Carregando exemplos…" />
          ) : examples.length === 0 ? (
            <Card quiet>
              <EmptyState
                icon={<LuSparkles size={22} />}
                title="Sem exemplos para este documento"
                description="Use “Gerar mais exemplos” para criar questões a partir deste conteúdo."
              />
            </Card>
          ) : (
            <div className="a2l-stack" style={{ gap: 10 }}>
              {examples.map(ex => (
                <QuestaoGerada
                  key={ex.id}
                  docId={selectedDoc.id}
                  exemplo={ex}
                  comEstudo={comEstudo}
                  onAtualizada={novo =>
                    setExamples(prev => prev.map(e => (e.id === novo.id ? novo : e)))
                  }
                  onExcluir={() => setPendingDelete(ex.id)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      <ConfirmDialog
        open={!!pendingDelete}
        tone="danger"
        title="Remover exemplo"
        message="O exemplo será removido definitivamente deste documento."
        confirmLabel="Remover"
        busy={deleting}
        onConfirm={confirmDeleteExample}
        onCancel={() => setPendingDelete(null)}
      />

      <ConfirmDialog
        open={!!pendingDeleteDoc}
        tone="danger"
        title="Excluir documento"
        message={
          pendingDeleteDoc
            ? `“${pendingDeleteDoc.filename}” sai da sua lista. Só é removido documento sem nenhuma questão gerada — havendo questões, nada é apagado.`
            : ''
        }
        confirmLabel="Excluir"
        busy={deletingDoc}
        onConfirm={confirmDeleteDocument}
        onCancel={() => setPendingDeleteDoc(null)}
      />
    </div>
  )
}

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { LuLock, LuPlus, LuTrash2 } from 'react-icons/lu'
import {
  gravarIaDaPlataforma,
  lerIaDaPlataforma,
  lerMudancasDaIa,
} from '../../api/iaDasQuestoesApi'
import { estadoDeAcesso } from '../../utils/acessoRestrito'
import {
  ETAPAS,
  aprovadasNaEtapa,
  configDe,
  diaEMes,
  formularioDe,
  iaNova,
  linhaDaTroca,
  mensagemDaRecusa,
  problemasDaRecusa,
  semOrfas,
} from '../../utils/iaDasQuestoes'
import { Alert, Badge, Button, Card, EmptyState, Field, Loader } from '../../components/ui'
import SectionTitle from './SectionTitle'

const LADO_A_LADO = {
  display: 'grid',
  gap: 14,
  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
}

/**
 * "IA das questões" (adapt2learn#849): as IAs aprovadas por etapa, a nota
 * mínima, o que o automático usa e a reserva. Trocar o automático aqui vale no
 * próximo pedido, sem publicar nada. Só a marca platform_admin vê a aba; a API
 * recusa os demais com 403.
 */
export default function IaDasQuestoesTab() {
  const [resposta, setResposta] = useState(null)
  const [formulario, setFormulario] = useState(null)
  const [mudancas, setMudancas] = useState(null)
  const [motivo, setMotivo] = useState('')
  const [problemas, setProblemas] = useState({})
  const [acesso, setAcesso] = useState({ tipo: 'ok' })
  const [erro, setErro] = useState(null)
  const [gravada, setGravada] = useState(false)
  const [gravando, setGravando] = useState(false)
  const vivo = useRef(true)

  const aplicar = r => {
    setResposta(r)
    setFormulario(formularioDe(r?.config))
    setProblemas({})
    setMotivo('')
    // A lista de mudanças é um extra: se falhar, a tela segue sem ela.
    lerMudancasDaIa()
      .then(m => vivo.current && setMudancas(m))
      .catch(() => vivo.current && setMudancas(null))
  }

  const carregar = useCallback(() => {
    setAcesso({ tipo: 'ok' })
    setResposta(null)
    setErro(null)
    lerIaDaPlataforma()
      .then(r => vivo.current && aplicar(r))
      .catch(e => {
        if (vivo.current) {
          setAcesso(estadoDeAcesso({ erro: e }, 'Não foi possível ler as IAs aprovadas.'))
        }
      })
  }, [])

  useEffect(() => {
    vivo.current = true
    carregar()
    return () => {
      vivo.current = false
    }
  }, [carregar])

  const editar = mudanca => {
    setGravada(false)
    setFormulario(antes => semOrfas(mudanca(antes)))
  }
  const editarIa = (i, mudanca) =>
    editar(f => ({
      ...f,
      aprovadas: f.aprovadas.map((ia, j) => (j === i ? { ...ia, ...mudanca } : ia)),
    }))

  const gravar = async e => {
    e.preventDefault()
    setGravada(false)
    setErro(null)
    const montada = configDe(formulario)
    const faltas = montada.ok ? {} : { ...montada.problemas }
    if (motivo.trim().length < 3) faltas.motivo = 'Escreva por que está mudando.'
    setProblemas(faltas)
    if (!montada.ok || faltas.motivo) {
      setErro('Confira os campos marcados.')
      return
    }
    setGravando(true)
    try {
      const r = await gravarIaDaPlataforma({
        config: montada.config,
        versao_lida: resposta.versao ?? null,
        motivo: motivo.trim(),
      })
      if (!vivo.current) return
      aplicar(r)
      setGravada(true)
    } catch (err) {
      if (!vivo.current) return
      setProblemas(problemasDaRecusa(err))
      setErro(mensagemDaRecusa(err, 'Não foi possível gravar.'))
    } finally {
      if (vivo.current) setGravando(false)
    }
  }

  let corpo
  if (acesso.tipo === 'sem-permissao') {
    corpo = (
      <Card quiet>
        <EmptyState
          icon={<LuLock size={22} />}
          title="Só o administrador da plataforma define as IAs das questões"
        />
      </Card>
    )
  } else if (acesso.tipo === 'erro') {
    corpo = (
      <Alert tone="error">
        {acesso.mensagem}{' '}
        <Button variant="ghost" size="sm" onClick={carregar}>
          Tentar de novo
        </Button>
      </Alert>
    )
  } else if (!resposta || !formulario) {
    corpo = <Loader label="Carregando as IAs aprovadas…" />
  } else {
    corpo = (
      <form onSubmit={gravar} noValidate className="a2l-stack" style={{ gap: 20 }}>
        {!resposta.ligada && (
          <Alert tone="info">
            Esta escolha está desligada neste ambiente: todas as escolas usam a IA padrão, e nada é
            gravado aqui.
          </Alert>
        )}
        {resposta.origem === 'documento_invalido' && (
          <Alert tone="warning">
            O que estava gravado não é válido. Vale a IA padrão até você gravar de novo.
          </Alert>
        )}
        <Aprovadas
          formulario={formulario}
          problemas={problemas}
          modelos={resposta.modelos}
          onAdicionar={modelo =>
            editar(f => ({ ...f, aprovadas: [...f.aprovadas, iaNova(modelo)] }))
          }
          onEditar={editarIa}
          onTirar={i => editar(f => ({ ...f, aprovadas: f.aprovadas.filter((_, j) => j !== i) }))}
        />
        {ETAPAS.map(etapa => (
          <EtapaDaPlataforma
            key={etapa.id}
            etapa={etapa}
            resposta={resposta}
            formulario={formulario}
            problemas={problemas}
            onEditar={(grupo, valor) =>
              editar(f => ({ ...f, [grupo]: { ...f[grupo], [etapa.id]: valor } }))
            }
          />
        ))}
        <Card>
          <div style={LADO_A_LADO}>
            <Field label="Quem pode escolher outra IA">
              <select
                value={formulario.quemEscolhe}
                onChange={e => editar(f => ({ ...f, quemEscolhe: e.target.value }))}
              >
                <option value="escola">Só a coordenação da escola</option>
                <option value="escola_e_professor">
                  A coordenação e o professor, ao enviar um documento
                </option>
              </select>
            </Field>
            <Field
              label="Por que está mudando"
              required
              hint="Fica no histórico, com o seu nome."
              error={problemas.motivo}
              anunciarErro
            >
              <input
                type="text"
                maxLength={300}
                value={motivo}
                onChange={e => setMotivo(e.target.value)}
              />
            </Field>
          </div>
          {erro && (
            <Alert tone="error" style={{ marginTop: 16 }}>
              {erro}
            </Alert>
          )}
          {gravada && (
            <Alert tone="success" style={{ marginTop: 16 }}>
              Gravado. Vale para os próximos pedidos em até um minuto.
            </Alert>
          )}
          <div style={{ marginTop: 18 }}>
            <Button type="submit" loading={gravando} disabled={gravando || !resposta.ligada}>
              Gravar
            </Button>
          </div>
        </Card>
        <Historico mudancas={mudancas} />
      </form>
    )
  }

  return (
    <>
      <SectionTitle>IA das questões</SectionTitle>
      <p className="a2l-hint" style={{ margin: '0 0 14px' }}>
        Quais IAs podem criar as questões e qual o automático usa em cada etapa. Escolas com estudo
        em andamento ficam sempre com a IA fixa e não são afetadas.
      </p>
      {corpo}
    </>
  )
}

function Aprovadas({ formulario, problemas, modelos, onAdicionar, onEditar, onTirar }) {
  const [novo, setNovo] = useState('')
  const usados = new Set(formulario.aprovadas.map(ia => ia.modelo))
  const livres = modelos.filter(m => !usados.has(m.modelo))
  return (
    <Card>
      <h3 className="a2l-card__title">IAs aprovadas</h3>
      <p className="a2l-hint" style={{ margin: '4px 0 16px' }}>
        A escola só vê as IAs desta lista. Tirar uma IA devolve ao automático as escolas que a
        usavam, com um aviso na tela delas.
      </p>
      {formulario.aprovadas.length === 0 && (
        <p style={{ margin: '0 0 16px' }}>
          Nenhuma IA aprovada ainda. Todas as escolas usam a IA padrão.
        </p>
      )}
      <div className="a2l-stack" style={{ gap: 14 }}>
        {formulario.aprovadas.map((ia, i) => (
          <IaDaLista
            key={ia.modelo}
            ia={ia}
            problema={campo => problemas[`aprovadas.${i}.${campo}`]}
            onEditar={mudanca => onEditar(i, mudanca)}
            onTirar={() => onTirar(i)}
          />
        ))}
      </div>
      {livres.length > 0 && (
        <div
          style={{
            display: 'flex',
            gap: 10,
            alignItems: 'flex-end',
            flexWrap: 'wrap',
            marginTop: 16,
          }}
        >
          <Field label="Adicionar uma IA" style={{ flex: '1 1 260px', maxWidth: 460 }}>
            <select value={novo} onChange={e => setNovo(e.target.value)}>
              <option value="">Escolha…</option>
              {livres.map(m => (
                <option key={m.modelo} value={m.modelo}>
                  {`${m.modelo} (US$ ${m.entrada_usd_por_milhao} / ${m.saida_usd_por_milhao} por milhão)`}
                </option>
              ))}
            </select>
          </Field>
          <Button
            type="button"
            variant="secondary"
            icon={<LuPlus size={16} />}
            disabled={!novo}
            onClick={() => {
              onAdicionar(novo)
              setNovo('')
            }}
          >
            Adicionar
          </Button>
        </div>
      )}
    </Card>
  )
}

function IaDaLista({ ia, problema, onEditar, onTirar }) {
  const editarEtapa = (id, mudanca) =>
    onEditar({ etapas: { ...ia.etapas, [id]: { ...ia.etapas[id], ...mudanca } } })
  const erroGeral = problema('modelo') || problema('etapas')
  return (
    <Card quiet style={{ padding: 16 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12 }}>
        <strong style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{ia.modelo}</strong>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          icon={<LuTrash2 size={15} />}
          aria-label={`Tirar ${ia.modelo} da lista`}
          onClick={onTirar}
        >
          Tirar
        </Button>
      </div>
      <div style={LADO_A_LADO}>
        <Field label="Nome para a escola" required error={problema('rotulo')} anunciarErro>
          <input
            type="text"
            maxLength={60}
            value={ia.rotulo}
            onChange={e => onEditar({ rotulo: e.target.value })}
          />
        </Field>
        <Field label="Texto simples para a escola" optional>
          <input
            type="text"
            maxLength={300}
            value={ia.texto}
            onChange={e => onEditar({ texto: e.target.value })}
          />
        </Field>
      </div>
      {ETAPAS.map(({ id, nome }) => {
        const campos = ia.etapas[id]
        const doCampo = campo => problema(`etapas.${id}.${campo}`)
        return (
          <div key={id} style={{ marginTop: 14 }}>
            <label style={{ display: 'flex', gap: 9, alignItems: 'center', cursor: 'pointer' }}>
              <input
                type="checkbox"
                className="a2l-check"
                checked={campos.ligada}
                onChange={e => editarEtapa(id, { ligada: e.target.checked })}
              />
              Aprovada para: {nome}
            </label>
            {campos.ligada && (
              <div style={{ ...LADO_A_LADO, marginTop: 10 }}>
                <Field
                  label="Nota no estudo (0 a 100)"
                  required
                  error={doCampo('nota')}
                  anunciarErro
                >
                  <input
                    type="text"
                    inputMode="decimal"
                    value={campos.nota}
                    onChange={e => editarEtapa(id, { nota: e.target.value })}
                  />
                </Field>
                <Field
                  label="De onde vem a nota"
                  required
                  error={doCampo('evidencia')}
                  anunciarErro
                >
                  <input
                    type="text"
                    maxLength={300}
                    value={campos.evidencia}
                    onChange={e => editarEtapa(id, { evidencia: e.target.value })}
                  />
                </Field>
                <Field
                  label="Tokens de entrada por questão"
                  optional
                  error={doCampo('tokens')}
                  anunciarErro
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    value={campos.entrada}
                    onChange={e => editarEtapa(id, { entrada: e.target.value })}
                  />
                </Field>
                <Field label="Tokens de saída por questão" optional>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={campos.saida}
                    onChange={e => editarEtapa(id, { saida: e.target.value })}
                  />
                </Field>
              </div>
            )}
          </div>
        )
      })}
      {erroGeral && (
        <p className="a2l-hint a2l-hint--error" role="alert" style={{ marginTop: 10 }}>
          {erroGeral}
        </p>
      )}
    </Card>
  )
}

function EtapaDaPlataforma({ etapa, resposta, formulario, problemas, onEditar }) {
  const aprovadas = aprovadasNaEtapa(formulario, etapa.id)
  const padrao = resposta.padrao[etapa.id]
  const usa = resposta.config.auto?.[etapa.id]
  const desde = diaEMes(resposta.auto_desde?.[etapa.id])
  const opcoes = aprovadas.map(ia => (
    <option key={ia.modelo} value={ia.modelo}>
      {ia.rotulo ? `${ia.rotulo} (${ia.modelo})` : ia.modelo}
    </option>
  ))
  return (
    <Card>
      <h3 className="a2l-card__title">
        {etapa.nome}{' '}
        {!resposta.etapas_em_uso.includes(etapa.id) && (
          <Badge tone="neutral">Ainda não funciona</Badge>
        )}
      </h3>
      <p className="a2l-hint" style={{ margin: '4px 0 6px' }}>
        {etapa.explicacao}
      </p>
      <p style={{ margin: '0 0 14px' }}>
        {usa
          ? `O automático usa ${usa}${desde ? ` desde ${desde}` : ''}.`
          : padrao
            ? `O automático usa a IA padrão (${padrao}).`
            : 'Nenhuma IA definida.'}
      </p>
      <div style={LADO_A_LADO}>
        <Field label="O automático usa" error={problemas[`auto.${etapa.id}`]} anunciarErro>
          <select
            value={formulario.auto[etapa.id]}
            onChange={e => onEditar('auto', e.target.value)}
          >
            <option value="">{padrao ? `IA padrão (${padrao})` : 'Nenhuma'}</option>
            {opcoes}
          </select>
        </Field>
        <Field
          label="Reserva, se ela sair do ar"
          hint="Quando a reserva entra, a escola vê."
          error={problemas[`reserva.${etapa.id}`]}
          anunciarErro
        >
          <select
            value={formulario.reserva[etapa.id]}
            onChange={e => onEditar('reserva', e.target.value)}
          >
            <option value="">Sem reserva</option>
            {opcoes}
          </select>
        </Field>
        <Field
          label="Nota mínima (0 a 100)"
          error={problemas[`minimo_de_qualidade.${etapa.id}`]}
          anunciarErro
        >
          <input
            type="text"
            inputMode="decimal"
            value={formulario.minimo[etapa.id]}
            onChange={e => onEditar('minimo', e.target.value)}
          />
        </Field>
      </div>
    </Card>
  )
}

function Historico({ mudancas }) {
  if (!mudancas?.length) return null
  return (
    <Card>
      <h3 className="a2l-card__title">Últimas mudanças</h3>
      <div className="a2l-table-wrap" style={{ marginTop: 12 }}>
        <table className="a2l-table">
          <thead>
            <tr>
              <th>Quando</th>
              <th>Quem</th>
              <th>O que mudou no automático</th>
              <th>Por quê</th>
            </tr>
          </thead>
          <tbody>
            {mudancas.map(m => (
              <tr key={m.versao}>
                <td>{m.quando ? new Date(m.quando).toLocaleString('pt-BR') : ''}</td>
                <td>{m.quem ?? 'Administração da plataforma'}</td>
                <td>
                  {m.auto?.length
                    ? m.auto.map(t => <div key={t.etapa}>{linhaDaTroca(t)}</div>)
                    : 'Só a lista ou as regras'}
                </td>
                <td>{m.motivo}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

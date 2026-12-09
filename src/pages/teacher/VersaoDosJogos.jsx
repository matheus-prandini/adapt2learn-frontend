import React, { useEffect, useRef, useState } from 'react'
import { LuGamepad2 } from 'react-icons/lu'
import { gravarVersaoDoJogo, lerJogosDaEscola } from '../../api/versaoDosJogosApi'
import { modoDaSecao } from '../../utils/ofertaDaCoordenacao'
import {
  FRASE_DO_ESTUDO_NAS_VERSOES,
  fraseDaEscolha,
  mensagemDaVersao,
  mudouOJogo,
  opcoesDeVersao,
  problemaDaEscolha,
} from '../../utils/versaoDosJogos'
import {
  Alert,
  Button,
  CardHeader,
  ConfirmDialog,
  Field,
  Loader,
  Switch,
} from '../../components/ui'

/**
 * "Versão de cada jogo" (front #145, parte B; adapt2learn#184 passo 5): a
 * coordenação escolhe, por jogo, a versão que os alunos da escola abrem e se o
 * jogo fica ativo. Escola com estudo abre só para leitura. As regras estão em
 * utils/versaoDosJogos.js.
 */
export default function VersaoDosJogos({ profile }) {
  const [dados, setDados] = useState(null)
  const [escolhas, setEscolhas] = useState({})
  const [erroDaLeitura, setErroDaLeitura] = useState('')
  const [confirmando, setConfirmando] = useState(null)
  const [gravando, setGravando] = useState(false)
  const [problemas, setProblemas] = useState({})
  const [erros, setErros] = useState({})
  const [aviso, setAviso] = useState('')
  const vivo = useRef(true)

  useEffect(() => {
    vivo.current = true
    lerJogosDaEscola()
      .then(d => {
        if (vivo.current) setDados(d)
      })
      .catch(err => {
        if (vivo.current) setErroDaLeitura(err?.message || 'Não foi possível ler os jogos.')
      })
    return () => {
      vivo.current = false
    }
  }, [])

  const cabecalho = (
    <CardHeader
      icon={<LuGamepad2 size={18} />}
      title="Versão de cada jogo"
      subtitle="Escolha qual versão de cada jogo os alunos da escola abrem, e quais jogos ficam ativos."
    />
  )

  if (erroDaLeitura) {
    return (
      <>
        {cabecalho}
        <Alert tone="error">{erroDaLeitura}</Alert>
      </>
    )
  }
  if (!dados) {
    return (
      <>
        {cabecalho}
        <Loader label="Carregando os jogos…" />
      </>
    )
  }

  const leitura = modoDaSecao(profile, dados.comEstudo) !== 'edicao'
  const escolhaDe = jogo => escolhas[jogo.gameId] ?? { versao: jogo.versao, ativo: jogo.ativo }

  const mudar = (jogo, parcial) => {
    setEscolhas(atual => ({ ...atual, [jogo.gameId]: { ...escolhaDe(jogo), ...parcial } }))
    setProblemas(p => ({ ...p, [jogo.gameId]: null }))
    setErros(e => ({ ...e, [jogo.gameId]: null }))
    setAviso('')
  }

  const pedirConfirmacao = jogo => {
    const problema = problemaDaEscolha(dados.jogos, jogo.gameId, escolhaDe(jogo))
    setProblemas(p => ({ ...p, [jogo.gameId]: problema }))
    if (!problema) setConfirmando(jogo)
  }

  const gravar = async () => {
    const jogo = confirmando
    if (!jogo) return
    setGravando(true)
    try {
      const gravada = await gravarVersaoDoJogo(jogo.gameId, escolhaDe(jogo))
      if (!vivo.current) return
      setDados(d => ({
        ...d,
        jogos: d.jogos.map(j => (j.gameId === jogo.gameId ? { ...j, ...gravada } : j)),
      }))
      setEscolhas(({ [jogo.gameId]: _feita, ...resto }) => resto)
      setAviso(
        `Pronto. ${jogo.nome}: os alunos veem a escolha nova na próxima vez que abrirem o jogo.`
      )
    } catch (e) {
      if (!vivo.current) return
      const mensagem = mensagemDaVersao(e)
      setErros(atual => ({ ...atual, [jogo.gameId]: mensagem }))
      if (mensagem === FRASE_DO_ESTUDO_NAS_VERSOES) setDados(d => ({ ...d, comEstudo: true }))
    } finally {
      if (vivo.current) {
        setGravando(false)
        setConfirmando(null)
      }
    }
  }

  return (
    <>
      {cabecalho}
      {leitura && (
        <Alert tone="info" style={{ marginBottom: 16 }}>
          {FRASE_DO_ESTUDO_NAS_VERSOES}
        </Alert>
      )}
      {dados.jogos.length === 0 && <Alert tone="info">Nenhum jogo no catálogo ainda.</Alert>}
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 12 }}>
        {dados.jogos.map(jogo => {
          const escolha = escolhaDe(jogo)
          const mudou = mudouOJogo(jogo, escolha)
          const problema = problemas[jogo.gameId] || erros[jogo.gameId] || ''
          return (
            <li
              key={jogo.gameId}
              style={{
                border: '1px solid var(--a2l-line-soft)',
                borderRadius: 12,
                padding: 12,
                display: 'grid',
                gap: 12,
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                alignItems: 'end',
              }}
            >
              <Field label={`Versão de ${jogo.nome}`} error={problema} anunciarErro>
                <select
                  value={escolha.versao ?? ''}
                  disabled={leitura || gravando}
                  onChange={e => mudar(jogo, { versao: e.target.value || null })}
                >
                  {opcoesDeVersao(jogo).map(o => (
                    <option key={o.valor || 'padrao'} value={o.valor}>
                      {o.rotulo}
                    </option>
                  ))}
                </select>
              </Field>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                <Switch
                  checked={escolha.ativo}
                  disabled={leitura || gravando}
                  onChange={e => mudar(jogo, { ativo: e.target.checked })}
                  label={escolha.ativo ? 'Ativo' : 'Desligado'}
                  aria-label={`${jogo.nome} ativo para os alunos`}
                />
                {!leitura && (
                  <Button onClick={() => pedirConfirmacao(jogo)} disabled={!mudou || gravando}>
                    Salvar
                  </Button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {aviso && (
        <Alert tone="success" style={{ marginTop: 16 }}>
          {aviso}
        </Alert>
      )}
      <ConfirmDialog
        open={Boolean(confirmando)}
        title="Trocar a versão do jogo?"
        message={confirmando ? fraseDaEscolha(confirmando, escolhaDe(confirmando)) : ''}
        confirmLabel="Salvar"
        busy={gravando}
        onConfirm={gravar}
        onCancel={() => setConfirmando(null)}
      />
    </>
  )
}

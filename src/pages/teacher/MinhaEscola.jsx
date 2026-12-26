import React, { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'react-toastify'
import { LuMail, LuSend, LuTrash2 } from 'react-icons/lu'
import { useProfile } from '../../auth/ProfileContext'
import {
  VALIDADE_MAXIMA_DIAS,
  VALIDADE_PADRAO_DIAS,
  convidarProfessor,
  listarConvites,
  revogarConvite,
} from '../../api/convitesApi'
import {
  emailParecido,
  mensagemDaRevogacao,
  mensagemDoConvite,
  ordemDosConvites,
  podeRevogar,
  situacaoDoConvite,
} from '../../utils/convites'
import ProfessoresTab from '../admin/ProfessoresTab'
import EquipeDaCoordenacao from './EquipeDaCoordenacao'
import TermosDaCoordenacao from './TermosDaCoordenacao'
import OfertaDaCoordenacao from './OfertaDaCoordenacao'
import MetaDaEscola from './MetaDaEscola'
import VersaoDosJogos from './VersaoDosJogos'
import IaDosJogosDaEscola from './IaDosJogosDaEscola'
import CotaDaIaDoProfessor from './CotaDaIaDoProfessor'
import IaDasQuestoesDaEscola from './IaDasQuestoesDaEscola'
import UsoDaEscola from './UsoDaEscola'
import CartoesDoGrafoDaEscola from './CartoesDoGrafoDaEscola'
import { veUsoDaEscola } from '../../utils/painelDaEscola'
import { veCotaDaEscola } from '../../utils/cotaDaIaDoProfessor'
import { veIaDaEscola } from '../../utils/iaDosJogos'
import { recursoLigado } from '../../utils/recursos'
import { modoDaSecao } from '../../utils/ofertaDaCoordenacao'
import { coordenacaoVeEquipe } from '../../utils/equipeDaEscola'
import SectionTitle from '../admin/SectionTitle'
import {
  Alert,
  AppShell,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  Loader,
  PageHead,
} from '../../components/ui'

const VALIDADES = [7, VALIDADE_PADRAO_DIAS, VALIDADE_MAXIMA_DIAS]
const TOM = { valido: 'success', vencido: 'neutral', usado: 'brand' }

/**
 * "Minha escola" (front #34, adapt2learn#121 e #123): a coordenação aprova
 * professores pendentes e convida professores por e-mail. Lazy: fica fora do
 * bundle do aluno. A escola é a do perfil; o backend confere de novo pelo token.
 */
export default function MinhaEscola() {
  const { profile } = useProfile()
  const escola = profile?.school_id || ''

  return (
    <AppShell width="lg" back="/">
      <PageHead
        title="Minha escola"
        subtitle="Veja a equipe, aprove professores que se cadastraram e convide professores por e-mail."
      />
      {/* "Uso da escola" (front #244): só a coordenação, com o recurso ligado. */}
      {veUsoDaEscola(profile, recursoLigado) && <UsoDaEscola />}
      {recursoLigado('grafo_bncc_escola', profile) && (
        <CartoesDoGrafoDaEscola style={{ marginBottom: 16 }} />
      )}
      {coordenacaoVeEquipe(profile) && (
        <Card style={{ marginBottom: 20 }}>
          <EquipeDaCoordenacao
            irParaPendentes={() =>
              document
                .getElementById('professores-pendentes')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
          />
        </Card>
      )}
      {/* "O que os alunos veem" (front #145): oferta e meta semanal, só para a coordenação. */}
      {modoDaSecao(profile, false) !== 'oculta' && (
        <>
          <Card style={{ marginBottom: 20 }}>
            <OfertaDaCoordenacao profile={profile} />
          </Card>
          <MetaDaEscola />
          <Card style={{ marginBottom: 20 }}>
            <VersaoDosJogos profile={profile} />
          </Card>
          {veIaDaEscola(profile, recursoLigado) && (
            <Card style={{ marginBottom: 20 }}>
              <IaDosJogosDaEscola />
            </Card>
          )}
          {veCotaDaEscola(profile, recursoLigado) && (
            <Card style={{ marginBottom: 20 }}>
              <CotaDaIaDoProfessor />
            </Card>
          )}
          <IaDasQuestoesDaEscola style={{ marginBottom: 20 }} />
        </>
      )}
      {coordenacaoVeEquipe(profile) && (
        <Card style={{ marginBottom: 20 }}>
          <TermosDaCoordenacao />
        </Card>
      )}
      <Card id="professores-pendentes" style={{ marginBottom: 20 }}>
        <ProfessoresTab />
      </Card>
      <Card>
        {escola ? (
          <Convites escola={escola} />
        ) : (
          <>
            <SectionTitle>Convites</SectionTitle>
            <Alert tone="info">
              Seu perfil não tem escola. Os convites são feitos para uma escola.
            </Alert>
          </>
        )}
      </Card>
    </AppShell>
  )
}

function Convites({ escola }) {
  const [convites, setConvites] = useState(null)
  const [erro, setErro] = useState(null)
  const [email, setEmail] = useState('')
  const [validade, setValidade] = useState(VALIDADE_PADRAO_DIAS)
  const [enviando, setEnviando] = useState(false)
  const [erroDoEnvio, setErroDoEnvio] = useState('')
  const [aRemover, setARemover] = useState(null)
  const [removendo, setRemovendo] = useState(false)
  const vivo = useRef(true)

  const carregar = useCallback(() => {
    setErro(null)
    listarConvites(escola)
      .then(lista => vivo.current && setConvites(lista))
      .catch(err => vivo.current && setErro(err?.message || 'Não foi possível carregar.'))
  }, [escola])

  useEffect(() => {
    vivo.current = true
    carregar()
    return () => {
      vivo.current = false
    }
  }, [carregar])

  async function convidar(e) {
    e.preventDefault()
    if (!emailParecido(email) || enviando) return
    setEnviando(true)
    setErroDoEnvio('')
    try {
      const novo = await convidarProfessor(escola, { email, validadeDias: validade })
      if (!vivo.current) return
      // Convidar de novo um e-mail não usado renova a validade: troca o item.
      setConvites(prev => [novo, ...(prev || []).filter(c => c.email !== novo.email)])
      setEmail('')
      toast.success('Convite registrado.')
    } catch (err) {
      if (vivo.current) setErroDoEnvio(mensagemDoConvite(err))
    } finally {
      if (vivo.current) setEnviando(false)
    }
  }

  async function remover() {
    const alvo = aRemover
    if (!alvo || removendo) return
    setRemovendo(true)
    try {
      const resultado = await revogarConvite(escola, alvo.email)
      if (!vivo.current) return
      // 204 ou 404: nos dois casos o convite não vale mais e sai da lista.
      setConvites(prev => (prev || []).filter(c => c.email !== alvo.email))
      toast.success(resultado === 'revogado' ? 'Convite removido.' : 'Este convite já não existia.')
    } catch (err) {
      if (!vivo.current) return
      toast.error(mensagemDaRevogacao(err))
      // 409: o convite foi usado (talvez agora mesmo); a lista mostra isso.
      if (err?.status === 409) carregar()
    } finally {
      if (vivo.current) {
        setRemovendo(false)
        setARemover(null)
      }
    }
  }

  return (
    <>
      <ConfirmDialog
        open={!!aRemover}
        title="Remover convite"
        message={
          aRemover
            ? `O convite de ${aRemover.email} deixa de valer no cadastro. Para valer de novo, convide outra vez.`
            : ''
        }
        confirmLabel="Remover"
        tone="danger"
        busy={removendo}
        onConfirm={remover}
        onCancel={() => !removendo && setARemover(null)}
      />
      <SectionTitle>Convites de professor</SectionTitle>
      <p className="a2l-hint" style={{ marginBottom: 14 }}>
        Quem se cadastrar com um e-mail convidado, e verificado, entra já como professor desta
        escola. Convidar de novo um e-mail ainda não usado renova a validade.
      </p>
      <form
        onSubmit={convidar}
        style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' }}
      >
        <Field label="E-mail do professor" style={{ flex: '2 1 260px' }} error={erroDoEnvio}>
          <input
            type="email"
            required
            autoComplete="off"
            placeholder="nome@escola.org"
            value={email}
            onChange={e => {
              setEmail(e.target.value)
              setErroDoEnvio('')
            }}
          />
        </Field>
        <Field label="Validade" style={{ flex: '1 1 140px' }}>
          <select value={validade} onChange={e => setValidade(Number(e.target.value))}>
            {VALIDADES.map(d => (
              <option key={d} value={d}>
                {d} dias
              </option>
            ))}
          </select>
        </Field>
        <Button
          type="submit"
          icon={<LuSend size={16} />}
          loading={enviando}
          disabled={!emailParecido(email) || enviando}
        >
          Convidar
        </Button>
      </form>

      <div style={{ marginTop: 20 }}>
        {erro && (
          <Alert tone="error">
            {erro}{' '}
            <Button variant="ghost" size="sm" onClick={carregar}>
              Tentar de novo
            </Button>
          </Alert>
        )}
        {!erro && convites === null && <Loader label="Carregando convites…" />}
        {convites && convites.length === 0 && (
          <EmptyState icon={<LuMail size={22} />} title="Nenhum convite ainda" />
        )}
        {convites && convites.length > 0 && (
          <div className="a2l-table-wrap">
            <table className="a2l-table">
              <thead>
                <tr>
                  <th>E-mail</th>
                  <th>Situação</th>
                  <th aria-label="Ações" />
                </tr>
              </thead>
              <tbody>
                {ordemDosConvites(convites).map(c => {
                  const s = situacaoDoConvite(c)
                  return (
                    <tr key={c.email}>
                      <td>{c.email}</td>
                      <td>
                        <Badge tone={TOM[s.tipo]}>{s.texto}</Badge>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {podeRevogar(c) && (
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={<LuTrash2 size={15} />}
                            aria-label={`Remover o convite de ${c.email}`}
                            onClick={() => setARemover(c)}
                          >
                            Remover
                          </Button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}

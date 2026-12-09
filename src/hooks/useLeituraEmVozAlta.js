import { useEffect, useState } from 'react'
import { lerOfertaDaEscola } from '../api/ofertaDaEscolaApi'
import { podeOuvir, vozEmPortugues } from '../utils/leituraEmVozAlta'

/** A síntese de voz do navegador, ou null onde ela não existe. */
export function sinteseDoNavegador() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
    ? window.speechSynthesis
    : null
}

// Quem está lendo agora, para um botão parar o outro (o questionário tem um
// por pergunta, e a síntese do navegador é uma só).
/** @type {{ dono: object, parar: () => void } | null} */
let leitorAtual = null

/** @param {object} dono @param {() => void} parar */
export function registrarLeitor(dono, parar) {
  leitorAtual = { dono, parar }
}
/** @param {object} dono */
export const eLeitorAtual = dono => leitorAtual?.dono === dono
/** @param {object} dono */
export function soltarLeitor(dono) {
  if (eLeitorAtual(dono)) leitorAtual = null
}

/** Para qualquer leitura em andamento. Chamado antes de abrir o jogo. */
export function pararLeitura() {
  if (leitorAtual) leitorAtual.parar()
  else sinteseDoNavegador()?.cancel()
}

// Sair da página (inclusive a navegação completa para o jogo) corta a voz.
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => pararLeitura())

// Uma leitura da oferta por carga da página: o questionário tem um botão por
// pergunta, e o aquecimento leva ao jogo, que recarrega tudo. Falha nunca
// rejeita (lerOfertaDaEscola devolve SEM_RESTRICAO, com a leitura desligada).
let ofertaPedida = null
const ofertaDaEscola = () => (ofertaPedida ??= lerOfertaDaEscola())

/**
 * Se o botão Ouvir aparece, e com qual voz (front #127). Só pede a oferta e as
 * vozes quando `ativo`: sem perfil, nada é chamado.
 * @param {boolean} [ativo]
 * @returns {{ visivel: boolean, voz: SpeechSynthesisVoice | null }}
 */
export function useLeituraEmVozAlta(ativo = true) {
  const [ligado, setLigado] = useState(false)
  const [vozes, setVozes] = useState(/** @type {SpeechSynthesisVoice[]} */ ([]))
  const sintese = sinteseDoNavegador()

  useEffect(() => {
    if (!ativo || !sintese) return undefined
    let vivo = true
    ofertaDaEscola().then(oferta => {
      if (vivo) setLigado(oferta?.leituraEmVozAlta === true)
    })
    // O Chrome carrega as vozes depois da página: getVoices() começa vazio e
    // o evento avisa quando elas chegam.
    const lerVozes = () => {
      if (vivo) setVozes(sintese.getVoices())
    }
    lerVozes()
    sintese.addEventListener?.('voiceschanged', lerVozes)
    return () => {
      vivo = false
      sintese.removeEventListener?.('voiceschanged', lerVozes)
    }
  }, [ativo, sintese])

  const visivel = podeOuvir({ ligado, temSintese: sintese !== null, vozes })
  return { visivel, voz: visivel ? vozEmPortugues(vozes) : null }
}

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { LuVolume2, LuSquare } from 'react-icons/lu'
import { Button } from './ui'
import {
  sinteseDoNavegador,
  pararLeitura,
  registrarLeitor,
  eLeitorAtual,
  soltarLeitor,
} from '../hooks/useLeituraEmVozAlta'

// Front #127: lê em voz alta o enunciado e as alternativas, com a voz do
// navegador. Nada toca sozinho; uma leitura de cada vez na página; para ao
// tocar de novo, ao trocar o texto, ao sair da tela e ao abrir o jogo.
// Nenhum evento e nenhum log com o conteúdo.

const RITMO = 0.9 // um pouco mais devagar que o normal, para quem acompanha lendo

/**
 * @param {{
 *   trechos: string[],
 *   voz: SpeechSynthesisVoice | null,
 *   rotulo?: string,
 *   style?: React.CSSProperties,
 * }} props
 */
export default function BotaoOuvir({ trechos, voz, rotulo = 'Ouvir o enunciado', style }) {
  const [lendo, setLendo] = useState(false)
  const rodada = useRef(0)
  const chave = trechos.join('\n')

  const [dono] = useState(() => ({}))
  const parar = useCallback(() => {
    rodada.current += 1
    soltarLeitor(dono)
    sinteseDoNavegador()?.cancel()
    setLendo(false)
  }, [dono])

  // Trocar de item ou sair da tela para a leitura deste botão.
  useEffect(
    () => () => {
      if (eLeitorAtual(dono)) parar()
    },
    [chave, dono, parar]
  )

  const ouvir = () => {
    const sintese = sinteseDoNavegador()
    if (!sintese || !voz || trechos.length === 0) return
    pararLeitura()
    const minha = ++rodada.current
    trechos.forEach((texto, i) => {
      const fala = new SpeechSynthesisUtterance(texto)
      fala.voice = voz
      fala.lang = voz.lang
      fala.rate = RITMO
      if (i === trechos.length - 1) {
        const fim = () => {
          if (rodada.current !== minha) return
          soltarLeitor(dono)
          setLendo(false)
        }
        fala.onend = fim
        fala.onerror = fim
      }
      sintese.speak(fala)
    })
    registrarLeitor(dono, parar)
    setLendo(true)
  }

  if (!voz || trechos.length === 0) return null

  return (
    <Button
      type="button"
      size="md"
      variant={lendo ? 'primary' : 'soft'}
      icon={
        lendo ? (
          <LuSquare size={18} aria-hidden="true" />
        ) : (
          <LuVolume2 size={20} aria-hidden="true" />
        )
      }
      onClick={lendo ? parar : ouvir}
      style={{ minHeight: 44, minWidth: 44, ...style }}
    >
      {lendo ? 'Parar a leitura' : rotulo}
    </Button>
  )
}

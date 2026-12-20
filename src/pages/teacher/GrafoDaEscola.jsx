import React from 'react'
import {
  ajustarAresta,
  lerGrafoDaEscola,
  lerTrilhaDoGrafo,
  voltarVersaoDoGrafo,
} from '../../api/grafoDaEscolaApi'
import { podeGerirEscola } from '../../auth/papeisDaEscola'
import { AVISO_DO_TOPO } from '../../utils/grafoDaEscola'
import TelaDoGrafo from './TelaDoGrafo'

/**
 * Grafo BNCC da escola (front #251; adapt2learn#653). O professor percorre o
 * grafo inteiro e ajusta as ligações que a escola faz diferente; a correção
 * da plataforma (adapt2learn#726) aparece por baixo. A coordenação pode
 * voltar um ano a uma versão anterior.
 */
const MODO_DA_ESCOLA = Object.freeze({
  camada: 'escola',
  titulo: 'Grafo da escola',
  voltarPara: '/',
  aviso: AVISO_DO_TOPO,
  dicaDoMotivo: 'Vai para a trilha da escola.',
  trilhaVazia: 'A escola ainda não mudou nada neste grafo.',
  rotuloDoMotivo: 'Motivo da escola',
  ler: lerGrafoDaEscola,
  ajustar: ajustarAresta,
  lerTrilha: lerTrilhaDoGrafo,
  voltarVersao: voltarVersaoDoGrafo,
  podeVoltarVersao: podeGerirEscola,
})

export default function GrafoDaEscola() {
  return <TelaDoGrafo modo={MODO_DA_ESCOLA} />
}

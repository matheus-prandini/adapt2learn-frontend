import React from 'react'
import {
  corrigirAresta,
  lerGrafoDaPlataforma,
  lerTrilhaDaPlataforma,
} from '../../api/grafoDaPlataformaApi'
import { AVISO_DO_TOPO_DA_PLATAFORMA } from '../../utils/grafoDaEscola'
import TelaDoGrafo from '../teacher/TelaDoGrafo'

/**
 * Grafo BNCC da plataforma (adapt2learn#726): a marca `platform_admin` corrige
 * o grafo gerado, sem revisão prévia, e a correção vale para todas as escolas,
 * por baixo do ajuste de cada uma. A mesma tela do "Grafo da escola", com a
 * camada da plataforma. Não há "voltar a uma versão": desfaz-se religando ou
 * removendo, e tudo fica na trilha.
 */
const MODO_DA_PLATAFORMA = Object.freeze({
  camada: 'plataforma',
  titulo: 'Grafo da plataforma',
  voltarPara: '/admin',
  aviso: AVISO_DO_TOPO_DA_PLATAFORMA,
  dicaDoMotivo: 'Vai para a trilha da plataforma.',
  trilhaVazia: 'A plataforma ainda não corrigiu nada neste grafo.',
  rotuloDoMotivo: 'Motivo da correção',
  ler: lerGrafoDaPlataforma,
  ajustar: corrigirAresta,
  lerTrilha: lerTrilhaDaPlataforma,
  voltarVersao: null,
  podeVoltarVersao: () => false,
})

export default function GrafoDaPlataforma() {
  return <TelaDoGrafo modo={MODO_DA_PLATAFORMA} />
}

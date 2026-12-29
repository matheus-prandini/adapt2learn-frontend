// Pré-carregamento das telas do aluno (front #287), fora do App para ser testado
// sem DOM. Entra no bundle do aluno: só o necessário.
//
// As telas lazy do aluno têm poucos kB, mas numa rede de escola cada uma custa
// uma ida e volta no toque. Aqui elas baixam antes, com o navegador ocioso.

/**
 * As telas que o aluno abre depois de entrar, na ordem em que costumam vir.
 * O cadastro fica de fora: quem já tem conta de aluno não passa por ele. As de
 * professor e admin nunca entram aqui.
 */
export const TELAS_DO_ALUNO = ['report', 'questionnaire', 'mapa']

/**
 * O que adiantar para esta pessoa. Só conta de aluno; sem perfil (carregando,
 * deslogado, erro no /me) ou com economia de dados ligada no aparelho, nada.
 * @param {{ role?: string } | null | undefined} perfil
 * @param {{ saveData?: boolean } | null | undefined} [conexao] navigator.connection
 * @returns {string[]}
 */
export function telasParaAdiantar(perfil, conexao) {
  return perfil?.role === 'student' && conexao?.saveData !== true ? TELAS_DO_ALUNO : []
}

// Sem requestIdleCallback (Safari): tempo para o painel pintar e pedir os dados.
export const ESPERA_SEM_OCIOSO_MS = 2000

/**
 * A rede está de pé? Pergunta barata, antes de cada import. Navegador mais
 * antigo guarda a falha de um import() até a página recarregar: sem esta
 * conferência, uma queda curta durante o pré-carregamento quebraria a tela que o
 * aluno só abriria depois, com a rede já de volta.
 */
const redeDePe = async () => (await fetch('/', { method: 'HEAD', cache: 'no-store' })).ok

/**
 * Baixa uma tela por vez, cada uma num momento ocioso, para não disputar a rede
 * com o que o aluno está usando. Na primeira falha para, em silêncio: o lazy da
 * rota baixa a tela quando ela abrir, como sempre.
 * @param {Array<() => Promise<unknown>>} importadores
 * @param {any} [janela] só o teste passa
 * @param {() => Promise<boolean>} [conferirRede] só o teste passa
 * @returns {() => void} cancela o que ainda não começou
 */
export function adiantarNoOcioso(importadores, janela = window, conferirRede = redeDePe) {
  const temOcioso = typeof janela.requestIdleCallback === 'function'
  const fila = [...importadores]
  let marcado
  let cancelado = false

  const baixar = async () => {
    try {
      if (!(await conferirRede()) || cancelado) return
      await fila.shift()()
      marcar()
    } catch {
      // Silêncio de propósito: o aluno ainda não pediu esta tela.
    }
  }
  const marcar = () => {
    if (cancelado || fila.length === 0) return
    marcado = temOcioso
      ? janela.requestIdleCallback(baixar)
      : janela.setTimeout(baixar, ESPERA_SEM_OCIOSO_MS)
  }

  marcar()
  return () => {
    cancelado = true
    if (temOcioso) janela.cancelIdleCallback(marcado)
    else janela.clearTimeout(marcado)
  }
}

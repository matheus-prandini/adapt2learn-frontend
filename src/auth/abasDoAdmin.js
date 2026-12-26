// Quais abas do /admin cada conta vê (front #141). Esconder uma aba não
// afrouxa nem aperta nada: quem recusa é a API, como sempre. Isto só evita
// mostrar ao professor quatro abas que terminam num cadeado.
//
// O que a API abre para quem não tem a marca `platform_admin` (conferido nas
// próprias abas): métricas, alunos, sessões, jogos (só leitura, ver
// catalogoDeJogos.js) e, de Adaptação, a conferência do banco de itens e do
// banco de palavras (backend #189). Personalização (#190), Professores, Equipe
// e Escolas respondem 403 a quem não tem a marca, e Custo de IA, IA dos jogos, IA do professor, IA das questões e Simulação também (#124, #188, #221, #266). O school_admin aprova
// professores pela tela /escola, não por aqui.

export const ABAS_DE_TODOS = Object.freeze([
  'metrics',
  'students',
  'sessions',
  'games',
  'adaptacao',
])
export const ABAS_DA_PLATAFORMA = Object.freeze([
  'personalization',
  'professores',
  'equipe',
  'escolas',
  'custo-ia',
  'ia-jogos',
  'ia-professor',
  'ia-questoes',
  'simulacao',
])
export const TODAS_AS_ABAS = Object.freeze([...ABAS_DE_TODOS, ...ABAS_DA_PLATAFORMA])

export const AVISO_ABA_DA_PLATAFORMA =
  'Essa aba é da administração da plataforma. Abrimos as métricas para você.'

/**
 * As abas visíveis, na ordem da tela. `marca` vem de utils/catalogoDeJogos
 * ('sim' | 'nao' | 'erro' | null enquanto a sonda roda): só 'sim' mostra as
 * abas da plataforma.
 * @param {'sim' | 'nao' | 'erro' | null | undefined} marca
 * @returns {string[]}
 */
export function abasVisiveis(marca) {
  return marca === 'sim' ? [...TODAS_AS_ABAS] : [...ABAS_DE_TODOS]
}

/**
 * A aba que abre, a partir da pedida no endereço (`?aba=`). Aba escondida ou
 * desconhecida cai na primeira visível; a escondida vem com aviso, para não
 * cair em silêncio. Enquanto a marca não chegou (`null`) e a pedida é da
 * plataforma, `esperar` é true: decidir agora mandaria o admin para fora da
 * aba que ele pediu.
 * @param {{ pedida?: string | null, marca?: 'sim' | 'nao' | 'erro' | null }} entrada
 * @returns {{ aba: string, aviso: string | null, esperar: boolean }}
 */
export function abaInicial({ pedida = null, marca = null } = {}) {
  const visiveis = abasVisiveis(marca)
  const primeira = visiveis[0]
  if (!pedida) return { aba: primeira, aviso: null, esperar: false }
  if (visiveis.includes(pedida)) return { aba: pedida, aviso: null, esperar: false }
  if (ABAS_DA_PLATAFORMA.includes(pedida)) {
    if (marca === null || marca === undefined) return { aba: primeira, aviso: null, esperar: true }
    return { aba: primeira, aviso: AVISO_ABA_DA_PLATAFORMA, esperar: false }
  }
  return { aba: primeira, aviso: null, esperar: false }
}

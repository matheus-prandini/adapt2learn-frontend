// Regras da aba Simulação (fe#266), fora dos componentes para serem testadas
// sem DOM. A régua (o que é "achou" e "alarme falso") roda uma vez, no
// executor da rodada, e chega gravada pela API (adapt2learn#725): aqui só se
// conta e se classifica o que foi gravado. Só dado sintético.

/** @typedef {import('../api/simulacaoApi').Rodada} Rodada */
/** @typedef {import('../api/simulacaoApi').Perfil} Perfil */
/** @typedef {import('../api/simulacaoApi').Sessao} Sessao */
/** @typedef {import('../api/simulacaoApi').Diagnostico} Diagnostico */
/** @typedef {import('../api/simulacaoApi').Contagem} Contagem */

/** As colunas do histórico, na ordem das versões. */
export const VERSOES = Object.freeze(['Padrão', 'v1', 'v2', 'v3', 'v4'])

/** O que o simulador grava como `motivo`, em português de gente. */
export const MOTIVOS = Object.freeze({
  sabe: 'sabia',
  chute: 'chutou',
  regra: 'erro sistemático',
  descuido: 'descuido',
  evitacao: 'desistiu (resposta rápida)',
})

/**
 * O nome curto de um método: `padrao` → Padrão, `…report_generator@evidencia3`
 * → v3 (`@evidencia` sozinho é a v1). Outro método fica com o que vem depois
 * do `@`.
 * @param {string} id
 */
export function nomeDoMetodo(id) {
  if (id === 'padrao' || id === 'gravado_na_escola') return 'Padrão'
  const m = /@evidencia(\d*)$/.exec(id ?? '')
  if (m) return `v${m[1] || '1'}`
  const depois = String(id ?? '').split('@')
  return depois.length > 1 ? depois[depois.length - 1] : String(id ?? '')
}

/** @param {Contagem | null | undefined} c */
export function percentual(c) {
  return c && c.n ? Math.round((100 * c.k) / c.n) : 0
}

/** @param {Contagem | null | undefined} c */
export function fracao(c) {
  return c ? `${c.k}/${c.n}` : '—'
}

/**
 * O estado de um método numa sessão, para a bolinha do Debug:
 * `falso` (alarme falso sem evidência), `perdeu` (deixou passar a fraqueza
 * plantada), `evidencia` (só apontou algo que o aluno errou metade ou mais
 * nesta sessão) ou `certo`. Nessa ordem de gravidade.
 * @param {Diagnostico} d
 * @returns {'falso' | 'perdeu' | 'evidencia' | 'certo'}
 */
export function estadoDoMetodo(d) {
  if (d.falsoSem.length) return 'falso'
  if (d.achou === false) return 'perdeu'
  if (d.falsoCom.length) return 'evidencia'
  return 'certo'
}

/** Os métodos não chegaram ao mesmo estado nesta sessão. @param {Sessao} s */
export function discordam(s) {
  return new Set(s.diags.map(estadoDoMetodo)).size > 1
}

/**
 * Por perfil e método: sessões com alarme falso (régua oficial), só sem
 * evidência, só com evidência (sem nenhum sem evidência), e achou.
 * @param {Perfil} perfil
 * @param {number} m índice do método
 */
export function contasDoPerfil(perfil, m) {
  const t = { falso: 0, falsoSem: 0, falsoCom: 0, achou: 0, comPlantada: 0, n: 0 }
  for (const s of perfil.sessoes) {
    const d = s.diags[m]
    t.n += 1
    if (d.falso.length) t.falso += 1
    if (d.falsoSem.length) t.falsoSem += 1
    else if (d.falsoCom.length) t.falsoCom += 1
    if (d.achou !== null) {
      t.comPlantada += 1
      if (d.achou) t.achou += 1
    }
  }
  return t
}

/** A soma de {@link contasDoPerfil} em todos os perfis. @param {Rodada} r @param {number} m */
export function contasDaRodada(r, m) {
  const t = { falso: 0, falsoSem: 0, falsoCom: 0, achou: 0, comPlantada: 0, n: 0 }
  for (const p of r.perfis) {
    const c = contasDoPerfil(p, m)
    for (const k of Object.keys(t)) t[k] += c[k]
  }
  return t
}

/**
 * O placar de cada método: as contas, a régua oficial, o selo do McNemar
 * contra o primeiro e o custo por sessão.
 * @param {Rodada} r
 */
export function placar(r) {
  const base = contasDaRodada(r, 0)
  return r.metodos.map((m, i) => {
    const c = contasDaRodada(r, i)
    const est = r.estatistica?.porMetodo[m.id] ?? null
    const contra = i === 0 ? null : (est?.contra ?? null)
    return {
      id: m.id,
      nome: nomeDoMetodo(m.id),
      referencia: i === 0,
      falsoSem: { k: c.falsoSem, n: c.n },
      falsoCom: { k: c.falsoCom, n: c.n },
      falso: { k: c.falso, n: c.n },
      achou: c.comPlantada ? { k: c.achou, n: c.comPlantada } : null,
      // Pontos percentuais contra o primeiro (nulo no primeiro).
      delta:
        i === 0
          ? null
          : {
              falsoSem:
                percentual({ k: c.falsoSem, n: c.n }) - percentual({ k: base.falsoSem, n: base.n }),
              falso: percentual({ k: c.falso, n: c.n }) - percentual({ k: base.falso, n: base.n }),
              achou:
                c.comPlantada && base.comPlantada
                  ? percentual({ k: c.achou, n: c.comPlantada }) -
                    percentual({ k: base.achou, n: base.comPlantada })
                  : null,
            },
      selos: contra
        ? [
            contra.falso && {
              metrica: 'alarme falso (régua oficial)',
              real: contra.falso.p < 0.05,
            },
            contra.falsoSem && {
              metrica: 'alarme falso sem evidência',
              real: contra.falsoSem.p < 0.05,
            },
            contra.achou && { metrica: 'achou', real: contra.achou.p < 0.05 },
          ].filter(Boolean)
        : [],
      semTeste: i > 0 && !contra,
      custoPorSessao: m.custoUsd !== null && c.n ? m.custoUsd / c.n : null,
    }
  })
}

/**
 * A frase do título: a conclusão do último método contra o primeiro.
 * @param {Rodada} r
 */
export function tituloDaRodada(r) {
  if (r.metodos.length < 2) return `Rodada ${r.rotulo}`
  const [b, l] = [placar(r)[0], placar(r).at(-1)]
  const fb = b.falso
  const fl = l.falso
  const ab = b.achou
  const al = l.achou
  const cmp =
    !ab || !al
      ? ''
      : al.k === ab.k
        ? 'tanto quanto'
        : al.k > ab.k
          ? 'mais que'
          : 'quase tanto quanto'
  if (fl.k < fb.k) {
    const resto = cmp ? ` e acha as fraquezas ${cmp} o ${b.nome}` : ''
    return `${l.nome} corta o alarme falso de ${fb.k} para ${fl.k} em ${fl.n} sessões${resto}`
  }
  return `${l.nome} tem ${fl.k} alarmes falsos em ${fl.n} sessões, contra ${fb.k} do ${b.nome}`
}

/** Pontos de problema de um diagnóstico, para "melhor" e "pior". @param {Diagnostico} d */
function problemas(d) {
  return (d.falsoSem.length ? 1 : 0) + (d.achou === false ? 1 : 0)
}

/**
 * Onde o último método e o primeiro discordam: sessões em que o último teve
 * menos problema (menos alarme falso sem evidência, ou achou o que o outro
 * deixou passar) e sessões em que teve mais.
 * @param {Rodada} r
 */
export function ondeDiscordam(r) {
  const melhor = []
  const pior = []
  const ultimo = r.metodos.length - 1
  r.perfis.forEach((perfil, p) =>
    perfil.sessoes.forEach((sessao, s) => {
      const a = problemas(sessao.diags[0])
      const b = problemas(sessao.diags[ultimo])
      const item = { p, s, perfil, sessao, primeiro: sessao.diags[0], ultimo: sessao.diags[ultimo] }
      if (b < a) melhor.push(item)
      else if (b > a) pior.push(item)
    })
  )
  return { melhor, pior }
}

/**
 * Uma linha curta do que o método fez na sessão.
 * @param {Diagnostico} d
 * @param {(h: string) => string} nome nome da habilidade
 */
export function resumoDoDiagnostico(d, nome) {
  const partes = [
    d.falsoSem.length ? `alarme falso em ${d.falsoSem.map(nome).join(', ')}` : '',
    d.falsoCom.length ? `sinal com evidência em ${d.falsoCom.map(nome).join(', ')}` : '',
    d.achou === false ? 'deixou passar a fraqueza' : '',
  ].filter(Boolean)
  return partes.join('; ') || 'certo'
}

/**
 * Os insights que citam a habilidade, pela atribuição que a rodada gravou.
 * Rodada sem atribuição por insight: nulo (a tela mostra os textos à parte).
 * @param {Diagnostico} d
 * @param {string} h
 */
export function insightsDaHabilidade(d, h) {
  if (d.insights.some(i => i.citadas === null)) return null
  return d.insights.filter(i => /** @type {string[]} */ (i.citadas).includes(h))
}

/** Os insights que não citam habilidade nenhuma da lista. @param {Diagnostico} d */
export function insightsSemHabilidade(d) {
  return d.insights.filter(i => i.citadas !== null && i.citadas.length === 0)
}

/** A rodada gravou a atribuição de cada insight. @param {Diagnostico} d */
export function temAtribuicao(d) {
  return d.insights.every(i => i.citadas !== null)
}

/**
 * Como um método tratou uma habilidade na sessão: o tom do bloco e o rótulo.
 * @param {Diagnostico} d
 * @param {string} h
 * @param {boolean} plantada a habilidade é a fraqueza plantada do perfil
 * @returns {{ tom: 'falso' | 'evidencia' | 'acertou' | 'citou' | 'perdeu' | 'nao-citou', rotulo: string }}
 */
export function statusDaHabilidade(d, h, plantada) {
  const citou = d.citadas.includes(h)
  if (citou && d.falsoSem.includes(h)) return { tom: 'falso', rotulo: 'alarme falso' }
  if (citou && d.falsoCom.includes(h)) return { tom: 'evidencia', rotulo: 'sinal com evidência' }
  if (citou && plantada) return { tom: 'acertou', rotulo: 'acertou' }
  if (citou) return { tom: 'citou', rotulo: 'citou' }
  if (plantada) return { tom: 'perdeu', rotulo: 'deixou passar' }
  return { tom: 'nao-citou', rotulo: 'não citou' }
}

/** As respostas da sessão de uma habilidade (nulo se a rodada não gravou). @param {Sessao} s @param {string} h */
export function respostasDaHabilidade(s, h) {
  return s.respostas ? s.respostas.filter(r => r.habilidade === h) : null
}

/**
 * A linha do histórico de uma rodada: por versão, alarme falso e achou.
 * @param {import('../api/simulacaoApi').ResumoDaRodada} resumo
 */
export function linhaDoHistorico(resumo) {
  /** @type {Record<string, { falso: Contagem | null, falsoSem: Contagem | null, achou: Contagem | null }>} */
  const porVersao = {}
  for (const m of resumo.metodos) {
    porVersao[nomeDoMetodo(m.id)] = { falso: m.falso, falsoSem: m.falsoSem, achou: m.achou }
  }
  return {
    runId: resumo.runId,
    rotulo: resumo.rotulo,
    quando: resumo.quando,
    sessoes: resumo.sessoes,
    porVersao,
  }
}

/**
 * Dólares com 4 casas (custo por sessão é de centavos).
 * @param {number | null} v
 */
export function dolaresPorSessao(v) {
  return v === null ? '' : `US$ ${v.toFixed(4)} por sessão`
}

/** Data e hora curtas, em pt-BR. @param {string} iso */
export function quandoCurto(iso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

/**
 * O que a aba guarda no endereço, além de `?aba=simulacao`: a rodada, a vista
 * (Visão geral ou Debug), o perfil e a sessão abertos no Debug e o filtro.
 * Valor fora do esperado vira o padrão.
 * @param {string} search
 */
export function lerEndereco(search) {
  const q = new URLSearchParams(search)
  const n = v => {
    const x = Number(v)
    return Number.isInteger(x) && x >= 0 ? x : 0
  }
  return {
    rodada: q.get('rodada') || null,
    vista: q.get('vista') === 'debug' ? 'debug' : 'geral',
    perfil: n(q.get('perfil')),
    sessao: n(q.get('sessao')),
    discordam: q.get('discordam') === '1',
  }
}

/**
 * O endereço com a mudança, sempre em `?aba=simulacao` e só com o que difere
 * do padrão (endereço curto para colar no chat).
 * @param {string} search
 * @param {Partial<ReturnType<typeof lerEndereco>>} mudanca
 */
export function escreverEndereco(search, mudanca) {
  const e = { ...lerEndereco(search), ...mudanca }
  const q = new URLSearchParams({ aba: 'simulacao' })
  if (e.rodada) q.set('rodada', e.rodada)
  if (e.vista === 'debug') {
    q.set('vista', 'debug')
    q.set('perfil', String(e.perfil))
    q.set('sessao', String(e.sessao))
    if (e.discordam) q.set('discordam', '1')
  }
  return `?${q.toString()}`
}

/**
 * Quanto a célula do mapa pesa (0 a 1): fração de sessões com alarme falso
 * sem evidência. É a régua que o Matheus escolheu ler primeiro (19/12).
 * @param {{ falsoSem: number, n: number }} c
 */
export function pesoDaCelula(c) {
  return c.n ? Math.min(1, c.falsoSem / c.n) : 0
}

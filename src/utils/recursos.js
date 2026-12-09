// Recursos por escola (adapt2learn#415, ADR 0013 passo 5 do backend, front
// #182): tela ou funcionalidade nova entra desligada e só aparece na escola
// que tem o recurso ligado pelo admin da plataforma. A lista vem em
// `recursos_ligados` da oferta da escola (aluno, já normalizada em
// `recursosLigados` por normalizarOferta) ou do /me (equipe). Os nomes
// válidos estão em app/core/recursos_conhecidos.py, no backend.
//
// Na dúvida, desligado: sem a chave, com erro na leitura, lista estranha ou
// nome que não está lá, o recurso não aparece.

/**
 * @param {string} nome nome do recurso, como em recursos_conhecidos.py
 * @param {{ recursosLigados?: unknown, recursos_ligados?: unknown } | null | undefined} fonte
 *   a oferta normalizada (aluno) ou o perfil do /me (equipe)
 * @returns {boolean}
 */
export function recursoLigado(nome, fonte) {
  if (typeof nome !== 'string' || nome.trim() === '' || !fonte || typeof fonte !== 'object') {
    return false
  }
  const lista = Array.isArray(fonte.recursosLigados)
    ? fonte.recursosLigados
    : fonte.recursos_ligados
  return Array.isArray(lista) && lista.includes(nome)
}

// Mensagem que o aluno lê quando entrar ou se cadastrar dá errado (#59).
//
// O erro do Firebase Auth traz `code` ("auth/…") e uma frase do SDK em inglês
// ("Firebase: Error (auth/…)."), que antes ia direto para a tela. Aqui o código
// vira frase curta em português, e código desconhecido vira frase genérica:
// o texto do SDK nunca chega ao aluno. Erro da API (`ApiError`, com `status`)
// já vem em português de `mapApiError` e passa como está.

const POR_CODIGO = {
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/wrong-password': 'E-mail ou senha incorretos.',
  'auth/user-not-found': 'E-mail ou senha incorretos.',
  'auth/invalid-email': 'Esse e-mail não parece válido. Confira o que foi digitado.',
  'auth/missing-password': 'Digite a sua senha.',
  'auth/email-already-in-use': 'Já existe uma conta com esse e-mail. Tente entrar.',
  'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
  'auth/popup-closed-by-user': 'A janela do Google foi fechada antes de terminar. Tente de novo.',
  'auth/cancelled-popup-request':
    'A janela do Google foi fechada antes de terminar. Tente de novo.',
  'auth/popup-blocked':
    'O navegador bloqueou a janela do Google. Permita janelas para este site e tente de novo.',
  'auth/too-many-requests': 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.',
  'auth/network-request-failed': 'Sem conexão com a internet. Confira a rede e tente de novo.',
  'auth/user-disabled': 'Esta conta está desativada. Fale com o professor.',
}

export const ERRO_GENERICO_DE_AUTH = 'Não foi possível concluir agora. Tente de novo.'

/**
 * @param {unknown} err
 * @returns {string}
 */
export function mensagemDeErroDeAuth(err) {
  const e = /** @type {{ code?: unknown, status?: unknown, message?: unknown }} */ (err ?? {})
  if (typeof e.code === 'string' && e.code.startsWith('auth/')) {
    return POR_CODIGO[e.code] ?? ERRO_GENERICO_DE_AUTH
  }
  if (typeof e.status === 'number' && typeof e.message === 'string' && e.message.trim()) {
    return e.message
  }
  return ERRO_GENERICO_DE_AUTH
}

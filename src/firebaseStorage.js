import { getDownloadURL, getStorage, ref } from 'firebase/storage'
import { app } from './firebase'

// Fora de firebase.js de propósito (front #284): só a grade de jogos e as telas
// de jogo do admin usam o Storage. Importado direto por uma tela eager, ele
// volta para a carga inicial do aluno.
const storage = getStorage(app)

/** URL pública de um arquivo do Storage. Rejeita se não existe ou não pode ler. */
export const urlDoArquivo = caminho => getDownloadURL(ref(storage, caminho))

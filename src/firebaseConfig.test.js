import { describe, expect, it } from 'vitest'
import { PRODUCAO, resolverFirebaseConfig } from './firebaseConfig'

const HOMOLOGACAO = {
  VITE_FIREBASE_API_KEY: 'chave-web-de-teste',
  VITE_FIREBASE_AUTH_DOMAIN: 'projeto-de-teste.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'projeto-de-teste',
  VITE_FIREBASE_STORAGE_BUCKET: 'projeto-de-teste.firebasestorage.app',
}

describe('resolverFirebaseConfig', () => {
  it('sem nenhuma variável, é a configuração de produção de antes', () => {
    expect(resolverFirebaseConfig({})).toEqual(PRODUCAO)
    expect(resolverFirebaseConfig()).toEqual(PRODUCAO)
    expect(PRODUCAO.projectId).toBe('adapt2learn-api')
    expect(PRODUCAO.storageBucket).toBe('adapt2learn-api.firebasestorage.app')
  })

  it('com as quatro variáveis, usa só o que foi passado', () => {
    expect(resolverFirebaseConfig(HOMOLOGACAO)).toEqual({
      apiKey: 'chave-web-de-teste',
      authDomain: 'projeto-de-teste.firebaseapp.com',
      projectId: 'projeto-de-teste',
      storageBucket: 'projeto-de-teste.firebasestorage.app',
    })
  })

  it('variáveis vazias ou só espaço contam como ausentes', () => {
    const vazias = Object.fromEntries(Object.keys(HOMOLOGACAO).map(k => [k, '  ']))
    expect(resolverFirebaseConfig(vazias)).toEqual(PRODUCAO)
  })

  it('mistura de ambientes falha alto e diz o que falta', () => {
    const semBucket = { ...HOMOLOGACAO, VITE_FIREBASE_STORAGE_BUCKET: '' }
    expect(() => resolverFirebaseConfig(semBucket)).toThrow(/VITE_FIREBASE_STORAGE_BUCKET/)
  })

  it('não devolve o objeto congelado de produção (quem chama pode mexer na cópia)', () => {
    const cfg = resolverFirebaseConfig({})
    expect(cfg).not.toBe(PRODUCAO)
  })
})

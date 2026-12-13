// front #258 (adapt2learn#668): as proibições rígidas (segredo, deploy, push
// forçado ou na main) são travas de máquina em .claude/settings.json. Este
// teste falha se alguma sumir num refactor.
import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'

const config = JSON.parse(
  readFileSync(new URL('../.claude/settings.json', import.meta.url), 'utf8')
)
const negadas = config?.permissions?.deny ?? []

describe('.claude/settings.json: travas de máquina (#258)', () => {
  test.each([
    ['ler .env', 'Read(./.env)'],
    ['ler .env.local e afins', 'Read(./.env.*)'],
    ['ler .env em subpasta', 'Read(**/.env.*)'],
    ['ler service account', 'Read(**/*service-account*.json)'],
    ['ler settings.local.json', 'Read(./.claude/settings.local.json)'],
    ['firebase deploy', 'Bash(firebase deploy:*)'],
    ['firebase deploy pelo npx', 'Bash(npx firebase-tools deploy:*)'],
    ['gcloud run deploy', 'Bash(gcloud run deploy:*)'],
    ['gcloud functions deploy', 'Bash(gcloud functions deploy:*)'],
    ['gsutil', 'Bash(gsutil:*)'],
    ['docker build', 'Bash(docker build:*)'],
    ['push forçado', 'Bash(git push --force:*)'],
    ['push forçado curto', 'Bash(git push -f:*)'],
    ['push na main', 'Bash(git push origin main:*)'],
  ])('nega %s', (_nome, regra) => {
    expect(negadas).toContain(regra)
  })

  test('não libera nada por allow (as travas não têm exceção aqui)', () => {
    expect(config?.permissions?.allow ?? []).toEqual([])
  })
})

<!--
Corpo de PR do time. A seção Autoauditoria é obrigatória (ADR 0005 do backend, P0):
sem ela a PR volta sem revisão. Checklist em docs/AUDITORIA_DE_MERGE.md, no backend.
Nenhum dado de aluno aqui: nada de nome, data de nascimento, uid ou e-mail.
-->

Thread: <nome da thread que escreveu> <!-- obrigatório, fora deste comentário: o check "linha Thread" recusa sem ele (#256) -->

## O que muda e por quê

**Valor:** <para quem> — <o que a pessoa ganha ou o que isto destrava para ela> <!-- princípio 12 do CLAUDE.md do backend -->

Fecha #<issue>. <!-- rótulo pronto-para-implementar posto por quem? -->

## Autoauditoria

**Sha auditado:** `<sha>` · **Faixa proposta:** 1 / 2 / 3

### 1. Escopo e gatilhos

- [ ] Faz o que a issue pede, e nada além.
- Gatilhos da faixa 3 (ADR 0005): <!-- para cada um: "não se aplica, porque…" ou "se aplica" -->

### 2. Mecânico, rodado por mim neste sha

```
npm ci:            <ok>
npm test:          <N passed>
npm run lint:      <erros / warnings>
format:check:      <saída>
npm run build:     <ok; tamanho do chunk inicial do aluno>
npm run typecheck: <saída>
```

### 3. O teste que prova

- Teste novo: `<arquivo › teste>`
- Falhando na base (controle negativo):

```
<saída>
```

### 4. Regra alterada está em módulo puro, testado sem DOM?

<!-- caminho do módulo e do teste -->

### 5. Casos de borda (AUDITORIA_DE_MERGE 4.1–4.8)

<!-- um por linha: coberto por <teste> / não se aplica, porque… -->

### 6. O que o aluno vê

<!-- "nada muda", com a prova, ou o que muda (tela do fluxo do aluno = gatilho 1) -->

**Visível às escolas? Qual recurso desliga?**
<!-- "não" (nada aparece na tela), ou o nome (app/core/recursos_conhecidos.py, no backend) que `recursoLigado` (src/utils/recursos.js) confere para esconder a tela até o recurso ser ligado escola a escola (#182, adapt2learn#415) -->

### 7. Rollback

<!-- como desfazer -->

### 8. Não verificado

<!-- o que eu não consegui conferir, nomeado -->

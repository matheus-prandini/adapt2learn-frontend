# Fluxos do usuário: levantamento de 08/12/2026

Levantamento pedido na #45: como cada público anda pela plataforma hoje, onde
o caminho tropeça e o que vale mudar. Derivado do código da `main` em
08/12/2026, não de teste com usuário: cada ponto cita o arquivo e a linha de
onde saiu. Proposta aqui é candidata, não decisão; a que valer vira issue
própria com `triagem`.

## 1. Aluno

```
/login ─► / (painel) ─► /select ─► /warmup ─► jogo (bundle externo) ─► /report ─► /questionnaire ─► /
  │                         │         └── pulado no grupo3 ou se o jogo não tem aquecimento
  └── /register             └── escolhe jogo → disciplina → subárea → "Iniciar jogo"
```

| passo        | tela                | o que acontece                                                                                                                          |
| ------------ | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| cadastro     | `Register.jsx`      | nome, e-mail, senha, data de nascimento, papel, escola (texto livre com sugestões) e série (obrigatória para aluno)                     |
| entrada      | `Login.jsx`         | Google ou e-mail; sem cadastro no backend (404) desloga e manda ao registro; volta para a rota que pediu (ex.: `/report` vindo do jogo) |
| painel       | `Dashboard.jsx`     | cartão "Jogar agora" leva a `/select`                                                                                                   |
| seleção      | `GameSelect.jsx`    | escolhe jogo, disciplina e subárea; cria a sessão e segue para o aquecimento ou direto ao jogo (`:162`)                                 |
| aquecimento  | `Warmup.jsx`        | mostra um exemplo, grava e abre o jogo por navegação completa (`urlDoJogo`)                                                             |
| relatório    | `Report.jsx`        | aberto pelo jogo com `session_number`; sem sessão mostra aviso e "Voltar ao painel"                                                     |
| questionário | `Questionnaire.jsx` | três perguntas; sem sessão válida não envia                                                                                             |

### Pontos de atrito

**A1. Erro de login e de cadastro sai em inglês, em texto técnico.**
`Login.jsx:54` e `:70` montam `'Erro ao entrar: ' + err.message`, e
`Register.jsx:70` e `:104` mostram `err.message` direto. Quando o erro vem do
Firebase Auth (senha errada, e-mail já usado, senha curta, popup fechado),
`err.message` é a frase do SDK, do tipo `Firebase: Error (auth/…)`. Para um
aluno menor, numa tela que ele precisa vencer sozinho, isso é bloqueio, não
detalhe. É o primeiro passo de todo fluxo.

**A2. Falha ao salvar o aquecimento deixa o aluno sem saída.**
Quando o exemplo não carrega, a tela oferece "Pular aquecimento e jogar"
(`Warmup.jsx:126`). Quando o exemplo carrega mas o `POST /warmup_responses`
falha, só aparece um toast com a mensagem crua (`Warmup.jsx:104`) e o botão
continua "Concluir e jogar", que tenta gravar de novo. Com a rede caindo, o
aluno fica preso antes do jogo.

**A3. Mensagem crua do backend em toast.** `GameSelect.jsx:183` concatena
`'Erro ao iniciar sessão: ' + err.message`. O `mapApiError` já traduz os
status comuns, mas qualquer `detail` do backend chega ao aluno como veio.

**A4. A escola é texto livre.** `Register.jsx:188` usa um `datalist`: a
sugestão ajuda, mas nada impede digitar "E.E. Messias" e criar outra escola.
O conserto estrutural é o código de turma (backend #122, front #34); até lá,
vale saber que um erro de digitação no cadastro tira o aluno do catálogo da
escola dele (ver o aviso de "nenhum conteúdo" em `GameSelect.jsx:355`).

**A5. O relatório só se abre pelo jogo.** O painel não tem caminho para o
relatório da última sessão: `Report.jsx` exige `session_number` na URL, e só o
jogo a monta. Fechar a aba do jogo antes de ele redirecionar perde o
relatório daquela sessão para o aluno. É decisão de produto (o que o aluno
deve rever, e quando), não bug.

## 2. Professor

```
/ ─► /creation ─┬─ Documentos: enviar PDF → gerar exemplos (polling) → revisar/remover
                └─ Desafios de palavra: definir contexto → criar → lista (polling)
```

Professor recém-cadastrado entra como `teacher_pending` e vê um aviso no
painel (`Dashboard.jsx:18`) até um admin aprovar na aba Professores.

**P1. Mesma classe do A3.** `DocumentsSection.jsx:171` e `:197` mostram
`err.message` em toast. Menos grave que no aluno (o público lê o técnico), mas
sem padrão.

**P2. Texto do react-dropzone em inglês.** `NewGameForm.jsx:32`, `:50` e
`GameDetails.jsx:49` mostram `errors[0].message` da biblioteca, que vem em
inglês ("File type must be …").

## 3. Admin e pesquisador

`/admin` tem seis abas (`Admin.jsx`): Métricas, Alunos, Sessões, Jogos,
Adaptação e Professores; o deploy de jogo vive em `/admin/games/new` e
`/admin/games/:id`. Os fluxos sensíveis (ativação de onda, alocação, banco de
palavras) já têm confirmação por frase e estado de acesso por papel
(`acessoRestrito.js`). Nada novo a relatar aqui neste passe.

## Propostas, em ordem

| #   | proposta                                                                            | critério de aceite                                                                                                                                                                                                                                                                                                                                                                                             | custo               |
| --- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| 1   | **Traduzir erro do Firebase Auth** (A1) num módulo puro, usado por Login e Register | cada código comum (`auth/invalid-credential`, `auth/wrong-password`, `auth/user-not-found`, `auth/email-already-in-use`, `auth/weak-password`, `auth/invalid-email`, `auth/popup-closed-by-user`, `auth/too-many-requests`, `auth/network-request-failed`) vira frase curta em português; código desconhecido vira frase genérica, nunca o texto do SDK; teste sem DOM cobre cada código e o controle negativo | pequeno             |
| 2   | **Saída quando o aquecimento não grava** (A2)                                       | depois de uma falha de gravação, a tela mostra "Pular aquecimento e jogar" além de tentar de novo; teste do módulo que decide o estado                                                                                                                                                                                                                                                                         | pequeno             |
| 3   | Padrão único para erro em toast (A3, P1, P2)                                        | nenhum `toast.error` concatena `err.message` cru; dropzone em português                                                                                                                                                                                                                                                                                                                                        | médio, várias telas |
| 4   | Caminho do painel ao último relatório (A5)                                          | decisão de produto antes                                                                                                                                                                                                                                                                                                                                                                                       | depende da rota     |

A 1 e a 2 são as de maior alcance pelo menor custo: tocam o primeiro e o
último passo antes do jogo, que todo aluno atravessa.

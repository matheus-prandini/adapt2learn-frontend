# Fluxos do usuário: jornadas de 09/12/2026

Mapa de como cada público anda pela plataforma, passo a passo, onde o caminho
tropeça e o que já tem teste de ponta a ponta (E2E). Atualiza o levantamento de
08/12 (#45), agora com as telas que entraram depois: turma e código, Minha
escola, equipe, contrato da escola e oferta.

**Com as capturas de cada tela:** artifact "Jornadas do Adapt2Learn" (link na
thread do projeto). As telas são da `main` de 09/12, rodando localmente com o
Firebase e a API simulados e **só dado sintético**. O que depende do conteúdo do
backend (quais jogos, palavras, imagens) não está representado com fidelidade.

Atrito aqui é candidato, não decisão: o produto prioriza, e o que valer vira
issue própria com `triagem`.

## O que mudou desde 08/12

- **A1** (erro do Firebase em inglês) está resolvido: senha errada mostra
  "E-mail ou senha incorretos.".
- **A2** e **AL5** (aquecimento) deixaram de existir: a tela saiu em 25/12/2026,
  por decisão do Matheus (front #270).
- **A4** (escola em texto livre) tem agora o código da turma como saída, mas o
  cadastro continua pedindo a escola (ver AL8) e o aluno sem escola não é
  levado até o código (ver AL2).
- **A5** (relatório só pelo jogo) segue aberto (AL7).
- **Mapa do aluno** (26/12/2026, front #281 e #282): a ficha do aluno abre com
  as maiores dificuldades e troca a tabela por habilidade pelo mapa semana a
  semana. O aluno ganha a tela "Seu mapa" (passo 17), desligada até a escola
  ligar o recurso `mapa_do_aluno` e fechada em escola com estudo.

## Aluno

_criança ou adolescente, muitas vezes no tablet ou no Chromebook da escola, com internet ruim._

```
login → painel → (código da turma) → escolher jogo → disciplina e subárea → jogo → relatório → questionário
```

**Esforço:** 5 toques do painel até o jogo (Começar, jogo, disciplina, subárea, Iniciar jogo). Disciplina e subárea se escolhem sozinhas quando só há uma opção.

| #   | tela                 | o que acontece                                                                                                                                                                                                            | atrito   |
| --- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| 1   | Entrada              | Google ou e-mail. A aba de e-mail fica a um toque.                                                                                                                                                                        |          |
| 2   | Senha errada         | A mensagem já sai em português ("E-mail ou senha incorretos."). O atrito A1 do levantamento de 08/12 está resolvido.                                                                                                      |          |
| 3   | Cadastro             | Nome, e-mail, senha duas vezes, data de nascimento, papel, série e escola em texto livre com sugestões.                                                                                                                   | AL8      |
| 4   | Painel               | Jogar agora domina a tela. Meta da semana aparece quando a escola liga a meta. O cartão do código da turma fica embaixo.                                                                                                  | AL1      |
| 5   | Código errado        | Erro curto, em vermelho, logo abaixo do campo.                                                                                                                                                                            |          |
| 6   | Código certo         | "Pronto! Você está na turma 6º A." O cartão continua no painel depois disso.                                                                                                                                              | AL1      |
| 7   | Aluno sem escola     | Quem se cadastrou com escola digitada errada chega aqui ao tocar em Jogar agora.                                                                                                                                          | AL2      |
| 8   | Escolher jogo        | Grade de jogos da escola, já filtrada pela oferta da escola.                                                                                                                                                              |          |
| 9   | Preparar sessão      | Disciplina e subárea. O campo já abre em vermelho, antes de qualquer toque.                                                                                                                                               | AL3      |
| 10  | Pronto para iniciar  | Com as duas escolhidas, o botão acende.                                                                                                                                                                                   |          |
| 11  | Jogo                 | Navegação completa para o bundle externo, com os seis parâmetros na URL (aqui, um jogo de mentira que mostra a query).                                                                                                    |          |
| 12  | Relatório            | Aberto pelo jogo no fim. Chama a IA para o diagnóstico. Precisão, tempo médio, pontos de evolução e questões.                                                                                                             | AL6, AL7 |
| 13  | Relatório sem sessão | Quem abre /report sem a sessão na URL só tem "Voltar ao painel".                                                                                                                                                          | AL7      |
| 14  | Questionário         | Três perguntas fixas e sugestão livre.                                                                                                                                                                                    | AL9      |
| 15  | No celular (390 px)  | O topo aperta: o nome quebra em duas linhas ao lado do sair.                                                                                                                                                              | AL10     |
| 16  | Jogos no celular     | Duas colunas, nomes quebram bem.                                                                                                                                                                                          |          |
| 17  | Seu mapa             | Cartão no painel, só com o recurso `mapa_do_aluno` ligado e sem estudo na escola. Mostra o que vai bem, o que treinar agora, o que avança e o que falta descobrir, sem número nem erro, com "Ouvir" e "Escolher um jogo". |          |

## Professor

_professor aprovado da escola._

```
painel → Turmas e códigos → criar turma → gerar código → projetar · Minha turma → escolher turma → painel · Área de criação → contexto → documentos ou palavras · Administração
```

**Esforço:** Criar uma turma pronta para os alunos leva 2 passos (nome e Criar turma): a turma já nasce com código. Projetar é opcional.

| #   | tela                        | o que acontece                                                                                                                                                                                                                                                              | atrito |
| --- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1   | Antes da aprovação          | Professor recém-cadastrado vê o aviso de espera. Não diz quem aprova nem quanto demora.                                                                                                                                                                                     | PR0    |
| 2   | Painel                      | Jogar agora, Minha turma, Turmas e códigos, Área de criação e Administração.                                                                                                                                                                                                |        |
| 3   | Minhas turmas               | Formulário de turma nova no topo e um cartão por turma com o código grande.                                                                                                                                                                                                 |        |
| 4   | Turma criada                | No backend real, a turma já nasce com código (POST /classes gera o código). Nesta captura ela aparece sem código porque a API simulada não devolvia um: é efeito da simulação, não da plataforma.                                                                           |        |
| 5   | Trocar código               | Para turma que já tem código, uma confirmação explica que o anterior deixa de valer. Bom.                                                                                                                                                                                   |        |
| 6   | Código gerado               | Código de 6 dígitos com validade.                                                                                                                                                                                                                                           |        |
| 7   | Projetar                    | Tela cheia para a lousa. Bom.                                                                                                                                                                                                                                               |        |
| 8   | Minha turma                 | Com duas turmas ou mais, abre na última turma vista neste aparelho ou na mais recente (front #150).                                                                                                                                                                         |        |
| 9   | Painel da turma             | Quem jogou, quem precisa de ajuda, acerto por habilidade (descrição curta ao lado do código BNCC, back #355 e front #137) e meta da semana. Janela fixa de 7 dias, sem semana anterior nem ficha do aluno (back #536). Na escola do Gael, o acerto não aparece (back #538). |        |
| 10  | Área de criação: documentos | O contexto (jogo, disciplina, subárea) vem antes de tudo. Cada documento diz de onde vieram as questões, em português simples (front #155).                                                                                                                                 |        |
| 11  | Questões do documento       | Raciocínio, fórmula, solução e alternativas. A fórmula sai como JSON. Só dá para excluir a questão, não corrigir (back #537).                                                                                                                                               | PR5    |
| 12  | Desafios de palavras        | Com o contexto escolhido, a lista aparece e dá para criar à mão ou com IA.                                                                                                                                                                                                  |        |
| 13  | Administração: métricas     | Abre zerado até tocar em Aplicar. O seletor de data está em pt-BR.                                                                                                                                                                                                          |        |
| 14  | Administração: alunos       | Lista de alunos da escola.                                                                                                                                                                                                                                                  |        |
| 15  | Abas trancadas              | O professor vê só as abas do papel dele: as trancadas foram filtradas (front #141).                                                                                                                                                                                         |        |
| 16  | Ficha do aluno              | No topo, até duas maiores dificuldades (errou mais da metade das últimas 20 respostas, com 10 ou mais). Abaixo, o mapa de habilidades: erros por semana, últimas respostas e situação. Aparece também em escola com estudo.                                                 |        |
| 16  | Escolas, trancada           | Para o professor, a aba Escolas não aparece.                                                                                                                                                                                                                                |        |

## Coordenação da escola

_school_admin: aprova professores, convida por e-mail, acompanha turmas._

```
painel → Minha escola (equipe, contrato, pendentes, convites) · Minha turma (inclui a meta semanal da escola) · Turmas e códigos
```

**Esforço:** Convidar é 1 campo e 1 botão. Remover convite é 2 toques com confirmação.

| #   | tela             | o que acontece                                                                                       | atrito |
| --- | ---------------- | ---------------------------------------------------------------------------------------------------- | ------ |
| 1   | Painel           | Minha turma, Turmas e códigos e Minha escola. O texto de Minha escola fala só de aprovar e convidar. | CO1    |
| 2   | Minha escola     | Equipe, contrato da escola (só leitura), professores pendentes e convites, numa página só.           | CO2    |
| 3   | Convite enviado  | Aviso "Convite registrado." e o e-mail entra no topo da lista, com a validade.                       |        |
| 4   | Remover convite  | Confirmação diz o que acontece. Bom.                                                                 |        |
| 5   | Convite removido | Some da lista, com aviso.                                                                            |        |
| 6   | Fora do alcance  | Coordenação que abre /creation ou /admin volta ao painel sem nenhuma explicação.                     | CO4    |

## Admin da plataforma

_equipe Adapt2Learn com a marca platform_admin._

```
painel → Administração (9 abas) → Escolas: registrar termos → ativar · Equipe: promover a coordenação · Professores: aprovar
```

**Esforço:** Ativar uma escola nova leva 2 diálogos (termos, depois ativar), cada um com motivo para a auditoria.

| #   | tela              | o que acontece                                                                                      | atrito |
| --- | ----------------- | --------------------------------------------------------------------------------------------------- | ------ |
| 1   | Painel            | Os mesmos cartões do professor e da coordenação juntos.                                             |        |
| 2   | Escolas           | Situação, contrato e aviso por escola, com o que falta.                                             | AD1    |
| 3   | Ativar sem termos | O botão Ativar fica ligado mesmo com termos pendentes. O diálogo avisa que vai ser recusado.        | AD2    |
| 4   | Recusa do backend | A recusa lista os nomes técnicos dos campos (versao_contrato; assinado_em; aviso_aos_responsaveis). | AD1    |
| 5   | Registrar termos  | Versão, data, aviso aos responsáveis e motivo.                                                      |        |
| 6   | Escola ativa      | Situação muda para Ativa.                                                                           |        |
| 7   | Equipe            | Escolhe a escola, vê a equipe com e-mail e promove a coordenação. Pendentes ficam em outra aba.     | AD3    |
| 8   | Professores       | Aprovar, aprovar como coordenação ou manter como aluno, com motivo obrigatório.                     | AD3    |
| 9   | Adaptação         | Plano de controle do estudo (ondas, alocação). Fora do escopo do E2E: mexe em braço de estudo.      |        |

## Atritos, do mais grave ao mais leve

Conferido no código em 11/12/2026: PR2, PR3, PR4, PR6 e PR7 já foram resolvidos e saíram da tabela; PR5 virou a back #537.

"Decisão" depende de escolha de produto ou de pesquisa, não de conserto.

| #    | peso    | o que atrapalha                                                                                                                                                                                                                                                                                                                              | onde                                            |
| ---- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| AL2  | alto    | Beco sem saída: "Seu perfil não tem uma escola vinculada. Fale com o administrador." A saída existe (o código da turma no painel define a escola), mas a mensagem não aponta para ela.                                                                                                                                                       | `GameSelect.jsx, ramo !schoolId`                |
| AL1  | médio   | O cartão "Código da turma" fica no painel para sempre, e o painel não diz em qual turma o aluno está. O aluno não sabe se já entrou. O /me não traz a turma.                                                                                                                                                                                 | `Dashboard.jsx (EntrarNaTurma para todo aluno)` |
| AL3  | médio   | "Selecione uma disciplina." aparece em vermelho antes de o aluno tocar em nada. A tela começa dizendo que ele errou.                                                                                                                                                                                                                         | `GameSelect.jsx, Field error={!discipline ? …}` |
| AL8  | médio   | O cadastro pede escola em texto livre, e a sugestão escolhida grava o id ("escola-aurora"), não o nome. Agora que o código da turma define a escola, o cadastro pede a mesma coisa de dois jeitos. Também pede data de nascimento de menor.                                                                                                  | `Register.jsx (datalist com value=id)`          |
| CO2  | médio   | Aprovar professor pede motivo escrito antes de liberar o botão, e a coluna Escola mostra o id cru. A meta semanal da escola mora em Minha turma, não em Minha escola. Oferta da escola e versão de jogo por escola não têm tela: a oferta só muda pelo admin da plataforma via API, e PUT /escola/jogos/{id} não é chamado por nenhuma tela. | `MinhaEscola.jsx, PainelDaTurma.jsx:117`        |
| PR5  | médio   | A questão gerada mostra a fórmula como JSON e só permite excluir. O professor não corrige enunciado nem alternativa.                                                                                                                                                                                                                         | `DocumentsSection.jsx`                          |
| AL7  | decisão | O relatório só abre pelo fim do jogo (A5 de 08/12, ainda aberto). Fechar a aba do jogo perde o relatório.                                                                                                                                                                                                                                    | `Report.jsx`                                    |
| AD1  | baixo   | A lista e a recusa mostram nomes de campo do banco ("Falta: versao_contrato; assinado_em; aviso_aos_responsaveis").                                                                                                                                                                                                                          | `EscolasTab.jsx e o 409 do backend`             |
| AD2  | baixo   | Ativar fica ligado com termos pendentes, e o caminho é dois diálogos separados. Registrar termos poderia oferecer "e ativar".                                                                                                                                                                                                                | `EscolasTab.jsx`                                |
| AD3  | baixo   | Aprovar professor fica na aba Professores e promover a coordenação na aba Equipe. Uma pessoa da escola aparece em duas abas.                                                                                                                                                                                                                 | `Admin.jsx`                                     |
| AL10 | baixo   | No celular o topo aperta e o nome quebra em duas linhas.                                                                                                                                                                                                                                                                                     | `AppShell`                                      |
| AL6  | baixo   | Tempo médio sai como "13.07s" (ponto, duas casas, sem espaço). "Precisão" é palavra técnica para um aluno.                                                                                                                                                                                                                                   | `relatorioDoAluno.js tempoMedio (toFixed(2))`   |
| AL9  | baixo   | O questionário pergunta "Você gostou das atividades matemáticas?" mesmo depois de um jogo de palavras, e o botão diz "Enviar feedback".                                                                                                                                                                                                      | `Questionnaire.jsx QUESTIONS`                   |
| CO1  | baixo   | O cartão "Minha escola" diz "Aprove professores e convide professores por e-mail", mas a tela também tem equipe e contrato.                                                                                                                                                                                                                  | `Dashboard.jsx`                                 |
| CO4  | baixo   | Quem abre uma rota sem papel volta ao painel em silêncio. Sem um aviso, parece link quebrado.                                                                                                                                                                                                                                                | `PrivateRoute.jsx`                              |
| PR0  | baixo   | O aviso de espera não diz quem aprova (a coordenação da escola) nem o que fazer se demorar.                                                                                                                                                                                                                                                  | `Dashboard.jsx`                                 |

## Testes de ponta a ponta

Rodam na homologação depois do deploy, só com contas sintéticas (job `e2e (homologação)` do `deploy_homologacao.yml`). Os novos dependem de adapt2learn#353 (contas de coordenação e de admin, escola em piloto e escola com oferta na semente), menos o da turma.

| fluxo                                                                                             | público     | situação  | onde                                       |
| ------------------------------------------------------------------------------------------------- | ----------- | --------- | ------------------------------------------ |
| Aluno: login, escolha e jogo aberto direto com os 6 parâmetros                                    | aluno       | existe    | `e2e/aluno.spec.js`                        |
| Professor: área de criação lista desafios de palavras                                             | professor   | existe    | `e2e/professor.spec.js`                    |
| Aluno barrado em /creation, /admin e /turma                                                       | aluno       | existe    | `e2e/guarda-de-papel.spec.js`              |
| Professor cria turma e gera código; aluno entra com código errado e depois com o certo            | professor   | novo      | #129                                       |
| Coordenação abre Minha escola, vê a equipe, convida e remove um convite                           | coordenacao | novo      | #130                                       |
| Admin registra os termos de uma escola em piloto e ativa; sem termos, a ativação é recusada       | admin       | novo      | #131                                       |
| A oferta da escola filtra os jogos que o aluno vê                                                 | aluno       | novo      | #132                                       |
| Coordenação barrada em /creation e /admin; professor pendente vê o aviso e não entra em /creation | coordenacao | novo      | #133                                       |
| Relatório do aluno no fim do jogo                                                                 | aluno       | só anotar | chama a IA: precisa de orçamento combinado |
| Enviar documento e gerar exemplos; gerar palavras com IA                                          | professor   | só anotar | chama a IA: precisa de orçamento combinado |
| Adaptação, ondas e alocação de estudo                                                             | admin       | fora      | mexe em braço de estudo: não entra em E2E  |

## Os testes ajudam a pensar a experiência?

Em parte. O teste só confere que o caminho funciona. Quem diz se o caminho é bom é o mapa: escrever cada passo expõe passo demais, beco sem saída e mensagem confusa. O teste entra depois, para o caminho bom não quebrar.

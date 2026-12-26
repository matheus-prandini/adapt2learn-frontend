# A plataforma e o código, em detalhe

> Saiu do `CLAUDE.md` raiz em 13/12/2026 (front #258, adapt2learn#668), sem
> mudar o texto: a tabela dos públicos e os estudos de "A plataforma: o que é,
> e para quem", e a árvore de "Arquitetura". O raiz guarda as duas regras do
> aluno e as duas regras de arquitetura.

## Os públicos

Três públicos, com necessidades opostas, na mesma base de código:

| público                 | o que faz aqui                                                                    | o que isso exige                                                                                                                                                                    |
| ----------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Aluno**               | login, seleção de jogo, questionário, relatório                                   | primeiro paint rápido em escola com internet ruim; entrada _eager_ e o resto _lazy_; alternativa do **tipo que o jogo declara** (hoje, numérica); nada que dependa de leitura longa |
| **Professor**           | `/creation`: upload de documentos, geração de exemplos, banco de word-challenges  | tolerância a erro de digitação e acento; retorno visível de operação demorada                                                                                                       |
| **Pesquisador / admin** | `/admin`: alocação, ativação de onda, banco de palavras, métricas, personalização | não contaminar braço de estudo; carregado _lazy_, para não entrar no bundle do aluno                                                                                                |

**O público do aluno é a restrição que manda em tudo.** São **menores**, em dois
estudos em campo:

- **Gael** — ensino médio, 61 alunos, E.E. Messias Pedreiro (Uberlândia/MG).
- **Maze Revolution** — numeracia acessível, **16 participantes com Síndrome de
  Down**, desenho intrassujeitos de 12 semanas.

## A árvore de `src/`

```
src/
  api/                 fronteira com o backend — leia esta pasta primeiro
  auth/ProfileContext  estado de auth + /me, carregado UMA vez por sessão
  components/
    PrivateRoute       exige login e, opcionalmente, papel
    PersonalizationPanel  liga/desliga a personalização e roda o dry-run
    ui/                kit próprio (Button, Card, Field, Alert, AppShell…)
  pages/               telas do aluno
    admin/             plano de controle do estudo
    teacher/           área de criação
  theme/               tokens + muiTheme + ThemeContext (claro/escuro)
  utils/contentOptions catálogo disciplina→subárea e oferta da escola
  constants/schools    séries (as escolas vêm de GET /schools)
```

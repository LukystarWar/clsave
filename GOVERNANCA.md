# Governança

> **Padrão Castro Labs v1.3 (29/11/2026).** Cópia do modelo mantido em
> `LukystarWar/castrolabs-manual`, pasta `modelos/`. Não editar aqui: mudança
> no padrão é feita no modelo e copiada para todos os projetos. O que é
> específico deste projeto (como rodar, onde publicar, onde ficam as
> credenciais) fica no `CLAUDE.md` e no `README.md`.

Regras que todo projeto pessoal ou da Castro Labs segue, resumidas da seção
Governança do Manual Castro Labs. Valem para quem desenvolve e para
assistentes de IA. Projeto da Cooperacre segue o Padrão Cooperacre, não este.

## Mudanças

- A alteração é feita e testada na cópia de trabalho, nunca direto no que
  está em uso (site no ar, app instalado, servidor).
- Cada projeto diz no `CLAUDE.md` (ou no `README.md`) como testar: o comando
  dos testes e, quando houver dado real, como testar sem expor nem alterar
  esse dado.
- Antes de enviar para a branch principal, quem desenvolve confere o que
  mudou (`git diff`, testes passando). Sem segundo revisor, essa conferência
  é a revisão.
- Antes de publicar, fica claro como voltar à última versão estável,
  principalmente quando a mudança mexe em dados ou em caminho que outro
  programa usa (hook, atalho, tarefa agendada, início com o Windows).
- Reescrever o histórico do git, apagar dados ou mudar a estrutura do banco
  só acontece com cópia de segurança feita.

## Histórico de mudanças (CHANGELOG)

- `CHANGELOG.md` na raiz, um só por repositório, atualizado **antes do
  commit** de cada entrega. Ele alimenta a ficha do projeto no manual.
- Formato [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/) em
  português, com as seções Adicionado, Alterado, Corrigido e Removido (só as
  que tiverem item).
- Versão [SemVer](https://semver.org/lang/pt-BR/): MAJOR quando muda o jeito
  de usar, rodar ou instalar; MINOR para funcionalidade nova; PATCH para
  correção. Quando o projeto tem número de versão no código
  (`package.json`, `pyproject.toml`), ele acompanha o changelog.
- Data absoluta no padrão brasileiro (DD/MM/AAAA), inclusive no título da
  versão (`## [0.2.0] - 05/11/2026`), diferente do Keep a Changelog
  original, que usa AAAA-MM-DD. Cada item diz primeiro o que muda para quem
  usa, depois o detalhe técnico, se precisar. Projeto com várias partes:
  cada item começa pela parte (`**Balões:** ...`).
- O que ainda não foi publicado fica em `## [Não lançado]`.
- Quando atualizar exige mais do que baixar o código novo (migração,
  variável de ambiente nova, reinstalar algo, caminho que mudou, dado
  alterado sem volta), a versão ganha a seção `### Implantação`: o que fazer
  e como desfazer. Fora desses casos, a seção não aparece.
- Enquanto o projeto não está estável para uso de outras pessoas, a versão
  fica em `0.x`. A primeira versão estável (ou a primeira pública) é a
  `1.0.0`.

## Organização do repositório

- Raiz limpa: só `README.md`, `CHANGELOG.md`, `CLAUDE.md`, `GOVERNANCA.md`,
  `.gitignore`, `LICENSE` (projeto público) e o que a ferramenta exige ali
  (`package.json`, `pyproject.toml`, `requirements*.txt`, `index.html` de
  site estático, o arquivo de configuração do app). O resto fica em pasta.
- Pastas gerais em inglês: `src/` (código), `tests/`, `docs/`, `scripts/`
  (utilitários que não fazem parte do app: instalador, geradores, prévias),
  `assets/` (imagens, sons, fontes). Nomes de regra de negócio em português
  (`sessoes.py`, `cenas.py`).
- Testes, simuladores e dados fictícios ficam em `tests/`. Dados reais usados
  só para conferência local ficam em `local/`, fora do git.
- `CLAUDE.md` versionado e enxuto: o que é preciso para manter o projeto de
  outra máquina (stack, como testar, como publicar e as regras de que o
  código depende). Detalhes, dado pessoal ou sensível e contexto de negócio
  (caminhos locais, contas, preferências, combinados) vão para
  `CLAUDE.local.md`, fora do git e sem backup por ele.
- Projeto novo parte de `modelos/README-modelo.md`, `modelos/CLAUDE-modelo.md`
  e `modelos/CLAUDE.local-modelo.md`.
- Hospedagem que publica a pasta do repositório (Netlify, GitHub Pages)
  bloqueia na configuração o que não é do site: `*.md`, `docs/`, testes e
  `.claude/`. Senão o `CLAUDE.md` e a documentação ficam abertos na internet.
- Planos e listas de tarefas vivem em `docs/` enquanto o trabalho dura. Na
  entrega sem pendências, o plano é apagado; o que continua valendo
  (decisões, como funciona, próximos passos) fica em `docs/`, e a versão
  completa fica no histórico do git.
- Vale para projeto novo e para reorganização planejada. Projeto em uso só
  muda de pasta com a [Implantação](#histórico-de-mudanças-changelog)
  escrita: caminho usado por outro programa ganha um repasse temporário no
  lugar antigo ou é atualizado no mesmo passo.

## Credenciais e dados

- Nenhuma senha, chave ou token no código, em exemplo, em print ou em
  conversa com IA. Ficam em arquivo de configuração fora do git (`.env` ou
  equivalente); o repositório traz só o modelo com os nomes, nunca os
  valores.
- O `.gitignore` cobre arquivos de configuração local, chaves e cópias de
  banco.
- Antes de enviar ao repositório, roda-se a verificação de segredos
  (`gitleaks git` e `gitleaks dir`). Se algo sensível já tiver entrado, o
  histórico é refeito antes da publicação e a credencial é trocada. Acusar o
  `.env` local no `gitleaks dir` é esperado; pede ação o achado no
  `gitleaks git` ou em arquivo versionado.
- Dados reais de outras pessoas (clientes, nomes, conversas) não vão para
  exemplos, testes versionados, documentação nem prints.

## Assistentes de IA

- A IA ajuda a construir; uma pessoa responde pelo resultado. Código feito
  com IA passa pelos mesmos testes e pela mesma conferência.
- Não publicar, não enviar ao repositório e não rodar deploy sem pedido
  explícito.
- Não apagar dados nem rodar script destrutivo sem análise e sem
  confirmação.
- Pedido grande ou arriscado começa por um plano: o que muda, o que é
  afetado, os riscos, como testar e como reverter.

## Projeto público

Vale quando o repositório é (ou vai ser) aberto.

- `LICENSE` na raiz e licença declarada no `README.md`.
- Nada pessoal no código nem nos exemplos: caminhos da máquina, e-mail,
  endereço, coordenadas, nomes de contas. A configuração pessoal fica fora
  do repositório; no git vai só o modelo (`config.example.json`).
- Sem marca, personagem, logo ou arte de terceiros sem permissão. Projeto
  feito para um produto de terceiros diz que não é afiliado a ele.
- `README.md` com o que o projeto faz, o que não faz, como instalar e como
  testar.

## Documentação

- `README.md` termina com o rodapé padrão. Em projeto privado ele aponta
  para o Manual Castro Labs; em projeto público fica só a marca, sem o link
  (o Manual é privado e o visitante receberia erro).
- Mudança que altera o que a ficha do manual diz (o que o projeto faz,
  stack, onde roda, como instalar, situação) é levada para a ficha.
- Repositório na conta `LukystarWar` no GitHub.

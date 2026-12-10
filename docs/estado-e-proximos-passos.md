# CLSave: estado e próximos passos

Atualizado em 09/12/2026 (fim do dia). Retomar por aqui.

## Publicação (09/12/2026): feita

- Repositório público: https://github.com/LukystarWar/clsave (licença MIT, titular Castro Labs). Histórico de um
  só commit, reescrito com force push para tirar o primeiro nome dos docs; commits com e-mail noreply do GitHub.
- Release v0.5.0 com `CLSave_0.5.0_x64-setup.exe` (NSIS, 2,8 MB) e `CLSave_0.5.0_portatil.exe`, sem assinatura
  digital (o SmartScreen avisa; o README explica). Os dois foram enviados ao Telegram do Castro.
- Pacotes Cargo e npm renomeados de `ytdl-spike` para `clsave`; `gitleaks` sem vazamentos.
- Ficha do CLSave no catálogo do castrolabs-manual atualizada (Pronto para uso); falta commit lá.
- Testes `@real` rodados em 09/12/2026: 01, 02 e 16 passaram (3 chamadas ao YouTube, sem login).

### Falta fazer

1. Conferir à mão: arrastar arquivo do Windows para a janela, "Escolher arquivo" e fechar o app no meio de um download.
2. Aceite visual do Castro: botão ✂ sempre visível e cabeçalho recolhido (prints em `docs/prints`).
3. Testes `@real` restantes: 20 (trecho), capítulos (escolher vídeo curto com capítulos) e o `-U` real do yt-dlp.
   Regra: máximo 6 chamadas por dia, 10 min entre elas.
4. Assinatura digital do instalador (certificado pago) para tirar o aviso do SmartScreen.
5. Decisões abertas: link copiado ligado por padrão; Música e WhatsApp não guardam o original; campo "Últimos"
   em toda playlist; link "Ver playlist".
6. Tudo do CLSave está commitado e enviado (`main` em sincronia). Só o catálogo do castrolabs-manual espera commit (o Castro vai subir o manual). Há uma cópia do portátil no Desktop.

## Release 0.5.0 (09/12/2026): feita, sem commit

T24 a T28 executadas (rulings e verificação em `registro-de-progresso.md`): predefinições (fixas e do usuário),
"Depois de baixar" (volume e comprimir), histórico com busca, link copiado, fila persistente e a revisão visual
(42 prints em `docs/prints`, nenhuma tela com barra de rolagem em 939 px). O plano de funções está completo.
Faltam, fora do plano: o aceite visual do Castro (botão ✂ sempre visível e cabeçalho recolhido), os testes `@real`,
o `-U` real, conferir à mão o arrastar de arquivo e o fechamento normal do app com download em andamento, e a
publicação (licença MIT, repositório `clsave`, instalador, renomear `ytdl-spike`, `gitleaks`).

## Release 0.4.0 (09/12/2026): feita, sem commit

T18 a T23 executadas (rulings e verificação em `registro-de-progresso.md`). Entrou a vista "✂ Ferramentas": Cortar,
Comprimir (8, 16, 25, 50 MB), Foto do quadro, Converter, Vertical 9:16, Volume igual, Modo estudo e Álbum, com origem
em link ou arquivo do computador (campo, "Escolher arquivo" ou arrastar para a janela). `cargo test` 51; testes de
UI todos verdes (menos os `@real`). Pendências: conferir à mão o arrastar real e o "Escolher arquivo"; aceite visual
do botão ✂ sempre visível e do cabeçalho recolhido; testes `@real`. Próximo: 0.5.0 (T24 a T28: predefinições,
histórico com busca, área de transferência, fila persistente, revisão visual).

## Release 0.3.0 (09/12/2026): feita, sem commit

T14 a T17 executadas (diário e rulings em `registro-de-progresso.md`). Entrou: playlist e canal com seleção de itens
(um trabalho por item, subpasta e `NNN - título`), "Últimos N", "Só novos" (`so-novos.txt`), agendar (hora do dia,
só com o app aberto) e teste do limite de velocidade; também a correção do teste 11 (cancelar não deixa mais
`yt-dlp.exe` órfão). `cargo test` 42; testes de UI todos verdes (menos os `@real`, não rodados). Pendências: link
"Ver playlist" (decisão 9 da seção 10 do plano), `@real` de canal e dos capítulos, escolher o vídeo com capítulos.
Próximo: 0.4.0 (T18 a T23, aba Ferramentas).

## Release 0.2.0 (09/12/2026): feita, sem commit

T11 a T13 executadas; o diário (rulings, testes) está em `registro-de-progresso.md`. Entrou: cortar trecho
(`--download-sections` com corte exato, sem pausar), separar por capítulos (só os marcados, pasta com o título
do vídeo) e álbum de MP3 (título, faixa n/N, álbum, artista e capa), tudo em "Mais opções" (o botão
✂ Ferramentas continua na 0.4.0). Testes de interface 17, 18 e 19 verdes; `cargo test` 34. Pendências:
testes `@real` (20 para o trecho, e um vídeo público com capítulos a escolher para a T12), que seguem
esperando a autorização do Castro e o limite diário do YouTube. Próximo (feito acima): 0.3.0.

## Release 0.1.0 (09/12/2026): feita, sem commit

Executada a partir de `plano-implementacao.md` (T0 a T10); o diário está em `registro-de-progresso.md`
(rulings, testes e pendências). Entrou: Fase 0 (yt-dlp, Deno e ffmpeg baixados no primeiro uso com
checksum), fila (pausar, continuar, cancelar, limite, velocidade), vários links, legendas,
atualização do yt-dlp adiada com fila ativa, `-N 4`, testes de interface (`tests/ui`, `LEIA-ME.md`).
Pendências: testes `@real` do YouTube (01, 02, 16, legenda en, medição Deno x quickjs) esperando a
autorização do Castro; `-U` real conferido à mão; botão ✂ Ferramentas entra na 0.4.0; renomear
`ytdl-spike` para `clsave` é da publicação. Próximo (feito acima): 0.2.0.

## Onde estamos

App Tauri em `c:\xampp\htdocs\clsave` (0.5.0, publicado no GitHub; a pasta
antiga `code\ytdl-spike` foi apagada). O nome escolhido é **CLSave** e o visual está aprovado pelo
Castro (tela escura, C com seta, rodapé "Castro Labs · Código aberto · yt-dlp").

### Decisões fechadas

- **Nome:** CLSave. Descartados TubeDLP, CLoader (ambíguo com upload), Destila,
  Baixador e qualquer nome com "YouTube" ou "YT" (marca do Google) ou com
  "Castro". Em 09/12/2026 `clsave` tinha 0 repositórios no GitHub (conferir de novo).
- **Para quê:** baixar de qualquer site que o yt-dlp suporte, não só YouTube.
- **Stack:** Tauri 2, front em HTML/CSS/JS puro. yt-dlp e ffmpeg como programas
  externos (nunca copiados).
- **Visual:** vermelho sobre grafite (escuro é o padrão) ou branco. Ícone C
  branco com seta vermelha. Sem logo da Castro Labs, sem Lobster, sem cubo.
- **Idiomas:** PT, EN e ES, com menu no canto superior.
- **Código aberto, repo público** `LukystarWar/clsave`, licença MIT, titular "Castro Labs".
- **Fora do escopo:** funções que usam projetos pessoais do Castro (Telegram,
  transcreveaula) e QR code por Wi-Fi. Só o que é yt-dlp e ffmpeg.

### O que foi validado e o que não foi

- **Validado:** o yt-dlp baixa e junta vídeo e áudio (teste por linha de
  comando com "Me at the zoo": MP4 H.264 + AAC, 18,9 s, `ffprobe` confere).
  A janela abre sem barra de rolagem, sem pulo, com tema, idioma e rodapé
  conferidos por print.
- **Não validado:** o botão **Baixar do app** de ponta a ponta; o botão "Mostrar
  na pasta" depois da correção (antes abria Documentos, porque o caminho ia
  sem aspas ao Explorer); o login por navegador (o Firefox não tem perfil
  neste PC; Edge e Chrome não foram testados por falta de autorização);
  conversão para MP3, FLAC e WAV; capa embutida; troca de pasta de destino;
  atualização do yt-dlp (não há versão nova ainda).
- **Incidente:** o YouTube devolveu HTTP 429 e "confirme que você não é um
  robô" nesta conexão por causa de testes seguidos. Passou sozinho em cerca
  de uma hora. Sem cookie, o download voltou a funcionar.

## Próximos passos, em ordem

1. **Teste real do app:** baixar um vídeo curto e um áudio pela janela e abrir
   "Mostrar na pasta". Corrigir o que falhar antes de qualquer função nova.
2. **Fase 0, para rodar em outro PC** (é o que impede o uso por outras pessoas):
   - baixar yt-dlp e ffmpeg no primeiro uso para a pasta de dados do app
     (`%LOCALAPPDATA%`), com conferência de integridade (checksum do release);
   - baixar também um **runtime de JavaScript** (deno ou quickjs): o yt-dlp
     exige um para o YouTube; hoje funciona só porque este PC tem Node;
   - trocar o caminho fixo `CARGO_MANIFEST_DIR/../bin` em `ytdlp()` e passar
     `--ffmpeg-location` e `--js-runtimes`;
   - fazer o download inicial em segundo plano, com tempo limite e barra
     (o Arroxy trava nesse ponto, issue #753);
   - declarar "só Windows" no README ou isolar o código com `cfg(windows)`.
3. **Base de fila:** `baixar` e `info` hoje são síncronos e bloqueiam. Passar
   para assíncrono, guardar o PID de cada processo, cancelar com
   `taskkill /T /F` (o yt-dlp abre o ffmpeg como filho). "Pausar" é cancelar e
   retomar do `.part`. Toda função da lista abaixo vira parâmetro de um
   trabalho (job) nessa fila.
4. **Funções aprovadas pelo Castro** (detalhe em `plano-funcoes.md`): 1 a 15, 19
   e 20 da lista dele. Ou seja: vários links, playlist, canal, só novos
   (`--download-archive`), agendar; cortar trecho e por capítulos, comprimir
   para tamanho (WhatsApp 16 MB), quadro, converter arquivo local; modo
   estudo (legenda em texto + 1,5x), álbum a partir de capítulos, normalizar
   volume, versão vertical 9:16, predefinições; monitorar a área de
   transferência e histórico com busca. Ordem sugerida: fila e vários links,
   legendas, corte por tempo, playlist, comprimir, histórico.
5. **Publicar:** licença (MIT), pasta `docs/` com política de uso, `gitleaks`,
   conferir `git config user.email` antes do push (cada commit expõe o
   e-mail), repositório público `clsave`, release com instalador e `.exe`
   portátil, aviso de SmartScreen (instalador sem assinatura) no README.
   Renomear o pacote Cargo e npm de `ytdl-spike` para `clsave`.
6. **Padrão Castro Labs:** ficha no catálogo do manual (feita em rascunho
   neste dia, falta revisar), `git init` e primeiro commit quando o Castro pedir.

## Riscos para lembrar

- **Termos do YouTube e retirada no GitHub:** programas que baixam do YouTube
  já receberam notificações de remoção (youtube-dl, 2020). Mitigação: não
  embutir yt-dlp nem ffmpeg no repo, aviso de uso, independência declarada.
- **Marca:** o ícone é vermelho com seta; não usar triângulo de play em
  retângulo vermelho (parece o YouTube). O Codex apontou esse risco nas
  propostas D e E.
- **ffmpeg completo é GPL:** baixar no primeiro uso em vez de embutir evita a
  obrigação de licença na distribuição.
- **Antivírus:** `.exe` sem assinatura gera aviso do SmartScreen e do Defender.

## Concorrentes e o que evitar

Open Video Downloader (AGPL), yt-dlp GUI (imsyy, MIT), VidFetch, Arroxy (GPL),
Downvid, Parabolic, dsymbol/yt-dlp-gui (arquivado). O espaço livre é "simples,
bonito e para leigo". Erros deles a evitar (playlist que não baixa inteira,
idioma de áudio ignorado, mensagens técnicas, travar ao baixar dependências):
ver `plano-funcoes.md`.

## Pasta antiga

`c:\xampp\htdocs\code\ytdl-spike` ficou só com `node_modules` e
`src-tauri\target` (regeneráveis). Pode apagar a pasta inteira. No novo lugar
rode `npm install` e `npm run tauri dev` (a primeira compilação leva cerca de
3 minutos). O `bin\yt-dlp.exe` foi junto.

## Como retomar

```bash
cd c:\xampp\htdocs\clsave
npm install
npm run tauri dev
```

# CLSave: plano de implementação

Escrito em 09/12/2026 pelo planejador. Base: `CLAUDE.md`, `estado-e-proximos-passos.md`,
`plano-funcoes.md`, `lib.rs`, `main.js`, `index.html`, `styles.css`. Escopo aprovado pelo
Castro: Fase 0, base de fila e as funções listadas na seção 8. Fora: Telegram,
transcreveaula, QR code, cookies de conta (teste de login só com autorização).

Cada decisão tomada aqui sem consulta ao Castro está marcada **(chamada minha)**.
As que só ele pode tomar estão na seção 10.

> Aviso: `src-tauri/src/lib.rs` foi alterado por fora durante este planejamento
> (09/12/2026, cerca de duas linhas antes de `baixar`). Conferir o arquivo antes da tarefa 1.

## 1. Medições feitas em 09/12/2026

Testes com o `bin/yt-dlp.exe` do projeto (2026.12.06) e o ffmpeg do PC, contra um
servidor local. Nenhum download do YouTube foi feito neste planejamento.

| # | Hipótese | Resultado |
|---|---|---|
| M1 | Barra de progresso do app atual | **Defeito:** `--print` liga o modo silencioso e a barra nunca recebe `P|`. Com `--progress` as linhas voltam (`P|  0.4%| 189KiB/s|00:01|1024|264556`). |
| M2 | Caminho com acento no `F|` | Sem opção sai em cp1252 e perde `✓` e `日本`. `PYTHONUTF8` e `PYTHONIOENCODING` não resolvem. **`--encoding utf-8` resolve.** |
| M3 | Cancelar e retomar | `taskkill /PID x /T /F` mata 3 processos (o `.exe` PyInstaller abre um filho). Rodar de novo com os mesmos argumentos imprime `Resuming download at byte 123907` e o arquivo final tem 6,0 s. |
| M4 | Pasta temporária por trabalho | `-P temp:<pasta>` guarda o `.part` nela e retoma dela. O caminho tem de ser **absoluto** (relativo vira subpasta do destino). |
| M5 | Partida do yt-dlp.exe | cerca de 1,3 s por processo (`--version`). |
| M6 | Corte `--download-sections "*00:01-00:04" --force-keyframes-at-cuts` | 3,000 s exatos, **desde que o servidor aceite Range**. O `python -m http.server` não aceita e o ffmpeg grava arquivo vazio. |
| M7 | RSS local como playlist | `--flat-playlist -J` devolve `_type: playlist` com 3 itens; `-I 1,3` baixa só os marcados; `--download-archive` grava `generic i1` e pula na segunda vez. |
| M8 | Capítulos sem YouTube | Extrator genérico não traz capítulos. `--load-info-json` com `chapters` + `--split-chapters -x` gerou `01 - Abertura.mp3` etc. As partes **não** ganham tag de faixa (título fica o do vídeo). |
| M9 | Legenda sem YouTube | Página HTML local com `<track srclang="pt">` vira `subtitles.pt`; `--embed-subs` gera faixa `mov_text` com idioma `por`. Servidor precisa mandar `text/html`, senão o yt-dlp recusa a extensão. |
| M10 | Comprimir para tamanho (2 passes, libx264) | Só `-b:v` estourou (alvo 2 MB, saiu 4 MB, vídeo com ruído). Com `-maxrate` igual, `-bufsize` 2x e escala para 480p: 1,91 MB. |
| M11 | Checksums publicados | yt-dlp: `SHA2-256SUMS` (`hash  yt-dlp.exe`). ffmpeg: `checksums.sha256` no mesmo release. Deno: `.sha256sum` em formato do PowerShell (`Hash      : EFDE...`, maiúsculo). quickjs-ng: só o campo `digest` da API do GitHub. |
| M12 | quickjs com YouTube | **Não medido.** Baixar e rodar o `qjs.exe` foi bloqueado pela permissão. Fica para a tarefa 4. |
| M13 | Tamanhos | yt-dlp.exe 23,6 MB; ffmpeg `win64-gpl-shared` 92,6 MB e `win64-gpl` 206 MB (yt-dlp/FFmpeg-Builds); BtbN `win64-lgpl-shared` 83,2 MB; Deno 2.9.9 zip 44,4 MB; qjs 0.18.0 1,9 MB. |

Documentação consultada (runtime JS): só o Deno vem ligado por padrão; ordem de prioridade
deno, node, quickjs, bun; sintaxe `--js-runtimes RUNTIME[:CAMINHO]`; o yt-dlp.exe oficial já
traz o componente EJS; Deno mínimo 2.3; quickjs recomendado a partir da versão de
26/04/2025; quickjs grava arquivo temporário por execução. Observação: o `estado-e-proximos-passos.md`
diz que "hoje funciona porque este PC tem Node", mas o Node não é ligado por padrão; o mais
provável é que hoje o YouTube funcione com formatos limitados. A tarefa 4 confirma.

## 2. Decisões técnicas

- **D1. Runtime JS = Deno** (chamada minha). Motivo: recomendado pelo yt-dlp, roda o EJS sem
  arquivo temporário, versão mínima clara. Custo: 44 MB a mais no primeiro uso. Sempre passar
  `--no-js-runtimes --js-runtimes deno:<caminho absoluto do deno.exe>`, para o PATH de quem
  usa não decidir. Se a tarefa 4 medir quickjs com tempo até 1,5x o do Deno, trocar é
  decisão do Castro (seção 10).
- **D2. ffmpeg = yt-dlp/FFmpeg-Builds `ffmpeg-master-latest-win64-gpl-shared.zip`** (proposta
  minha, decisão final do Castro, seção 10). GPL porque comprimir, 9:16 e corte exato
  re-encodam e precisam do libx264 (o LGPL não tem). Baixado no uso, não distribuído pelo
  app. `shared` porque tem metade do tamanho. `--ffmpeg-location` aponta a pasta `bin`.
- **D3. Integridade** (chamada minha): baixar primeiro o arquivo de checksum, depois o binário,
  comparar SHA-256 com o primeiro bloco de 64 caracteres hexadecimais da linha do arquivo
  (sem diferenciar maiúscula). O `latest` do ffmpeg é refeito todo dia: se não bater, apagar e
  repetir **uma** vez do zero; falhou de novo, erro `deps_checksum`. O checksum só prova que o
  arquivo veio inteiro do mesmo release do GitHub (HTTPS), não assinatura.
- **D4. Pasta de dados** (chamada minha): `app_local_data_dir()` =
  `%LOCALAPPDATA%\com.castrolabs.clsave\`, com `bin\yt-dlp.exe`, `bin\ffmpeg\` (exes e dlls),
  `bin\deno\deno.exe`, `bin\versoes.json` (nome, versão, sha, data), `tmp\<id>\`,
  `historico.json`, `so-novos.txt`, `fila.json`. Preferências da tela continuam no
  `localStorage` (já é assim). Arquivo JSON simples, gravado por inteiro em `.tmp` e renomeado.
- **D5. Variáveis para teste** (chamada minha): `CLSAVE_DADOS` troca a pasta de dados;
  `CLSAVE_FONTE_DEPS` troca a base de download das dependências (mesmos nomes de arquivo);
  `CLSAVE_TESTE=1` aceita origem `infojson:<caminho>` (vira `--load-info-json`) e expõe
  `window.clsave`. Sem as variáveis, nada muda para quem usa.
- **D6. Download das dependências** (chamada minha): `reqwest` (rustls, stream), conexão 15 s,
  **30 s sem receber byte = falha** (sem limite total), em segundo plano; a janela abre na
  hora e mostra o aviso de preparo. Falhou: aviso com "Tentar de novo"; Buscar fica
  desabilitado até ter yt-dlp. Ordem: yt-dlp, Deno, ffmpeg. Job enfileirado antes de as três
  estarem prontas fica em `esperando` com etapa `preparando`; o agendador só o inicia quando
  `deps_estado` diz que está tudo pronto.
- **D7. Atualizar yt-dlp** (chamada minha): ao abrir, se passou 24 h e a fila está vazia,
  `yt-dlp -U` em segundo plano. Com fila ativa, adia até esvaziar (o Windows trava o exe em
  uso) e emite `deps` com estado `adiado`. Depois do `-U`, regrava versão e sha em `versoes.json`.
  Deno e ffmpeg não se atualizam sozinhos; versão nova só por "Atualizar" manual (futuro).
- **D8. Fila** (chamada minha): limite padrão 2, opção 3. Fila em memória e gravada em
  `fila.json` a cada mudança de estado; ao abrir, o que estava esperando, agendado ou baixando
  volta como pausado.
- **D9. Playlist e canal viram um trabalho por item** (chamada minha). Cada item tem barra,
  pausar e cancelar próprios e respeita o limite. Saída `<pasta>\<playlist>\NNN - <título>.<ext>`.
  Listagem limitada a 200 itens (`-I :200`); canal: anexar `/videos` à URL raiz do canal e
  pedir "últimos N" (padrão 10).
- **D10. Vários links não são analisados antes** (chamada minha): vão direto para a fila com as
  opções escolhidas; o título chega por `--print before_dl:T|%(title)s`. Evita um processo de
  1,3 s e uma consulta ao site por link. Qualidade oferecida: Melhor, 1080, 720, 480, 360.
- **D11. Pausar** só existe na etapa de download do yt-dlp (retoma do `.part`, M3). Nas etapas
  do ffmpeg (comprimir, converter, 9:16, volume) o botão some e só há cancelar; corte por
  trecho (`--download-sections`) também não retoma: pausar ali reinicia do zero, então o botão
  some (chamada minha).
- **D12. Área de transferência** (chamada minha): lida só quando a janela ganha foco (sem
  ficar consultando); ligada por padrão, desligável; só sugere, nunca baixa sozinha.
- **D13. Agendar** (chamada minha): hora do dia (`<input type=time>`); se já passou, vale
  amanhã. Só funciona com o app aberto (dito na tela). Velocidade: limite por download
  (`--limit-rate`), opções Sem limite, 1, 2 e 5 MB/s.
- **D14. Ajustes de ffmpeg** (chamada minha):
  comprimir: total kbps = alvo_MB x 8 x 1024 x 1024 x 0,95 / duração / 1000; áudio 64 kbps se o
  total for menor que 600, senão 96; vídeo = total menos áudio; escala máx. 480p abaixo de
  1000 kbps de vídeo e 360p abaixo de 500; 2 passes libx264 `-preset medium -maxrate =b:v
  -bufsize 2x`; se o arquivo passar do alvo, refazer uma vez com taxa x (alvo/obtido) x 0,95.
  9:16: corte central `crop=trunc(ih*9/16/2)*2:ih`, sem ampliar, libx264 crf 20, áudio copiado.
  Volume: `loudnorm=I=-16:TP=-1.5:LRA=11`, vídeo copiado. Quadro: JPG `-q:v 2`. Modo estudo: legenda em
  `.txt` (sem tempos, sem tags, sem linha repetida da legenda automática) + MP3 em 1,5x
  (`atempo=1.5`). Álbum: `-x mp3 --split-chapters --write-thumbnail --convert-thumbnails jpg`,
  depois ffmpeg `-c copy` por parte com título do capítulo, faixa n/N, álbum, artista e capa (M8).
- **D15. Predefinições** (chamada minha): fixas no JS: Celular (MP4 720p), TV (MP4 melhor +
  legenda embutida no idioma da tela), Música (MP3 máximo + volume igual), WhatsApp (MP4 720p +
  comprimir 16 MB). As do usuário ficam em `localStorage.predefinicoes`.
- **D16. Histórico** (chamada minha): `historico.json`, mais novo primeiro, até 1000 itens,
  busca no Rust sem diferenciar acento nem maiúscula em título e origem.

## 3. Arquitetura em Rust

Módulos (chamada minha): `lib.rs` (registro), `dados.rs` (pastas, D4/D5), `deps.rs` (Fase 0),
`pedido.rs` (struct `Pedido` e `montar_args`, função pura), `fila.rs` (estado e agendador),
`processo.rs` (spawn, leitura de linhas, taskkill), `ffmpeg.rs` (etapas e progresso),
`legenda.rs` (VTT para texto), `historico.rs`, `erros.rs` (`traduzir` atual, movido).
Dependências novas: `tokio` (process, io-util, time, sync, macros), `reqwest`
(`default-features = false`, `rustls-tls`, `stream`), `futures-util`, `sha2`, `zip`,
`tauri-plugin-clipboard-manager`. A instalação é do executor.

Estado gerenciado (`app.manage(Arc<Fila>)`):

```rust
pub struct Fila {
    jobs: tokio::sync::Mutex<Vec<Job>>,  // ordem de chegada
    proximo_id: AtomicU64,
    limite: AtomicUsize,                 // 2 ou 3
    velocidade: Mutex<Option<String>>,   // "1M", "2M", "5M"
    acorda: tokio::sync::Notify,         // novo job, fim de job, mudança de limite
}
pub struct Job { id: u64, pedido: Pedido, estado: Estado, titulo: String, pct: f32,
    etapa: String, pid: Option<u32>, arquivos: Vec<String>, erro: Option<String>,
    criado_em: i64 }
pub enum Estado { Esperando, Agendado, Analisando, Baixando, Processando,
    Pausado, Concluido, Falhou, Cancelado }  // serializa em minúsculas
```

`Pedido` (serde, chegando do JS): `origem` (URL, caminho local ou `infojson:`), `titulo`,
`tipo` (video|audio), `altura`, `container`, `audio`, `qualidade`, `pasta`, `navegador`,
`subpasta: Option<String>`, `so_novos: bool`, `legendas: Option<{idioma, auto, embutir}>`,
`trecho: Option<{inicio, fim}>` (texto `mm:ss` ou `hh:mm:ss`), `capitulos: Option<Vec<u32>>`,
`ferramenta: Option<Ferramenta>` (enum: `Comprimir{mb}`, `Gif{inicio,fim}`, `Quadro{em}`,
`Converter{formato}`, `Vertical`, `Volume`, `Estudo`, `Album`), `inicio_em: Option<i64>` (ms).

Agendador: uma tarefa `tauri::async_runtime::spawn` em laço: espera `acorda` ou 1 s; conta
jobs em Baixando/Processando/Analisando; inicia os primeiros Esperando (e Agendado vencido)
até o limite. Cada job roda numa tarefa própria: etapa yt-dlp (se a origem não é arquivo
local), depois etapas ffmpeg, depois grava o histórico. Processo por `tokio::process::Command`
com `creation_flags(CREATE_NO_WINDOW)`, stdout lido linha a linha como UTF-8 com perdas,
stderr guardado inteiro para `traduzir`.

Argumentos fixos do yt-dlp (M1, M2, M4, D1, D2):
`--encoding utf-8 --progress --newline --ffmpeg-location <dados>\bin\ffmpeg
--no-js-runtimes --js-runtimes deno:<dados>\bin\deno\deno.exe -P <pasta>
-P temp:<dados>\tmp\<id> -o "%(title)s.%(ext)s" --print before_dl:T|%(title)s
--print after_move:F|%(filepath)s
--progress-template "download:P|%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s"`.
Etapas do ffmpeg usam `-progress pipe:1 -nostats`; pct = `out_time_us` / duração.

Cancelar: marca o estado **antes** de matar (para o fim do processo não virar Falhou), roda
`taskkill /PID <pid> /T /F`, apaga `tmp\<id>`. Pausar: igual, sem apagar `tmp\<id>`. Retomar:
volta a Esperando com os mesmos argumentos.

Comandos Tauri (a tela só usa estes; `info` e `baixar` saem):

| Comando | Entrada | Saída |
|---|---|---|
| `deps_estado` | | `{ytdlp: String, ffmpeg: bool, js: bool, preparando: bool, erro: Option<String>}` |
| `deps_preparar` | | `()` idempotente; progresso pelo evento `deps` |
| `analisar` | `url, navegador` | `{tipo: "video", titulo, canal, miniatura, duracao, segundos, alturas, legendas: [String], capitulos: [{titulo, inicio, fim}]}` ou `{tipo: "playlist", titulo, itens: [{id, chave, titulo, url, duracao, ja_baixado}]}` |
| `enfileirar` | `pedidos: Vec<Pedido>` | `Vec<u64>` |
| `listar_jobs` | | `Vec<JobVisao>` (mesmo formato do evento) |
| `pausar`, `retomar`, `cancelar`, `remover` | `id` | `Result<(), String>` |
| `limpar_concluidos` | | `()` |
| `configurar_fila` | `limite: u8, velocidade: String` | `()` |
| `info_arquivo` | `caminho` | `{duracao, largura, altura, capitulos}` via ffprobe |
| `historico_listar` | `busca, limite` | `Vec<ItemHistorico>` |
| `historico_remover`, `historico_limpar` | `id` / | `()` |
| `atualizar_ytdlp`, `pasta_padrao`, `mostrar_na_pasta` | como hoje | como hoje |

`analisar` roda `-J --flat-playlist -I :200` sem `--no-playlist`, exceto quando a URL tem
`v=` e `list=` juntos: aí roda com `--no-playlist` (mostra o vídeo, como hoje) e a ficha
ganha o link "Ver playlist", que chama `analisar` de novo só com `list=` (chamada minha).
Legendas: as manuais todas
e, das automáticas, só o idioma original, pt, en e es.

Evento `job` (emitido na mudança de estado e no máximo a cada 250 ms por job):

```json
{"id": 7, "estado": "baixando", "titulo": "Me at the zoo", "etapa": "baixar",
 "pct": 62.4, "velocidade": "1.2MiB/s", "restante": "00:03",
 "pausavel": true, "arquivos": [], "erro": null}
```

`etapa` é chave do `TXT` (`baixar`, `juntar`, `cortar`, `comprimir`, `converter`,
`quadro`, `vertical`, `volume`, `estudo`, `album`). Evento `deps`:
`{"item": "ffmpeg", "pct": 40.0, "estado": "baixando"|"conferindo"|"pronto"|"falhou", "erro": null}`.
Erros novos para o `TXT`: `deps_rede`, `deps_checksum`, `deps_tempo`, `deps_bloqueado`
(exe sumiu ou não executa, provável antivírus), `cancelado`.

## 4. Tela: wireframes

Regra (chamada minha): a tela inicial continua igual ao aprovado até o primeiro uso da fila.
(Revisto em 09/12/2026 a pedido do Castro.) Os cantos superiores ficam só com idioma e tema. Logo abaixo
do campo de link e do Buscar entra uma linha centralizada com dois botões fantasma (sem fundo, texto
cinza, ícone + rótulo): `#nav-ferramentas` "✂ Ferramentas" (sempre) e `#nav-fila` "⇩ Fila · N" (só com
job ou histórico, N em vermelho). A janela cresce uns 30 px. Nada de GIF: Ferramentas tem 8 itens. Clicar no botão ativo ou em Esc volta ao
início. Front dividido em módulos sem build: `src/textos.js` (o `TXT`), `src/main.js`,
`src/fila.js`, `src/ferramentas.js`, `src/opcoes.js`.

Larguras: início sem ficha 540; ficha, Fila e Ferramentas 620. Altura continua medida,
mínimo 300, teto 860. `ajustarJanela` passa a usar `largura = vista === "inicio" &&
$("ficha").hidden ? 540 : 620`. Listas longas têm `max-height` e rolagem interna própria:
fila 360 px, playlist 300 px, capítulos 220 px, "Mais opções" 300 px.

```
Início (540 x ~350, igual ao aprovado; ✂ discreto à esquerda)
 (cantos: só idioma e tema)                [PT▾][☾]
                 (C↓) CLSave
        Baixe vídeos e áudios de qualquer site
 [ Cole aqui o link do vídeo           ][Buscar]
        ✂ Ferramentas     ⇩ Fila · 2        <- linha nova, discreta
   Link copiado: youtu.be/...  [Colar]      <- só quando D12 sugere
 ─────────── Castro Labs · Código aberto · yt-dlp 2026.12.06 ↻
   Preparando o CLSave: ffmpeg 40%  [Tentar de novo] <- #aviso, só na Fase 0

Ficha de vídeo (620 x ~660; com Mais opções aberto até 860)
 [miniatura] Título / canal · 0:19
      [ Vídeo | Áudio ]
 QUALIDADE [Melhor ▾]        FORMATO [MP4 ▾]
 SALVAR EM [C:\...\Downloads] ENTRAR COM [Nenhum ▾]
 Mais opções ▸                               <- button.link
 ┌ PREDEFINIÇÃO [Nenhuma ▾] [Salvar atual]  ┐
 │ LEGENDAS [Nenhuma ▾] [ ] Embutir no vídeo│
 │ TRECHO de [00:00] até [00:19]            │
 │ CAPÍTULOS [x] Intro [x] Parte 2 ...      │ <- só se houver
 │ AGENDAR [--:--]                          │
 └──────────────────────────────────────────┘
 [            Adicionar à fila (Baixar)          ]

Vários links (620): ao colar 2 ou mais links, a ficha mostra
 "3 links" + lista dos links (sem miniatura) + mesmas grades + botão Baixar.

Playlist ou canal (620 x até 860)
 Título da playlist · 12 itens   [Todos] [Nenhum]
 ┌ [x] 001 Vídeo A  3:10                 ┐
 │ [ ] 002 Vídeo B  (já baixado)         │ <- rolagem interna 300 px
 └───────────────────────────────────────┘
 CANAL: ÚLTIMOS [10]   [x] Só novos
 grades de qualidade/formato + Baixar 11 itens

Fila (620 x até 860)
      [ Fila | Histórico ]                    <- estilo .abas
 ┌ Me at the zoo                     [⏸][✕] ┐
 │ ███████░░░ 62% · 1,2 MiB/s · faltam 00:03 │
 │ Aula 3 · agendado 22:00              [✕] │
 │ Vídeo X · Pronto! Mostrar na pasta   [✕] │ <- rolagem interna 360 px
 └───────────────────────────────────────────┘
 AO MESMO TEMPO [2 ▾]  VELOCIDADE [Sem limite ▾]
 [x] Sugerir link copiado          Limpar concluídos
 Histórico: [Buscar no histórico     ] lista com Baixar de novo / Mostrar na pasta

Ferramentas (620 x ~640)
 ┌ Cortar ┐┌ Comprimir ┐┌ Foto do quadro ┐       <- grade 3 + 3 + 2 de botões .aba
 ┌ Converter ┐┌ Vertical 9:16 ┐┌ Volume igual ┐
 ┌ Modo estudo ┐┌ Álbum ┐
 Ao escolher uma: ORIGEM [link ou arraste um arquivo aqui] [Escolher arquivo]
 campos da ferramenta (ex.: TAMANHO [16 MB WhatsApp ▾]) + [Adicionar à fila]
```

Modo estudo e Álbum só aceitam link (precisam de legenda ou capítulos do site); as outras
aceitam link (baixa o melhor até 1080p, ou só o trecho para Cortar) ou arquivo local.

## 5. Testes pela interface: harness e limites

Ferramentas: `playwright-core` + `node:test`, app rodando por `npm run tauri dev` com
`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222`, conexão por
`chromium.connectOverCDP("http://127.0.0.1:9222")`, página = `contexts()[0].pages()[0]`.
**Não medido aqui** (exige compilar o app): a tarefa 0 confirma.

Costuras para o que o CDP não alcança (chamada minha):
- diálogo nativo de pasta: o teste grava `localStorage.pasta` e recarrega;
- arrastar arquivo do Windows: o teste chama `window.clsave.soltarArquivos([caminho])`, a
  mesma função que o evento `onDragDropEvent` chama;
- área de transferência: `Set-Clipboard` pelo PowerShell e `window.dispatchEvent(new Event("focus"))`;
- capítulos e álbum sem YouTube: origem `infojson:` (D5) com fixture que aponta para o servidor local.

Servidor de fixtures `tests/ui/servidor.mjs`, porta 8790 (requisitos medidos em M6 e M9):
responde Range (206), manda `Content-Type` certo (html, vtt, xml, json, mp4, zip, exe),
`?lento=30` limita a 30 KB/s (para pausar), `/trava/*` aceita a conexão e nunca responde,
`/deps/` serve as dependências de `tests/ui/cache/` e `/deps-ruins/` as mesmas com um byte trocado.
Fixtures geradas no início por `tests/ui/fixtures.mjs` com ffmpeg `testsrc2` + `sine`
(nunca versionadas): `item1..3.mp4` (6 s, 320x240), `longo.mp4` (60 s, 1280x720,
gerado com `-b:v 4M` e ruído leve `noise=alls=10`, cerca de 30 MB, sempre acima de 16 MB),
`leg.pt.vtt`, `pagina.html` (vídeo + `<track srclang="pt">`), `acento.html` (mesmo vídeo,
título com acento e ideograma), `feed.xml` (RSS com 3 itens),
`capitulos.info.json` (3 capítulos de 2 s sobre `item2.mp4`).

**Limites com o YouTube (chamada minha):**
- Testes reais têm a marca `@real` e só rodam com `CLSAVE_REAL=1`.
- O harness grava `tests/ui/.real.json` e recusa se a última execução real foi há menos de
  10 min, se já houve 6 nas últimas 24 h, ou se houve erro `bot` há menos de 2 h.
- Cada chamada do yt-dlp ao YouTube conta como 1 (analisar e baixar são 2).
- Vídeo padrão: "Me at the zoo" (`https://www.youtube.com/watch?v=jNQXAC9IVRw`, 19 s).
- Orçamento: 0.1 = 5 chamadas (baixar vídeo, baixar áudio, legenda, medir Deno e quickjs);
  0.2 = 4 chamadas (trecho e um vídeo curto com capítulos); 0.3 em diante, 2 por release.
- **Cookie e "Entrar com" com navegador: proibido** sem autorização escrita do Castro.
- Todo o resto roda no servidor local.

Cada teste roda com `CLSAVE_DADOS` numa pasta nova em `tests/ui/.dados/<data-hora>` e
`CLSAVE_FONTE_DEPS=http://127.0.0.1:8790/deps`. As dependências reais são baixadas uma vez
do GitHub para `tests/ui/cache/` por `tests/ui/baixar-deps.mjs` (com checksum). Fora os
testes de Fase 0, o harness copia o cache para `<dados>\bin` antes de abrir o app.
Conferência de arquivo por `tests/ui/ffprobe.mjs` (duração, streams, tamanho, tags).

## 6. Tarefas

Formato: **Arquivos** · **Pronto quando** · **Teste UI**. Toda tarefa termina com
`cargo test` passando (funções puras) e o teste UI dela verde. CHANGELOG em "Não lançado".

### Release 0.1.0: Fase 0, fila, vários links, legendas

**T0. Harness de UI.** Arquivos: `tests/ui/package.json`, `servidor.mjs`, `fixtures.mjs`,
`app.mjs` (sobe app, conecta CDP, fecha), `ffprobe.mjs`, `baixar-deps.mjs`, `real.mjs`
(regra de intervalo), `.gitignore` (`tests/ui/cache/`, `tests/ui/.dados/`, `.real.json`).
Pronto: `npm test` em `tests/ui` abre o app e fecha, e `item3.mp4?lento=30` leva pelo menos
8 s para baixar por `curl` (sem isso T5, T6 e T27 não conseguem pausar; no protótipo deste
planejamento o atraso do servidor não segurou). Teste: esperar texto "CLSave" no `h1`;
conferir a janela com 540 px úteis (`window.innerWidth`); alternar tema e ver
`data-tema="claro"`; trocar para EN e ver o botão "Search".

**T1. Corrigir progresso e acentos no download atual.** Arquivos: `lib.rs`. Acrescentar
`--progress` e `--encoding utf-8` em `baixar`. Pronto: barra anda. Teste: colar
`http://127.0.0.1:8790/item1.mp4?lento=60`, Buscar, Baixar; esperar `#enche` com largura
entre 1% e 99% em algum momento; esperar "Pronto!"; ffprobe: 6 s, h264 + aac. Repetir com
`acento.html` (`<title>Ação ✓ 日本</title>`); o teste troca `__TAURI__.core.invoke` por um
embrulho que guarda os argumentos, clica "Mostrar na pasta" (sem abrir o Explorer) e confere
que o `caminho` capturado é igual ao nome do arquivo no disco.

**T2. Pastas de dados e variáveis de teste.** Arquivos: `dados.rs`, `lib.rs`. D4 e D5;
`ytdlp()` passa a apontar `<dados>\bin\yt-dlp.exe`. Teste: abrir com cache copiado; rodapé
mostra "yt-dlp 2026.12.06" (ou a versão do cache).

**T3. Download das dependências.** Arquivos: `deps.rs`, `Cargo.toml`, `main.js`, `textos.js`,
`styles.css` (só o estado do `#aviso`). D3, D6. Teste A: dados vazios; o app aparece em até
3 s; `#aviso` mostra "Preparando" e porcentagem; esperar o aviso sumir; conferir `versoes.json`
com 3 itens; durante o preparo, colar `item1.mp4`, Baixar, ver "Preparando" no item e depois
"Pronto!". Teste B: `CLSAVE_FONTE_DEPS=.../deps-ruins`; esperar texto de `deps_checksum` e
o botão "Tentar de novo"; nenhum exe fica na pasta. Teste C: `.../trava`; esperar
`deps_tempo` em até 50 s; a janela continua respondendo (trocar tema funciona).

**T4. Argumentos de ffmpeg e Deno + medição do runtime (`@real`, 2 chamadas).** Arquivos:
`pedido.rs` (`montar_args`, com `cargo test` dos argumentos fixos), `lib.rs`. Teste UI local:
baixar `item1.mp4` com o ffmpeg do PATH escondido (`PATH` mínimo no harness) e ver sucesso.
Medição: pela linha de comando, `-s -v` no "Me at the zoo" com Deno e com qjs (baixado com
digest da API), anotar tempos e avisos de runtime neste documento.

**T5. Fila no Rust.** Arquivos: `fila.rs`, `processo.rs`, `lib.rs`. Estado, agendador,
evento `job`, `enfileirar`, `listar_jobs`, `cancelar`, `pausar`, `retomar`, `remover`.
`cargo test`: leitura das linhas `P|`, `T|`, `F|`. Teste UI por `invoke` via
`page.evaluate`: enfileirar 3 itens `?lento=30`; com limite 2, conferir 2 em "baixando" e
1 em "esperando"; cancelar um; `tmp\<id>` some.

**T6. Aba Fila na tela.** Arquivos: `index.html`, `fila.js`, `main.js` (vista e
`ajustarJanela`), `styles.css`, `textos.js`. Botão Baixar passa a enfileirar. Teste: baixar
`item1.mp4?lento=30`; aparece `⇩` com "1"; abrir Fila; ver barra; clicar ⏸, esperar
"Pausado", conferir `.part` em `tmp`; clicar ▶, esperar "Pronto!"; ffprobe 6 s. Clicar ✕
noutro item e ver "Cancelado". Conferir que a janela não tem barra de rolagem
(`document.documentElement.scrollHeight <= innerHeight`).

**T7. Vários links.** Arquivos: `main.js`, `textos.js`. Evento `paste` no `#url` divide por
linha e espaço (D10). Teste: `page.evaluate` dispara `paste` com 3 URLs locais; ficha mostra
"3 links"; Baixar; Fila com 3 itens; os 3 arquivos existem.

**T8. Legendas.** Arquivos: `lib.rs` (`analisar` devolve `legendas`), `pedido.rs`, `opcoes.js`,
`index.html`, `textos.js`. "Mais opções" com Legendas e Embutir. Teste local: Buscar
`pagina.html`; abrir Mais opções; escolher "pt"; marcar Embutir; Baixar; ffprobe com faixa
`subtitle` idioma `por`. Sem embutir: existe `.pt.vtt` (ou `.srt`) ao lado. `@real`
(1 chamada): legenda en do "Me at the zoo" embutida.

**T9. Atualização automática do yt-dlp.** Arquivos: `deps.rs`, `main.js`. D7. Teste: gravar
`ultimaAtualizacao` de 2 dias atrás, abrir com 1 job `?lento=30` em andamento; esperar o
evento `deps` com estado `adiado` (escutado por `page.evaluate`). O `-U` real fala com o
GitHub e troca o exe do cache, então o teste para no adiamento; a atualização de verdade é
conferida uma vez à mão no fechamento da 0.1.

**T10. Fechamento 0.1.** `@real` (2 chamadas): vídeo e MP3 do "Me at the zoo" pela tela;
CHANGELOG `0.1.0` e a mesma versão em `package.json`, `Cargo.toml` e `tauri.conf.json`
(vale para o fechamento de toda release); atualizar `estado-e-proximos-passos.md`. Revisão
independente antes de entregar.

### Release 0.2.0: corte

**T11. Cortar trecho.** Arquivos: `pedido.rs`, `opcoes.js`, `textos.js`. `--download-sections
"*ini-fim" --force-keyframes-at-cuts`, `pausavel: false` (D11). Teste: Buscar `item1.mp4`;
Mais opções; trecho 00:01 até 00:04; Baixar; ffprobe 3,0 s (tolerância 0,1). Fim antes do
início: botão desabilitado e texto de erro. `@real` (2): 00:05 a 00:10 do "Me at the zoo".

**T12. Capítulos.** Arquivos: `lib.rs` (`analisar` com `capitulos`), `pedido.rs` (todos via
`--split-chapters` para `tmp`, depois move só os marcados), `opcoes.js`. Teste: origem
`infojson:capitulos.info.json`; desmarcar "Meio"; Baixar; existem só `01 - Abertura` e
`03 - Fim`. `@real` (2): um vídeo público curto com capítulos, escolhido e anotado pelo executor.

**T13. Álbum.** Arquivos: `ffmpeg.rs`, `ferramentas.js`. D14. Teste: Ferramentas, Álbum,
origem `infojson:`; Adicionar; 3 MP3 com tags `title` = capítulo e `track` 1/3, 2/3, 3/3.

### Release 0.3.0: playlist, canal, só novos, agendar

**T14. Playlist com seleção.** Arquivos: `lib.rs`, `main.js`, `index.html`, `styles.css`.
D9. Teste: Buscar `feed.xml`; lista com 3 itens; Nenhum; marcar 1 e 3; Baixar 2 itens;
Fila com 2; arquivos `001 - Item 1` e `003 - Item 3` na subpasta "Feed teste".

**T15. Só novos.** Arquivos: `pedido.rs`, `lib.rs`. Teste: repetir T14 com "Só novos";
Buscar de novo; itens 1 e 3 aparecem "(já baixado)" e desmarcados; baixar só o 2.

**T16. Canal (últimos N).** Teste local: `feed.xml` com ÚLTIMOS 2 baixa itens 1 e 2. `@real`
opcional (1): listar um canal pequeno, sem baixar.

**T17. Agendar e velocidade.** Arquivos: `fila.rs`, `fila.js`, `opcoes.js`. Teste: agendar
para daqui a 1 min; Fila mostra "agendado HH:MM"; esperar "baixando" em até 75 s. Velocidade
1 MB/s com `longo.mp4`: velocidade mostrada até 1,1 MiB/s.

### Release 0.4.0: ferramentas de ffmpeg

**T18. Aba Ferramentas e origem local.** Arquivos: `ferramentas.js`, `index.html`,
`styles.css`, `lib.rs` (`info_arquivo`), `capabilities/default.json`. Teste: abrir ✂; grade
3x3; `window.clsave.soltarArquivos([item1.mp4])`; campo mostra o nome e "0:06".

**T19. Converter.** Teste: soltar `item1.mp4`, Converter para MP3; ffprobe só áudio mp3, 6 s.

**T20. Comprimir.** Teste: soltar `longo.mp4`, alvo 8 MB; arquivo final até 8 MB e duração
60 s. Predefinição WhatsApp: até 16 MB.

**T21. Foto do quadro (o GIF saiu do escopo).** Teste: quadro em 00:02: JPG 320x240.

**T22. Vertical 9:16 e volume igual.** Teste: vertical de `longo.mp4`: 404x720 (par) e 60 s.
Volume: `ffmpeg -af ebur128` no resultado dá integrado entre -17 e -15 LUFS.

**T23. Modo estudo.** Teste: origem `pagina.html`; saem `.txt` com "Ola mundo" e "Segunda
linha" sem `-->`, e MP3 com duração 4 s (6 s / 1,5, tolerância 0,2).

### Release 0.5.0: acabamento

**T24. Predefinições.** Teste: escolher Música; aba muda para Áudio, MP3, Máxima; salvar
"Minha" e conferir que volta após recarregar.

**T25. Histórico com busca.** Arquivos: `historico.rs`, `fila.js`. Teste: após 2 downloads,
aba Histórico com 2; digitar "item 1" sem acento e maiúscula diferente: 1 resultado; "Baixar
de novo" cria job.

**T26. Área de transferência.** Arquivos: `main.js`, `Cargo.toml`, `capabilities`. Teste:
`Set-Clipboard http://127.0.0.1:8790/item2.mp4`; disparar focus; aparece "Link copiado";
Colar preenche `#url`. Desligar na Fila e repetir: nada aparece.

**T27. Fila persistente.** Teste: 1 job `?lento=30` em andamento; fechar o app; abrir; item
aparece "Pausado"; retomar; arquivo completo.

**T28. Revisão visual.** Prints das vistas em claro e escuro, PT/EN/ES, comparados com o
aprovado (início idêntico ao de 09/12/2026 quando a fila está vazia).

## 7. Ordem de entrega

0.1.0 (T0 a T10), 0.2.0 (T11 a T13), 0.3.0 (T14 a T17), 0.4.0 (T18 a T23), 0.5.0 (T24 a
T28). Cada release: CHANGELOG, revisão independente, commit só quando o Castro pedir.

## 8. Riscos

- **Bloqueio do YouTube (429):** orçamento e intervalo da seção 5. Se aparecer, parar 2 h.
- **ffmpeg `latest` muda todo dia:** checksum pode não bater na virada (D3 repete uma vez).
- **Antivírus e SmartScreen:** baixar `.exe` para `%LOCALAPPDATA%` pode ser barrado; o erro
  precisa dizer isso em linguagem simples (código `deps_bloqueado` se o arquivo sumir).
- **Primeiro uso pesado:** cerca de 160 MB (yt-dlp + Deno + ffmpeg) em conexão fraca.
- **WebView2 com CDP:** se `connectOverCDP` não funcionar com o Tauri, a tarefa 0 trava tudo;
  plano B é testar o build de debug (`cargo build`) com a mesma variável.
- **Limite de velocidade é por download:** com 2 simultâneos o total dobra (dito na tela).
- **Mudança visual:** o `✂` no canto é a única novidade da tela inicial; precisa do aceite.
- **Escopo grande:** 29 tarefas. Entregar por release e parar para o Castro usar entre elas.

## 9. Fora deste plano

Publicação (licença, repositório, instalador, renomear `ytdl-spike` para `clsave`), SponsorBlock,
bandeja e notificações, extensão de navegador: continuam no `estado-e-proximos-passos.md`.

## 10. Decisões em aberto (só o Castro)

1. ffmpeg GPL (yt-dlp/FFmpeg-Builds, 92 MB, tem libx264) ou LGPL (BtbN, 83 MB, sem libx264;
   exigiria medir outro codificador H.264). Proposta: GPL, baixado no uso.
2. Deno (44 MB) ou quickjs (2 MB, velocidade a medir na T4).
3. Aceitar o `✂` fixo no canto superior esquerdo e o `⇩` que aparece com a fila.
4. Limite padrão de 2 downloads simultâneos (ou 3).
5. Área de transferência ligada por padrão.
6. 9:16 por corte central (proposta) ou com fundo desfocado.
7. Alvos de compressão oferecidos: 8, 16 (WhatsApp), 25 e 50 MB.
8. Vídeo com capítulos para o teste real da T12.
9. Link de vídeo dentro de playlist (`v=` e `list=`): proposta é abrir o vídeo, como hoje,
   com o link "Ver playlist".

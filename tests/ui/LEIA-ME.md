# Testes pela interface

Operam a tela do app como uma pessoa (digitar, clicar, conferir o arquivo gerado), via Chrome DevTools
Protocol no WebView2. Cada arquivo `NN-*.mjs` sobe o app (`npm run tauri dev`) com dados isolados
(`CLSAVE_DADOS` em `tests/ui/.dados/<dd-mm-aaaa_hh-mm-ss_xxxx>`), roda e fecha o app. Tudo vem de um servidor local
de fixtures (porta 8790); nenhum teste comum usa a internet depois do cache.

## Como rodar

```bash
node tests/ui/baixar-deps.mjs   # uma vez: yt-dlp, Deno e ffmpeg reais do GitHub para tests/ui/cache (com checksum)
npm run test:ui                 # todos (feche o app antes: a porta 9222 é do teste)
npm run test:ui -- 12           # um
```

A primeira execução compila o app (minutos). Cada teste apaga a cópia dos binários ao fechar (260 MB por teste).

| Teste | O que cobre |
|---|---|
| 00 | harness: servidor lento (Range, `?lento`), app abre e fecha, tema, idioma |
| 01, 02 | **@real** (YouTube): vídeo MP4 e MP3 com capa pela Fila. Só com `CLSAVE_REAL=1` |
| 03 | idiomas PT/EN/ES, tema, erro traduzido, sem barra de rolagem |
| 04 | MKV, M4A, Opus, FLAC, WAV e MP3 de uma fonte local |
| 05 | T1: barra de progresso anda; caminho com acento chega inteiro ao "Mostrar na pasta" |
| 06 | T2: pasta de dados por `CLSAVE_DADOS`, versão do yt-dlp no rodapé |
| 07 | T3 A: primeiro uso baixa as 3 dependências, aviso e item "Preparando" |
| 08 | T3 B: byte trocado, erro de integridade, nenhum exe fica |
| 09 | T3 C: servidor que trava, erro de tempo em até 50 s |
| 10 | T4: ffmpeg e Deno do app (PATH sem ffmpeg): MP4 e MP3 |
| 11 | T5: fila no Rust, limite 2, cancelar apaga a pasta temporária |
| 12 | T6: aba Fila (contador, barra, pausar, continuar, cancelar, Esc) e janela com o mesmo centro |
| 13 | T7: vários links |
| 14 | T8: legendas embutida e solta |
| 15 | T9: atualização do yt-dlp adiada com fila ativa |
| 16 | T10 **@real**: vídeo e MP3 do "Me at the zoo" |
| 17 | T11: cortar trecho (3,0 s), validação do fim antes do início, trecho sem botão de pausar |
| 18 | T12: separar por capítulos (fonte `infojson:`), só os marcados, pasta com o título, vídeo sem capítulos dá erro |
| 19 | T13: álbum (3 MP3 com título, faixa n/N, álbum, artista e capa) |
| 21 | T14 a T16: playlist com seleção (Nenhum, marcar 1 e 3), subpasta e `NNN - título`, Só novos (já baixado, so-novos.txt), Últimos N |
| 22 | T17: agendar (daqui a 1 min; hora passada vale amanhã; cancelar) e velocidade de 1 MB/s |
| 23 | T18: aba ✂ Ferramentas (grade 3 x 3, Esc), arrastar/soltar pela costura, Cortar um arquivo local, estudo recusa arquivo |
| 24 | T19: converter MP4 para MP3 (só áudio, 6 s) e MKV; arquivo sem vídeo para MP4 dá erro |
| 25 | T20: comprimir `longo.mp4` (30 MB) para 8 MB, 60 s, alvos oferecidos |
| 26 | T21: foto do quadro em 00:02 (JPG 320x240); instante fora do vídeo dá erro |
| 27 | T22: vertical 9:16 (404x720, 60 s) e volume igual (-17 a -15 LUFS) |
| 28 | T23: modo estudo (.txt sem tempos e MP3 em 1,5x = 4 s) e erro sem legenda |
| 29 | T24: predefinições Música e WhatsApp (e o efeito no arquivo: -16 LUFS, 16 MB), "Minha" salva e volta depois de recarregar |
| 30 | T25: histórico, busca sem acento ("PAGINA"), baixar de novo, remover, limpar |
| 31 | T26: link copiado (Set-Clipboard do PowerShell), Colar, texto comum, desligar na Fila. Restaura a área de transferência |
| 32 | T27: fila persistente (fecha o app com download lento, reabre, "Pausado", continuar, próximo número) |
| 33 | T28: prints em `docs/prints` (PT, EN, ES x escuro, claro x 7 telas) e conferência de barra de rolagem |
| 20 | T11 **@real**: trecho 00:05 a 00:10 do "Me at the zoo" |

## Testes reais (YouTube): regras

- Só rodam com `CLSAVE_REAL=1` e depois de autorização.
- `real.mjs` recusa se a última chamada real foi há menos de 10 min, se já houve 6 nas últimas 24 h ou se houve
  bloqueio ("bot") há menos de 2 h. Cada chamada do yt-dlp ao YouTube conta 1.
- Nunca testar login por cookie de navegador (`Entrar com`) sem autorização do dono da conta.

## Costuras

- Pasta de destino: o teste grava `localStorage.pasta` (o diálogo nativo não é alcançável pelo CDP).
- `CLSAVE_TESTE=1` (o harness já liga): origem `infojson:<caminho>` lê um info.json local, no `analisar` e no
  download (`--load-info-json`). Serve aos testes de capítulos e álbum (`cache/fixtures/capitulos.info.json`).
- O harness grava `localStorage.sugerirLink = "0"` (a área de transferência de quem roda os testes não pode mexer na
  tela); o teste 31 liga de volta.
- `window.clsave.soltarArquivos([caminho])` (só com `CLSAVE_TESTE=1`) faz o mesmo que arrastar um arquivo do Windows
  para a janela; o diálogo nativo "Escolher arquivo" não é alcançável pelo CDP.
- `window.__clsaveInvoke` troca as chamadas ao Rust (espiar `mostrar_na_pasta` sem abrir o Explorer).
- O harness restaura o `localStorage` do app ao fechar, para não mexer nas preferências de uso real.

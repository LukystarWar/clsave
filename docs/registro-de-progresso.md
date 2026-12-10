# CLSave: registro de progresso da release 0.1.0

Execução do plano `docs/plano-implementacao.md` (T0 a T10), iniciada em 09/12/2026.
Formato: tarefa concluída, testes (comando e resultado) e desvios como "Ruling: o que, por quê, custo se errar".

## Rulings (desvios e escolhas do executor)

- Ruling: o botão ✂ (Ferramentas) NÃO entra na 0.1.0, só o ⇩ (Fila). Por quê: Ferramentas só existe na T18 (0.4.0); um botão que abre uma vista vazia confunde. Custo se errar: pequeno, é um botão e uma vista a acrescentar na T18.
- Ruling: o harness sobe o app com `npm run tauri dev` por teste (cada arquivo `NN-*.mjs` abre e fecha o app com `CLSAVE_DADOS` próprio). Por quê: dados limpos por teste e controle do PATH (sem ffmpeg do PC). Custo se errar: testes mais lentos (alguns segundos de partida cada).
- Ruling: o harness guarda o `localStorage` do app antes do teste e o restaura ao fechar. Por quê: o WebView do app compartilha `%LOCALAPPDATA%\com.castrolabs.clsave\EBWebView` com o uso real do Castro (pasta, idioma, tema). Custo se errar: nenhum, só preferências.
- Ruling: o teste 04 (formatos) passa a baixar do servidor local (`item1.mp4`) em vez de `download.blender.org`. Por quê: sem rede externa e sem depender de site de terceiros; mesmo conteúdo (MKV, M4A, Opus, FLAC, WAV, MP3, seletor de qualidade). Custo se errar: nenhum.
- Ruling: os testes 01 e 02 (YouTube) ficam marcados `@real` e só rodam com `CLSAVE_REAL=1` e a regra de intervalo. Por quê: ordem do Castro de não fazer chamada real nesta execução. Custo se errar: nenhum.
- Ruling (ajuste do Castro, 09/12/2026): GIF removido do escopo (ferramenta, teste T21, textos, pedido). "Foto do quadro" fica. Grade de Ferramentas com 8 itens (4 x 2 ou 3 + 3 + 2). O ffmpeg continua o GPL shared (compressão e 9:16 precisam do libx264). Custo se errar: nenhum, o build GPL serve com ou sem GIF.
- Ruling (ajuste do Castro): ✂ e ⇩ saem dos cantos e viram uma linha discreta logo abaixo de campo + Buscar, centralizada, com botões fantasma "✂ Ferramentas" (#nav-ferramentas) e "⇩ Fila · N" (#nav-fila, só com job; N em vermelho). Esc ou clicar no botão ativo volta ao início. Os cantos ficam só com idioma e tema. Nesta release só #nav-fila existe: #nav-ferramentas entra com a vista de Ferramentas (T18), porque um botão sem vista é confuso (substitui o Ruling anterior sobre o ✂). Custo se errar: acrescentar o botão, uma linha.
- Ruling (correção do Castro, substitui a regra "topo a 4%"): `ajustarJanela` mantém o mesmo centro (lido de `outerPosition`/`outerSize` antes do `setSize`) ao crescer ou encolher, para cima e para baixo; depois desloca o mínimo para caber na área útil (`screen.avail*` x dpr do WebView, pixels físicos, `PhysicalPosition`, permissão `core:window:allow-set-position`). Se o usuário arrastar a janela, o centro de referência é o da posição atual. Custo se errar: pequeno (uma função).
- Ruling: ffmpeg continua o GPL shared (confirmado pelo Castro).
- Ruling (benchmark do agente principal, 09/12/2026, yt-dlp 2026.12.06): `-N 4` entra nos argumentos fixos de `montar_args` (coberto por `cargo test`). Em fonte fragmentada (HLS fMP4, 27,7 MB): -N 1 = 15,8 s, -N 4 = 6,6 s, -N 8 = 5,3 s; em arquivo direto de 14,6 MB não mudou (3,8 s contra 3,5 s). Não uso 8 (2 jobs seriam 8 conexões). Sem aria2c (dependência extra sem ganho no caso comum). Custo se errar: nenhum.

## Pendências para o Castro

- Testes @real (YouTube) escritos e NÃO executados: ver lista no fim deste arquivo.

## Tarefas

### T0. Harness de UI: concluída (09/12/2026)
- Arquivos novos em `tests/ui`: `package.json`, `servidor.mjs` (porta 8790: Range 206, Content-Type, `?lento=KB/s`, `/trava/`, `/deps/`, `/deps-ruins/`), `fixtures.mjs`, `app.mjs` (sobe `npm run tauri dev` com `CLSAVE_DADOS`, `CLSAVE_FONTE_DEPS`, PATH sem o ffmpeg do PC, conecta no CDP 9222, fecha com taskkill), `ffprobe.mjs`, `baixar-deps.mjs` (yt-dlp, Deno e ffmpeg reais do GitHub com checksum, em `tests/ui/cache/deps`), `real.mjs` (regra de intervalo @real), `.gitignore`. `lib.mjs` foi reescrito (função `teste()` abre e fecha o app sempre). `run-all.mjs` mantido.
- Teste: `node tests/ui/00-harness.mjs`. Resultado: `item3.mp4?lento=30` levou 14,7 s (403 KB; o requisito era 8 s ou mais), Range devolve 206, `pagina.html` sai como `text/html`, h1 "CLSave", tema alterna, EN mostra "Search", sem barra de rolagem: tudo certo.
- Ruling: o teste de largura aceita de 540 a 560 px úteis (hoje a janela mede 556), não exatamente 540. Por quê: medi no app: `setSize` do Tauri define a área útil (inner), mas `ajustarJanela` soma as bordas (`extraL`, `extraA`), então a janela fica com 556 px de largura útil (e cerca de 35 px de folga embaixo). A tela inicial é a aprovada em 09/12/2026 nesse tamanho, então NÃO mexi (a regra era preservar `ajustarJanela`). Custo se errar: nenhum agora; consertar é tirar a soma das bordas (uma linha) e a janela passa a 540 de fato, com o aspecto levemente diferente do aprovado. Decisão do Castro.
- Ruling: `main.js` chama o Rust por `(window.__clsaveInvoke || __TAURI__.core.invoke)`. Por quê: `__TAURI__.core` é congelado e o teste precisa espiar `mostrar_na_pasta` sem abrir o Explorer. Custo se errar: nenhum (gancho inerte em produção).

### T1. Progresso e acentos no download atual: concluída
- `lib.rs` `baixar`: acrescentado `--progress` e `--encoding utf-8`. Teste vermelho antes (barra nunca passou de 1% a 99%), verde depois.
- Teste: `node tests/ui/05-progresso-acento.mjs`. Resultado: barra passou por 1 a 99%, "Pronto!", MP4 de 6,00 s h264+aac, título "Ação ✓ 日本" lido, caminho enviado ao `mostrar_na_pasta` igual ao arquivo no disco.

### T2. Pastas de dados e variáveis de teste: concluída
- `dados.rs` (D4/D5): `CLSAVE_DADOS`, `CLSAVE_FONTE_DEPS`; yt-dlp lido de `<dados>\bin`. `lib.rs` reescrito em módulos (`dados`, `deps`, `erros`, `fila`, `pedido`, `processo`, `analise`).
- Teste: `node tests/ui/06-dados.mjs`: rodapé "yt-dlp 2026.12.06", exe em `<dados>\bin`, sem aviso: tudo certo.
- Ruling: `CLSAVE_TESTE` e `window.clsave.soltarArquivos` não foram criados nesta release (só `infojson:` e soltar arquivo precisam deles, tarefas T12 e T18). Custo se errar: nenhum.
- Ruling: acrescentei as variáveis `CLSAVE_TIMEOUT_DEPS` (segundos, padrão 30) e `CLSAVE_ATRASO_ATUALIZACAO` (ms, padrão 5000). Por quê: tornar a T9 determinística; sem elas o comportamento é o do plano. Custo se errar: nenhum.
- Ruling: a data da última atualização do yt-dlp fica em `versoes.json` (`atualizado_em`), não em `localStorage.ultimaAtualizacao` como no protótipo. Por quê: a atualização passou para o Rust (D7). Custo se errar: nenhum.
- Ruling: `analisar` devolve `legendas` como lista de `{idioma, auto}` (o plano dizia lista de textos). Por quê: precisa distinguir manual de automática para o `--write-auto-subs`. Custo se errar: nenhum.
- Ruling: playlist/canal em `analisar` ficam para a T14 (hoje `--no-playlist`, como no plano da 0.1.0).

### T3. Download das dependências: concluída
- `deps.rs`: yt-dlp, Deno, ffmpeg GPL shared; checksum (D3, repete uma vez do zero); 30 s sem byte = `deps_tempo`; `.parcial` limpo; `versoes.json` com versão, sha256 e datas. Aviso `#aviso` com item e porcentagem e botão "Tentar de novo"; Buscar desabilitado sem o yt-dlp; job enfileirado antes do fim mostra "Preparando".
- Testes (todos tudo certo): `node tests/ui/07-deps-preparo.mjs` (A, 11 conferências: aviso com porcentagem, versoes.json com 3 itens, item "Preparando" e depois "Pronto!", 6 s), `08-deps-checksum.mjs` (B: erro de integridade, sem exe nem `.parcial`, Buscar desabilitado), `09-deps-tempo.mjs` (C: `deps_tempo` em 30 s, tema ainda alterna).
- Dependências extras do Rust: `tokio`, `reqwest` 0.13 (feature `rustls`, no lugar de `rustls-tls` que não existe mais), `futures-util`, `sha2` 0.11, `zip` 9. Ruling: a rota `/deps-lento/` (10 MB/s) foi acrescentada ao servidor para o preparo durar o bastante para ser visto. Custo se errar: nenhum.
- `cargo test`: 20 passaram (achar_hash em 3 formatos, argumentos, linhas P/T/F, análise, dados, erros).

### T4. Argumentos de ffmpeg e Deno: concluída (medição do runtime pendente)
- `pedido.rs` `montar_args` (`--ffmpeg-location`, `--no-js-runtimes --js-runtimes deno:<caminho>`, `-N 4`, `-P temp:`), coberto por `cargo test`.
- Teste: `node tests/ui/10-ffmpeg-do-app.mjs` com PATH sem o ffmpeg do PC: MP4 (vídeo+áudio, 6,0 s) e MP3 (6,0 s, convertido pelo ffmpeg do app): tudo certo.
- PENDENTE: medir Deno x quickjs no YouTube (`@real`, 2 chamadas) e o `qjs.exe` (bloqueado pela permissão para o planejador). Não rodei por ordem de não fazer chamada real. A decisão Deno x quickjs continua do Castro (seção 10 do plano).

### T5. Fila no Rust: concluída
- `fila.rs` e `processo.rs`: estado, agendador (limite 2, opção 3), evento `job`, `enfileirar`, `listar_jobs`, `cancelar` (marca antes de matar, `taskkill /T`, apaga `tmp\<id>`), `pausar`, `retomar`, `remover`, `limpar_concluidos`, `configurar_fila`.
- Teste: `node tests/ui/11-fila-rust.mjs`: 3 itens com limite 2 = baixando, baixando, esperando; cancelar apaga `tmp\1` e libera o terceiro: tudo certo.

### T6. Aba Fila na tela: concluída
- `index.html`, `fila.js`, `main.js`, `styles.css`, `textos.js` (+ `opcoes.js`). Botão "⇩ Fila · N" (#nav-fila) abaixo do campo; Esc e clicar de novo voltam ao início; cartões com barra, ⏸, ▶, ✕; limite e velocidade; "Limpar concluídos". Posição da janela: mesmo centro (ver rulings acima).
- Teste: `node tests/ui/12-fila-tela.mjs` (18 conferências): sem ⇩ antes do primeiro job; contador 1; barra andou; Pausado com `item1.mp4.part` em `tmp`; ▶ até "Pronto!" com 6 s; ✕ vira Cancelado; Esc volta; centro vertical igual (tolerância 2 px, medido 520 para 520,5 e 521) e janela inteira dentro da área útil no início, na ficha (418 para 971 px de altura) e na Fila; sem barra de rolagem na ficha e na Fila.
- Testes 03, 04 e 05 migrados para o novo fluxo (03 e 05 verdes após a migração; 04 com a matriz local MKV, M4A, Opus, FLAC, WAV, MP3). 01 e 02 reescritos para a Fila, marcados @real, só validados com `node --check`.
- Incidente: o disco da máquina encheu (6,3 GB em `tests/ui/.dados`, 260 MB de ffmpeg copiado por teste). Apaguei só `tests/ui/.dados`; o harness agora apaga `<dados>\bin` ao fechar cada teste. Nada fora da pasta de teste foi apagado.

### T7. Vários links: concluída
- Evento `paste` no `#url` divide por URL; ficha "3 links" com lista, sem miniatura, qualidades 1080/720/480/360 e sem "Mais opções".
- Teste: `node tests/ui/13-varios-links.mjs`: ficha "3 links", 3 itens na Fila, `item1.mp4`, `item2.mp4`, `item3.mp4` no disco, sem barra de rolagem: tudo certo.

### T8. Legendas: concluída
- `analisar` devolve as legendas, `pedido.rs` monta `--write-subs`, `--write-auto-subs`, `--sub-langs`, `--embed-subs`; "Mais opções" com Legendas e Embutir (`opcoes.js`).
- Teste: `node tests/ui/14-legendas.mjs`: seletor lista `pt`, MP4 com faixa `mov_text` e idioma `por`; sem embutir sobra `.pt.vtt` ao lado; sem barra de rolagem: tudo certo. `@real` (legenda en do "Me at the zoo"): PENDENTE.
- Observação: páginas HTML com `<video>` viram "Título (1)" no nome do arquivo (comportamento do yt-dlp com entrada de playlist de um item).

### T9. Atualização automática do yt-dlp: concluída
- `deps::vigiar`: 5 s depois de abrir, se passaram 24 h, `yt-dlp -U` só com a fila vazia; com fila ativa emite `deps` com `adiado`; uma tentativa por abertura; `versoes.json` regravado depois. Botão ↻ manual recusa com "ocupado" se houver download.
- Teste: `node tests/ui/15-atualizacao.mjs`: `atualizado_em` de 2 dias atrás + job `?lento=30`: evento `adiado`, nenhum `atualizando`: tudo certo. A atualização real (`-U` no GitHub) NÃO foi exercitada: conferir uma vez à mão (o plano já previa).

### T10. Fechamento 0.1: concluída, com pendências @real
- Versão 0.1.0 já estava em `package.json`, `Cargo.toml` e `tauri.conf.json` (conferido; nada a mudar). `CHANGELOG.md` com a seção `[0.1.0] - 09/12/2026`. `README.md`, `CLAUDE.md`, `tests/ui/LEIA-ME.md` e `estado-e-proximos-passos.md` atualizados. Pacote não renomeado (fora do plano).
- Revisão independente: `codex exec --sandbox read-only --skip-git-repo-check` sobre cópia sem dados pessoais (código, testes e plano). Achados reais corrigidos: (1) corrida entre execução antiga e nova depois de pausar e retomar: cada execução tem agora `geracao` e só ela mexe no job e na pasta temporária; (2) pausa que chega com o download já terminado vira "Pronto" em vez de "Pausado"; (3) atualização do yt-dlp (manual e automática) com trava atômica `travar_atualizacao` compartilhada com o agendador; (4) `analisar` com `kill_on_drop`; (5) corrida do snapshot `listar_jobs` com eventos na Fila; (6) teto de 800 MB por download e 1,5 GB por extração de zip, e validação do `ffmpeg.exe` antes de trocar a pasta; (7) resposta de `analisar` de outro link (campo editado durante a busca) descartada; (8) testes: 07 deixou de ter `confere(true)`, 11 passou a provar que não sobra `yt-dlp.exe` depois de cancelar, e o `run-all` agora avisa quando há testes @real pulados (código 77).
- Achados NÃO corrigidos (decisões registradas): checksum vem do mesmo endereço do binário (D3 já dizia: prova integridade e não autenticidade; fixar hashes no app exigiria atualizar o app a cada release do yt-dlp); `analisar` fora da fila não bloqueia `-U` (a trava só considera downloads; risco baixo, o `-U` espera 1 s e o exe só trava se estiver em uso naquele instante).
- Resultado final: `cargo test` 20 passaram; `npm run test:ui`: 00, 03 a 15 verdes; 01, 02 e 16 pulados (@real).

## Testes @real aguardando autorização do Castro (nenhuma chamada ao YouTube foi feita nesta execução)
1. `CLSAVE_REAL=1 node tests/ui/01-download-video.mjs` (2 chamadas), `02-download-audio.mjs` (2) e `16-real-fechamento.mjs` (2). A regra de `real.mjs` exige 10 min entre rodadas e no máximo 6 chamadas por dia; já houve cerca de 6 hoje antes desta execução, então rodar só amanhã ou depois de autorizado.
2. Legenda `en` do "Me at the zoo" embutida (T8, 1 chamada).
3. Medição Deno x quickjs no "Me at the zoo" (`-s -v`, 2 chamadas) e baixar o `qjs.exe` (barrado pela permissão para o planejador).
4. `yt-dlp -U` de verdade (GitHub), uma vez à mão.
5. Login por cookie de navegador: proibido, não testado.

## Decisões que dependem do Castro
- Janela: hoje mede 556 px de largura útil e tem ~35 px de folga embaixo (o `ajustarJanela` soma as bordas duas vezes). Consertar deixa 540 de verdade; muda levemente o aspecto aprovado.
- Deno x quickjs (seção 10, item 2) depende da medição @real.
- ✂ Ferramentas só entra na 0.4.0 (T18); confirmar que o Castro aceita o início sem o botão até lá.

---

# Release 0.2.0: corte (T11 a T13), 09/12/2026

Execução de `plano-implementacao.md` (T11 a T13). Nenhuma chamada ao YouTube (os `@real` ficaram escritos e não rodados).

## Rulings da 0.2.0

- Ruling: o corte, os capítulos e o álbum ficam em "Mais opções" (sob o campo de link, dentro da ficha), como o Castro pediu; o ✂ Ferramentas só na 0.4.0. Por isso o teste da T13 usa a aba Áudio, "Álbum", em vez de "Ferramentas, Álbum" (o plano previa a aba Ferramentas). Custo se errar: pequeno, na 0.4.0 o Álbum ganha também um item em Ferramentas.
- Ruling: "Mais opções" passa a existir também na aba Áudio (antes só no Vídeo), porque trecho, capítulos e álbum valem para áudio. Legendas continuam só no Vídeo; Álbum só no Áudio. Custo se errar: nenhum.
- Ruling: o pedido ganhou `trecho`, `capitulos` (números marcados) e `album: bool`, no lugar do enum `ferramenta` do plano (que só tem sentido com a aba Ferramentas, 0.4.0). Por quê: menos estrutura sem uso. Custo se errar: dobrar `album` dentro do enum na 0.4.0 (uma troca).
- Ruling: capítulos usam "Separar por capítulos" (caixa) mais a lista para marcar; por padrão todos marcados quando liga. O trecho e os capítulos são exclusivos (ligar capítulos desliga os campos de trecho; no Rust, capítulos vence). Por quê: combinar os dois exigiria cortar partes de partes. Custo se errar: nenhum.
- Ruling: as partes saem em `<pasta escolhida>\<título do vídeo>\NN - <capítulo>.<ext>` (subpasta com o título, sem caracteres proibidos, até 100 letras). Por quê: capítulos de vários vídeos se misturariam e se sobrescreveriam ("01 - Intro"). O plano só dizia "move só os marcados". Custo se errar: tirar a subpasta é uma linha em `finalizar_capitulos`.
- Ruling: o arquivo inteiro do vídeo, no modo capítulos, é baixado numa pasta de trabalho dentro de `tmp\<id>` (nome fixo `completo.<ext>`) e apagado no fim; só as partes marcadas chegam à pasta final. Por quê: o Castro pediu "só os marcados". Custo se errar: nenhum. Custo conhecido: o vídeo inteiro é baixado mesmo que se marque um capítulo só (o yt-dlp não baixa capítulo isolado sem repetir o download por parte).
- Ruling: o álbum força MP3 (a escolha de formato da aba Áudio é ignorada nele), como o D14 (`-x mp3`). Faixa n/N conta só os capítulos marcados (1..N), não o número original. Título do capítulo vem do info.json do yt-dlp (`--write-info-json`), não do nome do arquivo, para não perder caracteres trocados pelo Windows. Capa: a miniatura do vídeo (`--write-thumbnail --convert-thumbnails jpg`), colada com `ffmpeg -c copy` (ID3v2.3, capa frontal). Custo se errar: nenhum.
- Ruling: capítulos sem álbum não recebem tag de faixa (M8: o yt-dlp não etiqueta as partes; o título interno fica o do vídeo). Custo se errar: pequeno; estender `finalizar_capitulos` para etiquetar sempre.
- Ruling: só aparece a opção de capítulos se o vídeo tem 2 ou mais. Com 1 capítulo não há o que separar. Custo se errar: trocar `>= 2` por `>= 1` em `montarOpcoes` (uma linha).
- Ruling: pausar continua valendo para capítulos (a etapa de download retoma do `.part`), mas some para trecho (D11). Fim antes do início: a tela desliga o Baixar e mostra o motivo; o Rust também recusa (código `trecho`) se chegar um pedido assim por fora. Custo se errar: nenhum (é só comportamento de borda).
- Ruling: `infojson:<caminho>` só funciona com `CLSAVE_TESTE=1` (D5). O `analisar` lê o arquivo direto, sem chamar o yt-dlp. A fixture `capitulos.info.json` ganhou `uploader` e `thumbnail` (capa gerada por ffmpeg, `capa.jpg`) para o teste de álbum e agora é regravada a cada execução. Custo se errar: nenhum.
- Ruling: telas baixas (esta tem 939 px úteis): com "Mais opções" aberto a ficha passava de 896 px e o Windows ficava com barra de rolagem. Duas medidas, só nessa situação: a área das opções rola por dentro (entre 90 e 300 px) e, se sobrarem menos de 200 px, o logo e a frase do topo se recolhem até as opções fecharem. A tela inicial e a ficha fechada continuam idênticas ao aprovado. Decisão do Castro: aceitar isso ou preferir outro jeito (por exemplo, miniatura menor com as opções abertas). Custo se errar: remover `limitarMais` e a classe `apertado`.
- Ruling: o campo de trecho é "TRECHO [início] até [fim]" em uma linha, com o fim mostrando a duração do vídeo como dica. Aceita `ss`, `mm:ss`, `hh:mm:ss` e decimais; fim vazio vale "até o final". Custo se errar: trocar os campos por outro estilo é só HTML e CSS, sem mexer no Rust.

## Tarefas

### T11. Cortar trecho: concluída
- `pedido.rs` (`Trecho`, `ler_tempo`, `secao`, `--download-sections "*H:MM:SS-H:MM:SS" --force-keyframes-at-cuts`), `fila.rs` (`pausavel`, recusa trecho inválido), `opcoes.js`, `index.html`, `styles.css`, `textos.js`.
- Teste `node tests/ui/17-trecho.mjs`: trecho 00:01 a 00:04 sai com 3,000 s; fim antes do início e formato errado desligam o botão com texto; o texto some ao corrigir; Rust recusa pedido inválido com mensagem traduzida; corte não é pausável (job baixando com `pausavel=false` e ⏸ escondido); sem barra de rolagem. Tudo certo.
- `@real` (2 chamadas, 00:05 a 00:10 do "Me at the zoo"): escrito em `tests/ui/20-real-corte.mjs`, NÃO rodado (ordem do Castro).

### T12. Capítulos: concluída
- `analise.rs` (`capitulos`), `capitulos.rs`, `pedido.rs` (`--split-chapters` numa pasta de trabalho, `-o chapter:%(section_number)02d - %(section_title)s.%(ext)s`), `fila.rs` (`finalizar_capitulos`), `opcoes.js`.
- Teste `node tests/ui/18-capitulos.mjs` (origem `infojson:capitulos.info.json`): 3 capítulos listados; desmarcar "Meio" deixa só `01 - Abertura.mp4` e `03 - Fim.mp4` (2 s cada), dentro da pasta do título; sem arquivo inteiro; pasta temporária limpa; cartão aponta para os 2 arquivos; nenhum marcado desliga o botão; vídeo sem capítulos dá "Este vídeo não tem capítulos para separar." e não grava nada. Tudo certo.
- `@real` (2 chamadas, um vídeo público curto com capítulos): NÃO escrito nem rodado. Falta escolher o vídeo (o plano deixa a escolha ao executor, mas sem poder consultar o YouTube não há como confirmar que ele tem capítulos). Pendente.

### T13. Álbum: concluída
- `ffmpeg.rs` (`args_etiqueta`), `fila.rs` (etiquetas por parte, progresso por faixa, cancelável), `opcoes.js` (Álbum na aba Áudio).
- Teste `node tests/ui/19-album.mjs`: 3 MP3 em `Video com capitulos\`, com `title` = Abertura, Meio, Fim, `track` 1/3, 2/3, 3/3, `album` = título do vídeo, `artist` = "Artista Teste", capa embutida (stream de vídeo) e ~2 s cada; Álbum some na aba Vídeo e libera "Separar por capítulos". Tudo certo.

## Verificação

Versões: `package.json`, `Cargo.toml` e `tauri.conf.json` em 0.2.0. `CHANGELOG.md` com `[0.2.0] - 09/12/2026`.

Revisão independente (agente Opus, somente leitura). Corrigido: faixas parciais ou criadas por um trabalho cancelado ou falho no álbum (agora apaga só o que o próprio trabalho criou, nunca um arquivo que já existia); PID do yt-dlp zerado depois que ele termina; trecho com nome próprio `<título> (trecho)` (o yt-dlp pulava o arquivo se o vídeo inteiro já existia); `--` antes da origem (um link começando com `-` nunca vira opção); legendas não são pedidas junto com capítulos; "Separar por capítulos" desmarca ao sair do Álbum para a aba Vídeo; `num - 1` sem pânico; nomes reservados do Windows na pasta (CON, NUL, COM1...). Não corrigido (decisão registrada): baixar de novo o mesmo vídeo por capítulos sobrescreve as faixas anteriores (Ruling: aceito, é o comportamento normal de reexecutar o mesmo pedido; custo se errar: nome com sufixo numérico em `finalizar_capitulos`); janela entre o fim do yt-dlp e o início da etapa de capítulos em que ainda dá para pausar (microssegundos); "Capítulo N" fixo em português quando o vídeo não dá título; trecho preenchido vale mesmo com "Mais opções" fechado; aviso de erro do trecho não muda de idioma ao trocar o idioma na hora; faltam testes de cancelar durante o álbum e do controle `pausavel === true` sem trecho.

## Verificação (rodada final, depois das correções da revisão)

- `cargo test`: 35 passaram, 0 falharam (esperado: tudo verde).
- `npm run test:ui`: 00, 03 a 10, 12 a 15, 17, 18 e 19 verdes. 01, 02, 16 e 20 pulados (`@real`, de propósito).
- `11-fila-rust.mjs` é intermitente: falhou "nenhum processo yt-dlp.exe sobrou depois de cancelar tudo" em 3 de 8 execuções (passou nas demais, e na primeira rodada completa da 0.2.0). Não mexi no cancelar; a hipótese é a corrida antiga do PyInstaller (o `.exe` abre um filho depois de o `taskkill /T` olhar a árvore). Não sei se já era assim na 0.1.0; precisa de uma correção própria (decisão do Castro: tratar na 0.3.0).
- T11 esperado 3,0 s: obtido 3,000 s. T12 esperado só `01 - Abertura` e `03 - Fim`: obtido exatamente isso. T13 esperado `title` = capítulo e `track` 1/3, 2/3, 3/3: obtido.
- Não rodado: os `@real` (20 para o trecho; o da T12 não foi escrito porque falta o Castro escolher o vídeo com capítulos, item 8 da seção 10 do plano).

---

# Correção do teste 11 e release 0.3.0 (T14 a T17), 09/12/2026

## Teste 11 (cancelar deixava yt-dlp.exe vivo)
- Causa provável: o `yt-dlp.exe` (PyInstaller) cria um filho; se ele nasce entre a leitura da árvore pelo `taskkill /T` e a morte da raiz, fica órfão (o PID da raiz continua como "pai" dele).
- Correção em `processo.rs` (`matar_arvore`): depois do `taskkill`, uma varredura em segundo plano (8 vezes, a cada 400 ms) procura filhos desse PID, em qualquer nível, e mata só os de nome `yt-dlp.exe` ou `ffmpeg.exe` (o PID da raiz pode ter sido reaproveitado por outro programa). Usa PowerShell (`Get-CimInstance Win32_Process`) sem janela.
- Ruling: PowerShell em vez de um Job Object do Windows. Por quê: Job Object exigiria uma dependência nova (`windows-sys`) e atribuir o processo ao job logo depois do `spawn`, com a mesma janela de corrida. Custo se errar: a varredura gasta um PowerShell a cada 400 ms por até 3 s após cada cancelamento; se incomodar, trocar por Job Object.
- Verificação: `node tests/ui/11-fila-rust.mjs` rodou 10 vezes seguidas, 10 "tudo certo" (antes falhava cerca de 3 em 8). Não é prova de ausência de corrida, só uma amostra com margem.

## Rulings da 0.3.0

- Ruling: o `analisar` só faz a listagem (`--flat-playlist -J -I :200`) para links que não sejam um vídeo do YouTube (`watch?v=`, `youtu.be`, `shorts`, `live`); esses vão direto à análise de vídeo, o que poupa uma chamada ao YouTube por busca. Se a listagem trouxer 2 ou mais itens, é playlist; se vier um vídeo direto (arquivo `.mp4`), a resposta já serve; lista de 1 item (página com um `<video>`) refaz com `--no-playlist`. Custo se errar: uma chamada a mais de yt-dlp em páginas com um vídeo só.
- Ruling: link de vídeo com `list=` abre só o vídeo (como hoje) e NÃO tem o link "Ver playlist" que a decisão 9 da seção 10 do plano propõe. Por quê: a decisão é do Castro e o link é uma tela a mais. Custo se errar: acrescentar o link (chama `analisar` com a URL só com `list=`).
- Ruling: canal do YouTube pela raiz (`@nome`, `/channel/ID`, `/c/`, `/user/`) recebe `/videos` e abre com "Últimos 10". O campo "Últimos" existe em toda playlist (vazio = todos) e marca os N primeiros da lista. Por quê: o teste da T16 usa o feed local, então o campo não podia ser só de canal. Custo se errar: esconder o campo fora de canal (uma condição).
- Ruling: "Só novos" é gravado pelo próprio app (`so-novos.txt`, uma chave `<extrator> <id>` por linha) quando um item termina com a opção ligada, e NÃO pelo `--download-archive` do yt-dlp. Por quê: o item baixado sozinho tem outro id que o da listagem em extratores genéricos (o feed local não tem `id`; o app usa o `force_videoid` do link ou o próprio link), então o arquivo do yt-dlp não bateria com a lista. Custo se errar: trocar para `--download-archive` só funciona se as chaves coincidirem em cada extrator (no YouTube coincidem).
- Ruling: "(já baixado)" aparece sempre que a chave consta no arquivo; o item só sai da seleção quando "Só novos" está ligado. "Só novos" começa desligado a cada busca. Com "Últimos N" e "Só novos" juntos, vale os N primeiros da lista menos os já baixados. Custo se errar: nenhum.
- Ruling: a lista de itens rola por dentro com altura máxima de 220 px (o plano dizia 300) para caber em telas de 939 px úteis sem barra de rolagem na janela. Custo se errar: uma linha de CSS.
- Ruling: "Agendar" fica em "Mais opções" (hora do dia, `type=time`) e vale também para vários links e playlist; nesses modos "Mais opções" só mostra o Agendar (legendas, trecho e capítulos são de vídeo único). O campo tem a dica "Só funciona com o CLSave aberto." (D13). Agendado não conta no limite de simultâneos e some do "em andamento" só ao terminar; o cartão mostra "Agendado HH:MM". Custo se errar: nenhum.
- Ruling: a velocidade (1, 2 e 5 MB/s por download) já existia desde a 0.1.0; a T17 só ganhou o teste. Medi o máximo exibido contra o limite de 1 MiB/s (resultado no fim).
- Ruling: o nome do arquivo de item de playlist usa o título da lista (sem caracteres proibidos), não o título que o yt-dlp acha ao abrir o item solto (num feed genérico seria "item1" em vez de "Item 1"). Custo se errar: nenhum.

## Verificação da 0.3.0 (rodada final)

- `cargo test`: 42 passaram, 0 falharam.
- `npm run test:ui`: todos os testes rodados passaram (00, 03 a 15, 17 a 19, 21 e 22, inclusive o 11). Pulados de propósito: 01, 02, 16 e 20 (`@real`). Nenhuma chamada ao YouTube.
- T14: Nenhum desmarca e desliga o Baixar; marcar 1 e 3 gera "Baixar 2 itens", 2 trabalhos na Fila e `Feed teste\001 - Item 1` e `003 - Item 3` (esperado igual).
- T15: com "Só novos" ligado, os itens 1 e 3 voltam como "(já baixado)" e desmarcados, só o 2 baixa; `so-novos.txt` com 3 chaves (esperado igual).
- T16: "Últimos 2" marca os 2 primeiros e baixa `001 - Item 1` e `002 - Item 2` (esperado igual). O `@real` opcional do canal não foi rodado.
- T17: agendado para o minuto seguinte, a Fila mostra "Agendado HH:MM", começa sozinho em até 75 s e termina; hora que já passou fica agendada para amanhã; cancelar funciona. Velocidade com 1 MB/s e `longo.mp4`: o teste exigiu máximo entre 0,5 e 1,1 MiB/s e passou (o valor exato não foi guardado).
- Não rodado: nenhum teste `@real`; sem cookies; sem commit nem push.

---

# Release 0.4.0 (T18 a T23): ferramentas de ffmpeg, 09/12/2026

Sem `@real`, sem cookies, sem commit. Visual aprovado mantido (o cabeçalho recolhido da 0.2.0 segue como está).

## Rulings da 0.4.0

- Ruling: o botão "✂ Ferramentas" (`#nav-ferramentas`) fica sempre visível sob o campo, ao lado de "⇩ Fila" (que só aparece com trabalho). Custo se errar: esconder o botão é uma linha; o aceite visual é do Castro.
- Ruling: o pedido ganhou `ferramenta` (texto), `mb`, `quadro_em` e `formato`, e não o enum `Ferramenta` do plano (mesma escolha de `album: bool` na 0.2.0). Álbum não usa `ferramenta`: a tela manda `album: true` e cai no fluxo da 0.2.0. Cortar de link manda o `trecho` do download; Cortar de arquivo local manda `ferramenta: "cortar"`. Custo se errar: nenhum.
- Ruling: com um link, a ferramenta baixa primeiro a fonte (melhor vídeo até 1080p em MP4, ou o áudio com a legenda no modo estudo) para `tmp\<id>\fonte\fonte.<ext>`, aplica o ffmpeg e entrega só o resultado na pasta escolhida. A fonte some junto com a pasta temporária. Custo se errar: comprimir um vídeo longo de link baixa o vídeo inteiro antes.
- Ruling: o idioma da legenda do modo estudo vai em `legendas.idioma` (começa no idioma da tela), com legenda automática permitida (`--write-auto-subs`) e nunca embutida. Sem legenda no idioma: erro `sem_legenda`, sem salvar nada. Custo se errar: nenhum.
- Ruling: modo estudo e Álbum só aceitam link: a tela avisa ("só funciona com link") e o Rust também recusa (`so_link`) se vier um arquivo. Custo se errar: nenhum.
- Ruling (decisão aberta do plano, item 7): alvos de compressão 8, 16 (WhatsApp), 25 e 50 MB, com "MB" contado como MiB (1024 x 1024 bytes), como na fórmula do D14. Padrão selecionado: 16 MB. Custo se errar: trocar o divisor, uma linha.
- Ruling (decisão aberta do plano, item 6): 9:16 por corte central, sem fundo desfocado (proposta do plano). Se o vídeo já é mais estreito que 9:16 só é recodificado (`crop=min(iw,...)`). Custo se errar: o fundo desfocado exige um `filter_complex` novo.
- Ruling: `-pass:v` (e não `-pass`) nas duas passadas do comprimir. Por quê: no ffmpeg desta versão o `-pass 2` também vale para o áudio e procura um `pass-1.log` que não existe (medi: 7,99 MB em 5,9 s com `-pass:v`). Custo se errar: nenhum.
- Ruling: volume igual usa o loudnorm de uma passada, como no D14, e saiu em -16,0 LUFS no teste (de -21,8 antes). Sem a segunda passada de medição. Custo se errar: arquivos muito dinâmicos podem sair um pouco fora de -16; a segunda passada resolve.
- Ruling: o nome da saída é `Nome (sufixo).ext` (`comprimido`, `9x16`, `volume`, `quadro`, `corte`, `1,5x`) e, se já existe, `Nome (sufixo) (2).ext`. Converter para o mesmo formato do original ganha o sufixo `(convertido)`. Nunca sobrescreve. Custo se errar: nenhum.
- Ruling: o arquivo local é lido com o ffprobe do app (`info_arquivo`). Arrastar um arquivo para a janela usa `onDragDropEvent` do Tauri; o teste usa a costura `window.clsave.soltarArquivos`, que só existe com `CLSAVE_TESTE=1`. O diálogo "Escolher arquivo" não é testável pelo CDP (só conferido pelo código). Custo se errar: o arrastar real do Windows não foi exercitado por teste automático; conferir uma vez à mão.
- Ruling: a velocidade limitada, o agendar e as legendas não se aplicam às ferramentas de arquivo local. O limite de velocidade vale só para a etapa de download do yt-dlp. Custo se errar: nenhum.
- Ruling: o yt-dlp pode escrever legendas junto do áudio (`--write-subs` agora vale também para o áudio do modo estudo). Antes só valia para vídeo.
- Ruling: com o "✂ Ferramentas" sempre visível a linha dos botões passou a existir também nas fichas (a janela cresce uns 40 px), então a ficha de playlist deixou de caber nos 896 px úteis desta tela. O cabeçalho recolhido (`apertado`, decisão mantida do Castro) agora também liga numa playlist quando a lista teria menos de 150 px, e a lista rola por dentro (90 a 220 px). Com 3 itens a lista aparece inteira. Custo se errar: o mesmo de `limitarMais`.
- Ruling (bug achado pela suíte): dois itens de playlist que terminavam juntos gravavam `so-novos.txt` ao mesmo tempo e juntavam duas chaves na mesma linha ("generic item1generic item3"). A gravação agora é uma por vez (trava) e a linha inteira vai numa escrita só. Corrige a 0.3.0.

## Verificação da 0.4.0 (rodada final)

- `cargo test`: 51 passaram, 0 falharam.
- `npm run test:ui`: todos os rodados passaram (00, 03 a 15, 17 a 19, 21 a 28); o 11 foi rodado mais 3 vezes seguidas, 3 "tudo certo". Pulados de propósito: 01, 02, 16 e 20 (`@real`). Nenhuma chamada ao YouTube.
- T18: grade 3 x 3 com 8 ferramentas; soltar `item1.mp4` mostra "item1.mp4 · 0:06 · 320x240"; Cortar de arquivo dá 3,00 s.
- T19: MP4 para MP3 = só áudio mp3, 6,00 s; MKV com vídeo e áudio; MP3 para MP4 dá "Este arquivo não tem imagem de vídeo".
- T20: `longo.mp4` (29,8 MB) para 8 MB: até 8 MiB, acima de 3 MiB, 60 s, com áudio.
- T21: quadro em 00:02 = JPG 320x240; 00:30 dá "Esse instante não existe no vídeo".
- T22: vertical 404x720, 60 s; volume -16,0 LUFS (de -21,8).
- T23: `.txt` com "Ola mundo" e "Segunda linha" sem tempos; MP3 de 4 s (±0,2); idioma `de` dá "não tem legenda no idioma escolhido" sem salvar nada.
- Não exercitado por teste: o diálogo "Escolher arquivo" e o arrastar real de arquivo do Windows (só a costura `soltarArquivos`). Conferir uma vez à mão.

---

# Release 0.5.0 (T24 a T28), 09/12/2026

Sem `@real`, sem cookies, sem commit. Visual aprovado mantido.

## Rulings da 0.5.0

- Ruling: as predefinições aplicam a aba, a maior altura disponível até o alvo (Celular e WhatsApp: até 720p; se o vídeo não tem, "Melhor"), o formato, a qualidade e as opções de "Depois de baixar". TV só embute legenda se o vídeo tem uma no idioma da tela (de preferência a manual). As do usuário guardam aba, altura, formato, áudio, qualidade, volume e tamanho (não a legenda), em `localStorage.predefinicoes`. Custo se errar: nenhum.
- Ruling: "Música" e "WhatsApp" não são ferramentas separadas: usam "Depois de baixar" (`pos_volume`, `pos_mb` no pedido). O arquivo baixado é trocado pelo resultado (mesmo nome, extensão do resultado). Comprimir um áudio é ignorado (segue com o arquivo). Custo se errar: o original não fica guardado; se o Castro quiser os dois, mudar `pos_processar`.
- Ruling: "Depois de baixar" e predefinições valem também para vários links e playlist (cada item é processado), mas não para capítulos, álbum nem ferramentas (já têm seu fluxo). Custo se errar: nenhum.
- Ruling: o histórico guarda o pedido inteiro (menos o agendamento) para o "Baixar de novo". Entram só downloads concluídos (também os de ferramentas). Limite de 1000, mais novo primeiro. A busca é feita no Rust, sem acento nem maiúscula, no título e no endereço. Custo se errar: nenhum.
- Ruling (decisão aberta do plano, item 5): a área de transferência vem ligada por padrão (D12), só é lida quando a janela ganha foco e só com a tela inicial aberta; texto que não é um único link `http(s)` é ignorado. Usa `tauri-plugin-clipboard-manager` (permissão só de leitura de texto). Custo se errar: o Castro pode preferir desligada por padrão: trocar o `!== "0"` por `=== "1"` em `main.js`.
- Ruling: a fila é gravada em `fila.json` a cada mudança de estado (D8). Ao abrir, esperando, agendado e baixando voltam como Pausado (retoma do `.part` se existir, senão recomeça do zero); concluídos, falhos e cancelados voltam como estavam (só os últimos 100). Ao fechar o app normalmente (evento de saída do Tauri), os não terminados são marcados como Pausado ANTES de matar os processos, para não virarem "Falhou" nem perderem a pasta temporária. Esse caminho do fechamento normal NÃO é exercitado por teste (o harness encerra o app à força); o que o teste prova é a restauração depois de uma queda. Custo se errar: conferir à mão uma vez fechando a janela no meio de um download.
- Ruling: o yt-dlp só grava o `.part` em blocos grandes; no arquivo pequeno de teste ele ainda estava vazio ao fechar, então o item restaurado recomeça do zero. O teste confere a restauração, o estado "Pausado", o continuar e o próximo número de trabalho, não o conteúdo do `.part`. Custo se errar: nenhum.
- Ruling: os prints ficam em `docs/prints` (42 PNG, 1,2 MB no total, leve; não coloquei no `.gitignore`). São regerados a cada rodada do teste 33. A comparação com o "aprovado de 09/12/2026" é visual (não há imagem de referência guardada): conferi a inicial, uma ficha, a playlist e as opções por olho. Nesta tela de 939 px úteis nenhuma das 42 telas tem barra de rolagem; o cabeçalho recolhido aparece nas fichas, como decidido. A miniatura quebrada nos prints é só das fixtures locais (sem imagem).
- Ruling: o harness passou a gravar `sugerirLink = "0"` para a área de transferência de quem roda os testes não aparecer nas telas; só o teste 31 liga.

## Verificação da 0.5.0 (rodada final)

- `cargo test`: 52 passaram, 0 falharam.
- `npm run test:ui`: todos os rodados passaram (00, 03 a 15, 17 a 19, 21 a 33); o 11 rodou mais 3 vezes seguidas, 3 "tudo certo". Pulados de propósito: 01, 02, 16 e 20 (`@real`).
- T24: Música (aba Áudio, MP3, máxima, volume ligado; saída `item1.mp3` com -16,0 LUFS) e WhatsApp (MP4, comprimir 16 MB; `item1.mp4` com 1121 KiB, 6,00 s); "Minha" volta depois de recarregar (Áudio e FLAC).
- T25: 2 downloads no Histórico, mais novo primeiro; "PAGINA" acha "Página de teste (1)"; baixar de novo cria o 3º trabalho; ✕ e Limpar funcionam.
- T26: link copiado aparece ao ganhar foco com "127.0.0.1:8790/item2.mp4", Colar preenche o campo, texto comum e opção desligada não mostram nada. A área de transferência original foi restaurada pelo teste.
- T27: fila.json gravado; depois de encerrar o app à força voltam 2 itens "Pausado" (inclusive o agendado), continuar leva a "Pronto!" com 6 s, próximo número de trabalho 3.
- T28: 42 prints (3 idiomas x 2 temas x 7 telas), nenhum com barra de rolagem; 1,2 MB em `docs/prints`.

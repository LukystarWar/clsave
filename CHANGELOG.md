# CHANGELOG

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/). Versionamento: [SemVer](https://semver.org/lang/pt-BR/) (MAJOR.MINOR.PATCH).

## [Não lançado]

### Adicionado
- Licença MIT, instalador do Windows (NSIS) e publicação no GitHub. Pacotes Cargo e npm renomeados de `ytdl-spike` para `clsave`.

## [0.5.0] - 09/12/2026

Acabamento: predefinições, histórico, link copiado e fila que sobrevive ao fechar.

### Adicionado
- Predefinições em "Mais opções": Celular (MP4 720p), TV (MP4 na melhor qualidade, com legenda embutida no idioma da tela quando o vídeo a tem), Música (MP3 máximo com volume igual) e WhatsApp (MP4 720p comprimido para 16 MB). "Salvar atual" guarda as suas (com nome) e elas voltam depois de fechar o app.
- "Depois de baixar", também em "Mais opções": igualar o volume e/ou comprimir para 8, 16, 25 ou 50 MB. O arquivo baixado é trocado pelo resultado.
- Histórico (aba ao lado da Fila): os downloads concluídos, do mais novo para o mais antigo (até 1000), com busca que ignora acento e maiúscula no título e no endereço, "Baixar de novo", "Mostrar na pasta", ✕ e "Limpar histórico".
- Link copiado: ao voltar para a janela, se a área de transferência tem um link, aparece "Link copiado: ... Colar" sob o campo. Só sugere, nunca baixa sozinho; dá para desligar em "Fila > Sugerir link copiado".
- Fila persistente: a fila é gravada a cada mudança. Ao abrir de novo, o que estava esperando, agendado ou baixando volta como "Pausado" (basta "Continuar"). Ao fechar o app normalmente, os downloads em andamento ficam pausados em vez de falhos.
- Revisão visual: prints das telas principais em `docs/prints` (PT, EN e ES, tema escuro e claro) e teste que confere que nenhuma tela tem barra de rolagem nesta tela de 939 px úteis.
- Testes de interface 29 a 33.

### Implantação
- Dependência nova: `tauri-plugin-clipboard-manager` (leitura de texto da área de transferência). Primeira compilação baixa a biblioteca.
- Arquivos novos na pasta de dados: `fila.json` e `historico.json`. Para desfazer, apague-os.

## [0.4.0] - 09/12/2026

Aba "✂ Ferramentas": mexer em arquivos do computador ou em links com o ffmpeg.

### Adicionado
- Botão "✂ Ferramentas" sob o campo de link (sempre visível, ao lado de "⇩ Fila"). A vista tem 8 ferramentas: Cortar, Comprimir, Foto do quadro, Converter, Vertical 9:16, Volume igual, Modo estudo e Álbum. A origem é um link, o caminho de um arquivo, "Escolher arquivo" ou um arquivo arrastado para a janela (a janela mostra nome, duração e tamanho do quadro).
- Converter: MP3, M4A, Opus, FLAC e WAV (só áudio), MP4, MKV e WebM. Um arquivo sem imagem não vira vídeo (erro em português).
- Comprimir para um tamanho (8, 16 "WhatsApp", 25 ou 50 MB): duas passadas de libx264 com teto de taxa, reduz para 480p ou 360p quando o alvo é apertado e refaz uma vez se passar do alvo.
- Foto do quadro: um JPG de alta qualidade no instante escolhido.
- Vertical 9:16: corte central sem ampliar, largura par, áudio copiado quando o contêiner permite.
- Volume igual: normaliza para -16 LUFS (loudnorm), copiando o vídeo.
- Modo estudo (só link): a legenda vira um `.txt` sem tempos, sem marcas e sem a linha repetida da legenda automática, e o áudio sai em MP3 a 1,5x.
- Cortar e Álbum também ficam na vista (o Cortar de arquivo local recodifica para ser exato; link usa o mesmo corte do download).
- Os arquivos saem na pasta de destino como `Nome (comprimido).mp4`, `Nome (9x16).mp4`, `Nome (quadro).jpg` etc., sem sobrescrever o que já existe. Link e ferramenta: o app baixa a fonte (até 1080p) numa pasta temporária, aplica a ferramenta e só entrega o resultado.
- Testes de interface 23 a 28, um por tarefa, conferidos com ffprobe e ebur128.

### Alterado
- O yt-dlp pode baixar legendas junto com o áudio (usado no modo estudo).

## [0.3.0] - 09/12/2026

Playlists e canais, só novos e agendamento.

### Adicionado
- Playlist e canal: cole o link e a ficha mostra a lista (até 200 itens) para marcar o que baixar, com "Todos" e "Nenhum". Cada item vira um trabalho da fila, salvo em `<pasta>\<nome da lista>\NNN - título`. O botão mostra "Baixar N itens". Link de um vídeo do YouTube com `list=` continua baixando só o vídeo.
- Canal do YouTube: o link da raiz (`@nome`, `/channel/`, `/c/`, `/user/`) abre a aba Vídeos e vem com "Últimos 10"; o campo "Últimos" marca só os N primeiros da lista (vale para qualquer playlist).
- Só novos: o CLSave anota o que baixou com essa opção ligada (`so-novos.txt` na pasta de dados) e, ao buscar a lista de novo, mostra "(já baixado)" e desmarca esses itens.
- Agendar: em "Mais opções" escolha uma hora do dia; o download começa nela (se a hora já passou, vale amanhã). Só funciona com o CLSave aberto. Vale para vídeo, vários links e playlist. A Fila mostra "Agendado HH:MM".
- Testes de interface 21 (playlist, só novos, últimos N) e 22 (agendar e velocidade).

### Corrigido
- Cancelar podia deixar um `yt-dlp.exe` vivo (o filho do yt-dlp nascia depois de o `taskkill` olhar a árvore de processos): agora uma varredura de alguns segundos mata os órfãos `yt-dlp.exe` e `ffmpeg.exe`. O teste 11 passou 10 vezes seguidas.

### Alterado
- "Mais opções" também aparece em vários links e playlist (só com o Agendar). O endereço enviado ao yt-dlp passa por `--`, para nunca virar opção.

## [0.2.0] - 09/12/2026

Corte: baixar só um pedaço do vídeo, separar por capítulos e montar um álbum de MP3.

### Adicionado
- Cortar trecho: em "Mais opções" há os campos "Trecho" de e até (`mm:ss` ou `hh:mm:ss`; o fim pode ficar vazio para ir até o final). O arquivo sai só com esse pedaço, com o corte exato. Fim antes do início ou formato errado desliga o botão Baixar e diz o motivo. O corte não pode ser pausado (recomeça do zero), então o botão ⏸ não aparece.
- Separar por capítulos: quando o vídeo tem 2 ou mais capítulos, "Mais opções" mostra "Separar por capítulos" com a lista para marcar quais ficar. Cada capítulo vira um arquivo `01 - Título`, numerados como no vídeo, dentro de uma pasta com o título do vídeo. Funciona em vídeo e em áudio.
- Álbum (aba Áudio): "Álbum: um MP3 por capítulo, com faixa e capa" gera um MP3 por capítulo com título do capítulo, faixa n/N, álbum (título do vídeo), artista (canal) e a capa do vídeo. O botão "✂ Ferramentas" continua para a 0.4.0; por ora o corte e o álbum são opções do download.
- Textos em PT, EN e ES para trecho, capítulos, álbum e as novas mensagens de erro.
- Testes de interface 17 (trecho), 18 (capítulos) e 19 (álbum), e o 20 (**@real**, trecho do "Me at the zoo", ainda não rodado). Origem `infojson:<caminho>` (só com a variável de teste `CLSAVE_TESTE=1`; sem ela nada muda) para testar capítulos e álbum sem internet.

### Alterado
- "Mais opções" também aparece na aba Áudio (trecho, capítulos e álbum).
- Em telas baixas, com "Mais opções" aberto, a área rola por dentro e, se ainda faltar espaço, o logo e a frase do topo se recolhem até fechar as opções (antes a janela passaria do tamanho da tela).

## [0.1.0] - 09/12/2026

Primeira versão que roda em outro computador: baixa o que precisa no primeiro uso e tem fila.

### Adicionado
- Primeiro uso (Fase 0): o app baixa o yt-dlp, o Deno (necessário ao YouTube) e o ffmpeg para a pasta de dados (`%LOCALAPPDATA%\com.castrolabs.clsave`), conferindo o checksum publicado, em segundo plano, com aviso e porcentagem na tela. Falha de rede, de integridade, de tempo (30 s sem receber dados) ou bloqueio do antivírus aparece em linguagem simples, com "Tentar de novo".
- Fila de downloads: até 2 ao mesmo tempo (opção de 1 a 3), com barra, velocidade, tempo restante, pausar (retoma do ponto onde parou), continuar e cancelar por item. Botão "⇩ Fila" discreto abaixo do campo de link, com o número de itens em andamento. Limite de velocidade (1, 2 ou 5 MB/s por download).
- Vários links de uma vez: cole dois ou mais e todos vão para a fila com as mesmas opções.
- Legendas em "Mais opções": baixar a legenda ao lado do vídeo ou embutir no arquivo.
- Atualização do yt-dlp ao abrir (no máximo uma vez a cada 24 h), adiada enquanto houver download em andamento.
- Download de vídeos fragmentados cerca de 2,4 vezes mais rápido (`-N 4`).
- Testes de interface (`tests/ui`): servidor local de fixtures, app aberto e fechado a cada teste, regra de intervalo para testes reais do YouTube.

### Corrigido
- A barra de progresso nunca andava (o `--print` do yt-dlp silenciava as linhas); agora usa `--progress`.
- Nome de arquivo com acento ou ideograma chegava truncado ao "Mostrar na pasta" (`--encoding utf-8`).
- A janela ao crescer (ficha, fila) deixava a borda de baixo fora da tela: agora mantém o centro e cabe na área útil.

### Alterado
- O yt-dlp e o ffmpeg deixam de vir do PATH ou da pasta `bin/` do projeto: o app usa os da própria pasta de dados.
- O runtime de JavaScript do yt-dlp é sempre o Deno do app, nunca o que estiver no PATH.

### Implantação
- Primeiro uso baixa cerca de 160 MB (yt-dlp 24 MB, Deno 44 MB, ffmpeg GPL "shared" 93 MB). Só Windows.
- Variáveis de teste: `CLSAVE_DADOS`, `CLSAVE_FONTE_DEPS`, `CLSAVE_TIMEOUT_DEPS`, `CLSAVE_ATRASO_ATUALIZACAO`.

## Histórico anterior à 0.1.0

### Adicionado
- Protótipo do CLSave em Tauri (09/12/2026): cola o link, mostra miniatura, título e as resoluções que o vídeo tem, e baixa em vídeo (MP4, MKV ou WebM) ou áudio (MP3, M4A, Opus, FLAC ou WAV), com capa e informações embutidas nos formatos que aceitam.
- Escolha da pasta de destino e botão "Mostrar na pasta" que abre o Explorer já com o arquivo selecionado.
- Entrada com o login de um navegador (Edge, Chrome ou Firefox) para vídeos com restrição ou quando o YouTube pede confirmação.
- Erros traduzidos para o idioma escolhido (bloqueio do YouTube, vídeo privado, restrição de idade, indisponível, sem internet).
- Atualização do yt-dlp pelo ícone ↻ e automática ao abrir, no máximo uma vez por dia.
- Interface em português, inglês e espanhol, com tema escuro (padrão) e claro.
- Janela compacta que cresce conforme o conteúdo, sem barra de rolagem.
- Ícone (C com seta de download), identidade visual e `GOVERNANCA.md` (padrão Castro Labs v1.3).

### Implantação
- (Protótipo, superado pela 0.1.0) lia o `yt-dlp.exe` de `bin/` e usava o `ffmpeg` do PATH.

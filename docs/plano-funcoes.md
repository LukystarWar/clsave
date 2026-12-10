# Plano de funções do CLSave

Atualizado em 09/12/2026. Base: protótipo Tauri em `clsave`, e a leitura dos
concorrentes (Open Video Downloader, yt-dlp GUI, VidFetch, Arroxy, Downvid,
Parabolic, dsymbol/yt-dlp-gui). Código deles não é copiado (OVD é AGPL, Arroxy é
GPL); só ideias de função.

Regra do produto: **poucos botões, linguagem de leigo**. Tudo que for avançado
fica escondido em "Mais opções".

## O que os concorrentes têm (e quantos)

| Função | Quem tem | Entra? |
|---|---|---|
| Colar link, prévia, escolher qualidade | todos | já feito |
| Yt-dlp e ffmpeg baixados e atualizados sozinhos | OVD, VidFetch, Downvid, imsyy | fase 0 |
| Fila com pausar, retomar e cancelar | OVD, imsyy, Downvid, VidFetch | fase 1 |
| Vários links de uma vez / arquivo .txt | OVD, Downvid | fase 1 |
| Playlist com escolha de itens | OVD, Parabolic, imsyy | fase 1 |
| Legendas (baixar ou embutir) | OVD, imsyy | fase 1 |
| Cortar trecho (início e fim) | OVD, Parabolic | fase 2 |
| Login pelo navegador (cookies) | OVD, Arroxy, imsyy, VidFetch | feito (lista de navegadores) |
| Histórico | VidFetch | fase 3 |
| SponsorBlock | OVD, imsyy | fase 3 |
| Atalho global, bandeja, notificações | OVD, Arroxy | fase 3 |
| Extensão de navegador | imsyy, Parabolic | depois |
| Proxy, netrc, aria2c, encoder de GPU | OVD (pedidos) | fora |

## Fase 0: precisa para funcionar em outro PC

1. Baixar yt-dlp e ffmpeg no primeiro uso, em pasta de dados do app, com
   conferência de integridade (checksum publicado no release oficial).
2. **Runtime de JavaScript**: o yt-dlp hoje exige um (deno, node, bun ou
   quickjs) para abrir o YouTube. Sem ele, avisa que alguns formatos podem
   faltar. Baixar o quickjs (leve) junto e passar `--js-runtimes`.
3. Atualizar o yt-dlp ao abrir o app, sem depender do botão.
4. Erros traduzidos (feito em parte). Pedido de login e bloqueio 429 já têm
   mensagem própria.
5. Aviso de uso e independência (README e tela "Sobre"): app independente, sem
   ligação com Google ou YouTube.

## Fase 1: uso do dia a dia

1. **Fila**: cada link vira uma linha com barra, pausar, cancelar e abrir
   pasta. Limite de 2 ou 3 downloads ao mesmo tempo.
2. **Colar vários links**: cada linha do campo vira um item da fila.
3. **Playlist**: ao colar, mostrar a lista com caixas de seleção ("todos",
   "nenhum") e baixar os marcados.
4. **Legendas**: caixa "incluir legendas" + idioma; opção de embutir no vídeo.
5. **Capa e informações** embutidas (já feito para áudio).

## Fase 2: ffmpeg, o diferencial para leigo

Tudo em "Mais opções" ou em uma aba "Ferramentas".

1. **Cortar trecho**: dois campos (início e fim) ou duas alças sobre a
   miniatura. Pelo yt-dlp: `--download-sections "*00:30-01:10"` com
   `--force-keyframes-at-cuts` (corte exato). Baixa só o trecho.
2. **Cortar por capítulos**: lista de capítulos do vídeo com caixas; baixa
   cada um como arquivo ou só os marcados.
3. **Comprimir para um tamanho** (ex.: caber no WhatsApp, 16 MB): ffmpeg com
   taxa calculada pela duração.
4. **Converter arquivo local**: arrastar um vídeo do PC e converter para MP4,
   MP3 ou GIF (sem baixar nada).
5. **GIF e imagem**: GIF de um trecho, ou capturar um quadro como JPG.
6. **Velocidade**: limite de banda (`--limit-rate`) para não travar a internet.

## Fase 3: acabamento

1. Histórico dos últimos downloads, com "baixar de novo" e "abrir pasta".
2. SponsorBlock (pular patrocínio, intro, outro) como uma caixa.
3. Monitorar a área de transferência: ao copiar um link, o app sugere baixar.
4. Notificação ao terminar e ícone na bandeja.
5. Modelo de nome de arquivo (título, canal, data) em "Mais opções".
6. Idioma da interface (PT-BR e EN) e atualização do próprio app pelo release.

## Erros dos concorrentes a evitar

- Playlist que não baixa inteira (imsyy #49, OVD #847, #900, Parabolic #1706).
- Idioma de áudio ignorado (imsyy #52, OVD #840): oferecer a escolha de faixa
  de áudio e testar com vídeo multilíngue.
- Janela de dependência confusa no Windows antigo (Downvid #100): baixar
  dependências com barra de progresso e texto simples.
- Travar ao baixar o yt-dlp na abertura (Arroxy #753): fazer em segundo plano,
  com tempo limite, e abrir o app mesmo se falhar.
- Instalador sem assinatura (VidFetch, Arroxy) gera aviso do SmartScreen e do
  Defender: avisar no README; assinar só se valer o custo.
- Mensagens técnicas ("Format unavailable"): traduzir sempre.

## Ordem sugerida

Fase 0, depois fila + vários links + legendas, depois corte por tempo
(a função que mais diferencia), depois playlist, comprimir e histórico.

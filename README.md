<p align="center">
  <img src="docs/logo.png" alt="CLSave" width="120">
</p>

<h1 align="center">CLSave</h1>

<p align="center">
  Baixe vídeos e áudios de qualquer site, numa janela simples, sem terminal.
</p>

<p align="center">
  <img alt="Tauri" src="https://img.shields.io/badge/Tauri-24C8D8?style=flat-square&logo=tauri&logoColor=ffffff">
  <img alt="Rust" src="https://img.shields.io/badge/Rust-000000?style=flat-square&logo=rust&logoColor=ffffff">
  <img alt="JavaScript" src="https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=000000">
</p>

## O que é

Aplicativo de desktop gratuito e de código aberto. Você cola o link, escolhe
vídeo ou áudio, a qualidade e o formato, e o arquivo vai para a pasta que
preferir. Funciona com os sites que o [yt-dlp](https://github.com/yt-dlp/yt-dlp)
suporta, que são centenas. A interface fala português, inglês e espanhol e tem
tema escuro e claro.

O CLSave é uma interface: quem baixa de fato é o yt-dlp, e quem junta vídeo e
áudio ou converte é o ffmpeg. Os dois são projetos independentes, usados como
programas separados.

> **Aviso.** O CLSave é independente e não tem ligação com o Google, o YouTube
> nem com os sites de onde você baixa. Baixe apenas conteúdo seu ou que o
> autor liberou, e respeite os termos de uso de cada serviço.

## Instalar

Baixe o instalador (`CLSave_x.y.z_x64-setup.exe`) na página de
[Releases](https://github.com/LukystarWar/clsave/releases) e execute. Só
Windows por enquanto.

O instalador ainda não é assinado digitalmente, então o Windows SmartScreen
pode avisar "O Windows protegeu o computador". Clique em **Mais informações** e
depois em **Executar assim mesmo**.

No primeiro uso o app baixa sozinho o yt-dlp, o Deno e o ffmpeg (cerca de
160 MB) para a pasta de dados, com conferência de integridade (checksum). Depois
disso funciona sem baixar nada além dos vídeos.

## O que faz

- Vídeo em MP4, MKV ou WebM, com a resolução que o vídeo tiver.
- Áudio em MP3, M4A, Opus, FLAC ou WAV, com capa e informações embutidas.
- Escolha da pasta de destino e entrada com o login de um navegador.
- Fila de downloads (pausar, continuar, cancelar), vários links de uma vez, legendas e histórico com busca.
- Playlist e canal (escolher itens, só os novos, últimos N), agendar e limitar a velocidade.
- Cortar por tempo ou por capítulos, álbum a partir de capítulos.
- Ferramentas sobre arquivos seus: converter, comprimir para um tamanho, foto de um quadro, vertical 9:16, volume igual e modo estudo.
- Predefinições (Celular, TV, Música, WhatsApp e a sua), sugestão do link copiado e fila que sobrevive ao fechar o app.
- Atualização do yt-dlp com um clique (e sozinha, uma vez por dia).

O que falta e o que vem a seguir está em [docs/estado-e-proximos-passos.md](docs/estado-e-proximos-passos.md).

## Como rodar a partir do código

Precisa de [Node.js](https://nodejs.org) e [Rust](https://rustup.rs).

```bash
npm install
npm run tauri dev      # abre o app
npm run tauri build    # gera o instalador em src-tauri/target/release/bundle
cargo test --manifest-path src-tauri/Cargo.toml
npm run test:ui        # testes pela interface (veja tests/ui/LEIA-ME.md)
```

Os testes de interface usam arquivos locais e não acessam a internet. Os que
usam o YouTube são opcionais e têm limite de uso, porque muitos downloads
seguidos fazem o YouTube bloquear a conexão por um tempo.

## Onde editar

- `src/`: a tela (HTML, CSS e JavaScript, sem build) e os textos em três idiomas.
- `src-tauri/src/`: o lado Rust (fila, yt-dlp, ffmpeg, ferramentas, histórico).
- `icones/`: script que gera o ícone.
- `docs/`: estado do projeto, plano de funções e prints das telas.

## Manutenção e acesso

- Cada versão sai como release no GitHub, com o instalador anexado.
- Antes de entrar na branch principal, quem desenvolve confere o diff e o app rodando.
- Não há segredo no projeto. O login por navegador lê os cookies da máquina de quem usa e nada sai dela.

## Licença

[MIT](LICENSE). O yt-dlp (Unlicense) e o ffmpeg (build GPL) são baixados em
tempo de uso e continuam sob as licenças deles; o CLSave não os redistribui.

## Feito com ajuda de IA

Parte do código e dos textos foi escrita com ajuda do Claude Code. Uma pessoa
revisa e responde pelo resultado.

---

<p align="center">
  <sub>
    Um projeto <b>Castro Labs</b>.
  </sub>
</p>

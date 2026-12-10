# CLSave: contexto de manutenção

Regras comuns dos projetos Castro Labs (mudanças, changelog, credenciais, IA): @GOVERNANCA.md

Aplicativo de desktop gratuito e de código aberto para baixar vídeos e áudios de
qualquer site que o yt-dlp suporte, com interface simples para quem não é
técnico. Assinatura: Castro Labs · Código aberto · yt-dlp.

## Stack

Tauri 2 (Rust no backend, HTML/CSS/JS puro no front, sem framework e sem
build do front). O yt-dlp e o ffmpeg são programas externos chamados como
processo, nunca copiados nem embutidos como código. Só Windows por enquanto
(`std::os::windows` em `src-tauri/src/lib.rs`).

## Como rodar

```bash
npm install
npm run tauri dev   # no primeiro uso o app baixa yt-dlp, Deno e ffmpeg sozinho
```

## Onde testar

Teste com vídeo público curto (ex.: "Me at the zoo"). Não rode dezenas de
downloads seguidos: o YouTube devolve 429 e pede confirmação de robô por um
tempo. Teste de login por navegador usa cookie da conta de quem roda; só com
autorização de quem é dono da conta.

## Estrutura

- `src/`: tela (`index.html`, `styles.css`, `main.js`, `textos.js` com o `TXT` em
  pt, en e es, `fila.js`, `opcoes.js`, `playlist.js`, `ferramentas.js`, `predefinicoes.js`, `historico.js`). `docs/prints/`: prints da revisão visual (teste 33). O `index.html` usa `data-i18n`,
  `data-i18n-ph` e `data-i18n-title`.
- `src-tauri/src/`: `lib.rs` (comandos e registro), `dados.rs` (pastas, JSON),
  `deps.rs` (primeiro uso: yt-dlp, Deno, ffmpeg com checksum; atualização),
  `pedido.rs` (`montar_args`, função pura), `fila.rs` (fila e agendador),
  `processo.rs` (linhas do yt-dlp, taskkill), `analise.rs`, `capitulos.rs` (partes, pasta final), `ffmpeg.rs` (etiquetas do álbum), `ferramentas.rs` (argumentos do ffmpeg por ferramenta), `legenda.rs` (VTT/SRT para texto), `historico.rs` (historico.json), `erros.rs`. Erros
  voltam como **código** (`bot`, `privado`, `idade`, `indisponivel`, `ffmpeg`,
  `link`, `cookies`, `rede`, `deps_*`, `outro:<texto>`); a tela traduz.
- `tests/ui/`: testes pela interface (ver `LEIA-ME.md`). `docs/registro-de-progresso.md`: diário da execução do plano.
- `icones/gerar.py`: gera o ícone (C com seta). `npm run tauri icon icone-fonte.png`
  refaz todos os tamanhos.
- `docs/`: `estado-e-proximos-passos.md` (retomar por aqui), `plano-funcoes.md`, `plano-implementacao.md`.

## Regras do projeto

- **Nome e marca:** CLSave. Nada de "YouTube" ou "YT" no nome (marca do
  Google). Sem "Castro" no nome. Sem o cubo da Castro Labs. Crédito sóbrio:
  só o texto "Castro Labs" no rodapé, sem logo e sem fonte decorativa.
- **Cor:** vermelho (`#e11d2e` no claro, `#ff3b4d` no escuro) sobre grafite
  ou branco. A seta do ícone é sempre `#e11d2e`.
- **Janela:** abre escondida (`visible: false`), mede o conteúdo e só então
  aparece (`ajustarJanela` em `main.js`), somando a barra de título e as
  bordas (`setSize` conta a janela inteira). Não fixar altura.
- **Licença de terceiros:** o Open Video Downloader é AGPL e o Arroxy é GPL.
  Ideias de função podem ser aproveitadas; código deles não entra aqui.
- **Texto:** sem travessão; datas no padrão brasileiro.

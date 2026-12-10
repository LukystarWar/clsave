// T13: álbum a partir de capítulos: 3 MP3 com título do capítulo, faixa n/N, álbum, artista e capa.
// (O botão "✂ Ferramentas" só chega na 0.4.0: nesta release o álbum é uma opção do download, na aba Áudio.)
import path from "node:path";
import { teste, preparar, baixarEEsperar, confere, semScroll, SAIDA, ffprobe, listarTudo } from "./lib.mjs";
import { FIXTURES } from "./fixtures.mjs";

await teste({}, async ({ page }) => {
  await preparar(page);
  await page.fill("#url", "infojson:" + path.join(FIXTURES, "capitulos.info.json"));
  await page.click("#buscar");
  await page.waitForSelector("#opcoes:not([hidden])", { timeout: 60000 });
  await page.click('.aba[data-tipo="audio"]');
  await page.click("#mais");
  await page.waitForSelector("#album", { state: "visible" });
  await page.check("#album");
  confere(await page.isChecked("#por-capitulos") && await page.isDisabled("#por-capitulos"), "Álbum liga e trava 'Separar por capítulos'");
  confere(await page.isVisible("#lista-capitulos"), "lista de capítulos visível no álbum");
  confere(await semScroll(page), "álbum aberto, sem barra de rolagem");
  confere(await baixarEEsperar(page, 1), "álbum concluído");

  const tudo = listarTudo().filter((f) => f.endsWith(".mp3")).sort();
  confere(tudo.length === 3 && tudo.every((f) => f.startsWith("Video com capitulos/")), `3 MP3 na pasta do vídeo (${tudo})`);
  const esperado = [["Abertura", "1/3"], ["Meio", "2/3"], ["Fim", "3/3"]];
  tudo.forEach((f, i) => {
    const j = ffprobe(path.join(SAIDA, f));
    const tg = j.format.tags || {};
    confere(tg.title === esperado[i][0], `${f}: title = ${tg.title}`);
    confere(tg.track === esperado[i][1], `${f}: track = ${tg.track}`);
    confere(tg.album === "Video com capitulos" && tg.artist === "Artista Teste", `${f}: álbum "${tg.album}", artista "${tg.artist}"`);
    confere(j.tipos.includes("video"), `${f}: tem capa embutida (${j.tipos})`);
    confere(Math.abs(j.duracao - 2) <= 0.3, `${f}: ${j.duracao.toFixed(2)} s`);
  });

  // Na aba Vídeo o Álbum some e o resto volta ao normal.
  await page.click('.aba[data-tipo="video"]');
  confere(!(await page.isVisible("#rot-album")), "Álbum some na aba Vídeo");
  confere(!(await page.isDisabled("#por-capitulos")), "'Separar por capítulos' destravado na aba Vídeo");
});

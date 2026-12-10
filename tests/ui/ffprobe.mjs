// Conferência de arquivo gerado: duração, streams, tamanho e tags.
import { execFileSync } from "node:child_process";
import fs from "node:fs";

export function ffprobe(arquivo) {
  const out = execFileSync("ffprobe", ["-v", "error", "-show_entries",
    "stream=codec_name,codec_type,width,height:stream_tags=language,title:format=duration,format_name:format_tags", "-of", "json", arquivo]).toString();
  const j = JSON.parse(out);
  j.tamanho = fs.statSync(arquivo).size;
  j.duracao = Number(j.format?.duration || 0);
  j.tipos = (j.streams || []).map((s) => s.codec_type);
  return j;
}

// Ferramentas de ffmpeg (0.4.0): argumentos puros (testáveis) e nomes dos arquivos de saída (D14).
use serde_json::Value;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Default, PartialEq)]
pub struct Sonda {
    pub duracao: f64,
    pub largura: u32,
    pub altura: u32,
    pub tem_video: bool,
    pub tem_audio: bool,
    pub capitulos: usize,
}

// Resposta do `ffprobe -print_format json -show_format -show_streams -show_chapters`.
pub fn ler_sonda(v: &Value) -> Sonda {
    let mut s = Sonda::default();
    s.duracao = v["format"]["duration"].as_str().and_then(|d| d.parse().ok()).or_else(|| v["format"]["duration"].as_f64()).unwrap_or(0.0);
    for f in v["streams"].as_array().cloned().unwrap_or_default() {
        match f["codec_type"].as_str() {
            // Capa de áudio (mjpeg/png anexado) não conta como vídeo.
            Some("video") if f["disposition"]["attached_pic"].as_i64() != Some(1) => {
                if !s.tem_video {
                    s.largura = f["width"].as_u64().unwrap_or(0) as u32;
                    s.altura = f["height"].as_u64().unwrap_or(0) as u32;
                }
                s.tem_video = true;
            }
            Some("audio") => s.tem_audio = true,
            _ => {}
        }
    }
    s.capitulos = v["chapters"].as_array().map(|c| c.len()).unwrap_or(0);
    s
}

// Lê duração, tamanho e faixas de um arquivo com o ffprobe do app.
pub async fn sondar(ffprobe: &Path, arquivo: &Path) -> Result<Sonda, String> {
    let out = crate::processo::comando(ffprobe)
        .args(["-v", "error", "-print_format", "json", "-show_format", "-show_streams", "-show_chapters"])
        .arg(arquivo)
        .kill_on_drop(true)
        .output()
        .await
        .map_err(|_| "deps_bloqueado".to_string())?;
    if !out.status.success() {
        return Err("arquivo".into());
    }
    let j: Value = serde_json::from_slice(&out.stdout).map_err(|_| "arquivo".to_string())?;
    let sonda = ler_sonda(&j);
    if sonda.duracao <= 0.0 || (!sonda.tem_video && !sonda.tem_audio) {
        return Err("arquivo".into());
    }
    Ok(sonda)
}

const AUDIO: [&str; 5] = ["mp3", "m4a", "opus", "flac", "wav"];
const VIDEO: [&str; 3] = ["mp4", "mkv", "webm"];

pub fn formato_valido(f: &str) -> bool {
    AUDIO.contains(&f) || VIDEO.contains(&f)
}

// Extensão da saída e sufixo do nome, por ferramenta. Erro = código de erro para a tela.
pub fn extensao_saida(ferramenta: &str, formato: &str, entrada: &Path, sonda: &Sonda) -> Result<(String, &'static str), String> {
    let ext_in = entrada.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    let mp4ish = ["mp4", "m4v", "mov"].contains(&ext_in.as_str());
    match ferramenta {
        "converter" => {
            if !formato_valido(formato) {
                return Err("formato".into());
            }
            if VIDEO.contains(&formato) && !sonda.tem_video {
                return Err("sem_video".into());
            }
            Ok((formato.to_string(), if ext_in == formato { "convertido" } else { "" }))
        }
        "quadro" => {
            if !sonda.tem_video {
                return Err("sem_video".into());
            }
            Ok(("jpg".into(), "quadro"))
        }
        "vertical" => {
            if !sonda.tem_video {
                return Err("sem_video".into());
            }
            Ok(("mp4".into(), "9x16"))
        }
        "comprimir" => {
            if !sonda.tem_video {
                return Err("sem_video".into());
            }
            Ok(("mp4".into(), "comprimido"))
        }
        "volume" | "cortar" => {
            let sufixo = if ferramenta == "volume" { "volume" } else { "corte" };
            let ext = if sonda.tem_video {
                if mp4ish { "mp4" } else { "mkv" }
            } else if ext_in == "mp3" {
                "mp3"
            } else {
                "m4a"
            };
            Ok((ext.into(), sufixo))
        }
        "estudo" => Ok(("mp3".into(), "1,5x")),
        _ => Err("ferramenta".into()),
    }
}

// "Nome (sufixo).ext"; se já existe, "Nome (sufixo) (2).ext" e assim por diante.
pub fn nome_saida(pasta: &Path, base: &str, sufixo: &str, ext: &str) -> PathBuf {
    let corpo = if sufixo.is_empty() { base.to_string() } else { format!("{} ({})", base, sufixo) };
    let mut p = pasta.join(format!("{}.{}", corpo, ext));
    let mut n = 2;
    while p.exists() {
        p = pasta.join(format!("{} ({}).{}", corpo, n, ext));
        n += 1;
    }
    p
}

fn s(x: &Path) -> String {
    x.display().to_string()
}
fn v(a: &[&str]) -> Vec<String> {
    a.iter().map(|x| x.to_string()).collect()
}
// Todo comando começa assim: sem perguntas, só erros, progresso em stdout.
fn base() -> Vec<String> {
    v(&["-y", "-v", "error", "-progress", "pipe:1", "-nostats"])
}

pub fn args_converter(entrada: &Path, saida: &Path, formato: &str) -> Vec<String> {
    let mut a = base();
    a.extend(v(&["-i", &s(entrada)]));
    let resto: &[&str] = match formato {
        "mp3" => &["-vn", "-c:a", "libmp3lame", "-q:a", "0"],
        "m4a" => &["-vn", "-c:a", "aac", "-b:a", "192k"],
        "opus" => &["-vn", "-c:a", "libopus", "-b:a", "128k"],
        "flac" => &["-vn", "-c:a", "flac"],
        "wav" => &["-vn", "-c:a", "pcm_s16le"],
        "webm" => &["-c:v", "libvpx-vp9", "-crf", "32", "-b:v", "0", "-c:a", "libopus", "-b:a", "128k"],
        "mkv" => &["-c:v", "libx264", "-crf", "20", "-preset", "medium", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k"],
        _ => &["-c:v", "libx264", "-crf", "20", "-preset", "medium", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart"],
    };
    a.extend(v(resto));
    a.push(s(saida));
    a
}

pub fn args_quadro(entrada: &Path, saida: &Path, em: f64) -> Vec<String> {
    let mut a = base();
    a.extend(v(&["-ss", &format!("{:.3}", em), "-i", &s(entrada), "-frames:v", "1", "-q:v", "2"]));
    a.push(s(saida));
    a
}

// Corte central 9:16 sem ampliar (largura par); se o vídeo já é mais estreito, só recodifica.
pub fn args_vertical(entrada: &Path, saida: &Path, copiar_audio: bool) -> Vec<String> {
    let mut a = base();
    a.extend(v(&["-i", &s(entrada), "-vf", "crop=min(iw\\,trunc(ih*9/16/2)*2):ih", "-c:v", "libx264", "-crf", "20", "-preset", "medium", "-pix_fmt", "yuv420p"]));
    a.extend(if copiar_audio { v(&["-c:a", "copy"]) } else { v(&["-c:a", "aac", "-b:a", "160k"]) });
    a.extend(v(&["-movflags", "+faststart"]));
    a.push(s(saida));
    a
}

// Volume: loudnorm de uma passada (D14); o vídeo é copiado.
pub fn args_volume(entrada: &Path, saida: &Path, tem_video: bool) -> Vec<String> {
    let mut a = base();
    a.extend(v(&["-i", &s(entrada), "-af", "loudnorm=I=-16:TP=-1.5:LRA=11"]));
    if tem_video {
        a.extend(v(&["-map", "0:v:0", "-map", "0:a:0", "-c:v", "copy"]));
    } else {
        a.push("-vn".into());
    }
    a.extend(if saida.extension().map(|e| e == "mp3").unwrap_or(false) { v(&["-c:a", "libmp3lame", "-q:a", "0"]) } else { v(&["-c:a", "aac", "-b:a", "192k"]) });
    a.push(s(saida));
    a
}

// Corte de um arquivo local (recodifica para ser exato).
pub fn args_cortar(entrada: &Path, saida: &Path, ini: f64, dur: Option<f64>, tem_video: bool) -> Vec<String> {
    let mut a = base();
    a.extend(v(&["-ss", &format!("{:.3}", ini), "-i", &s(entrada)]));
    if let Some(d) = dur {
        a.extend(v(&["-t", &format!("{:.3}", d)]));
    }
    if tem_video {
        a.extend(v(&["-c:v", "libx264", "-crf", "20", "-preset", "medium", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k"]));
    } else if saida.extension().map(|e| e == "mp3").unwrap_or(false) {
        a.extend(v(&["-c:a", "libmp3lame", "-q:a", "0"]));
    } else {
        a.extend(v(&["-c:a", "aac", "-b:a", "192k"]));
    }
    a.push(s(saida));
    a
}

// Modo estudo: o áudio em 1,5x.
pub fn args_estudo(entrada: &Path, saida: &Path) -> Vec<String> {
    let mut a = base();
    a.extend(v(&["-i", &s(entrada), "-vn", "-filter:a", "atempo=1.5", "-c:a", "libmp3lame", "-q:a", "2"]));
    a.push(s(saida));
    a
}

// Taxas para chegar ao tamanho (D14): (vídeo kbps, áudio kbps). `fator` multiplica o vídeo na segunda tentativa.
pub fn taxas_comprimir(mb: u32, duracao: f64, fator: f64) -> (u32, u32) {
    let total = (mb as f64 * 8.0 * 1024.0 * 1024.0 * 0.95 / duracao.max(1.0) / 1000.0).max(1.0);
    let audio = if total < 600.0 { 64.0 } else { 96.0 };
    let video = ((total - audio) * fator).max(100.0);
    (video.round() as u32, audio as u32)
}

pub fn escala_comprimir(video_kbps: u32) -> Option<u32> {
    if video_kbps < 500 { Some(360) } else if video_kbps < 1000 { Some(480) } else { None }
}

// Duas passadas libx264 com teto de taxa (M10). `log` é o prefixo do arquivo de estatísticas.
pub fn args_comprimir(entrada: &Path, saida: &Path, log: &Path, video: u32, audio: u32) -> [Vec<String>; 2] {
    let vk = format!("{}k", video);
    let buf = format!("{}k", video * 2);
    let filtro = escala_comprimir(video).map(|h| format!("scale=-2:min(ih\\,{})", h));
    let comum = |passe: &str| {
        let mut a = base();
        a.extend(v(&["-i", &s(entrada)]));
        if let Some(f) = &filtro {
            a.extend(v(&["-vf", f]));
        }
        a.extend(v(&["-c:v", "libx264", "-preset", "medium", "-pix_fmt", "yuv420p", "-b:v", &vk, "-maxrate", &vk, "-bufsize", &buf, "-pass:v", passe, "-passlogfile", &s(log)]));
        a
    };
    let mut p1 = comum("1");
    p1.extend(v(&["-an", "-f", "null", "NUL"]));
    let mut p2 = comum("2");
    p2.extend(v(&["-c:a", "aac", "-b:a", &format!("{}k", audio), "-movflags", "+faststart"]));
    p2.push(s(saida));
    [p1, p2]
}

#[cfg(test)]
mod testes {
    use super::*;
    use serde_json::json;

    fn tem(a: &[String], k: &str, val: &str) -> bool {
        a.windows(2).any(|w| w[0] == k && w[1] == val)
    }
    fn p(x: &str) -> PathBuf {
        PathBuf::from(x)
    }

    #[test]
    fn sonda_ignora_capa() {
        let j = json!({"format":{"duration":"6.016"},"chapters":[{}, {}],"streams":[
            {"codec_type":"audio"},
            {"codec_type":"video","width":300,"height":300,"disposition":{"attached_pic":1}}]});
        let s = ler_sonda(&j);
        assert!(!s.tem_video && s.tem_audio);
        assert_eq!(s.capitulos, 2);
        assert!((s.duracao - 6.016).abs() < 1e-9);
        let j2 = json!({"format":{"duration":"60"},"streams":[{"codec_type":"video","width":1280,"height":720},{"codec_type":"audio"}]});
        let s2 = ler_sonda(&j2);
        assert!(s2.tem_video && s2.largura == 1280 && s2.altura == 720);
    }

    #[test]
    fn extensoes_e_erros() {
        let video = Sonda { tem_video: true, tem_audio: true, duracao: 6.0, ..Default::default() };
        let audio = Sonda { tem_audio: true, duracao: 6.0, ..Default::default() };
        assert_eq!(extensao_saida("converter", "mp3", &p("a.mp4"), &video).unwrap(), ("mp3".to_string(), ""));
        assert_eq!(extensao_saida("converter", "mp4", &p("a.mp4"), &video).unwrap().1, "convertido");
        assert_eq!(extensao_saida("converter", "mp4", &p("a.mp3"), &audio).unwrap_err(), "sem_video");
        assert_eq!(extensao_saida("converter", "exe", &p("a.mp4"), &video).unwrap_err(), "formato");
        assert_eq!(extensao_saida("vertical", "", &p("a.mp3"), &audio).unwrap_err(), "sem_video");
        assert_eq!(extensao_saida("quadro", "", &p("a.mp4"), &video).unwrap().0, "jpg");
        assert_eq!(extensao_saida("volume", "", &p("a.webm"), &video).unwrap().0, "mkv");
        assert_eq!(extensao_saida("volume", "", &p("a.mov"), &video).unwrap().0, "mp4");
        assert_eq!(extensao_saida("volume", "", &p("a.flac"), &audio).unwrap().0, "m4a");
        assert_eq!(extensao_saida("volume", "", &p("a.mp3"), &audio).unwrap().0, "mp3");
        assert_eq!(extensao_saida("xx", "", &p("a.mp3"), &audio).unwrap_err(), "ferramenta");
    }

    #[test]
    fn nome_sem_sobrescrever() {
        let d = std::env::temp_dir().join("clsave-teste-nomes");
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        assert_eq!(nome_saida(&d, "Aula", "comprimido", "mp4"), d.join("Aula (comprimido).mp4"));
        std::fs::write(d.join("Aula (comprimido).mp4"), b"x").unwrap();
        assert_eq!(nome_saida(&d, "Aula", "comprimido", "mp4"), d.join("Aula (comprimido) (2).mp4"));
        assert_eq!(nome_saida(&d, "Aula", "", "mp3"), d.join("Aula.mp3"));
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn taxas_do_comprimir() {
        // 8 MB em 60 s: total ~1063 kbps, áudio 96, vídeo ~967, escala 480p
        let (v, a) = taxas_comprimir(8, 60.0, 1.0);
        assert_eq!(a, 96);
        assert!((960..=975).contains(&v), "{}", v);
        assert_eq!(escala_comprimir(v), Some(480));
        // clipe longo: total < 600, áudio 64, 360p abaixo de 500
        let (v2, a2) = taxas_comprimir(16, 600.0, 1.0);
        assert_eq!(a2, 64);
        assert!(v2 < 500 && escala_comprimir(v2) == Some(360));
        assert_eq!(escala_comprimir(1500), None);
        assert!(taxas_comprimir(8, 60.0, 0.5).0 < v);
        assert!(taxas_comprimir(1, 100000.0, 1.0).0 >= 100);
    }

    #[test]
    fn argumentos_das_ferramentas() {
        let c = args_comprimir(&p("in.mp4"), &p("out.mp4"), &p("log"), 967, 96);
        assert!(tem(&c[0], "-pass:v", "1") && tem(&c[1], "-pass:v", "2"));
        assert!(tem(&c[0], "-maxrate", "967k") && tem(&c[0], "-bufsize", "1934k"));
        assert!(tem(&c[0], "-vf", "scale=-2:min(ih\\,480)"));
        assert_eq!(c[0].last().unwrap(), "NUL");
        assert_eq!(c[1].last().unwrap(), "out.mp4");
        assert!(tem(&c[1], "-b:a", "96k"));
        let vt = args_vertical(&p("in.mp4"), &p("out.mp4"), true);
        assert!(tem(&vt, "-vf", "crop=min(iw\\,trunc(ih*9/16/2)*2):ih") && tem(&vt, "-c:a", "copy") && tem(&vt, "-crf", "20"));
        assert!(tem(&args_vertical(&p("in.mkv"), &p("out.mp4"), false), "-c:a", "aac"));
        let vol = args_volume(&p("in.mp4"), &p("out.mp4"), true);
        assert!(tem(&vol, "-af", "loudnorm=I=-16:TP=-1.5:LRA=11") && tem(&vol, "-c:v", "copy"));
        assert!(args_volume(&p("in.mp3"), &p("out.mp3"), false).contains(&"-vn".to_string()));
        let q = args_quadro(&p("in.mp4"), &p("out.jpg"), 2.0);
        assert!(tem(&q, "-ss", "2.000") && tem(&q, "-frames:v", "1") && tem(&q, "-q:v", "2"));
        assert!(tem(&args_estudo(&p("a.mp3"), &p("b.mp3")), "-filter:a", "atempo=1.5"));
        assert!(tem(&args_converter(&p("a.mp4"), &p("a.mp3"), "mp3"), "-c:a", "libmp3lame"));
        assert!(tem(&args_converter(&p("a.mp4"), &p("a.webm"), "webm"), "-c:v", "libvpx-vp9"));
        let ct = args_cortar(&p("a.mp4"), &p("b.mp4"), 1.0, Some(3.0), true);
        assert!(tem(&ct, "-ss", "1.000") && tem(&ct, "-t", "3.000"));
    }
}

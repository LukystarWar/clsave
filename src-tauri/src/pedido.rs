// O que o usuário pediu e a montagem (função pura) dos argumentos do yt-dlp.
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Deserialize, Serialize, Clone, Debug, Default)]
#[serde(default)]
pub struct Legendas {
    pub idioma: String,
    pub auto: bool,
    pub embutir: bool,
}

// Corte por tempo (T11): texto digitado pelo usuário ("mm:ss" ou "hh:mm:ss"); fim vazio vale "até o final".
#[derive(Deserialize, Serialize, Clone, Debug, Default)]
#[serde(default)]
pub struct Trecho {
    pub inicio: String,
    pub fim: String,
}

// "90", "1:30" ou "01:02:03.5" em segundos; vazio ou fora do formato devolve None.
pub fn ler_tempo(t: &str) -> Option<f64> {
    let t = t.trim();
    if t.is_empty() {
        return None;
    }
    let partes: Vec<&str> = t.split(':').collect();
    if partes.len() > 3 {
        return None;
    }
    let mut total = 0.0;
    for (i, p) in partes.iter().enumerate() {
        let v: f64 = p.trim().parse().ok().filter(|v: &f64| v.is_finite() && *v >= 0.0)?;
        // minutos e segundos têm de ser menores que 60 quando há uma unidade maior antes
        if i > 0 && v >= 60.0 {
            return None;
        }
        total = total * 60.0 + v;
    }
    Some(total)
}

fn formatar_tempo(seg: f64) -> String {
    let inteiro = seg.floor() as u64;
    let frac = seg - inteiro as f64;
    let (h, m, s) = (inteiro / 3600, (inteiro % 3600) / 60, inteiro % 60);
    if frac > 0.0005 {
        format!("{}:{:02}:{:06.3}", h, m, s as f64 + frac)
    } else {
        format!("{}:{:02}:{:02}", h, m, s)
    }
}

impl Trecho {
    pub fn vazio(&self) -> bool {
        self.inicio.trim().is_empty() && self.fim.trim().is_empty()
    }
    // Argumento do yt-dlp (`*ini-fim`) ou o motivo da recusa. Início vazio vale 0; fim vazio vale o final.
    pub fn secao(&self) -> Result<String, String> {
        let ini = if self.inicio.trim().is_empty() { 0.0 } else { ler_tempo(&self.inicio).ok_or("inicio_invalido")? };
        let fim = if self.fim.trim().is_empty() { None } else { Some(ler_tempo(&self.fim).ok_or("fim_invalido")?) };
        if let Some(f) = fim {
            if f <= ini {
                return Err("fim_antes_do_inicio".into());
            }
        }
        Ok(format!("*{}-{}", formatar_tempo(ini), fim.map(formatar_tempo).unwrap_or_else(|| "inf".into())))
    }
}

#[derive(Deserialize, Serialize, Clone, Debug, Default)]
#[serde(default)]
pub struct Pedido {
    pub origem: String,
    pub titulo: String,
    pub tipo: String,
    pub altura: u32,
    pub container: String,
    pub audio: String,
    pub qualidade: String,
    pub pasta: String,
    pub navegador: String,
    pub legendas: Option<Legendas>,
    pub trecho: Option<Trecho>,
    // Capítulos (T12): números (1, 2, 3...) dos que o usuário marcou. Some = separar por capítulos e guardar só estes.
    pub capitulos: Option<Vec<u32>>,
    // Álbum (T13): um MP3 por capítulo com título, faixa n/N, álbum, artista e capa. Sem `capitulos`, vale todos.
    pub album: bool,
    // Item de playlist ou canal (T14 a T16): subpasta com o nome da lista, posição na lista (001, 002...) e chave do
    // "só novos" (`<extrator> <id>`). `so_novos` grava a chave em so-novos.txt quando o item termina.
    pub subpasta: String,
    pub indice: u32,
    pub chave: String,
    pub so_novos: bool,
    // Agendar (T17): momento de início em milissegundos desde 1970 (hora local já convertida pela tela).
    pub inicio_em: Option<i64>,
    // Ferramentas (0.4.0): "comprimir", "quadro", "converter", "vertical", "volume", "estudo" ou "cortar" (arquivo local).
    // A origem pode ser um link (baixa a fonte antes) ou o caminho de um arquivo do computador.
    pub ferramenta: String,
    pub mb: u32,           // comprimir: tamanho alvo em MB
    pub quadro_em: String, // quadro: instante ("mm:ss")
    pub formato: String,   // converter: mp3, m4a, opus, flac, wav, mp4, mkv ou webm
    // Interno: baixa só a fonte (arquivo `fonte.<ext>` na pasta de trabalho) para uma ferramenta usar depois.
    pub fonte: bool,
    // Depois de baixar (predefinições, T24): igualar o volume e/ou comprimir para `pos_mb` MB (0 = não).
    pub pos_volume: bool,
    pub pos_mb: u32,
}

impl Pedido {
    pub fn modo_capitulos(&self) -> bool {
        self.album || self.capitulos.is_some()
    }
    // Trecho preenchido (com o texto vazio vale "sem corte").
    pub fn trecho_ativo(&self) -> Option<&Trecho> {
        self.trecho.as_ref().filter(|t| !t.vazio())
    }
}

pub struct Contexto {
    pub pasta: String,
    pub tmp: PathBuf,
    pub ffmpeg: PathBuf,
    pub deno: Option<PathBuf>,
    pub velocidade: Option<String>,
    // CLSAVE_TESTE=1: aceita origem `infojson:<caminho>` (vira --load-info-json), para testar sem internet (D5).
    pub teste: bool,
}

// O runtime de JavaScript é sempre o do app (D1), nunca o que estiver no PATH de quem usa.
pub fn args_js(deno: Option<&Path>) -> Vec<String> {
    let mut a = vec!["--no-js-runtimes".to_string()];
    if let Some(d) = deno {
        a.push("--js-runtimes".into());
        a.push(format!("deno:{}", d.display()));
    }
    a
}

// Subpasta da playlist dentro da pasta escolhida (nome sem caracteres proibidos do Windows).
fn pasta_final(p: &Pedido, base: &str) -> String {
    if p.subpasta.trim().is_empty() {
        base.to_string()
    } else {
        Path::new(base).join(crate::capitulos::nome_de_pasta(&p.subpasta)).display().to_string()
    }
}

fn nome_seguro(t: &str) -> String {
    let n = crate::capitulos::nome_de_pasta(t);
    if n == "CLSave" && t.trim().is_empty() { "%(title)s".into() } else { n }
}

pub fn montar_args(p: &Pedido, c: &Contexto) -> Vec<String> {
    let mut a: Vec<String> = vec![
        "--no-playlist".into(),
        "--encoding".into(),
        "utf-8".into(),
        "--progress".into(),
        "--newline".into(),
        // Fragmentos em paralelo: em fonte fragmentada (HLS) 4 conexões deram cerca de 2,4x (15,8 s para 6,6 s);
        // em arquivo direto não muda. 8 seria demais com 2 downloads simultâneos.
        "-N".into(),
        "4".into(),
        "--embed-metadata".into(),
        "--ffmpeg-location".into(),
        c.ffmpeg.display().to_string(),
    ];
    a.extend(args_js(c.deno.as_deref()));
    a.extend([
        "-P".into(),
        // Por capítulos: tudo sai numa pasta de trabalho e só os marcados vão para a pasta final (T12).
        if p.modo_capitulos() { c.tmp.join("cap").display().to_string() } else { pasta_final(p, &c.pasta) },
        "-P".into(),
        format!("temp:{}", c.tmp.display()),
        "-o".into(),
        // Por capítulos o arquivo inteiro tem nome fixo, para nunca ser confundido com uma parte "NN - ...".
        if p.modo_capitulos() {
            "completo.%(ext)s".into()
        } else if p.fonte {
            "fonte.%(ext)s".into()
        } else if !p.subpasta.is_empty() || p.indice > 0 {
            // Item de playlist: "NNN - título da lista". O título vai literal (o yt-dlp do item solto daria outro nome).
            format!("{:03} - {}.%(ext)s", p.indice, nome_seguro(&p.titulo).replace('%', "%%"))
        } else if p.trecho_ativo().and_then(|t| t.secao().ok()).is_some() {
            // Nome próprio: o yt-dlp pula um arquivo que já existe e o trecho não pode ser confundido com o vídeo inteiro.
            "%(title)s (trecho).%(ext)s".into()
        } else {
            "%(title)s.%(ext)s".into()
        },
        "--print".into(),
        "before_dl:T|%(title)s".into(),
        "--print".into(),
        "after_move:F|%(filepath)s".into(),
        "--progress-template".into(),
        "download:P|%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s".into(),
    ]);
    if let Some(v) = &c.velocidade {
        a.extend(["--limit-rate".into(), v.clone()]);
    }
    if !p.navegador.is_empty() && p.navegador != "nenhum" {
        a.extend(["--cookies-from-browser".into(), p.navegador.clone()]);
    }
    if let Some(sec) = p.trecho_ativo().and_then(|t| t.secao().ok()).filter(|_| !p.modo_capitulos()) {
        // Corte exato: o ffmpeg refaz o vídeo nas pontas (por isso não dá para pausar e retomar, D11).
        a.extend(["--download-sections".into(), sec, "--force-keyframes-at-cuts".into()]);
    }
    if p.modo_capitulos() {
        a.extend([
            "--split-chapters".into(),
            "-o".into(),
            "chapter:%(section_number)02d - %(section_title)s.%(ext)s".into(),
            // Título, artista e capítulos oficiais para as etiquetas do álbum.
            "--write-info-json".into(),
            "-o".into(),
            "infojson:info".into(),
            "-P".into(),
            format!("infojson:{}", c.tmp.join("info").display()),
        ]);
        if p.album {
            a.extend(["--write-thumbnail".into(), "--convert-thumbnails".into(), "jpg".into()]);
        }
    }
    if p.tipo == "audio" || p.album {
        let formato = if p.album { "mp3".to_string() } else if p.audio.is_empty() { "mp3".to_string() } else { p.audio.clone() };
        a.extend(["-x".into(), "--audio-format".into(), formato.clone()]);
        if formato != "wav" && formato != "flac" {
            a.extend(["--audio-quality".into(), if p.qualidade.is_empty() { "0".into() } else { p.qualidade.clone() }]);
        }
        if (formato == "mp3" || formato == "m4a" || formato == "flac") && !p.modo_capitulos() && !p.fonte {
            a.extend(["--embed-thumbnail".into(), "--convert-thumbnails".into(), "jpg".into()]);
        }
    } else {
        let container = if p.container.is_empty() { "mp4".to_string() } else { p.container.clone() };
        let mut ordem = Vec::new();
        if p.altura > 0 {
            ordem.push(format!("res:{}", p.altura));
        }
        match container.as_str() {
            "mp4" => ordem.extend(["vcodec:h264".to_string(), "acodec:aac".to_string()]),
            "webm" => ordem.extend(["vcodec:vp9".to_string(), "acodec:opus".to_string()]),
            _ => {}
        }
        if !ordem.is_empty() {
            a.extend(["-S".into(), ordem.join(",")]);
        }
        // merge-output-format só vale quando há junção; remux-video garante o contêiner escolhido
        // também quando a fonte já vem em um arquivo só.
        a.extend(["--merge-output-format".into(), container.clone(), "--remux-video".into(), container]);
    }
    // Legendas valem para vídeo e para o áudio do modo estudo (na fonte, nunca embutidas).
    if let Some(l) = &p.legendas {
        if !l.idioma.is_empty() {
            a.push("--write-subs".into());
            if l.auto {
                a.push("--write-auto-subs".into());
            }
            a.extend(["--sub-langs".into(), l.idioma.clone()]);
            if l.embutir && p.tipo != "audio" {
                a.push("--embed-subs".into());
            }
        }
    }
    match p.origem.strip_prefix("infojson:") {
        Some(arquivo) if c.teste => a.extend(["--load-info-json".into(), arquivo.to_string()]),
        _ => a.extend(["--".into(), p.origem.clone()]), // "--": a origem nunca vira opção do yt-dlp
    }
    a
}

#[cfg(test)]
mod testes {
    use super::*;

    fn ctx() -> Contexto {
        Contexto {
            pasta: r"C:\saida".into(),
            tmp: PathBuf::from(r"C:\dados\tmp\3"),
            ffmpeg: PathBuf::from(r"C:\dados\bin\ffmpeg"),
            deno: Some(PathBuf::from(r"C:\dados\bin\deno\deno.exe")),
            velocidade: None,
            teste: false,
        }
    }
    fn pedido(tipo: &str) -> Pedido {
        Pedido { origem: "http://x/v.mp4".into(), tipo: tipo.into(), container: "mp4".into(), audio: "mp3".into(), qualidade: "0".into(), ..Default::default() }
    }
    fn tem_par(a: &[String], k: &str, v: &str) -> bool {
        a.windows(2).any(|w| w[0] == k && w[1] == v)
    }

    #[test]
    fn argumentos_fixos() {
        let a = montar_args(&pedido("video"), &ctx());
        assert!(a.contains(&"--progress".to_string()));
        assert!(tem_par(&a, "-N", "4"));
        assert!(tem_par(&a, "--encoding", "utf-8"));
        assert!(tem_par(&a, "--ffmpeg-location", r"C:\dados\bin\ffmpeg"));
        assert!(a.contains(&"--no-js-runtimes".to_string()));
        assert!(tem_par(&a, "--js-runtimes", r"deno:C:\dados\bin\deno\deno.exe"));
        assert!(tem_par(&a, "-P", r"temp:C:\dados\tmp\3"));
        assert!(tem_par(&a, "-P", r"C:\saida"));
        assert!(tem_par(&a, "--print", "before_dl:T|%(title)s"));
        assert!(tem_par(&a, "--print", "after_move:F|%(filepath)s"));
        assert_eq!(a.last().unwrap(), "http://x/v.mp4");
    }

    #[test]
    fn sem_deno_nao_passa_js_runtimes_mas_limpa_os_do_path() {
        let mut c = ctx();
        c.deno = None;
        let a = montar_args(&pedido("video"), &c);
        assert!(a.contains(&"--no-js-runtimes".to_string()));
        assert!(!a.contains(&"--js-runtimes".to_string()));
    }

    #[test]
    fn video_mp4_ordena_por_codec_e_remuxa() {
        let mut p = pedido("video");
        p.altura = 720;
        let a = montar_args(&p, &ctx());
        assert!(tem_par(&a, "-S", "res:720,vcodec:h264,acodec:aac"));
        assert!(tem_par(&a, "--merge-output-format", "mp4"));
        assert!(tem_par(&a, "--remux-video", "mp4"));
        assert!(!a.contains(&"-x".to_string()));
    }

    #[test]
    fn audio_mp3_tem_qualidade_e_capa_wav_nao() {
        let a = montar_args(&pedido("audio"), &ctx());
        assert!(a.contains(&"-x".to_string()));
        assert!(tem_par(&a, "--audio-quality", "0"));
        assert!(a.contains(&"--embed-thumbnail".to_string()));
        let mut p = pedido("audio");
        p.audio = "wav".into();
        let w = montar_args(&p, &ctx());
        assert!(!w.contains(&"--audio-quality".to_string()));
        assert!(!w.contains(&"--embed-thumbnail".to_string()));
    }

    #[test]
    fn legendas_embutidas_e_soltas() {
        let mut p = pedido("video");
        p.legendas = Some(Legendas { idioma: "pt".into(), auto: false, embutir: true });
        let a = montar_args(&p, &ctx());
        assert!(a.contains(&"--write-subs".to_string()));
        assert!(tem_par(&a, "--sub-langs", "pt"));
        assert!(a.contains(&"--embed-subs".to_string()));
        assert!(!a.contains(&"--write-auto-subs".to_string()));
        p.legendas = Some(Legendas { idioma: "en".into(), auto: true, embutir: false });
        let b = montar_args(&p, &ctx());
        assert!(b.contains(&"--write-auto-subs".to_string()));
        assert!(!b.contains(&"--embed-subs".to_string()));
    }

    #[test]
    fn velocidade_e_navegador() {
        let mut c = ctx();
        c.velocidade = Some("1M".into());
        let mut p = pedido("video");
        p.navegador = "edge".into();
        let a = montar_args(&p, &c);
        assert!(tem_par(&a, "--limit-rate", "1M"));
        assert!(tem_par(&a, "--cookies-from-browser", "edge"));
        p.navegador = "nenhum".into();
        assert!(!montar_args(&p, &c).contains(&"--cookies-from-browser".to_string()));
    }

    #[test]
    fn tempos_em_varios_formatos() {
        assert_eq!(ler_tempo("90"), Some(90.0));
        assert_eq!(ler_tempo("1:30"), Some(90.0));
        assert_eq!(ler_tempo("01:02:03"), Some(3723.0));
        assert_eq!(ler_tempo("0:00:01.5"), Some(1.5));
        assert_eq!(ler_tempo(""), None);
        assert_eq!(ler_tempo("1:75"), None);
        assert_eq!(ler_tempo("a:b"), None);
        assert_eq!(ler_tempo("-5"), None);
        assert_eq!(ler_tempo("1:2:3:4"), None);
    }

    #[test]
    fn trecho_vira_secao() {
        let t = |i: &str, f: &str| Trecho { inicio: i.into(), fim: f.into() };
        assert_eq!(t("00:01", "00:04").secao().unwrap(), "*0:00:01-0:00:04");
        assert_eq!(t("1:05", "1:10").secao().unwrap(), "*0:01:05-0:01:10");
        assert_eq!(t("", "00:10").secao().unwrap(), "*0:00:00-0:00:10");
        assert_eq!(t("00:05", "").secao().unwrap(), "*0:00:05-inf");
        assert_eq!(t("0:01.5", "0:04").secao().unwrap(), "*0:00:01.500-0:00:04");
        assert_eq!(t("00:04", "00:01").secao().unwrap_err(), "fim_antes_do_inicio");
        assert_eq!(t("00:04", "00:04").secao().unwrap_err(), "fim_antes_do_inicio");
        assert_eq!(t("x", "00:04").secao().unwrap_err(), "inicio_invalido");
        assert_eq!(t("00:01", "x").secao().unwrap_err(), "fim_invalido");
    }

    #[test]
    fn trecho_entra_nos_argumentos_e_vazio_nao() {
        let mut p = pedido("video");
        p.trecho = Some(Trecho { inicio: "00:01".into(), fim: "00:04".into() });
        let a = montar_args(&p, &ctx());
        assert!(tem_par(&a, "--download-sections", "*0:00:01-0:00:04"));
        assert!(a.contains(&"--force-keyframes-at-cuts".to_string()));
        p.trecho = Some(Trecho::default());
        assert!(!montar_args(&p, &ctx()).contains(&"--download-sections".to_string()));
        p.trecho = Some(Trecho { inicio: "00:04".into(), fim: "00:01".into() });
        assert!(!montar_args(&p, &ctx()).contains(&"--download-sections".to_string()));
    }

    #[test]
    fn capitulos_separam_numa_pasta_de_trabalho() {
        let mut p = pedido("video");
        p.capitulos = Some(vec![1, 3]);
        let a = montar_args(&p, &ctx());
        assert!(a.contains(&"--split-chapters".to_string()));
        assert!(tem_par(&a, "-o", "chapter:%(section_number)02d - %(section_title)s.%(ext)s"));
        assert!(tem_par(&a, "-P", r"C:\dados\tmp\3\cap"));
        assert!(!tem_par(&a, "-P", r"C:\saida"));
        assert!(tem_par(&a, "-P", r"infojson:C:\dados\tmp\3\info"));
        assert!(!a.contains(&"--write-thumbnail".to_string()));
        // com capítulos o trecho não vale (um ou outro)
        p.trecho = Some(Trecho { inicio: "00:01".into(), fim: "00:04".into() });
        assert!(!montar_args(&p, &ctx()).contains(&"--download-sections".to_string()));
    }

    #[test]
    fn album_e_mp3_com_capa_e_sem_embutir_na_peca_inteira() {
        let mut p = pedido("audio");
        p.audio = "flac".into();
        p.album = true;
        let a = montar_args(&p, &ctx());
        assert!(a.contains(&"--split-chapters".to_string()));
        assert!(a.contains(&"-x".to_string()));
        assert!(tem_par(&a, "--audio-format", "mp3"));
        assert!(a.contains(&"--write-thumbnail".to_string()));
        assert!(tem_par(&a, "--convert-thumbnails", "jpg"));
        assert!(!a.contains(&"--embed-thumbnail".to_string()));
    }

    #[test]
    fn infojson_so_vale_em_modo_de_teste() {
        let mut p = pedido("video");
        p.origem = r"infojson:C:\f\a.info.json".into();
        let a = montar_args(&p, &ctx());
        assert_eq!(a.last().unwrap(), r"infojson:C:\f\a.info.json");
        assert!(!a.contains(&"--load-info-json".to_string()));
        let mut c = ctx();
        c.teste = true;
        let b = montar_args(&p, &c);
        assert!(tem_par(&b, "--load-info-json", r"C:\f\a.info.json"));
        assert!(!b.contains(&p.origem));
    }

    #[test]
    fn origem_nunca_vira_opcao_e_trecho_tem_nome_proprio() {
        let a = montar_args(&pedido("video"), &ctx());
        assert_eq!(a[a.len() - 2], "--");
        assert!(tem_par(&a, "-o", "%(title)s.%(ext)s"));
        let mut p = pedido("video");
        p.trecho = Some(Trecho { inicio: "00:01".into(), fim: "00:04".into() });
        assert!(tem_par(&montar_args(&p, &ctx()), "-o", "%(title)s (trecho).%(ext)s"));
    }

    #[test]
    fn item_de_playlist_vai_para_subpasta_com_numero_e_titulo_da_lista() {
        let mut p = pedido("video");
        p.subpasta = "Feed: teste".into();
        p.indice = 3;
        p.titulo = "Item 3 / 100%".into();
        let a = montar_args(&p, &ctx());
        assert!(tem_par(&a, "-P", r"C:\saida\Feed_ teste"));
        assert!(tem_par(&a, "-o", "003 - Item 3 _ 100%%.%(ext)s"));
        assert!(a.contains(&"--no-playlist".to_string()));
    }

    #[test]
    fn pedido_sem_playlist_continua_igual() {
        let a = montar_args(&pedido("video"), &ctx());
        assert!(tem_par(&a, "-P", r"C:\saida"));
        assert!(tem_par(&a, "-o", "%(title)s.%(ext)s"));
    }
}

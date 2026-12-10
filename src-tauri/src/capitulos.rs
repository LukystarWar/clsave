// Separar por capítulos (T12): lê o info.json do yt-dlp, escolhe as partes marcadas e dá nome à pasta final.
use serde_json::Value;
use std::path::{Path, PathBuf};

#[derive(Debug, PartialEq, Default)]
pub struct InfoVideo {
    pub titulo: String,
    pub artista: String,
    pub capitulos: Vec<String>, // título de cada capítulo, na ordem (o primeiro é o nº 1)
}

pub fn ler_info(v: &Value) -> InfoVideo {
    let s = |k: &str| v[k].as_str().unwrap_or("").trim().to_string();
    let artista = [s("artist"), s("uploader"), s("channel")].into_iter().find(|x| !x.is_empty()).unwrap_or_default();
    InfoVideo {
        titulo: s("title"),
        artista,
        capitulos: v["chapters"]
            .as_array()
            .map(|c| c.iter().map(|x| x["title"].as_str().unwrap_or("").trim().to_string()).collect())
            .unwrap_or_default(),
    }
}

// "01 - Abertura.mp3" -> 1. Só vale o padrão do `-o chapter:` que o app mesmo define.
pub fn numero_do_arquivo(nome: &str) -> Option<u32> {
    let (num, _) = nome.split_once(" - ")?;
    if num.is_empty() || num.len() > 4 || !num.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    num.parse().ok()
}

// "01 - Abertura.mp3" -> "Abertura" (usado quando o info.json não traz o título do capítulo).
pub fn titulo_do_arquivo(nome: &str) -> String {
    let sem_num = nome.split_once(" - ").map(|(_, r)| r).unwrap_or(nome);
    Path::new(sem_num).file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_else(|| sem_num.to_string())
}

pub fn listar_partes(pasta: &Path) -> Vec<(u32, PathBuf)> {
    let mut v: Vec<(u32, PathBuf)> = std::fs::read_dir(pasta)
        .map(|d| d.flatten().filter(|e| e.path().is_file()).filter_map(|e| {
            let nome = e.file_name().to_string_lossy().to_string();
            numero_do_arquivo(&nome).map(|n| (n, e.path()))
        }).collect())
        .unwrap_or_default();
    v.sort_by_key(|(n, _)| *n);
    v
}

// Fica só com os números marcados (None = todos), em ordem.
pub fn selecionar(partes: Vec<(u32, PathBuf)>, escolhidos: Option<&[u32]>) -> Vec<(u32, PathBuf)> {
    let mut v: Vec<_> = partes.into_iter().filter(|(n, _)| escolhidos.map(|e| e.contains(n)).unwrap_or(true)).collect();
    v.sort_by_key(|(n, _)| *n);
    v
}

// Nome seguro de pasta do Windows para o título do vídeo.
pub fn nome_de_pasta(titulo: &str) -> String {
    let limpo: String = titulo.chars().map(|c| if r#"<>:"/\|?*"#.contains(c) || c.is_control() { '_' } else { c }).collect();
    let limpo: String = limpo.trim().trim_end_matches('.').trim().chars().take(100).collect();
    let limpo = limpo.trim().trim_end_matches('.').to_string();
    // Nomes reservados do Windows (CON, NUL, COM1...) não servem de pasta.
    let base = limpo.split('.').next().unwrap_or("").to_uppercase();
    let reservado = matches!(base.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || ((base.starts_with("COM") || base.starts_with("LPT")) && base.len() == 4 && base.as_bytes()[3].is_ascii_digit());
    if limpo.is_empty() { "CLSave".into() } else if reservado { format!("_{}", limpo) } else { limpo }
}

#[cfg(test)]
mod testes {
    use super::*;
    use serde_json::json;

    #[test]
    fn info_com_artista_e_capitulos() {
        let v = json!({"title":"Disco","uploader":"Banda","chapters":[{"title":"A"},{"title":"B"}]});
        assert_eq!(ler_info(&v), InfoVideo { titulo: "Disco".into(), artista: "Banda".into(), capitulos: vec!["A".into(), "B".into()] });
        assert_eq!(ler_info(&json!({"title":"x","artist":"Fulano","uploader":"Canal"})).artista, "Fulano");
        assert_eq!(ler_info(&json!({})), InfoVideo::default());
    }

    #[test]
    fn numero_e_titulo_do_arquivo() {
        assert_eq!(numero_do_arquivo("01 - Abertura.mp3"), Some(1));
        assert_eq!(numero_do_arquivo("12 - Fim - parte 2.mp4"), Some(12));
        assert_eq!(numero_do_arquivo("Abertura.mp3"), None);
        assert_eq!(numero_do_arquivo("a1 - Abertura.mp3"), None);
        assert_eq!(numero_do_arquivo("completo.mp3"), None);
        assert_eq!(titulo_do_arquivo("01 - Abertura.mp3"), "Abertura");
        assert_eq!(titulo_do_arquivo("12 - Fim - parte 2.mp3"), "Fim - parte 2");
    }

    #[test]
    fn selecao_por_numero_em_ordem() {
        let p = |n: u32| (n, PathBuf::from(format!("{:02} - x.mp3", n)));
        let todas = vec![p(3), p(1), p(2)];
        let so = selecionar(todas.clone(), Some(&[3, 1]));
        assert_eq!(so.iter().map(|x| x.0).collect::<Vec<_>>(), vec![1, 3]);
        assert_eq!(selecionar(todas, None).len(), 3);
    }

    #[test]
    fn pasta_sem_caracteres_proibidos() {
        assert_eq!(nome_de_pasta("AC/DC: Live?"), "AC_DC_ Live_");
        assert_eq!(nome_de_pasta("  Fim...  "), "Fim");
        assert_eq!(nome_de_pasta("???"), "___");
        assert_eq!(nome_de_pasta(""), "CLSave");
        assert_eq!(nome_de_pasta("CON"), "_CON");
        assert_eq!(nome_de_pasta("com1"), "_com1");
        assert_eq!(nome_de_pasta("Console"), "Console");
        assert_eq!(nome_de_pasta(&"a".repeat(300)).len(), 100);
    }

    #[test]
    fn lista_so_as_partes_numeradas() {
        let d = std::env::temp_dir().join("clsave-teste-partes");
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        for n in ["01 - A.mp3", "02 - B.mp3", "completo.mp3", "completo.jpg"] {
            std::fs::write(d.join(n), b"x").unwrap();
        }
        let l = listar_partes(&d);
        assert_eq!(l.iter().map(|x| x.0).collect::<Vec<_>>(), vec![1, 2]);
        let _ = std::fs::remove_dir_all(&d);
    }
}

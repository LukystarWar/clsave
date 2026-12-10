// Etapas do ffmpeg que o yt-dlp não faz sozinho (D14). Nesta versão: etiquetas do álbum (T13).
use std::path::Path;

pub struct Etiqueta<'a> {
    pub titulo: &'a str,
    pub artista: &'a str,
    pub album: &'a str,
    pub faixa: u32,
    pub total: u32,
}

// Copia o áudio da parte sem recodificar e grava título, faixa n/N, álbum, artista e, se houver, a capa (ID3v2.3).
pub fn args_etiqueta(entrada: &Path, capa: Option<&Path>, saida: &Path, e: &Etiqueta) -> Vec<String> {
    let mut a: Vec<String> = vec!["-y".into(), "-v".into(), "error".into(), "-i".into(), entrada.display().to_string()];
    if let Some(c) = capa {
        a.extend(["-i".into(), c.display().to_string()]);
    }
    a.extend(["-map".into(), "0:a".into()]);
    if capa.is_some() {
        a.extend(["-map".into(), "1:v".into()]);
    }
    a.extend(["-c".into(), "copy".into(), "-id3v2_version".into(), "3".into()]);
    let mut tag = |k: &str, v: String| {
        if !v.is_empty() {
            a.extend(["-metadata".into(), format!("{}={}", k, v)]);
        }
    };
    tag("title", e.titulo.to_string());
    tag("track", format!("{}/{}", e.faixa, e.total));
    tag("album", e.album.to_string());
    tag("artist", e.artista.to_string());
    if capa.is_some() {
        a.extend([
            "-metadata:s:v".into(),
            "title=Album cover".into(),
            "-metadata:s:v".into(),
            "comment=Cover (front)".into(),
            "-disposition:v".into(),
            "attached_pic".into(),
        ]);
    }
    a.push(saida.display().to_string());
    a
}

#[cfg(test)]
mod testes {
    use super::*;
    use std::path::PathBuf;

    fn tem_par(a: &[String], k: &str, v: &str) -> bool {
        a.windows(2).any(|w| w[0] == k && w[1] == v)
    }

    #[test]
    fn etiqueta_com_capa() {
        let e = Etiqueta { titulo: "Meio", artista: "Banda", album: "Disco", faixa: 2, total: 3 };
        let a = args_etiqueta(&PathBuf::from("in.mp3"), Some(&PathBuf::from("c.jpg")), &PathBuf::from("out.mp3"), &e);
        assert!(tem_par(&a, "-metadata", "title=Meio"));
        assert!(tem_par(&a, "-metadata", "track=2/3"));
        assert!(tem_par(&a, "-metadata", "album=Disco"));
        assert!(tem_par(&a, "-metadata", "artist=Banda"));
        assert!(tem_par(&a, "-map", "1:v"));
        assert!(tem_par(&a, "-disposition:v", "attached_pic"));
        assert!(tem_par(&a, "-c", "copy"));
        assert_eq!(a.last().unwrap(), "out.mp3");
    }

    #[test]
    fn etiqueta_sem_capa_e_sem_artista() {
        let e = Etiqueta { titulo: "A", artista: "", album: "Disco", faixa: 1, total: 1 };
        let a = args_etiqueta(&PathBuf::from("in.mp3"), None, &PathBuf::from("out.mp3"), &e);
        assert!(!a.iter().any(|x| x.starts_with("artist=")));
        assert!(!a.contains(&"-disposition:v".to_string()));
        assert!(!tem_par(&a, "-map", "1:v"));
    }
}

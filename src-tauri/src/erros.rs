// Traduz a saída de erro do yt-dlp num código; a tela traduz o código para o idioma escolhido.
pub fn traduzir(erro: &str) -> String {
    let e = erro.to_lowercase();
    let codigo = if e.contains("not a bot") || e.contains("429") {
        "bot"
    } else if e.contains("private video") {
        "privado"
    } else if e.contains("confirm your age") || e.contains("age-restricted") {
        "idade"
    } else if e.contains("unavailable") || e.contains("not available") {
        "indisponivel"
    } else if e.contains("ffmpeg") {
        "ffmpeg"
    } else if e.contains("unsupported url") || e.contains("is not a valid url") {
        "link"
    } else if e.contains("cookies") || e.contains("could not copy") || e.contains("database") {
        "cookies"
    } else if e.contains("unable to download") || e.contains("urlopen") || e.contains("getaddrinfo") {
        "rede"
    } else {
        let ultima = erro.lines().rev().find(|l| l.contains("ERROR")).unwrap_or("").trim();
        return format!("outro:{}", ultima);
    };
    codigo.to_string()
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn codigos_conhecidos() {
        assert_eq!(traduzir("ERROR: HTTP Error 429: Too Many Requests"), "bot");
        assert_eq!(traduzir("Sign in to confirm you're not a bot"), "bot");
        assert_eq!(traduzir("ERROR: Private video"), "privado");
        assert_eq!(traduzir("ERROR: Unsupported URL: isso"), "link");
        assert_eq!(traduzir("ERROR: Video unavailable"), "indisponivel");
        assert_eq!(traduzir("Unable to download webpage: getaddrinfo failed"), "rede");
    }

    #[test]
    fn desconhecido_vira_outro_com_a_ultima_linha_de_erro() {
        assert_eq!(traduzir("aviso\nERROR: algo estranho\n"), "outro:ERROR: algo estranho");
        assert_eq!(traduzir("nada"), "outro:");
    }
}

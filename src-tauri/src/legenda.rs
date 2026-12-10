// Legenda (VTT ou SRT) para texto corrido: sem tempos, sem marcas e sem a linha repetida da legenda automática (modo estudo).
pub fn para_texto(entrada: &str) -> String {
    let linhas: Vec<&str> = entrada.lines().map(|l| l.trim_end_matches('\r')).collect();
    let mut saida: Vec<String> = Vec::new();
    let mut em_nota = false;
    for (i, bruta) in linhas.iter().enumerate() {
        let l = bruta.trim().trim_start_matches('\u{feff}');
        if l.is_empty() {
            em_nota = false;
            continue;
        }
        if em_nota || l.starts_with("WEBVTT") || l.starts_with("Kind:") || l.starts_with("Language:") || l.contains("-->") {
            continue;
        }
        if l.starts_with("NOTE") || l.starts_with("STYLE") || l.starts_with("REGION") {
            em_nota = true;
            continue;
        }
        // Número ou nome do bloco: a linha logo antes de uma linha de tempo.
        if linhas.get(i + 1).map(|p| p.contains("-->")).unwrap_or(false) {
            continue;
        }
        let limpa = sem_marcas(l);
        let limpa = limpa.trim();
        if limpa.is_empty() || saida.last().map(|u| u == limpa).unwrap_or(false) {
            continue;
        }
        saida.push(limpa.to_string());
    }
    let mut t = saida.join("\n");
    t.push('\n');
    t
}

fn sem_marcas(l: &str) -> String {
    let mut fora = String::new();
    let mut dentro = false;
    for c in l.chars() {
        match c {
            '<' => dentro = true,
            '>' if dentro => dentro = false,
            _ if !dentro => fora.push(c),
            _ => {}
        }
    }
    fora.replace("&nbsp;", " ").replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&#39;", "'")
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn vtt_simples() {
        let v = "WEBVTT\n\n00:00:00.500 --> 00:00:02.500\nOla mundo\n\n00:00:03.000 --> 00:00:05.000\nSegunda linha\n";
        assert_eq!(para_texto(v), "Ola mundo\nSegunda linha\n");
    }

    #[test]
    fn srt_com_numeros_e_marcas() {
        let s = "1\r\n00:00:01,000 --> 00:00:02,000\r\n<i>Oi</i> &amp; tchau\r\n\r\n2\r\n00:00:02,000 --> 00:00:03,000\r\n{x}\r\n";
        assert_eq!(para_texto(s), "Oi & tchau\n{x}\n");
    }

    #[test]
    fn automatica_repete_linhas_e_tem_tempo_dentro() {
        let v = "WEBVTT\nKind: captions\nLanguage: en\n\n00:00:00.000 --> 00:00:02.000 align:start position:0%\nhello<00:00:00.500><c> world</c>\n\n00:00:02.000 --> 00:00:03.000\nhello world\n\n00:00:03.000 --> 00:00:04.000\nhello world\nnext line\n";
        assert_eq!(para_texto(v), "hello world\nnext line\n");
    }

    #[test]
    fn notas_sao_ignoradas() {
        let v = "WEBVTT\n\nNOTE isto é comentário\nde duas linhas\n\n00:00:00.000 --> 00:00:01.000\nTexto\n";
        assert_eq!(para_texto(v), "Texto\n");
    }
}

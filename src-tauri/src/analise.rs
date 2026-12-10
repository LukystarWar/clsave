// Leitura dos dados de um link (yt-dlp -J) e conversão para o que a tela mostra.
use serde::Serialize;
use serde_json::Value;

#[derive(Serialize, Debug, PartialEq)]
pub struct LegendaInfo {
    pub idioma: String,
    pub auto: bool,
}

#[derive(Serialize, Debug, PartialEq)]
pub struct CapituloInfo {
    pub titulo: String,
    pub inicio: f64,
    pub fim: f64,
}

// Um item da lista de uma playlist ou canal (T14).
#[derive(Serialize, Debug, PartialEq)]
pub struct ItemLista {
    pub indice: u32,
    pub id: String,
    pub chave: String, // "<extrator> <id>", o mesmo formato do arquivo do yt-dlp (--download-archive)
    pub titulo: String,
    pub url: String,
    pub duracao: String,
    pub ja_baixado: bool,
}

#[derive(Serialize, Debug)]
pub struct Analise {
    pub tipo: String,
    pub titulo: String,
    pub canal: String,
    pub miniatura: String,
    pub duracao: String,
    pub segundos: f64,
    pub alturas: Vec<u32>,
    pub legendas: Vec<LegendaInfo>,
    pub capitulos: Vec<CapituloInfo>,
    pub itens: Vec<ItemLista>,
    pub eh_canal: bool,
}

fn formatar_duracao(seg: f64) -> String {
    let t = seg.round() as u64;
    let (h, m, s) = (t / 3600, (t % 3600) / 60, t % 60);
    if h > 0 { format!("{}:{:02}:{:02}", h, m, s) } else { format!("{}:{:02}", m, s) }
}

pub fn extrair(v: &Value) -> Analise {
    let s = |k: &str| v[k].as_str().unwrap_or("").to_string();
    let mut alturas: Vec<u32> = v["formats"]
        .as_array()
        .map(|f| {
            f.iter()
                .filter(|x| x["vcodec"].as_str().unwrap_or("none") != "none")
                .filter_map(|x| x["height"].as_u64().map(|h| h as u32))
                .collect()
        })
        .unwrap_or_default();
    alturas.sort_unstable_by(|a, b| b.cmp(a));
    alturas.dedup();
    alturas.retain(|h| *h >= 144);

    // Legendas: as manuais todas; das automáticas, só o idioma original, pt, en e es.
    let mut legendas: Vec<LegendaInfo> = Vec::new();
    if let Some(m) = v["subtitles"].as_object() {
        for k in m.keys().filter(|k| *k != "live_chat") {
            legendas.push(LegendaInfo { idioma: k.clone(), auto: false });
        }
    }
    let original = s("language");
    if let Some(m) = v["automatic_captions"].as_object() {
        for k in m.keys() {
            let aceito = k == "pt" || k == "en" || k == "es" || (!original.is_empty() && *k == original);
            if aceito && !legendas.iter().any(|l| l.idioma == *k) {
                legendas.push(LegendaInfo { idioma: k.clone(), auto: true });
            }
        }
    }
    legendas.sort_by(|a, b| a.auto.cmp(&b.auto).then(a.idioma.cmp(&b.idioma)));

    let capitulos: Vec<CapituloInfo> = v["chapters"]
        .as_array()
        .map(|c| {
            c.iter()
                .enumerate()
                .map(|(i, x)| CapituloInfo {
                    titulo: x["title"].as_str().filter(|t| !t.trim().is_empty()).map(String::from).unwrap_or_else(|| format!("Capítulo {}", i + 1)),
                    inicio: x["start_time"].as_f64().unwrap_or(0.0),
                    fim: x["end_time"].as_f64().unwrap_or(0.0),
                })
                .collect()
        })
        .unwrap_or_default();

    let segundos = v["duration"].as_f64().unwrap_or(0.0);
    let mut duracao = s("duration_string");
    if duracao.is_empty() && segundos > 0.0 {
        duracao = formatar_duracao(segundos);
    }
    Analise {
        tipo: "video".into(),
        titulo: s("title"),
        canal: if s("uploader").is_empty() { s("channel") } else { s("uploader") },
        miniatura: s("thumbnail"),
        duracao,
        segundos,
        alturas,
        legendas,
        capitulos,
        itens: Vec::new(),
        eh_canal: false,
    }
}

// Playlist ou canal (resultado de --flat-playlist -J). Devolve None se não for uma lista de 2 ou mais itens.
pub fn extrair_lista(v: &Value, arquivados: &std::collections::HashSet<String>, eh_canal: bool) -> Option<Analise> {
    if v["_type"].as_str() != Some("playlist") {
        return None;
    }
    let s = |x: &Value, k: &str| x[k].as_str().unwrap_or("").to_string();
    let extrator_lista = s(v, "extractor_key").to_lowercase();
    let mut itens: Vec<ItemLista> = Vec::new();
    for (i, e) in v["entries"].as_array()?.iter().enumerate() {
        if e.is_null() {
            continue;
        }
        let url = [s(e, "url"), s(e, "webpage_url"), s(e, "original_url")].into_iter().find(|u| u.starts_with("http")).unwrap_or_default();
        if url.is_empty() {
            continue;
        }
        let id = id_do_item(e, &url);
        let extrator = [s(e, "ie_key").to_lowercase(), extrator_lista.clone()].into_iter().find(|x| !x.is_empty()).unwrap_or_default();
        let chave = format!("{} {}", extrator, id);
        let titulo = if s(e, "title").is_empty() { url.clone() } else { s(e, "title") };
        let duracao = e["duration"].as_f64().filter(|d| *d > 0.0).map(formatar_duracao).unwrap_or_default();
        itens.push(ItemLista { indice: i as u32 + 1, ja_baixado: !id.is_empty() && arquivados.contains(&chave), id, chave, titulo, url, duracao });
    }
    if itens.len() < 2 {
        return None;
    }
    let mut a = extrair(&serde_json::json!({}));
    a.tipo = "playlist".into();
    a.titulo = [s(v, "title"), s(v, "playlist_title"), s(v, "id")].into_iter().find(|x| !x.is_empty()).unwrap_or_default();
    a.canal = [s(v, "uploader"), s(v, "channel")].into_iter().find(|x| !x.is_empty()).unwrap_or_default();
    a.itens = itens;
    a.eh_canal = eh_canal;
    Some(a)
}

// Itens de feed (extrator genérico) vêm sem `id`: vale o `force_videoid` embutido no link ou, na falta, o próprio link.
fn id_do_item(e: &Value, url: &str) -> String {
    if let Some(id) = e["id"].as_str().filter(|i| !i.is_empty()) {
        return id.to_string();
    }
    if let Some((_, resto)) = url.split_once("__youtubedl_smuggle=") {
        let mut bytes = Vec::new();
        let b = resto.as_bytes();
        let mut i = 0;
        while i < b.len() {
            match b[i] {
                b'%' if i + 2 < b.len() => {
                    if let Ok(v) = u8::from_str_radix(&resto[i + 1..i + 3], 16) {
                        bytes.push(v);
                        i += 3;
                        continue;
                    }
                    bytes.push(b'%');
                }
                b'+' => bytes.push(b' '),
                c => bytes.push(c),
            }
            i += 1;
        }
        let texto = String::from_utf8_lossy(&bytes).to_string();
        if let Some((_, r)) = texto.split_once("\"force_videoid\"") {
            if let Some(ini) = r.find('"') {
                if let Some(fim) = r[ini + 1..].find('"') {
                    return r[ini + 1..ini + 1 + fim].to_string();
                }
            }
        }
    }
    url.split('#').next().unwrap_or(url).to_string()
}

// YouTube: link de um vídeo só (watch?v=, youtu.be, shorts). Esses não precisam da listagem; evita uma chamada à toa.
pub fn eh_video_youtube(url: &str) -> bool {
    let u = url.to_lowercase();
    if u.contains("youtu.be/") {
        return true;
    }
    u.contains("youtube.com") && (u.contains("watch?v=") || u.contains("&v=") || u.contains("/shorts/") || u.contains("/live/"))
}

// Canal do YouTube pela raiz (@nome, /channel/ID, /c/nome, /user/nome): pede a aba Vídeos. Devolve (url, é canal).
pub fn ajustar_canal(url: &str) -> (String, bool) {
    let u = url.trim().trim_end_matches('/').to_string();
    let baixo = u.to_lowercase();
    if let Some(i) = baixo.find("youtube.com/") {
        let resto = &baixo[i + "youtube.com/".len()..];
        let partes: Vec<&str> = resto.split(['?', '#']).next().unwrap_or("").split('/').filter(|p| !p.is_empty()).collect();
        let raiz = match partes.as_slice() {
            [a] if a.starts_with('@') => true,
            ["channel" | "c" | "user", _] => true,
            _ => false,
        };
        let eh_aba = matches!(partes.last(), Some(&("videos" | "shorts" | "streams" | "playlists" | "featured")));
        let canal = raiz || (partes.len() >= 2 && eh_aba && (partes[0].starts_with('@') || ["channel", "c", "user"].contains(&partes[0])));
        if raiz && !u.contains('?') {
            return (format!("{}/videos", u), true);
        }
        return (u, canal);
    }
    (u, false)
}

#[cfg(test)]
mod testes {
    use super::*;
    use serde_json::json;

    #[test]
    fn alturas_unicas_em_ordem_e_sem_audio() {
        let v = json!({"title":"T","formats":[
            {"vcodec":"avc1","height":360},{"vcodec":"avc1","height":1080},{"vcodec":"none","height":null},
            {"vcodec":"vp9","height":360},{"vcodec":"avc1","height":100}]});
        assert_eq!(extrair(&v).alturas, vec![1080, 360]);
    }

    #[test]
    fn legendas_manuais_e_automaticas_filtradas() {
        let v = json!({"language":"fr","subtitles":{"pt":[{}],"live_chat":[{}]},
            "automatic_captions":{"pt":[{}],"en":[{}],"de":[{}],"fr":[{}]}});
        let l = extrair(&v).legendas;
        assert_eq!(l, vec![
            LegendaInfo { idioma: "pt".into(), auto: false },
            LegendaInfo { idioma: "en".into(), auto: true },
            LegendaInfo { idioma: "fr".into(), auto: true },
        ]);
    }

    #[test]
    fn duracao_calculada_quando_falta_o_texto() {
        assert_eq!(extrair(&json!({"duration": 6.0})).duracao, "0:06");
        assert_eq!(extrair(&json!({"duration": 3725.0})).duracao, "1:02:05");
        assert_eq!(extrair(&json!({"duration_string": "0:19"})).duracao, "0:19");
    }

    #[test]
    fn capitulos_lidos_com_nome_padrao_quando_falta_o_titulo() {
        let v = json!({"chapters":[{"title":"Abertura","start_time":0,"end_time":2.5},{"title":" ","start_time":2.5,"end_time":6}]});
        assert_eq!(extrair(&v).capitulos, vec![
            CapituloInfo { titulo: "Abertura".into(), inicio: 0.0, fim: 2.5 },
            CapituloInfo { titulo: "Capítulo 2".into(), inicio: 2.5, fim: 6.0 },
        ]);
        assert!(extrair(&json!({"title":"sem"})).capitulos.is_empty());
    }

    #[test]
    fn lista_com_chaves_e_ja_baixado() {
        let v = json!({"_type":"playlist","title":"Feed teste","extractor_key":"Generic","entries":[
            {"id":"i1","title":"Item 1","url":"http://x/1.mp4"},
            null,
            {"id":"i2","title":"Item 2","url":"http://x/2.mp4","duration":65.0},
            {"id":"i3","url":"http://x/3.mp4","ie_key":"Youtube"}]});
        let mut arq = std::collections::HashSet::new();
        arq.insert("generic i1".to_string());
        let a = extrair_lista(&v, &arq, false).unwrap();
        assert_eq!(a.tipo, "playlist");
        assert_eq!(a.titulo, "Feed teste");
        assert_eq!(a.itens.len(), 3);
        assert_eq!(a.itens[0].chave, "generic i1");
        assert!(a.itens[0].ja_baixado && !a.itens[1].ja_baixado);
        assert_eq!(a.itens[1].duracao, "1:05");
        assert_eq!(a.itens[1].indice, 3); // posição na lista original (o nulo ocupa o 2)
        assert_eq!(a.itens[2].chave, "youtube i3");
        assert_eq!(a.itens[2].titulo, "http://x/3.mp4");
    }

    #[test]
    fn item_de_feed_sem_id_usa_o_force_videoid_ou_o_link() {
        let v = json!({"_type":"playlist","extractor_key":"Generic","entries":[
            {"title":"A","url":"http://x/a.mp4#__youtubedl_smuggle=%7B%22force_videoid%22%3A+%22item1%22%7D"},
            {"title":"B","url":"http://x/b.mp4"}]});
        let a = extrair_lista(&v, &Default::default(), false).unwrap();
        assert_eq!(a.itens[0].chave, "generic item1");
        assert_eq!(a.itens[1].chave, "generic http://x/b.mp4");
    }

    #[test]
    fn lista_de_um_item_ou_video_nao_e_playlist() {
        let um = json!({"_type":"playlist","entries":[{"id":"a","url":"http://x/a"}]});
        assert!(extrair_lista(&um, &Default::default(), false).is_none());
        assert!(extrair_lista(&json!({"title":"v"}), &Default::default(), false).is_none());
    }

    #[test]
    fn links_do_youtube() {
        assert!(eh_video_youtube("https://www.youtube.com/watch?v=abc&list=PL1"));
        assert!(eh_video_youtube("https://youtu.be/abc"));
        assert!(!eh_video_youtube("https://www.youtube.com/playlist?list=PL1"));
        assert!(!eh_video_youtube("http://127.0.0.1:8790/feed.xml"));
        assert_eq!(ajustar_canal("https://www.youtube.com/@fulano"), ("https://www.youtube.com/@fulano/videos".into(), true));
        assert_eq!(ajustar_canal("https://www.youtube.com/channel/UC123/"), ("https://www.youtube.com/channel/UC123/videos".into(), true));
        assert_eq!(ajustar_canal("https://www.youtube.com/@fulano/videos"), ("https://www.youtube.com/@fulano/videos".into(), true));
        assert_eq!(ajustar_canal("https://www.youtube.com/playlist?list=PL1"), ("https://www.youtube.com/playlist?list=PL1".into(), false));
        assert_eq!(ajustar_canal("http://127.0.0.1:8790/feed.xml"), ("http://127.0.0.1:8790/feed.xml".into(), false));
    }
}
